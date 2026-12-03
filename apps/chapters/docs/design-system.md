# Design system: what only chapters draws

The values, roles and rules every site shares are in the repository's
[design system](../../../docs/design-system.md); this covers what the chapter
sites add over them. Everything here reads the skin's tokens.

The chapter sites' default skin is `sortition-green`
([`src/theme/tokens.ts`](../src/theme/tokens.ts)): the warm cream page, white
cards, forest-green accent, DM Sans and Fraunces of the chapter map that used
to be at `https://sortitionusa.org/chapter-map`.

## Per-chapter accents

A chapter picks one key from `BRAND_PALETTE`
([`src/theme/palette.ts`](../src/theme/palette.ts),
`chapters.theme_accent_key`); everything else in the theme is the skin's. A key
names one of the skin's color groups, and `BaseLayout` repoints the accent
roles at it on `<html>`'s `style` attribute — `--color-accent` at the group's
dark shade, `--color-accent-light` at its light one, `--color-accent-soft` at
its lightest — so the accent follows whichever skin is showing.

| Key       | Group | On the default skin |
| --------- | ----- | ------------------- |
| `default` | 1     | Green, `#2d5f3a`    |
| `pine`    | 2     | Pine, `#2d4d44`     |
| `teal`    | 3     | Teal, `#1b5e6e`     |
| `clay`    | 4     | Clay, `#8c2f22`     |

The default skin's fifth group, gold, is not an accent: at 2.2:1 on white it
can't carry a button's white text. Every offered group clears AA under white on
the default skin, which `tests/unit/theme-contrast.spec.ts` enforces. Pages
built as strings — the sign-in confirmation, the email — use the default
skin's literal for the chosen group.

## The level badge

The chapter map is the main website's ([apps/website](../../website/)), which
colors it from its own skins. What this app keeps of the reference map's tier
scale (`#8BBCB1`, `#3A8F7D`, `#1B5E6E`, `#D4A853`) is the level badge, in
`src/lib/chapters/levels.ts` — a record per level carrying the badge's dot and
a wash/ink pair. It is the one set of colors that isn't the skin's: it is a
scale rather than a palette, and it reaches the DOM the way the per-chapter
accent does, on a `style` attribute (`levelStyle()`, the counterpart of
`accentStyle()`).

The badge pairings are re-derived from the reference's, which are unreadable —
`#5A9A8D` on `#E3F0ED` is 2.6:1. Each level's `ink` is its own fill darkened on
its own hue until it clears AA on its own wash. `tests/unit/level-contrast.spec.ts`
enforces it, the way `theme-contrast.spec.ts` does for the palette.

## Form controls

A text field, a combobox and a date field sit next to each other in the same
forms and have to read as one control. None of them can share a class — two are
elements a vendor script builds at runtime — so they share a rule set instead:
[`field.css`](../../../packages/astro/src/components/field.css), one
declaration block with three selectors, over the `--control-*` tokens (`control` in `tokens.json`).

| Token                      | For                                                    |
| -------------------------- | ------------------------------------------------------ |
| `--control-padding-y`/`-x` | The space inside a control                             |
| `--control-min-width`      | The narrowest a control in a row gets                  |
| `--control-height`         | A control's height, stated rather than left to leading |
| `--control-button-height`  | A button's height, for the same reason                 |
| `--control-label-gap`      | A label to the control it names                        |
| `--control-focus-ring`     | The ring a focused control wears, in the accent's wash |

Three things the skin settles, each of which had been settled differently in
different places before:

- **Text controls fill their column**, because the combobox beside them does. A
  native input sizes to a `size` attribute nobody set, which is the whole of
  why the two looked like different kinds of field.
- **Hover and focus are the accent**, never the browser default: the border
  goes to `--color-accent`, and focus adds the ring. A ring rather than a fill,
  so a focused control still reads as an input.
- **A disabled control is the page's ground with muted text**, and no opacity
  on top of it — Tom Select's own dimming would put the text below the contrast
  floor.

Reach for `<TextInput>` and `<TextArea>` rather than a raw `<input>` or
`<textarea>`; ESLint says so too. The exceptions are the inputs that wear none
of this — checkbox, radio, file, hidden — and the two types `<DateField>` owns.

A `<Combobox>` carries a chevron at its trailing edge, drawn from two borders
in [`combobox.css`](../src/theme/components/combobox.css) rather than an image
the CSP would have to admit. It is the only mark separating a list from a text
field: everything else about the two is deliberately identical, down to the
value sitting in the middle of the control (`field.css`, measured in
`tests/e2e/form-controls.spec.ts`).

### A label, and a row of them

The skin settles what a control looks like;
[`fieldgroup.css`](../../../packages/astro/src/components/fieldgroup.css) settles the space
around it, behind `<Field>` and `<FieldRow>`.

`<Field>` is a label, the control it names and an optional hint, stacked
`--control-label-gap` apart. Before it, each form wrote the pair out as a
`<label>`, a `<br />` and whatever the label's line box happened to leave
under it — the forms that reached for a margin instead had each picked a
different one. ESLint refuses a `<label for>` written anywhere else, so the
distance can't be re-decided per form. A checkbox or radio wraps its own input
and is outside this: it wears none of the control skin either.

`<FieldRow>` lays several out side by side, and settles the two alignments
that a flex row gets wrong on its own:

- **The groups line up on their controls, not on their boxes.** A label that
  wraps to two lines makes its group taller than the ones beside it, so the
  row shares a bottom edge rather than a centre line — otherwise that one
  field's control sits half a line below its neighbours'.
- **A button in the row is centred on the control line.** Were a button
  taller than a control, the two couldn't share a bottom edge and look level:
  bottom alignment would leave the button hanging below the fields it acts on.
  It comes back up by half the difference — `calc((var(--control-height) -
var(--control-button-height)) / 2)`, which is why both heights are tokens
  and why `.btn` and the control skin are what set them. Change either and the
  alignment follows.

Fields in a row share it evenly, because a control fills its column: a cell
sized to its own contents leaves a two-word label's field at half the width of
the one beside it. The exception is `field-fixed`, for a field whose answer is
short — a time, a duration — which sizes to what its own list needs.

### A field asked only sometimes

`<Reveal>` wraps a field that depends on another answer — a repeat pattern
under a repeating event, a custom address under a custom location — and names
the control it follows and the values that make it relevant. Closed means
disabled and `inert`, not merely invisible: a form must not post an answer to a
question it stopped asking, and the answer left in a hidden field is exactly
the one nobody looked at.

The markup renders open, and only the script closes anything, so a browser
running none of it gets the whole form with every field answerable.

## Header and footer

Every page with a frame is in the website's style
([`packages/astro`](../../../packages/astro/)'s `layouts/website/`): public
pages through `PublicLayout`, the admin screens through `AdminLayout` and
`GlobalLayout`. The header band leads with the skin's logo on every host, and
the logo leads to the main website. The global host is admin-only, so its only
frame is the admin one.

A chapter host adds its own name — the way back to the chapter's home, and on
the home page the only place it shows, so the page doesn't repeat it (its
heading stays in the outline, visually hidden) — and its navigation:
About, Events and Location, from the one list in
[`src/lib/chapters/publicPages.ts`](../src/lib/chapters/publicPages.ts) that
the members-only visibility rule also reads. Anyone with an admin area gets a
link to it, offered from the same check the admin pages make.

Public pages close with the website's own footer, `OrganizationFooter` from
the same package — what Sortition USA is, a way to donate, the legal pages,
how to get in touch and its accounts elsewhere, with its links reaching the
website from here — and then what only a chapter adds: the way to every
chapter, and the chapter's own name. The admin screens' header carries the
admin sections and the account instead, and they have no footer — nobody
arrives at one from the marketing site.

The chapter sites' original style — a light bar and a footer in the accent's
wash — is `layouts/chapters/` in the same package, kept so either site can be
put in either style.

## A field opening

The one motion that moves the page around it is `<Reveal>` (above): a field
becoming relevant fades and scales in over `--transition-reveal` while its row
grows from `0fr` to `1fr`, so the fields below it travel with it rather than
jumping once it lands. Eased at both ends because it starts and stops in view,
and dropped entirely under `prefers-reduced-motion`.
