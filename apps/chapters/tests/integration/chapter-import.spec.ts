import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedUser } from "../helpers/seed";
import { applyChapterImport } from "@sortitionusa/accounts/chapters/chapterImport";
import { parseChapterCsv, type ImportedChapter } from "@sortitionusa/accounts/chapters/csvImport";
import { readChapterLinks } from "@sortitionusa/accounts/chapters/links";
import { getChapterBySlugAnyStatus, setChapterStatus } from "@sortitionusa/accounts/db/chapters";
import type { ChapterRow } from "@sortitionusa/accounts/db/types";

const HEADER = "state_code,state_name,goal,cochairs,platform,platform_url,chapter_level";

function rows(...lines: string[]): ImportedChapter[] {
  const parsed = parseChapterCsv([HEADER, ...lines].join("\n"));
  if (!parsed.ok) throw new Error(parsed.errors.join(" "));
  return parsed.chapters;
}

async function chapter(slug: string): Promise<ChapterRow> {
  return (await getChapterBySlugAnyStatus(env.DB, slug))!;
}

describe("importing chapters from the sheet", () => {
  it("adds a state chapter for each row, with the sheet's fields", async () => {
    const result = await applyChapterImport(
      env.DB,
      rows(
        'WY,Wyoming,Local Meet Ups,"Ann A, Ben B",SUSA Discord,https://discord.com/invite/x,1 - Starting Chapter',
        "MT,Montana,,,,,3 - Leading Chapter",
      ),
      "chapters",
    );

    expect(result).toEqual({ ok: true, created: ["Wyoming", "Montana"], updated: [] });
    expect(await chapter("wy")).toMatchObject({
      display_name: "Wyoming",
      state_code: "WY",
      scope: "state",
      chapter_level: "starting",
      goal: "Local Meet Ups",
      cochair_1_name: "Ann A",
      cochair_2_name: "Ben B",
      timezone: "America/Denver",
      visibility: "public",
      status: "active",
    });
    expect(readChapterLinks(await chapter("wy"))).toEqual([
      { kind: "custom", url: "https://discord.com/invite/x", label: "SUSA Discord", membersOnly: true },
    ]);
    expect(await chapter("mt")).toMatchObject({ chapter_level: "leading", cochair_1_name: "", goal: "" });
  });

  it("updates a chapter already there, keeping its name, clock, member co-chairs and links", async () => {
    const member = await seedUser(env.DB, "nd-chair@example.com");
    const existing = await seedChapter(
      env.DB,
      { slug: "nd", displayName: "Fargo Folks" },
      {
        timezone: "America/Chicago",
        cochairs: { 1: { kind: "member", userId: member.id }, 2: { kind: "text", name: "Old Name" } },
        links: [{ kind: "custom", url: "https://example.org/ours", label: "Ours", membersOnly: false }],
      },
    );

    const result = await applyChapterImport(
      env.DB,
      rows(
        'ND,North Dakota,New goal,"Sheet One, Sheet Two",Form,https://forms.gle/abc,2 - Established Chapter',
      ),
      "chapters",
    );

    expect(result).toEqual({ ok: true, created: [], updated: ["Fargo Folks"] });
    const row = await chapter("nd");
    expect(row).toMatchObject({
      id: existing.id,
      display_name: "Fargo Folks",
      timezone: "America/Chicago",
      state_code: "ND",
      scope: "state",
      chapter_level: "established",
      goal: "New goal",
      cochair_1_user_id: member.id,
      cochair_2_name: "Sheet Two",
    });
    expect(readChapterLinks(row)).toEqual([
      { kind: "custom", url: "https://example.org/ours", label: "Ours", membersOnly: false },
    ]);
  });

  it("can be run again with the same file", async () => {
    const sheet = rows("VT,Vermont,Meet,,,,1 - Starting Chapter");
    await applyChapterImport(env.DB, sheet, "chapters");
    expect(await applyChapterImport(env.DB, sheet, "chapters")).toEqual({
      ok: true,
      created: [],
      updated: ["Vermont"],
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

    const result = await applyChapterImport(
      env.DB,
      rows("KS,Kansas,,,,,", "SD,South Dakota,,,,,", "NE,Nebraska,,,,,", "ME,Maine,,,,,"),
      "chapters",
    );

    expect(result).toEqual({
      ok: false,
      problems: [
        "SD: South Dakota Statewide is already its state chapter.",
        "NE: Nebraska Chapter was removed. Reactivate it first.",
        'ME: the subdomain "me" is Somewhere Else, in NH.',
      ],
    });
    expect(await getChapterBySlugAnyStatus(env.DB, "ks")).toBeNull();
  });

  it("refuses a state whose code is a reserved subdomain", async () => {
    const result = await applyChapterImport(env.DB, rows("OK,Oklahoma,,,,,"), "ok");
    expect(result).toEqual({ ok: false, problems: ['OK: the subdomain "ok" is reserved.'] });
  });
});
