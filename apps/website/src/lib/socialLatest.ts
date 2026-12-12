// The latest thing each of the organization's channels posted, for the subscribe page, read
// from the channels' own public feeds, none of which needs a key. Each read is kept a day in
// Cloudflare's cache, so the page asks a channel at most about once a day, and a channel
// that's slow or down is simply left out: its card shows its link as before.

import type { SocialKind } from "@sortitionusa/astro/organization/socials";

export interface Latest {
  title: string;
  href: string;
  date: Date;
}

const BLUESKY_HANDLE = "sortitionusa.bsky.social";
const YOUTUBE_CHANNEL = "UCpuxfvYRN_a9VGpSE30JgSA";
const SUBSTACK = "https://sortitionusa.substack.com";

const DAY = 24 * 60 * 60;

async function read(url: string): Promise<Response> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(3000),
    cf: { cacheTtl: DAY, cacheEverything: true },
  } as RequestInit);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

// The text of an XML element, its CDATA unwrapped and its character references read.
function text(xml: string, pattern: RegExp): string | undefined {
  const found = pattern.exec(xml)?.[1]?.trim();
  if (found === undefined) return undefined;
  return found
    .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

// A link out of a feed, kept only if it goes where the channel lives, so a feed can't put
// any other kind of link on the page.
const within = (href: string | undefined, origin: string) =>
  href?.startsWith(`${origin}/`) ? href : undefined;

// A post's opening, cut at a word near `length`, as its title.
function opening(post: string, length = 100): string {
  const line = post.replace(/\s+/g, " ").trim();
  if (line.length <= length) return line;
  return `${line.slice(0, line.lastIndexOf(" ", length))}…`;
}

// The account's own latest post, not a repost of someone else's.
async function bluesky(): Promise<Latest | undefined> {
  const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${BLUESKY_HANDLE}&limit=50&filter=posts_no_replies`;
  const { feed } = (await (await read(url)).json()) as {
    feed: { reason?: unknown; post: { uri: string; record: { text?: string; createdAt: string } } }[];
  };
  const own = feed.find((item) => !item.reason && item.post.record.text);
  if (!own) return undefined;
  const key = own.post.uri.split("/").pop();
  return {
    title: opening(own.post.record.text!),
    href: `https://bsky.app/profile/${BLUESKY_HANDLE}/post/${key}`,
    date: new Date(own.post.record.createdAt),
  };
}

async function youtube(): Promise<Latest | undefined> {
  const xml = await (
    await read(`https://www.youtube.com/feeds/videos.xml?channel_id=${YOUTUBE_CHANNEL}`)
  ).text();
  const entry = /<entry>([\s\S]*?)<\/entry>/.exec(xml)?.[1];
  if (!entry) return undefined;
  const title = text(entry, /<title>([\s\S]*?)<\/title>/);
  const href = within(text(entry, /<link rel="alternate" href="([^"]+)"/), "https://www.youtube.com");
  const date = text(entry, /<published>([^<]+)<\/published>/);
  return title && href && date ? { title, href, date: new Date(date) } : undefined;
}

async function substack(): Promise<Latest | undefined> {
  const xml = await (await read(`${SUBSTACK}/feed`)).text();
  const item = /<item>([\s\S]*?)<\/item>/.exec(xml)?.[1];
  if (!item) return undefined;
  const title = text(item, /<title>([\s\S]*?)<\/title>/);
  const href = within(text(item, /<link>([\s\S]*?)<\/link>/), SUBSTACK);
  const date = text(item, /<pubDate>([^<]+)<\/pubDate>/);
  return title && href && date ? { title, href, date: new Date(date) } : undefined;
}

// Each feed, by the kind of channel it is (organization/socials.ts), with the addresses of the
// account it reads, as host and path: the global admin can point a channel elsewhere, and a
// post from this account under someone else's link would be wrong.
const readers: Partial<Record<SocialKind, { accounts: string[]; read: () => Promise<Latest | undefined> }>> =
  {
    bluesky: { accounts: [`bsky.app/profile/${BLUESKY_HANDLE}`], read: bluesky },
    youtube: {
      accounts: ["youtube.com/@sortitionusa", `youtube.com/channel/${YOUTUBE_CHANNEL}`],
      read: youtube,
    },
    substack: { accounts: [new URL(SUBSTACK).host], read: substack },
  };

/** Whether `href` is the account the feed for `kind` reads, however the address is spelled. */
export function readsAccount(kind: SocialKind, href: string): boolean {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return false;
  }
  const address = `${url.host.replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "")}`.toLowerCase();
  return readers[kind]?.accounts.some((account) => account.toLowerCase() === address) ?? false;
}

/**
 * The latest post of each of `socials` whose feed this can read, by kind: one whose address is
 * not that feed's account, or that can't be read, is missing.
 */
export async function latestPosts(
  socials: readonly { kind: SocialKind; href: string }[],
): Promise<Map<SocialKind, Latest>> {
  const entries = await Promise.all(
    socials.map(async ({ kind, href }) => {
      const reader = readers[kind];
      if (!reader || !readsAccount(kind, href)) return undefined;
      try {
        const latest = await reader.read();
        return latest && !Number.isNaN(latest.date.getTime()) ? ([kind, latest] as const) : undefined;
      } catch {
        return undefined;
      }
    }),
  );
  return new Map(entries.filter((entry) => entry !== undefined));
}

/** How long ago a date was, in words: "today", "yesterday", "3 days ago", "2 weeks ago". */
export function ago(date: Date, now = new Date()): string {
  const days = Math.floor((now.getTime() - date.getTime()) / (DAY * 1000));
  const words = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (days < 7) return words.format(-Math.max(days, 0), "day");
  if (days < 30) return words.format(-Math.floor(days / 7), "week");
  if (days < 365) return words.format(-Math.floor(days / 30), "month");
  return words.format(-Math.floor(days / 365), "year");
}
