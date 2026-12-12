import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedUser } from "../helpers/seed";
import { createMagicLinkToken, consumeMagicLinkToken } from "@sortitionusa/accounts/db/magicLinks";
import { createSsoHandoffToken, consumeSsoHandoffToken } from "@sortitionusa/accounts/db/sso";
import { createSessionRecord, getValidSession } from "@sortitionusa/accounts/db/sessions";

/**
 * Regression coverage for a class of bug where expiry was written as a JS
 * `toISOString()` string ("2026-08-27T10:15:00.000Z") but compared against
 * SQLite's `datetime('now')` ("2026-08-27 10:15:00"). The 'T' sorts above
 * the space, so `expires_at > datetime('now')` was ALWAYS true for the rest
 * of the UTC day — expired magic links and 60-second SSO handoff tokens
 * stayed redeemable for hours.
 */
async function expireRow(table: string, id: string): Promise<void> {
  await env.DB.prepare(`UPDATE ${table} SET expires_at = datetime('now', '-1 minute') WHERE id = ?`)
    .bind(id)
    .run();
}

describe("expiry is enforced against SQLite's clock", () => {
  it("rejects an expired magic link token", async () => {
    await createMagicLinkToken(env.DB, "hashed-magic", "user@example.com", "login", null, null, null, null);
    await expireRow("magic_link_tokens", "hashed-magic");

    expect(await consumeMagicLinkToken(env.DB, "hashed-magic")).toBeNull();
  });

  // This is the assertion that actually bites. A test that overwrites
  // expires_at with a SQLite-format value and checks rejection passes even
  // with the ISO bug present, because the overwrite hides the defect — the
  // format of what the *production* insert wrote is the real invariant.
  const SQLITE_DATETIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

  it("writes magic link expiry in SQLite's datetime format", async () => {
    await createMagicLinkToken(env.DB, "hashed-fmt", "user2@example.com", "login", null, null, null, null);
    const row = await env.DB.prepare(
      "SELECT expires_at, expires_at > datetime('now') AS still_valid FROM magic_link_tokens WHERE id = ?",
    )
      .bind("hashed-fmt")
      .first<{ expires_at: string; still_valid: number }>();

    expect(row?.expires_at).toMatch(SQLITE_DATETIME);
    expect(row?.still_valid).toBe(1);
  });

  it("writes SSO handoff expiry in SQLite's datetime format", async () => {
    const chapter = await seedChapter(env.DB, { slug: "fmt-sso", displayName: "Fmt SSO" });
    const user = await seedUser(env.DB, "sso-fmt@example.com");
    await createSsoHandoffToken(
      env.DB,
      "hashed-sso-fmt",
      user.id,
      { kind: "chapter", chapterId: chapter.id },
      "hashed-nonce",
    );

    const row = await env.DB.prepare("SELECT expires_at FROM sso_handoff_tokens WHERE id = ?")
      .bind("hashed-sso-fmt")
      .first<{ expires_at: string }>();
    expect(row?.expires_at).toMatch(SQLITE_DATETIME);
  });

  it("writes session expiry in SQLite's datetime format", async () => {
    const user = await seedUser(env.DB, "session-fmt@example.com");
    await createSessionRecord(env.DB, user.id, "dc.sortitionusa.org", "hashed-session-fmt");

    const row = await env.DB.prepare("SELECT expires_at FROM sessions WHERE id = ?")
      .bind("hashed-session-fmt")
      .first<{ expires_at: string }>();
    expect(row?.expires_at).toMatch(SQLITE_DATETIME);
  });

  it("rejects an expired SSO handoff token", async () => {
    const chapter = await seedChapter(env.DB, { slug: "exp-sso", displayName: "Expiry SSO" });
    const user = await seedUser(env.DB, "sso-expiry@example.com");
    await createSsoHandoffToken(
      env.DB,
      "hashed-sso",
      user.id,
      { kind: "chapter", chapterId: chapter.id },
      "hashed-nonce",
    );
    await expireRow("sso_handoff_tokens", "hashed-sso");

    expect(await consumeSsoHandoffToken(env.DB, "hashed-sso", "hashed-nonce")).toBeNull();
  });

  it("rejects an expired session", async () => {
    const user = await seedUser(env.DB, "session-expiry@example.com");
    await createSessionRecord(env.DB, user.id, "dc.sortitionusa.org", "hashed-session");
    await expireRow("sessions", "hashed-session");

    expect(await getValidSession(env.DB, "hashed-session", "dc.sortitionusa.org")).toBeNull();
  });
});

describe("single-use tokens are claimed atomically", () => {
  it("only one of two concurrent magic-link redemptions succeeds", async () => {
    await createMagicLinkToken(env.DB, "hashed-race", "race@example.com", "login", null, null, null, null);

    const results = await Promise.all([
      consumeMagicLinkToken(env.DB, "hashed-race"),
      consumeMagicLinkToken(env.DB, "hashed-race"),
    ]);

    expect(results.filter((r) => r !== null)).toHaveLength(1);
  });

  it("only one of two concurrent SSO handoff redemptions succeeds", async () => {
    const chapter = await seedChapter(env.DB, { slug: "race-sso", displayName: "Race SSO" });
    const user = await seedUser(env.DB, "sso-race@example.com");
    await createSsoHandoffToken(
      env.DB,
      "hashed-sso-race",
      user.id,
      { kind: "chapter", chapterId: chapter.id },
      "hashed-nonce",
    );

    const results = await Promise.all([
      consumeSsoHandoffToken(env.DB, "hashed-sso-race", "hashed-nonce"),
      consumeSsoHandoffToken(env.DB, "hashed-sso-race", "hashed-nonce"),
    ]);

    expect(results.filter((r) => r !== null)).toHaveLength(1);
  });
});
