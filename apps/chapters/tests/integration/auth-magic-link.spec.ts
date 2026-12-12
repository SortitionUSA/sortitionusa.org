import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext, createCookieJar } from "../helpers/fakeContext";
import { POST as requestMagicLinkRoute } from "../../src/pages/api/auth/magic-link";
import { GET as verifyRoute, POST as verifyConfirmRoute } from "../../src/pages/api/auth/verify";
import { GET as lastTokenRoute } from "../../src/pages/api/test/last-token";
import { SSO_HINT_COOKIE } from "@sortitionusa/accounts/auth/alignment";
import { SESSION_COOKIE_NAME } from "@sortitionusa/accounts/auth/session";
import { getUserByEmail } from "@sortitionusa/accounts/db/users";
import { getUserRoles, revokeRole } from "@sortitionusa/accounts/db/roles";
import { isNationalMember } from "@sortitionusa/accounts/rbac/authorize";
import { createMembershipRequest } from "@sortitionusa/accounts/db/membership";
import { finishJoin, getUnfinishedJoin, startJoin } from "@sortitionusa/accounts/db/joinProgress";

/**
 * Authentication moved to the accounts host: a chapter's /login and /signup are
 * redirects, and the chapter it started from travels as a form field and then
 * on the token row. So every request here is addressed to local.* with a
 * global tenant, and the chapter is named rather than implied by the Host.
 */
const GLOBAL = { kind: "global" as const };

/** Where a handoff URL sends the browser, and the page it returns to there. */
function handoffTo(location: string | null): { origin: string; path: string; return: string | null } {
  const url = new URL(location ?? "");
  return { origin: url.origin, path: url.pathname, return: url.searchParams.get("return") };
}

/** The token the dev-only route captured for an address, in place of an email. */
async function lastToken(email: string, purpose: "login" | "signup"): Promise<string> {
  const res = await lastTokenRoute(
    fakeContext({
      request: new Request(
        `https://accounts.sortitionusa.org/api/test/last-token?${new URLSearchParams({ email, purpose })}`,
      ),
      tenant: GLOBAL,
    }) as never,
  );
  return (await res.json<{ token: string }>()).token;
}

function formRequest(url: string, fields: Record<string, string>): Request {
  return new Request(url, {
    method: "POST",
    body: new URLSearchParams(fields),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}

/** Logs `email` in from the form, with `fields`, and confirms the link: where each answered. */
async function logIn(email: string, fields: Record<string, string>) {
  const sent = await requestMagicLinkRoute(
    fakeContext({
      request: formRequest("https://accounts.sortitionusa.org/api/auth/magic-link", {
        email,
        purpose: "login",
        ...fields,
      }),
      tenant: GLOBAL,
    }) as never,
  );
  const token = await lastToken(email, "login");
  const verified = await verifyConfirmRoute(
    fakeContext({
      request: formRequest("https://accounts.sortitionusa.org/api/auth/verify", { token }),
      tenant: GLOBAL,
      cookies: createCookieJar(),
    }) as never,
  );
  return { sent: sent.headers.get("location"), verified: verified.headers.get("location") };
}

describe("magic link auth flow", () => {
  it("login is a no-op for an unknown email, and a confirmed signup makes a user, signed in, sent to /join", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "dc", displayName: "DC Chapter" },
      { acceptingMembers: true },
    );

    const loginRes = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/magic-link", {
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
          "https://accounts.sortitionusa.org/api/test/last-token?email=ghost@example.com&purpose=login",
        ),
        tenant: GLOBAL,
      }) as never,
    );
    expect(missingDebug.status).toBe(404);

    const signupRes = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/magic-link", {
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
          "https://accounts.sortitionusa.org/api/test/last-token?email=new@example.com&purpose=signup",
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
        request: new Request(`https://accounts.sortitionusa.org/api/auth/verify?token=${token}`),
        tenant: GLOBAL,
        cookies,
      }) as never,
    );
    expect(promptRes.status).toBe(200);
    expect(cookies.writes.some((w) => w.name === SESSION_COOKIE_NAME)).toBe(false);

    const verifyRes = await verifyConfirmRoute(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/verify", { token }),
        tenant: GLOBAL,
        cookies,
      }) as never,
    );
    expect(verifyRes.status).toBe(302);
    expect(cookies.writes.some((w) => w.name === SESSION_COOKIE_NAME && !w.deleted)).toBe(true);

    // Signing in on the accounts host is an event every chapter aligns against.
    expect(cookies.writes.some((w) => w.name === SSO_HINT_COOKIE && !w.deleted)).toBe(true);

    // Not a member of anything yet: becoming one is the website's /join (its
    // local WEBSITE_ORIGIN in wrangler.jsonc), which carries the chapter it
    // started from. Handed over signed in, in one hop.
    expect(handoffTo(verifyRes.headers.get("location"))).toEqual({
      origin: "http://localhost:4322",
      path: "/api/auth/sso",
      return: "/join?chapter=dc",
    });
    const user = await getUserByEmail(env.DB, "new@example.com");
    expect(await getUserRoles(env.DB, user!.id)).toEqual([]);
    // Following the link mailed to the address proved it.
    expect(user!.email_verified).toBe(1);

    // The same token cannot be replayed.
    const replay = await verifyRoute(
      fakeContext({
        request: new Request(`https://accounts.sortitionusa.org/api/auth/verify?token=${token}`),
        tenant: GLOBAL,
      }) as never,
    );
    expect(replay.headers.get("location")).toBe("/login?error=invalid_token");
  });

  it("a confirmed signup naming no chapter is sent to /join, a member of nothing yet", async () => {
    const res = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/magic-link", {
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
          "https://accounts.sortitionusa.org/api/test/last-token?email=national-signup@example.com&purpose=signup",
        ),
        tenant: GLOBAL,
      }) as never,
    );
    const { token } = await tokenRes.json<{ token: string }>();

    const cookies = createCookieJar();
    const verifyRes = await verifyConfirmRoute(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/verify", { token }),
        tenant: GLOBAL,
        cookies,
      }) as never,
    );
    expect(verifyRes.status).toBe(302);
    expect(handoffTo(verifyRes.headers.get("location"))).toEqual({
      origin: "http://localhost:4322",
      path: "/api/auth/sso",
      return: "/join",
    });
    expect(cookies.writes.some((w) => w.name === SESSION_COOKIE_NAME && !w.deleted)).toBe(true);

    const user = await getUserByEmail(env.DB, "national-signup@example.com");
    expect(isNationalMember(await getUserRoles(env.DB, user!.id))).toBe(false);
  });

  it("a login comes back to the page it started from, on the site it started from, in one handoff", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc-return", displayName: "DC Return" });
    const user = await seedUser(env.DB, "returning@example.com");
    await seedRole(env.DB, user.id, chapter.id, "member");
    // Made by naming the address, as a grant does: nobody has shown they hold it yet.
    expect(user.email_verified).toBe(0);

    const login = (fields: Record<string, string>) => logIn(user.email, fields);

    const website = await login({ site: "website", return: "/admin/members" });
    expect((await getUserByEmail(env.DB, user.email))!.email_verified).toBe(1);
    expect(website.sent).toBe("/login?sent=1&site=website&return=%2Fadmin%2Fmembers");
    expect(handoffTo(website.verified)).toEqual({
      origin: "http://localhost:4322",
      path: "/api/auth/sso",
      return: "/admin/members",
    });

    const onChapter = await login({ chapter: chapter.slug, return: "/events" });
    expect(handoffTo(onChapter.verified)).toEqual({
      origin: "https://dc-return.sortitionusa.org",
      path: "/api/auth/sso",
      return: "/events",
    });

    // A path names a page on the site it came with, never somewhere else.
    expect(handoffTo((await login({ site: "website", return: "//evil.example" })).verified).return).toBe("/");
    // A chapter that names nothing takes its path with it: never a page here.
    expect((await login({ chapter: "no-such-chapter", return: "/events" })).verified).toBe("/");
    // With no site, it is a page here.
    expect((await login({ return: "/api/oidc/authorize?x=1" })).verified).toBe("/api/oidc/authorize?x=1");
  });

  it("a login for a chapter or the website while a join is unfinished carries on at /join's welcome", async () => {
    const chapter = await seedChapter(env.DB, { slug: "sf-resume", displayName: "SF Resume" });
    const user = await seedUser(env.DB, "resumes@example.com");
    await seedRole(env.DB, user.id, null, "member");
    await createMembershipRequest(env.DB, user.id, chapter.id);
    await startJoin(env.DB, user.id, chapter.id);

    const login = async () =>
      handoffTo((await logIn(user.email, { chapter: chapter.slug, return: "/events" })).verified);

    const resumed = {
      origin: "http://localhost:4322",
      path: "/api/auth/sso",
      return: "/join?chapter=sf-resume&step=welcome&pending=1",
    };
    expect(await login()).toEqual(resumed);
    expect(handoffTo((await logIn(user.email, { site: "website", return: "/members" })).verified)).toEqual(
      resumed,
    );
    // A sign-in for a page here finishes what it started: the wiki's, say.
    expect((await logIn(user.email, { return: "/api/oidc/authorize?x=1" })).verified).toBe(
      "/api/oidc/authorize?x=1",
    );

    // Answered or skipped, and approved since: back to where each login was for.
    await finishJoin(env.DB, user.id);
    await seedRole(env.DB, user.id, chapter.id, "member");
    expect(await login()).toEqual({
      origin: "https://sf-resume.sortitionusa.org",
      path: "/api/auth/sso",
      return: "/events",
    });
  });

  it("an unfinished join outlives a chapter deleted since, as a national one", async () => {
    const chapter = await seedChapter(env.DB, { slug: "gone", displayName: "Gone" });
    const user = await seedUser(env.DB, "outlives@example.com");
    await seedRole(env.DB, user.id, null, "member");
    await startJoin(env.DB, user.id, chapter.id);
    await env.DB.prepare("DELETE FROM chapters WHERE id = ?").bind(chapter.id).run();
    expect(await getUnfinishedJoin(env.DB, user.id)).toEqual({ chapterSlug: null, awaitingApproval: false });
  });

  it("an unfinished join resumes nothing once the membership is revoked", async () => {
    const user = await seedUser(env.DB, "revoked-joiner@example.com");
    await seedRole(env.DB, user.id, null, "member");
    await startJoin(env.DB, user.id, null);
    await revokeRole(env.DB, user.id, null, "member");
    expect(await getUnfinishedJoin(env.DB, user.id)).toBeNull();
  });

  it("a signup naming a chapter that doesn't exist is refused, not made national", async () => {
    const res = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/magic-link", {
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
        request: formRequest("https://accounts.sortitionusa.org/api/auth/magic-link", {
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
    // The chapter pages redirect to the accounts host; if these routes stayed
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
        request: new Request("https://accounts.sortitionusa.org/api/auth/verify?token=not-a-real-token"),
        tenant: GLOBAL,
      }) as never,
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/login?error=invalid_token");
  });
});
