import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SOURCES,
  appliedNothing,
  environmentOf,
  eventsFromRun,
  sortEvents,
  utcTimestamp,
} from "../scripts/db-events.mjs";

/** The repository root's: GitHub reads workflows from there only. */
const WORKFLOWS = new URL("../../../.github/workflows/", import.meta.url);

const source = (workflow) => SOURCES.find((s) => s.workflow === workflow);

function job(steps, id = 1) {
  return { id, html_url: `https://github.com/o/r/actions/runs/9/job/${id}`, steps };
}

const PR_RUN = {
  id: 9,
  display_title: "Show chapter links",
  head_branch: "chapter-links",
  head_sha: "d0906081dacf",
  pull_requests: [{ number: 40 }],
  actor: { login: "adam" },
};

describe("which steps are database events", () => {
  /*
   * The script finds an event by the step's name, so a step renamed in a
   * workflow silently drops out of the list — and with it the way back from
   * whatever it did. Hold every source to the workflow it names.
   */
  it("names steps that exist in the workflows they name", () => {
    // A step in a reusable workflow the named one calls counts: the deploys
    // migrate inside _database-deploy.yml, and the API reports its steps as theirs.
    const withCalled = (workflow) => {
      const yaml = readFileSync(new URL(workflow, WORKFLOWS), "utf8");
      const called = [...yaml.matchAll(/uses: \.\/\.github\/workflows\/(\S+\.yml)/g)].map((m) => m[1]);
      return [yaml, ...called.map(withCalled)].join("\n");
    };
    for (const { workflow, step } of SOURCES) {
      assert.ok(withCalled(workflow).includes(`- name: ${step}\n`), `${workflow}: ${step}`);
    }
  });

  it("takes the moment the step started, in UTC", () => {
    const [event] = eventsFromRun(source("chapters-pull-request.yml"), PR_RUN, [
      job([
        {
          name: "Build for preview",
          status: "completed",
          conclusion: "success",
          started_at: "2026-10-08T21:00:00-04:00",
        },
        {
          name: "Apply D1 migrations",
          status: "completed",
          conclusion: "success",
          started_at: "2026-10-08T21:01:05-04:00",
        },
      ]),
    ]);
    assert.partialDeepStrictEqual(event, {
      at: "2026-10-09T01:01:05Z",
      environment: "preview",
      kind: "migrations",
      description: "migrations from PR #40: Show chapter links",
      actor: "adam",
    });
  });

  it("names the pull request behind any project's preview migrations", () => {
    const [event] = eventsFromRun(source("website-pull-request.yml"), PR_RUN, [
      job([
        {
          name: "Apply D1 migrations",
          status: "completed",
          conclusion: "success",
          started_at: "2026-10-09T01:00:00Z",
        },
      ]),
    ]);
    assert.equal(event.description, "migrations from PR #40: Show chapter links");
  });

  it("names the environment a reset emptied", () => {
    const drop = {
      name: "Drop every table",
      status: "completed",
      conclusion: "success",
      started_at: "2026-10-09T01:00:00Z",
    };
    for (const environment of ["preview", "staging"]) {
      const workflow = environment === "preview" ? "reset-preview-data.yml" : "reset-staging.yml";
      const [event] = eventsFromRun(source(workflow), { id: 9, head_branch: "main" }, [job([drop])]);
      assert.partialDeepStrictEqual(event, {
        environment,
        kind: "reset",
        description: `${environment} reset from main`,
      });
    }
  });

  it("keeps a failed step, which may have got partway, and drops one that never ran", () => {
    const failed = eventsFromRun(source("chapters-pull-request.yml"), PR_RUN, [
      job([
        {
          name: "Apply D1 migrations",
          status: "completed",
          conclusion: "failure",
          started_at: "2026-10-09T01:00:00Z",
        },
      ]),
    ]);
    assert.deepEqual(
      failed.map((e) => e.outcome),
      ["failure"],
    );

    for (const step of [
      {
        name: "Apply D1 migrations",
        status: "completed",
        conclusion: "skipped",
        started_at: "2026-10-09T01:00:00Z",
      },
      { name: "Apply D1 migrations", status: "queued", conclusion: null, started_at: null },
    ]) {
      assert.deepEqual(eventsFromRun(source("chapters-pull-request.yml"), PR_RUN, [job([step])]), []);
    }
  });

  it("lists every attempt of a re-run job", () => {
    const step = { name: "Apply D1 migrations", status: "completed", conclusion: "success" };
    const events = eventsFromRun(source("chapters-pull-request.yml"), PR_RUN, [
      job([{ ...step, started_at: "2026-10-09T01:00:00Z" }], 1),
      job([{ ...step, started_at: "2026-10-09T02:00:00Z" }], 2),
    ]);
    assert.deepEqual(
      events.map((e) => e.at),
      ["2026-10-09T01:00:00Z", "2026-10-09T02:00:00Z"],
    );
  });
});

describe("a restore's environment", () => {
  const restore = source("database-restore.yml");

  it("is read from the run's title, the only place a dispatched run keeps it", () => {
    assert.equal(
      environmentOf(restore, { id: 1, display_title: "Restore staging to 2026-10-09T01:00:00Z" }),
      "staging",
    );
  });

  it("is unknown, and the run unlisted, when the title doesn't say", () => {
    assert.equal(environmentOf(restore, { id: 1, display_title: "Restore moon to now" }), null);
    assert.deepEqual(
      eventsFromRun(restore, { id: 1, display_title: "Something else" }, [
        job([
          {
            name: "Restore the database",
            status: "completed",
            conclusion: "success",
            started_at: "2026-10-09T01:00:00Z",
          },
        ]),
      ]),
      [],
    );
  });

  it("matches the run-name database-restore.yml gives itself", () => {
    const yaml = readFileSync(new URL("database-restore.yml", WORKFLOWS), "utf8");
    assert.ok(yaml.includes("run-name: Restore ${{ inputs.environment }} to ${{ inputs.timestamp }}\n"));
  });
});

describe("helpers", () => {
  it("writes timestamps the restore workflow accepts", () => {
    assert.equal(utcTimestamp("2026-10-08T21:01:05.000-04:00"), "2026-10-09T01:01:05Z");
    assert.equal(utcTimestamp("2026-10-09T01:01:05.250Z"), "2026-10-09T01:01:05.250Z");
  });

  it("recognizes wrangler's message for a migration run that changed nothing", () => {
    assert.equal(appliedNothing("2026-10-09T01:01:09Z ✅ No migrations to apply!"), true);
    assert.equal(appliedNothing("2026-10-09T01:01:09Z 🌀 Executing on remote database DB"), false);
  });

  it("puts the newest event first", () => {
    const at = (t) => ({ at: t });
    assert.deepEqual(sortEvents([at("2026-10-01T00:00:00Z"), at("2026-10-09T00:00:00Z")]), [
      at("2026-10-09T00:00:00Z"),
      at("2026-10-01T00:00:00Z"),
    ]);
  });
});
