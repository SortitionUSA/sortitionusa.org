import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext, createCookieJar } from "../helpers/fakeContext";
import { GET as handoffRoute } from "../../src/pages/api/handoff/[chapterId]";
import { GET as ssoRoute } from "../../src/pages/api/auth/sso";
import { handoffNonceCookieName } from "../../src/lib/auth/handoffNonce";
import { hashToken } from "../../src/lib/auth/tokens";
import { SESSION_COOKIE_NAME } from "../../src/lib/auth/session";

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
        request: new Request(`https://local.sortitionusa.org/api/handoff/${chapter.id}`),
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
        request: new Request(`https://local.sortitionusa.org/api/handoff/${chapter.id}`),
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
        request: new Request(`https://local.sortitionusa.org/api/handoff/${chapter.id}`),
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
});
