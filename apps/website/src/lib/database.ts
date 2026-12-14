import { execFile } from "node:child_process";
import { promisify } from "node:util";

// Reads the shared database when the site is built: the local one by default, or
// CLOUDFLARE_ENV's (preview, staging, production) when set.

// In the message itself, because Astro prints a build error's message and not its cause.
// With --json, wrangler reports a failure as JSON on stdout rather than on stderr.
export function wranglerFailure(error: unknown): string {
  const { stdout = "", stderr = "" } = (error ?? {}) as { stdout?: string; stderr?: string };
  try {
    const { error: failure } = JSON.parse(stdout.slice(stdout.indexOf("{"))) as {
      error: { text: string; notes?: { text: string }[] };
    };
    return [failure.text, ...(failure.notes ?? []).map((note) => note.text)].join("\n");
  } catch {
    return stderr.trim() || String(error);
  }
}

// The local copy of the shared database, which every project's dev server reads and writes:
// packages/database's (its README, "Locally").
export const LOCAL_STATE = "../../packages/database/.wrangler/state";

// Through wrangler rather than a binding: a page built ahead is built by Node, not a Worker.
// `what` names the rows in an error. LOCAL_DATABASE=true reads the local one whatever
// CLOUDFLARE_ENV says, for a build that only checks an environment's config and has no
// credentials to read its database with.
export async function readDatabase<Row>(sql: string, what: string): Promise<Row[]> {
  const environment = process.env.LOCAL_DATABASE === "true" ? undefined : process.env.CLOUDFLARE_ENV;
  const where = environment ? ["--remote", "--env", environment] : ["--local", "--persist-to", LOCAL_STATE];
  const args = ["d1", "execute", "DB", "--json", "--command", sql];
  args.push("--config", "../../packages/database/wrangler.jsonc", ...where);

  let stdout: string;
  try {
    // Wrangler reads CLOUDFLARE_ENV itself, which would turn --local into the local copy of
    // that environment's database, so a local read goes without it.
    const local = { ...process.env };
    delete local.CLOUDFLARE_ENV;
    const run = () =>
      promisify(execFile)("node_modules/.bin/wrangler", args, {
        maxBuffer: 16 * 1024 * 1024,
        env: environment ? process.env : local,
      });
    ({ stdout } = await (environment ? run() : retried(run)));
  } catch (error) {
    const hint = environment ? "" : " Has `npm run db:migrate:local` been run?";
    throw new Error(
      `Could not read ${what} from the ${environment ?? "local"} database.${hint}\n${wranglerFailure(error)}`,
      { cause: error },
    );
  }
  // Wrangler can print a banner ahead of the JSON.
  const [result] = JSON.parse(stdout.slice(stdout.indexOf("["))) as [{ results: Row[] }];
  return result.results;
}

// The local database now and then answers a read with D1's bare "internal error", which the same
// read a moment later doesn't get: in development, where every load of a page built ahead reads
// it again, that was a page failing to render once in a while. So a local read that gets it has
// two more tries, a little further apart each time, before its failure counts; any other
// failure counts at once.
async function retried<T>(run: () => Promise<T>, tries = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= tries || !/internal error/i.test(wranglerFailure(error))) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
}
