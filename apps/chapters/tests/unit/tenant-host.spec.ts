import { describe, expect, it } from "vitest";
import { tenantSlug } from "../../src/lib/tenant/resolve";
import { tenantOrigins } from "../../src/lib/tenant/urls";

const ROOT = "sortitionusa.org";
const PREVIEWS = "sortitionusa-previews.dev";
const PREFIX = "pr42--";

describe("the tenant a hostname names", () => {
  it("reads the label left of the root domain", () => {
    expect(tenantSlug("dc.sortitionusa.org", ROOT)).toBe("dc");
  });

  it("names no tenant on the root domain itself", () => {
    expect(tenantSlug("sortitionusa.org", ROOT)).toBe("");
    expect(tenantSlug("www.sortitionusa.org", ROOT)).toBe("");
  });

  it("ignores the port and the case of the host", () => {
    expect(tenantSlug("DC.SortitionUSA.org:8787", ROOT)).toBe("dc");
  });

  it("takes the leftmost label on a .localhost dev host", () => {
    expect(tenantSlug("dc.localhost:4321", ROOT)).toBe("dc");
  });

  // isServableHost() 404s these before resolution runs; this is the second
  // line, so that calling it directly can't be talked into a chapter either.
  it("names no tenant on a host that isn't ours", () => {
    expect(tenantSlug("dc.someacct.workers.dev", ROOT)).toBe("");
    expect(tenantSlug("notsortitionusa.org", ROOT)).toBe("");
  });
});

describe("a preview's hostnames", () => {
  it("strips the configured prefix to find the tenant", () => {
    expect(tenantSlug(`pr42--dc.${PREVIEWS}`, PREVIEWS, PREFIX)).toBe("dc");
    expect(tenantSlug(`pr42--accounts.${PREVIEWS}`, PREVIEWS, PREFIX)).toBe("accounts");
  });

  /*
   * The case that makes the prefix configuration rather than something found
   * by searching the label for `--`: SLUG_PATTERN allows consecutive hyphens,
   * so a search has two readings of `pr42--new--york` and would take the
   * chapter to be `york` behind a prefix of `pr42--new--`.
   */
  it("keeps a slug that contains the separator whole", () => {
    expect(tenantSlug(`pr42--new--york.${PREVIEWS}`, PREVIEWS, PREFIX)).toBe("new--york");
  });

  it("names no tenant without the prefix, even for a real slug", () => {
    expect(tenantSlug(`dc.${PREVIEWS}`, PREVIEWS, PREFIX)).toBe("");
  });

  it("names no tenant under a different preview's prefix", () => {
    expect(tenantSlug(`pr7--dc.${PREVIEWS}`, PREVIEWS, PREFIX)).toBe("");
  });

  // Where no prefix is configured — staging, production — hostnames parse
  // exactly as they did before previews existed.
  it("is inert where no prefix is configured", () => {
    expect(tenantSlug("new--york.sortitionusa.org", ROOT)).toBe("new--york");
    expect(tenantSlug("pr42--dc.sortitionusa.org", ROOT)).toBe("pr42--dc");
  });
});

describe("the origins a page links to", () => {
  const WEBSITE = "https://website.example.workers.dev";
  const url = new URL("https://dc.sortitionusa.org/events");

  it("addresses siblings on the root domain", () => {
    const origins = tenantOrigins(url, { rootDomain: ROOT, globalSubdomain: "accounts", website: WEBSITE });
    expect(origins.chapter("nyc")).toBe("https://nyc.sortitionusa.org");
    expect(origins.global()).toBe("https://accounts.sortitionusa.org");
    expect(origins.website()).toBe(WEBSITE);
  });

  it("carries the preview prefix onto every sibling", () => {
    const previewUrl = new URL(`https://pr42--dc.${PREVIEWS}/events`);
    const origins = tenantOrigins(previewUrl, {
      rootDomain: PREVIEWS,
      globalSubdomain: "accounts",
      previewPrefix: PREFIX,
      website: WEBSITE,
    });
    expect(origins.chapter("nyc")).toBe(`https://pr42--nyc.${PREVIEWS}`);
    expect(origins.global()).toBe(`https://pr42--accounts.${PREVIEWS}`);
    // The website isn't this app, so the prefix doesn't reach it: it is
    // wherever the environment says.
    expect(origins.website()).toBe(WEBSITE);
  });

  // The dev server puts every tenant on one non-default port, over http on its
  // root under `.localhost` — see crossHostScheme.
  it("keeps the port the request came in on", () => {
    const origins = tenantOrigins(new URL("http://dc.sortitionusa.localhost:4321/"), {
      rootDomain: "sortitionusa.localhost",
      globalSubdomain: "accounts",
      website: WEBSITE,
    });
    expect(origins.global()).toBe("http://accounts.sortitionusa.localhost:4321");
  });
});
