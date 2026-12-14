import { US_STATE_CODES, USPS_CODES } from "./states";

/**
 * What a chapter's subdomain may be: a lowercase letter, then letters,
 * numbers and hyphens, 2 to 31 in all. Adding a chapter and importing one
 * both hold a slug to it. It permits `new--york`, which is why a preview's
 * prefix is configuration (apps/chapters' src/lib/tenant/resolve.ts).
 */
export const CHAPTER_SLUG_PATTERN = /^[a-z][a-z0-9-]{1,30}$/;

/**
 * Why a chapter of this scope can't have this subdomain, or null if it can.
 *
 * The USPS codes (USPS_CODES) are kept for state chapters: a state chapter's
 * subdomain is its own state's code, `ca` for California, and a local
 * chapter's is never any of them — so `ca.` is always California's chapter,
 * and a local one is told apart by a name of its own. Said in words the form
 * that refuses it can show as they are.
 */
export function locationSlugProblem(
  slug: string,
  location: { scope: "state" | "local"; stateCode: string },
): string | null {
  const normalized = slug.toLowerCase();
  if (location.scope === "state") {
    if (!US_STATE_CODES.includes(location.stateCode)) return "A state chapter needs a state.";
    const code = location.stateCode.toLowerCase();
    return normalized === code
      ? null
      : `A state chapter's subdomain is its state's two-letter USPS code: "${code}".`;
  }
  return USPS_CODES.includes(normalized.toUpperCase())
    ? `"${normalized}" is a USPS state code, and those are kept for state chapters. Give a local chapter a longer subdomain, like its city's name.`
    : null;
}

/**
 * Subdomains no chapter may take.
 *
 * A chapter's slug is a hostname under the organization's domain, so a slug
 * is a claim on DNS that other things want too. Each group below is a
 * different way a chapter named that would go wrong.
 */

/**
 * Names this app already gives a meaning. `www` resolves to the root
 * (apps/chapters' src/lib/tenant/resolve.ts), which is the organization's main website
 * (apps/website) — a chapter there would be unreachable, and a record
 * pointing it at us would hand the website's address to a chapter. In a
 * branch preview, `<alias>--www` is the website's preview, which the previews
 * router sends to the website's Worker (apps/chapters/preview/router). The accounts
 * host's own label is passed in rather than listed, because it is
 * configuration.
 *
 * `local` and `chapters` are listed because bookmarks and sent emails name
 * them for the accounts host. A chapter there would receive
 * visitors expecting Sortition USA's admin site and sign-in.
 */
const APP_NAMES = ["www", "local", "chapters"];

/**
 * Mail and its plumbing. A mail client probing `autodiscover` or
 * `autoconfig`, or a bounce routed to `send` (Resend's return-path
 * subdomain), must not find a chapter's site there — and a chapter claiming
 * the name would block the record that belongs.
 */
const MAIL_NAMES = [
  "mail",
  "email",
  "smtp",
  "imap",
  "pop",
  "pop3",
  "mx",
  "webmail",
  "autodiscover",
  "autoconfig",
  "send",
  "bounce",
  "bounces",
];

/** Name servers, file transfer and remote access, by long convention. */
const INFRASTRUCTURE_NAMES = [
  "ns",
  "ns1",
  "ns2",
  "ns3",
  "ns4",
  "ftp",
  "sftp",
  "vpn",
  "cdn",
  "static",
  "assets",
];

/**
 * Names that read as the organization speaking rather than a chapter: a
 * visitor at `admin.` or `login.` would take it for Sortition USA's own, and
 * a chapter holding one is a phishing page's best friend.
 */
const ORGANIZATION_NAMES = [
  "admin",
  "administrator",
  "api",
  "app",
  "auth",
  "login",
  "logout",
  "signin",
  "signup",
  "sso",
  "account",
  "accounts",
  "dashboard",
  "security",
  "support",
  "help",
  "status",
  "docs",
  "wiki",
  "blog",
  "news",
  "shop",
  "store",
  "donate",
  "members",
  "member",
  "national",
  "hq",
  "sortition",
];

/** Environments this domain may one day host beside production. */
const ENVIRONMENT_NAMES = ["staging", "stage", "dev", "test", "preview", "beta", "demo"];

const RESERVED = new Set([
  ...APP_NAMES,
  ...MAIL_NAMES,
  ...INFRASTRUCTURE_NAMES,
  ...ORGANIZATION_NAMES,
  ...ENVIRONMENT_NAMES,
]);

export function isReservedSlug(slug: string, globalSubdomain: string): boolean {
  const normalized = slug.toLowerCase();
  return normalized === globalSubdomain.toLowerCase() || RESERVED.has(normalized);
}
