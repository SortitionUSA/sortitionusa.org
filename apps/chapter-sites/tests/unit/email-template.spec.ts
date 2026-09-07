import { describe, expect, it } from "vitest";
import { magicLinkEmailHtml } from "../../src/lib/auth/email";
import { TOKENS } from "../../src/theme/tokens";

const render = () => magicLinkEmailHtml({ link: "https://local.sortitionusa.org/x", purpose: "login" });

describe("the magic-link email", () => {
  it("styles itself from the theme tokens", () => {
    const html = render();

    // The values the email had drifted to before this were #1f2933 and
    // #6b7280 — plausible greys that belong to nothing in the app. Asserting
    // on the tokens means swapping the real brand palette in updates the
    // email too, which is the whole point of the mirror.
    expect(html).toContain(TOKENS["--color-accent"]);
    expect(html).toContain(TOKENS["--color-accent-contrast"]);
    expect(html).toContain(TOKENS["--color-text-muted"]);
  });

  it("doesn't let the font stack's quotes close a style attribute", () => {
    const html = render();

    // --font-sans contains "Segoe UI" double-quoted, as a stylesheet would.
    // Interpolated raw into style="..." that ends the attribute and spills
    // the rest of the declaration into the tag as bare attributes — which
    // renders as an unstyled email rather than an error anyone would notice.
    expect(html).not.toContain('"Segoe UI"');
    expect(html).toContain("'Segoe UI'");
  });
});
