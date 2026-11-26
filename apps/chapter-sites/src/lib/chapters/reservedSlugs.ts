/**
 * Subdomains no chapter may take.
 *
 * A chapter's slug is a hostname under the organization's domain, so a slug
 * is a claim on DNS that other things want too. Each group below is a
 * different way a chapter named that would go wrong.
 */

/**
 * Names this app already gives a meaning. `www` resolves to the root
 * (src/lib/tenant/resolve.ts), which is the organization's Squarespace site
 * and the parent the chapters embed trusts (embedParentOrigins) — a chapter
 * there would be unreachable, and a record pointing it at us would hand
 * Squarespace's address to a chapter. The global host's own label is passed
 * in rather than listed, because it is configuration.
 *
 * `local` is listed because bookmarks, sent emails and pasted embed snippets
 * name it as the global host. A chapter there would receive visitors expecting
 * Sortition USA's admin site and sign-in.
 */
const APP_NAMES = ["www", "local"];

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
