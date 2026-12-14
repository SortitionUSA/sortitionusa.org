import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { createOidcAuthorizationCode } from "@sortitionusa/accounts/db/oidc";
import { findOidcClient } from "@sortitionusa/accounts/oidc/clients";
import { hasWikiAccess, wikiGrant } from "@sortitionusa/accounts/oidc/wikiAccess";

/** RFC 7636 §4.2: an S256 challenge is a base64url SHA-256, 43 characters. */
const CODE_CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

function redirectTo(url: string): Response {
  return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
}

/**
 * Where the wiki sends a browser to sign in: chapters' OpenID Connect
 * authorization endpoint (src/lib/oidc, docs/auth.md). It answers with a
 * redirect to the wiki carrying a single-use code, which the wiki's server
 * trades for who the person is (src/lib/oidc/provider.ts).
 *
 * The client and its redirect URI are checked before anything else, and a
 * request failing either is answered here, with no redirect: the URI is the
 * one thing in the request an attacker would choose, and only a client we
 * listed, at a URI we listed for it, is ever sent anything (OAuth 2.0
 * Security BCP §4.1). Every later refusal goes back to that listed URI, as
 * OAuth expects, where the wiki shows it.
 *
 * A visitor who isn't signed in is sent to log in, and comes back here once
 * they have, with the wiki's request intact: the path rides on the emailed
 * link (migration 0017). One who is signed in but may do nothing on the wiki
 * is refused — the wiki only lets in people chapters gives rights there.
 */
export const GET: APIRoute = async ({ locals, url }) => {
  if (locals.tenant.kind !== "global") return new Response("Not found", { status: 404 });

  const params = url.searchParams;
  const client = findOidcClient(env, params.get("client_id"));
  const redirectUri = params.get("redirect_uri") ?? "";
  if (!client || !client.redirectUris.includes(redirectUri)) {
    return new Response("This sign-in request isn't one we recognize.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const state = params.get("state");
  const answer = (result: Record<string, string>) => {
    const back = new URL(redirectUri);
    for (const [key, value] of Object.entries(result)) back.searchParams.set(key, value);
    if (state) back.searchParams.set("state", state);
    return redirectTo(back.toString());
  };

  if (params.get("response_type") !== "code") return answer({ error: "unsupported_response_type" });
  if (!(params.get("scope") ?? "").split(" ").includes("openid")) return answer({ error: "invalid_scope" });
  // PKCE is required, and only S256: a code is only ever redeemable by
  // whoever made the request that minted it.
  const codeChallenge = params.get("code_challenge") ?? "";
  if (params.get("code_challenge_method") !== "S256" || !CODE_CHALLENGE.test(codeChallenge)) {
    return answer({ error: "invalid_request" });
  }

  if (!locals.user) {
    return redirectTo(`/login?${new URLSearchParams({ return: `${url.pathname}${url.search}` })}`);
  }

  if (!hasWikiAccess(await wikiGrant(env.DB, locals.roles))) return answer({ error: "access_denied" });

  const code = generateToken();
  await createOidcAuthorizationCode(env.DB, await hashToken(code), {
    userId: locals.user.id,
    clientId: client.id,
    redirectUri,
    codeChallenge,
    nonce: params.get("nonce"),
  });
  return answer({ code });
};
