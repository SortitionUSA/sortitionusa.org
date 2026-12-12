import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { fakeContext, createCookieJar } from "../helpers/fakeContext";
import { POST as requestMagicLinkRoute } from "../../src/pages/api/auth/magic-link";
import { POST as verifyConfirmRoute } from "../../src/pages/api/auth/verify";
import { GET as lastTokenRoute } from "../../src/pages/api/test/last-token";
import { mockSquarespace } from "@sortitionusa/accounts/squarespace/mock";
import { squarespaceFor, syncContact } from "@sortitionusa/accounts/squarespace/contacts";
import { getUserByEmail, setUserProfile } from "@sortitionusa/accounts/db/users";
import { magicLinkCapture, requestMagicLink } from "@sortitionusa/accounts/auth/magicLink";

/**
 * The mailing list, against the mock Squarespace every deployment but
 * production talks to (src/lib/squarespace/contacts.ts).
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

/** Asks for a link and redeems it, waiting for what the redemption leaves running. */
async function redeem(fields: Record<string, string>): Promise<void> {
  await requestMagicLinkRoute(
    fakeContext({ request: formRequest("/api/auth/magic-link", fields), tenant: GLOBAL }) as never,
  );
  await redeemLast(fields);
}

/** Redeems the last link mailed to `fields.email` for `fields.purpose`. */
async function redeemLast(fields: Record<string, string>): Promise<void> {
  const tokenRes = await lastTokenRoute(
    fakeContext({
      request: new Request(`${ORIGIN}/api/test/last-token?email=${fields.email}&purpose=${fields.purpose}`),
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

/** Becoming a member names the account; this is the sync /join leaves running. */
async function becomeMember(email: string, firstName: string, lastName: string): Promise<void> {
  const user = (await getUserByEmail(env.DB, email))!;
  await setUserProfile(env.DB, user.id, { firstName, lastName, displayName: `${firstName} ${lastName}` });
  await syncContact(api, env.DB, user.id, false);
}

describe("the mailing list", () => {
  beforeEach(() => mockSquarespace.reset());

  it("takes a confirmed address with no names, with the consent asked for, then names it on joining", async () => {
    await redeem({ email: "list@example.com", purpose: "signup", acceptsMarketing: "true" });
    expect(mockSquarespace.contacts()).toMatchObject([
      { firstName: "", lastName: "", primaryEmail: { email: "list@example.com", acceptsMarketing: true } },
    ]);
    const user = await getUserByEmail(env.DB, "list@example.com");
    expect(user?.squarespace_contact_id).toBe(mockSquarespace.contacts()[0]!.id);

    await becomeMember("list@example.com", "Lee", "Lister");
    expect(mockSquarespace.contacts()).toMatchObject([
      { firstName: "Lee", lastName: "Lister", primaryEmail: { acceptsMarketing: true } },
    ]);
  });

  it("asks nothing it wasn't told: no box ticked, no consent", async () => {
    await redeem({ email: "quiet@example.com", purpose: "signup" });
    expect(mockSquarespace.contacts()).toMatchObject([{ primaryEmail: { acceptsMarketing: false } }]);
  });

  it("adopts a contact made elsewhere, giving consent but never taking it back", async () => {
    await mockSquarespace.seed("homepage@example.com");
    await redeem({ email: "homepage@example.com", purpose: "signup", acceptsMarketing: "true" });
    const contact = mockSquarespace.contacts()[0]!;
    expect(mockSquarespace.contacts()).toHaveLength(1);
    expect(contact.primaryEmail.acceptsMarketing).toBe(true);
    expect((await getUserByEmail(env.DB, "homepage@example.com"))?.squarespace_contact_id).toBe(contact.id);

    // Signing up again without the box ticked leaves the consent alone.
    await redeem({ email: "homepage@example.com", purpose: "signup" });
    expect(mockSquarespace.contacts()[0]!.primaryEmail.acceptsMarketing).toBe(true);
  });

  it("makes the contact again if Squarespace lost it", async () => {
    await redeem({ email: "lost@example.com", purpose: "signup" });
    mockSquarespace.reset();
    await becomeMember("lost@example.com", "Lo", "St");
    expect(mockSquarespace.contacts()).toMatchObject([{ firstName: "Lo", lastName: "St" }]);
  });

  it("a login link /join mailed with news consents, and no other login does", async () => {
    await redeem({ email: "joined@example.com", purpose: "signup" });
    // The sign-in form's own links never carry it, even asked.
    await redeem({ email: "joined@example.com", purpose: "login", acceptsMarketing: "true" });
    expect(mockSquarespace.contacts()[0]!.primaryEmail.acceptsMarketing).toBe(false);

    // As /join mails it, for an address nobody has proven, with news ticked.
    await requestMagicLink(
      env.DB,
      env as never,
      {
        email: "joined@example.com",
        purpose: "login",
        chapterId: null,
        returnSite: "website",
        returnPath: "/join?step=welcome",
        acceptsMarketing: true,
        verifyUrlBase: `${ORIGIN}/api/auth/verify`,
      },
      { debugCapture: magicLinkCapture(env.DB, { ENABLE_DEV_TENANT_HEADER: "true" }, "login") },
    );
    await redeemLast({ email: "joined@example.com", purpose: "login" });
    expect(mockSquarespace.contacts()[0]!.primaryEmail.acceptsMarketing).toBe(true);
  });

  it("logging in adds nobody", async () => {
    await redeem({ email: "returning@example.com", purpose: "signup" });
    mockSquarespace.reset();
    await redeem({ email: "returning@example.com", purpose: "login" });
    expect(mockSquarespace.contacts()).toEqual([]);
  });
});
