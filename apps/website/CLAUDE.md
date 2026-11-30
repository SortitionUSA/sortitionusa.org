# CLAUDE.md

What is true of the main website alone; read the [root CLAUDE.md](../../CLAUDE.md)
first, and [README.md](README.md) for commands, CI, previews and deploys.

## What this is

A static Astro 7 site, with no client-side framework and one route of server
code: `worker/index.ts` serves the people's photos from the shared
people-media bucket, and the static build is everything else. Pages
are in `src/pages`, the shared layout in `src/layouts/Base.astro`, and data in
`src/data` as JSON — except the leadership page's people and the chapters page's
chapters, which the build reads from the shared D1 database (`src/lib/people.ts`,
`src/lib/chapters.ts`, both through `src/lib/database.ts`), so changing one is a
deploy of the site after a change to the database, not an edit here. Chapters
are what the chapter sites themselves edit, and this site's chapters page is
the organization's one chapter map: chapters has none of its own. The build
shows only what a chapter makes public, so a members-only chapter's goal,
co-chairs and links, any link not marked public, and every email address stay
out of it. The map's state outlines are generated, by
`scripts/generate-state-paths.mjs` into `src/lib/statePaths.ts`. It is checked and previewed per pull request (README.md,
"CI and previews"), and deployed with the other projects, per environment
(README.md, "Staging and production").

It is meant to serve the bare domain, `sortitionusa.org`. chapters' route
(`*.sortitionusa.org/*`) never matches the bare domain, but it does match
`www`, which redirects to the bare domain through a Single Redirect rule on the
zone, added by the Bootstrap workflow on staging
(`_website-www-redirect.yml`; production waits for its website to move).

## Things that are temporary

- **Skins.** Each folder in `packages/skins` is a complete visual theme, chosen
  by the yellow testing banner (`src/components/SkinTester.astro`) and listed on
  `/skins`, each with a style guide at `/guides/<skin>`. Once the organization
  picks one, the banner, `/skins`, the inline skin-picking script in
  `Base.astro`, and the unused skins and their guides go — from this site.
  Whether they leave `packages/skins` is for the other projects using them.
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
specificity.

## Tests

The site is static, so its content is checked by reading it, not by tests.
`tests/e2e` only asks whether each page renders, with a skin and with nothing it
loads missing; add a page to its list rather than asserting what a page says.
Logic that turns data into output gets a unit test in `tests/unit`. `npm run
ci` and `npm run test:e2e` are this project's checks
([docs/dev-workflow.md](../../docs/dev-workflow.md)).

## Content

The leadership page's people are rows in the `people` table
(`packages/database/migrations/0013_people.sql` says what each column holds).
Their photos are objects in the shared people-media bucket, named by each row
and served at `/people/<photo>`; the ones the migrations name start in
`packages/database/media/` (its README, "People media"), and `npm run dev`
serves them from there. Until something edits the table, change it with a new
migration, never by editing 0013.

Leadership bios and chapter text are copied from published sources
([docs/writing.md](../../docs/writing.md#content-we-dont-write)).
