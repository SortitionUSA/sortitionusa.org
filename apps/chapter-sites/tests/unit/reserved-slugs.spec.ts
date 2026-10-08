import { describe, expect, it } from "vitest";
import { isReservedSlug } from "../../src/lib/chapters/reservedSlugs";

describe("subdomains no chapter may take", () => {
  it("refuses www, which is the organization's own site", () => {
    expect(isReservedSlug("www", "local")).toBe(true);
  });

  it("refuses the global host's label, whatever the deployment calls it", () => {
    expect(isReservedSlug("local", "local")).toBe(true);
    expect(isReservedSlug("hub", "hub")).toBe(true);
    expect(isReservedSlug("local", "hub")).toBe(false);
  });

  it("refuses mail plumbing and names that read as the organization's", () => {
    for (const slug of ["mail", "autodiscover", "send", "admin", "login", "api", "staging", "ns1"]) {
      expect(isReservedSlug(slug, "local"), slug).toBe(true);
    }
  });

  it("refuses them in any case", () => {
    expect(isReservedSlug("WWW", "LOCAL")).toBe(true);
    expect(isReservedSlug("local", "LOCAL")).toBe(true);
  });

  it("leaves ordinary chapter names alone, including ones that contain a reserved word", () => {
    for (const slug of ["dc", "nyc", "new-york", "admins-of-ohio", "mailbox-county", "wwwest"]) {
      expect(isReservedSlug(slug, "local"), slug).toBe(false);
    }
  });
});
