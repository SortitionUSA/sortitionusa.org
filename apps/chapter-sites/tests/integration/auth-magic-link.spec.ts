import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter } from "../helpers/seed";
import { fakeContext, createCookieJar } from "../helpers/fakeContext";
import { POST as requestMagicLinkRoute } from "../../src/pages/api/auth/magic-link";
import { GET as verifyRoute, POST as verifyConfirmRoute } from "../../src/pages/api/auth/verify";
import { GET as lastTokenRoute } from "../../src/pages/api/test/last-token";

function formRequest(url: string, fields: Record<string, string>): Request {
  return new Request(url, {
    method: "POST",
    body: new URLSearchParams(fields),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}

describe("magic link auth flow", () => {
  it("login is a no-op for an unknown email, signup creates a user and grants member", async () => {
    const chapter = await seedChapter(
      env.DB,
      { slug: "dc", displayName: "DC Chapter" },
      { acceptingMembers: true },
    );
    const tenant = { kind: "chapter" as const, chapter };

    const loginRes = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://dc.sortitionusa.org/api/auth/magic-link", {
          email: "ghost@example.com",
          purpose: "login",
        }),
        tenant,
      }) as never,
    );
    expect(loginRes.status).toBe(302);
    expect(loginRes.headers.get("location")).toBe("/login?sent=1");

    const missingDebug = await lastTokenRoute(
      fakeContext({
        request: new Request(
          "https://dc.sortitionusa.org/api/test/last-token?email=ghost@example.com&purpose=login",
        ),
        tenant,
      }) as never,
    );
    expect(missingDebug.status).toBe(404);

    const signupRes = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://dc.sortitionusa.org/api/auth/magic-link", {
          email: "new@example.com",
          purpose: "signup",
        }),
        tenant,
      }) as never,
    );
    expect(signupRes.status).toBe(302);
    expect(signupRes.headers.get("location")).toBe("/signup?sent=1");

    const tokenRes = await lastTokenRoute(
      fakeContext({
        request: new Request(
          "https://dc.sortitionusa.org/api/test/last-token?email=new@example.com&purpose=signup",
        ),
        tenant,
      }) as never,
    );
    expect(tokenRes.status).toBe(200);
    const { token } = await tokenRes.json<{ token: string }>();

    // A browser with no session and no history with this account confirms
    // first — see tests/integration/login-csrf.spec.ts for why.
    const cookies = createCookieJar();
    const promptRes = await verifyRoute(
      fakeContext({
        request: new Request(`https://dc.sortitionusa.org/api/auth/verify?token=${token}`),
        tenant,
        cookies,
      }) as never,
    );
    expect(promptRes.status).toBe(200);
    expect(cookies.writes.some((w) => w.name === "session")).toBe(false);

    const verifyRes = await verifyConfirmRoute(
      fakeContext({
        request: formRequest("https://dc.sortitionusa.org/api/auth/verify", { token }),
        tenant,
        cookies,
      }) as never,
    );
    expect(verifyRes.status).toBe(302);
    expect(verifyRes.headers.get("location")).toBe("/admin");
    expect(cookies.writes.some((w) => w.name === "session" && !w.deleted)).toBe(true);

    // The same token cannot be replayed.
    const replay = await verifyRoute(
      fakeContext({
        request: new Request(`https://dc.sortitionusa.org/api/auth/verify?token=${token}`),
        tenant,
      }) as never,
    );
    expect(replay.headers.get("location")).toBe("/login?error=invalid_token");
  });

  it("signup is rejected on a chapter that isn't accepting members", async () => {
    const chapter = await seedChapter(env.DB, { slug: "closed", displayName: "Closed Chapter" });

    const res = await requestMagicLinkRoute(
      fakeContext({
        request: formRequest("https://closed.sortitionusa.org/api/auth/magic-link", {
          email: "someone@example.com",
          purpose: "signup",
        }),
        tenant: { kind: "chapter", chapter },
      }) as never,
    );
    expect(res.status).toBe(404);
  });

  it("verify rejects an invalid token", async () => {
    const chapter = await seedChapter(env.DB, { slug: "dc2", displayName: "DC2" });
    const res = await verifyRoute(
      fakeContext({
        request: new Request("https://dc2.sortitionusa.org/api/auth/verify?token=not-a-real-token"),
        tenant: { kind: "chapter", chapter },
      }) as never,
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/login?error=invalid_token");
  });
});
