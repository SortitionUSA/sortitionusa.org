import { describe, expect, it } from "vitest";
import {
  DEFAULT_MESSAGE,
  DEFAULT_SUBJECT,
  MAX_EMAILS,
  composeUrl,
  isSender,
  readInvite,
  splitEmails,
} from "../../src/lib/invite";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

const filled = {
  name: " Ada ",
  emails: "grace@example.com, alan@example.com",
  subject: DEFAULT_SUBJECT,
  message: DEFAULT_MESSAGE,
};

describe("splitEmails", () => {
  it("splits on commas and spaces, keeping each address once", () => {
    expect(splitEmails("a@example.com,b@example.com  A@example.com; c@example.com")).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
    ]);
  });
});

describe("readInvite", () => {
  it("trims a complete invite and finds nothing wrong", () => {
    const { values, emails, errors } = readInvite(form(filled));
    expect(errors).toEqual({});
    expect(values.name).toBe("Ada");
    expect(emails).toEqual(["grace@example.com", "alan@example.com"]);
  });

  it("asks for every field", () => {
    expect(Object.keys(readInvite(form({})).errors).sort()).toEqual(["emails", "message", "name", "subject"]);
  });

  it("refuses an address that isn't one", () => {
    expect(readInvite(form({ ...filled, emails: "grace@example.com, alan" })).errors.emails).toBeDefined();
  });

  it(`invites at most ${MAX_EMAILS} people at a time`, () => {
    const emails = Array.from({ length: MAX_EMAILS + 1 }, (_, i) => `friend${i}@example.com`).join(",");
    expect(readInvite(form({ ...filled, emails })).errors.emails).toBeDefined();
  });
});

describe("composeUrl", () => {
  const emails = ["grace@example.com", "alan@example.com"];

  it("writes the invite into a web page's compose link", () => {
    const gmail = new URL(composeUrl("gmail", emails, "Hi & welcome", "Line one\n\nA+B"));
    expect(gmail.searchParams.get("to")).toBe("grace@example.com,alan@example.com");
    expect(gmail.searchParams.get("su")).toBe("Hi & welcome");
    expect(gmail.searchParams.get("body")).toBe("Line one\n\nA+B");
  });

  it("encodes spaces as %20, which an email app reads, not +", () => {
    expect(composeUrl("app", emails, "Hi & welcome", "Line one\n\nA+B")).toBe(
      "mailto:grace@example.com,alan@example.com?subject=Hi%20%26%20welcome&body=Line%20one%0A%0AA%2BB",
    );
  });
});

describe("isSender", () => {
  it("knows each button's place and nothing else", () => {
    expect(isSender("gmail")).toBe(true);
    expect(isSender("toString")).toBe(false);
    expect(isSender(null)).toBe(false);
  });
});
