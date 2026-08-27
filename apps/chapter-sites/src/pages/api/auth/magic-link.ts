import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { requestMagicLink } from "../../../lib/auth/magicLink";

export const POST: APIRoute = async ({ request, locals, url }) => {
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  const purpose = form.get("purpose") === "signup" ? "signup" : "login";
  const tenant = locals.tenant;

  if (purpose === "signup" && (tenant.kind !== "chapter" || !tenant.chapter.accepting_members)) {
    return new Response("Not found", { status: 404 });
  }

  const chapterId = purpose === "signup" && tenant.kind === "chapter" ? tenant.chapter.id : null;
  const chapterName = tenant.kind === "chapter" ? tenant.chapter.display_name : undefined;
  const db = env.DB;

  await requestMagicLink(
    db,
    env,
    {
      email,
      purpose,
      chapterId,
      chapterName,
      verifyUrlBase: new URL("/api/auth/verify", url).toString(),
    },
    {
      debugCapture:
        env.ENABLE_DEV_TENANT_HEADER === "true"
          ? async (rawToken, normalizedEmail) => {
              await db
                .prepare(
                  `INSERT INTO dev_magic_link_debug (email, purpose, raw_token)
                   VALUES (?, ?, ?)
                   ON CONFLICT(email, purpose) DO UPDATE SET raw_token = excluded.raw_token, created_at = datetime('now')`,
                )
                .bind(normalizedEmail, purpose, rawToken)
                .run();
            }
          : undefined,
    },
  );

  return new Response(null, {
    status: 302,
    headers: { Location: `/${purpose}?sent=1` },
  });
};
