import { describe, expect, it } from "vitest";
import { parsePreviewHost, previewHostname, previewOrigin } from "../../preview/router/src/routing";

const ZONE = "previews.example.dev";

describe("the hostname a preview request arrives on", () => {
  it("splits the branch from the tenant", () => {
    expect(parsePreviewHost(`pr42--dc.${ZONE}`, ZONE)).toEqual({ alias: "pr42", tenant: "dc" });
  });

  it("allows hyphens in the branch name", () => {
    expect(parsePreviewHost(`field-and-field-row--dc.${ZONE}`, ZONE)).toEqual({
      alias: "field-and-field-row",
      tenant: "dc",
    });
  });

  // The separator is doubled and a branch alias may not double a hyphen, so
  // the split is unambiguous from the left even though a slug may contain one.
  it("leaves a slug's own doubled hyphen with the slug", () => {
    expect(parsePreviewHost(`pr42--new--york.${ZONE}`, ZONE)).toEqual({ alias: "pr42", tenant: "new--york" });
  });

  it("ignores the port and the case of the host", () => {
    expect(parsePreviewHost(`PR42--DC.${ZONE.toUpperCase()}:443`, ZONE)).toEqual({
      alias: "pr42",
      tenant: "dc",
    });
  });

  it.each([
    ["no separator at all", `dc.${ZONE}`],
    ["nothing before the separator", `--dc.${ZONE}`],
    ["nothing after the separator", `pr42--.${ZONE}`],
    ["a second label", `pr42--dc.staging.${ZONE}`],
    ["another zone entirely", "pr42--dc.example.com"],
    ["the zone apex", ZONE],
    ["a tenant that could not be a slug", `pr42--9dc.${ZONE}`],
    ["a branch name doubling a hyphen before the split", `pr--42--dc.${ZONE}`],
  ])("refuses %s", (_case, host) => {
    expect(parsePreviewHost(host, ZONE)).toBeNull();
  });
});

describe("where a branch's version answers", () => {
  it("builds the alias URL on workers.dev", () => {
    expect(previewOrigin("pr42", "lcs-preview", "acct")).toBe("https://pr42-lcs-preview.acct.workers.dev");
  });

  // The alias and the Worker name share one DNS label; past 63 characters
  // there is no hostname to fetch, so this is a 404 rather than a failed fetch.
  it("gives up when the alias and the Worker name outgrow a DNS label", () => {
    // "lcs-preview" and its hyphen take 12 of the 63.
    expect(previewOrigin("a".repeat(51), "lcs-preview", "acct")).not.toBeNull();
    expect(previewOrigin("a".repeat(52), "lcs-preview", "acct")).toBeNull();
  });

  it("names the hostname the app should believe it is serving", () => {
    const parsed = parsePreviewHost(`pr42--new--york.${ZONE}`, ZONE);
    expect(parsed && previewHostname(parsed, ZONE)).toBe(`pr42--new--york.${ZONE}`);
  });
});
