import { expect, test } from "@playwright/test";
import { makeHymns, mockApi } from "./mock-api";

test.use({ viewport: { width: 1280, height: 720 } });

test("楽譜アップロード: 調のチップは押せるボタンで、1つだけ選べ、キーボードでも選べる", async ({
  page,
}) => {
  await mockApi(page, { loggedIn: true, hymns: makeHymns(1) });
  await page.goto("/hymns");
  await page.getByRole("button", { name: "楽譜アップロード" }).first().click();
  const keys = page.getByRole("group", { name: "調(長調)" });
  const bb = keys.getByRole("button", { name: "B♭" });
  const c = keys.getByRole("button", { name: "C" });
  await expect(keys.getByRole("button")).toHaveCount(12);
  await bb.click();
  await expect(bb).toHaveAttribute("aria-pressed", "true");
  await expect(c).toHaveAttribute("aria-pressed", "false");
  // キーボード: フォーカスして Enter で選ぶ(前の選択は外れる)
  await c.focus();
  await page.keyboard.press("Enter");
  await expect(c).toHaveAttribute("aria-pressed", "true");
  await expect(bb).toHaveAttribute("aria-pressed", "false");
  // 1段目7個・2段目5個
  const tops = await keys
    .getByRole("button")
    .evaluateAll((els) =>
      els.map((e) => Math.round(e.getBoundingClientRect().top)),
    );
  expect(tops.filter((t) => t === tops[0])).toHaveLength(7);
  if (process.env.SCORE_SHOT)
    await page.screenshot({ path: process.env.SCORE_SHOT });
});
