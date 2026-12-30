import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { test, expect } from "@playwright/test";
import { chapterContext, fetchAsTenant, loginAs, signupAs } from "./helpers";

// Eight bytes is a whole PNG as far as the upload path is concerned: the type
// is detected by magic number alone (packages/accounts' accounts/imageType.ts).
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * These exercise the admin forms end to end — submit, then re-read the page
 * to confirm the change actually landed. The earlier suite only checked
 * navigation and gating, which is why every mutation being dead (actions
 * declared without `accept: "form"`, so they rejected FormData outright)
 * went unnoticed: the pages rendered fine, the buttons just did nothing.
 */

test("a chapter admin can open the pages they have capabilities for", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  // Regression: the chapter id was read from a locals field that never
  // existed, so a chapter's own admin got 403 on all of these.
  for (const path of ["/members", "/settings"]) {
    const res = await page.goto(path);
    expect(res?.status(), `${path} should be reachable by a chapter admin`).toBe(200);
  }

  await context.close();
});

test("removing someone from the Members page takes them out of the chapter, after asking", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/members");
  await page.fill("#email", "temp-member@example.com");
  await page.selectOption("#role", "member");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Added to the chapter.");

  // Your own row offers no way to remove yourself.
  await page.goto("/members?q=admin@example.com");
  await expect(
    page
      .locator("tbody tr", { hasText: "admin@example.com" })
      .first()
      .getByRole("link", { name: /^Remove/ }),
  ).toHaveCount(0);

  await page.goto("/members?q=temp-member");
  const row = page.locator("tbody tr", { hasText: "temp-member@example.com" });
  await row.getByRole("link", { name: /^Remove/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Remove from chapter" }).click();

  await expect(page.getByRole("status")).toHaveText("Removed from the chapter.");
  await expect(row).toHaveCount(0);

  await context.close();
});

test("saving the admin page updates the public one", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/settings");
  const description = page.locator("#details").getByRole("textbox", { name: "Description" });
  await description.fill("A brand new description for the DC chapter.");
  await page.click('button:has-text("Save details")');
  await page.goto("/");
  await expect(page.locator("main")).toContainText("A brand new description for the DC chapter.");

  // An emptied field arrives as null from Astro's form parsing; the schema
  // has to tolerate that or the whole save is rejected with no feedback.
  await page.goto("/settings");
  await description.fill("");
  await page.click('button:has-text("Save details")');
  await page.goto("/settings");
  await expect(description).toHaveText("");

  // The zone has no visible effect until the chapter has events, so check it
  // where it is stored rather than rendered.
  await page.selectOption("#timezone", "America/Denver");
  await page.click('button:has-text("Save other settings")');
  await page.goto("/settings");
  await expect(page.locator("#timezone")).toHaveValue("America/Denver");

  await context.close();
});

test("a member adds an image to the gallery, which only members can open", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await signupAs(page, "gallery-check@example.com");

  await page.goto("/members");
  await page.setInputFiles("#photo", { name: "meeting.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Upload image" }).click();
  await expect(page.getByRole("status")).toHaveText("Gallery updated.");

  const image = page.locator(".photo img").first();
  const src = (await image.getAttribute("src"))!;
  expect(src).toMatch(/^\/media\/chapters\/dc\/members\/gallery\/.+\.png$/);
  expect((await fetchAsTenant(context, "dc", src)).status()).toBe(200);
  const visitor = await chapterContext(browser, "dc");
  expect((await fetchAsTenant(visitor, "dc", src)).status()).toBe(404);
  await visitor.close();

  await page
    .getByRole("link", { name: /^Remove the image/ })
    .first()
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove image" }).click();
  await expect(page.locator(`.photo img[src="${src}"]`)).toHaveCount(0);

  await context.close();
});

/*
 * The Events section is which Google Calendar, and which Luma calendar, this
 * chapter's meetings live on. Setting a real Google one reaches calendar.google.com to check
 * it is publicly readable, which a browser test must not depend on — so what
 * is pinned here is everything around that fetch: who may edit the field, the
 * refusal of input that never gets as far as a fetch, and disconnecting,
 * which skips the check because there is nothing to verify. The fetch itself
 * is covered against a mocked one in tests/unit/google-calendar.spec.ts.
 */

test("an editor can edit the chapter's calendar field", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "editor@example.com");

  // chapter.events.calendar.edit rides with EVENT_MANAGEMENT, which an editor
  // holds as well as an admin.
  await page.goto("/settings");
  await expect(page.locator("#googleCalendarUrl")).toHaveValue("dc-seed@group.calendar.google.com");

  await context.close();
});

test("a link that isn't a calendar is refused before anything is stored", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "editor@example.com");

  await page.goto("/settings");
  await page.fill("#googleCalendarUrl", "https://example.com/not-a-calendar");
  await page.click('button:has-text("Save calendar")');

  // Rejected by the parser, so no fetch was attempted and the stored id is
  // untouched.
  await expect(page.locator('[role="alert"]')).toContainText("doesn't look like a Google Calendar");
  await page.goto("/settings");
  await expect(page.locator("#googleCalendarUrl")).toHaveValue("dc-seed@group.calendar.google.com");

  await context.close();
});

// Disconnecting a calendar is checked in form-saves.spec.ts instead, where
// the assertion that matters is made without navigating away first. Only one
// spec can do it: NYC's seeded calendar is the one chapter's nothing else
// reads, and setting one back would have to reach Google.

// Run as the e2e servers' own setup runs its seed: through wrangler, against the local database.
const sql = (command: string) =>
  promisify(execFile)("npx", ["wrangler", "d1", "execute", "DB", "--local", "--command", command]);

test("the Members page's portraits have no tooltip, as each name is beside its portrait", async ({
  browser,
}) => {
  // A member with a name: an unnamed one's portrait never has a tooltip to leave out.
  await sql(
    "INSERT INTO users (id, email, display_name) VALUES ('user-named-dc', 'named-dc@example.com', 'Dana Ruiz'); " +
      "INSERT INTO user_roles (id, user_id, chapter_id, role) VALUES ('role-named-dc', 'user-named-dc', 'chapter-dc', 'member');",
  );
  const context = await chapterContext(browser, "dc");
  try {
    const page = await context.newPage();
    await loginAs(page, "admin@example.com");

    await page.goto("/members?q=named-dc@example.com");
    const row = page.locator("tbody tr", { hasText: "Dana Ruiz" });
    await expect(row.locator(".portrait")).toBeVisible();
    await expect(row.locator(".portrait")).not.toHaveAttribute("data-tooltip");
  } finally {
    await context.close();
    await sql(
      "DELETE FROM user_roles WHERE id = 'role-named-dc'; DELETE FROM users WHERE id = 'user-named-dc';",
    );
  }
});
