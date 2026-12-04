import { displayNameOf } from "../accounts/profile";
import { generateToken, hashToken } from "../auth/tokens";
import { consumeOidcAuthorizationCode } from "../db/oidc";
import { getUserById } from "../db/users";
import { isGlobalHost } from "../tenant/resolve";
import { originsFor } from "../tenant/urls";
import { findOidcClient, type OidcClient, type OidcClientEnv } from "./clients";
import { signIdToken } from "./idToken";
import { currentWikiGrant } from "./wikiAccess";

/**
 * The endpoints of chapters' OpenID Connect provider that the wiki's server
 * calls, rather than a person's browser: the discovery document, the token
 * endpoint, and the access endpoint the wiki asks again at while a session
 * lasts. The other one, where a browser is sent to sign in, is an Astro route (src/pages/api/oidc/authorize.ts), because it needs the
 * session.
 *
 * These are answered by src/worker.ts before a request reaches Astro, for
 * the token endpoint's sake. OAuth has the client POST a form to it from its
 * server, with no Origin header — exactly what Astro's `security.checkOrigin`
 * refuses as a cross-site form submission, with no way to exempt one route.
 * Answering it here keeps that guard whole for everything Astro serves. Being
 * outside Astro, nothing here gets the middleware's host check or headers, so
 * each response is built complete, and only the global host is answered.
 */

export type ProviderEnv = OidcClientEnv & {
  DB: D1Database;
  ROOT_DOMAIN: string;
  GLOBAL_ADMIN_SUBDOMAIN: string;
  PREVIEW_HOST_PREFIX?: string;
  WEBSITE_ORIGIN: string;
};

export const DISCOVERY_PATH = "/.well-known/openid-configuration";
export const TOKEN_PATH = "/api/oidc/token";
export const AUTHORIZE_PATH = "/api/oidc/authorize";
export const ACCESS_PATH = "/api/oidc/access";
const SERVER_PATHS = new Set([DISCOVERY_PATH, TOKEN_PATH, ACCESS_PATH]);

/** How long the wiki may treat an ID token as fresh. It reads it once, at login. */
const ID_TOKEN_TTL_SECONDS = 300;

/** RFC 7636 §4.1: 43 to 128 characters, all unreserved. */
const CODE_VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;

/** The issuer, which is the global host: where authentication happens (docs/auth.md). */
export function oidcIssuer(url: URL, env: ProviderEnv): string {
  return originsFor(url, env).global();
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      // RFC 6749 §5.1: a token response must never be cached, and nothing
      // else here is worth caching either.
      "Cache-Control": "no-store",
      Pragma: "no-cache",
      "X-Content-Type-Options": "nosniff",
      ...extra,
    },
  });
}

function oauthError(error: string, status = 400): Response {
  return json({ error }, status);
}

/**
 * A Worker that answers this module's endpoints and hands everything
 * else to `fallback`: Astro, in src/worker.ts; a 404, for the integration
 * pool, which can't load Astro (tests/helpers/test-worker.ts).
 */
export function withOidcProvider(
  fallback: (request: Request, env: Env, ctx: ExecutionContext) => Response | Promise<Response>,
): ExportedHandler<Env> {
  return {
    async fetch(request, env, ctx) {
      return (await handleOidcProviderRequest(request, env)) ?? fallback(request, env, ctx);
    },
  };
}

/** Answers a request this module owns, or returns null to let Astro have it. */
export async function handleOidcProviderRequest(
  request: Request,
  env: ProviderEnv,
): Promise<Response | null> {
  const url = new URL(request.url);
  if (!SERVER_PATHS.has(url.pathname)) return null;

  // Anything but the global host falls through to Astro, which answers it as
  // it answers any path it doesn't serve on that host.
  if (!isGlobalHost(request.headers.get("host") ?? "", env)) return null;

  if (url.pathname === DISCOVERY_PATH) {
    if (request.method !== "GET" && request.method !== "HEAD") return oauthError("invalid_request", 405);
    return json(discoveryDocument(oidcIssuer(url, env)));
  }

  if (request.method !== "POST") return oauthError("invalid_request", 405);
  return url.pathname === TOKEN_PATH ? tokenResponse(request, url, env) : accessResponse(request, env);
}

/**
 * What the wiki's OpenID Connect library reads to find everything else. It
 * describes only what this provider does: one flow, one signing algorithm,
 * one way to authenticate. There is no `jwks_uri` because there are no
 * public keys — ID tokens are signed with the client's own secret (see
 * signIdToken) — and no userinfo endpoint, because every claim the wiki
 * reads is in the ID token.
 */
export function discoveryDocument(issuer: string) {
  return {
    issuer,
    authorization_endpoint: `${issuer}${AUTHORIZE_PATH}`,
    token_endpoint: `${issuer}${TOKEN_PATH}`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["HS256"],
    token_endpoint_auth_methods_supported: ["client_secret_basic"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: ["openid", "profile", "email"],
    claims_supported: [
      "sub",
      "email",
      "email_verified",
      "name",
      "preferred_username",
      "wiki_groups",
      "wiki_chapters",
    ],
  };
}

/**
 * The client named by HTTP Basic credentials (RFC 6749 §2.3.1), if the
 * secret is right. Each half is form-urlencoded before the pair is base64'd.
 */
async function authenticateClient(request: Request, env: ProviderEnv): Promise<OidcClient | null> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(header);
  if (!match) return null;

  let decoded: string;
  try {
    decoded = atob(match[1]!);
  } catch {
    return null;
  }
  const colon = decoded.indexOf(":");
  if (colon < 0) return null;
  const formDecode = (part: string) => decodeURIComponent(part.replace(/\+/g, " "));
  let id: string;
  let secret: string;
  try {
    id = formDecode(decoded.slice(0, colon));
    secret = formDecode(decoded.slice(colon + 1));
  } catch {
    return null;
  }

  const client = findOidcClient(env, id);
  if (!client) return null;
  return (await secretsMatch(secret, client.secret)) ? client : null;
}

/**
 * Compares in constant time. Both sides are hashed first, so the comparison
 * is always of two equal-length digests and leaks neither the secret's
 * length nor how much of it a guess got right.
 */
async function secretsMatch(given: string, expected: string): Promise<boolean> {
  const digest = async (value: string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  const [a, b] = [await digest(given), await digest(expected)];
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i]! ^ b[i]!;
  return difference === 0;
}

function invalidClient(): Response {
  return json({ error: "invalid_client" }, 401, { "WWW-Authenticate": 'Basic realm="chapters"' });
}

async function tokenResponse(request: Request, url: URL, env: ProviderEnv): Promise<Response> {
  const client = await authenticateClient(request, env);
  if (!client) return invalidClient();

  const form = new URLSearchParams(await request.text());
  if (form.get("grant_type") !== "authorization_code") return oauthError("unsupported_grant_type");

  const code = form.get("code");
  const redirectUri = form.get("redirect_uri");
  const verifier = form.get("code_verifier");
  if (!code || !redirectUri || !verifier) return oauthError("invalid_request");

  const row = await consumeOidcAuthorizationCode(env.DB, await hashToken(code), client.id, redirectUri);
  if (!row) return oauthError("invalid_grant");

  // S256 is base64url(SHA-256(verifier)), which is what hashToken computes.
  // A code taken in transit is useless without the verifier the wiki kept.
  if (!CODE_VERIFIER.test(verifier) || (await hashToken(verifier)) !== row.code_challenge) {
    return oauthError("invalid_grant");
  }

  // The roles are asked again rather than trusted from when the code was
  // minted, a minute ago at most, so a role revoked in between is already gone.
  const [user, grant] = await Promise.all([
    getUserById(env.DB, row.user_id),
    currentWikiGrant(env.DB, row.user_id),
  ]);
  if (!user || !grant) return oauthError("invalid_grant");

  const now = Math.floor(Date.now() / 1000);
  // The name every edit is signed with in the wiki's public history, so only
  // what the person chose to show: their display name, or a neutral stand-in.
  // Never the email address. The wiki's LocalSettings.php falls back to the
  // same stand-in for a name it can't use.
  const name = displayNameOf(user) ?? `Member ${user.id.slice(0, 8)}`;

  const idToken = await signIdToken(
    {
      iss: oidcIssuer(url, env),
      sub: user.id,
      aud: client.id,
      iat: now,
      exp: now + ID_TOKEN_TTL_SECONDS,
      ...(row.nonce ? { nonce: row.nonce } : {}),
      email: user.email,
      email_verified: true,
      name,
      preferred_username: name,
      wiki_groups: grant.groups,
      wiki_chapters: grant.chapters,
    },
    client.secret,
  );

  return json({
    // OAuth requires an access token, and this provider protects no resource
    // it could be spent on: it is random, stored nowhere and accepted
    // nowhere. Everything the wiki needs is in the ID token.
    access_token: generateToken(),
    token_type: "Bearer",
    expires_in: ID_TOKEN_TTL_SECONDS,
    id_token: idToken,
  });
}

/**
 * What someone signed in to the wiki may do there now, as the ID token would
 * say it, or `active: false` for an account gone or given nothing: how the
 * wiki hears of a change while a session lasts (docs/auth.md).
 *
 * Authenticated as the token endpoint is, with the client's own secret, and
 * answering nothing but what that client would be told at a sign-in. Shaped
 * after token introspection (RFC 7662), which answers `active` the same way.
 */
async function accessResponse(request: Request, env: ProviderEnv): Promise<Response> {
  if (!(await authenticateClient(request, env))) return invalidClient();

  const subject = new URLSearchParams(await request.text()).get("sub");
  if (!subject) return oauthError("invalid_request");

  const grant = await currentWikiGrant(env.DB, subject);
  if (!grant) return json({ active: false });
  return json({ active: true, wiki_groups: grant.groups, wiki_chapters: grant.chapters });
}
