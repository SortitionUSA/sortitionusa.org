import { expect, test } from "@playwright/test";
import { chapterContext, loginAs } from "./helpers";

test("a members-only link is on About for a member and nowhere for a visitor", async ({ browser }) => {
  const admin = await chapterContext(browser, "dc");
  const page = await admin.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  await page.fill("#link_signal_url", "signal.group/#CjQKIAbc");
  await page.check('input[name="link_signal_members_only"]');
  await page.fill("#link_bluesky_url", "https://bsky.app/profile/dc.bsky.social");
  await page.click('button[type="submit"]:has-text("Save changes")');
  await expect(page.locator("p[role=status]")).toContainText("Saved.");
  // Stored with the scheme the share sheet left off.
  await expect(page.locator("#link_signal_url")).toHaveValue("https://signal.group/#CjQKIAbc");

  await page.goto("/about");
  const memberLinks = page.locator(".links a");
  await expect(memberLinks).toHaveCount(2);
  await expect(memberLinks.nth(0)).toHaveAttribute("href", "https://signal.group/#CjQKIAbc");
  await expect(memberLinks.nth(0)).toContainText("Members only");
  await expect(memberLinks.nth(1)).toHaveAttribute("href", "https://bsky.app/profile/dc.bsky.social");

  const visitor = await chapterContext(browser, "dc");
  const anonymous = await visitor.newPage();
  await anonymous.goto("/about");
  await expect(anonymous.locator(".links a")).toHaveCount(1);
  await expect(anonymous.locator(".links a")).toHaveAttribute(
    "href",
    "https://bsky.app/profile/dc.bsky.social",
  );
  expect(await anonymous.content()).not.toContain("signal.group");
  await visitor.close();

  // Leave DC as the seed made it for every test after this one.
  await page.goto("/admin/design");
  await page.fill("#link_signal_url", "");
  await page.uncheck('input[name="link_signal_members_only"]');
  await page.fill("#link_bluesky_url", "");
  await page.click('button[type="submit"]:has-text("Save changes")');
  await expect(page.locator("p[role=status]")).toContainText("Saved.");

  await page.goto("/about");
  // Nothing set, so no heading over an empty list.
  await expect(page.locator(".links")).toHaveCount(0);

  await admin.close();
});

test("a link that isn't https is refused with the field named", async ({ browser }) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  await loginAs(page, "admin@example.com");

  await page.goto("/admin/design");
  await page.fill("#link_whatsapp_url", "javascript:alert(1)");
  await page.click('button[type="submit"]:has-text("Save changes")');
  await expect(page.locator("p[role=alert]")).toContainText("WhatsApp");

  await page.goto("/about");
  await expect(page.locator(".links")).toHaveCount(0);

  await context.close();
});
