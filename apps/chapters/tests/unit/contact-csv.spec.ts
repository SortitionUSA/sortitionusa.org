import { describe, expect, it } from "vitest";
import {
  contactsAsCsv,
  parseContactCsv,
  parseContactDate,
  type ContactCsv,
} from "@sortitionusa/accounts/accounts/contactCsv";

/** Squarespace's export header, as it writes it. */
const HEADER =
  '"Email","First Name","Last Name","Created On","Order Count","Last Order Date","Total Spent","Member Since","Email Subscriber Since","Email Subscriber Source","Tags","Mailing Lists","Member Areas","Donation Count","Last Donation Date","Total Donation Amount","Has Account","Customer Since","Shipping Name","Shipping Address 1","Shipping Address 2","Shipping City","Shipping Zip","Shipping Province/State","Shipping Country","Shipping Phone Number","Billing Name","Billing Address 1","Billing Address 2","Billing City","Billing Zip","Billing Province/State","Billing Country","Billing Phone Number","Accepts Email Marketing","Phone Number","Accepts SMS Marketing","SMS Subscriber Since","SMS Subscriber Source"';

const NOW = new Date("2026-12-14T12:00:00Z");

/** A row of the export: the fields named, every other one empty. */
function row(fields: Partial<Record<string, string>>): string {
  const columns = HEADER.split(",").map((name) => name.replace(/"/g, ""));
  return columns.map((name) => `"${fields[name] ?? ""}"`).join(",");
}

function parsed(...rows: string[]): Extract<ContactCsv, { ok: true }> {
  const result = parseContactCsv([HEADER, ...rows].join("\n"), NOW);
  if (!result.ok) throw new Error(result.errors.join(" "));
  return result;
}

describe("parseContactDate", () => {
  it("reads Squarespace's own dates at the offset of the zone they name", () => {
    expect(parseContactDate("December 12, 2026 at 4:42:20 PM PST", NOW)).toBe("2026-12-13 00:42:20");
    expect(parseContactDate("July 4, 2025 at 9:05:00 AM PDT", NOW)).toBe("2025-07-04 16:05:00");
    expect(parseContactDate("March 3, 2024 at 12:30 AM EST", NOW)).toBe("2024-03-03 05:30:00");
    expect(parseContactDate("Dec 1, 2024", NOW)).toBe("2024-12-01 00:00:00");
    expect(parseContactDate("  May 9,  2023 at 12:00:00 pm   UTC ", NOW)).toBe("2023-05-09 12:00:00");
  });

  it("trusts no Squarespace date whose zone, month or clock it can't place", () => {
    expect(parseContactDate("December 12, 2026 at 4:42:20 PM XST", NOW)).toBeNull();
    expect(parseContactDate("Decembre 12, 2026", NOW)).toBeNull();
    expect(parseContactDate("February 30, 2024 at 1:00:00 PM PST", NOW)).toBeNull();
    expect(parseContactDate("December 12, 2026 at 13:00:00 PM PST", NOW)).toBeNull();
    expect(parseContactDate("December 14, 2026 at 11:00:00 PM PST", NOW)).toBeNull();
  });

  it("reads the spellings an export or a spreadsheet writes, as UTC", () => {
    expect(parseContactDate("2024-03-15", NOW)).toBe("2024-03-15 00:00:00");
    expect(parseContactDate("2024-03-15 10:22:00", NOW)).toBe("2024-03-15 10:22:00");
    expect(parseContactDate("2024-03-15T10:22:00.123Z", NOW)).toBe("2024-03-15 10:22:00");
    expect(parseContactDate("2024-03-15T10:22:00-05:00", NOW)).toBe("2024-03-15 15:22:00");
    expect(parseContactDate("3/15/2024", NOW)).toBe("2024-03-15 00:00:00");
    expect(parseContactDate("3/15/2024 1:05 PM", NOW)).toBe("2024-03-15 13:05:00");
  });

  it("trusts no date it can't read, or that can't be a member's", () => {
    expect(parseContactDate("", NOW)).toBeNull();
    expect(parseContactDate("soon", NOW)).toBeNull();
    expect(parseContactDate("2/30/2024", NOW)).toBeNull();
    expect(parseContactDate("2024-02-30", NOW)).toBeNull();
    expect(parseContactDate("2023-02-29", NOW)).toBeNull();
    expect(parseContactDate("2024-02-29", NOW)).toBe("2024-02-29 00:00:00");
    expect(parseContactDate("3/15/2024 25:00", NOW)).toBeNull();
    expect(parseContactDate("1999-12-31", NOW)).toBeNull();
    expect(parseContactDate("2027-01-01", NOW)).toBeNull();
  });
});

describe("parseContactCsv", () => {
  it("reads the address and names, and nothing else a contact holds", () => {
    const { contacts, warnings } = parsed(
      row({
        Email: " Dana@Example.org ",
        "First Name": "Dana",
        "Last Name": "Ruiz",
        "Created On": "March 15, 2024 at 4:42:20 PM PDT",
        "Shipping Address 1": "1 Main St",
        "Phone Number": "555-0100",
      }),
    );
    expect(contacts).toEqual([
      {
        line: 2,
        email: "dana@example.org",
        firstName: "Dana",
        lastName: "Ruiz",
        since: "2024-03-15 23:42:20",
      },
    ]);
    expect(warnings).toEqual([]);
  });

  it("dates a contact by the earliest of its dates", () => {
    const { contacts } = parsed(
      row({
        Email: "a@example.org",
        "Created On": "2024-03-15",
        "Email Subscriber Since": "2022-06-01",
        "Customer Since": "2023-01-01",
      }),
    );
    expect(contacts[0]!.since).toBe("2022-06-01 00:00:00");
  });

  it("skips rows with no address, or something else in its place, and says which", () => {
    const { contacts, warnings } = parsed(
      row({ Email: "a@example.org" }),
      row({ "Phone Number": "555-0100" }),
      row({ Email: "not an address" }),
    );
    expect(contacts.map((c) => c.email)).toEqual(["a@example.org"]);
    expect(warnings).toEqual([
      "Skipped, with no email address: row 3.",
      "Skipped, with something other than an email address: row 4.",
    ]);
  });

  it("keeps a contact whose date can't be read, undated, and says so", () => {
    const { contacts, warnings } = parsed(row({ Email: "a@example.org", "Created On": "soon" }));
    expect(contacts[0]!.since).toBeNull();
    expect(warnings).toEqual(["A date that couldn't be read was left out: row 2."]);
  });

  it("reads one address twice as one person: the earlier date, the first names given", () => {
    const { contacts } = parsed(
      row({ Email: "a@example.org", "Created On": "2024-01-01" }),
      row({ Email: "A@example.org", "First Name": "Ann", "Created On": "2023-01-01" }),
      row({ Email: "a@example.org", "First Name": "Annie", "Created On": "2025-01-01" }),
    );
    expect(contacts).toEqual([
      { line: 2, email: "a@example.org", firstName: "Ann", lastName: "", since: "2023-01-01 00:00:00" },
    ]);
  });

  it("refuses a file that isn't a contacts export", () => {
    expect(parseContactCsv("", NOW)).toEqual({ ok: false, errors: ["The file is empty."] });
    expect(parseContactCsv("state_code,cochairs\nCA,", NOW)).toEqual({
      ok: false,
      errors: ["The file needs an Email column, named in its first row."],
    });
    expect(parseContactCsv(`${HEADER}\n${row({ "First Name": "Dana" })}`, NOW)).toMatchObject({
      ok: false,
      errors: ["The file has no contacts with an email address."],
    });
  });

  it("names a long run of rows without listing every one", () => {
    const { warnings } = parsed(
      row({ Email: "a@example.org" }),
      ...Array.from({ length: 12 }, () => row({ "First Name": "Dana" })),
    );
    expect(warnings).toEqual([
      "Skipped, with no email address: rows 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 and 2 more.",
    ]);
  });
});

describe("contactsAsCsv", () => {
  it("reads back into the same contacts, names with commas and quotes included", () => {
    const { contacts } = parsed(
      row({
        Email: "a@example.org",
        "First Name": 'Ann ""Nan""',
        "Last Name": "Smith, Jr",
        "Created On": "2024-03-15 10:22:00",
      }),
      row({ Email: "b@example.org" }),
    );
    const again = parseContactCsv(contactsAsCsv(contacts), NOW);
    expect(again.ok && again.contacts.map(({ line: _, ...c }) => c)).toEqual(
      contacts.map(({ line: _, ...c }) => c),
    );
    expect(contacts[0]).toMatchObject({ firstName: 'Ann "Nan"', lastName: "Smith, Jr" });
  });
});
