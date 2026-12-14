import { describe, expect, it } from "vitest";
import { isReservedSlug, locationSlugProblem } from "@sortitionusa/accounts/chapters/reservedSlugs";
import { USPS_CODES } from "@sortitionusa/accounts/chapters/states";

describe("subdomains no chapter may take", () => {
  it("refuses www, which is the organization's own site", () => {
    expect(isReservedSlug("www", "accounts")).toBe(true);
  });

  it("refuses the accounts host's label, whatever the deployment calls it", () => {
    expect(isReservedSlug("accounts", "accounts")).toBe(true);
    expect(isReservedSlug("hub", "hub")).toBe(true);
    expect(isReservedSlug("hub", "accounts")).toBe(false);
  });

  it("refuses local and chapters, which links already in circulation name as the accounts host", () => {
    expect(isReservedSlug("local", "accounts")).toBe(true);
    expect(isReservedSlug("chapters", "accounts")).toBe(true);
  });

  it("refuses mail plumbing and names that read as the organization's", () => {
    for (const slug of [
      "mail",
      "autodiscover",
      "send",
      "admin",
      "login",
      "api",
      "members",
      "wiki",
      "staging",
      "ns1",
    ]) {
      expect(isReservedSlug(slug, "accounts"), slug).toBe(true);
    }
  });

  it("refuses them in any case", () => {
    expect(isReservedSlug("WWW", "ACCOUNTS")).toBe(true);
    expect(isReservedSlug("accounts", "ACCOUNTS")).toBe(true);
  });

  it("leaves ordinary chapter names alone, including ones that contain a reserved word", () => {
    for (const slug of ["dc", "nyc", "new-york", "admins-of-ohio", "mailbox-county", "wwwest"]) {
      expect(isReservedSlug(slug, "accounts"), slug).toBe(false);
    }
  });
});

describe("USPS codes as subdomains", () => {
  const state = (stateCode: string) => ({ scope: "state" as const, stateCode });
  const local = (stateCode = "") => ({ scope: "local" as const, stateCode });

  it("are every code USPS Publication 28 gives a place: states, D.C., possessions and the armed forces'", () => {
    expect(USPS_CODES).toHaveLength(62);
    for (const code of ["CA", "DC", "PR", "GU", "VI", "AS", "MP", "FM", "MH", "PW", "AA", "AE", "AP"]) {
      expect(USPS_CODES, code).toContain(code);
    }
  });

  it("make a state chapter's subdomain its own state's code, and nothing else", () => {
    expect(locationSlugProblem("ca", state("CA"))).toBeNull();
    expect(locationSlugProblem("CA", state("CA"))).toBeNull();
    expect(locationSlugProblem("ny", state("CA"))).toBe(
      "A state chapter's subdomain is its state's two-letter USPS code: \"ca\".",
    );
    expect(locationSlugProblem("california", state("CA"))).not.toBeNull();
    expect(locationSlugProblem("pr", state(""))).toBe("A state chapter needs a state.");
  });

  it("are kept off every local chapter, whatever state it is in or none", () => {
    for (const slug of ["ca", "la", "dc", "pr", "gu", "ae"]) {
      expect(locationSlugProblem(slug, local("CA")), slug).toContain("kept for state chapters");
      expect(locationSlugProblem(slug, local()), slug).not.toBeNull();
    }
    for (const slug of ["lax", "nyc", "chicago", "new-york"]) {
      expect(locationSlugProblem(slug, local("NY")), slug).toBeNull();
    }
  });
});
