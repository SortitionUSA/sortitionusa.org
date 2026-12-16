import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { createCookieJar, fakeContext } from "../helpers/fakeContext";
import { GET as authorizeRoute } from "../../src/pages/api/oidc/authorize";
import { POST as magicLinkRoute } from "../../src/pages/api/auth/magic-link";
import { POST as verifyRoute } from "../../src/pages/api/auth/verify";
import { handleOidcProviderRequest } from "../../src/lib/oidc/provider";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { verifiedClaims } from "../helpers/jwt";
import { createMagicLinkToken } from "@sortitionusa/accounts/db/magicLinks";
import { filterSignedInTo } from "@sortitionusa/accounts/db/oidc";
import { getUserRoles, revokeRole } from "@sortitionusa/accounts/db/roles";
import { revokeMembership } from "@sortitionusa/accounts/accounts/revoke";
import type { UserRow } from "@sortitionusa/accounts/db/types";
import { markUserLoggedIn } from "@sortitionusa/accounts/db/users";

/**
 * Chapters as the wiki's OpenID Connect provider (src/lib/oidc,
 * docs/auth.md): the authorization endpoint a browser is sent to, and the
 * token endpoint the wiki's server trades a code at. The wiki is the one
 * client, configured for this pool in vitest.integration.config.ts.
 */

const GLOBAL = "https://accounts.sortitionusa.org";
const REDIRECT_URI = `${env.WIKI_ORIGIN}/wiki/Special:PluggableAuthLogin`;
const SECRET = env.WIKI_OIDC_CLIENT_SECRET!;

/** A PKCE pair, as the wiki's library makes one. */
async function pkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = generateToken(48);
  return { verifier, challenge: await hashToken(verifier) };
}

function authorizeUrl(overrides: Record<string, string | null> = {}, challenge = "x".repeat(43)): string {
  const params: Record<string, string | null> = {
    client_id: "wiki",
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: "openid profile email",
    state: "wiki-state",
    nonce: "wiki-nonce",
    code_challenge: challenge,
    code_challenge_method: "S256",
    ...overrides,
  };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== null) query.set(key, value);
  return `${GLOBAL}/api/oidc/authorize?${query}`;
}

async function authorize(url: string, user: UserRow | null, tenant: "global" | "chapter" = "global") {
  return authorizeRoute(
    fakeContext({
      request: new Request(url),
      tenant:
        tenant === "global"
          ? { kind: "global" }
          : {
              kind: "chapter",
              chapter: (await seedChapter(env.DB, { slug: "ny", displayName: "NY" })) as never,
            },
      user,
      roles: user ? await getUserRoles(env.DB, user.id) : [],
    }) as never,
  );
}

/** Signs a browser in as `user` and returns the code the wiki would receive. */
async function codeFor(user: UserRow, challenge: string): Promise<string> {
  const res = await authorize(authorizeUrl({}, challenge), user);
  expect(res.status).toBe(302);
  const location = new URL(res.headers.get("location")!);
  expect(`${location.origin}${location.pathname}`).toBe(REDIRECT_URI);
  expect(location.searchParams.get("state")).toBe("wiki-state");
  return location.searchParams.get("code")!;
}

function tokenRequest(
  form: Record<string, string>,
  opts: { secret?: string; host?: string; basic?: string | null } = {},
): Request {
  const credentials = `${encodeURIComponent("wiki")}:${encodeURIComponent(opts.secret ?? SECRET)}`;
  const headers = new Headers({
    "content-type": "application/x-www-form-urlencoded",
    host: opts.host ?? "accounts.sortitionusa.org",
  });
  if (opts.basic !== null) headers.set("authorization", opts.basic ?? `Basic ${btoa(credentials)}`);
  return new Request(`${GLOBAL}/api/oidc/token`, {
    method: "POST",
    headers,
    body: new URLSearchParams(form),
  });
}

async function exchange(code: string, verifier: string, opts: Parameters<typeof tokenRequest>[1] = {}) {
  const res = await handleOidcProviderRequest(
    tokenRequest(
      { grant_type: "authorization_code", code, redirect_uri: REDIRECT_URI, code_verifier: verifier },
      opts,
    ),
    env,
  );
  return res!;
}

/** Checks an ID token as the wiki does, and returns its claims. */
function idTokenClaims(idToken: string): Promise<Record<string, unknown>> {
  return verifiedClaims(idToken, SECRET);
}

describe("the authorization endpoint", () => {
  it("answers only on the accounts host", async () => {
    const admin = await seedUser(env.DB, "oidc-host@example.com");
    const res = await authorize(authorizeUrl(), admin, "chapter");
    expect(res.status).toBe(404);
  });

  it("refuses an unknown client without redirecting anywhere", async () => {
    const res = await authorize(authorizeUrl({ client_id: "someone-else" }), null);
    expect(res.status).toBe(400);
    expect(res.headers.get("location")).toBeNull();
  });

  it("refuses a redirect URI the client doesn't have, without following it", async () => {
    for (const redirect of [
      "https://evil.example/callback",
      `${REDIRECT_URI}/extra`,
      `${REDIRECT_URI}?next=https://evil.example`,
      "https://wiki.sortitionusa.org.evil.example/wiki/Special:PluggableAuthLogin",
    ]) {
      const res = await authorize(authorizeUrl({ redirect_uri: redirect }), null);
      expect(res.status, redirect).toBe(400);
      expect(res.headers.get("location"), redirect).toBeNull();
    }
  });

  it("requires PKCE with S256, answering the wiki with the error", async () => {
    const malformed: Record<string, string | null>[] = [
      { code_challenge: null },
      { code_challenge_method: "plain" },
      { code_challenge: "short" },
    ];
    for (const overrides of malformed) {
      const res = await authorize(authorizeUrl(overrides), null);
      const location = new URL(res.headers.get("location")!);
      expect(location.searchParams.get("error")).toBe("invalid_request");
      expect(location.searchParams.get("state")).toBe("wiki-state");
    }
  });

  it("sends a signed-out visitor to log in, keeping the wiki's request to come back to", async () => {
    const url = authorizeUrl();
    const res = await authorize(url, null);
    const location = new URL(res.headers.get("location")!, GLOBAL);
    expect(location.pathname).toBe("/login");
    const { pathname, search } = new URL(url);
    expect(location.searchParams.get("return")).toBe(`${pathname}${search}`);
  });

  it("turns away someone the wiki gives no rights, though they have an account", async () => {
    // Every member is a national member, who edits the wiki; someone whose
    // membership was revoked keeps their account and nothing else.
    const chapter = await seedChapter(env.DB, { slug: "oidc-revoked", displayName: "Revoked Chapter" });
    const applicant = await seedUser(env.DB, "oidc-membership-revoked@example.com");
    await seedRole(env.DB, applicant.id, chapter.id, "member");
    await revokeMembership(env.DB, applicant.id, applicant.id);
    const res = await authorize(authorizeUrl(), applicant);
    expect(new URL(res.headers.get("location")!).searchParams.get("error")).toBe("access_denied");
  });
});

describe("a closed chapter", () => {
  it("gives its admins no section for it, only what being a national member gives", async () => {
    const chapter = await seedChapter(env.DB, { slug: "oidc-closed", displayName: "Closed" });
    const admin = await seedUser(env.DB, "oidc-closed-admin@example.com");
    await seedRole(env.DB, admin.id, chapter.id, "admin");
    await env.DB.prepare("UPDATE chapters SET status = 'removed' WHERE id = ?").bind(chapter.id).run();
    const { verifier, challenge } = await pkce();

    const body = (await (await exchange(await codeFor(admin, challenge), verifier)).json()) as {
      id_token: string;
    };
    const claims = await idTokenClaims(body.id_token);
    expect(claims.wiki_groups).toEqual(["editor"]);
    expect(claims.wiki_chapters).toEqual([]);
  });
});

describe("the token endpoint", () => {
  it("trades a code for a signed ID token saying who they are and what the wiki lets them do", async () => {
    const admin = await seedUser(env.DB, "oidc-admin@example.com");
    await seedRole(env.DB, admin.id, null, "admin");
    const { verifier, challenge } = await pkce();

    const res = await exchange(await codeFor(admin, challenge), verifier);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { id_token: string; token_type: string };
    expect(body.token_type).toBe("Bearer");

    const claims = await idTokenClaims(body.id_token);
    expect(claims).toMatchObject({
      iss: GLOBAL,
      sub: admin.id,
      aud: "wiki",
      nonce: "wiki-nonce",
      email: "oidc-admin@example.com",
      // Seeded, so never signed in by a link mailed to the address.
      email_verified: false,
      wiki_groups: ["sysop", "interface-admin", "editor"],
    });
    // No display name set: a neutral stand-in, never the address.
    expect(claims.preferred_username).toBe(`Member ${admin.id.slice(0, 8)}`);
    expect(claims.exp).toBeGreaterThan(claims.iat as number);
  });

  it("tells the wiki which chapters a chapter admin edits for, beside the general pages every member edits", async () => {
    const chapter = await seedChapter(env.DB, { slug: "oidc-dc", displayName: "DC" });
    const admin = await seedUser(env.DB, "oidc-chapter-admin@example.com");
    await seedRole(env.DB, admin.id, chapter.id, "admin");
    await env.DB.prepare("UPDATE users SET display_name = 'Pat Example' WHERE id = ?").bind(admin.id).run();
    await markUserLoggedIn(env.DB, admin.id);
    const { verifier, challenge } = await pkce();

    const body = (await (await exchange(await codeFor(admin, challenge), verifier)).json()) as {
      id_token: string;
    };
    const claims = await idTokenClaims(body.id_token);
    expect(claims.wiki_groups).toEqual(["editor"]);
    expect(claims.wiki_chapters).toEqual(["oidc-dc"]);
    expect(claims.preferred_username).toBe("Pat Example");
    expect(claims.email_verified).toBe(true);
  });

  it("records that the person has signed in to the wiki, so a logout can reach them there", async () => {
    const member = await seedUser(env.DB, "oidc-signed-in@example.com");
    await seedRole(env.DB, member.id, null, "member");
    expect(await filterSignedInTo(env.DB, "wiki", [member.id])).toEqual([]);

    const { verifier, challenge } = await pkce();
    expect((await exchange(await codeFor(member, challenge), verifier)).status).toBe(200);

    expect(await filterSignedInTo(env.DB, "wiki", [member.id])).toEqual([member.id]);
  });

  it("spends a code once", async () => {
    const admin = await seedUser(env.DB, "oidc-reuse@example.com");
    await seedRole(env.DB, admin.id, null, "admin");
    const { verifier, challenge } = await pkce();
    const code = await codeFor(admin, challenge);

    expect((await exchange(code, verifier)).status).toBe(200);
    const again = await exchange(code, verifier);
    expect(again.status).toBe(400);
    expect(await again.json()).toEqual({ error: "invalid_grant" });
  });

  it("refuses a code without the verifier behind its challenge, and spends it anyway", async () => {
    const admin = await seedUser(env.DB, "oidc-pkce@example.com");
    await seedRole(env.DB, admin.id, null, "admin");
    const { verifier, challenge } = await pkce();
    const code = await codeFor(admin, challenge);

    const wrong = await exchange(code, (await pkce()).verifier);
    expect(await wrong.json()).toEqual({ error: "invalid_grant" });
    expect(await (await exchange(code, verifier)).json()).toEqual({ error: "invalid_grant" });
  });

  it("refuses a client whose secret is wrong, or that sends none", async () => {
    const admin = await seedUser(env.DB, "oidc-secret@example.com");
    await seedRole(env.DB, admin.id, null, "admin");
    const { verifier, challenge } = await pkce();
    const code = await codeFor(admin, challenge);

    for (const opts of [{ secret: "not-the-secret" }, { basic: null }, { basic: "Basic !!!" }]) {
      const res = await exchange(code, verifier, opts);
      expect(res.status).toBe(401);
      expect(res.headers.get("www-authenticate")).toContain("Basic");
    }
    // None of those spent it.
    expect((await exchange(code, verifier)).status).toBe(200);
  });

  it("refuses a code redeemed for a different redirect URI", async () => {
    const admin = await seedUser(env.DB, "oidc-redirect@example.com");
    await seedRole(env.DB, admin.id, null, "admin");
    const { verifier, challenge } = await pkce();
    const code = await codeFor(admin, challenge);

    const res = await handleOidcProviderRequest(
      tokenRequest({
        grant_type: "authorization_code",
        code,
        redirect_uri: "https://evil.example/callback",
        code_verifier: verifier,
      }),
      env,
    );
    expect(await res!.json()).toEqual({ error: "invalid_grant" });
  });

  it("asks the roles again: one revoked after the code was issued gets nothing", async () => {
    const member = await seedUser(env.DB, "oidc-revoked@example.com");
    await seedRole(env.DB, member.id, null, "member");
    const { verifier, challenge } = await pkce();
    const code = await codeFor(member, challenge);
    await revokeRole(env.DB, member.id, null, "member");

    expect(await (await exchange(code, verifier)).json()).toEqual({ error: "invalid_grant" });
  });

  it("answers only on the accounts host, leaving every other host to Astro", async () => {
    const res = await handleOidcProviderRequest(
      tokenRequest({ grant_type: "authorization_code" }, { host: "dc.sortitionusa.org" }),
      env,
    );
    expect(res).toBeNull();
    const elsewhere = await handleOidcProviderRequest(
      new Request("https://evil.example/.well-known/openid-configuration", {
        headers: { host: "evil.example" },
      }),
      env,
    );
    expect(elsewhere).toBeNull();
  });

  it("publishes a discovery document naming this provider's endpoints", async () => {
    const res = await handleOidcProviderRequest(
      new Request(`${GLOBAL}/.well-known/openid-configuration`, {
        headers: { host: "accounts.sortitionusa.org" },
      }),
      env,
    );
    const doc = (await res!.json()) as Record<string, unknown>;
    expect(doc).toMatchObject({
      issuer: GLOBAL,
      authorization_endpoint: `${GLOBAL}/api/oidc/authorize`,
      token_endpoint: `${GLOBAL}/api/oidc/token`,
      code_challenge_methods_supported: ["S256"],
      id_token_signing_alg_values_supported: ["HS256"],
    });
  });
});

describe("coming back to the accounts host after logging in", () => {
  const RETURN = "/api/oidc/authorize?client_id=wiki&state=s";

  it("records the page a login started on, and lands there once the link is followed", async () => {
    const user = await seedUser(env.DB, "oidc-return@example.com");
    const form = new FormData();
    form.set("email", user.email);
    form.set("return", RETURN);
    const sent = await magicLinkRoute(
      fakeContext({
        request: new Request(`${GLOBAL}/api/auth/magic-link`, { method: "POST", body: form }),
        tenant: { kind: "global" },
      }) as never,
    );
    expect(new URL(sent.headers.get("location")!, GLOBAL).searchParams.get("return")).toBe(RETURN);

    const row = await env.DB.prepare(
      "SELECT raw_token FROM dev_magic_link_debug WHERE email = ? AND purpose = 'login'",
    )
      .bind(user.email)
      .first<{ raw_token: string }>();
    const verified = await verify(row!.raw_token);
    expect(verified.headers.get("location")).toBe(RETURN);
  });

  it("follows nothing but a path of ours, whatever the row says", async () => {
    const user = await seedUser(env.DB, "oidc-return-unsafe@example.com");
    const raw = generateToken();
    await createMagicLinkToken(env.DB, await hashToken(raw), user.email, null, null, "//evil.example/x");
    expect((await verify(raw)).headers.get("location")).toBe("/");
  });

  async function verify(token: string) {
    const form = new FormData();
    form.set("token", token);
    return verifyRoute(
      fakeContext({
        request: new Request(`${GLOBAL}/api/auth/verify`, { method: "POST", body: form }),
        tenant: { kind: "global" },
        cookies: createCookieJar(),
      }) as never,
    );
  }
});
