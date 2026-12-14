import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext, createCookieJar } from "../helpers/fakeContext";
import { GET as handoffRoute } from "../../src/pages/api/handoff/[chapterId]";
import { GET as ssoRoute } from "../../src/pages/api/auth/sso";
import { handoffNonceCookieName } from "@sortitionusa/accounts/auth/handoffNonce";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { SESSION_COOKIE_NAME } from "@sortitionusa/accounts/auth/session";
import { REMEMBERED_BROWSER_COOKIE_NAME } from "@sortitionusa/accounts/auth/rememberedBrowser";
import { createRememberedBrowser } from "@sortitionusa/accounts/db/rememberedBrowsers";

/** The handoff is only redeemable by the browser that requested it, which
 * means carrying the nonce cookie the minting response sets across to the
 * redemption. The cookie is named after the token's own hash, so that two
 * handoffs in flight at once don't overwrite each other. See
 * tests/integration/login-csrf.spec.ts for what happens when a different
 * browser opens the same URL. */
async function nonceJarFor(
  minting: ReturnType<typeof createCookieJar>,
  token: string,
): Promise<ReturnType<typeof createCookieJar>> {
  const name = handoffNonceCookieName(await hashToken(token));
  const write = minting.writes.find((w) => w.name === name && !w.deleted);
  if (!write) throw new Error("handoff response set no nonce cookie");
  return createCookieJar({ [name]: write.value });
}

describe("cross-subdomain SSO handoff", () => {
  it("lets a global admin obtain a chapter-scoped session via a handoff token", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc", displayName: "DC Chapter" });
    const globalAdmin = await seedUser(env.DB, "global@example.com");
    await seedRole(env.DB, globalAdmin.id, null, "admin");

    const minting = createCookieJar();
    const handoffRes = await handoffRoute(
      fakeContext({
        request: new Request(`https://accounts.sortitionusa.org/api/handoff/${chapter.id}`),
        tenant: { kind: "global" },
        user: globalAdmin,
        roles: [
          {
            id: "r",
            user_id: globalAdmin.id,
            chapter_id: null,
            role: "admin",
            granted_by: null,
            created_at: "now",
          },
        ],
        params: { chapterId: chapter.id },
        cookies: minting,
      }) as never,
    );
    expect(handoffRes.status).toBe(302);
    const location = handoffRes.headers.get("location")!;
    expect(location.startsWith("https://dc.sortitionusa.org/api/auth/sso?token=")).toBe(true);
    const token = new URL(location).searchParams.get("token")!;
    expect(token).toBeTruthy();

    const cookies = await nonceJarFor(minting, token);
    const ssoRes = await ssoRoute(
      fakeContext({
        request: new Request(`https://dc.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`),
        tenant: { kind: "chapter", chapter },
        cookies,
      }) as never,
    );
    expect(ssoRes.status).toBe(302);
    expect(ssoRes.headers.get("location")).toBe("/");
    expect(cookies.writes.some((w) => w.name === SESSION_COOKIE_NAME && !w.deleted)).toBe(true);
  });

  it("rejects a handoff request from a non-global tenant", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc2", displayName: "DC Chapter" });
    const globalAdmin = await seedUser(env.DB, "global2@example.com");

    const res = await handoffRoute(
      fakeContext({
        request: new Request(`https://dc2.sortitionusa.org/api/handoff/${chapter.id}`),
        tenant: { kind: "chapter", chapter },
        user: globalAdmin,
        params: { chapterId: chapter.id },
      }) as never,
    );
    expect(res.status).toBe(404);
  });

  it("rejects a handoff for a user with no access to the target chapter", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc3", displayName: "DC Chapter" });
    const randomUser = await seedUser(env.DB, "random@example.com");

    const res = await handoffRoute(
      fakeContext({
        request: new Request(`https://accounts.sortitionusa.org/api/handoff/${chapter.id}`),
        tenant: { kind: "global" },
        user: randomUser,
        roles: [],
        params: { chapterId: chapter.id },
      }) as never,
    );
    expect(res.status).toBe(403);
  });

  it("rejects a handoff token used twice", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc4", displayName: "DC Chapter" });
    const globalAdmin = await seedUser(env.DB, "global3@example.com");
    await seedRole(env.DB, globalAdmin.id, null, "admin");

    const minting = createCookieJar();
    const handoffRes = await handoffRoute(
      fakeContext({
        request: new Request(`https://accounts.sortitionusa.org/api/handoff/${chapter.id}`),
        tenant: { kind: "global" },
        user: globalAdmin,
        roles: [
          {
            id: "r",
            user_id: globalAdmin.id,
            chapter_id: null,
            role: "admin",
            granted_by: null,
            created_at: "now",
          },
        ],
        params: { chapterId: chapter.id },
        cookies: minting,
      }) as never,
    );
    const location = handoffRes.headers.get("location")!;
    const token = new URL(location).searchParams.get("token")!;
    const first = await ssoRoute(
      fakeContext({
        request: new Request(`https://dc4.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`),
        tenant: { kind: "chapter", chapter },
        cookies: await nonceJarFor(minting, token),
      }) as never,
    );
    expect(first.headers.get("location")).toBe("/");

    const second = await ssoRoute(
      fakeContext({
        request: new Request(`https://dc4.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`),
        tenant: { kind: "chapter", chapter },
        cookies: await nonceJarFor(minting, token),
      }) as never,
    );
    expect(second.headers.get("location")).toBe("/login?error=invalid_handoff");
  });

  /** Regression: the prompt used to fall back to the remembered-browser
   * address when there was no session (`current?.email ?? previous`), which
   * told a signed-out visitor they were "currently signed in as" the person
   * who last used the browser — and named them. On a shared machine that is
   * the one reader who should not be shown that address. */
  it("does not name the remembered browser's owner when confirming with no session", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc5", displayName: "DC Chapter" });
    const previousVisitor = await seedUser(env.DB, "alice@example.com");
    const arriving = await seedUser(env.DB, "bob@example.com");
    await seedRole(env.DB, arriving.id, null, "admin");

    const minting = createCookieJar();
    const handoffRes = await handoffRoute(
      fakeContext({
        request: new Request(`https://accounts.sortitionusa.org/api/handoff/${chapter.id}`),
        tenant: { kind: "global" },
        user: arriving,
        roles: [
          {
            id: "r",
            user_id: arriving.id,
            chapter_id: null,
            role: "admin",
            granted_by: null,
            created_at: "now",
          },
        ],
        params: { chapterId: chapter.id },
        cookies: minting,
      }) as never,
    );
    const token = new URL(handoffRes.headers.get("location")!).searchParams.get("token")!;

    // The browser carries Alice's marker from a previous login on this
    // chapter, but no session — the shape a shared machine is left in.
    const rememberedRaw = generateToken();
    await createRememberedBrowser(env.DB, await hashToken(rememberedRaw), previousVisitor.id);
    const nonceName = handoffNonceCookieName(await hashToken(token));
    const nonce = minting.writes.find((w) => w.name === nonceName && !w.deleted)!;

    const res = await ssoRoute(
      fakeContext({
        request: new Request(`https://dc5.sortitionusa.org/api/auth/sso?token=${encodeURIComponent(token)}`),
        tenant: { kind: "chapter", chapter },
        cookies: createCookieJar({
          [nonceName]: nonce.value,
          [REMEMBERED_BROWSER_COOKIE_NAME]: rememberedRaw,
        }),
      }) as never,
    );

    // A disagreeing marker still has to stop the silent login...
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("bob@example.com");
    // ...but the page speaks only about the incoming account.
    expect(body).not.toContain("alice@example.com");
    expect(body).not.toContain("currently signed in");
  });
});
