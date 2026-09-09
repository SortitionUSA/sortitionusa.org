import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext } from "../helpers/fakeContext";
import { onRequest } from "../../src/middleware";
import { getUserRoles } from "../../src/lib/db/roles";
import { canAnywhere, requireCapabilityAnywhere } from "../../src/lib/rbac/authorize";
import { listChapters, updateChapterDesign } from "../../src/lib/db/chapters";
import type { Tenant } from "../../src/lib/tenant/resolve";
import type { UserRoleRow } from "../../src/lib/db/types";

const PLACEHOLDER: Tenant = { kind: "not_found", slug: "" };

/**
 * Runs a request through the real middleware and reports where it was routed.
 *
 * `/map` is a page that only exists at src/pages/global/map.astro, so the
 * rewrite is load-bearing rather than cosmetic: without it the global host
 * looks for a chapter page of that name and finds none.
 */
async function route(url: string): Promise<{ status: number; rewrittenTo: string | undefined }> {
  let rewrittenTo: string | undefined;
  const next = (path?: string) => {
    rewrittenTo = path;
    return Promise.resolve(new Response("served"));
  };
  const response = (await onRequest(
    fakeContext({ request: new Request(url), tenant: PLACEHOLDER }) as never,
    next as never,
  )) as Response;
  return { status: response.status, rewrittenTo };
}

const GLOBAL = "https://local.sortitionusa.org";

describe("routing the chapter map", () => {
  it("rewrites /map to the global page on the global host", async () => {
    const { status, rewrittenTo } = await route(`${GLOBAL}/map`);

    expect(status).toBe(200);
    expect(rewrittenTo).toBe("/global/map");
  });

  it("carries the query string across the rewrite", async () => {
    // Every other global page depends on this — losing `?_action=` is how a
    // form POST silently re-renders instead of running its action. The map has
    // no form today, and the rewrite is shared, so pin it here too.
    const { rewrittenTo } = await route(`${GLOBAL}/map?state=NY`);

    expect(rewrittenTo).toBe("/global/map?state=NY");
  });

  it("does not answer /map on a chapter host", async () => {
    await seedChapter(env.DB, { slug: "map-chapter", displayName: "Map Chapter" });

    // Chapter hosts pass through unrewritten, so this reaches Astro looking
    // for a chapter page called /map, which doesn't exist. The map is one
    // page on one host, not a copy per tenant.
    const { rewrittenTo } = await route("https://map-chapter.sortitionusa.org/map");

    expect(rewrittenTo).toBeUndefined();
  });

  it("404s /global/map asked for directly", async () => {
    // /global/* is a rewrite target, never a URL. Reachable directly it would
    // be a second address for the same page on every tenant's host.
    const { status } = await route(`${GLOBAL}/global/map`);

    expect(status).toBe(404);
  });
});

describe("who may read the chapter map", () => {
  const MAP = "global.chapters.map.view";

  function localsFor(roles: UserRoleRow[]) {
    return { user: { id: "u1", email: "u@example.com" }, roles, tenant: { kind: "global" as const } };
  }

  it("admits a plain member of a chapter, on the host that has no chapter", async () => {
    // The case the page exists for, end to end from a real grant: `member`
    // holds nothing inside its own chapter, and the global host puts no
    // chapter in locals.tenant — so this only works because the check asks
    // whether the capability is held anywhere.
    const chapter = await seedChapter(env.DB, { slug: "map-m", displayName: "Map M" });
    const user = await seedUser(env.DB, "map-member@example.com");
    await seedRole(env.DB, user.id, chapter.id, "member");

    const roles = await getUserRoles(env.DB, user.id);

    expect(canAnywhere(roles, MAP)).toBe(true);
    expect(requireCapabilityAnywhere(localsFor(roles), MAP)).toBeNull();
  });

  it("admits a global admin", async () => {
    const user = await seedUser(env.DB, "map-global@example.com");
    await seedRole(env.DB, user.id, null, "admin");

    const roles = await getUserRoles(env.DB, user.id);

    expect(requireCapabilityAnywhere(localsFor(roles), MAP)).toBeNull();
  });

  it("403s an account with a login but no role anywhere", async () => {
    // Signing up is not the same as belonging: a user whose membership request
    // is still pending holds no grant, and the map is the organization's
    // roster of itself.
    const user = await seedUser(env.DB, "map-nobody@example.com");

    const roles = await getUserRoles(env.DB, user.id);

    expect(roles).toEqual([]);
    expect(requireCapabilityAnywhere(localsFor(roles), MAP)?.status).toBe(403);
  });

  it("redirects an anonymous visitor to login rather than 403ing", async () => {
    const denied = requireCapabilityAnywhere({ user: null, roles: [], tenant: { kind: "global" } }, MAP);

    expect(denied?.status).toBe(302);
    expect(denied?.headers.get("location")).toBe("/login");
  });

  it("stops holding once the role is revoked", async () => {
    const chapter = await seedChapter(env.DB, { slug: "map-rv", displayName: "Map RV" });
    const user = await seedUser(env.DB, "map-revoked@example.com");
    await seedRole(env.DB, user.id, chapter.id, "member");

    expect(canAnywhere(await getUserRoles(env.DB, user.id), MAP)).toBe(true);

    await env.DB.prepare("DELETE FROM user_roles WHERE user_id = ?").bind(user.id).run();

    expect(canAnywhere(await getUserRoles(env.DB, user.id), MAP)).toBe(false);
  });
});

describe("what the map draws chapters from", () => {
  it("stores a state code and refuses one the map can't draw", async () => {
    const chapter = await seedChapter(env.DB, { slug: "map-state", displayName: "Map State" });
    expect(chapter.state_code).toBe("");

    await updateChapterDesign(env.DB, chapter.id, { stateCode: "MD" });
    const placed = (await listChapters(env.DB)).find((c) => c.id === chapter.id);
    expect(placed?.state_code).toBe("MD");

    // The CHECK is the backstop under the form's enum: a code with no outline
    // would be a chapter that silently isn't drawn anywhere.
    await expect(updateChapterDesign(env.DB, chapter.id, { stateCode: "XX" })).rejects.toThrow();
    await expect(updateChapterDesign(env.DB, chapter.id, { stateCode: "md" })).rejects.toThrow();
  });

  it("keeps a removed chapter off the map", async () => {
    // The map lists what `listChapters` returns, which excludes removed
    // chapters by default — a chapter that was closed should not still be
    // shading a state.
    const chapter = await seedChapter(env.DB, { slug: "map-gone", displayName: "Map Gone" });
    await updateChapterDesign(env.DB, chapter.id, { stateCode: "MT" });
    await env.DB.prepare("UPDATE chapters SET status = 'removed' WHERE id = ?").bind(chapter.id).run();

    const listed = await listChapters(env.DB);

    expect(listed.some((c) => c.id === chapter.id)).toBe(false);
  });
});
