/*
 * Deletes the Worker versions behind branch previews.
 *
 *   node ../../packages/astro/preview/cleanup.mjs --worker chapters-preview --alias pr-42
 *   node ../../packages/astro/preview/cleanup.mjs --worker chapters-preview --keep a,b,c
 *
 * A preview is an uploaded version wearing an alias, and the alias is an
 * annotation on that version (`workers/alias`), so deleting the version is
 * what takes the hostname away. There is no wrangler command for it — as of
 * 4.132 `wrangler versions` offers deploy, list, upload, view and the secret
 * subcommands, and `versions secret delete` deletes a secret, not a version —
 * so this calls the REST API, whose shape is taken from the client wrangler
 * itself bundles.
 *
 * `--alias` deletes one branch's versions, for a pull request that just
 * closed. `--keep` deletes every aliased version *except* the ones named,
 * which is the weekly sweep: a pull request closed while the workflow was
 * failing, a branch deleted without closing one, a repository transfer — none
 * of those emit the event the teardown listens for, and each leaves a preview
 * that nothing will ever come back for.
 *
 * Unaliased versions are never touched. Those are the ordinary deploy history
 * of the Worker, including whatever is currently live.
 *
 * Nor is the newest version, whatever it wears: the API refuses to delete it
 * (10339), and one refusal would abort every deletion after it. A preview
 * uploaded last therefore outlives its pull request until something newer is
 * uploaded and the weekly sweep comes round.
 */

const API = "https://api.cloudflare.com/client/v4";
const ALIAS_ANNOTATION = "workers/alias";

/** The alias a version wears, or null if it is not a preview. */
export function aliasOf(version) {
  const alias = version?.annotations?.[ALIAS_ANNOTATION];
  return typeof alias === "string" && alias !== "" ? alias : null;
}

/** The version the API will not delete, or null if there are none. */
export function latestVersion(versions) {
  return versions.reduce(
    (latest, version) => (!latest || version.number > latest.number ? version : latest),
    null,
  );
}

/** Whether a version is a preview the selection no longer wants. */
export function isUnwanted(version, { alias, keep }) {
  const worn = aliasOf(version);
  if (!worn) return false;
  return alias === undefined ? !keep.includes(worn) : worn === alias;
}

/**
 * Which versions to delete. Exported and pure so the rule can be tested
 * without an account: the destructive half of this script is one API call, the
 * part worth being sure about is which ids reach it.
 */
export function versionsToDelete(versions, selection) {
  const latest = latestVersion(versions);
  return versions.filter((version) => version !== latest && isUnwanted(version, selection));
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i]?.replace(/^--/, "");
    if (flag) args[flag] = argv[i + 1] ?? "";
  }
  return args;
}

async function api(path, { token, method = "GET" }) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
  });
  const body = await response.json().catch(() => ({}));

  if (!response.ok || body.success === false) {
    const errors = (body.errors ?? []).map((e) => `${e.code}: ${e.message}`).join("; ");
    throw new Error(`${method} ${path} → ${response.status}${errors ? ` (${errors})` : ""}`);
  }
  return body;
}

/** Every page of a paginated list, so a sweep sees more than the newest few. */
async function listAll(path, options) {
  const out = [];
  for (let page = 1; page <= 50; page++) {
    const body = await api(`${path}?page=${page}&per_page=100`, options);
    const results = body.result ?? [];
    out.push(...results);
    if (results.length < 100) break;
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;

  if (!args.worker || !token || !account) {
    console.error("need --worker, plus CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment");
    process.exit(2);
  }
  if ((args.alias === undefined) === (args.keep === undefined)) {
    console.error("pass exactly one of --alias <alias> or --keep <comma,separated>");
    process.exit(2);
  }

  const options = { token };
  const workers = await listAll(`/accounts/${account}/workers/workers`, options);
  const worker = workers.find((candidate) => candidate.name === args.worker);

  // Not an error: the environment may simply never have been bootstrapped, and
  // a teardown with nothing to tear down has done its job.
  if (!worker) {
    console.log(`No Worker named '${args.worker}' on this account; nothing to clean up.`);
    return;
  }

  const versions = await listAll(`/accounts/${account}/workers/workers/${worker.id}/versions`, options);
  const keep = (args.keep ?? "").split(",").filter(Boolean);
  const selection = { alias: args.alias, keep: args.keep === undefined ? [] : keep };
  const doomed = versionsToDelete(versions, selection);

  const aliased = versions.filter(aliasOf).length;
  console.log(`${versions.length} versions, ${aliased} of them previews; ${doomed.length} to delete.`);

  const latest = latestVersion(versions);
  if (latest && isUnwanted(latest, selection)) {
    console.log(`  keeping ${aliasOf(latest)} (${latest.id}): the newest version cannot be deleted`);
  }

  for (const version of doomed) {
    console.log(`  deleting ${aliasOf(version)} (${version.id})`);
    await api(`/accounts/${account}/workers/workers/${worker.id}/versions/${version.id}`, {
      ...options,
      method: "DELETE",
    });
  }
}

if (import.meta.filename === process.argv[1]) {
  await main();
}
