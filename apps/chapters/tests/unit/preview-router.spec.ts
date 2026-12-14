import { afterEach, describe, expect, it, vi } from "vitest";
import router from "../../preview/router/src/index";
import { parsePreviewHost, previewHostname, previewOrigin } from "../../preview/router/src/routing";

const ZONE = "previews.example.dev";

describe("the hostname a preview request arrives on", () => {
  it("splits the branch from the tenant", () => {
    expect(parsePreviewHost(`pr42--dc.${ZONE}`, ZONE)).toEqual({ alias: "pr42", tenant: "dc" });
  });

  it("allows hyphens in the branch name", () => {
    expect(parsePreviewHost(`field-and-field-row--dc.${ZONE}`, ZONE)).toEqual({
      alias: "field-and-field-row",
      tenant: "dc",
    });
  });

  // The separator is doubled and a branch alias may not double a hyphen, so
  // the split is unambiguous from the left even though a slug may contain one.
  it("leaves a slug's own doubled hyphen with the slug", () => {
    expect(parsePreviewHost(`pr42--new--york.${ZONE}`, ZONE)).toEqual({ alias: "pr42", tenant: "new--york" });
  });

  it("ignores the port and the case of the host", () => {
    expect(parsePreviewHost(`PR42--DC.${ZONE.toUpperCase()}:443`, ZONE)).toEqual({
      alias: "pr42",
      tenant: "dc",
    });
  });

  it.each([
    ["no separator at all", `dc.${ZONE}`],
    ["nothing before the separator", `--dc.${ZONE}`],
    ["nothing after the separator", `pr42--.${ZONE}`],
    ["a second label", `pr42--dc.staging.${ZONE}`],
    ["another zone entirely", "pr42--dc.example.com"],
    ["the zone apex", ZONE],
    ["a tenant that could not be a slug", `pr42--9dc.${ZONE}`],
    ["a branch name doubling a hyphen before the split", `pr--42--dc.${ZONE}`],
  ])("refuses %s", (_case, host) => {
    expect(parsePreviewHost(host, ZONE)).toBeNull();
  });
});

describe("where a branch's version answers", () => {
  it("builds the alias URL on workers.dev", () => {
    expect(previewOrigin("pr42", "chapters-preview", "acct")).toBe(
      "https://pr42-chapters-preview.acct.workers.dev",
    );
  });

  // The alias and the Worker name share one DNS label; past 63 characters
  // there is no hostname to fetch, so this is a 404 rather than a failed fetch.
  it("gives up when the alias and the Worker name outgrow a DNS label", () => {
    // "chapters-preview" and its hyphen take 17 of the 63.
    expect(previewOrigin("a".repeat(46), "chapters-preview", "acct")).not.toBeNull();
    expect(previewOrigin("a".repeat(47), "chapters-preview", "acct")).toBeNull();
  });

  it("names the hostname the app should believe it is serving", () => {
    const parsed = parsePreviewHost(`pr42--new--york.${ZONE}`, ZONE);
    expect(parsed && previewHostname(parsed, ZONE)).toBe(`pr42--new--york.${ZONE}`);
  });
});

describe("what the router asks the branch's version for", () => {
  const ENV = {
    PREVIEWS_ROOT_DOMAIN: ZONE,
    PREVIEW_WORKER_NAME: "chapters-preview",
    PREVIEW_WEBSITE_WORKER_NAME: "website-preview",
    PREVIEW_WORKERS_SUBDOMAIN: "acct",
    PREVIEW_SHARED_SECRET: "the-real-secret",
  };
  const BRANCH_ORIGIN = "https://pr42-chapters-preview.acct.workers.dev";

  /** Runs the handler with `fetch` stubbed, and reports what it asked for. */
  async function forward(host: string, path: string) {
    let asked: Request | undefined;
    vi.stubGlobal("fetch", (input: Request) => {
      asked = input;
      return Promise.resolve(new Response("from the preview"));
    });

    const request = new Request(`https://${host}${path}`, {
      // A client's own copy of the router's headers, which must not survive.
      headers: { host, "x-preview-secret": "forged-by-the-client" },
    });
    const response = await router.fetch(request, ENV);
    return { response, asked };
  }

  afterEach(() => vi.unstubAllGlobals());

  it("keeps the path and the query", async () => {
    const { asked } = await forward(`pr42--dc.${ZONE}`, "/events?page=2");

    const target = new URL(asked!.url);
    expect(target.origin).toBe(BRANCH_ORIGIN);
    expect(target.pathname).toBe("/events");
    expect(target.search).toBe("?page=2");
  });

  /*
   * The path is attacker-controlled, and `//evil.example` is a scheme-relative
   * reference rather than a path: resolving it against the branch's origin
   * instead of setting it onto one discards the authority, and the request —
   * carrying the shared secret — goes wherever the path says. Whatever answers
   * is then returned as the preview's own page, on the preview's own origin.
   */
  it.each([
    ["a scheme-relative path", "//evil.example/steal"],
    ["one with an extra slash", "///evil.example/steal"],
    ["one written with a backslash", "/\\evil.example/steal"],
    ["one carrying credentials", "//user:pass@evil.example/x"],
  ])("never leaves the branch's own origin for %s", async (_case, path) => {
    const { asked } = await forward(`pr42--dc.${ZONE}`, path);

    expect(new URL(asked!.url).origin).toBe(BRANCH_ORIGIN);
  });

  it("tells the preview which hostname was asked for, in the router's own words", async () => {
    const { asked } = await forward(`pr42--new--york.${ZONE}`, "/");

    expect(asked!.headers.get("x-preview-host")).toBe(`pr42--new--york.${ZONE}`);
    // Replaced, never added to: a client cannot smuggle its own.
    expect(asked!.headers.get("x-preview-secret")).toBe("the-real-secret");
  });

  it("asks the website's preview for the branch's www, and chapters' for every other tenant", async () => {
    const website = await forward(`pr42--www.${ZONE}`, "/admin");
    expect(new URL(website.asked!.url).origin).toBe("https://pr42-website-preview.acct.workers.dev");
    expect(website.asked!.headers.get("x-preview-host")).toBe(`pr42--www.${ZONE}`);

    for (const tenant of ["accounts", "dc", "www2", "wwww"]) {
      const { asked } = await forward(`pr42--${tenant}.${ZONE}`, "/");
      expect(new URL(asked!.url).origin, tenant).toBe(BRANCH_ORIGIN);
    }
  });

  it("asks for nothing for www when its config names no website Worker", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("asked")));
    const older: Partial<typeof ENV> = { ...ENV };
    delete older.PREVIEW_WEBSITE_WORKER_NAME;
    const request = new Request(`https://pr42--www.${ZONE}/`, { headers: { host: `pr42--www.${ZONE}` } });

    expect((await router.fetch(request, older as typeof ENV)).status).toBe(404);
  });

  it("asks for nothing at all when it cannot parse the hostname", async () => {
    const { response, asked } = await forward(`dc.${ZONE}`, "/");

    expect(response.status).toBe(404);
    expect(asked).toBeUndefined();
  });
});
