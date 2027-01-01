import { paragraphsOf } from "./paragraphs";

// The library's items, from the `library_items` table (packages/database's migrations 0050 to 0052):
// what members suggest on /members/library/suggest, a librarian approves on /admin/library, and
// /library lists.

export const LIBRARY_KINDS = ["video", "podcast", "article", "book"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

/** How each kind is named, and what its link says it is for. In the order the library lists them. */
export const KIND_WORDS: Record<
  LibraryKind,
  { one: string; One: string; aOne: string; many: string; verb: string }
> = {
  video: { one: "video", One: "Video", aOne: "a video", many: "Videos", verb: "Watch it" },
  podcast: { one: "podcast", One: "Podcast", aOne: "a podcast", many: "Podcasts", verb: "Listen" },
  article: { one: "article", One: "Article", aOne: "an article", many: "Articles", verb: "Read it" },
  book: { one: "book", One: "Book", aOne: "a book", many: "Books", verb: "Find it" },
};

export function isLibraryKind(value: unknown): value is LibraryKind {
  return (LIBRARY_KINDS as readonly unknown[]).includes(value);
}

/** The kinds listed with an image. An article is listed as a card of its title instead. */
export const PICTURED_KINDS: readonly LibraryKind[] = ["video", "podcast", "book"];

/** The kinds that run for a time, and so are listed with their length. */
export const TIMED_KINDS: readonly LibraryKind[] = ["video", "podcast"];

/** A length as it is typed and shown: minutes and seconds (27:54), with hours before them (1:04:35). */
export const DURATION_PATTERN = /^(?:(\d{1,2}):(?=\d{2}:))?(\d{1,3}):([0-5]\d)$/;

/** The seconds in a typed length, or null for one that isn't a length. */
export function parseDuration(text: string): number | null {
  const match = DURATION_PATTERN.exec(text.trim());
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  if (hours && Number(minutes) > 59) return null;
  return Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds) || null;
}

export function formatDuration(total: number): string {
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

export const MAX_TITLE_LENGTH = 200;
export const MAX_DESCRIPTION_LENGTH = 5000;
export const MAX_LIBRARY_IMAGE_BYTES = 2 * 1024 * 1024;
/** The longest side a browser shrinks a chosen image to before it is sent (photoResize.client.ts). */
export const LIBRARY_IMAGE_EDGE = 1280;

export interface LibraryRow {
  id: string;
  kind: LibraryKind;
  title: string;
  url: string;
  description: string;
  image_key: string | null;
  duration_seconds: number | null;
}

export interface LibraryItem {
  id: string;
  kind: LibraryKind;
  title: string;
  url: string;
  description: string[];
  /** Null for an article, which has none. */
  image: string | null;
  /** How long it runs, as shown; null for a kind that doesn't, or where nobody has said. */
  duration: string | null;
  embed: Embed | null;
}

/**
 * A key the table's CHECK admits, and the only kind an upload is given: a random name under
 * library/. Nothing else in the bucket is reachable through the library's image routes.
 */
const IMAGE_KEY = /^library\/[a-z0-9][a-z0-9-]*\.[a-z]+$/;

export function isLibraryImageKey(key: string): boolean {
  return IMAGE_KEY.test(key);
}

/** A fresh key for an upload of `extension`, as storePhoto asks for one. */
export function newLibraryImageKey(extension: string): string {
  return `library/${crypto.randomUUID()}.${extension}`;
}

/** Where /library shows an approved item's image; /admin/library shows a suggestion's at `/admin` + this. */
export function libraryImagePath(key: string): string {
  return `/library/images/${key.slice("library/".length)}`;
}

/** The bucket key an image path's last segment names, or null for one no image could have. */
export function libraryImageKey(name: string | undefined): string | null {
  const key = `library/${name ?? ""}`;
  return isLibraryImageKey(key) ? key : null;
}

export function itemFromRow(row: LibraryRow): LibraryItem {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    url: row.url,
    description: paragraphsOf(row.description),
    image: row.image_key && libraryImagePath(row.image_key),
    duration: row.duration_seconds === null ? null : formatDuration(row.duration_seconds),
    embed: embedFor(row.url),
  };
}

/** The host a link goes to, as its link names it: "youtube.com", not "www.youtube.com". */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** A player for an item: a video's, drawn 16:9, or an audio player's, drawn `height` tall. */
export type Embed = { src: string; title: string } & (
  { shape: "video" } | { shape: "audio"; height: number }
);

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

function parseLink(link: string): { url: URL; host: string; path: string[] } | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  return {
    url,
    host: url.hostname.replace(/^(www|m)\./, ""),
    path: url.pathname.split("/").filter(Boolean),
  };
}

/** The YouTube or Vimeo video a link goes to, its id in the shape its service uses, or null. */
export function videoOf(link: string): { service: "youtube" | "vimeo"; id: string } | null {
  const parsed = parseLink(link);
  if (!parsed) return null;
  const { url, host, path } = parsed;
  if (host === "youtube.com" || host === "youtu.be") {
    const id =
      host === "youtu.be"
        ? path[0]
        : path[0] === "watch"
          ? url.searchParams.get("v")
          : ["embed", "shorts", "live"].includes(path[0] ?? "")
            ? path[1]
            : null;
    return id && YOUTUBE_ID.test(id) ? { service: "youtube", id } : null;
  }
  if (host === "vimeo.com" && path.length === 1 && /^\d+$/.test(path[0]!)) {
    return { service: "vimeo", id: path[0]! };
  }
  return null;
}

/**
 * The player a link can be played in, from the few services that offer one, or null. The
 * player's address is built from the pieces read out of the link, never from the link itself,
 * so nothing a member typed reaches an iframe's src but an id of the shape each service uses.
 */
export function embedFor(link: string): Embed | null {
  const video = videoOf(link);
  if (video?.service === "youtube") {
    return {
      shape: "video",
      src: `https://www.youtube-nocookie.com/embed/${video.id}`,
      title: "YouTube video player",
    };
  }
  if (video) {
    return { shape: "video", src: `https://player.vimeo.com/video/${video.id}`, title: "Vimeo video player" };
  }

  const parsed = parseLink(link);
  if (!parsed) return null;
  const { url, host, path } = parsed;

  // An episode: /<country>/podcast/<name>/id<show>?i=<episode>. The show alone has no player worth
  // showing, since it plays whatever is newest.
  if (host === "podcasts.apple.com") {
    const [country, podcast, slug, show] = path;
    const episode = url.searchParams.get("i");
    if (
      country &&
      /^[a-z]{2}$/.test(country) &&
      podcast === "podcast" &&
      slug &&
      /^[a-z0-9%-]+$/i.test(slug) &&
      show &&
      /^id\d+$/.test(show) &&
      episode &&
      /^\d+$/.test(episode)
    ) {
      return {
        shape: "audio",
        height: 175,
        src: `https://embed.podcasts.apple.com/${country}/podcast/${slug}/${show}?i=${episode}`,
        title: "Apple Podcasts player",
      };
    }
  }

  if (host === "open.spotify.com" && path[0] === "episode" && /^[A-Za-z0-9]{22}$/.test(path[1] ?? "")) {
    return {
      shape: "audio",
      height: 152,
      src: `https://open.spotify.com/embed/episode/${path[1]}`,
      title: "Spotify player",
    };
  }

  return null;
}

/** What a LibraryRow is read from. */
export const LIBRARY_COLUMNS = "id, kind, title, url, description, image_key, duration_seconds";

/**
 * An item as one value, in SQL: an edit form carries it, and saves only while the item is still
 * as the form was opened on it.
 */
export const LIBRARY_VERSION = `json_array(${LIBRARY_COLUMNS})`;

/** The id of an item's panel on /library, which a link to `#` and this opens. */
export const libraryPanelId = (id: string) => `library-${id}`;

/** Every approved item, in each kind's order. */
export const LISTED_ITEMS = `SELECT ${LIBRARY_COLUMNS} FROM library_items
  WHERE status = 'approved' ORDER BY kind, position`;

/** Each kind's items, in the library's order of kinds; a kind with none has an empty list. */
export function byKind<T extends { kind: LibraryKind }>(items: T[]): Record<LibraryKind, T[]> {
  const grouped = Object.fromEntries(LIBRARY_KINDS.map((kind) => [kind, [] as T[]])) as Record<
    LibraryKind,
    T[]
  >;
  for (const item of items) grouped[item.kind]?.push(item);
  return grouped;
}
