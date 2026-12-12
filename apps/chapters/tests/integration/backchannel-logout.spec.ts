import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import {
  endClientSessions,
  revokeRoleEndingSessions,
  type LogoutScope,
} from "@sortitionusa/accounts/oidc/backchannelLogout";
import type { DeliveryDeps } from "@sortitionusa/accounts/http/retry";
import { recordOidcSignIn } from "@sortitionusa/accounts/db/oidc";
import { verifiedClaims } from "../helpers/jwt";

/**
 * Back-channel logout's delivery (packages/accounts' oidc/backchannelLogout.ts): what
 * chapters sends the wiki, to whom, and how it tries again. The wiki's end
 * is the OpenID Connect extension's, checked against the real image by hand.
 */

const ISSUER = "https://chapters.example";
const LOGOUT_URI = `${env.WIKI_ORIGIN}/rest.php/pluggableauth/v1/logout`;

/** Answers each delivery attempt in turn, recording what was sent and how long it waited. */
function deliveries(answers: (number | "unreachable")[]) {
  const sent: { url: string; token: string }[] = [];
  const waited: number[] = [];
  const deps: DeliveryDeps = {
    fetch: async (url, init) => {
      sent.push({ url: String(url), token: new URLSearchParams(String(init?.body)).get("logout_token")! });
      const answer = answers.shift() ?? 200;
      if (answer === "unreachable") throw new TypeError("fetch failed");
      return new Response(null, { status: answer });
    },
    sleep: async (ms) => void waited.push(ms),
  };
  return { deps, sent, waited };
}

async function wikiUser(email: string) {
  const user = await seedUser(env.DB, email);
  await recordOidcSignIn(env.DB, user.id, "wiki");
  return user;
}

describe("back-channel logout", () => {
  it("posts the wiki a logout token naming the person", async () => {
    const user = await wikiUser("bcl-token@example.com");
    const { deps, sent } = deliveries([200]);
    await endClientSessions(env, ISSUER, [user.id], deps);

    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe(LOGOUT_URI);
    const token = await verifiedClaims(sent[0]!.token, env.WIKI_OIDC_CLIENT_SECRET!, "logout+jwt");
    expect(token).toMatchObject({
      iss: ISSUER,
      aud: "wiki",
      sub: user.id,
      events: { "http://schemas.openid.net/event/backchannel-logout": {} },
    });
    expect(token).not.toHaveProperty("nonce");
  });

  it("sends nothing for someone who has never signed in to the wiki", async () => {
    const stranger = await seedUser(env.DB, "bcl-stranger@example.com");
    const { deps, sent } = deliveries([]);
    await endClientSessions(env, ISSUER, [stranger.id], deps);
    expect(sent).toEqual([]);
  });

  it("tries again when the wiki can't be reached or fails, waiting longer each time", async () => {
    const user = await wikiUser("bcl-retry@example.com");
    const { deps, sent, waited } = deliveries(["unreachable", 503, 200]);
    await endClientSessions(env, ISSUER, [user.id], deps);
    expect(sent).toHaveLength(3);
    expect(waited).toEqual([1_000, 4_000]);
  });

  it("gives up after three attempts, without throwing, and logs why", async () => {
    const user = await wikiUser("bcl-give-up@example.com");
    const { deps, sent } = deliveries(["unreachable", "unreachable", "unreachable", "unreachable"]);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(endClientSessions(env, ISSUER, [user.id], deps)).resolves.toBeUndefined();
      expect(sent).toHaveLength(3);
      expect(logged).toHaveBeenCalledWith("Back-channel logout to wiki failed", {
        userId: user.id,
        status: null,
        error: "fetch failed",
      });
    } finally {
      logged.mockRestore();
    }
  });

  it("asks again after a refusal that says to: a timeout, or too many at once", async () => {
    const user = await wikiUser("bcl-busy@example.com");
    const { deps, sent } = deliveries([429, 408, 200]);
    await endClientSessions(env, ISSUER, [user.id], deps);
    expect(sent).toHaveLength(3);
  });

  it("doesn't ask again when the wiki refuses the token", async () => {
    const user = await wikiUser("bcl-refused@example.com");
    const { deps, sent } = deliveries([400]);
    await endClientSessions(env, ISSUER, [user.id], deps);
    expect(sent).toHaveLength(1);
  });

  it("sends nothing where there is no wiki", async () => {
    const user = await wikiUser("bcl-no-wiki@example.com");
    const { deps, sent } = deliveries([]);
    await endClientSessions({ DB: env.DB }, ISSUER, [user.id], deps);
    expect(sent).toEqual([]);
  });
});

describe("revoking a role", () => {
  function scope() {
    const scheduled: Promise<unknown>[] = [];
    const value: LogoutScope = { env, issuer: ISSUER, waitUntil: (promise) => void scheduled.push(promise) };
    return { value, scheduled };
  }

  it("ends their wiki sessions when it takes a wiki group away", async () => {
    const admin = await seedUser(env.DB, "bcl-revoke-admin@example.com");
    await seedRole(env.DB, admin.id, null, "admin");
    const { value, scheduled } = scope();

    await revokeRoleEndingSessions(value, admin.id, null, "admin");

    expect(scheduled).toHaveLength(1);
    await Promise.all(scheduled);
  });

  it("leaves them signed in to the wiki when it takes away only a chapter role", async () => {
    const chapter = await seedChapter(env.DB, { slug: "bcl-dc", displayName: "DC" });
    const user = await seedUser(env.DB, "bcl-revoke-chapter@example.com");
    await seedRole(env.DB, user.id, chapter.id, "admin");
    const { value, scheduled } = scope();

    await revokeRoleEndingSessions(value, user.id, chapter.id, "admin");

    expect(scheduled).toEqual([]);
  });
});
