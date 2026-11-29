import { describe, expect, it } from "vitest";
import {
  parseChapterCsv,
  parseCochairs,
  parseDelimited,
  parseLevel,
  type ImportedChapter,
} from "../../src/lib/chapters/csvImport";

const HEADER = "state_code,state_name,goal,cochairs,platform,platform_url,chapter_level,Sponsored";

function only(text: string): ImportedChapter {
  const parsed = parseChapterCsv(text);
  if (!parsed.ok) throw new Error(parsed.errors.join(" "));
  expect(parsed.chapters).toHaveLength(1);
  return parsed.chapters[0]!;
}

describe("parseDelimited", () => {
  it("reads quoted fields holding commas, quotes and newlines", () => {
    expect(parseDelimited('a,b\r\n"x, y","say ""hi""\nthere"\r\n')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"\nthere'],
    ]);
  });

  it("reads a tab-separated file the same way, and drops blank lines and a BOM", () => {
    expect(parseDelimited("\uFEFFa\tb\n\n1, 2\t3\n")).toEqual([
      ["a", "b"],
      ["1, 2", "3"],
    ]);
  });
});

describe("parseLevel", () => {
  it("reads the sheet's numbered levels", () => {
    expect(parseLevel("1 - Starting Chapter")).toBe("starting");
    expect(parseLevel("2 - Established Chapter")).toBe("established");
    expect(parseLevel("3 - Leading Chapter")).toBe("leading");
    expect(parseLevel("4 - Local Partner")).toBe("local_partner");
  });

  it("reads a level by name, and blank as not assessed", () => {
    expect(parseLevel("Leading")).toBe("leading");
    expect(parseLevel("")).toBe("unassessed");
  });

  it("refuses anything else", () => {
    expect(parseLevel("7 - Galactic")).toBeNull();
    expect(parseLevel("great")).toBeNull();
  });
});

describe("parseCochairs", () => {
  it("reads the sheet's ways of listing people, leaving out its notes", () => {
    expect(parseCochairs("Wayne L, Alex L")).toEqual(["Wayne L", "Alex L"]);
    expect(parseCochairs("Matthew M and Travis C")).toEqual(["Matthew M", "Travis C"]);
    expect(parseCochairs("Michael R (Second Chair Needed)")).toEqual(["Michael R"]);
    expect(parseCochairs("Dave T, (Second Chair Needed)")).toEqual(["Dave T"]);
    expect(parseCochairs("Griffin T, Nathan H, and others")).toEqual(["Griffin T", "Nathan H"]);
    expect(parseCochairs("")).toEqual([]);
  });
});

describe("parseChapterCsv", () => {
  it("makes a state chapter from a row", () => {
    const chapter = only(
      `${HEADER}\nCA,California,Culver City Assembly,"Wayne L, Alex L",Website,https://www.publicdemocracyla.org/,3 - Leading Chapter,`,
    );
    expect(chapter).toEqual({
      line: 2,
      slug: "ca",
      displayName: "California Chapter",
      stateCode: "CA",
      goal: "Culver City Assembly",
      level: "leading",
      cochairs: ["Wayne L", "Alex L"],
      link: {
        kind: "custom",
        url: "https://www.publicdemocracyla.org/",
        label: "Website",
        membersOnly: true,
      },
      timezone: "America/Los_Angeles",
    });
  });

  it("keeps every link members-only, and names a known service's by its kind", () => {
    const chapter = only(
      `${HEADER}\nNY,New York,,,Signal,https://signal.group/#CjQKIDdk,2 - Established Chapter,`,
    );
    expect(chapter.link).toEqual({
      kind: "signal",
      url: "https://signal.group/#CjQKIDdk",
      label: "",
      membersOnly: true,
    });
  });

  it("leaves out a link that isn't https, and says so", () => {
    const parsed = parseChapterCsv(
      `${HEADER}\nOR,Oregon,,Caroline F,Email,mailto:someone@example.org,1 - Starting Chapter,`,
    );
    expect(parsed.ok && parsed.chapters[0]!.link).toBeNull();
    expect(parsed.ok && parsed.warnings).toEqual([
      'OR: the link "mailto:someone@example.org" isn\'t an https web address, so it was left out.',
    ]);
  });

  it("keeps two co-chairs, and says who it left out", () => {
    const parsed = parseChapterCsv(`${HEADER}\nIL,Illinois,,"Ann A, Ben B, Cat C",,,,`);
    expect(parsed.ok && parsed.chapters[0]!.cochairs).toEqual(["Ann A", "Ben B"]);
    expect(parsed.ok && parsed.warnings).toEqual(["IL: a chapter has two co-chairs, so Cat C was left out."]);
  });

  it("finds columns by name, in any order, and needs only state_code", () => {
    const chapter = only("chapter_level,state_code\n,dc");
    expect(chapter).toMatchObject({
      slug: "dc",
      displayName: "Washington, D.C. Chapter",
      level: "unassessed",
    });
    expect(chapter.timezone).toBe("America/New_York");
  });

  it("refuses the whole file over one bad row, naming each problem", () => {
    const parsed = parseChapterCsv(
      `${HEADER}\nXX,Nowhere,,,,,,\nCA,California,,,,,9 - Huge,\nCA,California,,,,,,`,
    );
    expect(parsed).toEqual({
      ok: false,
      errors: [
        'Row 2: "XX" isn\'t a state code.',
        'Row 3: "9 - Huge" isn\'t a chapter level.',
        "Row 4: CA is already on row 3. A state has one state chapter.",
      ],
    });
  });

  it("refuses a file without a state_code column, or without rows", () => {
    expect(parseChapterCsv("name,goal\nCA,x").ok).toBe(false);
    expect(parseChapterCsv(HEADER).ok).toBe(false);
    expect(parseChapterCsv("").ok).toBe(false);
  });
});
