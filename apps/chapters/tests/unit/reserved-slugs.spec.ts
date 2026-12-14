import { describe, expect, it } from "vitest";
import { isReservedSlug } from "@sortitionusa/accounts/chapters/reservedSlugs";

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
