import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

/**
 * A tenant's hostname is assembled in exactly one place — tenantOrigins() in
 * src/lib/tenant/urls.ts, which is what puts a preview's prefix back on.
 *
 * The reason this is a test and not a convention: a hostname written out by
 * hand is correct in every environment that has no prefix, which is every
 * environment anyone develops or deploys against except the previews. It fails
 * only there, only as a link that leaves the preview, and it reads as
 * perfectly ordinary code in review — the global admin dashboard carried one
 * for exactly as long as it took someone to look for it.
 */
const BUILDS_A_HOSTNAME = /\.\$\{\s*(?:\w+\.)?(?:ROOT_DOMAIN|rootDomain)\s*\}/;

const ALLOWED = new Set(["src/lib/tenant/urls.ts"]);

const SCANNED_EXTENSIONS = [".ts", ".astro"];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(repoRoot, dir))) {
    const relative = `${dir}/${entry}`;
    if (statSync(join(repoRoot, relative)).isDirectory()) out.push(...walk(relative));
    else if (SCANNED_EXTENSIONS.some((extension) => entry.endsWith(extension))) out.push(relative);
  }
  return out;
}

describe("tenant hostnames are built in one place", () => {
  const files = walk("src").filter((file) => !ALLOWED.has(file));

  it("scans a plausible number of files", () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it("nothing else interpolates the root domain into a hostname", () => {
    const offending = files.flatMap((file) =>
      readFileSync(join(repoRoot, file), "utf8")
        .split("\n")
        .flatMap((line, index) =>
          BUILDS_A_HOSTNAME.test(line) ? [`${file}:${index + 1}: ${line.trim()}`] : [],
        ),
    );

    expect(offending, "build it with locals.origins.chapter() or .global()").toEqual([]);
  });
});
