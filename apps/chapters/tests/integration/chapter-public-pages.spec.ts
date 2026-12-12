import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext, createCookieJar } from "../helpers/fakeContext";
import { onRequest } from "../../src/middleware";
import { SESSION_COOKIE_NAME } from "@sortitionusa/accounts/auth/session";
import { ALIGNMENT_STAMP_COOKIE, SSO_HINT_COOKIE, nowStamp } from "@sortitionusa/accounts/auth/alignment";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import { createSessionRecord } from "@sortitionusa/accounts/db/sessions";
import { ANONYMOUS_CHAPTER_PAGES } from "../../src/lib/chapters/publicPages";
import type { Tenant } from "../../src/lib/tenant/resolve";
import type { UserRow } from "@sortitionusa/accounts/db/types";

/** The pages a chapter has: its public one, its members' and its admins'. */
const CHAPTER_PAGES = ["/", "/members", "/settings"];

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
  it("closes every page to a visitor with no session", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "closed", displayName: "Closed" },
      { visibility: "members_only" },
    );
    const host = `${chapter.slug}.sortitionusa.org`;

    for (const path of CHAPTER_PAGES) {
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

    for (const path of CHAPTER_PAGES) {
      const { reached } = await get(host, path, cookies);
      expect(reached, path).toBe(true);
    }
  });

  // Astro renders /members and /members/ alike, with no redirect between
  // them: a gate that matched one spelling would serve the other to anyone.
  it("closes the spellings that render the same page", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "closed-slash", displayName: "Closed" },
      { visibility: "members_only" },
    );
    const host = `${chapter.slug}.sortitionusa.org`;

    for (const path of ["/members/", "/members//", "/settings/"]) {
      const { status, location, reached } = await get(host, path);
      expect(status, path).toBe(302);
      expect(location, path).toBe("/login");
      expect(reached, path).toBe(false);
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

    for (const path of ["/team", "/account", "/settings"]) {
      const { status, location, reached } = await get(host, path);
      expect(status, path).toBe(302);
      expect(location, path).toBe("/login");
      expect(reached, path).toBe(false);
    }
  });
});

describe("a public chapter", () => {
  it("serves the same pages to anyone", async () => {
    const chapter = await seedChapter(env.DB, { slug: "open", displayName: "Open" });
    const host = `${chapter.slug}.sortitionusa.org`;

    for (const path of CHAPTER_PAGES) {
      const { reached } = await get(host, path);
      expect(reached, path).toBe(true);
    }
  });

  it("sends the pages folded into these three to where they went", async () => {
    const chapter = await seedChapter(env.DB, { slug: "moved", displayName: "Moved" });
    const host = `${chapter.slug}.sortitionusa.org`;

    for (const [from, to] of [
      ["/about", "/"],
      ["/events/", "/"],
      ["/admin", "/settings"],
      ["/admin/design", "/settings"],
      ["/admin/roles", "/members"],
    ] as const) {
      const { status, location, reached } = await get(host, from);
      expect(status, from).toBe(301);
      expect(location, from).toBe(to);
      expect(reached, from).toBe(false);
    }
  });
});
