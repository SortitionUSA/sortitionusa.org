/**
 * The OpenID Connect clients chapters will sign people in to: the wiki, and
 * nothing else. There is no registration endpoint and no way to add a client
 * but this file, so no third party can start a sign-in that comes back to
 * them — a request naming any other client, or any other redirect URI, is
 * refused before chapters redirects anywhere (api/oidc/authorize.ts).
 *
 * The wiki is a client only in an environment that names where it is
 * (`WIKI_ORIGIN` in wrangler.jsonc) and holds the secret it shares with it
 * (`WIKI_OIDC_CLIENT_SECRET`, a Worker secret on both sides). Without both,
 * this list is empty and every sign-in request is refused.
 */
export interface OidcClient {
  id: string;
  /** Signs the client's ID tokens (HS256) and authenticates it at the token endpoint. */
  secret: string;
  /** Compared exactly: no prefix matching, no wildcards. */
  redirectUris: readonly string[];
  /** Where a logout token is POSTed to end someone's sessions there (backchannelLogout.ts). */
  backchannelLogoutUri: string;
}

export interface OidcClientEnv {
  WIKI_ORIGIN?: string;
  WIKI_OIDC_CLIENT_SECRET?: string;
}

/** The wiki's `clientID` in apps/wiki/container/LocalSettings.php. */
export const WIKI_CLIENT_ID = "wiki";

/**
 * Where MediaWiki's PluggableAuth extension receives the answer: its
 * Special:PluggableAuthLogin page, under the wiki's article path
 * (`$wgArticlePath` in apps/wiki/container/LocalSettings.php).
 */
const WIKI_REDIRECT_PATH = "/wiki/Special:PluggableAuthLogin";

/** PluggableAuth's back-channel logout route, under the wiki's rest.php. */
const WIKI_BACKCHANNEL_LOGOUT_PATH = "/rest.php/pluggableauth/v1/logout";

export function oidcClients(env: OidcClientEnv): OidcClient[] {
  if (!env.WIKI_ORIGIN || !env.WIKI_OIDC_CLIENT_SECRET) return [];
  return [
    {
      id: WIKI_CLIENT_ID,
      secret: env.WIKI_OIDC_CLIENT_SECRET,
      redirectUris: [`${env.WIKI_ORIGIN}${WIKI_REDIRECT_PATH}`],
      backchannelLogoutUri: `${env.WIKI_ORIGIN}${WIKI_BACKCHANNEL_LOGOUT_PATH}`,
    },
  ];
}

export function findOidcClient(env: OidcClientEnv, clientId: string | null): OidcClient | null {
  return oidcClients(env).find((client) => client.id === clientId) ?? null;
}
