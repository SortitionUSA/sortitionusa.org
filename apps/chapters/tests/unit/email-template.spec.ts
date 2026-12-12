import { describe, expect, it } from "vitest";
import { formatFromHeader } from "@sortitionusa/astro/email/send";
import { magicLinkEmailHtml, magicLinkEmailText } from "@sortitionusa/accounts/auth/magicLinkEmail";
import { skinNamed } from "@sortitionusa/astro/skins/index";
import { DEFAULT_SKIN, TOKENS } from "@sortitionusa/astro/skins/tokens";

const LINK = "https://accounts.sortitionusa.org/api/auth/verify?token=abc123";
const render = () => magicLinkEmailHtml({ link: LINK, purpose: "login" });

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

    // --font-body names its family double-quoted, as a stylesheet would.
    // Interpolated raw into style="..." that ends the attribute and spills
    // the rest of the declaration into the tag as bare attributes — which
    // renders as an unstyled email rather than an error anyone would notice.
    const { family } = skinNamed(DEFAULT_SKIN).skin.fonts.body;
    expect(html).not.toContain(`"${family}"`);
    expect(html).toContain(`'${family}'`);
  });

  it("shows the destination as the text of the link that points to it", () => {
    const html = render();

    // A lone "Continue" button hides where it goes: the recipient can't check
    // it, and a filter scores the mismatch as a phishing shape. Link text
    // equal to its own href is the signal that costs nothing to give.
    expect(html).toContain(`<a href="${LINK}"`);
    expect(html).toContain(`>${LINK}</a>`);
  });

  it("escapes a chapter name into the heading rather than trusting it", () => {
    const html = magicLinkEmailHtml({
      link: LINK,
      purpose: "signup",
      chapterName: '<img src=x onerror="alert(1)">',
    });

    // display_name is operator input read back out of D1, and the app-wide
    // rule is that stored content never reaches markup unescaped — an email
    // client is a weaker sandbox than the browser, not a stronger one.
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("carries a text part that stands on its own", () => {
    const text = magicLinkEmailText({ link: LINK, purpose: "login" });

    // This is the multipart/alternative half a text-only client renders, and
    // its absence is a spam signal in its own right. It has to contain the
    // URL itself: there is no button here to tell someone to click.
    expect(text).toContain(LINK);
    expect(text).not.toContain("<");
    expect(text).toContain("15 minutes");
  });

  it("says when following a login link also signs the address up for news, as /join's does", () => {
    const note = "Confirming also signs you up for news from Sortition USA by email.";
    expect(magicLinkEmailText({ link: LINK, purpose: "login", acceptsMarketing: true })).toContain(note);
    expect(magicLinkEmailText({ link: LINK, purpose: "login" })).not.toContain(note);
  });

  it("carries the chapter name into both halves", () => {
    const opts = { link: LINK, purpose: "signup" as const, chapterName: "DC Chapter" };

    expect(magicLinkEmailHtml(opts)).toContain("DC Chapter");
    expect(magicLinkEmailText(opts)).toContain("DC Chapter");
  });

  it("tells the inbox's owner that confirming subscribes them, when the form asked for news", () => {
    // Whoever ticked the box needn't own the inbox; the click is the owner's.
    const asked = { link: LINK, purpose: "signup" as const, acceptsMarketing: true };
    expect(magicLinkEmailHtml(asked)).toContain("signs you up for news");
    expect(magicLinkEmailText(asked)).toContain("signs you up for news");
    expect(magicLinkEmailText({ ...asked, acceptsMarketing: false })).not.toContain("news");
  });
});

describe("the From header", () => {
  it("quotes the display name so a parenthesised environment survives", () => {
    // RFC 5322 reads an unquoted "(staging)" as a comment, so the one word
    // distinguishing a staging login link from a production one is precisely
    // the word a strict parser drops.
    expect(formatFromHeader("Sortition USA (staging)", "no-reply@sortitionusa.dev")).toBe(
      '"Sortition USA (staging)" <no-reply@sortitionusa.dev>',
    );
  });

  it("escapes quotes and backslashes in the name", () => {
    expect(formatFromHeader('Sortition"USA\\', "no-reply@sortitionusa.org")).toBe(
      '"Sortition\\"USA\\\\" <no-reply@sortitionusa.org>',
    );
  });
});
