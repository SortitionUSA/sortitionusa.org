import { describe, expect, it } from "vitest";
import config from "../../astro.config.mjs";
import { MAX_CONTACT_IMPORT_BYTES } from "@sortitionusa/accounts/accounts/contactCsv";

describe("the actions' body limit", () => {
  it("takes the largest contacts export the import accepts, and its URL-encoded confirmation", () => {
    // Twice the file: a multipart upload adds a few hundred bytes, and the confirmation's compact
    // CSV, smaller than the export it came from, grows by about half when URL-encoded.
    expect(config.security?.actionBodySizeLimit).toBeGreaterThanOrEqual(2 * MAX_CONTACT_IMPORT_BYTES);
  });
});
