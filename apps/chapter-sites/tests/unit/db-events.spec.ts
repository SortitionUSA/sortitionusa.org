import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  SOURCES,
  appliedNothing,
  environmentOf,
  eventsFromRun,
  sortEvents,
  utcTimestamp,
  type EventSource,
  type WorkflowJob,
  type WorkflowRun,
} from "../../scripts/db-events.mjs";

/** The repository root's, not this project's: GitHub reads workflows from there only. */
const WORKFLOWS = new URL("../../../../.github/workflows/", import.meta.url);

const source = (workflow: string) => SOURCES.find((s) => s.workflow === workflow)!;

function job(steps: WorkflowJob["steps"], id = 1): WorkflowJob {
  return { id, html_url: `https://github.com/o/r/actions/runs/9/job/${id}`, steps };
}

const PR_RUN: WorkflowRun = {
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
    // migrate inside _chapter-sites-deploy.yml, and the API reports its steps as theirs.
    const withCalled = (workflow: string): string => {
      const yaml = readFileSync(new URL(workflow, WORKFLOWS), "utf8");
      const called = [...yaml.matchAll(/uses: \.\/\.github\/workflows\/(\S+\.yml)/g)].map((m) => m[1]!);
      return [yaml, ...called.map(withCalled)].join("\n");
    };
    for (const { workflow, step } of SOURCES) {
      expect(withCalled(workflow), `${workflow}: ${step}`).toContain(`- name: ${step}\n`);
    }
  });

  it("takes the moment the step started, in UTC", () => {
    const [event] = eventsFromRun(source("chapter-sites-pull-request.yml"), PR_RUN, [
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
    expect(event).toMatchObject({
      at: "2026-10-09T01:01:05Z",
      environment: "preview",
      kind: "migrations",
      description: "migrations from PR #40: Show chapter links",
      actor: "adam",
    });
  });

  it("keeps a failed step, which may have got partway, and drops one that never ran", () => {
    const failed = eventsFromRun(source("chapter-sites-pull-request.yml"), PR_RUN, [
      job([
        {
          name: "Apply D1 migrations",
          status: "completed",
          conclusion: "failure",
          started_at: "2026-10-09T01:00:00Z",
        },
      ]),
    ]);
    expect(failed.map((e) => e.outcome)).toEqual(["failure"]);

    for (const step of [
      {
        name: "Apply D1 migrations",
        status: "completed",
        conclusion: "skipped",
        started_at: "2026-10-09T01:00:00Z",
      },
      { name: "Apply D1 migrations", status: "queued", conclusion: null, started_at: null },
    ]) {
      expect(eventsFromRun(source("chapter-sites-pull-request.yml"), PR_RUN, [job([step])])).toEqual([]);
    }
  });

  it("lists every attempt of a re-run job", () => {
    const step = { name: "Apply D1 migrations", status: "completed", conclusion: "success" };
    const events = eventsFromRun(source("chapter-sites-pull-request.yml"), PR_RUN, [
      job([{ ...step, started_at: "2026-10-09T01:00:00Z" }], 1),
      job([{ ...step, started_at: "2026-10-09T02:00:00Z" }], 2),
    ]);
    expect(events.map((e) => e.at)).toEqual(["2026-10-09T01:00:00Z", "2026-10-09T02:00:00Z"]);
  });
});

describe("a restore's environment", () => {
  const restore: EventSource = source("chapter-sites-restore-database.yml");

  it("is read from the run's title, the only place a dispatched run keeps it", () => {
    expect(environmentOf(restore, { id: 1, display_title: "Restore staging to 2026-10-09T01:00:00Z" })).toBe(
      "staging",
    );
  });

  it("is unknown, and the run unlisted, when the title doesn't say", () => {
    expect(environmentOf(restore, { id: 1, display_title: "Restore moon to now" })).toBeNull();
    expect(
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
    ).toEqual([]);
  });

  it("matches the run-name chapter-sites-restore-database.yml gives itself", () => {
    const yaml = readFileSync(new URL("chapter-sites-restore-database.yml", WORKFLOWS), "utf8");
    expect(yaml).toContain("run-name: Restore ${{ inputs.environment }} to ${{ inputs.timestamp }}\n");
  });
});

describe("helpers", () => {
  it("writes timestamps the restore workflow accepts", () => {
    expect(utcTimestamp("2026-10-08T21:01:05.000-04:00")).toBe("2026-10-09T01:01:05Z");
    expect(utcTimestamp("2026-10-09T01:01:05.250Z")).toBe("2026-10-09T01:01:05.250Z");
  });

  it("recognizes wrangler's message for a migration run that changed nothing", () => {
    expect(appliedNothing("2026-10-09T01:01:09Z ✅ No migrations to apply!")).toBe(true);
    expect(appliedNothing("2026-10-09T01:01:09Z 🌀 Executing on remote database DB")).toBe(false);
  });

  it("puts the newest event first", () => {
    const at = (t: string) => ({ at: t }) as never;
    expect(sortEvents([at("2026-10-01T00:00:00Z"), at("2026-10-09T00:00:00Z")])).toEqual([
      at("2026-10-09T00:00:00Z"),
      at("2026-10-01T00:00:00Z"),
    ]);
  });
});
