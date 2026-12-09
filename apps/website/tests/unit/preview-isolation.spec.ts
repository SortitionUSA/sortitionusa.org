import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "jsonc-parser";
import { describe, expect, it } from "vitest";

const projectRoot = fileURLToPath(new URL("../..", import.meta.url));

function walk(dir: string): string[] {
  return readdirSync(join(projectRoot, dir)).flatMap((entry) => {
    const relative = `${dir}/${entry}`;
    return statSync(join(projectRoot, relative)).isDirectory() ? walk(relative) : [relative];
  });
}

interface WranglerConfig {
  vars?: Record<string, string>;
  env?: Record<string, { vars?: Record<string, string> }>;
}

const config = parse(readFileSync(join(projectRoot, "wrangler.jsonc"), "utf8")) as WranglerConfig;

/**
 * The preview machinery this site shares with chapters (packages/astro/preview) — the host
 * prefix and label, and the entry that believes a forwarded hostname — must be reachable in a
 * branch preview and nowhere else. As in apps/chapters' tests/unit/preview-isolation.spec.ts: no
 * other environment sets a PREVIEW_* var, so the entry leaves every request alone, and nothing the
 * site builds imports it, so it reaches a bundle only when wrap-entry.mjs, which refuses any
 * bundle that isn't a preview's, copies it in.
 */
describe("the preview machinery cannot reach another environment", () => {
  it("parsed the config it is about to make claims about", () => {
    expect(Object.keys(config.env ?? {}).sort()).toEqual(["preview", "production", "staging"]);
    expect(config.env?.production?.vars?.ROOT_DOMAIN).toBe("sortitionusa.org");
  });

  it("answers in a preview as the one hostname the router sends it", () => {
    expect(config.env?.preview?.vars?.PREVIEW_HOST_PREFIX).toBeTruthy();
    expect(config.env?.preview?.vars?.PREVIEW_HOST_LABEL).toBe("www");
  });

  it("sets no PREVIEW_* var outside a preview environment", () => {
    const offending = [
      ["<top level>", config.vars ?? {}] as const,
      ...Object.entries(config.env ?? {}).map(([name, block]) => [name, block.vars ?? {}] as const),
    ]
      .filter(([name]) => name !== "preview")
      .flatMap(([name, vars]) =>
        Object.keys(vars)
          .filter((key) => key.startsWith("PREVIEW_"))
          .map((key) => `${name}: ${key}`),
      );

    expect(offending, "a preview var belongs only to the preview environment").toEqual([]);
  });

  it("is imported by nothing the site builds", () => {
    const importers = walk("src")
      .filter((file) => /\.(ts|astro|mjs)$/.test(file))
      .filter((file) => /["'`][^"'`]*preview\/entry/.test(readFileSync(join(projectRoot, file), "utf8")));

    expect(importers, "the preview entry is copied in by the build, never imported").toEqual([]);
  });
});
