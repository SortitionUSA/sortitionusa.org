import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter } from "../helpers/seed";
import { fakeContext } from "../helpers/fakeContext";
import { onRequest } from "../../src/middleware";
import type { Tenant } from "../../src/lib/tenant/resolve";

/**
 * The app-wide headers are applied by one wrapper around every response
 * src/middleware.ts produces, so these go through that wrapper rather than
 * calling securityHeaders() — a route that answered before the wrapper, or a
 * branch that returned a response built somewhere else, is the failure worth
 * catching and only the whole middleware can show it.
 *
 * What a browser is still needed for is the other half: whether the pages can
 * actually live inside this policy. That stays in tests/e2e, which listens for
 * the browser's own securitypolicyviolation events.
 */
const PLACEHOLDER: Tenant = { kind: "not_found", slug: "" };

async function headersFor(hostUrl: string): Promise<Headers> {
  const response = (await onRequest(
    fakeContext({ request: new Request(hostUrl), tenant: PLACEHOLDER }) as never,
    (() => Promise.resolve(new Response("served"))) as never,
  )) as Response;
  return response.headers;
}

describe("every routed response carries the app-wide security headers", () => {
  it("sets them on a chapter's pages", async () => {
    const chapter = await seedChapter(env.DB, { slug: "sh-pages", displayName: "SH" });
    const host = `${chapter.slug}.sortitionusa.org`;

    for (const path of ["/", "/login", "/signup", "/admin", "/admin/design"]) {
      const headers = await headersFor(`https://${host}${path}`);

      const csp = headers.get("content-security-policy");
      // script-src without 'unsafe-inline'/'unsafe-eval' is the whole point:
      // with either of those present an injected <script> executes and the
      // rest of the policy is decoration.
      expect(csp, path).toContain("script-src 'self'");
      expect(csp, path).not.toContain("unsafe-eval");
      expect(csp, path).toMatch(/script-src 'self';/);
      expect(csp, path).toContain("frame-ancestors 'self'");
      expect(csp, path).toContain("base-uri 'none'");
      expect(csp, path).toContain("object-src 'none'");
      expect(csp, path).toContain("form-action 'self'");

      expect(headers.get("x-frame-options"), path).toBe("SAMEORIGIN");
      expect(headers.get("x-content-type-options"), path).toBe("nosniff");
      expect(headers.get("referrer-policy"), path).toBe("strict-origin-when-cross-origin");
      expect(headers.get("cross-origin-opener-policy"), path).toBe("same-origin");
      expect(headers.get("permissions-policy"), path).toContain("geolocation=()");
    }
  });

  it("sets them on the global host too", async () => {
    for (const path of ["/", "/admin/chapters", "/admin/roles"]) {
      const headers = await headersFor(`https://chapters.sortitionusa.org${path}`);

      expect(headers.get("content-security-policy"), path).toContain("script-src 'self'");
      expect(headers.get("x-frame-options"), path).toBe("SAMEORIGIN");
    }
  });

  it("lets the organization's site frame the chapters embed, and nothing else", async () => {
    const headers = await headersFor("https://chapters.sortitionusa.org/embed/chapters");

    const csp = headers.get("content-security-policy");
    expect(csp).toContain("frame-ancestors 'self' https://sortitionusa.org https://www.sortitionusa.org;");
    // SAMEORIGIN can't name another origin, so where it is still honoured it
    // would refuse the parent the policy admits.
    expect(headers.get("x-frame-options")).toBeNull();
    // The rest of the policy is the app-wide one, unchanged.
    expect(csp).toMatch(/script-src 'self';/);
    expect(csp).toContain("form-action 'self'");
  });

  it("keeps every other page same-origin only, including the embed's path on a chapter", async () => {
    // The exception is decided on the global host's rewrite. A chapter has no
    // embed, and a trailing slash or other spelling must not be what widens it.
    const chapter = await seedChapter(env.DB, { slug: "sh-embed", displayName: "SH Embed" });
    for (const url of [
      `https://${chapter.slug}.sortitionusa.org/embed/chapters`,
      "https://chapters.sortitionusa.org/",
      "https://chapters.sortitionusa.org/login",
      "https://chapters.sortitionusa.org/embed",
      "https://chapters.sortitionusa.org/admin/chapters",
    ]) {
      const headers = await headersFor(url);
      expect(headers.get("content-security-policy"), url).toContain("frame-ancestors 'self';");
      expect(headers.get("x-frame-options"), url).toBe("SAMEORIGIN");
    }
  });

  it("sets them on the responses no route produced", async () => {
    // The refusals are built inline rather than handed back from a page, and
    // they are exactly the responses an attacker sees most of.
    for (const url of [
      "https://a1b2c3-local-chapter-sites.someacct.workers.dev/",
      "https://dc.sortitionusa.org/global/admin",
      "https://nosuchchapter.sortitionusa.org/",
    ]) {
      expect((await headersFor(url)).get("content-security-policy"), url).toContain("script-src 'self'");
    }
  });

  it("names our own tenants in form-action, because logging in answers across hosts", async () => {
    // The loop above only checks the prefix. The sibling source is the part a
    // `'self'`-only policy would silently break: /login POSTs on the global
    // host and redirects back to the chapter that asked.
    const headers = await headersFor("https://dc.sortitionusa.org/login");

    expect(headers.get("content-security-policy")).toContain("form-action 'self' https://*.sortitionusa.org");
  });
});
