/*
 * The preview alias a branch gets, and the hostname prefix built from it.
 *
 *   node scripts/preview-alias.mjs <branch> <worker-name>
 *
 * Shared rather than written out per workflow, because two of them have to
 * agree exactly: the upload names the alias, and the teardown looks it up
 * again after the pull request closes. A second implementation that rounded a
 * long branch name differently would leave previews alive with nothing able to
 * name them.
 */

/** Longest a DNS label may be; the alias and the Worker name share one. */
const MAX_LABEL_LENGTH = 63;

/**
 * Runs of anything that is not a letter or digit collapse to a single hyphen.
 * That sanitizes a branch name — `feat/Add_Thing` is not a hostname — and it
 * is also what keeps a doubled hyphen out of the alias, which the router needs
 * (preview/router/src/routing.ts): it splits the branch from the tenant on the
 * first `--`, and a chapter slug is allowed to contain one.
 */
export function previewAlias(branch, workerName) {
  const budget = MAX_LABEL_LENGTH - workerName.length - 1;
  const collapsed = branch.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return collapsed.slice(0, budget).replace(/^-+|-+$/g, "");
}

if (import.meta.filename === process.argv[1]) {
  const [branch, workerName] = process.argv.slice(2);
  if (!branch || !workerName) {
    console.error("usage: node scripts/preview-alias.mjs <branch> <worker-name>");
    process.exit(2);
  }

  const alias = previewAlias(branch, workerName);
  if (!alias) {
    console.error(`Branch '${branch}' leaves nothing usable as a preview alias.`);
    process.exit(1);
  }
  console.log(alias);
}
