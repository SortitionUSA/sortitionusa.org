import { deliverWithRetries, realDeliveryDeps, type DeliveryDeps } from "../http/retry";
import { getUserById, setSquarespaceContactId } from "../db/users";
import type { UserRow } from "../db/types";
import { mockSquarespace } from "./mock";

/**
 * Everyone who confirms a sign-up becomes a contact on the Squarespace site,
 * the mailing list (apps/chapters' docs/auth.md, "Signing up"): made when they confirm their
 * address, with no names yet, and named when they become a member.
 *
 * SQUARESPACE_API_KEY decides where that happens: a deployment with the
 * secret reaches Squarespace, and one without talks to the mock in ./mock.ts.
 * Production never gets the mock — a sign-up synced there would be lost with
 * nothing to say so — and without its key syncs nobody, logging why.
 */

export const SQUARESPACE_API_ORIGIN = "https://api.squarespace.com";

export interface SquarespaceEnv {
  DB: D1Database;
  DEPLOYMENT: string;
  SQUARESPACE_API_KEY?: string;
}

/** Squarespace refuses a request without one. */
const USER_AGENT = "Sortition USA";

const mockDeps: DeliveryDeps = { ...realDeliveryDeps, fetch: mockSquarespace.fetch };

export interface Api {
  deps: DeliveryDeps;
  apiKey: string;
}

/** Where a deployment's requests go, and with what key; null for production without one. */
export function squarespaceFor(env: Omit<SquarespaceEnv, "DB">): Api | null {
  if (env.SQUARESPACE_API_KEY) return { deps: realDeliveryDeps, apiKey: env.SQUARESPACE_API_KEY };
  if (env.DEPLOYMENT !== "production") return { deps: mockDeps, apiKey: "mock" };
  return null;
}

/** One request to the Contacts API; null, logged, for one that failed. */
async function call(
  api: Api,
  method: string,
  path: string,
  body: unknown,
  accepted: (status: number) => boolean = () => false,
): Promise<Response | null> {
  const delivery = await deliverWithRetries(
    `${SQUARESPACE_API_ORIGIN}${path}`,
    {
      method,
      headers: {
        authorization: `Bearer ${api.apiKey}`,
        "content-type": method === "PATCH" ? "application/merge-patch+json" : "application/json",
        "user-agent": USER_AGENT,
      },
      body: JSON.stringify(body),
    },
    api.deps,
    accepted,
  );
  if (delivery.ok) return delivery.response;
  // No address in the log: the request says what went wrong.
  console.error("A Squarespace contacts request failed", {
    method,
    path,
    status: delivery.status,
    error: delivery.error,
  });
  return null;
}

/**
 * What to change on a contact made elsewhere — the home page's form, an
 * order — or here earlier: only names we have, and consent only to give it,
 * never to take back one given there. Null for nothing to change.
 */
function patchFor(user: UserRow, acceptsMarketing: boolean): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  if (user.first_name) patch.firstName = user.first_name;
  if (user.last_name) patch.lastName = user.last_name;
  if (acceptsMarketing) patch.primaryEmail = { acceptsMarketing: true };
  return Object.keys(patch).length > 0 ? patch : null;
}

/** The id of the contact Squarespace has for `email`, if it can be found. */
async function findContactId(api: Api, email: string): Promise<string | null> {
  const response = await call(api, "POST", "/v1/contacts/query", { searchString: email });
  if (!response) return null;
  const { contacts = [] } = (await response.json()) as {
    contacts?: { id: string; primaryEmail?: { email?: string } }[];
  };
  // A search matches names too, and parts of addresses: only the address itself will do.
  return contacts.find((c) => c.primaryEmail?.email?.toLowerCase() === email.toLowerCase())?.id ?? null;
}

/**
 * Brings the user's Squarespace contact up to date with their row: made if
 * they have none, with whatever names they have — none, at sign-up — and
 * updated if they do. Never throws: it runs after the response, with nobody
 * to tell. Each call has the retries' 20 seconds, so a chain of them against
 * a failing Squarespace can outlast `waitUntil`; what is cut off is retried
 * by nothing, and the next sync picks it up.
 */
export async function syncContact(
  api: Api,
  db: D1Database,
  userId: string,
  acceptsMarketing: boolean,
): Promise<void> {
  try {
    await sync(api, db, userId, acceptsMarketing);
  } catch (error) {
    console.error("Syncing a Squarespace contact failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

async function sync(api: Api, db: D1Database, userId: string, acceptsMarketing: boolean): Promise<void> {
  // Read now rather than handed in, for the contact id a sign-up's sync may
  // have stored since.
  const user = await getUserById(db, userId);
  if (!user) return;

  if (user.squarespace_contact_id) {
    const patch = patchFor(user, acceptsMarketing);
    if (!patch) return;
    const path = `/v1/contacts/${encodeURIComponent(user.squarespace_contact_id)}`;
    const response = await call(api, "PATCH", path, patch, (status) => status === 404);
    await response?.body?.cancel();
    if (response?.status !== 404) return;
    // Deleted on Squarespace: make it again, below.
    await setSquarespaceContactId(db, user.id, null);
  }

  const created = await call(
    api,
    "POST",
    "/v1/contacts",
    {
      // Squarespace documents both as required, and takes them empty: the
      // home page's own form makes contacts from an address alone.
      firstName: user.first_name,
      lastName: user.last_name,
      locale: "en-US",
      primaryEmail: { email: user.email, acceptsMarketing },
    },
    (status) => status === 409,
  );
  if (!created) return;
  if (created.status !== 409) {
    const { contact } = (await created.json()) as { contact?: { id?: string } };
    if (contact?.id) await setSquarespaceContactId(db, user.id, contact.id);
    return;
  }
  await created.body?.cancel();

  // Already a contact — from the home page's form, say: adopt it.
  const id = await findContactId(api, user.email);
  if (!id) return;
  await setSquarespaceContactId(db, user.id, id);
  const patch = patchFor(user, acceptsMarketing);
  if (patch)
    await (await call(api, "PATCH", `/v1/contacts/${encodeURIComponent(id)}`, patch))?.body?.cancel();
}

/**
 * Syncs the user's contact after the response, so a slow or failing
 * Squarespace never holds up signing up or joining.
 */
export function syncContactLater(
  ctx: { waitUntil: (promise: Promise<unknown>) => void },
  env: SquarespaceEnv,
  userId: string,
  { acceptsMarketing = false } = {},
): void {
  const api = squarespaceFor(env);
  if (!api) {
    console.error("SQUARESPACE_API_KEY isn't set; a member wasn't synced to Squarespace");
    return;
  }
  ctx.waitUntil(syncContact(api, env.DB, userId, acceptsMarketing));
}

/**
 * Subscribes an address to the mailing list, from the main website's Subscribe page: a contact
 * made from the address alone, as Squarespace's own home-page form makes one, consenting to
 * marketing; or, for an address Squarespace already has, that contact found and given consent,
 * never anything taken from it. No account is made: subscribing isn't joining. Never throws.
 */
export async function subscribeAddress(api: Api, email: string): Promise<void> {
  try {
    const created = await call(
      api,
      "POST",
      "/v1/contacts",
      { firstName: "", lastName: "", locale: "en-US", primaryEmail: { email, acceptsMarketing: true } },
      (status) => status === 409,
    );
    if (!created) return;
    await created.body?.cancel();
    if (created.status !== 409) return;
    const id = await findContactId(api, email);
    if (!id) return;
    const path = `/v1/contacts/${encodeURIComponent(id)}`;
    await (await call(api, "PATCH", path, { primaryEmail: { acceptsMarketing: true } }))?.body?.cancel();
  } catch (error) {
    console.error("Subscribing an address on Squarespace failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** subscribeAddress after the response, as syncContactLater, so the page never waits on Squarespace. */
export function subscribeAddressLater(
  ctx: { waitUntil: (promise: Promise<unknown>) => void },
  env: Omit<SquarespaceEnv, "DB">,
  email: string,
): void {
  const api = squarespaceFor(env);
  if (!api) {
    console.error("SQUARESPACE_API_KEY isn't set; a subscriber wasn't added to Squarespace");
    return;
  }
  ctx.waitUntil(subscribeAddress(api, email));
}
