import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TOKENS } from "../../src/theme/tokens";

const css = readFileSync(fileURLToPath(new URL("../../src/theme/tokens.css", import.meta.url)), "utf8");

/**
 * The declarations in the :root block, by property name. Deliberately scoped
 * to :root — a custom property redefined in a narrower rule is an override,
 * not the token, and picking it up here would make the mirror wrong in a way
 * that looks correct.
 */
function rootCustomProperties(): Map<string, string> {
  const root = /:root\s*\{([\s\S]*?)\}/.exec(css);
  if (!root) throw new Error("tokens.css has no :root block — this test is parsing the wrong file.");
  const declarations = new Map<string, string>();
  for (const [, name, value] of root[1]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    declarations.set(name!, value!.trim());
  }
  return declarations;
}

/**
 * src/theme/tokens.ts exists because the email and the sign-in confirmation
 * page build HTML as strings and can't reference the stylesheet. A copy that
 * nothing checks is a copy that drifts, and the failure is invisible: the app
 * restyles, the email doesn't, and nobody looks at an email while making a
 * visual change.
 */
describe("the TypeScript token mirror matches tokens.css", () => {
  it("gives every mirrored token the value the stylesheet gives it", () => {
    const declared = rootCustomProperties();

    for (const [name, value] of Object.entries(TOKENS)) {
      expect(declared.get(name), `${name} is mirrored in tokens.ts but missing from :root`).toBeDefined();
      expect(declared.get(name), `${name} disagrees between tokens.ts and tokens.css`).toBe(value);
    }
  });

  it("mirrors literal values, never a var() alias", () => {
    // A token defined as `var(--something-else)` would satisfy the equality
    // check above and then arrive in an inbox as that literal text: the email
    // and the sign-in confirmation page can't resolve custom properties, which
    // is the whole reason this mirror exists. So the ramp stays flat — every
    // colour in :root is its own hex, not an alias into a scale.
    for (const [name, value] of Object.entries(TOKENS)) {
      expect(value, `${name} is mirrored as a var(), which string-built HTML can't resolve`).not.toContain(
        "var(",
      );
    }
  });

  it("mirrors every colour the stylesheet defines", () => {
    // Colours specifically: they're what the string-rendered surfaces use, so
    // a new one that never reaches tokens.ts is a new way for the email to
    // fall behind. Spacing and layout tokens have no such consumer and are
    // mirrored only as needed.
    const colours = [...rootCustomProperties().keys()].filter((name) => name.startsWith("--color-"));

    expect(colours.length).toBeGreaterThan(0);
    expect(Object.keys(TOKENS)).toEqual(expect.arrayContaining(colours));
  });
});
