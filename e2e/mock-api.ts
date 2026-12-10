// E2E 用の偽バックエンド。ブラウザから出る /api/** のリクエストを page.route で受けて応答する。
// 実際のバックエンド・DB は使わない。
import type { Page, Route } from "@playwright/test";

export type Hymn = {
  id: string;
  nameJp: string;
  nameKr: string;
  link: string;
  lineNumber: string;
  /** 歌詞(省略時は「曲名の歌詞」) */
  lyric?: string;
  /** 一覧の更新日時(省略時は DEFAULT_UPDATED_TIME)。削除で送り返す値と比べる(楽観ロック) */
  updatedTime?: string;
};

/** 一覧の曲の既定の更新日時 */
export const DEFAULT_UPDATED_TIME = "2026-01-01 01:00:00.000";

/** 更新日時(UTC)を、詳細の displayTime(日本時間)にする。バックエンドと同じく +9 時間 */
export const toDisplayTime = (utc: string) =>
  new Date(Date.parse(`${utc.replace(" ", "T")}Z`) + 9 * 3_600_000)
    .toISOString()
    .replace("T", " ")
    .replace("Z", "");

/** 編集画面を開いたあとに他の人が更新した曲を保存したときの応答(バックエンドの Messages.OptimisticError と同じ) */
export const OPTIMISTIC_ERROR =
  "オプティミスティックロックの競合、データは他のトランザクションによって変更されました。";

/** 一覧を開いたあとに他の人が更新した曲を削除したときの応答(バックエンドの Messages.DeleteConflict と同じ) */
export const DELETE_CONFLICT =
  "一覧を開いたあとに、ほかの人がこの賛美歌を更新しました。最新の内容を確かめてから、もう一度削除してください。";

export const makeHymns = (n: number): Hymn[] =>
  Array.from({ length: n }, (_, i) => ({
    // Snowflake ID と同じ19桁(数値にすると丸まる桁数)
    id: String(1000000000000000000n + BigInt(i + 1)),
    nameJp: `賛美歌${i + 1}`,
    nameKr: `찬송가${i + 1}`,
    link: "",
    lineNumber: "SNOWY",
  }));

type Options = {
  /** ログイン済みとして振る舞うか(GET /common/me が 200 を返す) */
  loggedIn?: boolean;
  /** POST /login の応答 */
  login?: { status: number; delayMs?: number };
  /** 賛美歌の一覧(DELETE で減る) */
  hymns?: Hymn[];
  /** true なら、プレイリストの作成を終わらせない(中止されるまで running を返す) */
  playlistRunning?: boolean;
};

export type MockApi = {
  /** 受け取ったリクエスト(メソッド・パス・クエリ・本文) */
  calls: {
    method: string;
    path: string;
    query: Record<string, string>;
    body: unknown;
  }[];
  hymns: Hymn[];
};

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });

export async function mockApi(
  page: Page,
  opts: Options = {},
): Promise<MockApi> {
  const state: MockApi = {
    calls: [],
    hymns: (opts.hymns ?? []).map((h) => ({
      updatedTime: DEFAULT_UPDATED_TIME,
      ...h,
    })),
  };
  let loggedIn = opts.loggedIn ?? false;
  let playlistState = "done";

  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = req.method();
    const raw = req.postData();
    let body: unknown = raw;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      // JSON ではない本文(ログインのフォームなど)は文字列のまま
    }
    state.calls.push({
      method,
      path,
      query: Object.fromEntries(url.searchParams),
      body,
    });

    if (path === "/common/csrf") {
      return json(route, 200, {
        token: "test-token",
        headerName: "X-CSRF-TOKEN",
        parameterName: "_csrf",
      });
    }

    if (path === "/common/me") {
      return loggedIn
        ? json(route, 200, { id: "1", username: "テストユーザー" })
        : json(route, 401, {});
    }

    if (path === "/login" && method === "POST") {
      const { status = 200, delayMs = 0 } = opts.login ?? {};
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      if (status === 200) loggedIn = true;
      return status === 200
        ? json(route, 200, {})
        : json(route, status, "error");
    }

    if (path === "/hymns" && method === "GET") {
      const pageNum = Number(url.searchParams.get("pageNum") ?? 1);
      const pageSize = Number(url.searchParams.get("pageSize") ?? 10);
      const start = (pageNum - 1) * pageSize;
      return json(route, 200, {
        records: state.hymns.slice(start, start + pageSize),
        totalRecords: state.hymns.length,
      });
    }

    // ランダム選択(画面内の検索ボタン / ヘッダーの検索)。先頭から5曲を返す
    if (
      (path === "/hymns/random" || path === "/common/search") &&
      method === "GET"
    ) {
      return json(route, 200, state.hymns.slice(0, 5));
    }

    const playlist = (state: string) => ({
      playlistId: "PL1",
      playlistUrl: "https://www.youtube.com/playlist?list=PL1",
      state,
      total: 3,
      added: state === "done" ? 3 : 1,
    });
    if (path === "/youtube/create-playlist" && method === "POST") {
      playlistState = opts.playlistRunning ? "running" : "done";
      return json(route, 202, playlist(playlistState));
    }
    if (path === "/youtube/playlist-status" && method === "GET") {
      return json(route, 200, playlist(playlistState));
    }
    if (path === "/youtube/cancel-playlist" && method === "POST") {
      if (playlistState === "running") playlistState = "cancelled";
      return json(route, 200, playlist(playlistState));
    }

    // ホームの右カード: 歌詞と、楽譜が登録済みの調(G がオリジナル)
    const lyric = path.match(/^\/hymns\/(\d+)\/lyric$/);
    if (lyric && method === "GET") {
      const h = state.hymns.find((x) => x.id === lyric[1]);
      return json(route, 200, {
        id: lyric[1],
        lyric: h?.lyric ?? `${h?.nameJp ?? ""}の歌詞`,
      });
    }
    const score = path.match(/^\/hymns\/(\d+)\/score$/);
    if (score && method === "GET" && url.searchParams.get("keysOnly")) {
      return json(route, 200, [
        { chord: "G", isOriginal: true },
        { chord: "F", isOriginal: false },
        { chord: "Eb", isOriginal: false },
      ]);
    }

    const detail = path.match(/^\/hymns\/(\d+)$/);
    if (detail && method === "GET") {
      const h = state.hymns.find((x) => x.id === detail[1]);
      return h
        ? json(route, 200, {
            ...h,
            lyric: `${h.nameJp}の歌詞`,
            classic: false,
            // バックエンドと同じく、版は一覧と同じ UTC、表示用はその日本時間
            updatedTime: h.updatedTime ?? DEFAULT_UPDATED_TIME,
            displayTime: toDisplayTime(h.updatedTime ?? DEFAULT_UPDATED_TIME),
            updatedUser: "テストユーザー",
          })
        : json(route, 404, "賛美歌情報が見つかりませんでした");
    }

    const deleteCheck = path.match(/^\/hymns\/(\d+)\/delete-check$/);
    if (deleteCheck && method === "GET") return json(route, 200, "");

    const hymn = path.match(/^\/hymns\/(\d+)$/);
    if (hymn && method === "DELETE") {
      // バックエンドと同じく、一覧で見た更新日時が無ければ 400、今の値と違えば 409
      const target = state.hymns.find((h) => h.id === hymn[1]);
      const seen = url.searchParams.get("updatedTime");
      if (!seen) return json(route, 400, "入力情報不正");
      if (!target) return json(route, 400, "賛美歌情報が見つかりませんでした");
      if (seen !== target.updatedTime) {
        return json(route, 409, DELETE_CONFLICT);
      }
      state.hymns = state.hymns.filter((h) => h.id !== hymn[1]);
      return route.fulfill({ status: 204 });
    }
    if (hymn && method === "PUT") {
      // バックエンドと同じく、詳細で見た updatedTime(UTC)が無ければ 400、今の値と違えば 409
      const target = state.hymns.find((h) => h.id === hymn[1]);
      const sent = (body ?? {}) as Partial<Hymn>;
      if (!sent.updatedTime) return json(route, 400, "入力情報不正");
      if (!target) return json(route, 400, "賛美歌情報が見つかりませんでした");
      if (sent.updatedTime !== target.updatedTime) {
        return json(route, 409, OPTIMISTIC_ERROR);
      }
      Object.assign(target, {
        nameJp: sent.nameJp ?? target.nameJp,
        nameKr: sent.nameKr ?? target.nameKr,
        link: sent.link ?? target.link,
        lyric: sent.lyric ?? target.lyric,
        updatedTime: new Date()
          .toISOString()
          .replace("T", " ")
          .replace("Z", ""),
      });
      return json(route, 200, "更新済み");
    }

    // 想定していない API は、テストで気づけるよう 404 にする
    return json(route, 404, `mock: ${method} ${path} is not defined`);
  });

  return state;
}
