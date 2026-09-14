import { test, expect } from "@playwright/test";
import { chapterContext, loginAs, signupAs } from "./helpers";

test("a global admin can add a chapter and see it listed", async ({ browser }) => {
  const context = await chapterContext(browser, "local");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto("/admin/chapters");
  await page.fill("#slug", "boston");
  await page.fill("#displayName", "Boston Chapter");
  await page.click('button[type="submit"]:has-text("Add")');

  await page.goto("/admin/chapters");
  await expect(page.locator("body")).toContainText("Boston Chapter");

  // The new chapter is immediately routable.
  const chapterCtx = await chapterContext(browser, "boston");
  const chapterPage = await chapterCtx.newPage();
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("Boston Chapter");

  await context.close();
  await chapterCtx.close();
});

test("a global admin can rename a chapter, and its site follows", async ({ browser }) => {
  const context = await chapterContext(browser, "local");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto("/admin/chapters");
  await page.fill("#slug", "austin");
  await page.fill("#displayName", "Austin Chpater");
  await page.click('button[type="submit"]:has-text("Add")');

  await page.goto("/admin/chapters");
  const card = page.locator(".card").filter({ hasText: "Austin Chpater" });
  await card.locator('input[name="displayName"]').fill("Austin Chapter");
  await card.locator('button:has-text("Rename")').click();

  await page.goto("/admin/chapters");
  await expect(page.locator("body")).toContainText("Austin Chapter");

  // The name is the chapter's heading; the subdomain it is reached at is not
  // part of the rename, so the site is still exactly where it was.
  const chapterCtx = await chapterContext(browser, "austin");
  const chapterPage = await chapterCtx.newPage();
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("Austin Chapter");

  await context.close();
  await chapterCtx.close();
});

test("a global admin can remove a chapter, taking its site offline", async ({ browser }) => {
  const context = await chapterContext(browser, "local");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto("/admin/chapters");
  await page.fill("#slug", "portland");
  await page.fill("#displayName", "Portland Chapter");
  await page.click('button[type="submit"]:has-text("Add")');

  await page.goto("/admin/chapters");
  const card = page.locator(".card").filter({ hasText: "Portland Chapter" });
  await card.locator('button:has-text("Remove")').click();

  const chapterCtx = await chapterContext(browser, "portland");
  const chapterPage = await chapterCtx.newPage();
  await chapterPage.goto("/");
  await expect(chapterPage.locator("h1")).toContainText("This site isn't available");

  await context.close();
  await chapterCtx.close();
});

test("a global admin can grant and revoke global admin", async ({ browser }) => {
  const context = await chapterContext(browser, "local");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto("/admin/roles");
  await page.fill("#email", "second-root@example.com");
  await page.click('button[type="submit"]:has-text("Grant global admin")');

  await page.goto("/admin/roles");
  const card = page.locator(".card").filter({ hasText: "second-root@example.com" });
  await expect(card).toHaveCount(1);

  await card.locator('button:has-text("Revoke")').click();
  await page.goto("/admin/roles");
  await expect(page.locator(".card").filter({ hasText: "second-root@example.com" })).toHaveCount(0);

  await context.close();
});

test("a global admin can grant a role on a specific chapter", async ({ browser }) => {
  const context = await chapterContext(browser, "local");
  const page = await context.newPage();
  await loginAs(page, "global@example.com");

  await page.goto("/admin/roles");
  await page.selectOption("#chapterId", { label: "DC Chapter" });
  await page.fill("#email2", "granted-from-global@example.com");
  await page.selectOption("#role", "editor");
  // Exact match: ":has-text('Grant')" would also match "Grant global admin".
  await page.getByRole("button", { name: "Grant", exact: true }).click();

  // Verify on the chapter's own roles page.
  const dcContext = await chapterContext(browser, "dc");
  const dcPage = await dcContext.newPage();
  await loginAs(dcPage, "admin@example.com");
  await dcPage.goto("/admin/roles");
  await expect(dcPage.locator("tbody tr", { hasText: "granted-from-global@example.com" })).toContainText(
    "editor",
  );

  await context.close();
  await dcContext.close();
});

test("an approval-required signup can be approved by a chapter admin", async ({ browser }) => {
  // The SF chapter is seeded with requires_approval = 1.
  const applicantContext = await chapterContext(browser, "sf");
  const applicantPage = await applicantContext.newPage();
  await signupAs(applicantPage, "sf-applicant@example.com");
  await expect(applicantPage).toHaveURL(/\/signup\/pending/);

  const adminContext = await chapterContext(browser, "local");
  const adminPage = await adminContext.newPage();
  await loginAs(adminPage, "global@example.com");

  // Global admins can act on any chapter's roles page via the SSO handoff.
  const sfContext = await chapterContext(browser, "sf");
  const sfPage = await sfContext.newPage();
  await loginAs(sfPage, "global@example.com");
  await sfPage.goto("/admin/roles");

  const request = sfPage.locator(".card").filter({ hasText: "sf-applicant@example.com" });
  await expect(request).toHaveCount(1);
  await request.locator('button:has-text("Approve")').click();

  await sfPage.goto("/admin/roles");
  // Pending queue is now empty and the applicant holds the member role.
  await expect(sfPage.locator(".card").filter({ hasText: "sf-applicant@example.com" })).toHaveCount(0);
  await expect(sfPage.locator("tbody tr", { hasText: "sf-applicant@example.com" })).toContainText("member");

  await applicantContext.close();
  await adminContext.close();
  await sfContext.close();
});

// Regression: /global/* is the middleware's internal rewrite target, not a
// public URL. A chapter subdomain requesting it directly must not reach the
// global admin pages — and neither host may serve them under a second URL.
test("the internal /global/* rewrite target isn't reachable directly", async ({ browser }) => {
  const globalContext = await chapterContext(browser, "local");
  const globalPage = await globalContext.newPage();
  await loginAs(globalPage, "global@example.com");

  const chapterContextForDc = await chapterContext(browser, "dc");
  const chapterPage = await chapterContextForDc.newPage();
  await loginAs(chapterPage, "global@example.com");

  for (const path of ["/global", "/global/admin", "/global/admin/chapters", "/global/admin/roles"]) {
    const fromGlobal = await globalPage.goto(path);
    expect(fromGlobal!.status(), `${path} on the global host`).toBe(404);

    const fromChapter = await chapterPage.goto(path);
    expect(fromChapter!.status(), `${path} on a chapter host`).toBe(404);
  }

  // The rewrite itself still works — the block is on the incoming path only.
  const canonical = await globalPage.goto("/admin/chapters");
  expect(canonical!.status()).toBe(200);
  await expect(globalPage.locator("h1")).toHaveText("Chapters");

  await globalContext.close();
  await chapterContextForDc.close();
});
