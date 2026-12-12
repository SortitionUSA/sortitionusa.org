import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { fakeContext, createCookieJar } from "../helpers/fakeContext";
import { POST as requestMagicLinkRoute } from "../../src/pages/api/auth/magic-link";
import { POST as verifyConfirmRoute } from "../../src/pages/api/auth/verify";
import { GET as lastTokenRoute } from "../../src/pages/api/test/last-token";
import { mockSquarespace } from "@sortitionusa/accounts/squarespace/mock";
import { squarespaceFor, syncContact } from "@sortitionusa/accounts/squarespace/contacts";
import { createUserIfNew, getUserByEmail, setUserProfile } from "@sortitionusa/accounts/db/users";
import { seedUser } from "../helpers/seed";
import { magicLinkCapture, requestMagicLink } from "@sortitionusa/accounts/auth/magicLink";

/**
 * The mailing list, against the mock Squarespace every deployment but
 * production talks to (packages/accounts' squarespace/contacts.ts).
 */
const GLOBAL = { kind: "global" as const };
const ORIGIN = "https://accounts.sortitionusa.org";
const api = squarespaceFor({ DEPLOYMENT: "local" })!;

function formRequest(path: string, fields: Record<string, string>): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    body: new URLSearchParams(fields),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}

/** Asks for a link from the sign-in form and redeems it. */
async function logIn(fields: Record<string, string>): Promise<void> {
  await requestMagicLinkRoute(
    fakeContext({
      request: formRequest("/api/auth/magic-link", fields),
      tenant: GLOBAL,
    }) as never,
  );
  await redeemLast(fields.email!);
}

/** Redeems the last link mailed to `email`, waiting for what the redemption leaves running. */
async function redeemLast(email: string): Promise<void> {
  const tokenRes = await lastTokenRoute(
    fakeContext({
      request: new Request(`${ORIGIN}/api/test/last-token?email=${email}`),
      tenant: GLOBAL,
    }) as never,
  );
  const { token } = await tokenRes.json<{ token: string }>();
  const later: Promise<unknown>[] = [];
  await verifyConfirmRoute(
    fakeContext({
      request: formRequest("/api/auth/verify", { token }),
      tenant: GLOBAL,
      cookies: createCookieJar(),
      waitUntil: (promise) => later.push(promise),
    }) as never,
  );
  await Promise.all(later);
}

/**
 * What /join does for an address nobody has proven (apps/website's src/lib/join.ts): makes the
 * account a named contact without consent, and mails a link that carries the news choice.
 */
async function joinSignedOut(email: string, news: boolean): Promise<void> {
  const user = (await createUserIfNew(env.DB, email)) ?? (await getUserByEmail(env.DB, email))!;
  await setUserProfile(env.DB, user.id, { firstName: "Lee", lastName: "Lister", displayName: "Lee Lister" });
  await syncContact(api, env.DB, user.id, false);
  await requestMagicLink(
    env.DB,
    env as never,
    {
      email,
      returnSite: "website",
      returnPath: "/join?step=welcome",
      acceptsMarketing: news,
      verifyUrlBase: `${ORIGIN}/api/auth/verify`,
    },
    { debugCapture: magicLinkCapture(env.DB, { ENABLE_TEST_HOOKS: "true" }) },
  );
}

describe("the mailing list", () => {
  beforeEach(() => mockSquarespace.reset());

  it("takes a joining member without consent, which only following the mailed link gives", async () => {
    await joinSignedOut("list@example.com", true);
    expect(mockSquarespace.contacts()).toMatchObject([
      {
        firstName: "Lee",
        lastName: "Lister",
        primaryEmail: { email: "list@example.com", acceptsMarketing: false },
      },
    ]);
    const user = await getUserByEmail(env.DB, "list@example.com");
    expect(user?.squarespace_contact_id).toBe(mockSquarespace.contacts()[0]!.id);

    await redeemLast("list@example.com");
    expect(mockSquarespace.contacts()[0]!.primaryEmail.acceptsMarketing).toBe(true);
  });

  it("asks nothing it wasn't told: no box ticked, no consent", async () => {
    await joinSignedOut("quiet@example.com", false);
    await redeemLast("quiet@example.com");
    expect(mockSquarespace.contacts()).toMatchObject([{ primaryEmail: { acceptsMarketing: false } }]);
  });

  it("never takes consent from the sign-in form, even asked", async () => {
    await joinSignedOut("asked@example.com", false);
    await logIn({ email: "asked@example.com", acceptsMarketing: "true" });
    expect(mockSquarespace.contacts()[0]!.primaryEmail.acceptsMarketing).toBe(false);
  });

  it("adopts a contact made elsewhere, giving consent but never taking it back", async () => {
    await mockSquarespace.seed("homepage@example.com");
    await joinSignedOut("homepage@example.com", true);
    await redeemLast("homepage@example.com");
    const contact = mockSquarespace.contacts()[0]!;
    expect(mockSquarespace.contacts()).toHaveLength(1);
    expect(contact.primaryEmail.acceptsMarketing).toBe(true);
    expect((await getUserByEmail(env.DB, "homepage@example.com"))?.squarespace_contact_id).toBe(contact.id);

    // Joining again without the box ticked leaves the consent alone.
    await joinSignedOut("homepage@example.com", false);
    await redeemLast("homepage@example.com");
    expect(mockSquarespace.contacts()[0]!.primaryEmail.acceptsMarketing).toBe(true);
  });

  it("makes the contact again if Squarespace lost it", async () => {
    await joinSignedOut("lost@example.com", false);
    mockSquarespace.reset();
    await syncContact(api, env.DB, (await getUserByEmail(env.DB, "lost@example.com"))!.id, false);
    expect(mockSquarespace.contacts()).toMatchObject([{ firstName: "Lee", lastName: "Lister" }]);
  });

  it("logging in adds nobody", async () => {
    await seedUser(env.DB, "returning@example.com");
    await logIn({ email: "returning@example.com" });
    expect(mockSquarespace.contacts()).toEqual([]);
  });
});
