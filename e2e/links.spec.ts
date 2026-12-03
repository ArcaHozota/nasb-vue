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

test("ホーム: YouTube 以外のリンクの曲は「YouTubeで聴く」を押せない", async ({ page }) => {
  await mockApi(page, { hymns: hymnsWithLinks() });
  await page.goto("/home");
  const rows = page.locator("[data-hymn-row]");
  const listen = page.getByRole("link", { name: "YouTubeで聴く" }).or(page.getByRole("button", { name: "YouTubeで聴く" }));

  await expect(listen).toHaveAttribute("href", "https://youtu.be/AAAAAAAAAAA");
  await rows.nth(1).click();
  await expect(page.getByRole("heading", { name: "賛美歌2" })).toBeVisible();
  await expect(listen).not.toHaveAttribute("href");
  await expect(listen).toBeDisabled();
  await rows.nth(2).click();
  await expect(page.getByRole("heading", { name: "賛美歌3" })).toBeVisible();
  await expect(listen).toBeDisabled();
});

test("賛美歌一覧: YouTube 以外のリンクの行は押せる行にせず、押しても開かない", async ({ page }) => {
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
      (window as unknown as { recordOpen: (u: string) => void }).recordOpen(String(u));
      return null;
    }) as typeof window.open;
  });
  await rows.nth(1).getByRole("cell").nth(1).click();
  await rows.nth(0).getByRole("cell").nth(1).click();
  await expect.poll(() => opened).toEqual(["https://youtu.be/AAAAAAAAAAA"]);
});

test("追加モーダル: リンクが YouTube のURLでなければ、送信せずに欄にエラーを出す", async ({ page }) => {
  const api = await mockApi(page, { loggedIn: true, hymns: makeHymns(1) });
  await page.goto("/hymns");
  await page.getByRole("button", { name: "賛美歌情報追加" }).click();
  const dialog = page.getByRole("dialog", { name: "賛美歌情報追加" });
  await dialog.getByRole("textbox", { name: "日本語名称", exact: true }).fill("新しい歌");
  await dialog.getByRole("textbox", { name: "韓国語名称", exact: true }).fill("새 노래");
  await dialog.getByRole("textbox", { name: "歌詞", exact: true }).fill("歌詞");
  await dialog.getByRole("textbox", { name: "リンク", exact: true }).fill("javascript:alert(1)");
  await dialog.getByRole("button", { name: "追加", exact: true }).click();
  await expect(
    dialog.getByText("YouTube のリンク（https://youtu.be/… または https://www.youtube.com/…）を入力してください。"),
  ).toBeVisible();
  expect(api.calls.some((c) => c.method === "POST" && c.path === "/hymns")).toBe(false);
});
