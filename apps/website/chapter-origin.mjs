// Where a chapter's own site is, for the environment being built: wrangler.jsonc's
// CHAPTER_ORIGIN, a URL with `{slug}` in place of the chapter's. Read here, by the build,
// and baked into the bundle as import.meta.env.CHAPTER_ORIGIN, because the environment is
// chosen at build time (CLOUDFLARE_ENV) and the pages reading it are built ahead.
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { parse } from "jsonc-parser";

export function chapterOrigin(environment) {
  const config = parse(readFileSync(new URL("./wrangler.jsonc", import.meta.url), "utf8"));
  const vars = environment ? config.env?.[environment]?.vars : config.vars;
  const origin = vars?.CHAPTER_ORIGIN;
  if (!origin?.includes("{slug}")) {
    throw new Error(
      `wrangler.jsonc gives ${environment ?? "the local environment"} no CHAPTER_ORIGIN with {slug} in it`,
    );
  }
  return origin;
}
