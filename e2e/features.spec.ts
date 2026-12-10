import { expect, test } from "@playwright/test";
import { DEFAULT_UPDATED_TIME, makeHymns, mockApi } from "./mock-api";

test("賛美歌一覧のプレイリスト作成は、検索条件だけを送る(全件を取り直さない)", async ({
  page,
}) => {
  const api = await mockApi(page, { loggedIn: true, hymns: makeHymns(12) });
  await page.goto("/hymns");

  const search = page.getByRole("search").getByLabel("キーワード");
  await search.fill("賛美");
  const searched = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/hymns" &&
      url.searchParams.get("keyword") === "賛美"
    );
  });
  await search.press("Enter");
  await searched; // 件数が検索前と同じでも、検索の通信が終わってから回数を比較する
  await expect(page.getByText("1-10 件目 / 12件")).toBeVisible();
  const hymnRequests = () =>
    api.calls.filter((c) => c.method === "GET" && c.path === "/hymns");
  const before = hymnRequests().length;

  await page.getByRole("button", { name: "プレイリスト作成" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("プレイリストを作成しました");
  await dialog.getByRole("button", { name: "戻る" }).click();

  const posts = api.calls.filter((c) => c.path === "/youtube/create-playlist");
  expect(posts.map((c) => c.body)).toEqual([{ keyword: "賛美" }]);
  // 以前は pageSize=全件数 で一覧を取り直していた
  expect(hymnRequests().length).toBe(before);
});

test.describe("ランダム選択", () => {
  test("検索欄で Enter を押すとランダム選択する", async ({ page }) => {
    const api = await mockApi(page, { loggedIn: true, hymns: makeHymns(8) });
    await page.goto("/hymns/random-five");
    await expect(page.getByText("ランダム選択してください")).toBeVisible();

    const input = page.getByRole("search").getByLabel("キーワード");
    await input.fill("愛");
    await input.press("Enter");

    await expect(page.getByText("賛美歌5", { exact: true })).toBeVisible();
    expect(
      api.calls.filter((c) => c.path === "/hymns/random").map((c) => c.query),
    ).toEqual([{ keyword: "愛" }]);
  });

  test("ヘッダーの検索欄から検索すると、ランダム選択の画面で検索する", async ({
    page,
  }) => {
    const api = await mockApi(page, { loggedIn: true, hymns: makeHymns(8) });
    await page.goto("/mainmenu");

    // 管理画面のヘッダーの検索欄(ラベルは「検索」。画面内の検索欄は「キーワード」)
    const header = page.getByRole("search").getByLabel("検索", { exact: true });
    await header.fill("恵み");
    await header.press("Enter");

    await expect(page).toHaveURL(/\/hymns\/random-five\?keyword=/);
    await expect(page.getByText("賛美歌1", { exact: true })).toBeVisible();
    await expect(page.getByRole("search").getByLabel("キーワード")).toHaveValue(
      "恵み",
    );
    expect(
      api.calls.filter((c) => c.path === "/common/search").map((c) => c.query),
    ).toEqual([{ keyword: "恵み" }]);
  });
});

test("編集モーダル: 読み込んだ内容を表示し、廃棄で元に戻す", async ({
  page,
}) => {
  await mockApi(page, { loggedIn: true, hymns: makeHymns(2) });
  await page.goto("/hymns");

  await page.getByRole("button", { name: "編集" }).first().click();
  const dialog = page.getByRole("dialog", { name: "賛美歌情報更新" });
  await expect(dialog.locator(".v-card")).toHaveCSS(
    "background-color",
    "rgb(249, 250, 251)",
  );
  const nameJp = dialog.getByLabel("日本語名称");
  await expect(dialog.getByText("賛美歌情報更新", { exact: true })).toHaveCSS(
    "font-weight",
    "700",
  );
  await expect(nameJp).toHaveValue("賛美歌1");
  await expect(nameJp).toHaveCSS("font-family", /^"Noto Serif JP"/);
  await expect(nameJp).toHaveCSS("font-weight", "600");
  await expect(dialog.getByLabel("韓国語名称")).toHaveValue("찬송가1");
  await expect(dialog.getByText("最終更新者：テストユーザー")).toBeVisible();

  await nameJp.fill("書き換えた名前");
  await dialog.getByRole("button", { name: "廃棄" }).click();
  await expect(nameJp).toHaveValue("賛美歌1");
});

test("編集モーダル: 最終更新は日本時間(displayTime)で表示し、保存には一覧と同じ UTC の updatedTime を送る", async ({
  page,
}) => {
  const api = await mockApi(page, { loggedIn: true, hymns: makeHymns(2) });
  await page.route("**/api/hymns/duplicate-check-*", (route) =>
    route.fulfill({ status: 200, body: "" }),
  );
  await page.goto("/hymns");

  await page.getByRole("button", { name: "編集" }).first().click();
  const dialog = page.getByRole("dialog", { name: "賛美歌情報更新" });
  // 一覧の更新日時 2026-01-01 01:00:00.000(UTC)の日本時間
  await expect(
    dialog.getByText(
      "最終更新者：テストユーザー＠2026-01-01 10:00:00.000日本標準時間",
    ),
  ).toBeVisible();

  await dialog.getByLabel("リンク").fill("https://youtu.be/AAAAAAAAAAA");
  await dialog.getByRole("button", { name: "更新", exact: true }).click();
  await expect(page.locator(".app-toast")).toHaveText("更新済み");
  const puts = api.calls.filter((c) => c.method === "PUT");
  expect(
    puts.map((c) => (c.body as { updatedTime: string }).updatedTime),
  ).toEqual([DEFAULT_UPDATED_TIME]);
});

test("追加モーダル: 入力の案内を出し、空のまま追加すると各項目に「入力してください。」", async ({
  page,
}) => {
  await mockApi(page, { loggedIn: true, hymns: makeHymns(2) });
  await page.goto("/hymns");

  await page.getByRole("button", { name: "賛美歌情報追加" }).click();
  const dialog = page.getByRole("dialog", { name: "賛美歌情報追加" });
  await expect(dialog.locator(".v-card")).toHaveCSS(
    "background-color",
    "rgb(249, 250, 251)",
  );
  await expect(dialog.getByText("賛美歌情報追加", { exact: true })).toHaveCSS(
    "font-weight",
    "700",
  );
  await expect(dialog.getByText("クラシック", { exact: true })).toHaveCSS(
    "font-weight",
    "700",
  );
  for (const name of ["日本語名称", "韓国語名称", "リンク", "歌詞"]) {
    const field = dialog.getByRole("textbox", { name, exact: true });
    await expect(field).toHaveCSS("font-family", /^"Noto Serif JP"/);
    await expect(field).toHaveCSS("font-weight", "600");
    // ラベルは #label スロットの自前の要素(ゴシック体の semi-bold)
    const label = dialog
      .locator(".hymn-form__label")
      .filter({ hasText: name })
      .first();
    await expect(label).toHaveCSS("font-weight", "600");
    await expect(label).toHaveCSS("font-family", /^"Noto Sans JP"/);
  }
  await expect(
    dialog.getByText("すべての項目を入力してください"),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "追加", exact: true }).click();
  await expect(
    dialog.getByText("入力してください。", { exact: true }),
  ).toHaveCount(4);
  await page.screenshot({
    path: process.env.ADD_MODAL_SHOT ?? "test-results/add-modal.png",
  });
});
