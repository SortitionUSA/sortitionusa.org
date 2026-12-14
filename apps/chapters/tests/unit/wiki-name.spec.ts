import { describe, expect, it } from "vitest";
import { wikiNameOf } from "@sortitionusa/accounts/accounts/profile";

describe("wikiNameOf", () => {
  it("is the public name, or a stand-in — never the address", () => {
    expect(wikiNameOf({ id: "0123456789abcdef", display_name: " Rob ", person_name: null })).toBe("Rob");
    expect(wikiNameOf({ id: "0123456789abcdef", display_name: "", person_name: null })).toBe(
      "Member 01234567",
    );
  });

  it("is the leadership page's name for someone on it with no public name of their own", () => {
    const id = "0123456789abcdef";
    expect(wikiNameOf({ id, display_name: "", person_name: "Ethan McCutchen" })).toBe("Ethan McCutchen");
    expect(wikiNameOf({ id, display_name: "Ethan M", person_name: "Ethan McCutchen" })).toBe("Ethan M");
  });
});
