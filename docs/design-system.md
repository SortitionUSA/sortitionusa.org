# Design system

Where every site's visual values come from, and the rules for using them. A
project's own docs add only what it alone draws — the chapter map's level
scale, say — and never a second value for something defined here.

## Everything is a token, and tokens are data

Every color, font, space, font size, line height, radius, shadow, duration and
width a site draws with is a design token, and every token lives in
[packages/skins](../packages/skins/) as JSON:

| File                            | Holds                                                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `<skin>/skin.json`              | What a skin varies: its fonts, heading weight, button radius, warning group, five color groups and grays    |
| `tokens.json`                   | What every skin shares: space, type, radius, shadow, opacity, motion, widths, links, controls, error colors |
| `mark.json`, `<skin>/logo.json` | The logo, drawn from the skin's colors                                                                      |

[packages/astro](../packages/astro/) renders a skin and the shared tokens into
one stylesheet of custom properties, `/skins/<skin>/skin.css`, which every page
links (`src/skins/files.ts`). Nothing else defines a custom property for a
value: a component reads `var(--space-3)`, never `16px`, and `var(--color-accent)`,
never a hex.

A token's custom property is its path in `tokens.json`, in kebab case, with a
key of `default` dropped: `fontSize.h1` is `--font-size-h1`, `radius.default`
is `--radius`, `color.error.text` is `--color-error-text`.

What isn't a token is a component's own geometry — a portrait's diameter, the
logo's height in the header. A number that only makes sense for one element
stays in that element's stylesheet; a number two components should agree on
is a token.

## Roles, not palette entries

A skin's palette is five color groups, each in four shades (`--color-1-dark`,
`--color-1`, `--color-1-light`, `--color-1-lightest`), plus a faded version of
the dark shade (`--color-1-dark-faded`, at the `opacity.faded` token) for a large
fill that would otherwise be heavy, like a state on the chapter map; and
fifteen grays (`--ink` to `--white`). Components mostly don't read those. They read roles,
which `ROLES` in `packages/astro/src/skins/files.ts` points at the palette the
same way for every skin:

| Role                                               | Drawn in               | For                                                    |
| -------------------------------------------------- | ---------------------- | ------------------------------------------------------ |
| `--color-background`                               | snow                   | The page                                               |
| `--color-surface`                                  | white                  | Cards, panels, form boxes, dropdowns                   |
| `--color-background-alt`                           | pearl                  | The page's second ground: every other band             |
| `--color-text`                                     | charcoal               | Body copy                                              |
| `--color-heading`                                  | ink                    | Headings, and anything that must be the darkest mark   |
| `--color-text-muted`                               | graphite               | Supporting copy, eyebrows, metadata                    |
| `--color-border`                                   | mist                   | Every hairline; 1px, never heavier                     |
| `--color-border-strong`                            | silver                 | An edge that must read against white: a map's states   |
| `--color-accent`                                   | group 1 dark           | Links, primary buttons, active states                  |
| `--color-accent-hover`                             | ink                    | A hovered accent fill                                  |
| `--color-accent-light`                             | group 1 light          | An accent on a dark ground, like a hovered header link |
| `--color-accent-soft`                              | group 1 lightest       | Tag pills, hovered rows, the focus ring                |
| `--color-accent-contrast`                          | white                  | Text on an accent fill                                 |
| `--color-chrome`, `-chrome-border`, `-chrome-text` | charcoal, jet, white   | The dark band headers and footers sit on               |
| `--color-warning`                                  | warning group dark     | A warning's edge                                       |
| `--color-warning-soft`                             | warning group lightest | A warning's ground                                     |

The warning group is the skin's orange or yellow, which sits in a different group
in each skin, so each skin names it (`warning` in its skin.json) and
`skinRoles()` draws the warning roles from it.

The page is tinted and its cards are white, not the other way round: content
reads as sitting on the page, and a white card separates from the ground on a
1px border alone. A hovered accent goes to ink because a skin's lighter shades
are too light to carry white text.

A component may read a palette entry directly only when the color stands for
the group rather than a role — a portrait's dot, a chart's series.

## What an element looks like

`packages/astro/src/styles/base.css` styles the elements every site has — the
page, headings, links, `.button`, `.eyebrow` — over those names, in
`@layer base`, so a site's own stylesheet wins without needing more
specificity. A site adds its layout and components after it.

A link that leaves Sortition USA's own sites — anything but
`sortitionusa.org`, `sortition.us`, `sortitionusa.dev`,
`sortitionusa-previews.dev`, `localhost` and their subdomains — opens in a
new tab. `Link`, and `Button` given an `href`, work it out from the href
(`packages/astro/src/links.ts`), so a call site says nothing. `external` on a
`Link` overrides it either way — an internal page linked from the middle of a
form opens in a new tab too, so the form isn't lost. Markup built as a string
sets `target` itself.

A link that opens in a new tab carries an arrow after its text, drawn from the
`link` tokens, so the reader knows before they click. Buttons go without, and
so does a link with the `no-external-mark` class: give it to any link without
words, such as an icon. A link holding more than its words, such as a tile,
takes that class too, and its words `external-mark`, so the arrow follows them.

An element that needs words on hover — an icon link, a portrait, a count — takes
them in `data-tooltip`, never `title`: ESLint refuses `title` on any element
written in markup but an `<iframe>`, and a script building an element sets
`dataset.tooltip`. Every page's document shows them in one tooltip, drawn in the
chrome's colors and placed by Floating UI to stay in the window
(`packages/astro/src/components/tooltip.client.ts`): above the element, or on
the side `data-tooltip-placement` names (`right`, `bottom`, `left`), turning to
the opposite side where that one has no room. On a touch screen a tap opens it,
except on a link or a control, which the tap acts on. It is for sighted readers
only, so the element gives assistive technology the same words another way: an
`aria-label`, or visually hidden text.

Something only one skin should look like is a new field in `skin.schema.json`
— the way heading weight and button radius are — never a branch in a
stylesheet.

## Components and layouts

A page is built from [packages/astro](../packages/astro/)'s components, not raw
elements: `Button`, `Link`, `Heading`, `Text`, `Figure`, `Grid`, `Table`,
`Card`, `Notice`, `Hero`, `PageHeader`, `NavMenu`, `Dialog`, `Dropdown`, `Unfold`, and the form
controls `Field`, `FieldRow`, `TextInput`, `TextArea`, `RichTextArea` and
`Combobox`; `RichText` draws what a `RichTextArea` wrote. Each is where its
element's look is decided, once. A message that the reader can't do what they came to do, and what
to do instead, is a `Notice`, in the warning roles. A button that is an icon alone is `IconButton`, in any of
`Button`'s variants, with its icon as its child and a `label` saying what it
does. An icon is a static SVG file drawn in `currentColor`, imported as a
component: the package's own in `packages/astro/src/icons` (`close.svg`), a
site's in its `src/assets/icons`. The ESLint configs of chapters, the website
and packages/astro spread in `packages/astro/eslint/primitives.js`, which makes
a raw `<a>`, `<button>`, heading, `<nav>`, `<table>`, `<figure>`, text input,
`<select>`, `<textarea>` or `<label for>` an error everywhere but the component
that renders it. A project adds its own controls the same way — chapters'
`DateField`.

A page's frame is a layout from the package, in the website style: dark
header and footer bands meeting the page on waves, content in the text column
(`layouts/website/Page.astro`, `Header.astro`, `Footer.astro`,
`OrganizationFooter.astro`). Both sites use it.

Every page meets its header and footer on the same broad wave.
A page in sections is a page of bands: `Page` with `bands`, and nothing in it
but `layouts/website/Band.astro` sections. They run edge to edge, alternating
between `--color-background` and `--color-background-alt`, each meeting the
next on that wave too. A band's `ground` prop sets its ground instead of its
turn: `page` or `alt`, or `surface`, white, for content with tinted parts of its
own, like a form's choices; the next band's wave follows it. Its `width` prop
widens its contents: `wide`, for a drawing beside the text, or `page`, for
columns side by side.

The layout is built on `layouts/Document.astro`, the HTML document with the skin's
stylesheet and the base styles. A layout takes its header and footer in slots,
so a site fills them with its own links without restyling them. The website's
footer is `OrganizationFooter`, and what it says is `organization/footer.ts`,
which the wiki's footer reads too, so what the organization says about itself
is written once.

An error page is the logo alone above, an empty footer below, and between them
`ErrorMessage`, which picks the heading, the Lotty Dot and the copy for the
status, and shows the message of the error behind a 500. The not-allowed page
has a log-in button for someone who isn't logged in. An address with no chapter
gets the same not-found page as a missing page, with a link to all the chapters.

A generic building block belongs here even while one site uses it, so the
other reaches for it rather than writing its own. A component that knows about
one site's data — chapters' map, the website's people — stays in that site.

## Form controls

A text field, a combobox and chapters' date field sit next to each other in the same
forms and have to read as one control. They can't share a class — Tom Select
builds the combobox's control at runtime — so they share one rule set instead:
[`field.css`](../packages/astro/src/components/field.css), over the
`--control-*` tokens (`control` in `packages/skins/tokens.json`).

| Token                      | For                                                    |
| -------------------------- | ------------------------------------------------------ |
| `--control-padding-y`/`-x` | The space inside a control                             |
| `--control-min-width`      | The narrowest a combobox outside a row gets            |
| `--control-height`         | A control's height, stated rather than left to leading |
| `--control-button-height`  | A button's height, for the same reason                 |
| `--control-label-gap`      | A label to the control it names                        |
| `--control-focus-ring`     | The ring a focused control wears, in the accent's wash |

What the skin settles:

- **Text controls fill their column**, because the combobox beside them does;
  a native input would size to a `size` attribute nobody set.
- **Hover and focus are the accent**, never the browser default: the border
  goes to `--color-accent`, and focus adds the ring — a ring rather than a
  fill, so a focused control still reads as an input.
- **A disabled control is the page's ground with muted text**, and no opacity
  on top — Tom Select's own dimming would put the text below the contrast
  floor.

Use `<TextInput>`, `<TextArea>` and `<Combobox>` — and in chapters
`<DateField>` — rather than a raw `<input>`, `<textarea>` or `<select>`; ESLint
enforces it. The exceptions
are the inputs that wear none of this — checkbox, radio, file, hidden.

A `<Combobox>` carries a chevron at its trailing edge, drawn from two borders
in [`combobox.css`](../packages/astro/src/components/combobox.css) rather
than an image the CSP would have to admit. It is the only mark separating a
list from a text field: everything else about the two is deliberately
identical, down to the value sitting in the middle of the control (measured in
`apps/chapters/tests/e2e/form-controls.spec.ts`).

An option whose value is empty — "Choose a chapter", "None", "Any role" — stands
as the control's placeholder while it's chosen: muted, and gone as soon as
someone types. It's listed with the others, as the way back to it.

A `<RichTextArea>` is a `<TextArea>` that a script turns into an editor, for
text with formatting: bold, italic, links, one level of heading, and lists. The
editor wears the same skin, under a row of quiet `IconButton`s; a button whose
formatting the selection has is pressed, in the accent's wash. `richtext.css`
styles the text in the editor and on the page alike.

### A label, and a row of them

The skin settles what a control looks like;
[`fieldgroup.css`](../packages/astro/src/components/fieldgroup.css)
settles the space around it, behind `<Field>` and `<FieldRow>`.

`<Field>` is a label, the control it names and an optional hint, stacked
`--control-label-gap` apart. ESLint refuses a `<label for>` written anywhere
else, so the distance can't be re-decided per form. A checkbox or radio wraps
its own input and is outside this.

`<FieldRow>` lays several out side by side, and settles the two alignments a
flex row gets wrong on its own:

- **The groups line up on their controls, not on their boxes.** A label that
  wraps to two lines makes its group taller, so the row shares a bottom edge
  rather than a centre line — otherwise that field's control sits half a line
  below its neighbours'.
- **A button in the row is centred on the control line.** Bottom alignment
  would leave a taller button hanging below the fields it acts on, so it comes
  back up by half the difference — `calc((var(--control-height) -
var(--control-button-height)) / 2)`, which is why both heights are tokens.
  Change either and the alignment follows.

Fields in a row share it evenly, because a control fills its column. The
exception is `field-fixed`, for a field whose answer is short — a time, a
duration — which sizes to what its own list needs.

## Type

Headings (`h1`–`h3`) are set in the skin's head font at its `headingWeight`,
with negative tracking (`--letter-spacing-heading`) and tight leading
(`--line-height-heading`), so a two-line title reads as one block. Everything
else is the body font. Fonts are Google Fonts families, imported by the skin's
stylesheet, and asked for with `display=fallback`, so a font the browser already
has doesn't redraw the text on every page; the sites' Content-Security-Policy
(`packages/accounts/src/http/securityHeaders.ts`) admits `fonts.googleapis.com`
and `fonts.gstatic.com` for that and nothing else.

The eyebrow — `--font-size-eyebrow`, uppercase, `--letter-spacing-eyebrow`,
bold, muted — labels a stat, a card's contents or a title. It is uppercase in
CSS only, so the markup stays sentence case ([writing.md](writing.md)).

## Elevation and motion

Shadows are wide, soft and very low-opacity — a card is lifted, not floating —
and always paired with a 1px border, because on the tinted ground a shadow
alone leaves a card's top edge blurry. Hover moves color, never position:
nothing scales or lifts. `--transition` is for hover on anything interactive,
`--transition-reveal` for the one motion that moves the page around it, a field
opening, and the slower `--transition-unfold` for a block a reader opens on
purpose, such as the homepage's advantages.

## Contrast

Every text pairing the roles make clears WCAG AA (4.5:1), and the tests
re-derive that from the data, so a skin or a token change that drops a pair
below AA fails the build rather than shipping. `apps/chapters`'
`tests/unit/theme-contrast.spec.ts` holds the default skin's roles and the
chapter accents, and every skin's group 1, which is every skin's primary
button.

## HTML built as a string

An email, or a page built outside Astro, can't resolve a `var()`. It reads
`literalTheme()` (`packages/astro/src/skins/files.ts`), which gives every role
and token as a literal for a skin — the same data, so a restyle reaches it
too. A literal is never a `var()`: one would reach an inbox as that text.

## Choosing a skin

Every site, and the wiki, renders `DEFAULT_SKIN`
(`packages/astro/src/skins/default.ts`). Someone signed in can choose another at
the foot of the website's account page (`packages/astro/src/skins/SkinChooser.astro`).
The choice is a cookie for the domain the website and the chapter sites share,
so it holds on all of them; the wiki, the Squarespace pages and HTML built as a
string stay in the default.

Pages are the same for everyone, so a script in `<head>`
(`packages/astro/src/skins/pick-skin.js`) reads the cookie and draws the chosen
skin over the default before first paint. Its comment says why it writes the
stylesheet link into the document rather than changing the one there: the other
way, the page shows unstyled while the stylesheet loads.

## Changing any of this

- **A new value** is a token in `tokens.json`, or a field in `skin.json` if
  skins should differ on it — then a schema change beside it, so every skin
  must say.
- **A new role** is an entry in `ROLES`, and a reason no existing role fits.
- **A new skin** is a folder in `packages/skins` (its README says how).

Each of these is a design decision, so it is the maintainer's to make
([dev-workflow.md](dev-workflow.md#keep-the-design-small)).
