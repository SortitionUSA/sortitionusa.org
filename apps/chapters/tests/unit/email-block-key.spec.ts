import { describe, expect, it } from "vitest";
import { emailBlockAddresses, emailBlockKey } from "@sortitionusa/accounts/accounts/blocks";

describe("what a block on an address matches", () => {
  it.each([
    ["attacker+a@gmail.com", "attacker@gmail.com"],
    ["attacker+b@gmail.com", "attacker@gmail.com"],
    ["attacker@gmail.com", "attacker@gmail.com"],
    ["Attacker+A+B@Gmail.com", "attacker@gmail.com"],
    ["  someone@example.com ", "someone@example.com"],
    ["attacker@googlemail.com", "attacker@gmail.com"],
    ["Attacker+c@GoogleMail.com", "attacker@gmail.com"],
  ])("%s → %s", (email, key) => {
    expect(emailBlockKey(email)).toBe(key);
  });

  it("keeps the domain apart, so the same name elsewhere is someone else", () => {
    expect(emailBlockKey("attacker+a@gmail.com")).not.toBe(emailBlockKey("attacker+a@example.com"));
  });

  it("names every untagged address a key stands for", () => {
    expect(emailBlockAddresses("attacker@gmail.com")).toEqual([
      "attacker@gmail.com",
      "attacker@googlemail.com",
    ]);
    expect(emailBlockAddresses("attacker@example.com")).toEqual(["attacker@example.com"]);
  });

  it("keeps a local part that is nothing but a tag, rather than blocking a bare domain", () => {
    expect(emailBlockKey("+x@example.com")).toBe("+x@example.com");
  });
});
