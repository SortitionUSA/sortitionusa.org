import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChairs, seedChapter, seedRole, seedUser } from "../helpers/seed";
import { emailBlockKey } from "@sortitionusa/accounts/accounts/blocks";
import { applyChapterImport } from "@sortitionusa/accounts/chapters/chapterImport";
import { cochairUserIds } from "@sortitionusa/accounts/chapters/cochairs";
import { parseChapterCsv, type ImportedChapter } from "@sortitionusa/accounts/chapters/csvImport";
import { readChapterLinks } from "@sortitionusa/accounts/chapters/links";
import { getChapterBySlugAnyStatus, setChapterStatus } from "@sortitionusa/accounts/db/chapters";
import { getUserRoles } from "@sortitionusa/accounts/db/roles";
import { getUserByEmail, setUserProfile } from "@sortitionusa/accounts/db/users";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";

const HEADER = "state_code,state_name,locality,subdomain,goal,cochairs,platform,platform_url,chapter_level";

/** What ending someone's wiki sessions needs: these have none to end. */
const SCOPE = { env: env as never, issuer: "https://accounts.example", waitUntil: () => {} };

function rows(...lines: string[]): ImportedChapter[] {
  const parsed = parseChapterCsv([HEADER, ...lines].join("\n"));
  if (!parsed.ok) throw new Error(parsed.errors.join(" "));
  return parsed.chapters;
}

async function chapter(slug: string): Promise<ChapterRow> {
  return (await getChapterBySlugAnyStatus(env.DB, slug))!;
}

async function importing(sheet: ImportedChapter[], globalSubdomain = "chapters") {
  const admin = await seedUser(env.DB, "import-admin@example.com");
  return applyChapterImport(SCOPE, sheet, { globalSubdomain, grantedBy: admin.id });
}

async function chapterRolesOf(email: string, chapterId: string): Promise<string[]> {
  const user = await getUserByEmail(env.DB, email);
  return (await getUserRoles(env.DB, user!.id)).filter((r) => r.chapter_id === chapterId).map((r) => r.role);
}

describe("importing chapters from the sheet", () => {
  it("adds a state chapter for a row without a locality, and a local one for a row with", async () => {
    const result = await importing(
      rows(
        "WY,Wyoming,,,Local Meet Ups,,SUSA Discord,https://discord.com/invite/x,1 - Starting Chapter",
        "MT,Montana,Missoula,mso,,,,,3 - Leading Chapter",
      ),
    );

    expect(result).toEqual({
      ok: true,
      created: ["Wyoming", "Missoula"],
      updated: [],
      chairs: [],
      warnings: [],
    });
    expect(await chapter("wy")).toMatchObject({
      display_name: "Wyoming",
      state_code: "WY",
      scope: "state",
      locality: "",
      chapter_level: "starting",
      timezone: "America/Denver",
      visibility: "public",
      status: "active",
    });
    expect(readChapterLinks(await chapter("wy"))).toEqual([
      { kind: "custom", url: "https://discord.com/invite/x", label: "SUSA Discord", membersOnly: true },
    ]);
    expect(await chapter("mso")).toMatchObject({
      display_name: "Missoula",
      state_code: "MT",
      scope: "local",
      locality: "Missoula",
      chapter_level: "leading",
    });
  });

  it("makes each chair one by account, as the Members page does, and names none on the chapter", async () => {
    const known = await seedUser(env.DB, "known-chair@example.org");
    await setUserProfile(env.DB, known.id, { firstName: "Kim", lastName: "Known", displayName: "Kimmy" });

    const result = await importing(
      rows('UT,Utah,,,,"Ann Arbor <ann.new@example.org>, known-chair@example.org",,,'),
    );

    expect(result).toMatchObject({
      ok: true,
      chairs: ["ann.new@example.org (ut)", "known-chair@example.org (ut)"],
    });
    const row = await chapter("ut");
    const ann = await getUserByEmail(env.DB, "ann.new@example.org");
    expect(cochairUserIds(row)).toEqual([ann!.id, known.id]);
    expect(await chapterRolesOf("ann.new@example.org", row.id)).toEqual(["admin"]);
    // A new account takes the sheet's names, and its public name from them;
    // one that already had names keeps its own.
    expect(ann).toMatchObject({ first_name: "Ann", last_name: "Arbor", display_name: "Ann A." });
    expect(await getUserByEmail(env.DB, "known-chair@example.org")).toMatchObject({
      first_name: "Kim",
      display_name: "Kimmy",
    });
  });

  it("updates a chapter already there, keeping its name, clock, chairs and links of a kind it has", async () => {
    const chair = await seedUser(env.DB, "nd-chair@example.com");
    const existing = await seedChapter(
      env.DB,
      { slug: "nd", displayName: "Fargo Folks" },
      {
        timezone: "America/Chicago",
        links: [{ kind: "custom", url: "https://example.org/ours", label: "Ours", membersOnly: false }],
      },
    );
    await seedRole(env.DB, chair.id, existing.id, "admin");
    await seedChairs(env.DB, existing.id, { 1: chair.id });

    const result = await importing(
      rows(
        "ND,North Dakota,,,New goal,nd-new@example.com,Form,https://forms.gle/abc,2 - Established Chapter",
      ),
    );

    expect(result).toEqual({
      ok: true,
      created: [],
      updated: ["Fargo Folks"],
      chairs: ["nd-new@example.com (nd)"],
      warnings: [],
    });
    const row = await chapter("nd");
    expect(row).toMatchObject({
      id: existing.id,
      display_name: "Fargo Folks",
      timezone: "America/Chicago",
      state_code: "ND",
      scope: "state",
      chapter_level: "established",
    });
    expect(cochairUserIds(row)).toEqual([chair.id, (await getUserByEmail(env.DB, "nd-new@example.com"))!.id]);
    expect(readChapterLinks(row)).toEqual([
      { kind: "custom", url: "https://example.org/ours", label: "Ours", membersOnly: false },
    ]);
  });

  it("unseats nobody for a chair it has no slot for, and says so", async () => {
    const existing = await seedChapter(env.DB, { slug: "nv", displayName: "Nevada" }, { stateCode: "NV" });
    const [one, two] = await Promise.all([
      seedUser(env.DB, "nv-one@example.com"),
      seedUser(env.DB, "nv-two@example.com"),
    ]);
    for (const user of [one, two]) await seedRole(env.DB, user.id, existing.id, "admin");
    await seedChairs(env.DB, existing.id, { 1: one.id, 2: two.id });

    const result = await importing(rows("NV,Nevada,,,,nv-three@example.com,,,"));

    expect(result).toMatchObject({
      ok: true,
      chairs: [],
      warnings: [
        "nv: nv-three@example.com wasn't made a chair, as the chapter has two. They're a member of it.",
      ],
    });
    expect(cochairUserIds(await chapter("nv"))).toEqual([one.id, two.id]);
    expect(await chapterRolesOf("nv-three@example.com", existing.id)).toEqual(["member"]);
  });

  it("can be run again with the same file", async () => {
    const sheet = rows("VT,Vermont,,,Meet,vt-chair@example.com,,,1 - Starting Chapter");
    await importing(sheet);
    expect(await importing(sheet)).toEqual({
      ok: true,
      created: [],
      updated: ["Vermont"],
      chairs: [],
      warnings: [],
    });
  });

  it("writes nothing when any row can't be imported", async () => {
    await seedChapter(
      env.DB,
      { slug: "sd-state", displayName: "South Dakota Statewide" },
      { stateCode: "SD", scope: "state" },
    );
    const removed = await seedChapter(env.DB, { slug: "ne", displayName: "Nebraska Chapter" });
    await setChapterStatus(env.DB, removed.id, "removed");
    await seedChapter(env.DB, { slug: "me", displayName: "Somewhere Else" }, { stateCode: "NH" });
    await env.DB.prepare(
      "INSERT INTO membership_revocations (id, email, email_key) VALUES ('import-block', 'blocked@example.com', ?)",
    )
      .bind(emailBlockKey("blocked@example.com"))
      .run();

    const result = await importing(
      rows(
        "KS,Kansas,,,,,,,",
        "SD,South Dakota,,,,,,,",
        "NE,Nebraska,,,,,,,",
        "ME,Maine,,,,,,,",
        "SD,South Dakota,Sioux Falls,fsd,,blocked@example.com,,,",
      ),
    );

    expect(result).toEqual({
      ok: false,
      problems: [
        "sd: South Dakota Statewide is already the state chapter for South Dakota.",
        "ne: Nebraska Chapter was removed. Reactivate it first.",
        "me: the subdomain is Somewhere Else, in NH.",
        "fsd: blocked@example.com's membership was revoked, so they can't be a chair.",
      ],
    });
    expect(await getChapterBySlugAnyStatus(env.DB, "ks")).toBeNull();
    expect(await getUserByEmail(env.DB, "blocked@example.com")).toBeNull();
  });

  it("refuses a subdomain that is reserved", async () => {
    const result = await importing(rows("OK,Oklahoma,,,,,,,"), "ok");
    expect(result).toEqual({ ok: false, problems: ["ok: the subdomain is reserved."] });
  });
});
