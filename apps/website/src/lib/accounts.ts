import { env } from "cloudflare:workers";
import { WEBSITE_DESTINATION } from "@sortitionusa/accounts/auth/sso";
import { ACCOUNTS_SUBDOMAIN } from "./chapters";

// What the account pages (/admin, /join) need to know about where things are, read on request
// from the Worker's vars rather than baked in at build time (./chapters.ts), since only pages
// rendered on request sign anyone in.

/** A chapter's own site. */
export function chapterOrigin(slug: string): string {
  return env.CHAPTER_ORIGIN.replace("{slug}", slug);
}

/** The accounts host (apps/chapters' global tenant), where everyone signs in. */
export function accountsOrigin(): string {
  return chapterOrigin(ACCOUNTS_SUBDOMAIN);
}

/**
 * Someone's account page, as an email links to it: the accounts host's address, which sends them
 * to this site's /account, since this site has no var naming its own origin.
 */
export function accountUrl(): string {
  return `${accountsOrigin()}/account`;
}

/**
 * Signing in, for a page here that needs someone and has nobody: the accounts host's login,
 * naming this site so a visitor already signed in there is handed straight back
 * (apps/chapters' src/pages/global/login.astro). `error` says why, after a handoff that failed,
 * which also stops the accounts host handing them back into it.
 */
export function loginUrl(returnPath: string, error?: string): string {
  const params = new URLSearchParams({ ...WEBSITE_DESTINATION, return: returnPath });
  if (error) params.set("error", error);
  return `${accountsOrigin()}/login?${params}`;
}

/**
 * A CSP source covering the accounts host and the chapters: the account pages' forms answer
 * with a redirect to one (a logout to the accounts host, /join to a chapter's handoff), and
 * `form-action` applies to the whole redirect chain. Read from where a chapter is, every label
 * but its first, since a preview's chapter hosts share a prefix a wildcard can't follow.
 */
export function siblingCspSource(): string {
  const chapter = new URL(chapterOrigin("x"));
  const parent = chapter.host.slice(chapter.host.indexOf(".") + 1);
  return `${chapter.protocol}//*.${parent}`;
}
