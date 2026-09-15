# Design system

What the visual theme is, where the values came from, and how to change them.

The reference is the members-only chapter map at
`https://sortitionusa.org/chapter-map`. Two design systems are visible on that
page and they are not the same one:

- **The Squarespace chrome** — the site header, footer and nav that Squarespace
  renders around the page. Roboto, a deep pine accent (`#2D4D44`), a pale sage
  wash (`#D8DFD7`), headings at `-0.02em` tracking and `1.1` leading.
- **The chapter-map application itself** — an embedded code block with its own
  self-contained token set. Warm cream page, white cards, forest-green accent,
  DM Sans body and Fraunces display type.

**We track the second one.** The chapter map is the thing our chapter sites are
an extension of — a visitor clicks a state on that map and lands on us, so the
handoff should be invisible. The Squarespace chrome is a template default that
will be replaced when the marketing site is; matching it would be matching the
thing that's on its way out. The pine and sage do survive here as chapter accent
options, because they are genuinely Sortition USA colors.

Everything below is recorded in [`src/theme/tokens.css`](../src/theme/tokens.css)
(the one place values live), mirrored for string-built HTML in
[`src/theme/tokens.ts`](../src/theme/tokens.ts), with the per-chapter accents in
[`src/theme/palette.ts`](../src/theme/palette.ts).

---

## 1. Color

### The inversion that matters most

The reference page tints the **page** and leaves the **cards** white:

| Surface      | Reference | Token                |
| ------------ | --------- | -------------------- |
| Page ground  | `#FAF7F2` | `--color-background` |
| Card / panel | `#FFFFFF` | `--color-surface`    |

This is the reverse of the white-page/grey-card arrangement we started with, and
it is the single change that does most of the work: content reads as sitting
_on_ the page rather than being punched out of it, and the cream is warm enough
that white cards separate from it without a heavy border.

### Full ramp

| Token                        | Value     | Reference name      | Where it shows up                                      |
| ---------------------------- | --------- | ------------------- | ------------------------------------------------------ |
| `--color-background`         | `#faf7f2` | `--bg`              | page ground, sticky header, code blocks inside cards   |
| `--color-surface`            | `#ffffff` | `--card`            | cards, panels, map frame, form boxes                   |
| `--color-text`               | `#1a1a1a` | `--ink`             | body copy, headings                                    |
| `--color-text-muted`         | `#6b6560` | `--ink2`            | supporting copy, eyebrow labels, metadata              |
| `--color-border`             | `#e5e0da` | `--border`          | every hairline; 1px, never heavier                     |
| `--color-accent`             | `#2d5f3a` | `--accent`          | links, primary buttons, stat figures, active states    |
| `--color-accent-hover`       | `#3a7a4d` | `--accent-hover`    | hovered accent fills                                   |
| `--color-accent-soft`        | `#e8f0ea` | `--accent-bg`       | tag pills, hovered card wash, selected rows            |
| `--color-accent-contrast`    | `#ffffff` | —                   | text on an accent fill                                 |
| `--color-highlight`          | `#d4a853` | `--gold`            | the gold in the wordmark; "pending" / attention states |
| `--color-highlight-contrast` | `#1a1a1a` | —                   | text on gold — gold is too light to carry white        |
| `--color-error-surface`      | `#fdf2f2` | error banner bg     | form and action error blocks                           |
| `--color-error-border`       | `#f5d5d5` | error banner border | ditto                                                  |
| `--color-error-text`         | `#c0392b` | `--red`             | ditto                                                  |

Three observations worth keeping:

- **The neutrals are warm, not grey.** `#6B6560` and `#E5E0DA` both carry the
  cream's yellow. Swapping in a neutral grey (`#5B5B5B`, `#E2E2E0` — what we had)
  reads as dirty against `#FAF7F2` rather than as a lighter version of it. If the
  background hue ever changes, these two have to move with it.
- **Errors stay in their own family.** A chapter can repoint the accent at
  anything in the palette, so an error cannot borrow from it.
- **Gold is a highlight, never an accent.** `#D4A853` on white is 2.2:1. It can
  carry dark text on top of it, and it can fill a small badge, but it can never be
  a button that says something in white.

### Contrast

Every foreground/background pair we ship clears WCAG AA (4.5:1) for normal text:

| Pair                        | Ratio  |
| --------------------------- | ------ |
| text on background          | 16.3:1 |
| muted text on background    | 5.4:1  |
| accent on background        | 7.0:1  |
| white on accent             | 7.5:1  |
| white on accent-hover       | 5.2:1  |
| accent on accent-soft       | 6.4:1  |
| error text on error surface | 5.0:1  |
| dark text on highlight      | 7.9:1  |

`tests/unit/theme-contrast.spec.ts` re-derives these from the tokens, so a future
palette change that drops a pair below AA fails the build rather than shipping.

### Per-chapter accents

A chapter picks one key from `BRAND_PALETTE` (`chapters.theme_accent_key`);
everything else in the theme is fixed. Each entry carries three values, not one,
because the accent is used three ways — as a fill, as a hovered fill, and as a
wash behind accent-colored text:

| Key       | Label         | Base      | Hover     | Soft      | White-on-base |
| --------- | ------------- | --------- | --------- | --------- | ------------- |
| `default` | Chapter Green | `#2d5f3a` | `#3a7a4d` | `#e8f0ea` | 7.5:1         |
| `pine`    | Deep Pine     | `#2d4d44` | `#3c675b` | `#e7f1ee` | 9.3:1         |
| `teal`    | Civic Teal    | `#1b5e6e` | `#237a8f` | `#e6eff2` | 7.3:1         |
| `clay`    | Clay          | `#8c2f22` | `#ad3a2a` | `#f2e8e6` | 8.3:1         |

The derivation rule, should more be added: **hover** is the base at +8 points of
HSL lightness; **soft** is the base's hue at 92.5% lightness with saturation
capped at 30%. Running that rule on the reference accent `#2D5F3A` produces
`#3A7B4B` / `#E6F2E9` against the hand-picked `#3A7A4D` / `#E8F0EA` — close
enough that the rule is clearly the one the reference was built with, so new
accents can be generated rather than guessed. `default` keeps the reference's
own hand-picked values.

The map's tiering colors (`#8BBCB1`, `#3A8F7D`, `#1B5E6E`, `#D4A853`) are a
sequential scale for one specific visualization, not a general palette. `teal` is
the one that survives as an accent because it is the only one dark enough. If we
ever render the tier scale ourselves, it belongs in a chart-specific token file,
not here.

We now render the map ourselves and do ship that scale, in
`src/lib/chapters/levels.ts` — a record per level carrying its map fill, its
hovered fill, the ink that goes on it, and a wash/ink pair for the badge. It is
deliberately not in `tokens.css`: it is one visualization's scale rather than a
palette, and it reaches the DOM the way the per-chapter accent does, on a
`style` attribute (`levelStyle()`, the counterpart of `accentStyle()`). The
same file holds `NO_CHAPTER_FILL` — `#cecac3`, the reference's `--state-off`,
a warm grey for the same reason the theme's other neutrals are.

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

---

## 2. Typography

| Role     | Family                           | Fallback                        |
| -------- | -------------------------------- | ------------------------------- |
| Body, UI | DM Sans (400 / 500 / 700)        | system sans stack               |
| Display  | Fraunces (400 / 600 / 700 / 900) | Georgia, Times New Roman, serif |

Fraunces is used for `h1`–`h3`, the wordmark, and any figure meant to be read as
a number rather than as text (stat counts, goal figures). Everything else is DM
Sans. Body copy is antialiased (`-webkit-font-smoothing: antialiased`), which the
reference sets and which visibly matters for DM Sans at 15px.

**Neither font is self-hosted yet.** `--font-sans` and `--font-display` name them
first and fall through to the stacks above, so today headings render in Georgia —
deliberately, because Georgia is the closest universally-installed thing to
Fraunces's warm high-contrast serif. Loading the real faces means putting woff2
files under `public/fonts/` and an `@font-face` block in the theme; the CSP
already allows it (`font-src 'self'`). It must be self-hosted rather than pulled
from Google's CDN — `style-src 'self'` refuses a stylesheet from
`fonts.googleapis.com`, and widening it for a font would weaken the policy
described in [auth.md](auth.md#framing-and-headers).

### Scale

| Token                 | Value                           | Reference                    |
| --------------------- | ------------------------------- | ---------------------------- |
| `--font-size-eyebrow` | `0.6875rem` (11px)              | `.stat-label`, `.card-label` |
| `--font-size-sm`      | `0.8125rem` (13px)              | legend, captions, help text  |
| `--font-size-base`    | `0.9375rem` (15px)              | body copy                    |
| `--font-size-lg`      | `1.1875rem` (19px)              | lead paragraphs, goal text   |
| `--font-size-h3`      | `1.3125rem` (21px)              | wordmark, minor headings     |
| `--font-size-h2`      | `clamp(1.75rem, 4vw, 2.125rem)` | section titles               |
| `--font-size-h1`      | `clamp(1.75rem, 5vw, 2.5rem)`   | page titles                  |

Both headings are fluid `clamp()` rather than a media-query step, and both start
at the same 28px floor — on a phone the page title and the section title are the
same size, and only the desktop ceiling separates them.

### Rhythm

| Token                      | Value      | Notes                                                |
| -------------------------- | ---------- | ---------------------------------------------------- |
| `--line-height-body`       | `1.6`      | generous; the reference is airier than a default 1.5 |
| `--line-height-heading`    | `1.15`     | tight, so a two-line title reads as one block        |
| `--letter-spacing-heading` | `-0.025em` | negative tracking on display type                    |
| `--letter-spacing-eyebrow` | `0.14em`   | wide tracking on 11px uppercase labels               |

The eyebrow treatment — 11px, uppercase, `0.14em` tracking, bold, muted or accent
colored — is the reference's most identifiable typographic move. It appears above
stats, above card contents and above chapter titles, and it is what makes a
plain stack of cards read as designed rather than as a form.

---

## 3. Shape

The reference uses **five** radii, scaled to the size of the thing:

| Token           | Value   | Applied to                                 |
| --------------- | ------- | ------------------------------------------ |
| `--radius-sm`   | `4px`   | inline chips, legend swatches              |
| `--radius`      | `8px`   | buttons, inputs, small pills — the default |
| `--radius-lg`   | `12px`  | cards                                      |
| `--radius-xl`   | `14px`  | the largest panels (map frame, setup box)  |
| `--radius-pill` | `999px` | tags and level badges                      |

Our previous single `4px` is now `--radius-sm`; the unqualified `--radius` moved
to `8px`, which is what buttons and inputs want. Anything that already said
`var(--radius)` gets the softer corner automatically.

---

### Form controls

A text field, a combobox and a date field sit next to each other in the same
forms and have to read as one control. None of them can share a class — two are
elements a vendor script builds at runtime — so they share a rule set instead:
[`src/theme/components/field.css`](../src/theme/components/field.css), one
declaration block with three selectors, over the `--control-*` tokens.

| Token                  | Value               |
| ---------------------- | ------------------- |
| `--control-padding-y`  | `0.5rem`            |
| `--control-padding-x`  | `0.75rem`           |
| `--control-min-width`  | `12rem`             |
| `--control-height`     | `2.25rem` (36px)    |
| `--button-height`      | `2.6875rem` (43px)  |
| `--field-label-gap`    | `--space-1` (4px)   |
| `--control-focus-ring` | `0 0 0 2px` of wash |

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
`--field-label-gap` apart. Before it, each form wrote the pair out as a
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
- **A button in the row is centred on the control line.** A button is 43px and
  a control 36px, so the two can't share a bottom edge and look level: bottom
  alignment leaves the button hanging below the fields it acts on. It comes
  back up by half the difference — `calc((var(--control-height) -
var(--button-height)) / 2)`, which is why both heights are tokens and why
  `.btn` and the control skin are what set them. Change either and the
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

---

## 4. Elevation

Shadows are wide, soft and very low-opacity — a card is lifted, not floating.

| Token              | Value                        | Applied to              |
| ------------------ | ---------------------------- | ----------------------- |
| `--shadow-card`    | `0 4px 20px rgba(0,0,0,.07)` | cards and panels        |
| `--shadow-overlay` | `0 4px 12px rgba(0,0,0,.15)` | tooltips, popovers      |
| `--shadow-raised`  | `0 8px 30px rgba(0,0,0,.18)` | toasts, anything on top |

The reference pairs every shadow with a 1px border rather than using the shadow
alone to define the edge. Keep both: on the cream ground a shadow alone leaves a
card looking blurry at its top edge.

---

## 5. Space and layout

| Token                | Value   |
| -------------------- | ------- |
| `--space-1`          | `4px`   |
| `--space-2`          | `8px`   |
| `--space-3`          | `16px`  |
| `--space-4`          | `24px`  |
| `--space-5`          | `40px`  |
| `--space-6`          | `64px`  |
| `--max-width`        | `840px` |
| `--max-width-narrow` | `640px` |

The reference's own spacing (6, 10, 14, 16, 24, 32, 40, 60px) is looser than a
strict scale, and its two content columns are 840px for pages and 640px for
forms and single-purpose screens. Our existing six-step scale lands close enough
to it that changing the steps would churn every component for no visible gain, so
the steps stay and only the widths moved (`--max-width` was 960px).

Other layout facts from the reference, recorded here because they can't be
expressed as tokens a media query can read:

- **Mobile breakpoint is 640px.** Page padding drops from 24px to 16px, the
  header from `18px 32px` to `14px 16px`, and multi-column grids collapse to two.
- **Page padding is asymmetric**: `28px` top, `60px` bottom. Content sits high.
- **Card grids** are `repeat(auto-fill, minmax(240px, 1fr))` with a 10px gap —
  small gaps between cards, large gaps between sections.

### Header

The one place we follow the Squarespace chrome rather than the chapter map. The
global host leads with the Sortition USA wordmark
([`public/logo.png`](../public/logo.png)), and it is
the same mark at the same size a visitor just left on the marketing site — so
the sizing comes from there: the logo capped at **160px** tall, **45px** below
768px, over `0.1vw 3vw` of padding. The padding is that small on purpose; the
image carries its own margin, and adding more stacks whitespace on whitespace.

A chapter host doesn't get the mark — the chapter's own name leads its pages —
and its bar is navigation instead: About, Events and Location, from the one
list in [`src/lib/chapters/publicPages.ts`](../src/lib/chapters/publicPages.ts)
that the members-only visibility rule also reads. It sits on the page's own
`--space-3 / --space-4` padding rather than the marketing site's, because it
carries text rather than a 160px image.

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
border, at a wider 1100px column than the 840px pages above it, because four
columns inside 840px are four narrow ones.

The chapter map on the global host closes with the same footer. Its one
difference is the chapter-map link, which is dropped there rather than
pointing at the page the reader is already on. The admin screens have no
footer — nobody arrives at one from the marketing site.

---

## 6. Motion

| Token                 | Value               | Applied to                    |
| --------------------- | ------------------- | ----------------------------- |
| `--transition`        | `0.2s ease`         | hover on anything interactive |
| `--transition-fast`   | `0.12s ease`        | tooltip / popover opacity     |
| `--transition-reveal` | `0.24s ease-in-out` | a field opening or closing    |

Hover on a card or pill moves two properties together: the border goes to
`--color-accent` and the background to `--color-accent-soft`. Nothing scales or
lifts on hover — the reference's only transform is a one-shot 16px `fadeUp` on
content entering the page.

The one motion that moves the page around it is `<Reveal>` (§3): a field
becoming relevant fades and scales in over `--transition-reveal` while its row
grows from `0fr` to `1fr`, so the fields below it travel with it rather than
jumping once it lands. Eased at both ends because it starts and stops in view,
and dropped entirely under `prefers-reduced-motion`.

---

## 7. Words

The tokens above have a stylesheet holding them honest. Copy has nothing to
enforce it, so the conventions the app already follows are written down here.

### The name is **Sortition USA** — two words

In anything a person reads — page copy, headings, nav labels, email, alt text,
seed data, docs — the organization is `Sortition USA`. Not `SortitionUSA`, not
`Sortition-USA`, not `SUSA`, and not `sortition USA`. It's a proper noun with a
space in it, and the closed-up form reads as a domain name rather than as an
organization.

The closed-up spelling survives only where a space is illegal or meaningless,
and none of those are prose:

| Closed-up form is correct                       | Because                                      |
| ----------------------------------------------- | -------------------------------------------- |
| `sortitionusa.org`                              | it's a hostname                              |
| `sortitionusa.test`                             | the e2e root domain (`tests/e2e/helpers.ts`) |
| repo, package, CSS class, and database id names | identifiers, not language                    |

`tests/unit/brand-name.spec.ts` scans `src/`, `docs/`, the e2e fixtures and the
top-level markdown for the closed-up spelling outside a hostname and fails on
it — the same reason the token mirror has a test. A naming rule nothing checks
is a naming rule that drifts back one PR at a time.

### Sentence case, always

Headings, buttons, labels, page titles and nav items are sentence case: `Add a
chapter`, `Pending membership requests`, `Log out`. Not Title Case, and not
ALL CAPS in the markup — the uppercase eyebrow is a CSS treatment
(`--letter-spacing-eyebrow`), so the text stays sentence case in the HTML and
screen readers and search results get the readable form.

Proper nouns keep their capitals inside a sentence-cased string — a chapter's
`display_name` and `Sortition USA` itself, as in `Log in to DC Chapter` and
`Sortition USA — Global Admin`. Sentence case governs the words we choose, not
the names we're printing.

### Auth verbs are two words; the nouns are hyphenated

`Log in`, `Log out` and `Sign up` are what a button says, because they're verbs.
`sign-in` and `sign-up` are hyphenated when they name the thing: `Confirm your
sign-up`, `That sign-in link had already been used`. `Login`, `Signin` and
`Signup` as single words appear nowhere in copy — they're reserved for route
paths (`/login`, `/signup`) and identifiers.

We log people **in**, not **on**, and there is no "register" or "create an
account" anywhere: the flow is a magic link, so `Sign up` and `Log in` are the
only two words for it.

### Chapter, lowercase

`chapter` is a common noun — `the DC chapter`, `your chapter`, `chapter
settings`. It's only capitalized as part of a chapter's own `display_name`
(`DC Chapter`), which is the chapter's to choose and ours to render verbatim.
Never invent a chapter's name in copy; read `display_name` and print it.

---

## 8. Changing any of this

All of it is `:root` in `src/theme/tokens.css`. Two constraints on how:

- **Color tokens are literal hex, not `var()` aliases to a ramp.** The magic-link
  email and the sign-in confirmation page build HTML as strings and can't
  resolve custom properties — they read the literals out of
  `src/theme/tokens.ts`, which `tests/unit/theme-tokens.spec.ts` holds equal to
  the stylesheet. A token defined as `var(--something-else)` would pass that test
  and silently put the string `var(--something-else)` into an email. The test
  rejects `var()` in a mirrored value for exactly that reason.
- **Adding a color token means adding it to the mirror too.** The same test
  fails if `:root` gains a `--color-*` that `tokens.ts` doesn't have, so the
  email can't fall behind a restyle.

Changing the _chapter accent_ choices is `src/theme/palette.ts` alone — add an
entry with its three values and it appears in the Design admin page, in
`BaseLayout`, and in the sign-in confirmation page with no other edit.
