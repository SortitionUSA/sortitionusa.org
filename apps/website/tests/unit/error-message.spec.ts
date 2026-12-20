import { describe, expect, it } from "vitest";
import { errorDetails } from "@sortitionusa/astro/components/errorMessage";

describe("errorDetails", () => {
  it("is the message of what was thrown, without its stack", () => {
    expect(errorDetails(new Error("no such table: chapters"))).toBe("no such table: chapters");
    expect(errorDetails("out of dice")).toBe("out of dice");
  });

  it("is nothing when there is nothing to say", () => {
    for (const thrown of [undefined, null, "", new Error(""), {}, 500]) {
      expect(errorDetails(thrown)).toBeUndefined();
    }
  });
});
