import type { ChapterRow } from "../db/types";
import { MAX_LINK_URL_LENGTH, normalizeLinkUrl } from "./links";

/** A link a chapter keeps for its members: a shared folder, a handbook, a form. */
export interface ChapterResource {
  url: string;
  /** What it is, and what the link says. */
  description: string;
}

export const MAX_RESOURCES = 30;
export const MAX_RESOURCE_DESCRIPTION_LENGTH = 200;

/**
 * The resources a stored document holds. Each URL is checked again, as
 * parseChapterLinks does: this is what stands between a hand-edited row and
 * an href. One that fails is dropped, not the list with it.
 */
export function readChapterResources(chapter: ChapterRow): ChapterResource[] {
  let raw: unknown;
  try {
    raw = JSON.parse(chapter.resources);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return (raw as unknown[]).flatMap((entry) => {
    const { url, description } = (entry ?? {}) as Record<string, unknown>;
    if (typeof url !== "string" || typeof description !== "string") return [];
    const normalized = normalizeLinkUrl(url);
    return normalized && description.trim() ? [{ url: normalized, description: description.trim() }] : [];
  });
}

export function serializeChapterResources(resources: readonly ChapterResource[]): string {
  return JSON.stringify(resources.map(({ url, description }) => ({ url, description })));
}

/** Whether two lists say the same thing: what decides if a save needs `chapter.resources.edit`. */
export function sameChapterResources(
  a: readonly ChapterResource[] | undefined,
  b: readonly ChapterResource[] | undefined,
): boolean {
  return serializeChapterResources(a ?? []) === serializeChapterResources(b ?? []);
}

export type ParsedChapterResources =
  { ok: true; resources: ChapterResource[] } | { ok: false; error: string };

/**
 * What the admin page's rows ask the list to become. The two columns arrive
 * as parallel lists; a row with neither half is one left empty, or cleared to
 * remove it.
 */
export function parseResourceSubmission(
  urls: readonly string[],
  descriptions: readonly string[],
): ParsedChapterResources {
  const resources: ChapterResource[] = [];
  for (let i = 0; i < Math.max(urls.length, descriptions.length); i++) {
    const url = (urls[i] ?? "").trim();
    const description = (descriptions[i] ?? "").trim();
    if (!url && !description) continue;
    if (!url) return { ok: false, error: `Give "${description}" a link.` };
    const normalized = normalizeLinkUrl(url);
    if (!normalized || normalized.length > MAX_LINK_URL_LENGTH) {
      return { ok: false, error: "Each resource's link must be a web address starting with https://." };
    }
    if (!description) return { ok: false, error: `Describe ${normalized}, so members know what it is.` };
    if (description.length > MAX_RESOURCE_DESCRIPTION_LENGTH) {
      return {
        ok: false,
        error: `A resource's description can be ${MAX_RESOURCE_DESCRIPTION_LENGTH} characters at most.`,
      };
    }
    resources.push({ url: normalized, description });
  }
  if (resources.length > MAX_RESOURCES) {
    return { ok: false, error: `A chapter can list ${MAX_RESOURCES} resources at most.` };
  }
  return { ok: true, resources };
}
