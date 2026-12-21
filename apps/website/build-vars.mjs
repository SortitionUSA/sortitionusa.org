// What the build needs from wrangler.jsonc's vars for the environment being built: read
// here and baked into the bundle as import.meta.env.<NAME>, because the environment is
// chosen at build time (CLOUDFLARE_ENV) and the pages reading them are built ahead.
import { readFileSync } from "node:fs";
import process from "node:process";
import { URL } from "node:url";
import { parse } from "jsonc-parser";
import { EMAIL_ADDRESS } from "./src/lib/emailAddress.mjs";

function buildVar(environment, name) {
  const config = parse(readFileSync(new URL("./wrangler.jsonc", import.meta.url), "utf8"));
  const vars = environment ? config.env?.[environment]?.vars : config.vars;
  return vars?.[name];
}

// Where a chapter's own site is: a URL with `{slug}` in place of the chapter's. A CHAPTER_ORIGIN
// in the build's own environment wins, for a build served where wrangler.jsonc doesn't say:
// apps/chapters' end-to-end suite, whose chapters are on its test domain.
export function chapterOrigin(environment) {
  const origin = process.env.CHAPTER_ORIGIN ?? buildVar(environment, "CHAPTER_ORIGIN");
  if (!origin?.includes("{slug}")) {
    throw new Error(
      `wrangler.jsonc gives ${environment ?? "the local environment"} no CHAPTER_ORIGIN with {slug} in it`,
    );
  }
  return origin;
}

// The environments with no wiki deployed, whose menu goes without its link. Named, so leaving
// WIKI_ORIGIN out of any other environment by mistake still fails the build.
export const WITHOUT_WIKI = ["production"];

// Where the wiki is (apps/wiki), for the menu's link to it; null where there is none.
export function wikiOrigin(environment) {
  const origin = buildVar(environment, "WIKI_ORIGIN");
  if (WITHOUT_WIKI.includes(environment)) {
    if (origin !== undefined)
      throw new Error(`wrangler.jsonc gives ${environment} a WIKI_ORIGIN, but no wiki`);
    return null;
  }
  if (!origin?.startsWith("http")) {
    throw new Error(`wrangler.jsonc gives ${environment ?? "the local environment"} no WIKI_ORIGIN`);
  }
  return origin;
}

// Which environment this is (local, preview, staging or production), for the sandbox bar atop
// every page (packages/astro's layouts/sandboxBar.ts).
export function deployment(environment) {
  const name = buildVar(environment, "DEPLOYMENT");
  if (!/^[a-z]+$/.test(name ?? "")) {
    throw new Error(`wrangler.jsonc gives ${environment ?? "the local environment"} no DEPLOYMENT`);
  }
  return name;
}

// The organization's addresses the pages show, by the var naming each: built into the pages
// that show them, so changing one is a deploy.
export const EMAIL_VARS = ["BOARD_EMAIL", "EXECUTIVE_DIRECTOR_EMAIL", "PRIVACY_EMAIL"];

export function emails(environment) {
  return Object.fromEntries(
    EMAIL_VARS.map((name) => {
      const address = buildVar(environment, name);
      if (!EMAIL_ADDRESS.test(address ?? "")) {
        throw new Error(`wrangler.jsonc gives ${environment ?? "the local environment"} no ${name}`);
      }
      return [name, address];
    }),
  );
}

// Every var above, as the `define` entries that bake them into the bundle (astro.config.mjs,
// vitest.config.ts).
export function defines(environment) {
  const vars = {
    CHAPTER_ORIGIN: chapterOrigin(environment),
    WIKI_ORIGIN: wikiOrigin(environment),
    DEPLOYMENT: deployment(environment),
    ...emails(environment),
  };
  return Object.fromEntries(
    Object.entries(vars).map(([name, value]) => [`import.meta.env.${name}`, JSON.stringify(value)]),
  );
}
