import { test, expect } from "@playwright/test";
import { chapterContext, cookieHeader, loginAs } from "./helpers";

test("a global admin can SSO-jump from local admin into a chapter without a shared cookie", async ({
  browser,
}) => {
  const globalContext = await chapterContext(browser, "local");
  const globalPage = await globalContext.newPage();
  await loginAs(globalPage, "global@example.com");

  const handoffRes = await globalPage.request.get("/api/handoff/chapter-dc", {
    headers: { Cookie: await cookieHeader(globalContext) },
    maxRedirects: 0,
  });
  expect(handoffRes.status()).toBe(302);
  const location = handoffRes.headers()["location"];
  expect(location).toContain("/api/auth/sso?token=");
  const token = new URL(location!).searchParams.get("token");
  expect(token).toBeTruthy();

  // The handoff cookie session lives only on the "local" context/host — a
  // fresh "dc" context has no cookies yet, proving the session isn't shared.
  const dcContext = await chapterContext(browser, "dc");
  const dcPage = await dcContext.newPage();
  const cookiesBefore = await dcContext.cookies();
  expect(cookiesBefore.filter((c) => c.name === "session")).toHaveLength(0);

  await dcPage.goto(`/api/auth/sso?token=${encodeURIComponent(token!)}`);
  await expect(dcPage).toHaveURL(/\/admin/);
  await expect(dcPage.locator("text=global@example.com")).toBeVisible();

  await globalContext.close();
  await dcContext.close();
});

test("a handoff token can only be used once", async ({ browser }) => {
  const globalContext = await chapterContext(browser, "local");
  const globalPage = await globalContext.newPage();
  await loginAs(globalPage, "global@example.com");

  const handoffRes = await globalPage.request.get("/api/handoff/chapter-dc", {
    headers: { Cookie: await cookieHeader(globalContext) },
    maxRedirects: 0,
  });
  const token = new URL(handoffRes.headers()["location"]!).searchParams.get("token")!;

  const dcContext = await chapterContext(browser, "dc");
  const dcPage = await dcContext.newPage();
  await dcPage.goto(`/api/auth/sso?token=${encodeURIComponent(token)}`);
  await expect(dcPage).toHaveURL(/\/admin/);

  const secondContext = await chapterContext(browser, "dc");
  const secondPage = await secondContext.newPage();
  await secondPage.goto(`/api/auth/sso?token=${encodeURIComponent(token)}`);
  await expect(secondPage).toHaveURL(/error=invalid_handoff/);

  await globalContext.close();
  await dcContext.close();
  await secondContext.close();
});
