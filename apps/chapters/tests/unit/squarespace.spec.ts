import { beforeEach, describe, expect, it } from "vitest";
import { createMockSquarespace, mockSquarespace } from "@sortitionusa/accounts/squarespace/mock";
import { SQUARESPACE_API_ORIGIN, squarespaceFor } from "@sortitionusa/accounts/squarespace/contacts";
import { deliverWithRetries, realDeliveryDeps, type DeliveryDeps } from "@sortitionusa/accounts/http/retry";

function call(
  method: string,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): [string, RequestInit] {
  return [
    `${SQUARESPACE_API_ORIGIN}${path}`,
    {
      method,
      headers: { authorization: "Bearer key", "user-agent": "test", ...headers },
      body: JSON.stringify(body),
    },
  ];
}

describe("the mock Squarespace", () => {
  const mock = createMockSquarespace();
  beforeEach(() => mock.reset());
  const valid = { firstName: "", lastName: "", locale: "en-US", primaryEmail: { email: "A@example.com" } };

  it("refuses what the real API refuses, and takes a contact with no names", async () => {
    expect((await mock.fetch(...call("POST", "/v1/contacts", valid, { authorization: "" }))).status).toBe(
      401,
    );
    expect((await mock.fetch(...call("POST", "/v1/contacts", { ...valid, locale: "" }))).status).toBe(400);
    expect((await mock.fetch(...call("POST", "/v1/contacts", valid))).status).toBe(201);
    expect((await mock.fetch(...call("POST", "/v1/contacts", valid))).status).toBe(409);
    expect(mock.contacts()).toMatchObject([{ firstName: "", primaryEmail: { email: "a@example.com" } }]);
  });

  it("searches, and updates only what it's sent", async () => {
    const { contact } = (await (await mock.fetch(...call("POST", "/v1/contacts", valid))).json()) as {
      contact: { id: string };
    };
    const found = (await (
      await mock.fetch(...call("POST", "/v1/contacts/query", { searchString: "a@example" }))
    ).json()) as { contacts: { id: string }[] };
    expect(found.contacts.map((c) => c.id)).toEqual([contact.id]);

    const patched = await mock.fetch(...call("PATCH", `/v1/contacts/${contact.id}`, { firstName: "Ada" }));
    expect(patched.status).toBe(200);
    expect(mock.contacts()).toMatchObject([{ firstName: "Ada", lastName: "" }]);
    expect((await mock.fetch(...call("PATCH", "/v1/contacts/nobody", {}))).status).toBe(404);
  });
});

describe("deliverWithRetries", () => {
  function scripted(statuses: (number | Error)[]) {
    const seen: number[] = [];
    const deps: DeliveryDeps = {
      fetch: async () => {
        const next = statuses.shift()!;
        seen.push(next instanceof Error ? -1 : next);
        if (next instanceof Error) throw next;
        return new Response(null, { status: next });
      },
      sleep: async () => {},
    };
    return { deps, seen };
  }

  it("hands back an answer it was told to accept", async () => {
    const { deps, seen } = scripted([409]);
    const delivery = await deliverWithRetries("https://x/", {}, deps, (s) => s === 409);
    expect(delivery.ok && delivery.response.status).toBe(409);
    expect(seen).toEqual([409]);
  });

  it("retries an outage, a timeout or a rate limit, three tries at most", async () => {
    const { deps, seen } = scripted([503, new Error("unreachable"), 429]);
    expect(await deliverWithRetries("https://x/", {}, deps)).toEqual({
      ok: false,
      status: 429,
      error: undefined,
    });
    expect(seen).toEqual([503, -1, 429]);
  });

  it("doesn't ask again after a refusal asking again won't change", async () => {
    const { deps, seen } = scripted([400, 201]);
    await deliverWithRetries("https://x/", {}, deps);
    expect(seen).toEqual([400]);
  });
});

describe("squarespaceFor", () => {
  it("reaches Squarespace from any deployment with a key", () => {
    for (const DEPLOYMENT of ["production", "preview"]) {
      const live = squarespaceFor({ DEPLOYMENT, SQUARESPACE_API_KEY: "real" });
      expect(live?.deps).toBe(realDeliveryDeps);
      expect(live?.apiKey).toBe("real");
    }
  });

  it("never sends production to the mock: without its key, it syncs nobody", () => {
    expect(squarespaceFor({ DEPLOYMENT: "production" })).toBeNull();
    expect(squarespaceFor({ DEPLOYMENT: "production", SQUARESPACE_API_KEY: "" })).toBeNull();
  });

  it("sends every other deployment without a key to the mock", () => {
    for (const DEPLOYMENT of ["staging", "Production"]) {
      const api = squarespaceFor({ DEPLOYMENT });
      expect(api?.deps.fetch).toBe(mockSquarespace.fetch);
      expect(api?.apiKey).toBe("mock");
    }
  });
});
