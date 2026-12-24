import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { seedChapter, seedRole, seedUser } from "../helpers/seed";
import { getUserRoles } from "@sortitionusa/accounts/db/roles";
import { fakeContext } from "../helpers/fakeContext";
import { GET as statusRoute } from "../../src/pages/api/auth/status";

function statusRequest(origin?: string): Request {
  return new Request("https://accounts.sortitionusa.org/api/auth/status", {
    headers: origin ? { Origin: origin } : {},
  });
}

interface Answer {
  signedIn: boolean;
  account?: { email: string; name: string | null; photo: string | null; opensAdmin: boolean };
  chapters?: string[];
}

async function answer(res: Response): Promise<Answer> {
  return (await res.json()) as Answer;
}

describe("the accounts host tells the website whether a browser is signed in", () => {
  it("says no when nobody is signed in", async () => {
    const res = await statusRoute(
      fakeContext({ request: statusRequest(env.WEBSITE_ORIGIN), tenant: { kind: "global" } }) as never,
    );

    expect(res.status).toBe(200);
    expect(await answer(res)).toEqual({ signedIn: false });
  });

  it("says yes, and who, when someone is: their address, public name and photo, and nothing else", async () => {
    const user = await seedUser(env.DB, "status-member@example.com");

    const res = await statusRoute(
      fakeContext({ request: statusRequest(env.WEBSITE_ORIGIN), tenant: { kind: "global" }, user }) as never,
    );

    expect(await answer(res)).toEqual({
      signedIn: true,
      account: { email: "status-member@example.com", name: null, photo: null, opensAdmin: false },
      chapters: [],
    });
  });

  it("names the chapters they're in, so the chapter map offers no Join for one of them", async () => {
    const user = await seedUser(env.DB, "status-chapters@example.com");
    const chapter = await seedChapter(env.DB, { slug: "status-in", displayName: "In" });
    await seedRole(env.DB, user.id, chapter.id, "chair");
    await seedRole(env.DB, user.id, null, "admin");

    const res = await statusRoute(
      fakeContext({
        request: statusRequest(env.WEBSITE_ORIGIN),
        tenant: { kind: "global" },
        user,
        roles: await getUserRoles(env.DB, user.id),
      }) as never,
    );

    expect((await answer(res)).chapters).toEqual([chapter.id]);
  });

  it.each(["admin", "librarian"] as const)("says a global %s may open the admin area", async (role) => {
    const user = await seedUser(env.DB, `status-global-${role}@example.com`);
    await seedRole(env.DB, user.id, null, role);

    const res = await statusRoute(
      fakeContext({
        request: statusRequest(env.WEBSITE_ORIGIN),
        tenant: { kind: "global" },
        user,
        roles: await getUserRoles(env.DB, user.id),
      }) as never,
    );

    expect((await answer(res)).account?.opensAdmin).toBe(true);
  });

  it("names a photo where the website serves it", async () => {
    const user = await seedUser(env.DB, "status-photo@example.com");
    for (const [photo_key, photo] of [
      ["users/a1b2.webp", "/photos/users/a1b2.webp"],
      ["people/dana-ruiz.png", "/people/dana-ruiz.png"],
    ] as const) {
      const res = await statusRoute(
        fakeContext({
          request: statusRequest(env.WEBSITE_ORIGIN),
          tenant: { kind: "global" },
          user: { ...user, photo_key },
        }) as never,
      );
      expect((await answer(res)).account?.photo).toBe(photo);
    }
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
