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
import { revokeRole } from "@sortitionusa/accounts/db/roles";
import { hashToken } from "@sortitionusa/accounts/auth/tokens";
import { createMembershipRequest } from "@sortitionusa/accounts/db/membership";
import { finishJoin, getUnfinishedJoin, startJoin } from "@sortitionusa/accounts/db/joinProgress";
import { revokeMembership } from "@sortitionusa/accounts/accounts/revoke";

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
async function lastToken(email: string): Promise<string> {
  const res = await lastTokenRoute(
    fakeContext({
      request: new Request(
        `https://accounts.sortitionusa.org/api/test/last-token?${new URLSearchParams({ email })}`,
      ),
      tenant: GLOBAL,
    }) as never,
  );
  return (await res.json<{ token: string }>()).token;
}

/** The dev-only route's request for the last link mailed to `email`. */
function missingDebugContext(email: string) {
  return fakeContext({
    request: new Request(
      `https://accounts.sortitionusa.org/api/test/last-token?${new URLSearchParams({ email })}`,
    ),
    tenant: GLOBAL,
  }) as never;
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
        ...fields,
      }),
      tenant: GLOBAL,
    }) as never,
  );
  const token = await lastToken(email);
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
  it("login is a no-op for an unknown email, and a confirmed one signs the account in and hands it back", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "dc", displayName: "DC Chapter" },
      { acceptingMembers: true },
    );

    const loginRes = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/magic-link", {
          email: "ghost@example.com",
          chapter: chapter.slug,
        }),
        tenant: GLOBAL,
      }) as never,
    );
    expect(loginRes.status).toBe(302);
    expect(loginRes.headers.get("location")).toBe("/login?sent=1&chapter=dc");

    const missingDebug = await lastTokenRoute(
      fakeContext({
        request: new Request("https://accounts.sortitionusa.org/api/test/last-token?email=ghost@example.com"),
        tenant: GLOBAL,
      }) as never,
    );
    expect(missingDebug.status).toBe(404);

    // Asking for a sign-up gets nothing more: every link is a login, for an account there is.
    const signupRes = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/magic-link", {
          email: "ghost@example.com",
          purpose: "signup",
          chapter: chapter.slug,
        }),
        tenant: GLOBAL,
      }) as never,
    );
    expect(signupRes.headers.get("location")).toBe("/login?sent=1&chapter=dc");
    expect((await lastTokenRoute(missingDebugContext("ghost@example.com"))).status).toBe(404);

    const user = await seedUser(env.DB, "new@example.com");
    await seedRole(env.DB, user.id, chapter.id, "member");
    await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/magic-link", {
          email: "new@example.com",
          chapter: chapter.slug,
        }),
        tenant: GLOBAL,
      }) as never,
    );

    const tokenRes = await lastTokenRoute(
      fakeContext({
        request: new Request("https://accounts.sortitionusa.org/api/test/last-token?email=new@example.com"),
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

    // Handed back to the chapter it started from, signed in, in one hop.
    expect(handoffTo(verifyRes.headers.get("location"))).toEqual({
      origin: "https://dc.sortitionusa.org",
      path: "/api/auth/sso",
      return: "/",
    });
    // Following the link mailed to the address proved it.
    expect((await getUserByEmail(env.DB, "new@example.com"))!.email_verified).toBe(1);

    // The same token cannot be replayed.
    const replay = await verifyRoute(
      fakeContext({
        request: new Request(`https://accounts.sortitionusa.org/api/auth/verify?token=${token}`),
        tenant: GLOBAL,
      }) as never,
    );
    expect(replay.headers.get("location")).toBe("/login?error=invalid_token");
  });

  it("a login comes back to the page it started from, on the site it started from, in one handoff", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc-return", displayName: "DC Return" });
    const user = await seedUser(env.DB, "returning@example.com");
    await seedRole(env.DB, user.id, chapter.id, "member");
    // Made by naming the address, as a grant does: nobody has shown they hold it yet.
    expect(user.email_verified).toBe(0);

    const login = (fields: Record<string, string>) => logIn(user.email, fields);

    const website = await login({ site: "website", return: "/admin/people" });
    expect((await getUserByEmail(env.DB, user.email))!.email_verified).toBe(1);
    expect(website.sent).toBe("/login?sent=1&site=website&return=%2Fadmin%2Fpeople");
    expect(handoffTo(website.verified)).toEqual({
      origin: "http://localhost:4322",
      path: "/api/auth/sso",
      return: "/admin/people",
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

  it("a login for a chapter the account isn't in goes to its home page, or past one that is closed", async () => {
    const user = await seedUser(env.DB, "outsider@example.com");
    await seedRole(env.DB, user.id, null, "member");
    const verified = async (slug: string, settings: Parameters<typeof seedChapter>[2]) => {
      const chapter = await seedChapter(env.DB, { slug, displayName: slug }, settings);
      return (await logIn(user.email, { chapter: chapter.slug, return: "/events" })).verified;
    };

    expect(await verified("open-door", { visibility: "public" })).toBe("https://open-door.sortitionusa.org/");
    expect(await verified("closed-door", { visibility: "members_only" })).toBe(
      "http://localhost:4322/join?chapter=closed-door",
    );
    expect(await verified("shut-door", { visibility: "members_only", acceptingMembers: false })).toBe(
      "http://localhost:4322/members",
    );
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

  it("revoking a membership ends its unfinished join, so lifting the block resumes nothing", async () => {
    const admin = await seedUser(env.DB, "revoking-admin@example.com");
    const user = await seedUser(env.DB, "revoked-mid-join@example.com");
    await seedRole(env.DB, user.id, null, "member");
    await startJoin(env.DB, user.id, null);

    await revokeMembership(env.DB, user.id, admin.id);
    const left = await env.DB.prepare("SELECT 1 FROM join_progress WHERE user_id = ?").bind(user.id).first();
    expect(left).toBeNull();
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

  it("verify refuses a sign-up link, which nothing makes", async () => {
    const user = await seedUser(env.DB, "old-signup@example.com");
    const raw = "a-leftover-signup-token";
    await env.DB.prepare(
      `INSERT INTO magic_link_tokens (id, email, purpose, expires_at)
       VALUES (?, ?, 'signup', datetime('now', '+15 minutes'))`,
    )
      .bind(await hashToken(raw), user.email)
      .run();
    const res = await verifyConfirmRoute(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/verify", { token: raw }),
        tenant: GLOBAL,
        cookies: createCookieJar(),
      }) as never,
    );
    expect(res.headers.get("location")).toBe("/login?error=invalid_token");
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
