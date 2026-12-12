import { normalizeLinkUrl } from "@sortitionusa/accounts/chapters/links";
import {
  SOCIALS_QUERY,
  SOCIAL_KINDS,
  SOCIAL_KIND_INFO,
  readSocials,
  type Social,
  type SocialKind,
  type StoredSocial,
} from "@sortitionusa/astro/organization/socials";

// Sortition USA's channels elsewhere, which the global admin edits on /admin/socials: every
// page's footer and the subscribe page list them. packages/astro's organization/socials.ts says
// which channels there can be; the database says where each one is.

// The build reads them once, not once for every page it builds.
let built: Promise<StoredSocial[]> | undefined;

/**
 * The channels, read on request on a page rendered on request, and in development, where every
 * page is; when the site is built, on a page built ahead, through wrangler (./database.ts). Each
 * reader is imported only where it runs: the Worker's binding doesn't exist in the build's Node
 * prerender, nor the wrangler CLI in the Worker.
 */
export async function getSocials(prerendered: boolean): Promise<Social[]> {
  const rows =
    prerendered && !import.meta.env.DEV
      ? await (built ??= import("./database").then(({ readDatabase }) =>
          readDatabase<StoredSocial>(SOCIALS_QUERY, "the organization's socials"),
        ))
      : await (await import("./liveDatabase")).readLiveDatabase<StoredSocial>(SOCIALS_QUERY);
  return readSocials(rows);
}

/** Every channel there can be, with what is stored for it: the admin form's rows. */
export function socialRows(
  socials: readonly Social[],
): (StoredSocial & { kind: SocialKind; label: string })[] {
  return SOCIAL_KINDS.map((kind) => {
    const stored = socials.find((social) => social.kind === kind);
    return {
      kind,
      label: SOCIAL_KIND_INFO[kind].label,
      href: stored?.href ?? "",
      action: stored?.action ?? "",
      about: stored?.about ?? "",
    };
  });
}

export const MAX_SOCIAL_ACTION_LENGTH = 30;
export const MAX_SOCIAL_ABOUT_LENGTH = 300;

export type ParsedSocials = { ok: true; socials: StoredSocial[] } | { ok: false; error: string };

/**
 * What the admin form's rows ask the channels to be: one row per channel, its four fields as
 * parallel lists. A channel left without an address isn't shown, so it isn't stored.
 */
export function parseSocialSubmission(submitted: {
  kind: readonly string[];
  href: readonly string[];
  action: readonly string[];
  about: readonly string[];
}): ParsedSocials {
  const socials: StoredSocial[] = [];
  for (const [i, kind] of submitted.kind.entries()) {
    const known = SOCIAL_KINDS.find((candidate) => candidate === kind);
    if (!known) return { ok: false, error: "That channel isn't one this site knows." };
    const label = SOCIAL_KIND_INFO[known].label;
    const pasted = (submitted.href[i] ?? "").trim();
    const action = (submitted.action[i] ?? "").trim();
    const about = (submitted.about[i] ?? "").trim();
    if (!pasted) continue;
    const href = normalizeLinkUrl(pasted);
    if (!href)
      return { ok: false, error: `${label}'s address must be a web address starting with https://.` };
    if (!action) return { ok: false, error: `Say what following ${label} is called, such as Follow.` };
    if (action.length > MAX_SOCIAL_ACTION_LENGTH) {
      return {
        ok: false,
        error: `${label}'s button can say ${MAX_SOCIAL_ACTION_LENGTH} characters at most.`,
      };
    }
    if (about.length > MAX_SOCIAL_ABOUT_LENGTH) {
      return { ok: false, error: `What ${label} is can be ${MAX_SOCIAL_ABOUT_LENGTH} characters at most.` };
    }
    if (socials.some((social) => social.kind === known)) {
      return { ok: false, error: `${label} is listed twice.` };
    }
    socials.push({ kind: known, href, action, about });
  }
  return { ok: true, socials };
}

/** Replaces every channel with `socials`, in one batch, which D1 runs as a transaction. */
export async function saveSocials(db: D1Database, socials: readonly StoredSocial[]): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM organization_socials"),
    ...socials.map(({ kind, href, action, about }) =>
      db
        .prepare("INSERT INTO organization_socials (kind, href, action, about) VALUES (?, ?, ?, ?)")
        .bind(kind, href, action, about),
    ),
  ]);
}
