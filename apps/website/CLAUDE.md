# CLAUDE.md

Guidance for working on the main website. Read [README.md](README.md) first;
repository-wide rules (branches, never pushing, commit authors) are in the
[root CLAUDE.md](../../CLAUDE.md).

## What this is

A static Astro 7 site, with no server code and no client-side framework. Pages
are in `src/pages`, the shared layout in `src/layouts/Base.astro`, and data in
`src/data` as JSON. It is checked and previewed per pull request (README.md,
"CI and previews") but has no staging or production deploy yet.

It is meant to serve the bare domain, `sortitionusa.org`. chapter-sites' route
(`*.sortitionusa.org/*`) never matches the bare domain, but it does match
`www`, which should redirect to the bare domain. chapter-sites already lets the
bare domain frame its chapters embed (`embedParentOrigins` in
`apps/chapter-sites/src/lib/tenant/urls.ts`).

## Things that are temporary

- **Skins.** Each folder in `packages/skins` is a complete visual theme, chosen
  by the yellow testing banner (`src/components/SkinTester.astro`) and listed on
  `/skins`. Once the organization picks one, the banner, `/skins`, the inline
  skin-picking script in `Base.astro`, and the unused skins go — from this site.
  Whether they leave `packages/skins` is for the other projects using them.
- **Chapter data.** `src/lib/chapters.ts` reads a published Google Sheet at
  build time. It will read chapter-sites' D1 database instead (through an
  endpoint chapter-sites does not have yet), and only that file should need to
  change: pages use only `getChapters()` and the `Chapter` type.
- **Placeholder pages.** `/act` and `/coming-soon` stand in for pages not built
  yet; menu items point at them from `src/components/Header.astro`. The Act
  items (Join, Subscribe, Invite, Shop, Donate) will live on Squarespace at
  `members.sortitionusa.org`, so they become links there rather than pages here.

## Styling rules

`src/styles/site.css` holds layout shared by every skin, inside
`@layer site` so any skin rule wins without needing more specificity. A skin is
data (`packages/skins`), rendered into its stylesheet by `skinCss()` in
`src/lib/skinFiles.ts`: the colors and fonts come from the skin, and the
component looks drawn from them are written once there, through the same
variable names (`--color-1-dark` and so on) for every skin. Something only one
skin should look like is a new field in `skin.schema.json`, not a branch in the
template. When a style must
beat the skin's link color, color an inner element rather than raising
specificity (see `.tile span`).

## Tests

The site is static, so its content is checked by reading it, not by tests.
`tests/e2e` only asks whether each page renders, with a skin and with nothing it
loads missing; add a page to its list rather than asserting what a page says.
Logic that turns data into output gets a unit test in `tests/unit`. Run
`npm run ci` before calling a change done.

## Content

The leadership page's people are in `src/data/team.json` and `advisors.json`,
and copied into the shared database by
`packages/database/migrations/0013_people.sql`, which the site will read them
from instead. Until it does, change both — `tests/unit/people.spec.ts` fails
while they differ — and change the database with a new migration, never by
editing 0013.

Leadership bios and chapter text are copied from published sources, not
written here. Do not write new biographical content; ask for it.
