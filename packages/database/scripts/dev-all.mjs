// Runs chapters' and the website's dev servers together, against the one local copy of this
// database, so signing in on the accounts host signs the website and the chapters in too:
//
//   http://sortitionusa.localhost:4322            the website
//   http://accounts.sortitionusa.localhost:4321   the accounts host
//   http://<slug>.sortitionusa.localhost:4321     a chapter
//
// Run from either project, as its `npm run dev:all`, once both have run `npm install`. The
// local copy is migrated and given the people's photos first, as each project's own scripts do.
// Ctrl-C stops both servers; either one stopping stops the other.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const APPS = fileURLToPath(new URL("../../../apps/", import.meta.url));
const PROJECTS = ["chapters", "website"];

const missing = PROJECTS.filter((project) => !existsSync(`${APPS}${project}/node_modules`));
if (missing.length) {
  console.error(missing.map((project) => `Run \`npm install\` in apps/${project} first.`).join("\n"));
  process.exit(1);
}

/**
 * Runs `npm run <script>` in a project, each line of its output tagged with the project, and
 * gives its exit code once it ends.
 */
function run(project, script) {
  const child = spawn("npm", ["run", "--silent", script], {
    cwd: `${APPS}${project}`,
    // Astro's dev server moves itself into the background when it guesses an AI agent started
    // it, which would leave nothing here to stop. This is the setting that stops it guessing.
    env: { ...process.env, ASTRO_DEV_BACKGROUND: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    // Its own process group, so stopping it reaches the server npm starts, not npm alone.
    detached: true,
  });
  for (const [from, to] of [
    [child.stdout, process.stdout],
    [child.stderr, process.stderr],
  ]) {
    let partial = "";
    from.setEncoding("utf8");
    from.on("data", (chunk) => {
      const lines = (partial + chunk).split("\n");
      partial = lines.pop() ?? "";
      for (const line of lines) to.write(`[${project}] ${line}\n`);
    });
  }
  const exited = new Promise((resolve) => child.on("exit", (code) => resolve(code ?? 1)));
  running.add(child);
  exited.then(() => running.delete(child));
  return { child, exited };
}

/** Every process started here and still running, setup and servers alike. */
const running = new Set();
const stopAll = () => {
  for (const child of running) {
    try {
      process.kill(-child.pid, "SIGINT");
    } catch {
      // Already gone.
    }
  }
};
let stopped = false;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    stopped = true;
    stopAll();
  });
}

const prepared = await Promise.all(
  ["db:migrate:local", "media:seed:local"].map((script) => run("chapters", script).exited),
);
const failed = prepared.find((code) => code !== 0);
if (stopped) process.exit(0);
if (failed !== undefined) process.exit(failed);

const servers = PROJECTS.map((project) => run(project, "dev"));

console.log(`
  Website        http://sortitionusa.localhost:4322
  Accounts host  http://accounts.sortitionusa.localhost:4321
  A chapter      http://<slug>.sortitionusa.localhost:4321
`);

const code = await Promise.race(servers.map(({ exited }) => exited));
stopAll();
await Promise.all(servers.map(({ exited }) => exited));
// Stopped on purpose is a success, however the servers answered the signal.
process.exit(stopped ? 0 : code);
