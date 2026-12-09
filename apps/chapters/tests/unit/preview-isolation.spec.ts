import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(repoRoot, dir))) {
    const relative = `${dir}/${entry}`;
    if (statSync(join(repoRoot, relative)).isDirectory()) out.push(...walk(relative));
    else out.push(relative);
  }
  return out;
}

/**
 * The preview machinery — the host prefix, the router's shared secret, the
 * entry that puts a forwarded hostname back — must be reachable in a branch
 * preview and nowhere else.
 *
 * Three separate things hold that, and this file is about the first two:
 *
 *  1. No other environment sets a PREVIEW_* var, so restorePreviewRequest()
 *     returns every request untouched (tests/integration/preview-entry.spec.ts).
 *  2. Nothing under src/ imports the entry, so no ordinary build can pull it
 *     into a bundle. It reaches one only by being copied in afterwards, by a
 *     script that refuses any build that isn't a preview
 *     (packages/astro/preview/wrap-entry.mjs).
 *  3. The app's own hostname parsing ignores a prefix it wasn't given
 *     (tests/unit/tenant-host.spec.ts).
 */
const config = readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8");

/**
 * Enough JSONC to read our own config: `//` and block comments outside
 * strings, then trailing commas. Hand-rolled because the only parser in the
 * dependency tree is the one inside wrangler, which it does not export — and
 * a mangled parse would otherwise pass this suite by finding no vars at all,
 * which is why the shape of the result is asserted below before anything is
 * concluded from it.
 */
function parseJsonc(source: string): unknown {
  let out = "";
  let inString = false;
  let inLine = false;
  let inBlock = false;

  for (let i = 0; i < source.length; i++) {
    const char = source[i] ?? "";
    const next = source[i + 1] ?? "";

    if (inLine) {
      if (char === "\n") {
        inLine = false;
        out += char;
      }
      continue;
    }
    if (inBlock) {
      if (char === "*" && next === "/") {
        inBlock = false;
        i++;
      }
      continue;
    }
    if (inString) {
      out += char;
      if (char === "\\") {
        out += next;
        i++;
      } else if (char === '"') inString = false;
      continue;
    }
    if (char === "/" && next === "/") {
      inLine = true;
      continue;
    }
    if (char === "/" && next === "*") {
      inBlock = true;
      i++;
      continue;
    }
    if (char === '"') inString = true;
    out += char;
  }

  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

interface WranglerConfig {
  vars?: Record<string, string>;
  env?: Record<string, { vars?: Record<string, string> }>;
}

const parsed = parseJsonc(config) as WranglerConfig;

describe("the preview machinery cannot reach another environment", () => {
  // A parse that quietly produced the wrong shape would make every assertion
  // below vacuous, so prove it found the real thing first.
  it("parsed the config it is about to make claims about", () => {
    expect(Object.keys(parsed.env ?? {}).sort()).toEqual(["preview", "production", "staging"]);
    expect(parsed.env?.staging?.vars?.ROOT_DOMAIN).toBe("sortitionusa.dev");
    expect(parsed.env?.production?.vars?.ROOT_DOMAIN).toBe("sortitionusa.org");
  });

  // Without this the exclusion below would pass just as happily against a
  // config that had lost the preview environment altogether.
  it("still has a preview environment for the exclusion to be about", () => {
    expect(parsed.env?.preview?.vars?.PREVIEW_HOST_PREFIX).toBeTruthy();
  });

  it("sets no PREVIEW_* var outside a preview environment", () => {
    const offending = [
      ["<top level>", parsed.vars ?? {}] as const,
      ...Object.entries(parsed.env ?? {}).map(([name, block]) => [name, block.vars ?? {}] as const),
    ]
      .filter(([name]) => name !== "preview")
      .flatMap(([name, vars]) =>
        Object.keys(vars)
          .filter((key) => key.startsWith("PREVIEW_"))
          .map((key) => `${name}: ${key}`),
      );

    expect(offending, "a preview var belongs only to the preview environment").toEqual([]);
  });

  // The entry reaches a bundle only by being copied into one after the build.
  // An import from src/ would put it in every bundle instead, including the
  // two that must not contain it at all.
  it("is imported by nothing the app builds", () => {
    const importers = walk("src")
      .filter((file) => /\.(ts|astro)$/.test(file))
      .filter((file) => /["'`][^"'`]*preview\/entry/.test(readFileSync(join(repoRoot, file), "utf8")));

    expect(importers, "the preview entry is copied in by the build, never imported").toEqual([]);
  });

  // The dev-only tenant header is a separate hook with a separate rule — it
  // belongs to no deployed environment at all. See tests/unit/dev-flags.spec.ts.
  it("does not turn the dev tenant header on for a preview either", () => {
    expect(config).not.toContain("ENABLE_DEV_TENANT_HEADER");
  });
});
