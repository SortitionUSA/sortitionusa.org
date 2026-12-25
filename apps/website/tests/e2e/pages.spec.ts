import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { expect, test, type Locator } from "@playwright/test";
import { LOCAL_STATE } from "../../src/lib/database";

// The content is static and checked by reading it; what can break unseen is
// whether a page renders at all, with its skin and the files it points at.
const PAGES = [
  "/",
  "/about",
  "/chapters",
  "/sponsor",
  "/subscribe",
  "/sortition",
  "/assemblies",
  "/faq",
  "/library",
  "/ecosystem",
  "/donate",
  "/code-of-conduct",
  "/privacy-policy",
  "/contact",
  "/invite",
  "/zines",
  "/style-guide",
  "/guides/mushroom-forest",
];

for (const path of PAGES) {
  test(`${path} renders`, async ({ page, baseURL }) => {
    const broken: string[] = [];
    page.on("response", (response) => {
      if (response.url().startsWith(baseURL!) && response.status() >= 400) {
        broken.push(`${response.status()} ${response.url()}`);
      }
    });

    // The contact, invite and donation forms' Turnstile widget keeps talking to Cloudflare, so the page would never go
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

// A browser waits to paint only for a stylesheet its parser met, so a slow one added any other way
// would show the page unstyled.
test("a chosen skin is drawn from the first paint", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "skin", value: "mushroom-forest", url: baseURL! }]);
  await page.route("**/skins/mushroom-forest/skin.css", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.addInitScript(() => {
    const seen = new Set<string>();
    Object.assign(window, { seen });
    const frame = () => {
      if (document.body)
        seen.add(getComputedStyle(document.documentElement).getPropertyValue("--color-1-dark"));
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await page.goto("/");
  await expect(page.locator(".site-logo img")).toHaveAttribute(
    "src",
    "/skins/mushroom-forest/logo-horizontal-dark.svg",
  );
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { seen: Set<string> }).seen.size))
    .toBe(1);
});

// Built from the database rather than from files in this project, so an empty
// query renders a page that passes everything above.
test("/about lists the advisors", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator("#advisors ~ .people-grid .people-tile").first()).toBeVisible();
});

/** SQL run against the local database the suite's site reads. */
const sql = (command: string) =>
  promisify(execFile)("node_modules/.bin/wrangler", [
    ...["d1", "execute", "DB", "--local", "--persist-to", LOCAL_STATE],
    ...["--config", "../../packages/database/wrangler.jsonc", "--command", command],
  ]);

test("/about's leadership shows an account that chose to be there, with its title", async ({ page }) => {
  const remove = "DELETE FROM users WHERE id = 'pages-leader'";
  await sql(
    `${remove}; INSERT INTO users (id, email, display_name, bio, photo_key, show_on_leadership)
     VALUES ('pages-leader', 'pages-leader@example.org', 'Lee Leader', 'About Lee.', 'users/lee.png', 1);
     INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES ('pages-leader', 'pages-leader', NULL, 'member');
     INSERT INTO user_titles (user_id, title_id) VALUES ('pages-leader', 'board-chair')`,
  );
  try {
    await page.goto("/about");
    await expect(page.locator(".people-tile", { hasText: "Lee Leader" })).toBeVisible();
    // Its bio, closed until its portrait is chosen, holds the rest.
    const profile = page.locator("#leader-lee-leader");
    await expect(profile).toContainText("Board Chair");
    await expect(profile).toContainText("About Lee.");
  } finally {
    await sql(remove);
  }
});

// Read from the database on request rather than at build time, so a chapter saved
// after the build shows without a deploy: what lets an import on the chapter sites reach the map.
test("/chapters shows a chapter saved after the build", async ({ page }) => {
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

// Only the emailed link's owner subscribes an address, and the link does it once, by its button.
test("a newsletter confirmation link subscribes once", async ({ page }) => {
  const token = `e2e-${Date.now()}`;
  const hash = createHash("sha256").update(token).digest("base64url");
  await sql(
    "INSERT INTO newsletter_confirmations (token_hash, email, expires_at) " +
      `VALUES ('${hash}', 'e2e-subscriber@example.com', datetime('now', '+1 day'))`,
  );
  try {
    await page.goto(`/subscribe?confirm=${token}`);
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page).toHaveURL(/\/subscribe\?confirmed$/);
    await expect(page.getByRole("status")).toContainText("Thank you for subscribing!");

    await page.goto(`/subscribe?confirm=${token}`);
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByRole("alert")).toContainText("That link has expired or was already used.");
  } finally {
    await sql(`DELETE FROM newsletter_confirmations WHERE token_hash = '${hash}'`);
  }
});

// Turnstile is kept from loading, so the form stays as it was handed over instead of sending itself.
test("another page's newsletter sign-up hands its address to /subscribe", async ({ page }) => {
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
  await page.goto("/ecosystem");
  const signup = page.locator(".newsletter-signup");
  await signup.getByLabel("Email").fill("e2e-quick@example.com");
  await signup.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/subscribe$/);
  await expect(page.getByRole("status")).toHaveText("Signing you up…");
  await expect(page.locator("#email")).toHaveValue("e2e-quick@example.com");
});

// The account pages sign in on the accounts host, which this suite doesn't run: apps/chapters'
// e2e suite runs both and signs in through them. Here, only that someone signed out is sent there,
// and that the action routes behind them read as absent.
for (const path of [
  "/admin",
  "/admin/people",
  "/admin/chapters",
  "/admin/roles",
  "/admin/teams",
  "/admin/donations",
  "/admin/library",
  "/account",
  "/members/volunteer",
  "/members/resources",
  "/members/governance",
]) {
  test(`${path} sends someone signed out to sign in`, async ({ request }) => {
    const response = await request.get(path, { headers: { accept: "text/html" }, maxRedirects: 0 });
    expect(response.status()).toBe(302);
    const location = new URL(response.headers().location!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("site")).toBe("website");
    expect(location.searchParams.get("return")).toBe(path);
  });
}

// Anyone may follow /library's links to suggest an item; someone signed out is told on /join
// that suggesting is for members, and offered to log in and come back.
test("/members/library/suggest tells someone signed out it is for members", async ({ page }) => {
  await page.goto("/members/library/suggest?kind=book");
  await expect(page).toHaveURL(/\/join\?members-only=library-book$/);
  const notice = page.getByRole("status").filter({ hasText: "Only members can suggest" });
  const login = new URL((await notice.getByRole("link", { name: "log in" }).getAttribute("href"))!);
  expect(login.pathname).toBe("/login");
  expect(login.searchParams.get("return")).toBe("/members/library/suggest?kind=book");
});

test("the chapter start guide sends someone signed out to /join, which says it's for members", async ({
  page,
}) => {
  await page.goto("/members/chapter-guide");
  await expect(page).toHaveURL(/\/join\?members-only=chapter-guide$/);
  const notice = page.getByRole("status").filter({ hasText: "for members only" });
  const login = new URL((await notice.getByRole("link", { name: "log in" }).getAttribute("href"))!);
  expect(login.searchParams.get("return")).toBe("/members/chapter-guide");
});

// Joining is for someone signed out too, and /members sends anyone who isn't a member to it.
test("/join asks someone signed out to sign up", async ({ page }) => {
  await page.goto("/join");
  await expect(page.getByRole("heading", { name: "Sign up" })).toBeVisible();
  await expect(page.getByLabel("Email (required)")).toBeVisible();
});

test("/join goes past signing up only for a member", async ({ page }) => {
  for (const step of ["welcome", "next"]) {
    await page.goto(`/join?step=${step}`);
    await expect(page).toHaveURL(/\/join\?$/);
  }
});

test("/members sends someone signed out to /join, which says what membership is", async ({ page }) => {
  await page.goto("/members");
  await expect(page).toHaveURL(/\/join$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Become a member!");
  await expect(page.getByRole("button", { name: "I’m already a member" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Subscribe for updates only" })).toHaveAttribute(
    "href",
    "/subscribe",
  );
});

test("the actions read as absent to someone signed out", async ({ request }) => {
  const response = await request.post("/_actions/globalAdmin.reactivateChapter", { maxRedirects: 0 });
  expect(response.status()).toBe(404);
});

test("an address with no page shows the not-found page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not found");
  await expect(page.getByRole("link", { name: "the home page" })).toHaveAttribute("href", "/");
});

/** Placed is not the same as visible: Floating UI moves an element once it has loaded. */
async function expectInsideWindow(element: Locator, width: number) {
  await expect
    .poll(async () => {
      const box = (await element.boundingBox())!;
      return box.x >= 0 && box.x + box.width <= width && box.y >= 0;
    })
    .toBe(true);
}

// Every page's footer, so any page shows it: a tooltip is the one thing on the
// page placed by script, and only a browser can say where it lands.
test("an icon link's tooltip opens on hover and keyboard focus, inside the window", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  const links = page.locator("footer .social a");
  const tooltip = page.locator(".tooltip");

  for (const link of [links.first(), links.last()]) {
    const label = await link.getAttribute("aria-label");
    await link.scrollIntoViewIfNeeded();
    await link.hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveText(label!);
    await expectInsideWindow(tooltip, 360);
  }

  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();

  // A focus after a click is the page's, as a dialog's autofocus is, not the reader's.
  await page.mouse.click(0, 0);
  await links.first().focus();
  // Long enough for a tooltip that was going to open to have opened.
  await page.waitForTimeout(500);
  await expect(tooltip).toBeHidden();

  // Tab first, so the focus that follows is keyboard focus.
  await page.keyboard.press("Tab");
  await links.first().focus();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true });

  test("a tap opens the tooltip of what a tap does nothing else to, and the next closes it", async ({
    page,
  }) => {
    await page.goto("/privacy-policy");
    await page.evaluate(() => {
      const add = (tag: string, words: string) => {
        const element = document.createElement(tag);
        element.textContent = words;
        element.dataset.tooltip = `About ${words}`;
        document.querySelector("main h1")!.insertAdjacentElement("afterend", element);
      };
      add("span", "a portrait");
      add("button", "a control");
    });
    const tooltip = page.locator(".tooltip");
    const portrait = page.getByText("a portrait", { exact: true });

    await portrait.tap();
    await expect(tooltip).toHaveText("About a portrait");
    await expect(tooltip).toBeVisible();
    await portrait.tap();
    await expect(tooltip).toBeHidden();

    await portrait.tap();
    await expect(tooltip).toBeVisible();
    await page.getByRole("button", { name: "a control" }).tap();
    await expect(tooltip).toBeHidden();
    // Long enough for a tooltip that was going to open to have opened.
    await page.waitForTimeout(500);
    await expect(tooltip).toBeHidden();
  });
});

// Where a header menu's panel lands depends on where the window wraps the menu, which only a
// browser knows: whichever way it opens, it opens inside the window.
// And without Floating UI, which a menu mustn't wait for: the stylesheet and a measurement place it.
for (const [width, library] of [
  [360, true],
  [1280, true],
  [360, false],
] as const) {
  test(`the header's menus open inside a ${width}px window${library ? "" : " without Floating UI"}`, async ({
    page,
  }) => {
    if (!library) await page.route("**/_astro/floating-ui*.js", (route) => route.abort());
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const menus = page.locator("header .dropdown-menu:visible");
    expect(await menus.count()).toBeGreaterThan(0);

    for (const menu of await menus.all()) {
      await menu.locator(":scope > summary").click();
      const panel = menu.locator(":scope > .dropdown");
      await expect(panel).toBeVisible();
      await expectInsideWindow(panel, width);
      await page.keyboard.press("Escape");
    }
  });
}

test("/chapters opens a chapter's social tooltips below", async ({ page }) => {
  await sql("DELETE FROM chapters WHERE id = 'e2e-tooltips'");
  await sql(
    "INSERT INTO chapters (id, slug, display_name, visibility, state_code, scope, locality, chapter_level, links) " +
      "VALUES ('e2e-tooltips', 'e2e-tooltips', 'Tooltip Placement Chapter', 'public', 'WY', 'state', '', 'starting', " +
      `'[{"kind":"custom","url":"https://example.com/","label":"Example","membersOnly":false}]')`,
  );
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/chapters#WY");
    const entry = page.locator(".chapter-entry", { hasText: "Tooltip Placement Chapter" });
    const tooltip = page.locator(".tooltip");
    // Placed against its element once Floating UI has loaded, so polled rather than read once.
    const sideOf = async (element: Locator) => {
      const [box, tip] = [(await element.boundingBox())!, (await tooltip.boundingBox())!];
      return tip.y >= box.y + box.height ? "bottom" : "other";
    };

    const social = entry.locator(".chapter-socials a").first();
    await social.hover();
    await expect(tooltip).toHaveText("Example");
    await expect.poll(() => sideOf(social)).toBe("bottom");
  } finally {
    await sql("DELETE FROM chapters WHERE id = 'e2e-tooltips'");
  }
});
