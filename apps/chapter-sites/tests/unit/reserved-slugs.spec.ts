import { describe, expect, it } from "vitest";
import { isReservedSlug } from "../../src/lib/chapters/reservedSlugs";

describe("subdomains no chapter may take", () => {
  it("refuses www, which is the organization's own site", () => {
    expect(isReservedSlug("www", "chapters")).toBe(true);
  });

  it("refuses the global host's label, whatever the deployment calls it", () => {
    expect(isReservedSlug("chapters", "chapters")).toBe(true);
    expect(isReservedSlug("hub", "hub")).toBe(true);
    expect(isReservedSlug("chapters", "hub")).toBe(false);
  });

  it("refuses local, which links already in circulation name as the global host", () => {
    expect(isReservedSlug("local", "chapters")).toBe(true);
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
      expect(isReservedSlug(slug, "chapters"), slug).toBe(true);
    }
  });

  it("refuses them in any case", () => {
    expect(isReservedSlug("WWW", "CHAPTERS")).toBe(true);
    expect(isReservedSlug("chapters", "CHAPTERS")).toBe(true);
  });

  it("leaves ordinary chapter names alone, including ones that contain a reserved word", () => {
    for (const slug of ["dc", "nyc", "new-york", "admins-of-ohio", "mailbox-county", "wwwest"]) {
      expect(isReservedSlug(slug, "chapters"), slug).toBe(false);
    }
  });
});
