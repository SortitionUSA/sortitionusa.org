import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { fakeContext } from "../helpers/fakeContext";
import { GET as publicFeed } from "../../src/pages/api/events/feed.ics";
import { GET as personalFeed } from "../../src/pages/api/events/feed/[token].ics";
import { createEvent } from "../../src/lib/db/events";
import { generateToken, hashToken } from "@sortitionusa/accounts/auth/tokens";
import {
  findCalendarFeedTokenFor,
  upsertCalendarFeedToken,
  deleteCalendarFeedToken,
} from "../../src/lib/db/calendarFeeds";
import { revokeRole } from "@sortitionusa/accounts/db/roles";
import type { ChapterRow, UserRow } from "@sortitionusa/accounts/db/types";

/**
 * A subscribable calendar feed is fetched by Google, from Google's servers,
 * with no cookie — so the URL is the whole of the authorization and every
 * boundary it has to hold is here.
 */

/** `created_by` is a real foreign key, so the organizer has to be a real row. */
async function addEvent(chapter: ChapterRow, title: string): Promise<void> {
  const organizer = await seedUser(env.DB, `organizer-${chapter.slug}@example.com`);
  await createEvent(env.DB, {
    chapterId: chapter.id,
    title,
    description: "",
    recurrenceType: "none",
    recurrenceAnchor: "date",
    recurrenceWeekday: null,
    recurrenceOrdinal: null,
    recurrenceEndDate: null,
    startDate: "2027-03-10",
    startTime: "19:00",
    durationMinutes: 60,
    locationType: "custom",
    locationText: "Community hall",
    createdBy: organizer.id,
  });
}

function request(chapter: ChapterRow, path: string) {
  return new Request(`https://${chapter.slug}.sortitionusa.org${path}`);
}

async function fetchPublic(chapter: ChapterRow): Promise<Response> {
  return (await publicFeed(
    fakeContext({
      request: request(chapter, "/api/events/feed.ics"),
      tenant: { kind: "chapter", chapter },
    }) as never,
  )) as Response;
}

/** `chapter` is the *host* the token is presented on, which is not always the
 * chapter it was minted for — that is one of the cases below. */
async function fetchPersonal(chapter: ChapterRow, token: string): Promise<Response> {
  return (await personalFeed(
    fakeContext({
      request: request(chapter, `/api/events/feed/${token}.ics`),
      tenant: { kind: "chapter", chapter },
      params: { token },
    }) as never,
  )) as Response;
}

/** A member of `chapter` holding a live feed token. */
async function seedSubscriber(chapter: ChapterRow, email: string): Promise<{ user: UserRow; token: string }> {
  const user = await seedUser(env.DB, email);
  await seedRole(env.DB, user.id, chapter.id, "member");
  const token = generateToken();
  await upsertCalendarFeedToken(env.DB, user.id, chapter.id, await hashToken(token));
  return { user, token };
}

describe("the anonymous feed", () => {
  it("serves a public chapter's calendar to anyone", async () => {
    const chapter = await seedChapter(env.DB, { slug: "feed-pub", displayName: "Public" });
    await addEvent(chapter, "Monthly meetup");

    const response = await fetchPublic(chapter);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/calendar");
    const body = await response.text();
    expect(body).toContain("BEGIN:VCALENDAR");
    expect(body).toContain("SUMMARY:Monthly meetup");
  });

  /*
   * The whole reason the personal feed exists. Google fetches with no cookie,
   * so an anonymous feed on a closed chapter would publish exactly what
   * `visibility` was set to withhold — through /api, which the page gate in
   * src/middleware.ts does not cover.
   */
  it("does not exist on a members-only chapter", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "feed-closed", displayName: "Closed" },
      { visibility: "members_only" },
    );
    await addEvent(chapter, "Members only meetup");

    const response = await fetchPublic(chapter);

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("Members only meetup");
  });

  it("stops being public the moment the chapter closes", async () => {
    const chapter = await seedChapter(env.DB, { slug: "feed-closing", displayName: "Closing" });
    expect((await fetchPublic(chapter)).status).toBe(200);

    await env.DB.prepare("UPDATE chapters SET visibility = 'members_only' WHERE id = ?")
      .bind(chapter.id)
      .run();
    const closed = { ...chapter, visibility: "members_only" as const };

    expect((await fetchPublic(closed)).status).toBe(404);
  });
});

describe("a personal feed", () => {
  it("serves a members-only chapter's calendar to the member who minted it", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "feed-personal", displayName: "Closed" },
      { visibility: "members_only" },
    );
    await addEvent(chapter, "Members only meetup");
    const { token } = await seedSubscriber(chapter, "subscriber@example.com");

    const response = await fetchPersonal(chapter, token);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("SUMMARY:Members only meetup");
    // Never cached or shared: this body is one member's view of a chapter
    // that is closed to everyone else.
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("records the fetch, which is the owner's only proof it is syncing", async () => {
    const chapter = await seedChapter(env.DB, { slug: "feed-touch", displayName: "Touch" });
    const { user, token } = await seedSubscriber(chapter, "touch@example.com");

    expect((await findCalendarFeedTokenFor(env.DB, user.id, chapter.id))?.last_used_at).toBeNull();
    await fetchPersonal(chapter, token);
    expect((await findCalendarFeedTokenFor(env.DB, user.id, chapter.id))?.last_used_at).not.toBeNull();
  });

  it("refuses a token nobody minted", async () => {
    const chapter = await seedChapter(env.DB, { slug: "feed-unknown", displayName: "Unknown" });

    expect((await fetchPersonal(chapter, generateToken())).status).toBe(404);
    expect((await fetchPersonal(chapter, "not-a-token")).status).toBe(404);
  });

  /*
   * The tenancy rule, on a route that has no session to read it from. A token
   * is minted for one chapter; presenting it on another must not read that
   * other chapter's calendar, even though the token itself is perfectly
   * valid.
   */
  it("refuses a valid token presented on a different chapter", async () => {
    const mine = await seedChapter(env.DB, { slug: "feed-mine", displayName: "Mine" });
    const theirs = await seedChapter(
      env.DB,
      { slug: "feed-theirs", displayName: "Theirs" },
      { visibility: "members_only" },
    );
    await addEvent(theirs, "Not yours");
    const { token } = await seedSubscriber(mine, "crosstenant@example.com");

    const response = await fetchPersonal(theirs, token);

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("Not yours");
  });

  /*
   * The case a token table alone gets wrong. Revoking a membership has to
   * stop that person's calendar, and the admin doing the revoking will never
   * think to go and delete a row for a URL they have not seen — so
   * authorization lives in the roles and the token only says who is asking.
   */
  it("stops working when the member loses their role", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "feed-revoked", displayName: "Revoked" },
      { visibility: "members_only" },
    );
    await addEvent(chapter, "Members only meetup");
    const { user, token } = await seedSubscriber(chapter, "leaving@example.com");

    expect((await fetchPersonal(chapter, token)).status).toBe(200);

    await revokeRole(env.DB, user.id, chapter.id, "member");

    const after = await fetchPersonal(chapter, token);
    expect(after.status).toBe(404);
    expect(await after.text()).not.toContain("Members only meetup");
  });

  it("stops working once its owner turns it off", async () => {
    const chapter = await seedChapter(env.DB, { slug: "feed-off", displayName: "Off" });
    const { user, token } = await seedSubscriber(chapter, "turningoff@example.com");

    expect((await fetchPersonal(chapter, token)).status).toBe(200);

    await deleteCalendarFeedToken(env.DB, user.id, chapter.id);

    expect((await fetchPersonal(chapter, token)).status).toBe(404);
  });

  /*
   * Regenerating replaces rather than accumulates. Otherwise someone who
   * pressed the button twice would leave a live URL behind that they no
   * longer know about and cannot revoke.
   */
  it("replaces the old address when a new one is generated", async () => {
    const chapter = await seedChapter(env.DB, { slug: "feed-rotate", displayName: "Rotate" });
    const { user, token: first } = await seedSubscriber(chapter, "rotating@example.com");

    const second = generateToken();
    await upsertCalendarFeedToken(env.DB, user.id, chapter.id, await hashToken(second));

    expect((await fetchPersonal(chapter, first)).status).toBe(404);
    expect((await fetchPersonal(chapter, second)).status).toBe(200);

    const rows = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM calendar_feed_tokens WHERE user_id = ? AND chapter_id = ?",
    )
      .bind(user.id, chapter.id)
      .first<{ n: number }>();
    expect(rows?.n).toBe(1);
  });

  it("stores only the hash, so the table holds nothing replayable", async () => {
    const chapter = await seedChapter(env.DB, { slug: "feed-hash", displayName: "Hash" });
    const { user, token } = await seedSubscriber(chapter, "hashed@example.com");

    const row = await findCalendarFeedTokenFor(env.DB, user.id, chapter.id);
    expect(row?.id).toBe(await hashToken(token));
    expect(row?.id).not.toBe(token);
  });
});
