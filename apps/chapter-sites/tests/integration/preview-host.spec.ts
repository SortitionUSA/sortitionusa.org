import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it } from "vitest";
import { seedChapter } from "../helpers/seed";
import { fakeContext } from "../helpers/fakeContext";
import { onRequest } from "../../src/middleware";
import type { Tenant } from "../../src/lib/tenant/resolve";

/**
 * A branch preview serves every tenant one label deep on a zone of its own —
 * `pr42--dc.<ROOT_DOMAIN>` — so that Universal SSL covers it without a
 * per-branch certificate. These cover the two halves that have to agree: the
 * prefix coming off the Host header, and going back onto every hostname the
 * app builds. A deployment where only one half knew about it would resolve the
 * right chapter and then redirect the visitor off the preview entirely.
 */
const PLACEHOLDER: Tenant = { kind: "not_found", slug: "" };

function contextFor(hostUrl: string) {
  return fakeContext({ request: new Request(hostUrl), tenant: PLACEHOLDER }) as never;
}

async function through(hostUrl: string) {
  const context = contextFor(hostUrl);
  let rewrittenTo: string | undefined;
  const next = (path?: string) => {
    rewrittenTo = path;
    return Promise.resolve(new Response("served"));
  };
  const response = (await onRequest(context, next as never)) as Response;
  const locals = (context as unknown as { locals: App.Locals }).locals;
  return { response, rewrittenTo, locals };
}

function withPreviewPrefix(prefix: string | undefined): void {
  (env as { PREVIEW_HOST_PREFIX?: string }).PREVIEW_HOST_PREFIX = prefix;
}

afterEach(() => withPreviewPrefix(undefined));

describe("a deployment with no preview prefix", () => {
  it("reads a prefixed hostname as one long slug, and finds no chapter", async () => {
    await seedChapter(env.DB, { slug: "ph1", displayName: "PH1" });

    const { rewrittenTo } = await through("https://pr42--ph1.sortitionusa.org/");

    expect(rewrittenTo).toBe("/tenant-unavailable");
  });

  it("builds sibling origins without one", async () => {
    const { locals } = await through("https://chapters.sortitionusa.org/");
    expect(locals.origins.chapter("ph1")).toBe("https://ph1.sortitionusa.org");
  });
});

describe("a branch preview", () => {
  it("resolves the chapter behind the prefix", async () => {
    const chapter = await seedChapter(env.DB, { slug: "ph2", displayName: "PH2" });
    withPreviewPrefix("pr42--");

    const { locals } = await through("https://pr42--ph2.sortitionusa.org/");

    expect(locals.tenant.kind).toBe("chapter");
    expect(locals.tenant).toMatchObject({ chapter: { id: chapter.id } });
  });

  it("resolves the global admin host behind the prefix", async () => {
    withPreviewPrefix("pr42--");

    const { locals } = await through("https://pr42--chapters.sortitionusa.org/");

    expect(locals.tenant.kind).toBe("global");
  });

  it("keeps every sibling origin inside the preview", async () => {
    withPreviewPrefix("pr42--");

    const { locals } = await through("https://pr42--chapters.sortitionusa.org/");

    expect(locals.origins.chapter("ph2")).toBe("https://pr42--ph2.sortitionusa.org");
    expect(locals.origins.global()).toBe("https://pr42--chapters.sortitionusa.org");
  });

  // The un-prefixed spelling reaches no preview — the router refuses it — so
  // answering it would serve a chapter on a hostname whose own redirects all
  // lead somewhere else.
  it("serves nothing on the bare hostname", async () => {
    await seedChapter(env.DB, { slug: "ph3", displayName: "PH3" });
    withPreviewPrefix("pr42--");

    const { rewrittenTo } = await through("https://ph3.sortitionusa.org/");

    expect(rewrittenTo).toBe("/tenant-unavailable");
  });

  it("serves nothing under another preview's prefix", async () => {
    await seedChapter(env.DB, { slug: "ph4", displayName: "PH4" });
    withPreviewPrefix("pr42--");

    const { rewrittenTo } = await through("https://pr7--ph4.sortitionusa.org/");

    expect(rewrittenTo).toBe("/tenant-unavailable");
  });
});
