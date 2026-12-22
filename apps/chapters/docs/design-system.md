# Design system: what only chapters draws

The values, roles and rules every site shares are in the repository's
[design system](../../../docs/design-system.md); this covers what the chapter
sites add over them. Everything here reads the skin's tokens. The chapter
sites draw the same default skin as the main website, `DEFAULT_SKIN` in
[`packages/astro`](../../../packages/astro/src/skins/default.ts).

## Per-chapter accents

A chapter picks one key from `BRAND_PALETTE`
([`src/theme/palette.ts`](../src/theme/palette.ts),
`chapters.theme_accent_key`); everything else in the theme is the skin's. A key
names one of the skin's color groups, and `src/layouts/document.ts` repoints
the accent roles at it on `<html>`'s `style` attribute — `--color-accent` at
the group's dark shade, `--color-accent-light` at its light one,
`--color-accent-soft` at its lightest — so the accent follows whichever skin is
showing.

| Key       | Group |
| --------- | ----- |
| `default` | 1     |
| `pine`    | 2     |
| `teal`    | 3     |
| `clay`    | 4     |

A chapter sees the showing skin's name for the group, not the key; why the two
differ is in `palette.ts`. The fifth group is not offered. Every offered group
clears AA under white, and as text on its own wash, on the default skin, which
`tests/unit/theme-contrast.spec.ts` enforces. The sign-in confirmation, built
as a string, uses the default skin's literal for the chosen group; the
magic-link email always uses the default accent.

## The level badge

The chapter map is the main website's ([apps/website](../../website/)), which
colors it from its own skins. What this app keeps of the reference map's tier
scale is the level badge, in `packages/accounts/src/chapters/levels.ts` — a
record per level carrying the badge's dot and a wash/ink pair. It is the one
set of colors that isn't the skin's: it is a scale rather than a palette, and
it reaches the DOM the way the accent does, on a `style` attribute
(`levelStyle()`, the counterpart of `accentStyle()`).

The reference's own pairings are unreadable, so each level's `ink` is its fill
darkened on its own hue until it clears AA on its own wash.
`tests/unit/level-contrast.spec.ts` enforces it.

## Its own controls

`<DateField>` (`src/theme/components/DateField.astro`) is a date or time
input that flatpickr takes over on load. It wears `field.css` like every other
control — the repository's
[form controls](../../../docs/design-system.md#form-controls) — and ESLint
refuses a raw date or time input anywhere else.

### A field asked only sometimes

`<Reveal>` (`packages/astro`'s `components/Reveal.astro`, shared with the global admin) wraps a field that depends on
another answer — a repeat pattern under a repeating event, a custom address
under a custom location — and names the control it follows and the values that
make it relevant. Closed means disabled and `inert`, not merely invisible: a
form must not post an answer to a question it stopped asking, and the answer
left in a hidden field is exactly the one nobody looked at.

The markup renders open, and only the script closes anything, so a browser
running none of it gets the whole form with every field answerable.

Opening is the one motion that moves the page around it: the field fades and
scales in over `--transition-reveal` while its row grows from `0fr` to `1fr`,
so the fields below travel with it rather than jumping once it lands. Eased at
both ends because it starts and stops in view, and dropped entirely under
`prefers-reduced-motion`.

## Header and footer

A chapter's three pages — its public one, `/members` and `/settings` — share
`src/layouts/ChapterLayout.astro`, in the website's style
([`packages/astro`](../../../packages/astro/)'s `layouts/website/`) with the
header and footer a step lighter, so a chapter's site can be told from the
organization's.

Logging in and signing up are `AccountLayout.astro`: one narrow
column under a header that says only whose site it is, above an empty footer.
That is the chapter's, with its colors and favicon, when there is one in
question, and otherwise Sortition USA's.

The header (`src/theme/components/SiteHeader.astro`) leads with the chapter's
logo and its name, set large as the main site's is, as the way to its public
page, and beneath the name, small and italic, whose chapter it is. Then
Members and Settings, each only for someone its page would let in, asked as
the page asks it, and the account menu; or Log in. The footer is the
chapter's too: whose chapter it is, Subscribe, which is the
organization's newsletter, Donate, which sponsors this chapter (and is left out
for a local partner), and the chapter's own links.
