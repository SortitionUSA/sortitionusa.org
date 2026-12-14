import { describe, expect, it } from "vitest";
import {
  parseChapterCsv,
  parseChairs,
  parseDelimited,
  parseLevel,
  type ImportedChapter,
} from "@sortitionusa/accounts/chapters/csvImport";

const HEADER =
  "state_code,state_name,locality,subdomain,goal,cochairs,platform,platform_url,chapter_level,Sponsored";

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

describe("parseChairs", () => {
  it("reads addresses in the sheet's ways of listing people, leaving out its notes", () => {
    const emails = (cell: string) => parseChairs(cell).chairs.map((chair) => chair.email);
    expect(emails("wayne@example.org, Alex@Example.org")).toEqual(["wayne@example.org", "alex@example.org"]);
    expect(emails("matt@example.org and travis@example.org")).toEqual([
      "matt@example.org",
      "travis@example.org",
    ]);
    expect(emails("michael@example.org (Second Chair Needed)")).toEqual(["michael@example.org"]);
    expect(emails("dave@example.org, (Second Chair Needed)")).toEqual(["dave@example.org"]);
    expect(emails("g@example.org; n@example.org, and others")).toEqual(["g@example.org", "n@example.org"]);
    expect(emails("a@example.org, A@example.org")).toEqual(["a@example.org"]);
    expect(parseChairs("")).toEqual({ chairs: [], notAddresses: [] });
  });

  it("takes a name given beside an address as a first and a last name", () => {
    expect(
      parseChairs("Dana Ruiz <dana@example.org>, Mary Jo Lee <mj@example.org>, Cher <c@example.org>").chairs,
    ).toEqual([
      { email: "dana@example.org", firstName: "Dana", lastName: "Ruiz" },
      { email: "mj@example.org", firstName: "Mary Jo", lastName: "Lee" },
      { email: "c@example.org", firstName: "Cher", lastName: "" },
    ]);
    expect(parseChairs("dana@example.org").chairs).toEqual([
      { email: "dana@example.org", firstName: "", lastName: "" },
    ]);
  });

  it("gives back what isn't an address, rather than taking it for a name", () => {
    expect(parseChairs("Wayne L, alex@example.org").notAddresses).toEqual(["Wayne L"]);
    expect(parseChairs("Scott W and Avram").notAddresses).toEqual(["Scott W", "Avram"]);
  });
});

describe("parseChapterCsv", () => {
  it("makes a state chapter from a row without a locality", () => {
    const chapter = only(
      `${HEADER}\nCA,California,,,Assemblies,"Dana Ruiz <dana@example.org>, alex@example.org",Website,https://www.publicdemocracyla.org/,3 - Leading Chapter,`,
    );
    expect(chapter).toEqual({
      line: 2,
      slug: "ca",
      displayName: "California",
      stateCode: "CA",
      scope: "state",
      locality: "",
      level: "leading",
      chairs: [
        { email: "dana@example.org", firstName: "Dana", lastName: "Ruiz" },
        { email: "alex@example.org", firstName: "", lastName: "" },
      ],
      links: [
        {
          kind: "custom",
          url: "https://www.publicdemocracyla.org/",
          label: "Website",
          membersOnly: true,
        },
      ],
      timezone: "America/Los_Angeles",
    });
  });

  it("makes a local chapter from a row with a locality, at its subdomain, named for its place", () => {
    const chapter = only(`${HEADER}\nNY,New York,New York ,NYC,,,,,2 - Established Chapter,`);
    expect(chapter).toMatchObject({
      slug: "nyc",
      displayName: "New York",
      stateCode: "NY",
      scope: "local",
      locality: "New York",
    });
  });

  it("takes a state chapter's subdomain to be its state's code, given or not", () => {
    expect(only(`${HEADER}\nWA,Washington State,,,,,,,,`).slug).toBe("wa");
    expect(only(`${HEADER}\nWA,Washington State,,WA,,,,,,`).slug).toBe("wa");
  });

  it("keeps every link members-only, and names a known service's by its kind", () => {
    const chapter = only(
      `${HEADER}\nNY,New York,,,,,Signal,https://signal.group/#CjQKIDdk,2 - Established Chapter,`,
    );
    expect(chapter.links).toEqual([
      { kind: "signal", url: "https://signal.group/#CjQKIDdk", label: "", membersOnly: true },
    ]);
  });

  it("reads a column for each kind of link, beside the platform's", () => {
    const chapter = only(
      "state_code,platform,platform_url,bluesky,substack\nIL,Sign up,https://forms.gle/x,bsky.app/profile/il,https://il.substack.com/",
    );
    expect(chapter.links).toEqual([
      { kind: "substack", url: "https://il.substack.com/", label: "", membersOnly: true },
      { kind: "bluesky", url: "https://bsky.app/profile/il", label: "", membersOnly: true },
      { kind: "custom", url: "https://forms.gle/x", label: "Sign up", membersOnly: true },
    ]);
  });

  it("keeps one link of a kind, and says what it left out", () => {
    const parsed = parseChapterCsv(
      "state_code,platform_url,substack\nIL,https://a.substack.com/,https://b.substack.com/",
    );
    expect(parsed.ok && parsed.chapters[0]!.links.map((link) => link.url)).toEqual([
      "https://b.substack.com/",
    ]);
    expect(parsed.ok && parsed.warnings).toEqual([
      'il: the link "https://a.substack.com/" was left out, as the row has another of its kind.',
    ]);
  });

  it("leaves out a link that isn't https, and says so", () => {
    const parsed = parseChapterCsv(
      `${HEADER}\nOR,Oregon,,,,,Email,mailto:someone@example.org,1 - Starting Chapter,`,
    );
    expect(parsed.ok && parsed.chapters[0]!.links).toEqual([]);
    expect(parsed.ok && parsed.warnings).toEqual([
      'or: the link "mailto:someone@example.org" isn\'t an https web address, so it was left out.',
    ]);
  });

  it("keeps two chairs, and says who it left out", () => {
    const parsed = parseChapterCsv(
      `${HEADER}\nIL,Illinois,,,,"a@example.org, b@example.org, c@example.org",,,,`,
    );
    expect(parsed.ok && parsed.chapters[0]!.chairs.map((chair) => chair.email)).toEqual([
      "a@example.org",
      "b@example.org",
    ]);
    expect(parsed.ok && parsed.warnings).toEqual([
      "il: a chapter has two chairs, so c@example.org was left out.",
    ]);
  });

  it("finds columns by name, in any order, and needs only state_code", () => {
    const chapter = only("chapter_level,state_code\n,dc");
    expect(chapter).toMatchObject({
      slug: "dc",
      displayName: "Washington, D.C.",
      scope: "state",
      level: "unassessed",
    });
    expect(chapter.timezone).toBe("America/New_York");
  });

  it("refuses the whole file over one bad row, naming each problem", () => {
    const parsed = parseChapterCsv(
      [
        HEADER,
        "XX,Nowhere,,,,,,,,",
        "CA,California,,,,,,,9 - Huge,",
        "CA,California,,,,,,,,",
        "CA,California,,cal,,,,,,",
        "CA,California,Los Angeles,,,,,,,",
        "CA,California,Los Angeles,la,,,,,,",
        "CA,California,Culver City,Culver_City,,,,,,",
        'MI,Michigan,,,,"Dave T, dave@example.org",,,,',
      ].join("\n"),
    );
    expect(parsed).toEqual({
      ok: false,
      errors: [
        'Row 2: "XX" isn\'t a state code.',
        'Row 3: "9 - Huge" isn\'t a chapter level.',
        'Row 4: the subdomain "ca" is already on row 3.',
        "Row 5: A state chapter's subdomain is its state's two-letter USPS code: \"ca\".",
        "Row 6: a local chapter needs a subdomain.",
        'Row 7: "la" is a USPS state code, and those are kept for state chapters. Give a local chapter a longer subdomain, like its city\'s name.',
        'Row 8: "culver_city" isn\'t a subdomain. Use lowercase letters, numbers and hyphens, starting with a letter.',
        'Row 9: "Dave T" isn\'t an email address. Name a chair by the address of their account.',
      ],
    });
  });

  it("refuses a file without a state_code column, or without rows", () => {
    expect(parseChapterCsv("name,goal\nCA,x").ok).toBe(false);
    expect(parseChapterCsv(HEADER).ok).toBe(false);
    expect(parseChapterCsv("").ok).toBe(false);
  });
});
