/**
 * Which preview, and which of its tenants, a hostname on the previews zone
 * names.
 *
 * Every tenant of every branch sits one label deep — `pr42--dc.<zone>` — so
 * that the zone's Universal SSL certificate covers all of them. Nesting a
 * branch instead (`dc.pr42.<zone>`) would put its tenants two deep, which
 * Universal SSL does not reach and no wildcard can be issued for: an advanced
 * certificate covers one level, and `*.*.<zone>` is not a certificate anyone
 * will sell you. That is the whole reason the two halves are run together into
 * one label and split back apart here.
 */

/** Longest a single DNS label may be. */
const MAX_LABEL_LENGTH = 63;

const SEPARATOR = "--";

/**
 * A branch's alias, as passed to `wrangler versions upload --preview-alias`.
 * Hyphens are allowed but never doubled, which is what makes the split below
 * unambiguous from the left while leaving a slug free to contain `--` itself
 * (SLUG_PATTERN in src/actions/globalAdmin.ts permits `new--york`).
 */
const ALIAS = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * A tenant label: a chapter slug, or the global admin subdomain. Deliberately
 * the same shape the app enforces on a slug rather than anything laxer — a
 * hostname that could not name a tenant is refused here rather than forwarded
 * to be refused there, since everything past this point costs a subrequest.
 */
const TENANT = /^[a-z][a-z0-9-]{1,30}$/;

export interface PreviewHost {
  /** The branch, as `wrangler versions upload --preview-alias` named it. */
  alias: string;
  /** The tenant the app will resolve: a chapter slug, or the global subdomain. */
  tenant: string;
}

export function parsePreviewHost(host: string, rootDomain: string): PreviewHost | null {
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  const root = rootDomain.toLowerCase();

  if (!hostname.endsWith(`.${root}`)) return null;

  const label = hostname.slice(0, -(root.length + 1));
  // One label and no more. A wildcard DNS record answers for `a.b.<zone>` too,
  // and the certificate does not cover it — but the request still arrives, and
  // without this it would be forwarded to a preview under a hostname the
  // browser was warned about.
  if (label.includes(".")) return null;

  const at = label.indexOf(SEPARATOR);
  if (at <= 0) return null;

  const alias = label.slice(0, at);
  const tenant = label.slice(at + SEPARATOR.length);
  if (!ALIAS.test(alias) || !TENANT.test(tenant)) return null;

  return { alias, tenant };
}

/**
 * Where a branch's uploaded version answers, or null if the alias cannot
 * reach one.
 *
 * The alias and the Worker's name share a single DNS label, so a long branch
 * name on a long Worker name has nowhere to go. Returning null keeps that a
 * flat 404 rather than a fetch to a hostname that cannot resolve.
 */
export function previewOrigin(alias: string, workerName: string, workersSubdomain: string): string | null {
  const label = `${alias}-${workerName}`;
  if (label.length > MAX_LABEL_LENGTH) return null;
  return `https://${label}.${workersSubdomain}.workers.dev`;
}

/**
 * The tenant label the main website's preview answers as: `<alias>--www`. A
 * label no chapter can have (packages/accounts' chapters/reservedSlugs.ts),
 * as `www` is deployed, where it redirects to the website on the bare domain.
 */
export const WEBSITE_TENANT = "www";

/** The hostname the preview is being asked for, as the app should see it. */
export function previewHostname(parsed: PreviewHost, rootDomain: string): string {
  return `${parsed.alias}${SEPARATOR}${parsed.tenant}.${rootDomain.toLowerCase()}`;
}
