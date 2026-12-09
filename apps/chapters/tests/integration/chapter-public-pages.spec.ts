import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext, createCookieJar } from "../helpers/fakeContext";
import { onRequest } from "../../src/middleware";
import { SESSION_COOKIE_NAME } from "@sortitionusa/accounts/auth/session";
import { ALIGNMENT_STAMP_COOKIE, SSO_HINT_COOKIE, nowStamp } from "@sortitionusa/accounts/auth/alignment";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { createSessionRecord } from "@sortitionusa/accounts/db/sessions";
import {
  ANONYMOUS_CHAPTER_PAGES,
  CHAPTER_NAV,
  CHAPTER_PUBLIC_PATHS,
} from "../../src/lib/chapters/publicPages";
import type { Tenant } from "../../src/lib/tenant/resolve";
import type { UserRow } from "@sortitionusa/accounts/db/types";

/**
 * A members-only chapter closes every page the nav offers, not just the ones
 * that happened to exist when the rule was written.
 *
 * The regression this pins: /about and /events were added to the chapter nav
 * after the visibility check named "/" and "/location" by hand. A new public
 * page that misses that list is readable by anyone who knows its URL, on a
 * chapter that explicitly asked not to be — so the nav and the check now read
 * one list, and this walks that list rather than restating it.
 */
const PLACEHOLDER: Tenant = { kind: "not_found", slug: "" };

async function get(
  host: string,
  path: string,
  cookies: Record<string, string> = {},
): Promise<{ status: number; location: string | null; reached: boolean }> {
  let reached = false;
  const next = () => {
    reached = true;
    return Promise.resolve(new Response("served"));
  };

  const response = (await onRequest(
    fakeContext({
      request: new Request(`https://${host}${path}`, { headers: { accept: "text/html", host } }),
      tenant: PLACEHOLDER,
      cookies: createCookieJar(cookies),
    }) as never,
    next as never,
  )) as Response;

  return { status: response.status, location: response.headers.get("location"), reached };
}

/**
 * The cookies a member's browser carries on this chapter: a host-scoped
 * session, plus the two alignment stamps saying it is already in step with the
 * accounts host. Without the stamps every request bounces off to align first and
 * the visibility rule below never gets asked — see src/lib/auth/alignment.ts.
 */
async function memberCookies(user: UserRow, host: string): Promise<Record<string, string>> {
  const raw = generateToken();
  await createSessionRecord(env.DB, user.id, host, await hashToken(raw));
  const stamp = String(nowStamp());
  return {
    [SESSION_COOKIE_NAME]: raw,
    [SSO_HINT_COOKIE]: stamp,
    [ALIGNMENT_STAMP_COOKIE]: stamp,
  };
}

describe("a members-only chapter's public pages", () => {
  it("closes every page in the nav to a visitor with no session", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "closed", displayName: "Closed" },
      { visibility: "members_only" },
    );
    const host = `${chapter.slug}.sortitionusa.org`;

    for (const path of CHAPTER_PUBLIC_PATHS) {
      const { status, location, reached } = await get(host, path);
      expect(status, path).toBe(302);
      expect(location, path).toBe("/login");
      expect(reached, path).toBe(false);
    }
  });

  it("opens all of them to a member of that chapter", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "closed-member", displayName: "Closed" },
      { visibility: "members_only" },
    );
    const host = `${chapter.slug}.sortitionusa.org`;
    const user = await seedUser(env.DB, "member@example.com");
    await seedRole(env.DB, user.id, chapter.id, "member");
    const cookies = await memberCookies(user, host);

    for (const path of CHAPTER_PUBLIC_PATHS) {
      const { reached } = await get(host, path, cookies);
      expect(reached, path).toBe(true);
    }
  });

  /*
   * Regression: the gate matched `CHAPTER_PUBLIC_PATHS` by exact string, and
   * Astro's `trailingSlash` default is "ignore" — /about and /about/ both
   * render the page, with no redirect between them. So a members-only
   * chapter served its About, Events and Location pages, in full, to anyone
   * who appended a slash. Confirmed against a running Worker before the fix:
   * /about → 302, /about/ → 200 with the chapter's description in the body.
   *
   * The loop above can't catch this, because it walks the same list the gate
   * reads. This one walks the spellings a browser can ask for instead.
   */
  it("closes the spellings that render the same page", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "closed-slash", displayName: "Closed" },
      { visibility: "members_only" },
    );
    const host = `${chapter.slug}.sortitionusa.org`;

    for (const item of CHAPTER_NAV) {
      for (const path of [`${item.href}/`, `${item.href}//`]) {
        const { status, location, reached } = await get(host, path);
        expect(status, path).toBe(302);
        expect(location, path).toBe("/login");
        expect(reached, path).toBe(false);
      }
    }
  });

  /*
   * The half of default-deny that can strand someone. These four pages are
   * how a visitor stops being anonymous, and /login is where the gate itself
   * sends them — so closing it doesn't inconvenience anyone, it removes the
   * only route to the access that would open the rest, and the browser
   * volleys between the gate and its own redirect target until it gives up.
   */
  it("still answers the pages that are the way in", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "closed-login", displayName: "Closed" },
      { visibility: "members_only" },
    );
    const host = `${chapter.slug}.sortitionusa.org`;

    for (const path of ANONYMOUS_CHAPTER_PAGES) {
      const { reached } = await get(host, path);
      expect(reached, path).toBe(true);
    }
  });

  /*
   * What the inversion bought. A page nobody added to any list is closed;
   * under the allowlist it was open, and would have stayed open until someone
   * noticed.
   */
  it("closes a page that no list mentions", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "closed-unknown", displayName: "Closed" },
      { visibility: "members_only" },
    );
    const host = `${chapter.slug}.sortitionusa.org`;

    for (const path of ["/team", "/account", "/admin"]) {
      const { status, location, reached } = await get(host, path);
      expect(status, path).toBe(302);
      expect(location, path).toBe("/login");
      expect(reached, path).toBe(false);
    }
  });

  it("covers every page the nav links to", () => {
    // The nav is what tells a visitor these URLs exist, so a nav entry outside
    // the gate is a page a members-only chapter advertises and doesn't close.
    for (const item of CHAPTER_NAV) {
      expect(CHAPTER_PUBLIC_PATHS.has(item.href), item.href).toBe(true);
    }
  });
});

describe("a public chapter", () => {
  it("serves the same pages to anyone", async () => {
    const chapter = await seedChapter(env.DB, { slug: "open", displayName: "Open" });
    const host = `${chapter.slug}.sortitionusa.org`;

    for (const path of CHAPTER_PUBLIC_PATHS) {
      const { reached } = await get(host, path);
      expect(reached, path).toBe(true);
    }
  });
});
