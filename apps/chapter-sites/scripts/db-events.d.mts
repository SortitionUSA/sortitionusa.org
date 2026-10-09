/** Types for ./db-events.mjs, which is plain ESM so it runs with node directly. */
export type Environment = "preview" | "staging" | "production";

export interface EventSource {
  workflow: string;
  step: string;
  kind: "migrations" | "reset" | "restore";
  environment: Environment | "from-title";
}

export interface WorkflowRun {
  id: number;
  display_title?: string;
  head_branch?: string;
  head_sha?: string;
  html_url?: string;
  status?: string;
  pull_requests?: { number: number }[];
  actor?: { login: string };
  triggering_actor?: { login: string };
}

export interface WorkflowJob {
  id: number;
  html_url?: string;
  steps?: { name: string; status: string; conclusion: string | null; started_at: string | null }[];
}

export interface DatabaseEvent {
  at: string;
  environment: Environment;
  kind: EventSource["kind"];
  description: string;
  outcome: string;
  actor: string;
  url: string | undefined;
  jobId: number;
}

export declare const ENVIRONMENTS: Environment[];
export declare const RESTORE_WORKFLOW: string;
export declare const SOURCES: EventSource[];
export declare function environmentOf(source: EventSource, run: WorkflowRun): Environment | null;
export declare function utcTimestamp(value: string): string;
export declare function appliedNothing(log: string): boolean;
export declare function eventsFromRun(
  source: EventSource,
  run: WorkflowRun,
  jobs: WorkflowJob[],
): DatabaseEvent[];
export declare function sortEvents(events: DatabaseEvent[]): DatabaseEvent[];
