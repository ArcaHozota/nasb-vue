import { expect, test, type Page } from "@playwright/test";
import { makeHymns, mockApi } from "./mock-api";

// PCホームのページ送りの動き「めくりの影がよぎる」(docs/UIGuidelines.md の 6.1)
test.use({ viewport: { width: 1440, height: 900 } });

/** 賛美歌 n 曲目の ID(mock-api の makeHymns と同じ) */
const idOf = (n: number) => String(1000000000000000000n + BigInt(n));

/** 一覧の取得(GET /api/hymns)を、hold() から release() までの間止める */
const gateHymnPages = async (page: Page) => {
  let gate: Promise<void> | null = null;
  let open = () => {};
  await page.route(
    (url) => url.pathname === "/api/hymns",
    async (route) => {
      if (gate) await gate;
      await route.fallback();
    },
  );
  return {
    hold: () => {
      gate = new Promise<void>((resolve) => (open = resolve));
    },
    release: () => {
      gate = null;
      open();
    },
  };
};

/** 次の 0.6 秒間、要素の不透明度と影の帯の位置を毎フレーム記録し始める */
const startSampling = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const w = window as unknown as {
      __samples: { opacity: number[]; shadeX: number[] };
    };
    w.__samples = { opacity: [], shadeX: [] };
    const t0 = performance.now();
    const tick = () => {
      const el = document.querySelector(sel);
      if (el) w.__samples.opacity.push(Number(getComputedStyle(el).opacity));
      // 影の帯は、動いている間の位置だけを記録する(動き終わると元の位置に戻って見えなくなる)
      const shade = document.querySelector(".desktop-home__shade");
      if (shade?.getAnimations().length)
        w.__samples.shadeX.push(shade.getBoundingClientRect().x);
      if (performance.now() - t0 < 600) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, selector);
const samples = async (page: Page) => {
  await page.waitForTimeout(700);
  return page.evaluate(
    () =>
      (
        window as unknown as {
          __samples: { opacity: number[]; shadeX: number[] };
        }
      ).__samples,
  );
};

test("ページを送ると、新しい行が届いてから、リング側から影がよぎり、行と詳細がふわっと替わる", async ({
  page,
}) => {
  await mockApi(page, { hymns: makeHymns(25) });
  const gate = await gateHymnPages(page);
  await page.goto("/home");
  const list = page.getByRole("region", { name: "曲の一覧" });
  const rows = list.locator("[data-hymn-row]");
  const shade = list.locator(".desktop-home__shade");
  await expect(rows.first()).toContainText("賛美歌1");
  await expect(shade).toHaveCount(0);

  // 次: 届くまでは前のページのまま(番号・詳細も)で、影も出ない
  gate.hold();
  await list.getByRole("button", { name: "次", exact: true }).click();
  await expect(list.getByText("2 / 3")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(rows.first()).toContainText("01");
  await expect(rows.first()).toContainText("賛美歌1");
  await expect(
    page.getByRole("article", { name: "賛美歌1の詳細" }),
  ).toBeVisible();
  await expect(shade).toHaveCount(0);

  // 届いたら: 影がリング側(右)から左へ横切り、新しい行と詳細がふわっと出る
  await startSampling(page, `[data-hymn-row="${idOf(11)}"]`);
  gate.release();
  await expect(rows.first()).toContainText("11");
  await expect(rows.first()).toContainText("賛美歌11");
  await expect(
    page.getByRole("article", { name: "賛美歌11の詳細" }),
  ).toBeVisible();
  await expect(shade).toHaveClass(/desktop-home__shade--next/);
  await expect(shade).toHaveCSS("animation-name", /^desktop-home-shade-next/);
  await expect(shade).toHaveCSS("animation-duration", "0.35s");
  const next = await samples(page);
  expect(Math.min(...next.opacity)).toBeLessThan(0.9);
  expect(next.opacity.at(-1)).toBe(1);
  expect(next.shadeX.length).toBeGreaterThan(2);
  expect(next.shadeX[0]!).toBeGreaterThan(next.shadeX.at(-1)!);
  // 影は一覧の枠の中だけ(リングにはかからない)、押す邪魔もしない
  await expect(list.locator(".desktop-home__shade-clip")).toHaveCSS(
    "overflow",
    "hidden",
  );
  await expect(list.locator(".desktop-home__shade-clip")).toHaveCSS(
    "pointer-events",
    "none",
  );
  await expect(rows).toHaveCount(10);

  // 前: 影は左からリング側(右)へ
  await startSampling(page, `[data-hymn-row="${idOf(1)}"]`);
  await list.getByRole("button", { name: "前", exact: true }).click();
  await expect(rows.first()).toContainText("賛美歌1");
  await expect(shade).toHaveClass(/desktop-home__shade--prev/);
  await expect(shade).toHaveCSS("animation-name", /^desktop-home-shade-prev/);
  const prev = await samples(page);
  expect(Math.min(...prev.opacity)).toBeLessThan(0.9);
  expect(prev.shadeX.length).toBeGreaterThan(2);
  expect(prev.shadeX[0]!).toBeLessThan(prev.shadeX.at(-1)!);
});

test("曲を選んだとき・検索し直したときは動かさない。ページ送りの直後も↓で次の曲へ移れる", async ({
  page,
}) => {
  await mockApi(page, { hymns: makeHymns(25) });
  await page.goto("/home");
  const list = page.getByRole("region", { name: "曲の一覧" });
  const rows = list.locator("[data-hymn-row]");
  const shade = list.locator(".desktop-home__shade");
  await list.getByRole("button", { name: "次", exact: true }).click();
  await expect(shade).toHaveCount(1);

  // ページ送りの直後でも、↓で表示中のページの次の曲(12曲目)へ移り、その行にフォーカスが移る
  await rows.first().click();
  await expect(shade).toHaveCount(0);
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("article", { name: "賛美歌12の詳細" }),
  ).toBeVisible();
  await expect(page.locator(`[data-hymn-row="${idOf(12)}"]`)).toBeFocused();

  // 行を押す: 影は出さず、詳細はすぐ替わる(ふわっとさせない)
  await startSampling(page, '[aria-label="賛美歌14の詳細"]');
  await rows.nth(3).click();
  await expect(
    page.getByRole("article", { name: "賛美歌14の詳細" }),
  ).toBeVisible();
  await expect(shade).toHaveCount(0);
  const pick = await samples(page);
  expect(pick.opacity.length).toBeGreaterThan(0);
  expect(Math.min(...pick.opacity)).toBe(1);

  // 検索し直す: 1ページ目に戻るが、ページ送りの動きはしない
  const search = page.getByRole("search").getByLabel("キーワード");
  await search.fill("찬송가");
  await search.press("Enter");
  await expect(list.getByText("1 / 3")).toBeVisible();
  await expect(rows.first()).toContainText("賛美歌1");
  await expect(shade).toHaveCount(0);
});

test("OS で「動きを減らす」を選んでいるときは、影も行のふわっとした入れ替えも出さない", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockApi(page, { hymns: makeHymns(25) });
  await page.goto("/home");
  const list = page.getByRole("region", { name: "曲の一覧" });
  const rows = list.locator("[data-hymn-row]");
  await expect(rows.first()).toContainText("賛美歌1");

  await startSampling(page, `[data-hymn-row="${idOf(11)}"]`);
  await list.getByRole("button", { name: "次", exact: true }).click();
  await expect(rows.first()).toContainText("賛美歌11");
  await expect(list.locator(".desktop-home__shade")).toHaveCSS(
    "animation-name",
    "none",
  );
  const s = await samples(page);
  expect(s.opacity.length).toBeGreaterThan(0);
  expect(Math.min(...s.opacity)).toBe(1);
  expect(s.shadeX).toEqual([]);
});
