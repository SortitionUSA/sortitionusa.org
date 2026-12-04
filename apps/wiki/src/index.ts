// The Worker in front of the wiki. MediaWiki runs in a container
// (../Dockerfile), and this is the only way a request reaches it.

import { Container, getContainer } from "@cloudflare/containers";

// Everything container/LocalSettings.php reads, passed through from this
// Worker's vars and secrets. The container has no other source of
// configuration, and the secrets never enter the image. One left unset is
// left out; LocalSettings.php refuses to start without a required one.
const PASSED = [
  "DEPLOYMENT",
  "WIKI_SERVER",
  "WIKI_SECRET_KEY",
  "WIKI_DB_SERVER",
  "WIKI_DB_NAME",
  "WIKI_DB_USER",
  "WIKI_DB_PASSWORD",
  "WIKI_DB_SSL",
  "WIKI_OIDC_ISSUER",
  "WIKI_OIDC_CLIENT_SECRET",
  // Read only by the install, so they can be deleted once it has run.
  "WIKI_ADMIN_USER",
  "WIKI_ADMIN_PASSWORD",
  "RESEND_API_KEY",
  "RESEND_FROM_EMAIL",
  "WEBSITE_ORIGIN",
] as const;

export type Env = { WIKI: DurableObjectNamespace<Wiki> } & Partial<Record<(typeof PASSED)[number], string>>;

export class Wiki extends Container<Env> {
  defaultPort = 80;
  // A cold start is a few seconds of the next visitor's time; a sleeping
  // container bills nothing.
  sleepAfter = "15m";

  constructor(ctx: DurableObjectState<object>, env: Env) {
    super(ctx, env);
    this.envVars = Object.fromEntries(PASSED.flatMap((name) => (env[name] ? [[name, env[name]]] : [])));
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.protocol === "http:") {
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    // The container is reached over plain HTTP; MediaWiki reads this to know
    // the visitor wasn't, for Secure cookies and https:// links. Set here
    // rather than passed along, so a visitor can't claim it.
    const forwarded = new Request(request);
    forwarded.headers.set("X-Forwarded-Proto", "https");
    // One named instance, so one container, which max_instances in
    // wrangler.jsonc holds too: container/start.sh's schema updates would race.
    return getContainer(env.WIKI, "wiki").fetch(forwarded);
  },
} satisfies ExportedHandler<Env>;
