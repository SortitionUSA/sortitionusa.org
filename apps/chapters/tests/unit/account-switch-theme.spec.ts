import { describe, expect, it } from "vitest";
import { accountSwitchPrompt } from "@sortitionusa/accounts/auth/accountSwitch";
import { BRAND_PALETTE, getBrandColor } from "../../src/theme/palette";
import { TOKENS } from "@sortitionusa/astro/skins/tokens";

const base = {
  tenantCspSource: "https://*.sortitionusa.org",
  action: "/api/auth/sso",
  token: "t",
  currentEmail: null,
  incomingEmail: "someone@example.com",
  cancelPath: "/",
};

// As api/auth/sso.ts resolves a chapter's key.
const body = (accentKey?: string) =>
  accountSwitchPrompt({ ...base, accent: accentKey ? getBrandColor(accentKey).hex : undefined }).text();

/**
 * This page is built outside Astro's pipeline, so it never passes through
 * BaseLayout — which is where a chapter's accent is normally applied. It has
 * to resolve the accent itself or a themed chapter shows the default blue in
 * the middle of signing in.
 */
describe("the sign-in confirmation page follows the chapter's theme", () => {
  it("uses the chapter's accent when one is given", async () => {
    // Any key that isn't the default, so passing nothing can't pass by luck.
    const accent = BRAND_PALETTE.find((c) => c.key !== "default")!;

    const html = await body(accent.key);

    expect(html).toContain(accent.hex);
    expect(html).not.toContain(TOKENS["--color-accent"]);
  });

  it("falls back to the default accent on the accounts host", async () => {
    // verify.ts renders this with no chapter to speak for.
    const html = await body();

    expect(html).toContain(TOKENS["--color-accent"]);
  });

  it("falls back rather than throwing on an accent key that isn't in the palette", async () => {
    // theme_accent_key has no CHECK constraint behind it, and this page sits
    // in the middle of a login — degrading to the default beats a 500 here.
    const html = await body("no-such-accent");

    expect(html).toContain(getBrandColor("no-such-accent").hex);
  });
});
