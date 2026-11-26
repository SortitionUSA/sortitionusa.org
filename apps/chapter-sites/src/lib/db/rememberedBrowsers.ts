import type { RememberedBrowserRow } from "./types";

export async function createRememberedBrowser(
  db: D1Database,
  hashedToken: string,
  userId: string,
): Promise<void> {
  await db
    .prepare("INSERT INTO remembered_browsers (id, user_id) VALUES (?, ?)")
    .bind(hashedToken, userId)
    .run();
}

export async function getRememberedBrowser(
  db: D1Database,
  hashedToken: string,
): Promise<RememberedBrowserRow | null> {
  const row = await db
    .prepare("SELECT * FROM remembered_browsers WHERE id = ?")
    .bind(hashedToken)
    .first<RememberedBrowserRow>();
  return row ?? null;
}

/** Called when a browser is re-remembered as someone else, so superseded rows
 * don't accumulate for a cookie value nothing will present again. */
export async function deleteRememberedBrowser(db: D1Database, hashedToken: string): Promise<void> {
  await db.prepare("DELETE FROM remembered_browsers WHERE id = ?").bind(hashedToken).run();
}
