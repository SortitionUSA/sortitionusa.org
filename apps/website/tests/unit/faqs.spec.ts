import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import advantages from "../../src/data/advantages.json";
import { FAQS, citedId } from "../../src/lib/faqs";

// The page leaves out a tag or a library item it doesn't know, so a misspelled one would only
// go missing.
describe("the sortition page's questions", () => {
  it("are tagged with advantages the homepage lists", () => {
    const known = advantages.map(({ id }) => id);
    expect(FAQS.flatMap(({ tags }) => tags).filter((tag) => !known.includes(tag))).toEqual([]);
  });

  it("name items the library's migrations add", () => {
    const folder = new URL("../../../../packages/database/migrations/", import.meta.url);
    const sql = readdirSync(folder)
      .filter((name) => name.includes("_library"))
      .map((name) => readFileSync(new URL(name, folder), "utf8"))
      .join("\n");
    expect(
      FAQS.flatMap(({ library }) => library.map(citedId)).filter((id) => !sql.includes(`'${id}'`)),
    ).toEqual([]);
  });
});
