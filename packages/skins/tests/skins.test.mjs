import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Ajv from "ajv/dist/2020.js";

const read = (path) =>
  JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const ajv = new Ajv({ allErrors: true });
const validSkin = ajv.compile(read("skin.schema.json"));
const validLogo = ajv.compile(read("logo.schema.json"));
const validTokens = ajv.compile(read("tokens.schema.json"));

const skins = readdirSync(new URL("..", import.meta.url), {
  withFileTypes: true,
})
  .filter(
    (entry) =>
      entry.isDirectory() && !["node_modules", "tests"].includes(entry.name),
  )
  .map(({ name }) => ({
    slug: name,
    skin: read(`${name}/skin.json`),
    logo: read(`${name}/logo.json`),
  }));

describe("every skin", () => {
  for (const { slug, skin, logo } of skins) {
    it(`${slug} matches the schemas`, () => {
      assert.ok(validSkin(skin), ajv.errorsText(validSkin.errors));
      assert.ok(validLogo(logo), ajv.errorsText(validLogo.errors));
    });
  }

  it("has a style guide letter of its own", () => {
    const letters = skins.map(({ skin }) => skin.styleGuide.letter);
    assert.deepEqual(letters, [...new Set(letters)]);
  });

  it("has a folder name usable as its id in a URL", () => {
    for (const { slug } of skins)
      assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe("the tokens", () => {
  it("match the schema", () => {
    const tokens = read("tokens.json");
    assert.ok(validTokens(tokens), ajv.errorsText(validTokens.errors));
  });
});

describe("the mark", () => {
  const mark = read("mark.json");
  const groups = Math.min(...skins.map(({ skin }) => skin.colors.length));

  it("names only color groups every skin has", () => {
    for (const { color } of mark.rings.flat())
      assert.ok(color >= 1 && color <= groups, `color group ${color}`);
  });
});
