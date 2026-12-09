import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";

// The content is static and checked by reading it; what can break unseen is
// whether a page renders at all, with its skin and the files it points at.
const PAGES = [
  "/",
  "/about",
  "/leadership",
  "/advisors",
  "/chapters",
  "/subscribe",
  "/sortition",
  "/assemblies",
  "/donate",
  "/code-of-conduct",
  "/privacy-policy",
  "/contact",
  "/invite",
  "/members/connect",
  "/members/calendar",
  "/members/resources",
  "/members/governance",
  "/skins",
  "/guides/mushroom-forest",
  "/act",
  "/coming-soon",
];

for (const path of PAGES) {
  test(`${path} renders`, async ({ page, baseURL }) => {
    const broken: string[] = [];
    page.on("response", (response) => {
      if (response.url().startsWith(baseURL!) && response.status() >= 400) {
        broken.push(`${response.status()} ${response.url()}`);
      }
    });

    // The contact and invite forms' Turnstile widget keeps talking to Cloudflare, so the page would never go
    // network-idle; it isn't one of the site's own files, which are what this checks.
    await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());

    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Sortition USA/);
    await expect(page.locator("h1")).toBeVisible();

    // A skin's stylesheet is what defines the color variables every page uses.
    const color = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--color-1-dark"),
    );
    expect(color.trim()).not.toBe("");

    await page.waitForLoadState("networkidle");
    expect(broken).toEqual([]);
  });
}

// Built from the database rather than from files in this project, so an empty
// query renders a page that passes everything above.
for (const path of ["/leadership", "/advisors"]) {
  test(`${path} lists people`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator(".person").first()).toBeVisible();
  });
}

// The one page read from the database on request rather than at build time, so a chapter saved
// after the build shows without a deploy: what lets an import on the chapter sites reach the map.
test("/chapters shows a chapter saved after the build", async ({ page }) => {
  const sql = (command: string) =>
    promisify(execFile)("node_modules/.bin/wrangler", [
      ...["d1", "execute", "DB", "--local", "--persist-to", ".wrangler/state"],
      ...["--config", "../../packages/database/wrangler.jsonc", "--command", command],
    ]);
  await sql("DELETE FROM chapters WHERE id = 'e2e-live'");
  await sql(
    "INSERT INTO chapters (id, slug, display_name, visibility, state_code, scope, locality, chapter_level) " +
      "VALUES ('e2e-live', 'e2e-live', 'Saved After The Build Chapter', 'public', 'WY', 'state', '', 'starting')",
  );
  try {
    await page.goto("/chapters");
    await expect(page.locator(".chapter-list")).toContainText("Wyoming");
  } finally {
    await sql("DELETE FROM chapters WHERE id = 'e2e-live'");
  }
});
