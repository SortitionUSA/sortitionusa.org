import { defineConfig } from "vitest/config";
import { chapterOrigin, wikiOrigin } from "./build-vars.mjs";

export default defineConfig({
  // The local environment's, which the tests expect of a chapter's site.
  define: {
    "import.meta.env.CHAPTER_ORIGIN": JSON.stringify(chapterOrigin()),
    "import.meta.env.WIKI_ORIGIN": JSON.stringify(wikiOrigin()),
  },
  test: {
    include: ["tests/unit/**/*.spec.ts"],
  },
});
