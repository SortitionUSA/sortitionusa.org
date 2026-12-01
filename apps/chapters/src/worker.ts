// The Worker's entry point (`main` in wrangler.jsonc). Everything is Astro's,
// except the two OpenID Connect endpoints the wiki's server calls, which are
// answered first — see src/lib/oidc/provider.ts for why they can't be Astro
// routes.
import astro from "@astrojs/cloudflare/entrypoints/server";
import { withOidcProvider } from "./lib/oidc/provider";

export default withOidcProvider((request, env, ctx) => astro.fetch(request, env, ctx));
