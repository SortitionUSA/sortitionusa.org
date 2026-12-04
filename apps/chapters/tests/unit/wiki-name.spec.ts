import { describe, expect, it } from "vitest";
import { wikiNameOf } from "../../src/lib/accounts/profile";

describe("wikiNameOf", () => {
  it("is the public name, or a stand-in — never the address", () => {
    expect(wikiNameOf({ id: "0123456789abcdef", display_name: " Rob " })).toBe("Rob");
    expect(wikiNameOf({ id: "0123456789abcdef", display_name: "" })).toBe("Member 01234567");
  });
});
