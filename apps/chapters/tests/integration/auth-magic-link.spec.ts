import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter } from "../helpers/seed";
import { fakeContext, createCookieJar } from "../helpers/fakeContext";
import { POST as requestMagicLinkRoute } from "../../src/pages/api/auth/magic-link";
import { GET as verifyRoute, POST as verifyConfirmRoute } from "../../src/pages/api/auth/verify";
import { GET as lastTokenRoute } from "../../src/pages/api/test/last-token";
import { SSO_HINT_COOKIE } from "../../src/lib/auth/alignment";
import { SESSION_COOKIE_NAME } from "../../src/lib/auth/session";
import { getUserByEmail } from "../../src/lib/db/users";
import { getUserRoles } from "../../src/lib/db/roles";
import { isNationalMember } from "../../src/lib/rbac/authorize";

/**
 * Authentication moved to the global host: a chapter's /login and /signup are
 * redirects, and the chapter it started from travels as a form field and then
 * on the token row. So every request here is addressed to local.* with a
 * global tenant, and the chapter is named rather than implied by the Host.
 */
const GLOBAL = { kind: "global" as const };

function formRequest(url: string, fields: Record<string, string>): Request {
  return new Request(url, {
    method: "POST",
    body: new URLSearchParams(fields),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}

describe("magic link auth flow", () => {
  it("login is a no-op for an unknown email, signup creates a user and grants member", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "dc", displayName: "DC Chapter" },
      { acceptingMembers: true },
    );

    const loginRes = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://chapters.sortitionusa.org/api/auth/magic-link", {
          email: "ghost@example.com",
          purpose: "login",
          chapter: chapter.slug,
        }),
        tenant: GLOBAL,
      }) as never,
    );
    expect(loginRes.status).toBe(302);
    expect(loginRes.headers.get("location")).toBe("/login?sent=1&chapter=dc");

    const missingDebug = await lastTokenRoute(
      fakeContext({
        request: new Request(
          "https://chapters.sortitionusa.org/api/test/last-token?email=ghost@example.com&purpose=login",
        ),
        tenant: GLOBAL,
      }) as never,
    );
    expect(missingDebug.status).toBe(404);

    const signupRes = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://chapters.sortitionusa.org/api/auth/magic-link", {
          email: "new@example.com",
          purpose: "signup",
          chapter: chapter.slug,
        }),
        tenant: GLOBAL,
      }) as never,
    );
    expect(signupRes.status).toBe(302);
    expect(signupRes.headers.get("location")).toBe("/signup?sent=1&chapter=dc");

    const tokenRes = await lastTokenRoute(
      fakeContext({
        request: new Request(
          "https://chapters.sortitionusa.org/api/test/last-token?email=new@example.com&purpose=signup",
        ),
        tenant: GLOBAL,
      }) as never,
    );
    expect(tokenRes.status).toBe(200);
    const { token } = await tokenRes.json<{ token: string }>();

    // A browser with no session and no history with this account confirms
    // first — see tests/integration/login-csrf.spec.ts for why.
    const cookies = createCookieJar();
    const promptRes = await verifyRoute(
      fakeContext({
        request: new Request(`https://chapters.sortitionusa.org/api/auth/verify?token=${token}`),
        tenant: GLOBAL,
        cookies,
      }) as never,
    );
    expect(promptRes.status).toBe(200);
    expect(cookies.writes.some((w) => w.name === SESSION_COOKIE_NAME)).toBe(false);

    const verifyRes = await verifyConfirmRoute(
      fakeContext({
        request: formRequest("https://chapters.sortitionusa.org/api/auth/verify", { token }),
        tenant: GLOBAL,
        cookies,
      }) as never,
    );
    expect(verifyRes.status).toBe(302);
    expect(cookies.writes.some((w) => w.name === SESSION_COOKIE_NAME && !w.deleted)).toBe(true);

    // Signing in on the global host is an event every chapter aligns against.
    expect(cookies.writes.some((w) => w.name === SSO_HINT_COOKIE && !w.deleted)).toBe(true);

    // And the browser is handed straight on to the chapter it signed up from,
    // rather than being left on the global host.
    const location = verifyRes.headers.get("location") ?? "";
    expect(location.startsWith("https://dc.sortitionusa.org/api/auth/sso?")).toBe(true);
    expect(new URL(location).searchParams.get("token")).toBeTruthy();

    // The same token cannot be replayed.
    const replay = await verifyRoute(
      fakeContext({
        request: new Request(`https://chapters.sortitionusa.org/api/auth/verify?token=${token}`),
        tenant: GLOBAL,
      }) as never,
    );
    expect(replay.headers.get("location")).toBe("/login?error=invalid_token");
  });

  it("a signup naming no chapter makes a national member, in no chapter, sent to the global host's root", async () => {
    const res = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://chapters.sortitionusa.org/api/auth/magic-link", {
          email: "national-signup@example.com",
          purpose: "signup",
        }),
        tenant: GLOBAL,
      }) as never,
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/signup?sent=1");

    const tokenRes = await lastTokenRoute(
      fakeContext({
        request: new Request(
          "https://chapters.sortitionusa.org/api/test/last-token?email=national-signup@example.com&purpose=signup",
        ),
        tenant: GLOBAL,
      }) as never,
    );
    const { token } = await tokenRes.json<{ token: string }>();

    const cookies = createCookieJar();
    const verifyRes = await verifyConfirmRoute(
      fakeContext({
        request: formRequest("https://chapters.sortitionusa.org/api/auth/verify", { token }),
        tenant: GLOBAL,
        cookies,
      }) as never,
    );
    expect(verifyRes.status).toBe(302);
    expect(verifyRes.headers.get("location")).toBe("/");
    expect(cookies.writes.some((w) => w.name === SESSION_COOKIE_NAME && !w.deleted)).toBe(true);

    const user = await getUserByEmail(env.DB, "national-signup@example.com");
    const roles = await getUserRoles(env.DB, user!.id);
    expect(isNationalMember(roles)).toBe(true);
    expect(roles.every((r) => r.chapter_id === null)).toBe(true);
  });

  it("a signup naming a chapter that doesn't exist is refused, not made national", async () => {
    const res = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://chapters.sortitionusa.org/api/auth/magic-link", {
          email: "typo@example.com",
          purpose: "signup",
          chapter: "no-such-chapter",
        }),
        tenant: GLOBAL,
      }) as never,
    );
    expect(res.status).toBe(404);
  });

  it("signup is rejected for a chapter that isn't accepting members", async () => {
    // New chapters take members, but one that had closed itself before the
    // control was removed still has to turn sign-ups away.
    const chapter = await seedChapter(
      env.DB,
      { slug: "closed", displayName: "Closed Chapter" },
      { acceptingMembers: false },
    );

    const res = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://chapters.sortitionusa.org/api/auth/magic-link", {
          email: "someone@example.com",
          purpose: "signup",
          chapter: chapter.slug,
        }),
        tenant: GLOBAL,
      }) as never,
    );
    expect(res.status).toBe(404);
  });

  it("a chapter host issues no links of its own", async () => {
    // The chapter pages redirect to the global host; if these routes stayed
    // reachable per-chapter there would be a second, unaligned way in.
    const chapter = await seedChapter(env.DB, { slug: "dc3", displayName: "DC3" });
    const tenant = { kind: "chapter" as const, chapter };

    const issued = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://dc3.sortitionusa.org/api/auth/magic-link", {
          email: "someone@example.com",
          purpose: "login",
        }),
        tenant,
      }) as never,
    );
    expect(issued.status).toBe(404);

    const verified = await verifyRoute(
      fakeContext({
        request: new Request("https://dc3.sortitionusa.org/api/auth/verify?token=whatever"),
        tenant,
      }) as never,
    );
    expect(verified.status).toBe(404);
  });

  it("verify rejects an invalid token", async () => {
    const res = await verifyRoute(
      fakeContext({
        request: new Request("https://chapters.sortitionusa.org/api/auth/verify?token=not-a-real-token"),
        tenant: GLOBAL,
      }) as never,
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/login?error=invalid_token");
  });
});
