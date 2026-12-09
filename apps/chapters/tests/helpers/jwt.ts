import { expect } from "vitest";
import { toBase64Url } from "@sortitionusa/accounts/auth/tokens";

/** Checks an HS256 token as the wiki does — signature, algorithm and type — and returns its claims. */
export async function verifiedClaims(
  token: string,
  secret: string,
  typ: "JWT" | "logout+jwt" = "JWT",
): Promise<Record<string, unknown>> {
  const [header, payload, signature] = token.split(".");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expected = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${header}.${payload}`));
  expect(signature).toBe(toBase64Url(new Uint8Array(expected)));
  const decode = (part: string) => JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
  expect(decode(header!)).toEqual({ alg: "HS256", typ });
  return decode(payload!);
}
