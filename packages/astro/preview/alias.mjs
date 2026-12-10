/*
 * The preview alias a branch gets: the name its previews are uploaded under,
 * and the prefix of every hostname they answer on.
 *
 *   node ../../packages/astro/preview/alias.mjs <branch>
 *
 * One alias per branch, shared by every project's preview of it, because the
 * router on the previews zone (apps/chapters/preview/router) reads it from the
 * hostname — `<alias>--dc.<zone>` for a chapter, `<alias>--www.<zone>` for the
 * website — and fetches that alias from whichever preview Worker serves the
 * tenant. And shared rather than written out per workflow, because the upload
 * names the alias and the teardown looks it up again after the pull request
 * closes: a second implementation that rounded a long branch name differently
 * would leave previews alive with nothing able to name them.
 */

/** Longest a DNS label may be; an alias URL puts the alias and the Worker name in one. */
const MAX_LABEL_LENGTH = 63;

/**
 * The preview Workers the router serves, whose alias URLs are
 * `<alias>-<name>.<subdomain>.workers.dev`. The alias has to fit beside the
 * longest of them, so that one alias reaches every one.
 */
export const PREVIEW_WORKERS = ["chapters-preview", "website-preview"];

/**
 * Runs of anything that is not a letter or digit collapse to a single hyphen.
 * That sanitizes a branch name — `feat/Add_Thing` is not a hostname — and it
 * is also what keeps a doubled hyphen out of the alias, which the router needs
 * (apps/chapters/preview/router/src/routing.ts): it splits the branch from the
 * tenant on the first `--`, and a chapter slug is allowed to contain one.
 */
export function previewAlias(branch) {
  const budget = MAX_LABEL_LENGTH - Math.max(...PREVIEW_WORKERS.map((name) => name.length)) - 1;
  const collapsed = branch.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return collapsed.slice(0, budget).replace(/^-+|-+$/g, "");
}

if (import.meta.filename === process.argv[1]) {
  const [branch] = process.argv.slice(2);
  if (!branch) {
    console.error("usage: node alias.mjs <branch>");
    process.exit(2);
  }

  const alias = previewAlias(branch);
  if (!alias) {
    console.error(`Branch '${branch}' leaves nothing usable as a preview alias.`);
    process.exit(1);
  }
  console.log(alias);
}
