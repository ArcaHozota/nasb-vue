import { expect, test } from "@playwright/test";
import { makeHymns, mockApi } from "./mock-api";

test.use({ viewport: { width: 1440, height: 900 } });

test("トースト: 背景はテーマの info、文字は白の Noto Serif JP 太字で中央揃え", async ({
  page,
}) => {
  await mockApi(page, { loggedIn: true, hymns: makeHymns(1) });
  await page.goto("/mainmenu");
  // 未実装の項目はトーストで知らせる(明朝体を使わないメインメニューでも同じ書体で出す)
  await page
    .getByRole("navigation")
    .getByLabel("メニュー")
    .getByText("聖書章節選択")
    .click();

  const content = page.locator(".app-toast .app-toast__text");
  await expect(content).toBeVisible();
  await expect(page.locator(".v-snackbar__wrapper.app-toast")).toHaveCSS(
    "background-color",
    "rgb(53, 53, 66)",
  );
  await expect(content).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(content).toHaveCSS("font-weight", "700");
  await expect(content).toHaveCSS("text-align", "center");
  expect(
    await content.evaluate((el) => getComputedStyle(el).fontFamily),
  ).toContain("Noto Serif JP");
  // 文字が中央に来ている(左右の余白がほぼ同じ)
  const gap = await content.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return Math.abs(text.left - box.left - (box.right - text.right));
  });
  expect(gap).toBeLessThan(2);
  // 明朝体の太字を読み込んで表示している。確かめる文字はトーストの文言そのもの
  // (Noto Serif JP は文字の範囲ごとに分かれていて、画面に出た文字の分だけ読み込む。文言に無い文字の分は読み込まない)。
  // 手元の端末に Noto Serif JP が入っていると check は常に true になるので、読み込みの確認になるのは CI(Linux)だけ
  const toastText = (await content.textContent())!.trim();
  await expect
    .poll(() =>
      page.evaluate(
        (text) => document.fonts.check('700 16px "Noto Serif JP"', text),
        toastText,
      ),
    )
    .toBe(true);
  await page.screenshot({
    path: process.env.TOAST_SHOT ?? "test-results/toast.png",
  });
});

test("確認ダイアログの本文は Noto Serif JP。明朝体を使わない画面でも、最初のダイアログのときに読み込む", async ({
  page,
}) => {
  await mockApi(page, { loggedIn: true, hymns: makeHymns(1) });
  await page.goto("/mainmenu");
  await page.getByRole("button", { name: "ログアウト", exact: true }).click();

  const text = page.getByRole("alertdialog").locator("#feedback-dialog-text");
  await expect(text).toHaveText("ログアウトしますか。");
  expect(
    await text.evaluate((el) => getComputedStyle(el).fontFamily),
  ).toContain("Noto Serif JP");
  await expect(text).toHaveCSS("font-weight", "600");
  // フッターの「戻る」「OK」は v-btn の既定の大きさで、太さだけ 600
  for (const name of ["戻る", "OK"]) {
    await expect(
      page.getByRole("alertdialog").getByRole("button", { name }),
    ).toHaveCSS("font-weight", "600");
  }
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.fonts.check('600 16px "Noto Serif JP"', "ログアウト"),
      ),
    )
    .toBe(true);
});
