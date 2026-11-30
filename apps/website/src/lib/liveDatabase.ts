import { env } from "cloudflare:workers";

// Reads the shared database on request, through the Worker's binding: for a page rendered on
// request, which shows what the chapter sites have saved the moment they save it. A page built
// ahead reads it through ./database.ts instead.
export async function readLiveDatabase<Row>(sql: string): Promise<Row[]> {
  return (await env.DB.prepare(sql).all<Row>()).results;
}
