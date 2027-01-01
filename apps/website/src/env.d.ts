interface ImportMetaEnv {
  /** Where a chapter's site is, `{slug}` standing in for its slug (build-vars.mjs). */
  readonly CHAPTER_ORIGIN: string;
  /** Where the wiki is, or null in an environment without one (build-vars.mjs). */
  readonly WIKI_ORIGIN: string | null;
  /** The board's address, as the governance page shows it (build-vars.mjs). */
  readonly BOARD_EMAIL: string;
  /** The executive director's address, as the governance page shows it (build-vars.mjs). */
  readonly EXECUTIVE_DIRECTOR_EMAIL: string;
  /** Where privacy requests go, as the privacy policy shows it (build-vars.mjs). */
  readonly PRIVACY_EMAIL: string;
}

// Secrets, which `wrangler types` can't see (README.md, "Signing in"). Declared on both: `env`
// from "cloudflare:workers" is typed as `Cloudflare.Env`, other generated signatures use `Env`.
interface Env {
  /** Signs the wiki's logout tokens when a role is taken away (packages/accounts' oidc/backchannelLogout.ts). */
  WIKI_OIDC_CLIENT_SECRET?: string;
  /** Squarespace's API key, for the mailing-list contact /join updates (packages/accounts' squarespace/contacts.ts). */
  SQUARESPACE_API_KEY?: string;
  /** Asks YouTube how long a video suggested for the library runs (README.md, "The library"). */
  YOUTUBE_API_KEY?: string;
}

declare namespace Cloudflare {
  interface Env {
    WIKI_OIDC_CLIENT_SECRET?: string;
    SQUARESPACE_API_KEY?: string;
    YOUTUBE_API_KEY?: string;
  }
}

// Who is signed in, set by src/middleware.ts for the account pages it serves, and empty
// everywhere else: nothing but those pages reads a session.
declare namespace App {
  interface Locals {
    user: import("@sortitionusa/accounts/db/types").UserRow | null;
    roles: import("@sortitionusa/accounts/db/types").UserRoleRow[];
  }
}
