import { describe, expect, it } from "vitest";
import { previewRedirect, restorePreviewRequest } from "../../../../packages/astro/preview/entry/restore.mjs";

/**
 * In workerd rather than unit, for one reason that decides whether any of this
 * works: `Host` is a forbidden header name in the fetch standard, and a
 * browser's Headers.set() drops it silently. If workerd did the same, the app
 * would go on reading workers.dev as its hostname and answer 404 to every
 * request in every preview — with nothing in a Node-based test to say so.
 */
const SECRET = "s3cret-value-from-the-router";
const ROOT = "previews.example.dev";

const PREVIEW_ENV = {
  ROOT_DOMAIN: ROOT,
  PREVIEW_HOST_PREFIX: "pr42--",
  PREVIEW_SHARED_SECRET: SECRET,
};

function forwarded(
  host: string,
  init: { secret?: string; url?: string; method?: string; body?: string } = {},
) {
  const headers = new Headers({ "x-preview-secret": init.secret ?? SECRET, "x-forwarded-proto": "https" });
  if (host) headers.set("x-preview-host", host);
  return new Request(init.url ?? "https://pr42-chapters-preview.acct.workers.dev/events?page=2", {
    method: init.method ?? "GET",
    headers,
    body: init.body,
  });
}

describe("a request forwarded by the previews router", () => {
  it("comes out addressed to the hostname the browser asked for", async () => {
    const restored = await restorePreviewRequest(forwarded(`pr42--dc.${ROOT}`), PREVIEW_ENV);

    expect(new URL(restored.url).host).toBe(`pr42--dc.${ROOT}`);
    expect(restored.headers.get("host")).toBe(`pr42--dc.${ROOT}`);
  });

  it("keeps the path, the query and the method", async () => {
    const restored = await restorePreviewRequest(
      forwarded(`pr42--dc.${ROOT}`, { method: "POST", body: "a=1" }),
      PREVIEW_ENV,
    );

    const url = new URL(restored.url);
    expect(url.pathname).toBe("/events");
    expect(url.search).toBe("?page=2");
    expect(restored.method).toBe("POST");
    await expect(restored.text()).resolves.toBe("a=1");
  });

  it("leaves nothing behind for a handler to read instead of its own hostname", async () => {
    const restored = await restorePreviewRequest(forwarded(`pr42--dc.${ROOT}`), PREVIEW_ENV);

    expect(restored.headers.get("x-preview-host")).toBeNull();
    expect(restored.headers.get("x-preview-secret")).toBeNull();
    expect(restored.headers.get("x-forwarded-proto")).toBe("https");
  });
});

/**
 * Every refusal returns the request untouched rather than an error, which
 * leaves its Host saying workers.dev — a hostname isServableHost() answers 404
 * to. Failing closed and failing quietly are the same thing here.
 */
describe("a request the app should not believe", () => {
  async function refused(request: Request, env = PREVIEW_ENV): Promise<boolean> {
    const restored = await restorePreviewRequest(request, env);
    return new URL(restored.url).host === "pr42-chapters-preview.acct.workers.dev";
  }

  it("carries the wrong secret", async () => {
    expect(await refused(forwarded(`pr42--dc.${ROOT}`, { secret: "wrong" }))).toBe(true);
  });

  it("carries no secret at all", async () => {
    const request = forwarded(`pr42--dc.${ROOT}`);
    request.headers.delete("x-preview-secret");
    expect(await refused(new Request(request))).toBe(true);
  });

  // The secret says the router sent it; these say it stayed in its own
  // namespace. A leaked secret must not make the app answer as any hostname.
  it("names a host outside the preview's root domain", async () => {
    expect(await refused(forwarded("pr42--dc.sortitionusa.org"))).toBe(true);
  });

  it("names a host without this preview's prefix", async () => {
    expect(await refused(forwarded(`dc.${ROOT}`))).toBe(true);
  });

  it("names another branch's prefix", async () => {
    expect(await refused(forwarded(`pr7--dc.${ROOT}`))).toBe(true);
  });

  it("names a host two labels deep, which no certificate covers", async () => {
    expect(await refused(forwarded(`pr42--dc.staging.${ROOT}`))).toBe(true);
  });

  it("asks for nothing at all", async () => {
    expect(await refused(forwarded(""))).toBe(true);
  });
});

/**
 * The reason staging and production are safe is that they set none of these —
 * on top of not containing the file at all, which is the build's job
 * (packages/astro/preview/wrap-entry.mjs).
 */
describe("a deployment that is not a preview", () => {
  it.each([
    ["no shared secret", { ...PREVIEW_ENV, PREVIEW_SHARED_SECRET: undefined }],
    ["no host prefix", { ...PREVIEW_ENV, PREVIEW_HOST_PREFIX: undefined }],
    ["no root domain", { ...PREVIEW_ENV, ROOT_DOMAIN: undefined }],
    ["none of them", {}],
  ])("ignores the headers entirely with %s", async (_case, env) => {
    const restored = await restorePreviewRequest(forwarded(`pr42--dc.${ROOT}`), env);

    expect(new URL(restored.url).host).toBe("pr42-chapters-preview.acct.workers.dev");
    // Untouched, not merely unrestored: the request is the one that arrived.
    expect(restored.headers.get("x-preview-host")).toBe(`pr42--dc.${ROOT}`);
  });
});

/**
 * `wrangler versions upload` prints the alias URL, so it is the address people
 * actually hold. Left alone the app 404s it — correctly, since it names no
 * tenant — which reads as a broken preview rather than as the wrong door.
 */
describe("someone holding the alias URL", () => {
  const withGlobal = { ...PREVIEW_ENV, GLOBAL_ADMIN_SUBDOMAIN: "accounts" };

  it("is sent to the branch's global admin host, keeping where they were going", async () => {
    const request = new Request("https://pr42-chapters-preview.acct.workers.dev/admin/chapters?page=2");

    const response = previewRedirect(request, withGlobal);

    expect(response?.status).toBe(302);
    expect(response?.headers.get("location")).toBe(`https://pr42--accounts.${ROOT}/admin/chapters?page=2`);
  });

  // A redirect drops the body, so a form submission is refused rather than
  // silently lost — it falls through to the app's own 404.
  it("is left alone when it would lose a request body", () => {
    const request = new Request("https://pr42-chapters-preview.acct.workers.dev/", {
      method: "POST",
      body: "a=1",
    });

    expect(previewRedirect(request, withGlobal)).toBeNull();
  });

  it("is left alone on a hostname the preview already serves", () => {
    const request = new Request(`https://pr42--dc.${ROOT}/events`);

    expect(previewRedirect(request, withGlobal)).toBeNull();
  });

  it("is left alone outside a preview", () => {
    const request = new Request("https://a1b2c3-chapters.acct.workers.dev/");

    expect(previewRedirect(request, { GLOBAL_ADMIN_SUBDOMAIN: "accounts" })).toBeNull();
  });
});

/**
 * The main website's preview shares this entry, but answers as one hostname,
 * `<prefix>www` (PREVIEW_HOST_LABEL), which the router sends to it. Told any
 * other, it doesn't believe it, so even the router's secret can't make it
 * answer as a chapter — or set cookies as one.
 */
describe("a preview with one hostname of its own", () => {
  const WEBSITE_ENV = { ...PREVIEW_ENV, PREVIEW_HOST_LABEL: "www" };

  it("comes out addressed to that hostname", async () => {
    const restored = await restorePreviewRequest(forwarded(`pr42--www.${ROOT}`), WEBSITE_ENV);

    expect(restored.headers.get("host")).toBe(`pr42--www.${ROOT}`);
  });

  it.each(["dc", "accounts", "wwww"])("believes no other label, %s", async (label) => {
    const request = forwarded(`pr42--${label}.${ROOT}`);

    expect(await restorePreviewRequest(request, WEBSITE_ENV)).toBe(request);
  });

  it("sends someone holding its alias URL to that hostname", () => {
    const request = new Request("https://pr42-website-preview.acct.workers.dev/admin?x=1");

    const response = previewRedirect(request, WEBSITE_ENV);

    expect(response?.headers.get("location")).toBe(`https://pr42--www.${ROOT}/admin?x=1`);
  });
});
