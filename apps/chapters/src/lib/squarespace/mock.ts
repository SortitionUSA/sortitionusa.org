/**
 * A stand-in for the Squarespace Contacts API, which every deployment but
 * production talks to (contacts.ts). It answers the calls chapters makes —
 * create, search, update — refusing what the real API documents refusing
 * (developers.squarespace.com/commerce-apis/contacts): no key, no
 * User-Agent, a missing field, an address already a contact (409). Empty
 * names are taken, as contacts.ts takes the real API to. It keeps its
 * contacts in memory, per isolate, for tests to read.
 */

export interface MockContact {
  id: string;
  firstName: string;
  lastName: string;
  locale: string;
  primaryEmail: { email: string; acceptsMarketing: boolean };
}

/** A preview or staging isolate can live a while; it needn't remember everyone. */
const MAX_CONTACTS = 100;

function refusal(status: number, message: string): Response {
  return Response.json({ message }, { status });
}

const isString = (value: unknown): value is string => typeof value === "string";
const nonEmpty = (value: unknown): value is string => isString(value) && value.trim() !== "";

export function createMockSquarespace() {
  const byId = new Map<string, MockContact>();
  const byEmail = (email: string) =>
    [...byId.values()].find((c) => c.primaryEmail.email === email.toLowerCase());

  function create(body: Record<string, unknown>): Response {
    const primaryEmail = (body.primaryEmail ?? {}) as Record<string, unknown>;
    const { firstName, lastName, locale } = body;
    if (!isString(firstName) || !isString(lastName) || !nonEmpty(locale) || !nonEmpty(primaryEmail.email)) {
      return refusal(400, "firstName, lastName, locale and primaryEmail.email are required");
    }
    if (byEmail(primaryEmail.email)) return refusal(409, "A contact with this email already exists");
    const contact: MockContact = {
      id: crypto.randomUUID(),
      firstName,
      lastName,
      locale,
      primaryEmail: {
        email: primaryEmail.email.toLowerCase(),
        acceptsMarketing: primaryEmail.acceptsMarketing === true,
      },
    };
    byId.set(contact.id, contact);
    if (byId.size > MAX_CONTACTS) byId.delete(byId.keys().next().value!);
    return Response.json({ contact }, { status: 201 });
  }

  function query(body: Record<string, unknown>): Response {
    const search = isString(body.searchString) ? body.searchString.toLowerCase() : "";
    const contacts = [...byId.values()].filter((c) =>
      [c.firstName, c.lastName, c.primaryEmail.email].some((field) => field.toLowerCase().includes(search)),
    );
    return Response.json({ contacts });
  }

  function update(id: string, body: Record<string, unknown>): Response {
    const contact = byId.get(id);
    if (!contact) return refusal(404, "No such contact");
    if (isString(body.firstName)) contact.firstName = body.firstName;
    if (isString(body.lastName)) contact.lastName = body.lastName;
    const primaryEmail = body.primaryEmail as Record<string, unknown> | undefined;
    if (typeof primaryEmail?.acceptsMarketing === "boolean") {
      contact.primaryEmail.acceptsMarketing = primaryEmail.acceptsMarketing;
    }
    return Response.json({ contact });
  }

  const fetch: typeof globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    if (!/^Bearer \S+$/.test(request.headers.get("authorization") ?? "")) return refusal(401, "No API key");
    if (!request.headers.get("user-agent")) return refusal(400, "User-Agent is required");
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const path = new URL(request.url).pathname;
    if (path === "/v1/contacts" && request.method === "POST") return create(body);
    if (path === "/v1/contacts/query" && request.method === "POST") return query(body);
    const id = /^\/v1\/contacts\/([^/]+)$/.exec(path)?.[1];
    if (id && request.method === "PATCH") return update(decodeURIComponent(id), body);
    return refusal(404, "Not found");
  };

  return {
    fetch,
    contacts: (): MockContact[] => [...byId.values()],
    /** For a test: a contact made elsewhere, as the home page's form makes one. */
    seed: (email: string) =>
      create({ firstName: "", lastName: "", locale: "en-US", primaryEmail: { email } }),
    reset: () => byId.clear(),
  };
}

/** The one every non-production deployment talks to. */
export const mockSquarespace = createMockSquarespace();
