import { expect, test, type Locator, type Page } from "@playwright/test";
import { makeHymns, mockApi } from "./mock-api";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
});

/** 指でなぞる(CDP のタッチ入力。v-window の左右スワイプ・シートの取っ手を下へ) */
async function swipe(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [from],
  });
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        {
          x: from.x + ((to.x - from.x) * i) / steps,
          y: from.y + ((to.y - from.y) * i) / steps,
        },
      ],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}

/**
 * 指で上へフリックする(CDP のタッチ入力で distance だけ上へなぞって離す。離したあとも慣性で少し進む)。
 * CDP のタッチのスクロール操作(Input.synthesizeScrollGesture の touch)は、Linux の Chromium(CI)では
 * 枠をスクロールしないため使わない(macOS では動く)。
 */
async function flickUp(
  page: Page,
  at: { x: number; y: number },
  distance: number,
) {
  await swipe(page, at, { x: at.x, y: at.y - distance });
}

/** 枠のスクロールが止まるまで待つ(フリックのあとの慣性。300ms の間 scrollTop が変わらなければ止まったとみなす) */
async function scrollSettled(frame: Locator) {
  await frame.evaluate(
    (el) =>
      new Promise<void>((resolve) => {
        let last = el.scrollTop;
        const timer = setInterval(() => {
          if (el.scrollTop === last) {
            clearInterval(timer);
            resolve();
          }
          last = el.scrollTop;
        }, 300);
      }),
  );
}

test("モバイルホーム: 一覧は7曲分の枠で枠の中だけ動き、下までフリックで読み足し、曲を押すと詳細シート、左右スワイプで前後の曲", async ({
  page,
}) => {
  await mockApi(page, { hymns: makeHymns(25) });
  await page.goto("/home");

  const list = page.getByRole("region", { name: "曲の一覧" });
  const rows = list.locator("[data-hymn-row]");
  await expect(rows.first()).toContainText("賛美歌1");
  // 管理画面はモバイルではログインできないので、ログインボタンは出さない
  await expect(page.getByRole("button", { name: "ログイン" })).toHaveCount(0);
  await expect(list.getByText("25件")).toHaveCount(0); // 件数は一覧の外(見出し)に出す
  await expect(page.getByText("25件", { exact: true })).toBeVisible();

  // 一覧は7曲分(64px × 7 = 448px)の枠。開いたときは 1〜7曲目がちょうど見え、画面そのものは動かない
  const frame = list.locator(".mobile-home__infinite");
  await expect.poll(() => frame.evaluate((el) => el.clientHeight)).toBe(448);
  await expect(list).toHaveJSProperty("offsetHeight", 450);
  await expect(frame).toHaveCSS("overscroll-behavior-y", "contain");
  const shownRows = () =>
    frame.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return [...el.querySelectorAll("[data-hymn-row]")]
        .filter((r) => {
          const b = r.getBoundingClientRect();
          return b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5;
        })
        .map((r) => r.querySelector(".hymn-row__jp")?.textContent);
    });
  expect(await shownRows()).toEqual(
    Array.from({ length: 7 }, (_, i) => `賛美歌${i + 1}`),
  );
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(
    844,
  );

  // 枠の中を指で上へフリックすると、枠の中の曲だけが上へ動く。検索欄・件数・聖句は動かない
  const search = page.getByRole("search");
  const verse = page.getByText("Luke 21:33");
  const fixedTops = async () => ({
    search: (await search.boundingBox())!.y,
    verse: (await verse.boundingBox())!.y,
  });
  const tops = await fixedTops();
  const frameBox = (await frame.boundingBox())!;
  await flickUp(page, { x: 195, y: frameBox.y + frameBox.height - 60 }, 320);
  await expect
    .poll(() => frame.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(200);
  // 慣性が止まってから次へ進む(動いている間にロゴを押すと、先頭に戻したあとも慣性で進んでしまう)
  await scrollSettled(frame);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await fixedTops()).toEqual(tops);
  expect((await shownRows())[0]).not.toBe("賛美歌1");

  // ロゴを押す(検索をリセット)と、枠の中も先頭に戻る
  await page.getByRole("button", { name: "ホーム(検索をリセット)" }).click();
  await expect.poll(() => frame.evaluate((el) => el.scrollTop)).toBe(0);

  // 枠の中を下までスクロールすると 10件ずつ読み足し、最後に「全25件を表示しました」
  await frame.hover();
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 3000);
    await page.waitForTimeout(300);
  }
  await expect(rows).toHaveCount(25);
  await expect(page.getByText("全25件を表示しました")).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await fixedTops()).toEqual(tops);
  await frame.evaluate((el) => el.scrollTo({ top: 0 }));

  // 2曲目を押すと、下から詳細シート
  await rows.nth(1).click();
  const sheet = page.locator(".mobile-sheet__card");
  await expect(sheet.getByText("2 / 25")).toBeVisible();
  await expect(sheet).toHaveCSS("background-color", "rgb(249, 250, 251)");
  await expect(sheet.getByRole("article")).toHaveCSS(
    "background-color",
    "rgb(249, 250, 251)",
  );
  await expect(sheet.getByRole("heading", { name: "賛美歌2" })).toBeVisible();
  await expect(
    sheet.getByRole("button", { name: "ト長調の楽譜をダウンロード" }),
  ).toBeVisible();
  // シートが下から上がりきるのを待つ(途中で触ると背景に当たる)
  await page.waitForTimeout(600);
  // シートは画面の高さの 88%
  const sheetBox = await sheet.boundingBox();
  expect(Math.round(sheetBox!.height)).toBe(Math.round(844 * 0.88));
  await page.screenshot({
    path: process.env.MOBILE_SHOT ?? "test-results/home-mobile-sheet.png",
  });

  // 左へスワイプで次の曲、右へスワイプで前の曲
  await swipe(page, { x: 330, y: 600 }, { x: 40, y: 600 });
  await expect(sheet.getByText("3 / 25")).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "賛美歌3" })).toBeVisible();
  await swipe(page, { x: 40, y: 600 }, { x: 330, y: 600 });
  await expect(sheet.getByText("2 / 25")).toBeVisible();

  // 取っ手を下へスワイプで閉じる
  const head = await sheet.locator(".mobile-sheet__head").boundingBox();
  await swipe(page, { x: 195, y: head!.y + 10 }, { x: 195, y: head!.y + 200 });
  await expect(sheet).toBeHidden();
});

test("モバイルホーム: 曲が少なくても一覧の枠は7曲分の高さのまま", async ({
  page,
}) => {
  await mockApi(page, { hymns: makeHymns(3) });
  await page.goto("/home");
  const list = page.getByRole("region", { name: "曲の一覧" });
  await expect(list.locator("[data-hymn-row]")).toHaveCount(3);
  await expect(list.getByText("全3件を表示しました")).toBeVisible();
  await expect(list).toHaveJSProperty("offsetHeight", 450);
});

test("モバイルでログイン・管理画面のアドレスを直接開くと、理由を知らせてホームへ戻す", async ({
  page,
}) => {
  await mockApi(page, { loggedIn: true, hymns: makeHymns(3) });
  for (const path of ["/login", "/hymns"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/home$/);
    await expect(
      page.getByText("管理画面はPCからご利用ください。"),
    ).toBeVisible();
  }
  await expect(page.getByRole("textbox", { name: "パスワード" })).toHaveCount(
    0,
  );
});
