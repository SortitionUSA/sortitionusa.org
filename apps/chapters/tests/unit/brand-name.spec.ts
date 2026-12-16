import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

/**
 * The name is "Sortition USA", two words — docs/writing.md at the repository root.
 * The closed-up spelling is legitimate only where a space would be illegal:
 * hostnames and identifiers. Excluding a following "." or "/" is what lets a
 * URL through while still catching prose, which is the only distinction that
 * matters here.
 */
const CLOSED_UP = /\bSortition-?USA\b(?![./])/i;

/**
 * Except that a domain of ours may carry on past the name — the previews zone
 * does — and then the name is followed by a hyphen, which reads exactly like
 * prose that closed the name up and kept going.
 *
 * So the domains are named, and taken out of a line before it is read as
 * prose. Widening the pattern to allow a following hyphen would have been one
 * character, and would have let "SortitionUSA-branded" through everywhere for
 * the sake of one zone. A list has to be added to, which is the correct amount
 * of friction for inventing a new domain.
 */
const OUR_DOMAINS = [
  "sortitionusa-previews.dev",
  "sortitionusa.org",
  "sortitionusa.dev",
  "sortitionusa-test.localhost",
];

function withoutOurDomains(line: string): string {
  return OUR_DOMAINS.reduce((rest, domain) => rest.replaceAll(domain, ""), line);
}

/**
 * Scanned as text, not as code: the wrong spelling is just as wrong in a
 * comment, an alt attribute or a seed row as it is in a heading, and a rule
 * that only covered rendered strings would let it settle in everywhere else
 * and then get copied back out of there.
 */
const SCANNED_DIRECTORIES = ["src", "docs", "tests/e2e", "../../docs"];
const SCANNED_FILES = ["README.md", "CLAUDE.md", "../../CLAUDE.md", "../../README.md"];
const SCANNED_EXTENSIONS = [".astro", ".ts", ".tsx", ".css", ".md", ".sql", ".html"];

/**
 * This file has to name the wrong spelling in order to test for it, and the
 * doc stating the rule has to quote it too.
 */
const EXEMPT = new Set(["tests/unit/brand-name.spec.ts", "../../docs/writing.md"]);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(repoRoot, dir))) {
    const relative = `${dir}/${entry}`;
    if (statSync(join(repoRoot, relative)).isDirectory()) out.push(...walk(relative));
    else if (SCANNED_EXTENSIONS.some((extension) => entry.endsWith(extension))) out.push(relative);
  }
  return out;
}

describe("the organization is spelled Sortition USA", () => {
  const files = [...SCANNED_DIRECTORIES.flatMap(walk), ...SCANNED_FILES].filter((file) => !EXEMPT.has(file));

  it("scans a plausible number of files", () => {
    // A typo in SCANNED_DIRECTORIES would make this suite pass by scanning
    // nothing, which is the one failure mode a grep-style test can't see.
    expect(files.length).toBeGreaterThan(20);
  });

  it("uses a space, not the closed-up form, everywhere a person reads it", () => {
    const offending = files.flatMap((file) =>
      readFileSync(join(repoRoot, file), "utf8")
        .split("\n")
        .flatMap((line, index) =>
          CLOSED_UP.test(withoutOurDomains(line)) ? [`${file}:${index + 1}: ${line.trim()}`] : [],
        ),
    );

    expect(offending, 'write "Sortition USA" with a space').toEqual([]);
  });
});
