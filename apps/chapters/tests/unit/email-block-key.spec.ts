import { describe, expect, it } from "vitest";
import { emailBlockKey } from "../../src/lib/accounts/blocks";

describe("what a block on an address matches", () => {
  it.each([
    ["attacker+a@gmail.com", "attacker@gmail.com"],
    ["attacker+b@gmail.com", "attacker@gmail.com"],
    ["attacker@gmail.com", "attacker@gmail.com"],
    ["Attacker+A+B@Gmail.com", "attacker@gmail.com"],
    ["  someone@example.com ", "someone@example.com"],
  ])("%s → %s", (email, key) => {
    expect(emailBlockKey(email)).toBe(key);
  });

  it("keeps the domain apart, so the same name elsewhere is someone else", () => {
    expect(emailBlockKey("attacker+a@gmail.com")).not.toBe(emailBlockKey("attacker+a@example.com"));
  });

  it("keeps a local part that is nothing but a tag, rather than blocking a bare domain", () => {
    expect(emailBlockKey("+x@example.com")).toBe("+x@example.com");
  });
});
