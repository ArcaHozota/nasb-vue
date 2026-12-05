// 一時的なテスト(直す前後の見た目の比較用。終わったら消す)
import { test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { makeHymns, mockApi } from "./mock-api";

const PROPS = [
  "color",
  "background-color",
  "border-top-color",
  "border-left-color",
  "border-left-width",
  "border-top-left-radius",
  "padding-top",
  "padding-bottom",
  "padding-left",
  "padding-right",
  "height",
  "min-height",
  "width",
  "opacity",
  "cursor",
];

const snap = async (page: Page, sel: string, nth = 0) => {
  const loc = page.locator(sel).nth(nth);
  await loc.waitFor({ state: "attached" });
  return loc.evaluate((el, props) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      tag: el.tagName.toLowerCase(),
      href: el.getAttribute("href"),
      tabindex: el.getAttribute("tabindex"),
      rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
      ...Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)])),
    };
  }, PROPS);
};

const out: Record<string, unknown> = {};
test.afterAll(() => {
  writeFileSync(process.env.SNAP_OUT ?? "/tmp/snap.json", JSON.stringify(out, null, 2));
});

const withLinks = () => {
  const hs = makeHymns(12);
  hs[0] = { ...hs[0]!, link: "https://youtu.be/AAAAAAAAAAA" };
  return hs;
};

test.describe.configure({ mode: "serial" });

test("desktop home", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, { hymns: withLinks() });
  await page.goto("/home");
  await page.locator("[data-hymn-row]").first().waitFor();
  await page.waitForTimeout(500);
  for (const [k, s] of Object.entries({
    brand: ".desktop-home__brand",
    login: ".desktop-home__login",
    row: "[data-hymn-row]",
    detail: ".hymn-detail",
    caption: ".desktop-home__caption",
  })) {
    if (await page.locator(s).count()) out[`pc.${k}`] = await snap(page, s);
  }
  await page.getByRole("search").getByLabel("キーワード").fill("賛美歌");
  await page.getByRole("search").getByLabel("キーワード").press("Enter");
  await page.waitForTimeout(800);
  out["pc.text"] = await page.locator(".desktop-home").innerText();
});

test("mobile home", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page, { hymns: withLinks() });
  await page.goto("/home");
  await page.locator("[data-hymn-row]").first().waitFor();
  await page.waitForTimeout(500);
  out["sp.brand"] = await snap(page, ".mobile-home__brand");
  out["sp.row"] = await snap(page, "[data-hymn-row]");
  out["sp.rowNo"] = await page.locator("[data-hymn-row]").nth(2).innerText();
  await page.locator("[data-hymn-row]").nth(1).click();
  await page.waitForTimeout(800);
  out["sp.detail"] = await snap(page, ".mobile-sheet__card .hymn-detail");
});

test("hymn list", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, { loggedIn: true, hymns: withLinks() });
  await page.goto("/hymns");
  await page.locator(".hymn-list__row").first().waitFor();
  await page.waitForTimeout(500);
  out["list.navItem"] = await snap(page, ".admin-nav__item");
  out["list.navActive"] = await snap(page, ".admin-nav__item[aria-current=page]");
  out["list.th"] = await snap(page, ".hymn-list__th");
  out["list.wrap"] = await snap(page, ".hymn-list__table-wrap");
  out["list.no"] = await snap(page, ".hymn-list__no");
  out["list.noText"] = await page.locator(".hymn-list__no").nth(2).innerText();
  out["list.row0"] = await snap(page, ".hymn-list__row", 0);
  out["list.row1"] = await snap(page, ".hymn-list__row", 1);
  out["list.footer"] = await snap(page, ".hymn-list__footer");
  await page.getByRole("button", { name: "楽譜をダウンロード" }).first().click();
  await page.locator(".score-key-popover").waitFor();
  out["list.popover"] = await snap(page, ".score-key-popover");
});

test("books", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, { loggedIn: true, hymns: withLinks() });
  await page.goto("/books/add");
  await page.locator(".book-addition__field-label").first().waitFor();
  out["books.label"] = await snap(page, ".book-addition__field-label");
});

test("random five", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, { loggedIn: true, hymns: withLinks() });
  await page.goto("/hymns/random-five");
  out["rnd.caption"] = await snap(page, ".random-five p.text-body-small");
  const input = page.getByRole("search").getByLabel("キーワード");
  await input.fill("愛");
  await input.press("Enter");
  await page.locator(".random-five__jp").first().waitFor();
  await page.waitForTimeout(500);
  out["rnd.count"] = await page.locator(".random-five__item").count();
  for (let i = 0; i < 2; i++) {
    out[`rnd.item${i}`] = await snap(page, ".random-five__item", i);
    out[`rnd.no${i}`] = await snap(page, ".random-five__no", i);
    out[`rnd.jp${i}`] = await snap(page, ".random-five__jp", i);
    out[`rnd.kr${i}`] = await snap(page, ".random-five__kr", i);
  }
  out["rnd.yt"] = await snap(page, ".random-five__yt");
  out["rnd.links"] = await page.locator(".random-five__item").evaluateAll((els) => els.map((e) => [e.tagName, e.getAttribute("href")]));
});

test("login", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, { login: { status: 401 } });
  await page.goto("/login");
  await page.getByLabel("ユーザー名").fill("tester");
  await page.getByLabel("パスワード").fill("wrong");
  await page.getByLabel("パスワード").press("Enter");
  await page.locator(".login-card__error").waitFor();
  await page.waitForTimeout(400);
  out["login.error"] = await snap(page, ".login-card__error");
  await page.getByLabel("ユーザー名").focus();
  await page.waitForTimeout(300);
  out["login.input"] = await snap(page, ".login-card__input .v-field");
  out["login.label"] = await snap(page, ".login-card__input .v-label");
  await page.getByLabel("ユーザー名").click();
  await page.waitForTimeout(300);
  out["login.focused"] = await snap(page, ".v-field--focused .v-field__outline");
  out["login.focusedLabel"] = await snap(page, ".v-field--focused .v-field-label");
});
