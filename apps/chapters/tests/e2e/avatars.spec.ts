import { expect, test } from "@playwright/test";
import { chapterContext, fetchAsTenant, signupAs } from "./helpers";

// Eight bytes is a whole PNG as far as the upload path is concerned: the type
// is detected by magic number alone (src/lib/r2/imageType.ts).
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test("a photo uploaded on /account is your avatar in the header, and initials stand in without one", async ({
  browser,
}) => {
  const context = await chapterContext(browser, "dc");
  const page = await context.newPage();
  // Joins dc as "Sam Signup", whose public name /join fills from the two.
  await signupAs(page, "avatar-check@example.com", "/signup");

  // Every chapter page's header leads to the account, by the avatar.
  await page.goto("/");
  const headerAvatar = page.locator('.site-header a[href="/account"] .portrait');
  await expect(headerAvatar.locator(".initials")).toHaveAttribute("data-initials", "SS");

  await page.goto("/account");
  const accountAvatar = page.locator(".photo-card .portrait");
  await expect(accountAvatar.locator(".initials")).toHaveAttribute("data-initials", "SS");
  await expect(page.getByRole("button", { name: "Remove photo" })).toHaveCount(0);

  await page.setInputFiles("#photo", { name: "me.html", mimeType: "text/html", buffer: PNG_SIGNATURE });
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.locator("p[role=status]")).toContainText("Saved.");

  // The render answering the upload shows it, rather than the session's
  // snapshot from before the save.
  const photo = accountAvatar.locator("img");
  await expect(photo).toHaveAttribute("src", /^\/photos\/users\/[0-9a-f-]+\.png$/);
  const src = (await photo.getAttribute("src"))!;
  const served = await fetchAsTenant(context, "dc", src);
  expect(served.status()).toBe(200);
  // Typed from its bytes, not from what the browser claimed.
  expect(served.headers()["content-type"]).toBe("image/png");

  await page.goto("/");
  await expect(headerAvatar.locator("img")).toHaveAttribute("src", src);

  await page.goto("/account");
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.locator("p[role=status]")).toContainText("Saved.");
  await expect(accountAvatar.locator(".initials")).toHaveAttribute("data-initials", "SS");
  // A removed upload is deleted, not merely unlinked.
  expect((await fetchAsTenant(context, "dc", src)).status()).toBe(404);

  await context.close();
});
