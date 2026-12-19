import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { websiteCors } from "../../../lib/auth/websiteCors";

/**
 * Local development only: every account in the local database, with its roles,
 * for the main website's testing banner to offer one-click logins as (login.ts).
 * Not found on any deployment but `local`, which is never deployed, and only on
 * the accounts host.
 */
export const GET: APIRoute = async ({ locals, request }) => {
  if (env.DEPLOYMENT !== "local" || locals.tenant.kind !== "global") {
    return new Response("Not found", { status: 404 });
  }
  const { results } = await env.DB.prepare(
    `SELECT users.id, COALESCE(NULLIF(users.display_name, ''), users.email) AS name,
       group_concat(user_roles.role || CASE WHEN user_roles.chapter_id IS NULL THEN '' ELSE ' of ' || chapters.slug END, ', ') AS roles
     FROM users
     LEFT JOIN user_roles ON user_roles.user_id = users.id
     LEFT JOIN chapters ON chapters.id = user_roles.chapter_id
     GROUP BY users.id ORDER BY name`,
  ).all<{ id: string; name: string; roles: string | null }>();
  return new Response(JSON.stringify(results), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      Vary: "Origin",
      ...websiteCors(locals.origins, request),
    },
  });
};
