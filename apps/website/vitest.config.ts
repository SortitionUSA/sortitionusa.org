import { defineConfig } from "vitest/config";
import { chapterOrigin } from "./chapter-origin.mjs";

export default defineConfig({
  // The local environment's, which the tests expect of a chapter's site.
  define: { "import.meta.env.CHAPTER_ORIGIN": JSON.stringify(chapterOrigin()) },
  test: {
    include: ["tests/unit/**/*.spec.ts", "worker/**/*.spec.ts"],
  },
});
