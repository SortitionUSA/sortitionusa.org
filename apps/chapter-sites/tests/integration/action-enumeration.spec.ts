import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedUser } from "../helpers/seed";
import { createCookieJar, fakeContext } from "../helpers/fakeContext";
import { onRequest } from "../../src/middleware";
import { SESSION_COOKIE_NAME } from "../../src/lib/auth/session";
import { createSessionRecord } from "../../src/lib/db/sessions";
import { generateToken, hashToken } from "../../src/lib/auth/tokens";
import type { Tenant } from "../../src/lib/tenant/resolve";
import type { FakeCookieJar } from "../helpers/fakeContext";

const PLACEHOLDER: Tenant = { kind: "not_found", slug: "" };
const GLOBAL_HOST = "https://chapters.sortitionusa.org";

async function post(path: string, cookies?: FakeCookieJar) {
  let reached = false;
  const next = () => {
    reached = true;
    return Promise.resolve(new Response("served"));
  };
  const response = (await onRequest(
    fakeContext({
      request: new Request(`${GLOBAL_HOST}${path}`, { method: "POST" }),
      tenant: PLACEHOLDER,
      cookies,
    }) as never,
    next as never,
  )) as Response;
  return { response, reached };
}

async function signedInJar(email: string): Promise<FakeCookieJar> {
  const user = await seedUser(env.DB, email);
  const raw = generateToken();
  await createSessionRecord(env.DB, user.id, "chapters.sortitionusa.org", await hashToken(raw));
  return createCookieJar({ [SESSION_COOKIE_NAME]: raw });
}

/**
 * Astro validates an action's input before its handler runs, so the capability
 * check inside a handler can only ever answer after a 400 has already told an
 * anonymous caller that the action exists — and field-fuzzing then maps its
 * schema. The middleware answers first so the whole RPC surface reads as
 * absent to anyone without a session.
 */
describe("the action RPC surface is invisible to anonymous callers", () => {
  it("404s a real action, indistinguishably from one that doesn't exist", async () => {
    const real = await post("/_actions/events.create");
    const invented = await post("/_actions/nope.doesNotExist");

    expect(real.response.status).toBe(404);
    expect(invented.response.status).toBe(404);
    // Identical status *and* body: a difference in either is the oracle.
    expect(await real.response.text()).toBe(await invented.response.text());
    // Never reaching next() is the point — Astro's action route is where the
    // input parsing that leaks the schema happens.
    expect(real.reached).toBe(false);
  });

  it("404s a global-admin action for an anonymous caller", async () => {
    const { response, reached } = await post("/_actions/globalAdmin.removeChapter");

    expect(response.status).toBe(404);
    expect(reached).toBe(false);
  });

  it("lets a signed-in caller through to the action route", async () => {
    // The gate only removes the enumeration oracle. Authorization is still the
    // per-action capability check, which runs past this point.
    const cookies = await signedInJar("action-gate@example.com");

    const { reached } = await post("/_actions/events.create", cookies);

    expect(reached).toBe(true);
  });

  it("leaves ordinary POSTs alone", async () => {
    const { reached } = await post("/api/auth/magic-link");

    expect(reached).toBe(true);
  });
});
