# CLAUDE.md

Guidance for working on the main website. Read [README.md](README.md) first;
repository-wide rules (branches, never pushing, commit authors) are in the
[root CLAUDE.md](../../CLAUDE.md).

## What this is

A static Astro 7 site, with no server code and no client-side framework. Pages
are in `src/pages`, the shared layout in `src/layouts/Base.astro`, and data in
`src/data` as JSON. It has no deploy or CI workflow yet.

It is meant to serve the bare domain, `sortitionusa.org`. chapter-sites' route
(`*.sortitionusa.org/*`) never matches the bare domain, but it does match
`www`, which should redirect to the bare domain. chapter-sites already lets the
bare domain frame its chapters embed (`embedParentOrigins` in
`apps/chapter-sites/src/lib/tenant/urls.ts`).

## Things that are temporary

- **Skins.** Each folder in `public/skins` is a complete visual theme, chosen by
  the yellow testing banner (`src/components/SkinTester.astro`) and listed on
  `/skins`. Once the organization picks one, the banner, `/skins`, the inline
  skin-picking script in `Base.astro`, and the unused skins go.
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
`@layer site` so any skin rule wins without needing more specificity. Colors,
fonts and component looks belong in each skin's `skin.css`, through the same
variable names (`--color-1-dark` and so on) in every skin. When a style must
beat the skin's link color, color an inner element rather than raising
specificity (see `.tile span`).

## Content

Leadership bios and chapter text are copied from published sources, not
written here. Do not write new biographical content; ask for it.
