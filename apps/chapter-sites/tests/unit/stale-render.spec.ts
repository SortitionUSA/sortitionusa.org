import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * A page that handles an action result must not render the `locals` snapshot.
 *
 * Our middleware resolves the tenant and the session before Astro's action
 * middleware runs the action, so on the render that answers a successful POST
 * everything in `locals` is the row as it stood *before* the save. A page that
 * renders form values out of it shows the old ones under a "Saved." banner —
 * a failure that looks like nothing, survives a manual retest (the second
 * navigation refreshes everything), and has now shipped twice: once on the
 * Design form, once on Events.
 *
 * tests/e2e/form-saves.spec.ts catches it per page, which is the real check —
 * but only for pages someone remembered to add there, and the Events page was
 * missed for exactly that reason. This is the exhaustive half: it enumerates
 * the pages that handle an action at all and insists each one applies one of
 * the three remedies below, so a new form page cannot be written that quietly
 * has the bug.
 *
 * It is deliberately a text scan rather than a type. The three remedies are
 * different shapes of code rather than one call that could be made required,
 * and what needs to be exhaustive is the list of pages — which is a directory
 * listing, not a type.
 */

const PAGES_DIR = new URL("../../src/pages/", import.meta.url);

function pageSources(): { path: string; source: string }[] {
  return readdirSync(PAGES_DIR, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".astro"))
    .map((name) => ({
      path: `src/pages/${name}`,
      source: readFileSync(new URL(name, PAGES_DIR), "utf8"),
    }));
}

/** Pages that read back what an action did, and so could render it stale. */
function actionHandlingPages() {
  return pageSources().filter(({ source }) => source.includes("getActionResult"));
}

/**
 * Whether the page reads a *value* out of the pre-action snapshot.
 *
 * A property access, not a bare mention: `if (!locals.user) return ...` is a
 * gate and renders nothing, while `locals.user.display_name` is the stale
 * read this is about. `locals.tenant.chapter` counts either way — it is
 * invariably destructured and then rendered from.
 */
function rendersFromSnapshot(source: string): boolean {
  return source.includes("locals.tenant.chapter") || /locals\.user\./.test(source);
}

/** POST-redirect-GET: answer a successful save with a fresh GET. */
function redirectsOnSuccess(source: string): boolean {
  return /!\s*\w+\.error\s*\)\s*return Astro\.redirect\(/.test(source);
}

/** Render what the action reported it wrote, rather than what locals holds. */
function prefersActionData(source: string): boolean {
  return /result\??\.data/.test(source);
}

describe("a page that handles an action never renders a stale locals snapshot", () => {
  it("finds the pages that handle one, so this suite can't silently cover none", () => {
    // If this ever drops to zero the checks below all pass vacuously, which
    // would read as "no page has the bug" rather than "nothing was looked at".
    expect(actionHandlingPages().length).toBeGreaterThan(0);
  });

  it.each(actionHandlingPages())("$path", ({ source }) => {
    if (!rendersFromSnapshot(source)) return;

    // Both remedies are in use today — the Design and Events forms redirect,
    // /account coalesces the action's own result over locals.user — so this
    // accepts either rather than naming a winner.
    const remedied = redirectsOnSuccess(source) || prefersActionData(source);

    expect(
      remedied,
      "This page reads values out of `locals`, which middleware resolved before the action ran, " +
        "so the render answering a successful save would show the row as it was before it. Either " +
        "answer success with `if (result && !result.error) return Astro.redirect(...)`, or render " +
        "what the action reported (`result?.data?.…`) in preference to the snapshot. Then add a " +
        "case to tests/e2e/form-saves.spec.ts that asserts the new value without navigating first.",
    ).toBe(true);
  });
});
