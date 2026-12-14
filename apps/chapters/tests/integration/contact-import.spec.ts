import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { chairIdsOf, seedRole, seedUser } from "../helpers/seed";
import { emailBlockKey } from "@sortitionusa/accounts/accounts/blocks";
import { parseContactCsv, type ImportedContact } from "@sortitionusa/accounts/accounts/contactCsv";
import { applyContactImport, planContactImport } from "@sortitionusa/accounts/accounts/contactImport";
import { applyChapterImport } from "@sortitionusa/accounts/chapters/chapterImport";
import { parseChapterCsv } from "@sortitionusa/accounts/chapters/csvImport";
import { getChapterBySlugAnyStatus } from "@sortitionusa/accounts/db/chapters";
import { getUserRoles } from "@sortitionusa/accounts/db/roles";
import { getUserByEmail, setUserProfile } from "@sortitionusa/accounts/db/users";

const HEADER = "Email,First Name,Last Name,Created On,Member Since,Phone Number";

function contacts(...lines: string[]): ImportedContact[] {
  const parsed = parseContactCsv([HEADER, ...lines].join("\n"));
  if (!parsed.ok) throw new Error(parsed.errors.join(" "));
  return parsed.contacts;
}

async function importing(list: ImportedContact[]) {
  const admin = await seedUser(env.DB, "contact-admin@example.com");
  return applyContactImport(env.DB, list, admin.id);
}

/** The account's national grant, if it has one. */
async function nationalGrant(email: string) {
  const user = await getUserByEmail(env.DB, email);
  if (!user) return null;
  return (
    (await getUserRoles(env.DB, user.id)).find((r) => r.chapter_id === null && r.role === "member") ?? null
  );
}

async function block(email: string) {
  await env.DB.prepare("INSERT INTO membership_revocations (id, email, email_key) VALUES (?, ?, ?)")
    .bind(crypto.randomUUID(), email, emailBlockKey(email))
    .run();
}

describe("importing Squarespace's contacts", () => {
  it("makes each a member, with an unverified account holding their names, dated by the contact", async () => {
    const result = await importing(contacts("new@example.com,Nia,Okafor,2024-03-15,2023-05-01,555-0100"));

    expect(result).toEqual({ accountsMade: 1, membersMade: 1, datesMoved: 0, blocked: 0 });
    const user = await getUserByEmail(env.DB, "new@example.com");
    expect(user).toMatchObject({
      first_name: "Nia",
      last_name: "Okafor",
      display_name: "Nia O.",
      email_verified: 0,
      last_login_at: null,
      squarespace_contact_id: null,
    });
    expect(await nationalGrant("new@example.com")).toMatchObject({ created_at: "2023-05-01 00:00:00" });
    // A national member only: no chapter is joined.
    expect((await getUserRoles(env.DB, user!.id)).map((r) => r.chapter_id)).toEqual([null]);
  });

  it("previews what it will do, writing nothing", async () => {
    await seedUser(env.DB, "account@example.com");
    const member = await seedUser(env.DB, "member@example.com");
    await seedRole(env.DB, member.id, null, "member");
    await block("blocked+tag@example.com");
    const list = contacts(
      "fresh@example.com,,,,,",
      "account@example.com,,,,,",
      "member@example.com,,,,,",
      "blocked@example.com,,,,,",
    );

    expect(await planContactImport(env.DB, list)).toEqual({
      newAccounts: 1,
      newMembers: 1,
      alreadyMembers: 1,
      blockedLines: [5],
    });
    expect(await getUserByEmail(env.DB, "fresh@example.com")).toBeNull();
    expect(await nationalGrant("account@example.com")).toBeNull();
  });

  it("skips a blocked address, making it no account", async () => {
    await block("gone@example.com");
    const result = await importing(contacts("gone+news@example.com,,,,,", "kept@example.com,,,,,"));

    expect(result).toEqual({ accountsMade: 1, membersMade: 1, datesMoved: 0, blocked: 1 });
    expect(await getUserByEmail(env.DB, "gone+news@example.com")).toBeNull();
  });

  it("never replaces a name the person wrote, and fills one an account lacks", async () => {
    const named = await seedUser(env.DB, "named@example.com");
    await setUserProfile(env.DB, named.id, { firstName: "Sam", lastName: "Lee", displayName: "Sam" });
    await seedUser(env.DB, "unnamed@example.com");

    await importing(contacts("named@example.com,Samuel,Leeson,,,", "unnamed@example.com,Ada,Byron,,,"));

    expect(await getUserByEmail(env.DB, "named@example.com")).toMatchObject({
      first_name: "Sam",
      last_name: "Lee",
    });
    expect(await getUserByEmail(env.DB, "unnamed@example.com")).toMatchObject({
      first_name: "Ada",
      last_name: "Byron",
    });
  });

  it("names a new account by first name and last initial, but never an existing one", async () => {
    // An existing account's owner may have cleared its public name: it stays clear.
    const cleared = await seedUser(env.DB, "cleared@example.com");
    await setUserProfile(env.DB, cleared.id, { firstName: "Kim", lastName: "", displayName: "" });

    await importing(
      contacts(
        "cleared@example.com,Kimberly,Park,,,",
        "first-only@example.com,Cher,,,,",
        "last-only@example.com,,Okafor,,,",
      ),
    );

    // A last name it lacked is filled; the first it has is kept; no public name is given.
    expect(await getUserByEmail(env.DB, "cleared@example.com")).toMatchObject({
      first_name: "Kim",
      last_name: "Park",
      display_name: "",
    });
    expect(await getUserByEmail(env.DB, "first-only@example.com")).toMatchObject({ display_name: "Cher" });
    // Nobody is named by an initial alone.
    expect(await getUserByEmail(env.DB, "last-only@example.com")).toMatchObject({ display_name: "" });
  });

  it("moves a member's joining date earlier, never later", async () => {
    const early = await seedUser(env.DB, "early@example.com");
    const late = await seedUser(env.DB, "late@example.com");
    await seedRole(env.DB, early.id, null, "member");
    await seedRole(env.DB, late.id, null, "member");
    const lateJoined = (await nationalGrant("late@example.com"))!.created_at;

    const result = await importing(contacts("early@example.com,,,2022-06-01,,", "late@example.com,,,,,"));

    expect(result).toMatchObject({ accountsMade: 0, membersMade: 0, datesMoved: 1 });
    expect(await nationalGrant("early@example.com")).toMatchObject({ created_at: "2022-06-01 00:00:00" });
    expect((await nationalGrant("late@example.com"))!.created_at).toBe(lateJoined);
  });

  it("changes nothing the second time", async () => {
    const list = contacts("twice@example.com,Tw,Ice,2024-01-01,,");
    await importing(list);
    expect(await importing(list)).toEqual({
      accountsMade: 0,
      membersMade: 0,
      datesMoved: 0,
      blocked: 0,
    });
  });

  it("imports more contacts than one statement holds", async () => {
    const many = Array.from({ length: 600 }, (_, i) => `bulk${i}@example.com,Bulk,${i},2024-01-01,,`);
    const result = await importing(contacts(...many));
    expect(result).toMatchObject({ accountsMade: 600, membersMade: 600 });
  });
});

describe("the contact import and the chapter import, in either order", () => {
  const SHEET = "state_code,state_name,locality,subdomain,cochairs,platform,platform_url,chapter_level";
  const SCOPE = { env: env as never, issuer: "https://accounts.example", waitUntil: () => {} };

  async function importChapter(stateCode: string, chairs: string) {
    const parsed = parseChapterCsv(`${SHEET}\n${stateCode},,,,${chairs},,,`);
    if (!parsed.ok) throw new Error(parsed.errors.join(" "));
    const admin = await seedUser(env.DB, "chapter-admin@example.com");
    return applyChapterImport(SCOPE, parsed.chapters, { globalSubdomain: "chapters", grantedBy: admin.id });
  }

  it("makes an imported contact the chair the chapter sheet names", async () => {
    await importing(contacts("chair@example.com,Cam,Hale,2023-02-01,,"));
    await importChapter("VT", "chair@example.com");

    const user = await getUserByEmail(env.DB, "chair@example.com");
    const vermont = await getChapterBySlugAnyStatus(env.DB, "vt");
    expect(await chairIdsOf(env.DB, vermont!.id)).toEqual([user!.id]);
    expect(await nationalGrant("chair@example.com")).toMatchObject({ created_at: "2023-02-01 00:00:00" });
  });

  it("gives a chair the chapter sheet made their contact's names and date", async () => {
    await importChapter("NH", "chair2@example.com");
    const result = await importing(contacts("chair2@example.com,Cam,Hale,2023-02-01,,"));

    expect(result).toMatchObject({ accountsMade: 0, membersMade: 0, datesMoved: 1 });
    expect(await getUserByEmail(env.DB, "chair2@example.com")).toMatchObject({
      first_name: "Cam",
      last_name: "Hale",
    });
    expect(await nationalGrant("chair2@example.com")).toMatchObject({ created_at: "2023-02-01 00:00:00" });
  });
});
