import type { ChapterRow } from "../db/types";

/**
 * A chapter's links elsewhere, shown on its page.
 *
 * At most one of each kind, in the order below — that order is the order they
 * are offered on the admin page and shown on the page, whatever order they
 * were saved in. A link with no URL isn't a link: it is never stored, so
 * "shown only when set" holds by construction rather than by every reader
 * remembering to filter.
 */
export const CHAPTER_LINK_KINDS = [
  "signal",
  "whatsapp",
  "telegram",
  "facebook_group",
  "substack",
  "twitter",
  "bluesky",
  "mastodon",
  "upscrolled",
  "custom",
] as const;
export type ChapterLinkKind = (typeof CHAPTER_LINK_KINDS)[number];

export interface ChapterLinkKindInfo {
  label: string;
  /** What following it does, for its button: "Join on Signal". */
  action: string;
  placeholder: string;
}

export const CHAPTER_LINK_KIND_INFO: Record<ChapterLinkKind, ChapterLinkKindInfo> = {
  signal: { label: "Signal", action: "Join on Signal", placeholder: "https://signal.group/#CjQKIA…" },
  whatsapp: {
    label: "WhatsApp",
    action: "Join on WhatsApp",
    placeholder: "https://chat.whatsapp.com/AbCdEfGhIjKlMnOp",
  },
  telegram: { label: "Telegram", action: "Join on Telegram", placeholder: "https://t.me/yourchapter" },
  facebook_group: {
    label: "Facebook group",
    action: "Join on Facebook",
    placeholder: "https://www.facebook.com/groups/yourchapter",
  },
  substack: {
    label: "Substack",
    action: "Subscribe on Substack",
    placeholder: "https://yourchapter.substack.com",
  },
  twitter: { label: "X (Twitter)", action: "Follow on X", placeholder: "https://x.com/yourchapter" },
  bluesky: {
    label: "Bluesky",
    action: "Follow on Bluesky",
    placeholder: "https://bsky.app/profile/yourchapter.bsky.social",
  },
  mastodon: {
    label: "Mastodon",
    action: "Follow on Mastodon",
    placeholder: "https://mastodon.social/@yourchapter",
  },
  upscrolled: {
    label: "UpScrolled",
    action: "Follow on UpScrolled",
    placeholder: "https://upscrolled.com/@yourchapter",
  },
  custom: { label: "Other link", action: "Visit", placeholder: "https://example.org/your-page" },
};

export interface ChapterLink {
  kind: ChapterLinkKind;
  url: string;
  /** What a `custom` link is called on the page. Always "" for every other kind. */
  label: string;
  membersOnly: boolean;
}

export const MAX_LINK_URL_LENGTH = 2000;
export const MAX_LINK_LABEL_LENGTH = 60;

/**
 * The URL as it is to be stored, or null when it isn't one we will render.
 *
 * https and nothing else. The value becomes an `href` on a page anyone may be
 * reading, so the scheme is the whole of the safety here: a `javascript:` or
 * `data:` link stored by a chapter admin would run in every visitor's browser
 * at the chapter's origin. Plain http is refused too, since every service on
 * the list serves https and an invite link sent in the clear is an invite
 * anyone on the path can read.
 *
 * A pasted "signal.group/#…" with no scheme is given one, because that is how
 * the share sheets of half these apps copy it.
 */
export function normalizeLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.length > MAX_LINK_URL_LENGTH) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname === "" || url.username !== "" || url.password !== "") {
    return null;
  }
  return url.href;
}

function isLinkKind(value: unknown): value is ChapterLinkKind {
  return typeof value === "string" && (CHAPTER_LINK_KINDS as readonly string[]).includes(value);
}

/**
 * The links a stored document holds, in display order.
 *
 * Every entry is re-validated, not only the document's shape: this is what
 * stands between a hand-edited row and an href on the chapter's page. An entry
 * that fails is dropped rather than failing the whole list, so one bad link
 * can't take the chapter's Signal group off the page with it.
 */
export function parseChapterLinks(json: string): ChapterLink[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];

  const byKind = new Map<ChapterLinkKind, ChapterLink>();
  for (const entry of raw as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { kind, url, label, membersOnly } = entry as Record<string, unknown>;
    if (!isLinkKind(kind) || byKind.has(kind) || typeof url !== "string") continue;
    const normalized = normalizeLinkUrl(url);
    if (normalized === null) continue;
    const name = kind === "custom" && typeof label === "string" ? label.trim() : "";
    if (kind === "custom" && name === "") continue;
    byKind.set(kind, {
      kind,
      url: normalized,
      label: name.slice(0, MAX_LINK_LABEL_LENGTH),
      // Fails closed: a flag that isn't plainly `false` keeps the link
      // private, since publishing an invite link can't be taken back.
      membersOnly: membersOnly !== false,
    });
  }
  return CHAPTER_LINK_KINDS.flatMap((kind) => byKind.get(kind) ?? []);
}

export function readChapterLinks(chapter: ChapterRow): ChapterLink[] {
  return parseChapterLinks(chapter.links);
}

export function serializeChapterLinks(links: readonly ChapterLink[]): string {
  return JSON.stringify(
    links.map(({ kind, url, label, membersOnly }) => ({ kind, url, label, membersOnly })),
  );
}

/**
 * Whether two lists say the same thing. Field by field rather than by
 * serializing, for the reason sameCochair gives: this decides whether the
 * save needs `chapter.links.edit` at all.
 */
export function sameChapterLinks(
  a: readonly ChapterLink[] | undefined,
  b: readonly ChapterLink[] | undefined,
) {
  const left = a ?? [];
  const right = b ?? [];
  return (
    left.length === right.length &&
    left.every((link, i) => {
      const other = right[i]!;
      return (
        link.kind === other.kind &&
        link.url === other.url &&
        link.label === other.label &&
        link.membersOnly === other.membersOnly
      );
    })
  );
}

/** One kind's fields as the admin page submits them. */
export interface ChapterLinkSubmission {
  url: string;
  label: string;
  membersOnly: boolean;
}

export type ParsedChapterLinks = { ok: true; links: ChapterLink[] } | { ok: false; error: string };

/**
 * What the admin page's link fields ask the list to become. A blank URL
 * removes that kind; anything else must be a URL normalizeLinkUrl accepts,
 * and a custom link must say what it is.
 */
export function parseChapterLinkSubmission(
  submitted: Record<ChapterLinkKind, ChapterLinkSubmission>,
): ParsedChapterLinks {
  const links: ChapterLink[] = [];
  for (const kind of CHAPTER_LINK_KINDS) {
    const { url, label, membersOnly } = submitted[kind];
    const name = CHAPTER_LINK_KIND_INFO[kind].label;
    if (url.trim() === "") continue;
    const normalized = normalizeLinkUrl(url);
    if (normalized === null) {
      return { ok: false, error: `The ${name} link must be a web address starting with https://.` };
    }
    const trimmedLabel = kind === "custom" ? label.trim() : "";
    if (kind === "custom" && trimmedLabel === "") {
      return { ok: false, error: "Give the other link a name, so visitors know where it goes." };
    }
    links.push({ kind, url: normalized, label: trimmedLabel, membersOnly });
  }
  return { ok: true, links };
}

/**
 * The links a reader may see. A non-member gets the public ones only; there
 * is no third answer, so a reader the page can't place is a non-member.
 */
export function visibleChapterLinks(links: readonly ChapterLink[], isMember: boolean): ChapterLink[] {
  return isMember ? [...links] : links.filter((link) => !link.membersOnly);
}

/** What a link is called on the page: the service, or a custom link's own name. */
export function chapterLinkName(link: ChapterLink): string {
  return link.kind === "custom" ? link.label : CHAPTER_LINK_KIND_INFO[link.kind].label;
}
