/// <reference types="astro/client" />

// RESEND_API_KEY is a wrangler secret (never checked into wrangler.jsonc
// vars), so it isn't picked up by the generated worker-configuration.d.ts.
// `import { env } from "cloudflare:workers"` is typed as `Cloudflare.Env`
// there, not the bare global `Env` — declaration-merge onto both, since
// other generated signatures (e.g. ExportedHandler<Env>) use the bare one.
//
// RESEND_REPLY_TO_EMAIL is *not* declared here: staging sets it in
// wrangler.jsonc, so `wrangler types` infers it — as optional, because the
// other environments leave it unset. Re-declaring it as a plain `string`
// would only widen that away.
interface Env {
  RESEND_API_KEY: string;
  /** Test/dev-only: enables the X-Dev-Chapter-Slug tenant override header (see src/middleware.ts). */
  ENABLE_DEV_TENANT_HEADER?: string;
  /**
   * The label every hostname of a branch preview carries ahead of its tenant,
   * separator included — `pr42--` serves `pr42--dc.<ROOT_DOMAIN>`. Written per
   * version at upload time, and unset everywhere else, which is what makes
   * staging and production parse hostnames exactly as they did before it
   * existed. See src/lib/tenant/resolve.ts.
   */
  PREVIEW_HOST_PREFIX?: string;
  /**
   * The secret the wiki authenticates with at the OpenID Connect token
   * endpoint, and that signs its ID tokens. A Worker secret on both sides,
   * and absent where there is no wiki — see src/lib/oidc/clients.ts.
   */
  WIKI_OIDC_CLIENT_SECRET?: string;
  /** Squarespace's API key — see src/lib/squarespace/contacts.ts. */
  SQUARESPACE_API_KEY?: string;
}

declare namespace Cloudflare {
  interface Env {
    RESEND_API_KEY: string;
    ENABLE_DEV_TENANT_HEADER?: string;
    PREVIEW_HOST_PREFIX?: string;
    WIKI_OIDC_CLIENT_SECRET?: string;
    SQUARESPACE_API_KEY?: string;
  }
}

// @astrojs/cloudflare's own types.d.ts declares `interface Locals extends
// Runtime {}` (giving `cfContext: ExecutionContext`) in this same ambient
// namespace; this merges our app-specific fields onto it. Bindings/vars/
// secrets are read via `import { env } from "cloudflare:workers"`, not
// through locals, as of this adapter version.
declare namespace App {
  interface Locals {
    user: import("@sortitionusa/accounts/db/types").UserRow | null;
    roles: import("@sortitionusa/accounts/db/types").UserRoleRow[];
    tenant: import("./lib/tenant/resolve").Tenant;
    origins: import("./lib/tenant/urls").TenantOrigins;
  }
}
