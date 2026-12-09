import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter } from "../helpers/seed";
import { fakeContext } from "../helpers/fakeContext";
import { onRequest } from "../../src/middleware";
import type { Tenant } from "../../src/lib/tenant/resolve";

/**
 * The middleware resolves the tenant from the Host header itself, so these
 * pass a placeholder `tenant` and let it be overwritten — unlike the route
 * tests, which hand the tenant in because the route trusts `locals`.
 */
const PLACEHOLDER: Tenant = { kind: "not_found", slug: "" };

async function through(hostUrl: string): Promise<{ response: Response; reached: boolean }> {
  let reached = false;
  const next = () => {
    reached = true;
    return Promise.resolve(new Response("served"));
  };
  // Astro types a middleware's return as `void | Response`; ours always
  // answers with one, via the wrapper that applies the security headers.
  const response = (await onRequest(
    fakeContext({ request: new Request(hostUrl), tenant: PLACEHOLDER }) as never,
    next as never,
  )) as Response;
  return { response, reached };
}

describe("hosts nobody routed to this Worker", () => {
  // Regression: resolveTenant used to read the leftmost label of *any*
  // hostname as a chapter slug, which was meant for local dev but also
  // applied to Cloudflare's per-version preview URLs. ROOT_DOMAIN there still
  // names production, so anything served on a preview host builds its
  // cross-tenant redirects and cookie scopes for a domain the visitor is not
  // on — the SSO round trip either leaks back out to production or silently
  // half-works.
  it("404s a workers.dev preview URL instead of resolving a tenant", async () => {
    await seedChapter(env.DB, { slug: "hg1", displayName: "HG1" });

    const { response, reached } = await through("https://a1b2c3-chapters.someacct.workers.dev/");

    expect(response.status).toBe(404);
    expect(reached).toBe(false);
  });

  it("404s a preview URL whose leftmost label is a real chapter slug", async () => {
    await seedChapter(env.DB, { slug: "hg2", displayName: "HG2" });

    // The shape that made the old fallback dangerous rather than merely
    // useless: a hostname we don't control that still starts with a real slug.
    const { response, reached } = await through("https://hg2.someacct.workers.dev/");

    expect(response.status).toBe(404);
    expect(reached).toBe(false);
  });

  it("404s a domain that merely ends with the root domain's name", async () => {
    const { response, reached } = await through("https://notsortitionusa.org/");

    expect(response.status).toBe(404);
    expect(reached).toBe(false);
  });
});

describe("hosts this Worker does serve", () => {
  it("serves a chapter subdomain of the root domain", async () => {
    const chapter = await seedChapter(env.DB, { slug: "hg3", displayName: "HG3" });

    const { response, reached } = await through(`https://${chapter.slug}.sortitionusa.org/`);

    expect(reached).toBe(true);
    expect(response.status).toBe(200);
  });

  it("serves the global admin host", async () => {
    const { reached } = await through("https://accounts.sortitionusa.org/");
    expect(reached).toBe(true);
  });

  it("answers the accounts host's root with its own page", async () => {
    const rewrites: (string | undefined)[] = [];
    const next = (path?: string) => {
      rewrites.push(path);
      return Promise.resolve(new Response("served"));
    };
    await onRequest(
      fakeContext({
        request: new Request("https://accounts.sortitionusa.org/"),
        tenant: PLACEHOLDER,
      }) as never,
      next as never,
    );

    expect(rewrites).toEqual(["/global"]);
  });

  it("sends the pages that moved to the website there, query and all", async () => {
    for (const path of ["/admin", "/admin/members?q=ann", "/join?chapter=dc", "/admin/"]) {
      const res = (await onRequest(
        fakeContext({
          request: new Request(`https://accounts.sortitionusa.org${path}`),
          tenant: PLACEHOLDER,
        }) as never,
        (() => Promise.resolve(new Response("served"))) as never,
      )) as Response;
      expect(res.status, path).toBe(302);
      expect(res.headers.get("location"), path).toBe(`http://localhost:4322${path.replace(/\/$/, "")}`);
    }
  });

  // The carve-out that keeps `npm run dev` working off the root domain. It
  // cannot widen a deployment: no route pattern or workers.dev hostname ends
  // in `.localhost`.
  it("serves a chapter on a .localhost dev host", async () => {
    await seedChapter(env.DB, { slug: "hg4", displayName: "HG4" });

    const { reached } = await through("http://hg4.localhost:4321/");
    expect(reached).toBe(true);
  });

  it("still renders tenant-unavailable for an unknown chapter on the root domain", async () => {
    // "no such chapter" is a different answer from "not our site", and only
    // the latter is a 404.
    let rewrittenTo: string | undefined;
    const next = (path?: string) => {
      rewrittenTo = path;
      return Promise.resolve(new Response("served"));
    };
    await onRequest(
      fakeContext({
        request: new Request("https://nosuchchapter.sortitionusa.org/"),
        tenant: PLACEHOLDER,
      }) as never,
      next as never,
    );

    expect(rewrittenTo).toBe("/tenant-unavailable");
  });
});
