import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedUser } from "../helpers/seed";
import { fakeContext } from "../helpers/fakeContext";
import { GET as statusRoute } from "../../src/pages/api/auth/status";

function statusRequest(origin?: string): Request {
  return new Request("https://accounts.sortitionusa.org/api/auth/status", {
    headers: origin ? { Origin: origin } : {},
  });
}

async function answer(res: Response): Promise<{ signedIn: boolean }> {
  return (await res.json()) as { signedIn: boolean };
}

describe("the accounts host tells the website whether a browser is signed in", () => {
  it("says no when nobody is signed in", async () => {
    const res = await statusRoute(
      fakeContext({ request: statusRequest(env.WEBSITE_ORIGIN), tenant: { kind: "global" } }) as never,
    );

    expect(res.status).toBe(200);
    expect(await answer(res)).toEqual({ signedIn: false });
  });

  it("says yes, and nothing more, when someone is", async () => {
    const user = await seedUser(env.DB, "status-member@example.com");

    const res = await statusRoute(
      fakeContext({ request: statusRequest(env.WEBSITE_ORIGIN), tenant: { kind: "global" }, user }) as never,
    );

    const body = await answer(res);
    expect(body).toEqual({ signedIn: true });
    expect(JSON.stringify(body)).not.toContain("status-member");
  });

  it("lets the website read the answer with the cookie, and no one else", async () => {
    const website = await statusRoute(
      fakeContext({ request: statusRequest(env.WEBSITE_ORIGIN), tenant: { kind: "global" } }) as never,
    );
    expect(website.headers.get("access-control-allow-origin")).toBe(env.WEBSITE_ORIGIN);
    expect(website.headers.get("access-control-allow-credentials")).toBe("true");

    const elsewhere = await statusRoute(
      fakeContext({ request: statusRequest("https://evil.example"), tenant: { kind: "global" } }) as never,
    );
    expect(elsewhere.headers.get("access-control-allow-origin")).toBeNull();
    expect(elsewhere.headers.get("access-control-allow-credentials")).toBeNull();
  });

  it("is never cached, and varies by who asks", async () => {
    const res = await statusRoute(
      fakeContext({ request: statusRequest(env.WEBSITE_ORIGIN), tenant: { kind: "global" } }) as never,
    );
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("vary")).toContain("Origin");
  });

  it("does not answer on a chapter", async () => {
    const res = await statusRoute(
      fakeContext({
        request: new Request("https://dc.sortitionusa.org/api/auth/status"),
        tenant: { kind: "chapter", slug: "dc" } as never,
      }) as never,
    );
    expect(res.status).toBe(404);
  });
});
