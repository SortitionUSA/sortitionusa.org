# Design system: what only chapters draws

The values, roles and rules every site shares are in the repository's
[design system](../../../docs/design-system.md); this covers what the chapter
sites add over them. Everything here reads the skin's tokens.

The chapter sites' default skin is `sortition-green`
([`src/theme/tokens.ts`](../src/theme/tokens.ts)): the warm cream page, white
cards, forest-green accent, DM Sans and Fraunces of the chapter map at
`https://sortitionusa.org/chapter-map`, which a visitor clicks through from to
reach a chapter — so the handoff should be invisible.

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

## The chapter map's level scale

The map tiers chapters on a sequential scale taken from the reference map
(`#8BBCB1`, `#3A8F7D`, `#1B5E6E`, `#D4A853`), in `src/lib/chapters/levels.ts`
— a record per level carrying its map fill, its hovered fill, the ink that goes
on it, and a wash/ink pair for the badge. It is the one set of colors that
isn't the skin's: it is one visualization's scale rather than a palette, and
it reaches the DOM the way the per-chapter accent does, on a `style` attribute
(`levelStyle()`, the counterpart of `accentStyle()`). The same file holds
`NO_CHAPTER_FILL` — `#cecac3`, the reference's `--state-off`.

Two departures from the reference, both forced by contrast:

- **The badge pairings are re-derived.** The reference's are unreadable —
  `#5A9A8D` on `#E3F0ED` is 2.6:1. Each level's `ink` is its own fill darkened
  on its own hue until it clears AA on its own wash.
- **The map does not use fill alone to say a state has a chapter.** The tier
  scale runs light-to-dark and its lightest members are _lighter_ than the
  no-chapter grey: `#8BBCB1` is 1.30:1 against `#CECAC3`, the gold 1.35:1. So a
  Starting chapter reads as an empty state. Darkening the scale doesn't fix it
  either — forcing all five to clear 3:1 against that grey pushes them all dark
  and collapses Starting and Established to 1.01:1 of each other. Luminance can
  carry "has a chapter" or a four-step sequential scale, not both, so presence
  gets its own channel: a dark 1.8-unit outline round every chapter state,
  10.7:1 against the grey around it whatever the fill inside is.

`tests/unit/level-contrast.spec.ts` enforces all of it, the way
`theme-contrast.spec.ts` does for the palette.

## Form controls

A text field, a combobox and a date field sit next to each other in the same
forms and have to read as one control. None of them can share a class — two are
elements a vendor script builds at runtime — so they share a rule set instead:
[`src/theme/components/field.css`](../src/theme/components/field.css), one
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
field: everything else about the two is deliberately identical.

### A label, and a row of them

The skin settles what a control looks like;
[`fieldgroup.css`](../src/theme/components/fieldgroup.css) settles the space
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

The global host leads with the skin's horizontal logo
(`/skins/<skin>/logo-horizontal.svg`), which the skin tester swaps along with
the stylesheet.

A chapter host doesn't get the mark — the chapter's own name leads its pages —
and its bar is navigation instead: About, Events and Location, from the one
list in [`src/lib/chapters/publicPages.ts`](../src/lib/chapters/publicPages.ts)
that the members-only visibility rule also reads. It sits on the page's own
`--space-3 / --space-4` padding.

The home page's bar is the same one minus the chapter's name: the hero repeats
it a few hundred pixels lower, and printing it twice makes the bar read as a
title stuck to the top of the screen rather than as navigation.

### Footer

Public chapter pages close with the marketing site's footer, rebuilt in our own
values: the same four groups in the same order — the mark and the
organization's sections, the paragraph saying what Sortition USA is, the legal
links, and how to get in touch — so a visitor who arrived from sortitionusa.org
finds the same things in the same places. It is a full-bleed band of
`--color-accent-soft` (so it carries the chapter's own accent) over a hairline
border, at the page width (`--width-page`) rather than the text column above
it, because four columns inside the text column are four narrow ones.

The chapter map on the global host closes with the same footer. Its one
difference is the chapter-map link, which is dropped there rather than
pointing at the page the reader is already on. The admin screens have no
footer — nobody arrives at one from the marketing site.

## A field opening

The one motion that moves the page around it is `<Reveal>` (above): a field
becoming relevant fades and scales in over `--transition-reveal` while its row
grows from `0fr` to `1fr`, so the fields below it travel with it rather than
jumping once it lands. Eased at both ends because it starts and stops in view,
and dropped entirely under `prefers-reduced-motion`.
