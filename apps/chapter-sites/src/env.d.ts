/// <reference types="astro/client" />

// RESEND_API_KEY is a wrangler secret (never checked into wrangler.jsonc
// vars), so it isn't picked up by the generated worker-configuration.d.ts.
// `import { env } from "cloudflare:workers"` is typed as `Cloudflare.Env`
// there, not the bare global `Env` — declaration-merge onto both, since
// other generated signatures (e.g. ExportedHandler<Env>) use the bare one.
//
// RESEND_REPLY_TO_EMAIL is declared here for the same reason it is optional:
// no environment sets it yet, so `wrangler types` has nothing to infer from.
// It is a plain var, not a secret — set it per environment in wrangler.jsonc
// once there is a monitored mailbox to name.
interface Env {
  RESEND_API_KEY: string;
  /** Test/dev-only: enables the X-Dev-Chapter-Slug tenant override header (see src/middleware.ts). */
  ENABLE_DEV_TENANT_HEADER?: string;
  /** Where replies to a no-reply magic-link email should land (see src/lib/auth/email.ts). */
  RESEND_REPLY_TO_EMAIL?: string;
}

declare namespace Cloudflare {
  interface Env {
    RESEND_API_KEY: string;
    ENABLE_DEV_TENANT_HEADER?: string;
    RESEND_REPLY_TO_EMAIL?: string;
  }
}

// @astrojs/cloudflare's own types.d.ts declares `interface Locals extends
// Runtime {}` (giving `cfContext: ExecutionContext`) in this same ambient
// namespace; this merges our app-specific fields onto it. Bindings/vars/
// secrets are read via `import { env } from "cloudflare:workers"`, not
// through locals, as of this adapter version.
declare namespace App {
  interface Locals {
    user: import("./lib/db/types").UserRow | null;
    roles: import("./lib/db/types").UserRoleRow[];
    tenant: import("./lib/tenant/resolve").Tenant;
  }
}
