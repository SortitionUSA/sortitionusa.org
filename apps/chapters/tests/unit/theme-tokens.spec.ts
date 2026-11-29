import { describe, expect, it } from "vitest";
import { literalTheme, skinNamed, tokens } from "@sortitionusa/astro/skins/index";
import { DEFAULT_SKIN, TOKENS } from "../../src/theme/tokens";

/**
 * src/theme/tokens.ts exists because the email and the sign-in confirmation
 * page build HTML as strings and can't reference the skin's stylesheet.
 */
describe("the literal tokens for string-built HTML", () => {
  it("are the default skin's own values", () => {
    const theme = literalTheme(skinNamed(DEFAULT_SKIN).skin, tokens);
    for (const [name, value] of Object.entries(TOKENS)) expect(value, name).toBe(theme[name]);
  });

  it("are literals, never a var()", () => {
    // A var() would arrive in an inbox as that literal text: the email and the
    // sign-in confirmation page can't resolve custom properties.
    for (const [name, value] of Object.entries(TOKENS)) {
      expect(value, `${name} is a var(), which string-built HTML can't resolve`).not.toContain("var(");
    }
  });
});
