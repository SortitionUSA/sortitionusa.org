import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { createCookieJar, fakeContext, type FakeCookieJar } from "../helpers/fakeContext";
import { GET as alignRoute } from "../../src/pages/api/auth/align";
import { GET as ssoRoute } from "../../src/pages/api/auth/sso";
import { OPTIONS as logoutPreflight, POST as logoutRoute } from "../../src/pages/api/auth/logout";
import { GET as loggedOutRoute } from "../../src/pages/api/auth/logged-out";
import {
  ALIGNMENT_STAMP_COOKIE,
  ALIGNMENT_TICKET_COOKIE,
  SSO_HINT_COOKIE,
  issueAlignmentTicket,
} from "@sortitionusa/accounts/auth/alignment";
import { SESSION_COOKIE_NAME, establishSession } from "@sortitionusa/accounts/auth/session";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { createSessionRecord, getValidSession } from "@sortitionusa/accounts/db/sessions";

function wrote(cookies: FakeCookieJar, name: string): boolean {
  return cookies.writes.some((w) => w.name === name && !w.deleted);
}

function deleted(cookies: FakeCookieJar, name: string): boolean {
  return cookies.writes.some((w) => w.name === name && w.deleted);
}

function alignRequest(chapterSlug: string, extra: Record<string, string> = {}): Request {
  const params = new URLSearchParams({ chapter: chapterSlug, ticket: "ticket-1", ...extra });
  return new Request(`https://accounts.sortitionusa.org/api/auth/align?${params}`);
}

describe("the accounts host answers a chapter's alignment", () => {
  it("says signed_out when nobody is signed in here", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al1", displayName: "AL1" });

    const res = await alignRoute(
      fakeContext({ request: alignRequest(chapter.slug), tenant: { kind: "global" } }) as never,
    );

    expect(res.status).toBe(302);
    const location = new URL(res.headers.get("location")!);
    expect(location.origin).toBe("https://al1.sortitionusa.org");
    expect(location.pathname).toBe("/api/auth/sso");
    expect(location.searchParams.get("state")).toBe("signed_out");
    // The ticket is relayed so the chapter can tell this apart from a URL
    // somebody handed the visitor.
    expect(location.searchParams.get("ticket")).toBe("ticket-1");
  });

  it("mints a handoff for a user who may be there", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al2", displayName: "AL2" });
    const user = await seedUser(env.DB, "member-al2@example.com");
    await seedRole(env.DB, user.id, chapter.id, "member");

    const cookies = createCookieJar();
    const res = await alignRoute(
      fakeContext({
        request: alignRequest(chapter.slug, { return: "/location" }),
        tenant: { kind: "global" },
        user,
        cookies,
      }) as never,
    );

    const location = new URL(res.headers.get("location")!);
    expect(location.searchParams.get("token")).toBeTruthy();
    expect(location.searchParams.get("return")).toBe("/location");
    expect(cookies.writes.some((w) => w.name.startsWith("__Secure-sso_handoff_nonce_"))).toBe(true);
  });

  it("says denied for a user with no business on that chapter", async () => {
    // Alignment happens without a click, so this check is the entire
    // cross-tenant boundary: any visit to any chapter asks for a handoff.
    const home = await seedChapter(env.DB, { slug: "al3", displayName: "AL3" });
    const other = await seedChapter(env.DB, { slug: "al4", displayName: "AL4" });
    const user = await seedUser(env.DB, "member-al3@example.com");
    await seedRole(env.DB, user.id, home.id, "member");

    const res = await alignRoute(
      fakeContext({
        request: alignRequest(other.slug),
        tenant: { kind: "global" },
        user,
      }) as never,
    );

    expect(new URL(res.headers.get("location")!).searchParams.get("state")).toBe("denied");
  });

  it("won't redirect anywhere the chapters table didn't name", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al5", displayName: "AL5" });

    const res = await alignRoute(
      fakeContext({
        request: alignRequest(chapter.slug, { return: "//evil.example/steal" }),
        tenant: { kind: "global" },
      }) as never,
    );

    const location = new URL(res.headers.get("location")!);
    expect(location.origin).toBe("https://al5.sortitionusa.org");
    expect(location.searchParams.get("return")).toBe("/");

    // An unknown chapter is a 404 rather than a redirect to a host derived
    // from the query string.
    const unknown = await alignRoute(
      fakeContext({ request: alignRequest("no-such-chapter"), tenant: { kind: "global" } }) as never,
    );
    expect(unknown.status).toBe(404);
  });

  it("is only reachable on the accounts host", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al6", displayName: "AL6" });
    const res = await alignRoute(
      fakeContext({
        request: new Request(`https://al6.sortitionusa.org/api/auth/align?chapter=${chapter.slug}`),
        tenant: { kind: "chapter", chapter },
      }) as never,
    );
    expect(res.status).toBe(404);
  });
});

describe("a chapter acts on the answer only if it asked the question", () => {
  async function seedChapterSession(chapter: { id: string }, host: string) {
    const user = await seedUser(env.DB, `sess-${chapter.id}@example.com`);
    const raw = generateToken();
    await createSessionRecord(env.DB, user.id, host, await hashToken(raw));
    return { user, raw };
  }

  it("ends the session when the accounts host says nobody is signed in", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al7", displayName: "AL7" });
    const { user, raw } = await seedChapterSession(chapter, "al7.sortitionusa.org");

    const cookies = createCookieJar({
      [SESSION_COOKIE_NAME]: raw,
      [ALIGNMENT_TICKET_COOKIE]: "ticket-7",
    });
    const res = await ssoRoute(
      fakeContext({
        request: new Request(
          "https://al7.sortitionusa.org/api/auth/sso?state=signed_out&ticket=ticket-7&return=/location",
        ),
        tenant: { kind: "chapter", chapter },
        user,
        cookies,
      }) as never,
    );

    expect(res.headers.get("location")).toBe("/location");
    expect(await getValidSession(env.DB, await hashToken(raw), "al7.sortitionusa.org")).toBeNull();
    // Stamped, so the next request doesn't bounce straight back out.
    expect(wrote(cookies, ALIGNMENT_STAMP_COOKIE)).toBe(true);
    expect(deleted(cookies, SESSION_COOKIE_NAME)).toBe(true);
  });

  it("ignores a signed_out answer nobody asked for", async () => {
    // Otherwise /api/auth/sso?state=signed_out would be a link that logs out
    // whoever opens it — the GET version of logout CSRF.
    const chapter = await seedChapter(env.DB, { slug: "al8", displayName: "AL8" });
    const { user, raw } = await seedChapterSession(chapter, "al8.sortitionusa.org");

    const cookies = createCookieJar({ [SESSION_COOKIE_NAME]: raw });
    const res = await ssoRoute(
      fakeContext({
        request: new Request("https://al8.sortitionusa.org/api/auth/sso?state=signed_out&ticket=forged"),
        tenant: { kind: "chapter", chapter },
        user,
        cookies,
      }) as never,
    );

    expect(res.headers.get("location")).toBe("/login?error=invalid_handoff");
    expect(await getValidSession(env.DB, await hashToken(raw), "al8.sortitionusa.org")).not.toBeNull();
  });
});

describe("logging out ends every session everywhere", () => {
  it("revokes sessions on other hosts, not just this one", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al9", displayName: "AL9" });
    const user = await seedUser(env.DB, "leaver@example.com");

    const chapterCookies = createCookieJar();
    await establishSession(env.DB, chapterCookies as never, user.id, "al9.sortitionusa.org");
    const globalCookies = createCookieJar();
    await establishSession(env.DB, globalCookies as never, user.id, "accounts.sortitionusa.org");

    const chapterToken = chapterCookies.writes.find((w) => w.name === SESSION_COOKIE_NAME)!.value;
    const globalToken = globalCookies.writes.find((w) => w.name === SESSION_COOKIE_NAME)!.value;

    const cookies = createCookieJar({ [SESSION_COOKIE_NAME]: chapterToken });
    const res = await logoutRoute(
      fakeContext({
        request: new Request("https://al9.sortitionusa.org/api/auth/logout", { method: "POST" }),
        tenant: { kind: "chapter", chapter },
        user,
        cookies,
      }) as never,
    );

    // Both rows are gone — a chapter-only logout would be undone by the next
    // alignment, which would find the accounts host still signed in.
    expect(await getValidSession(env.DB, await hashToken(chapterToken), "al9.sortitionusa.org")).toBeNull();
    expect(
      await getValidSession(env.DB, await hashToken(globalToken), "accounts.sortitionusa.org"),
    ).toBeNull();

    // And the browser is sent to the accounts host so the hint gets stamped.
    const location = new URL(res.headers.get("location")!);
    expect(location.origin).toBe("https://accounts.sortitionusa.org");
    expect(location.pathname).toBe("/api/auth/logged-out");
    expect(location.searchParams.get("chapter")).toBe("al9");
  });

  it("refuses a POST from another site, and ends nothing", async () => {
    const user = await seedUser(env.DB, "csrf-target@example.com");
    const jar = createCookieJar();
    await establishSession(env.DB, jar as never, user.id, "accounts.sortitionusa.org");
    const token = jar.writes.find((w) => w.name === SESSION_COOKIE_NAME)!.value;

    const res = await logoutRoute(
      fakeContext({
        request: new Request("https://accounts.sortitionusa.org/api/auth/logout", {
          method: "POST",
          headers: { Origin: "https://evil.example" },
        }),
        tenant: { kind: "global" },
        user,
        cookies: createCookieJar({ [SESSION_COOKIE_NAME]: token }),
      }) as never,
    );

    expect(res.status).toBe(403);
    expect(await getValidSession(env.DB, await hashToken(token), "accounts.sortitionusa.org")).not.toBeNull();
  });

  it("tells the website, and only the website, that it may POST", async () => {
    const ask = (origin: string) =>
      logoutPreflight(
        fakeContext({
          request: new Request("https://accounts.sortitionusa.org/api/auth/logout", {
            method: "OPTIONS",
            headers: { Origin: origin },
          }),
          tenant: { kind: "global" },
        }) as never,
      );

    const website = await ask(env.WEBSITE_ORIGIN);
    expect(website.status).toBe(204);
    expect(website.headers.get("access-control-allow-origin")).toBe(env.WEBSITE_ORIGIN);
    expect(website.headers.get("access-control-allow-credentials")).toBe("true");

    const elsewhere = await ask("https://evil.example");
    expect(elsewhere.status).toBe(403);
    expect(elsewhere.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("takes the website's POST, whose static pages hold no session of their own to end", async () => {
    const user = await seedUser(env.DB, "website-leaver@example.com");
    const jar = createCookieJar();
    await establishSession(env.DB, jar as never, user.id, "accounts.sortitionusa.org");
    const token = jar.writes.find((w) => w.name === SESSION_COOKIE_NAME)!.value;

    const res = await logoutRoute(
      fakeContext({
        request: new Request("https://accounts.sortitionusa.org/api/auth/logout", {
          method: "POST",
          headers: { Origin: env.WEBSITE_ORIGIN },
        }),
        tenant: { kind: "global" },
        user,
        cookies: createCookieJar({ [SESSION_COOKIE_NAME]: token }),
      }) as never,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("access-control-allow-origin")).toBe(env.WEBSITE_ORIGIN);
    expect(res.headers.get("access-control-allow-credentials")).toBe("true");
    expect(await getValidSession(env.DB, await hashToken(token), "accounts.sortitionusa.org")).toBeNull();
  });

  it("stamps the hint so every other chapter notices", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al10", displayName: "AL10" });

    const cookies = createCookieJar();
    const res = await loggedOutRoute(
      fakeContext({
        request: new Request(`https://accounts.sortitionusa.org/api/auth/logged-out?chapter=${chapter.slug}`),
        tenant: { kind: "global" },
        cookies,
      }) as never,
    );

    expect(wrote(cookies, SSO_HINT_COOKIE)).toBe(true);
    expect(res.headers.get("location")).toBe("https://al10.sortitionusa.org/");
  });
});

describe("the cookies alignment relies on are scoped the way it assumes", () => {
  /**
   * Attribute-level checks on the writes the real handlers make. The e2e suite
   * can't see this: it runs every tenant on one root domain over one scheme,
   * so a cookie that leaked across hosts would still look like it worked. The
   * `Secure` attribute is absent here because this project sets
   * ENABLE_DEV_TENANT_HEADER — tests/unit/cookie-options.spec.ts covers the
   * attribute set a deployment sends.
   */
  function writeOf(cookies: FakeCookieJar, name: string) {
    const write = cookies.writes.find((w) => w.name === name && !w.deleted);
    if (!write) throw new Error(`nothing wrote ${name}`);
    return write;
  }

  it("gives the hint a Domain and the chapter's stamp none", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al11", displayName: "AL11" });

    const globalCookies = createCookieJar();
    await loggedOutRoute(
      fakeContext({
        request: new Request(`https://accounts.sortitionusa.org/api/auth/logged-out?chapter=${chapter.slug}`),
        tenant: { kind: "global" },
        cookies: globalCookies,
      }) as never,
    );
    const hint = writeOf(globalCookies, SSO_HINT_COOKIE);
    expect(hint.options.domain).toBe("sortitionusa.org");
    expect(hint.options.path).toBe("/");
    expect(hint.options.httpOnly).toBe(true);
    expect(hint.options.sameSite).toBe("lax");

    // The chapter's own stamp must stay host-only, or one chapter's alignment
    // would silence every other chapter's.
    const chapterCookies = createCookieJar({ [ALIGNMENT_TICKET_COOKIE]: "t" });
    await ssoRoute(
      fakeContext({
        request: new Request("https://al11.sortitionusa.org/api/auth/sso?state=signed_out&ticket=t"),
        tenant: { kind: "chapter", chapter },
        cookies: chapterCookies,
      }) as never,
    );
    const stamp = writeOf(chapterCookies, ALIGNMENT_STAMP_COOKIE);
    expect(stamp.options).not.toHaveProperty("domain");
    expect(stamp.options.httpOnly).toBe(true);
  });

  it("keeps the session cookie host-only and the ticket path-scoped", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al12", displayName: "AL12" });
    const user = await seedUser(env.DB, "scoping@example.com");
    await seedRole(env.DB, user.id, chapter.id, "member");

    const cookies = createCookieJar();
    await establishSession(env.DB, cookies as never, user.id, "al12.sortitionusa.org");
    const session = writeOf(cookies, SESSION_COOKIE_NAME);
    expect(session.options).not.toHaveProperty("domain");
    expect(session.options.httpOnly).toBe(true);
    expect(session.options.sameSite).toBe("lax");

    // The ticket rides only on the endpoint that reads it.
    const bouncing = createCookieJar();
    issueAlignmentTicket(bouncing as never);
    expect(writeOf(bouncing, ALIGNMENT_TICKET_COOKIE).options.path).toBe("/api/auth/sso");
  });
});

describe("no hop in the alignment flow can be pointed off-origin", () => {
  /**
   * Regression. `return` travels chapter -> accounts host -> chapter and ends up
   * in a Location header, so it is the one attacker-supplied value in the flow
   * that a browser acts on. A tab used to survive safeReturnPath: the URL
   * parser strips it before resolving, turning "/<tab>/evil.example" into the
   * protocol-relative "//evil.example", and unlike CR/LF a tab is legal in a
   * header value, so it reached the browser intact.
   *
   * Asserting on the resolved origin rather than the exact string is the point
   * — it catches the next character with the same property, not just this one.
   */
  const HOSTILE_RETURNS = ["/\u0009/evil.example", "/\u0009\\evil.example", " //evil.example"];

  function resolvedOrigin(location: string, base: string): string {
    return new URL(location, base).origin;
  }

  it("keeps the redemption's Location on the chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al13", displayName: "AL13" });
    const origin = "https://al13.sortitionusa.org";

    for (const hostile of HOSTILE_RETURNS) {
      const cookies = createCookieJar({ [ALIGNMENT_TICKET_COOKIE]: "ticket-13" });
      const params = new URLSearchParams({
        state: "signed_out",
        ticket: "ticket-13",
        return: hostile,
      });
      const res = await ssoRoute(
        fakeContext({
          request: new Request(`${origin}/api/auth/sso?${params}`),
          tenant: { kind: "chapter", chapter },
          cookies,
        }) as never,
      );

      const location = res.headers.get("location") ?? "";
      expect(resolvedOrigin(location, origin), JSON.stringify(hostile)).toBe(origin);
    }
  });

  it("keeps the return it relays to the chapter on the chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "al14", displayName: "AL14" });
    const origin = "https://al14.sortitionusa.org";

    for (const hostile of HOSTILE_RETURNS) {
      const res = await alignRoute(
        fakeContext({
          request: alignRequest(chapter.slug, { return: hostile }),
          tenant: { kind: "global" },
        }) as never,
      );

      // The relayed value is what the chapter will redirect to next.
      const relayed = new URL(res.headers.get("location")!).searchParams.get("return") ?? "";
      expect(resolvedOrigin(relayed, origin), JSON.stringify(hostile)).toBe(origin);
    }
  });
});

describe("the accounts host aligns the main website too", () => {
  const WEBSITE = "http://localhost:4322";
  const websiteAlign = (extra: Record<string, string> = {}) =>
    new Request(
      `https://accounts.sortitionusa.org/api/auth/align?${new URLSearchParams({ site: "website", ticket: "t", ...extra })}`,
    );

  it("mints the website a handoff for anyone signed in, role or none", async () => {
    // What a session on the website opens is decided page by page, so having
    // one asks no role — someone who has just confirmed an address has none.
    const user = await seedUser(env.DB, "website-al@example.com");
    const cookies = createCookieJar();
    const res = await alignRoute(
      fakeContext({
        request: websiteAlign({ return: "/join" }),
        tenant: { kind: "global" },
        user,
        cookies,
      }) as never,
    );

    const location = new URL(res.headers.get("location")!);
    expect(location.origin).toBe(WEBSITE);
    expect(location.pathname).toBe("/api/auth/sso");
    expect(location.searchParams.get("token")).toBeTruthy();
    expect(location.searchParams.get("return")).toBe("/join");
  });

  it("says signed_out to the website when nobody is signed in here", async () => {
    const res = await alignRoute(
      fakeContext({ request: websiteAlign(), tenant: { kind: "global" } }) as never,
    );
    const location = new URL(res.headers.get("location")!);
    expect(location.origin).toBe(WEBSITE);
    expect(location.searchParams.get("state")).toBe("signed_out");
  });

  it("won't let a chapter redeem a handoff minted for the website", async () => {
    // The two destinations share a token table; each redeems only its own.
    const chapter = await seedChapter(env.DB, { slug: "al15", displayName: "AL15" });
    const user = await seedUser(env.DB, "website-al15@example.com");
    await seedRole(env.DB, user.id, chapter.id, "member");

    const minted = createCookieJar();
    const res = await alignRoute(
      fakeContext({ request: websiteAlign(), tenant: { kind: "global" }, user, cookies: minted }) as never,
    );
    const token = new URL(res.headers.get("location")!).searchParams.get("token")!;
    const nonce = minted.writes.find((w) => w.name.startsWith("__Secure-sso_handoff_nonce_"))!;

    const cookies = createCookieJar({ [nonce.name]: nonce.value });
    const redeemed = await ssoRoute(
      fakeContext({
        request: new Request(`https://al15.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`),
        tenant: { kind: "chapter", chapter },
        cookies,
      }) as never,
    );

    expect(redeemed.headers.get("location")).toBe("/login?error=invalid_handoff");
    expect(wrote(cookies, SESSION_COOKIE_NAME)).toBe(false);
  });

  it("sends a logout that started on the website back there", async () => {
    const res = await loggedOutRoute(
      fakeContext({
        request: new Request("https://accounts.sortitionusa.org/api/auth/logged-out?site=website"),
        tenant: { kind: "global" },
      }) as never,
    );
    expect(res.headers.get("location")).toBe(`${WEBSITE}/`);
  });
});
