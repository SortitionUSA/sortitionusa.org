import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext } from "../helpers/fakeContext";
import { onRequest } from "../../src/middleware";
import { getUserRoles } from "../../src/lib/db/roles";
import { can, canAnywhere, requireCapabilityAnywhere } from "../../src/lib/rbac/authorize";
import { listChapters, updateChapterDesign } from "../../src/lib/db/chapters";
import type { Tenant } from "../../src/lib/tenant/resolve";
import type { UserRoleRow } from "../../src/lib/db/types";

const PLACEHOLDER: Tenant = { kind: "not_found", slug: "" };

/**
 * Runs a request through the real middleware and reports where it was routed.
 *
 * The global host's root is its own page at src/pages/global/index.astro, so
 * the rewrite is load-bearing rather than cosmetic: without it `/` on the
 * global host renders the chapter home page, which has no chapter.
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

const GLOBAL = "https://chapters.sortitionusa.org";

describe("routing the chapter map", () => {
  it("rewrites the global host's root to the map page", async () => {
    const { status, rewrittenTo } = await route(`${GLOBAL}/`);

    expect(status).toBe(200);
    expect(rewrittenTo).toBe("/global");
  });

  it("carries the query string across the rewrite", async () => {
    // Every other global page depends on this — losing `?_action=` is how a
    // form POST silently re-renders instead of running its action. The map has
    // no form today, and the rewrite is shared, so pin it here too.
    const { rewrittenTo } = await route(`${GLOBAL}/?state=NY`);

    expect(rewrittenTo).toBe("/global?state=NY");
  });

  it("rewrites the global host's admin pages under /admin", async () => {
    // The management pages moved out of the root so the root could be the
    // public one. Each still has to reach its own file.
    expect((await route(`${GLOBAL}/admin`)).rewrittenTo).toBe("/global/admin");
    expect((await route(`${GLOBAL}/admin/chapters`)).rewrittenTo).toBe("/global/admin/chapters");
    expect((await route(`${GLOBAL}/admin/roles`)).rewrittenTo).toBe("/global/admin/roles");
  });

  it("rewrites the chapters embed to its global page, query and all", async () => {
    // The embed's sign-in panel is chosen by `?chapter=`, and its confirmation
    // by `?sent=1`; losing either across the rewrite loses the panel.
    const { status, rewrittenTo } = await route(`${GLOBAL}/embed/chapters?chapter=dc&sent=1`);

    expect(status).toBe(200);
    expect(rewrittenTo).toBe("/global/embed/chapters?chapter=dc&sent=1");
  });

  it("leaves a chapter host's own root alone", async () => {
    await seedChapter(env.DB, { slug: "map-chapter", displayName: "Map Chapter" });

    // Chapter hosts pass through unrewritten, so a chapter's root reaches its
    // own home page. The map is one page on one host, not a copy per tenant.
    const { rewrittenTo } = await route("https://map-chapter.sortitionusa.org/");

    expect(rewrittenTo).toBeUndefined();
  });

  it("404s the /global rewrite target asked for directly, on either host", async () => {
    // /global/* is a rewrite target, never a URL. Reachable directly it would
    // be a second address for the same page on every tenant's host — so a
    // chapter's own host has to refuse it as flatly as the global one does,
    // and never reach the page underneath.
    await seedChapter(env.DB, { slug: "map-global-guard", displayName: "Guard" });

    for (const origin of [GLOBAL, "https://map-global-guard.sortitionusa.org"]) {
      for (const path of [
        "/global",
        "/global/admin",
        "/global/admin/chapters",
        "/global/admin/roles",
        "/global/embed/chapters",
      ]) {
        const { status, rewrittenTo } = await route(`${origin}${path}`);
        expect(status, `${origin}${path}`).toBe(404);
        expect(rewrittenTo, `${origin}${path}`).toBeUndefined();
      }
    }
  });

  it("still serves the pages those targets stand behind", async () => {
    // The block is on the incoming path only: the rewrite itself is how the
    // global admin pages are reached at all.
    const { status, rewrittenTo } = await route(`${GLOBAL}/admin/chapters`);

    expect(status).toBe(200);
    expect(rewrittenTo).toBe("/global/admin/chapters");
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

  it("stores a level and refuses one the app has no entry for", async () => {
    const chapter = await seedChapter(env.DB, { slug: "map-level", displayName: "Map Level" });
    // Every chapter starts with a standing, rather than with none.
    expect(chapter.chapter_level).toBe("unassessed");

    await updateChapterDesign(env.DB, chapter.id, { level: "leading" });
    const assessed = (await listChapters(env.DB)).find((c) => c.id === chapter.id);
    expect(assessed?.chapter_level).toBe("leading");

    await expect(updateChapterDesign(env.DB, chapter.id, { level: "excellent" })).rejects.toThrow();
    // "" is not the absence here the way it is for state_code — the CHECK
    // refuses it, which is what keeps a null form field distinguishable from
    // a submitted one all the way down.
    await expect(updateChapterDesign(env.DB, chapter.id, { level: "" })).rejects.toThrow();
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

describe("who may set a chapter's level", () => {
  const LEVEL = "chapter.level.edit";

  it("refuses a chapter's own admin, from a real grant", async () => {
    // The whole point of the split, answered by the same check the Design
    // form asks to decide whether to render a <select> or a badge.
    const chapter = await seedChapter(env.DB, { slug: "lvl-admin", displayName: "Lvl Admin" });
    const user = await seedUser(env.DB, "lvl-admin@example.com");
    await seedRole(env.DB, user.id, chapter.id, "admin");

    const roles = await getUserRoles(env.DB, user.id);

    expect(can(roles, LEVEL, { chapterId: chapter.id })).toBe(false);
    // ...while everything else on that form is theirs.
    expect(can(roles, "chapter.content.edit", { chapterId: chapter.id })).toBe(true);
    expect(can(roles, "chapter.state.edit", { chapterId: chapter.id })).toBe(true);
  });

  it("allows a global admin on a chapter they hold no direct role in", async () => {
    const chapter = await seedChapter(env.DB, { slug: "lvl-global", displayName: "Lvl Global" });
    const user = await seedUser(env.DB, "lvl-global@example.com");
    await seedRole(env.DB, user.id, null, "admin");

    const roles = await getUserRoles(env.DB, user.id);

    expect(can(roles, LEVEL, { chapterId: chapter.id })).toBe(true);
  });

  it("is not reachable by holding every chapter role at once", async () => {
    // A capability withheld from the role table can't be assembled out of the
    // roles that are in it — `can` spreads a requirement across grants, so
    // this is worth pinning rather than assuming.
    const chapter = await seedChapter(env.DB, { slug: "lvl-all", displayName: "Lvl All" });
    const user = await seedUser(env.DB, "lvl-all@example.com");
    for (const role of ["admin", "coordinator", "editor", "member"] as const) {
      await seedRole(env.DB, user.id, chapter.id, role);
    }

    const roles = await getUserRoles(env.DB, user.id);

    expect(roles).toHaveLength(4);
    expect(can(roles, LEVEL, { chapterId: chapter.id })).toBe(false);
  });
});
