import { normalizeLinkUrl } from "@sortitionusa/accounts/chapters/links";
import { isHttpsUrl } from "@sortitionusa/astro/organization/socials";

// The links on the members' resources page, which the global admin edits on /admin/resources:
// each under a section, in the order saved.

export interface Resource {
  section: string;
  title: string;
  url: string;
}

/** The resources under each section, in the order the sections first appear. */
export interface ResourceSection {
  title: string;
  resources: { title: string; url: string }[];
}

/**
 * Every resource, in order. A stored URL is checked again, as a chapter's are: this is what stands
 * between a hand-edited row and a link on the members' page. One that fails is left out.
 */
export async function listResources(db: D1Database): Promise<Resource[]> {
  const { results } = await db
    .prepare("SELECT section, title, url FROM organization_resources ORDER BY position")
    .all<Resource>();
  return results.filter((resource) => isHttpsUrl(resource.url));
}

export function sectionsOf(resources: readonly Resource[]): ResourceSection[] {
  const sections: ResourceSection[] = [];
  for (const { section, title, url } of resources) {
    let group = sections.find((candidate) => candidate.title === section);
    if (!group) sections.push((group = { title: section, resources: [] }));
    group.resources.push({ title, url });
  }
  return sections;
}

export const MAX_RESOURCES = 100;
export const MAX_RESOURCE_SECTION_LENGTH = 80;
export const MAX_RESOURCE_TITLE_LENGTH = 200;
/** The rows the admin form may post: every resource there can be, and the empty rows after them. */
export const BLANK_RESOURCE_ROWS = 3;
export const MAX_RESOURCE_ROWS = MAX_RESOURCES + BLANK_RESOURCE_ROWS;

export type ParsedResources = { ok: true; resources: Resource[] } | { ok: false; error: string };

/**
 * What the admin form's rows ask the list to become: three columns as parallel lists, a row
 * with none of them filled left empty, or cleared to remove it.
 */
export function parseResourceSubmission(submitted: {
  section: readonly string[];
  title: readonly string[];
  url: readonly string[];
}): ParsedResources {
  const resources: Resource[] = [];
  const rows = Math.max(submitted.section.length, submitted.title.length, submitted.url.length);
  for (let i = 0; i < rows; i++) {
    const section = (submitted.section[i] ?? "").trim();
    const title = (submitted.title[i] ?? "").trim();
    const pasted = (submitted.url[i] ?? "").trim();
    if (!section && !title && !pasted) continue;
    if (!title) return { ok: false, error: `Give ${pasted || "each resource"} a title.` };
    if (!pasted) return { ok: false, error: `Give "${title}" a link.` };
    const url = normalizeLinkUrl(pasted);
    if (!url) return { ok: false, error: `"${title}" needs a web address starting with https://.` };
    if (!section) return { ok: false, error: `Put "${title}" in a section.` };
    if (title.length > MAX_RESOURCE_TITLE_LENGTH || section.length > MAX_RESOURCE_SECTION_LENGTH) {
      return {
        ok: false,
        error: `A title can be ${MAX_RESOURCE_TITLE_LENGTH} characters at most, and a section ${MAX_RESOURCE_SECTION_LENGTH}.`,
      };
    }
    resources.push({ section, title, url });
  }
  if (resources.length > MAX_RESOURCES) {
    return { ok: false, error: `The page can list ${MAX_RESOURCES} resources at most.` };
  }
  return { ok: true, resources };
}

/** Replaces every resource with `resources`, in order, in one batch, which D1 runs as a transaction. */
export async function saveResources(db: D1Database, resources: readonly Resource[]): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM organization_resources"),
    ...resources.map(({ section, title, url }, position) =>
      db
        .prepare(
          "INSERT INTO organization_resources (id, section, title, url, position) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(crypto.randomUUID(), section, title, url, position),
    ),
  ]);
}
