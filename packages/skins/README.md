# Skins

The Sortition USA visual themes, as data any project can read: no build, no
language. Each folder is one skin.

| File               | What it holds                                                                                               | Shape                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `<skin>/skin.json` | Name, style guide, fonts, heading weight, button radius, warning group, five color groups, fifteen grays    | [skin.schema.json](skin.schema.json)        |
| `<skin>/logo.json` | The words "Sortition USA" as outlines in the skin's heading font, for both logo layouts                     | [logo.schema.json](logo.schema.json)        |
| `tokens.json`      | What every skin shares: space, type, radius, shadow, opacity, motion, widths, links, controls, error colors | [tokens.schema.json](tokens.schema.json)    |
| `mark.json`        | The ring of dots every skin's logo shares, each naming a color group                                        | rings of `{ x, y, color }`, innermost first |

A skin holds tokens, not CSS. What a token is used for — which elements are set
in the heading font, what a button looks like with the skin's radius — belongs
to the code drawing it. [packages/astro](../astro/) renders each skin, with
`tokens.json`, into a stylesheet of custom properties and six SVGs
(`packages/astro/src/skins/files.ts`); every site links them, and the
repository's [design system](../../docs/design-system.md) says how they are
used.

Logos are drawn, not stored. A dot is filled with its color group's `dark`
shade, and a word with the gray it names, so recoloring a skin recolors its
logo. The favicon is the innermost ring alone.

Each logo also has a dark version, on a box of the skin's `charcoal`: its dots
take each group's `base` shade, and its words `white` for `ink` and `silver` for
`graphite`.

## Adding a skin

1. Copy a folder and rename it in lowercase words joined by hyphens, like
   `my-skin`. The folder name is the skin's id in URLs (`/skins/my-skin/skin.css`).
2. In `skin.json`, set its `name`, its style guide's `letter` (skins are listed
   in letter order, one per letter), and its fonts and colors. Fonts
   are Google Fonts families; `weights` lists what to load, and is empty for a
   family that comes in one.
3. A new heading font means new outlines in `logo.json`: the words are paths,
   not text, so the logo draws without the font. Keep the layout the same and
   replace each path's `d`; for the horizontal logo, `width` is the box's width
   once the words fit.
4. Run `npm ci && npm run ci` here, which checks formatting and fails on a skin
   the schemas don't accept, as `skins-pull-request.yml` does on every pull
   request. Then run the website (`apps/website/README.md`) to see it, and
   the unit tests of both apps, which check that every skin defines what they
   read; chapters' also check its contrast.
