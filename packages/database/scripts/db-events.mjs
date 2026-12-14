/*
 * Lists the recent moments an environment's D1 database was changed by CI —
 * migrations applied, a preview or staging reset, a restore — and offers to
 * rewind the database to just before one of them.
 *
 *   npm run db:events                      # preview, last 30 days
 *   npm run db:events -- --env staging --days 7
 *   npm run db:events -- --list            # print, don't offer
 *
 * Every event is a step in a workflow run, read through `gh`, and the moment
 * to restore to is when that step started: nothing in it had happened yet.
 * Picking one dispatches database-restore.yml, which is itself a listed
 * event, so a restore can be undone the same way.
 *
 * A migration step that found nothing to apply changed nothing, and isn't
 * listed: every pull request push and every merge to main runs one, and a
 * list of those would bury the few that mattered. Telling them apart means
 * reading the job's log, which `gh` can only do for 90 days — Time Travel's
 * 30 is the shorter limit anyway.
 *
 * Needs `gh` signed in to an account that can read this repository's Actions
 * and, to restore, dispatch its workflows.
 */
import { execFile } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { promisify } from "node:util";

export const ENVIRONMENTS = ["preview", "staging", "production"];
export const RESTORE_WORKFLOW = "database-restore.yml";

/**
 * The workflows that change a database, and the step in each where the
 * change begins. Bootstrap isn't here: it changes only a database it has just
 * created, which has no before to return to, or one reset-staging.yml has
 * just emptied, whose drop is the event.
 */
export const SOURCES = [
  {
    workflow: "chapters-pull-request.yml",
    step: "Apply D1 migrations",
    kind: "migrations",
    environment: "preview",
  },
  // The website's previews read the same database, and migrate it first.
  {
    workflow: "website-pull-request.yml",
    step: "Apply D1 migrations",
    kind: "migrations",
    environment: "preview",
  },
  {
    workflow: "deploy-staging.yml",
    step: "Apply D1 migrations",
    kind: "migrations",
    environment: "staging",
  },
  {
    workflow: "deploy-production.yml",
    step: "Apply D1 migrations",
    kind: "migrations",
    environment: "production",
  },
  // The drop, not the migrations that follow it: by then there is nothing
  // left of what the reset destroyed.
  {
    workflow: "reset-preview-data.yml",
    step: "Drop every table",
    kind: "reset",
    environment: "preview",
  },
  {
    workflow: "reset-staging.yml",
    step: "Drop every table",
    kind: "reset",
    environment: "staging",
  },
  { workflow: RESTORE_WORKFLOW, step: "Restore the database", kind: "restore", environment: "from-title" },
];

const RESTORE_TITLE = /^Restore (\S+) to (\S+)$/;

/** Which environment a run changed, or null if it can't be told. */
export function environmentOf(source, run) {
  if (source.environment !== "from-title") return source.environment;
  // database-restore.yml's run-name; the run API returns no inputs.
  const match = RESTORE_TITLE.exec(run.display_title ?? "");
  return match && ENVIRONMENTS.includes(match[1]) ? match[1] : null;
}

/** A GitHub timestamp, in any offset, as the UTC form the restore workflow takes. */
export function utcTimestamp(value) {
  return new Date(value).toISOString().replace(/\.000Z$/, "Z");
}

/** Whether a migration step's job log says it applied nothing. */
export function appliedNothing(log) {
  return log.includes("No migrations to apply!");
}

function describe(source, run) {
  const sha = (run.head_sha ?? "").slice(0, 7);
  switch (source.kind) {
    case "reset":
      return `${source.environment} reset from ${run.head_branch}`;
    case "restore":
      return run.display_title;
    default:
      if (source.workflow.endsWith("-pull-request.yml")) {
        const pr = run.pull_requests?.[0]?.number;
        return `migrations from ${pr ? `PR #${pr}` : run.head_branch}: ${run.display_title}`;
      }
      return `migrations from ${sha} on ${run.head_branch}: ${run.display_title}`;
  }
}

/**
 * The events in one run's jobs: each job (every attempt of it — a re-run may
 * have migrated again) whose named step actually started. A step that failed
 * is still an event, since it may have got partway.
 */
export function eventsFromRun(source, run, jobs) {
  const environment = environmentOf(source, run);
  if (!environment) return [];
  return jobs.flatMap((job) => {
    const step = (job.steps ?? []).find((s) => s.name === source.step);
    if (!step?.started_at || step.conclusion === "skipped") return [];
    return [
      {
        at: utcTimestamp(step.started_at),
        environment,
        kind: source.kind,
        description: describe(source, run),
        outcome: step.conclusion ?? step.status,
        actor: run.triggering_actor?.login ?? run.actor?.login ?? "",
        url: job.html_url ?? run.html_url ?? "",
        jobId: job.id,
      },
    ];
  });
}

/** Newest first, as a list of things to undo reads. */
export function sortEvents(events) {
  return [...events].sort((a, b) => b.at.localeCompare(a.at));
}

const run = promisify(execFile);

async function gh(args) {
  const { stdout } = await run("gh", args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

async function ghLines(args) {
  return (await gh(args))
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

/** Runs `fn` over `items`, a few at a time — one request per run adds up. */
async function mapPooled(items, size, fn) {
  const results = [];
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function collectEvents(environment, since) {
  const sources = SOURCES.filter((s) => s.environment === environment || s.environment === "from-title");
  const runs = (
    await Promise.all(
      sources.map(async (source) => {
        const found = await ghLines([
          "api",
          "--paginate",
          "-X",
          "GET",
          `repos/{owner}/{repo}/actions/workflows/${source.workflow}/runs`,
          "-f",
          `created=>=${since}`,
          "-f",
          "per_page=100",
          "--jq",
          ".workflow_runs[] | @json",
        ]);
        return found
          .filter((r) => environmentOf(source, r) === environment)
          .filter((r) => r.status !== "queued" && r.status !== "waiting" && r.status !== "pending")
          .map((r) => ({ source, run: r }));
      }),
    )
  ).flat();

  const events = await mapPooled(runs, 6, async ({ source, run: r }) => {
    const jobs = await ghLines([
      "api",
      `repos/{owner}/{repo}/actions/runs/${r.id}/jobs?filter=all&per_page=100`,
      "--jq",
      ".jobs[] | @json",
    ]);
    const found = eventsFromRun(source, r, jobs);
    if (source.kind !== "migrations") return found;
    const kept = [];
    for (const event of found) {
      const log = await gh(["api", `repos/{owner}/{repo}/actions/jobs/${event.jobId}/logs`]).catch(
        () => null,
      );
      // A log that has expired or can't be read is kept: better a listed
      // no-op than a hidden migration.
      if (log === null || !appliedNothing(log)) kept.push(event);
    }
    return kept;
  });

  return sortEvents(events.flat());
}

function parseArgs(argv) {
  const args = { env: "preview", days: 30, list: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--env") args.env = argv[++i];
    else if (arg === "--days") args.days = Number(argv[++i]);
    else if (arg === "--list") args.list = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!ENVIRONMENTS.includes(args.env)) {
    throw new Error(`--env must be one of ${ENVIRONMENTS.join(", ")}`);
  }
  // Time Travel reaches back 30 days at most; an older event would only be
  // offered to fail.
  if (!Number.isInteger(args.days) || args.days < 1 || args.days > 30) {
    throw new Error("--days must be a whole number from 1 to 30");
  }
  return args;
}

function printEvents(events) {
  events.forEach((event, i) => {
    const outcome = event.outcome === "success" ? "" : `  [${event.outcome}]`;
    console.log(
      `${String(i + 1).padStart(3)}  ${event.at}  ${event.kind.padEnd(10)}  ${event.description}${outcome}`,
    );
    console.log(`     ${"".padEnd(20)}  ${"".padEnd(10)}  by ${event.actor} · ${event.url}`);
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const since = new Date(Date.now() - args.days * 86_400_000).toISOString().slice(0, 10);

  console.log(`Database events on ${args.env} since ${since}…\n`);
  const events = await collectEvents(args.env, since);
  if (events.length === 0) {
    console.log("None.");
    return;
  }
  printEvents(events);
  if (args.list) return;

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (
      await rl.question("\nRestore to just before which event? (number, or Enter to stop) ")
    ).trim();
    if (answer === "") return;
    const index = Number(answer) - 1;
    const event = events[index];
    if (!event) throw new Error(`No event ${answer}.`);

    console.log(`\nThis rewinds the ${args.env} database to ${event.at}, the moment before:`);
    console.log(`  ${event.description}`);
    if (index > 0) {
      console.log(`Everything after it is discarded, including the ${index} later event(s) above it.`);
    }
    if (args.env === "preview") {
      console.log("Every branch's preview shares this database.");
    } else {
      console.log("The Worker is not rolled back: deploy matching code if the schema moves backwards.");
    }
    const confirm = (await rl.question(`Type "${args.env}" to dispatch the restore: `)).trim();
    if (confirm !== args.env) {
      console.log("Not confirmed; nothing was dispatched.");
      return;
    }

    await gh([
      "workflow",
      "run",
      RESTORE_WORKFLOW,
      "-f",
      `environment=${args.env}`,
      "-f",
      `timestamp=${event.at}`,
      "-f",
      `confirm=${confirm}`,
    ]);
    console.log(`\nDispatched. Follow it with: gh run list --workflow ${RESTORE_WORKFLOW} --limit 1`);
  } finally {
    rl.close();
  }
}

if (import.meta.filename === process.argv[1]) {
  main().catch((error) => {
    console.error(error.stderr?.trim() || error.message);
    process.exitCode = 1;
  });
}
