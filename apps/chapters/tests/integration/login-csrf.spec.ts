import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext, createCookieJar, type FakeCookieJar } from "../helpers/fakeContext";
import { createMagicLinkToken } from "@sortitionusa/accounts/db/magicLinks";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { handoffNonceCookieName } from "@sortitionusa/accounts/auth/handoffNonce";
import { SESSION_COOKIE_NAME } from "@sortitionusa/accounts/auth/session";
import {
  REMEMBERED_BROWSER_COOKIE_NAME,
  rememberBrowser,
} from "@sortitionusa/accounts/auth/rememberedBrowser";
import type { ChapterRow, UserRow } from "@sortitionusa/accounts/db/types";
import { GET as alignRoute } from "../../src/pages/api/auth/align";
import { GET as ssoGet, POST as ssoPost } from "../../src/pages/api/auth/sso";
import { GET as verifyGet, POST as verifyPost } from "../../src/pages/api/auth/verify";

/**
 * Both login endpoints redeem a bearer token from a GET query string, which
 * no origin check covers. The attack these tests pin down: an attacker
 * requests a link for their *own* account, doesn't follow it, and gets
 * someone else to open the URL — silently switching that person's browser
 * into the attacker's session, after which their work lands under the
 * attacker's account.
 */

function formRequest(url: string, fields: Record<string, string>): Request {
  return new Request(url, {
    method: "POST",
    body: new URLSearchParams(fields),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}

function sessionWrites(cookies: FakeCookieJar) {
  return cookies.writes.filter((w) => w.name === SESSION_COOKIE_NAME && !w.deleted);
}

async function seedLoginToken(email: string): Promise<string> {
  const raw = generateToken();
  await createMagicLinkToken(env.DB, await hashToken(raw), email, null, null, null);
  return raw;
}

async function magicLinkConsumed(rawToken: string): Promise<boolean> {
  const row = await env.DB.prepare("SELECT consumed_at FROM magic_link_tokens WHERE id = ?")
    .bind(await hashToken(rawToken))
    .first<{ consumed_at: string | null }>();
  return row?.consumed_at !== null;
}

async function handoffConsumed(rawToken: string): Promise<boolean> {
  const row = await env.DB.prepare("SELECT consumed_at FROM sso_handoff_tokens WHERE id = ?")
    .bind(await hashToken(rawToken))
    .first<{ consumed_at: string | null }>();
  return row?.consumed_at !== null;
}

/** Runs the mint half of the SSO flow as `user`, signed in on the accounts
 * host and opening `chapter` (src/pages/api/auth/align.ts), and returns what
 * the two halves of the browser's state would be: the token in the redirect
 * URL, and the nonce cookie left on the minting browser. */
async function mintHandoff(user: UserRow, chapter: ChapterRow): Promise<{ token: string; nonce: string }> {
  const cookies = createCookieJar();
  const res = await alignRoute(
    fakeContext({
      request: new Request(`https://accounts.sortitionusa.org/api/auth/align?chapter=${chapter.slug}`),
      tenant: { kind: "global" },
      // No `roles` needed: the route authorizes via issueSsoHandoff(), which
      // reads the user's roles from the database itself.
      user,
      cookies,
    }) as never,
  );
  expect(res.status).toBe(302);
  const token = new URL(res.headers.get("location")!).searchParams.get("token")!;
  const nonceCookie = handoffNonceCookieName(await hashToken(token));
  const nonce = cookies.writes.find((w) => w.name === nonceCookie && !w.deleted)!.value;
  expect(token).toBeTruthy();
  expect(nonce).toBeTruthy();
  return { token, nonce };
}

describe("magic link redemption cannot silently swap an existing session", () => {
  it("asks for confirmation instead of replacing a different signed-in account", async () => {
    const victim = await seedUser(env.DB, "victim-ml@example.com");
    await seedUser(env.DB, "attacker-ml@example.com");
    const attackerToken = await seedLoginToken("attacker-ml@example.com");

    const cookies = createCookieJar();
    const res = await verifyGet(
      fakeContext({
        request: new Request(
          `https://accounts.sortitionusa.org/api/auth/verify?token=${encodeURIComponent(attackerToken)}`,
        ),
        tenant: { kind: "global" },
        user: victim,
        cookies,
      }) as never,
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    // The confirmation is a deliberate click, so it must not be framable at
    // all — a decoy button over an invisible frame would defeat the control.
    const csp = res.headers.get("content-security-policy");
    expect(csp).toContain("frame-ancestors 'none'");
    // Middleware applies its headers per header, not per directive, so this
    // page's own policy has to carry the floor the app-wide one would have.
    expect(csp).toContain("default-src 'none'");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    const html = await res.text();
    expect(html).toContain("victim-ml@example.com");
    expect(html).toContain("attacker-ml@example.com");

    // The victim's session is untouched, and the attacker's token is still
    // unconsumed — a forced click must neither log anyone in nor burn a token.
    expect(sessionWrites(cookies)).toHaveLength(0);
    expect(await magicLinkConsumed(attackerToken)).toBe(false);
  });

  it("completes the switch once the visitor posts the confirmation back", async () => {
    const victim = await seedUser(env.DB, "victim-ml2@example.com");
    const other = await seedUser(env.DB, "other-ml2@example.com");
    const token = await seedLoginToken(other.email);

    const cookies = createCookieJar();
    const res = await verifyPost(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/verify", { token }),
        tenant: { kind: "global" },
        user: victim,
        cookies,
      }) as never,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(sessionWrites(cookies)).toHaveLength(1);
    expect(await magicLinkConsumed(token)).toBe(true);
  });

  it("asks an unrecognized signed-out browser to confirm", async () => {
    // The case the confirmation exists for: a GET proves only that someone
    // opened the URL, so a browser with no session and no history with this
    // account can't be taken as the person who requested the link.
    const user = await seedUser(env.DB, "solo-ml3@example.com");
    const token = await seedLoginToken(user.email);

    const cookies = createCookieJar();
    const res = await verifyGet(
      fakeContext({
        request: new Request(
          `https://accounts.sortitionusa.org/api/auth/verify?token=${encodeURIComponent(token)}`,
        ),
        tenant: { kind: "global" },
        cookies,
      }) as never,
    );

    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("solo-ml3@example.com");
    expect(sessionWrites(cookies)).toHaveLength(0);
    expect(await magicLinkConsumed(token)).toBe(false);
  });

  it("skips the confirmation on a browser already remembered as that account", async () => {
    const user = await seedUser(env.DB, "repeat-ml5@example.com");

    // First login: confirmed by hand, and the browser is remembered for it.
    const first = createCookieJar();
    await verifyPost(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/verify", {
          token: await seedLoginToken(user.email),
        }),
        tenant: { kind: "global" },
        cookies: first,
      }) as never,
    );
    const marker = first.writes.find((w) => w.name === REMEMBERED_BROWSER_COOKIE_NAME && !w.deleted);
    expect(marker, "a completed login should remember the browser").toBeTruthy();

    // Second login, same browser, signed out again: straight through.
    const second = createCookieJar({ [REMEMBERED_BROWSER_COOKIE_NAME]: marker!.value });
    const res = await verifyGet(
      fakeContext({
        request: new Request(
          `https://accounts.sortitionusa.org/api/auth/verify?token=${encodeURIComponent(
            await seedLoginToken(user.email),
          )}`,
        ),
        tenant: { kind: "global" },
        cookies: second,
      }) as never,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(sessionWrites(second)).toHaveLength(1);
  });

  it("still confirms when the browser is remembered as a different account", async () => {
    const victim = await seedUser(env.DB, "victim-ml6@example.com");
    await seedUser(env.DB, "attacker-ml6@example.com");

    const first = createCookieJar();
    await verifyPost(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/verify", {
          token: await seedLoginToken(victim.email),
        }),
        tenant: { kind: "global" },
        cookies: first,
      }) as never,
    );
    const marker = first.writes.find((w) => w.name === REMEMBERED_BROWSER_COOKIE_NAME && !w.deleted)!;

    const attackerToken = await seedLoginToken("attacker-ml6@example.com");
    const cookies = createCookieJar({ [REMEMBERED_BROWSER_COOKIE_NAME]: marker.value });
    const res = await verifyGet(
      fakeContext({
        request: new Request(
          `https://accounts.sortitionusa.org/api/auth/verify?token=${encodeURIComponent(attackerToken)}`,
        ),
        tenant: { kind: "global" },
        cookies,
      }) as never,
    );

    expect(res.status).toBe(200);
    expect(sessionWrites(cookies)).toHaveLength(0);
    expect(await magicLinkConsumed(attackerToken)).toBe(false);
  });

  it("never lets the remembered cookie override an active session for someone else", async () => {
    // The remembered marker answers "has this browser been this account
    // before?", which is only the right question when there's no session to
    // lose. If it could vouch past an active session, confirming would be
    // skipped and that session silently dropped.
    const returning = await seedUser(env.DB, "returning-ml7@example.com");
    const signedIn = await seedUser(env.DB, "signedin-ml7@example.com");

    const first = createCookieJar();
    await verifyPost(
      fakeContext({
        request: formRequest("https://accounts.sortitionusa.org/api/auth/verify", {
          token: await seedLoginToken(returning.email),
        }),
        tenant: { kind: "global" },
        cookies: first,
      }) as never,
    );
    const marker = first.writes.find((w) => w.name === REMEMBERED_BROWSER_COOKIE_NAME && !w.deleted)!;

    // Same browser, now holding a *different* account's session.
    const token = await seedLoginToken(returning.email);
    const cookies = createCookieJar({ [REMEMBERED_BROWSER_COOKIE_NAME]: marker.value });
    const res = await verifyGet(
      fakeContext({
        request: new Request(
          `https://accounts.sortitionusa.org/api/auth/verify?token=${encodeURIComponent(token)}`,
        ),
        tenant: { kind: "global" },
        user: signedIn,
        cookies,
      }) as never,
    );

    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("signedin-ml7@example.com");
    expect(sessionWrites(cookies)).toHaveLength(0);
  });

  it("doesn't interrupt someone re-opening a link for the account they're already in", async () => {
    const user = await seedUser(env.DB, "same-ml4@example.com");
    const token = await seedLoginToken(user.email);

    const cookies = createCookieJar();
    const res = await verifyGet(
      fakeContext({
        request: new Request(
          `https://accounts.sortitionusa.org/api/auth/verify?token=${encodeURIComponent(token)}`,
        ),
        tenant: { kind: "global" },
        user,
        cookies,
      }) as never,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(sessionWrites(cookies)).toHaveLength(1);
  });
});

describe("SSO handoff redemption is bound to the browser that requested it", () => {
  it("rejects a handoff URL opened in a browser that never requested it", async () => {
    const chapter = await seedChapter(env.DB, { slug: "csrf-sso", displayName: "CSRF SSO" });
    const attacker = await seedUser(env.DB, "attacker-sso@example.com");
    await seedRole(env.DB, attacker.id, chapter.id, "admin");
    const { token } = await mintHandoff(attacker, chapter);

    // The victim's browser has the URL but not the nonce cookie.
    const cookies = createCookieJar();
    const res = await ssoGet(
      fakeContext({
        request: new Request(
          `https://csrf-sso.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`,
        ),
        tenant: { kind: "chapter", chapter },
        cookies,
      }) as never,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/login?error=invalid_handoff");
    expect(sessionWrites(cookies)).toHaveLength(0);
    // Rejecting must not burn the token — the browser that minted it is
    // still entitled to redeem it.
    expect(await handoffConsumed(token)).toBe(false);
  });

  it("rejects a handoff URL presented with someone else's nonce", async () => {
    const chapter = await seedChapter(env.DB, { slug: "csrf-sso2", displayName: "CSRF SSO2" });
    const attacker = await seedUser(env.DB, "attacker-sso2@example.com");
    await seedRole(env.DB, attacker.id, chapter.id, "admin");
    const { token } = await mintHandoff(attacker, chapter);
    const { nonce: unrelatedNonce } = await mintHandoff(attacker, chapter);

    const cookies = createCookieJar({ [handoffNonceCookieName(await hashToken(token))]: unrelatedNonce });
    const res = await ssoGet(
      fakeContext({
        request: new Request(
          `https://csrf-sso2.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`,
        ),
        tenant: { kind: "chapter", chapter },
        cookies,
      }) as never,
    );

    expect(res.headers.get("location")).toBe("/login?error=invalid_handoff");
    expect(sessionWrites(cookies)).toHaveLength(0);
    expect(await handoffConsumed(token)).toBe(false);
  });

  it("rejects a POSTed handoff with no nonce, so the confirmation step isn't a bypass", async () => {
    const chapter = await seedChapter(env.DB, { slug: "csrf-sso3", displayName: "CSRF SSO3" });
    const attacker = await seedUser(env.DB, "attacker-sso3@example.com");
    await seedRole(env.DB, attacker.id, chapter.id, "admin");
    const { token } = await mintHandoff(attacker, chapter);

    const cookies = createCookieJar();
    const res = await ssoPost(
      fakeContext({
        request: formRequest("https://csrf-sso3.sortitionusa.org/api/auth/sso", { token }),
        tenant: { kind: "chapter", chapter },
        cookies,
      }) as never,
    );

    expect(res.headers.get("location")).toBe("/login?error=invalid_handoff");
    expect(sessionWrites(cookies)).toHaveLength(0);
    expect(await handoffConsumed(token)).toBe(false);
  });

  it("asks for confirmation when the same browser is already signed in as someone else", async () => {
    const chapter = await seedChapter(env.DB, { slug: "csrf-sso4", displayName: "CSRF SSO4" });
    const jumper = await seedUser(env.DB, "jumper-sso4@example.com");
    await seedRole(env.DB, jumper.id, chapter.id, "admin");
    const alreadyHere = await seedUser(env.DB, "already-sso4@example.com");
    const { token, nonce } = await mintHandoff(jumper, chapter);

    const cookies = createCookieJar({ [handoffNonceCookieName(await hashToken(token))]: nonce });
    const res = await ssoGet(
      fakeContext({
        request: new Request(
          `https://csrf-sso4.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`,
        ),
        tenant: { kind: "chapter", chapter },
        user: alreadyHere,
        cookies,
      }) as never,
    );

    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("already-sso4@example.com");
    expect(html).toContain("jumper-sso4@example.com");
    expect(sessionWrites(cookies)).toHaveLength(0);
    expect(await handoffConsumed(token)).toBe(false);

    const confirmCookies = createCookieJar({ [handoffNonceCookieName(await hashToken(token))]: nonce });
    const confirmed = await ssoPost(
      fakeContext({
        request: formRequest("https://csrf-sso4.sortitionusa.org/api/auth/sso", { token }),
        tenant: { kind: "chapter", chapter },
        user: alreadyHere,
        cookies: confirmCookies,
      }) as never,
    );

    expect(confirmed.headers.get("location")).toBe("/");
    expect(sessionWrites(confirmCookies)).toHaveLength(1);
    expect(await handoffConsumed(token)).toBe(true);
  });

  it("clears the nonce cookie once the handoff is redeemed", async () => {
    const chapter = await seedChapter(env.DB, { slug: "csrf-sso5", displayName: "CSRF SSO5" });
    const jumper = await seedUser(env.DB, "jumper-sso5@example.com");
    await seedRole(env.DB, jumper.id, chapter.id, "admin");
    const { token, nonce } = await mintHandoff(jumper, chapter);

    const cookies = createCookieJar({ [handoffNonceCookieName(await hashToken(token))]: nonce });
    await ssoGet(
      fakeContext({
        request: new Request(
          `https://csrf-sso5.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`,
        ),
        tenant: { kind: "chapter", chapter },
        cookies,
      }) as never,
    );

    const nonceCookie = handoffNonceCookieName(await hashToken(token));
    expect(cookies.writes.some((w) => w.name === nonceCookie && w.deleted)).toBe(true);
  });
  it("confirms when alignment hands over a different account than the browser last used", async () => {
    // Alignment arrives without anyone clicking anything, so a shared browser
    // whose chapter session has since lapsed would otherwise be swapped into
    // the accounts host's account silently. The remembered marker is the only
    // thing left that says who was last here.
    const chapter = await seedChapter(env.DB, { slug: "csrf-sso6", displayName: "CSRF SSO6" });
    const previous = await seedUser(env.DB, "previous-sso6@example.com");
    const incoming = await seedUser(env.DB, "incoming-sso6@example.com");
    await seedRole(env.DB, incoming.id, chapter.id, "member");

    // This browser completed a login here as `previous`, and has no session now.
    const marker = createCookieJar();
    await rememberBrowser(env.DB, marker as never, previous.id);
    const markerValue = marker.writes.find((w) => w.name === REMEMBERED_BROWSER_COOKIE_NAME)!.value;

    const { token, nonce } = await mintHandoff(incoming, chapter);
    const cookies = createCookieJar({
      [handoffNonceCookieName(await hashToken(token))]: nonce,
      [REMEMBERED_BROWSER_COOKIE_NAME]: markerValue,
    });

    const res = await ssoGet(
      fakeContext({
        request: new Request(
          `https://csrf-sso6.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`,
        ),
        tenant: { kind: "chapter", chapter },
        cookies,
      }) as never,
    );

    expect(res.status).toBe(200);
    const html = await res.text();
    // Only the incoming account. That the page does *not* name the remembered
    // browser's owner is asserted in sso-handoff.spec.ts, which owns that
    // property — this test is about the marker forcing the prompt at all.
    expect(html).toContain("incoming-sso6@example.com");
    expect(sessionWrites(cookies)).toHaveLength(0);
    expect(await handoffConsumed(token)).toBe(false);
  });

  it("doesn't interrupt a browser that only ever used this chapter as that account", async () => {
    const chapter = await seedChapter(env.DB, { slug: "csrf-sso7", displayName: "CSRF SSO7" });
    const user = await seedUser(env.DB, "same-sso7@example.com");
    await seedRole(env.DB, user.id, chapter.id, "member");

    const marker = createCookieJar();
    await rememberBrowser(env.DB, marker as never, user.id);
    const markerValue = marker.writes.find((w) => w.name === REMEMBERED_BROWSER_COOKIE_NAME)!.value;

    const { token, nonce } = await mintHandoff(user, chapter);
    const cookies = createCookieJar({
      [handoffNonceCookieName(await hashToken(token))]: nonce,
      [REMEMBERED_BROWSER_COOKIE_NAME]: markerValue,
    });

    const res = await ssoGet(
      fakeContext({
        request: new Request(
          `https://csrf-sso7.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`,
        ),
        tenant: { kind: "chapter", chapter },
        cookies,
      }) as never,
    );

    expect(res.status).toBe(302);
    expect(sessionWrites(cookies)).toHaveLength(1);
  });
});
