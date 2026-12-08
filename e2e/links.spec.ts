import { expect, test } from "@playwright/test";
import { makeHymns, mockApi } from "./mock-api";

// 賛美歌のリンクは、http/https の YouTube のものだけを開く(javascript: などは開かない)
const hymnsWithLinks = () => {
  const [safe, unsafe, other] = makeHymns(3);
  return [
    { ...safe, link: "https://youtu.be/AAAAAAAAAAA" },
    { ...unsafe, link: "javascript:alert(document.cookie)" },
    { ...other, link: "https://example.com/x" },
  ];
};

test.use({ viewport: { width: 1440, height: 900 } });

test("ホーム: YouTube 以外のリンクの曲は「YouTubeで聴く」を押せない", async ({
  page,
}) => {
  await mockApi(page, { hymns: hymnsWithLinks() });
  await page.goto("/home");
  const rows = page.locator("[data-hymn-row]");
  const listen = page
    .getByRole("link", { name: "YouTubeで聴く" })
    .or(page.getByRole("button", { name: "YouTubeで聴く" }));

  await expect(listen).toHaveAttribute("href", "https://youtu.be/AAAAAAAAAAA");
  await rows.nth(1).click();
  await expect(page.getByRole("heading", { name: "賛美歌2" })).toBeVisible();
  await expect(listen).not.toHaveAttribute("href");
  await expect(listen).toBeDisabled();
  await rows.nth(2).click();
  await expect(page.getByRole("heading", { name: "賛美歌3" })).toBeVisible();
  await expect(listen).toBeDisabled();
});

test("賛美歌一覧: YouTube 以外のリンクの行は押せる行にせず、押しても開かない", async ({
  page,
}) => {
  await mockApi(page, { loggedIn: true, hymns: hymnsWithLinks() });
  await page.goto("/hymns");
  const rows = page.locator(".hymn-list__row");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toHaveAttribute("tabindex", "0");
  await expect(rows.nth(1)).not.toHaveAttribute("tabindex");
  await expect(rows.nth(2)).not.toHaveAttribute("tabindex");

  const opened: string[] = [];
  await page.exposeFunction("recordOpen", (u: string) => opened.push(u));
  await page.evaluate(() => {
    window.open = ((u: string) => {
      (window as unknown as { recordOpen: (u: string) => void }).recordOpen(
        String(u),
      );
      return null;
    }) as typeof window.open;
  });
  await rows.nth(1).getByRole("cell").nth(1).click();
  await rows.nth(0).getByRole("cell").nth(1).click();
  await expect.poll(() => opened).toEqual(["https://youtu.be/AAAAAAAAAAA"]);
});

test("ランダム選択: YouTube のリンクの曲だけを押せる行(リンク)にし、ほかは押せない普通の行にする", async ({
  page,
}) => {
  await mockApi(page, { loggedIn: true, hymns: hymnsWithLinks() });
  await page.goto("/hymns/random-five");
  const input = page.getByRole("search").getByLabel("キーワード");
  await input.fill("愛");
  await input.press("Enter");

  const items = page.locator(".random-five__item");
  await expect(items).toHaveCount(3);
  // 1曲目(youtu.be): 新しいタブで開くリンク。YouTube のアイコンを出す
  const link = items.nth(0);
  await expect(link).toHaveJSProperty("tagName", "A");
  await expect(link).toHaveAttribute("href", "https://youtu.be/AAAAAAAAAAA");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link.locator(".v-icon")).toHaveCount(1);
  await expect(link.locator(".v-icon")).toHaveCSS("color", "rgb(196, 48, 43)"); // テーマの youtube
  await expect(link).toHaveCSS("cursor", "pointer");
  // 2・3曲目(javascript: / YouTube 以外): リンクにせず、アイコンも波紋も出さない。名称の位置は1曲目とそろえる
  for (const i of [1, 2]) {
    const row = items.nth(i);
    await expect(row).toHaveJSProperty("tagName", "DIV");
    await expect(row).not.toHaveAttribute("href");
    await expect(row.locator(".v-icon")).toHaveCount(0);
    await row.click();
    await expect(row.locator(".v-ripple__container")).toHaveCount(0);
  }
  await expect(
    page.locator(".random-five__list").getByRole("link"),
  ).toHaveCount(1);
  const centers = await page
    .locator(".random-five__jp")
    .evaluateAll((els) =>
      els.map(
        (e) =>
          e.getBoundingClientRect().left + e.getBoundingClientRect().width / 2,
      ),
    );
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1);
});

test("追加モーダル: リンクが YouTube のURLでなければ、送信せずに欄にエラーを出す", async ({
  page,
}) => {
  const api = await mockApi(page, { loggedIn: true, hymns: makeHymns(1) });
  await page.goto("/hymns");
  await page.getByRole("button", { name: "賛美歌情報追加" }).click();
  const dialog = page.getByRole("dialog", { name: "賛美歌情報追加" });
  await dialog
    .getByRole("textbox", { name: "日本語名称", exact: true })
    .fill("新しい歌");
  await dialog
    .getByRole("textbox", { name: "韓国語名称", exact: true })
    .fill("새 노래");
  await dialog.getByRole("textbox", { name: "歌詞", exact: true }).fill("歌詞");
  await dialog
    .getByRole("textbox", { name: "リンク", exact: true })
    .fill("javascript:alert(1)");
  await dialog.getByRole("button", { name: "追加", exact: true }).click();
  await expect(
    dialog.getByText(
      "YouTube のリンク（https://youtu.be/… または https://www.youtube.com/…）を入力してください。",
    ),
  ).toBeVisible();
  expect(
    api.calls.some((c) => c.method === "POST" && c.path === "/hymns"),
  ).toBe(false);
});
