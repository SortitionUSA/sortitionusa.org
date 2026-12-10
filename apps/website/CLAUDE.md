# CLAUDE.md

What is true of the main website alone; read the [root CLAUDE.md](../../CLAUDE.md)
first, and [README.md](README.md) for commands, CI, previews and deploys.

## What this is

An Astro 7 site, built by @astrojs/cloudflare, with no client-side framework.
It is static but for the routes rendered on request (`prerender = false`): the
chapters page and the homepage's small map (`/chapters-map.svg`), which read the
shared D1 database through the Worker's `DB` binding (`src/lib/liveDatabase.ts`),
and the photos the chapters page and the leadership and advisors pages show
from the shared people-media bucket (`src/lib/peopleMedia.ts`): `/people/`
for the people's, and `/photos/users/` for one a co-chair uploaded on chapters,
whose account's `photo_key` the chapters page reads; the subscribe page,
which shows each channel's latest post from its public feed
(`src/lib/socialLatest.ts`); the contact form (`/contact`), which keeps
each message in the same database and emails it (README.md, "The contact
form"); the invite page (`/invite`), which opens the visitor's own email
to send an invite and keeps nothing of it (README.md, "The invite page");
the account pages, the global admin under `/admin` and becoming a member at
`/join`, which sign in on chapters' accounts host and hold a session of their
own here (README.md, "Signing in"; `src/lib/accountRequest.ts`, which
`src/middleware.ts` loads only for them); and the donation form (`/donate`),
which keeps what a gift is for in the same database before the donor pays
through Stripe Checkout, and Stripe's webhook (`/donate/stripe-webhook`), which
records the payments (README.md, "The donation form"). Pages are in
`src/pages`, the shared layout in `src/layouts/Base.astro`, and data in
`src/data` as JSON — except the leadership and advisors pages' people, which the build
reads from the same database through the wrangler CLI (`src/lib/people.ts`,
through `src/lib/database.ts`), so changing one is a deploy of the site after a
change to the database, not an edit here. Chapters are what the chapter sites
themselves edit, and this site's chapters page is the organization's one
chapter map: chapters has none of its own. It reads them on request, so a
chapter's change — an import included — shows the moment it's saved. The page
shows only what a chapter makes public, so a members-only chapter's goal,
co-chairs and links, any link not marked public, and every email address stay
out of it. The map's state outlines are generated, by
`scripts/generate-state-paths.mjs` into `src/lib/statePaths.ts`. It is checked and previewed per pull request (README.md,
"CI and previews"), and deployed with the other projects, per environment
(README.md, "Staging and production").

It serves the bare domain, `sortitionusa.org`. chapters' route
(`*.sortitionusa.org/*`) never matches the bare domain, but it does match
`www`, which redirects to the bare domain through a Single Redirect rule on the
zone, added by the Bootstrap workflow (`_website-www-redirect.yml`).

## Things that are temporary

- **Skin testing.** Each folder in `packages/skins` is a complete visual theme,
  chosen by the yellow testing banner (`packages/astro`'s `SkinTester.astro`)
  and listed on `/skins`, with a style guide
  at `/guides/<skin>`. Once the organization picks one, the banner, `/skins`
  and the unused skins and their guides go, from every site that tests them.
- **Placeholder pages.** `/act` and `/coming-soon` stand in for pages not built
  yet; menu items point at them from `packages/astro/src/organization/menu.ts`,
  the menu the wiki's header shares. Join is the national sign-up on the
  accounts host (`nationalSignupUrl` in `src/lib/chapters.ts`), which ends on
  this site's `/join`;
  the other Act items (Subscribe, Shop, Donate) will live on Squarespace at `members.sortitionusa.org`, so they
  become links there rather than pages here.

## Styling rules

Every value is a token from the skin, and every page is built from
`packages/astro`'s components inside its website-style layout, per the
repository's [design system](../../docs/design-system.md). `src/layouts/Base.astro`
fills that layout's header (`src/components/Header.astro`) and footer
(`packages/astro`'s `OrganizationFooter`, shared with the chapter sites);
`src/styles/site.css` holds only this site's own components, in `@layer site`.
The default skin is `DEFAULT_SKIN` in `packages/astro/src/skins/default.ts`, shared with the chapter sites. When a style must beat a link's color,
color an inner element rather than raising specificity.

## Tests

The site is mostly static, so its content is checked by reading it, not by
tests.
`tests/e2e` only asks whether each page renders, with a skin and with nothing it
loads missing; add a page to its list rather than asserting what a page says.
The account pages need the accounts host to sign in, so they are tested in
apps/chapters' e2e suite, which runs this site beside it; here, only that they
send someone signed out to sign in.
Logic that turns data into output gets a unit test in `tests/unit`. `npm run
ci` and `npm run test:e2e` are this project's checks
([docs/dev-workflow.md](../../docs/dev-workflow.md)).

## Content

The leadership and advisors pages' people are rows in the `people` table
(`packages/database/migrations/0013_people.sql` says what each column holds).
Their photos are objects in the shared people-media bucket, named by each row
and served at `/people/<photo>`; the ones the migrations name start in
`packages/database/media/` (its README, "People media"), and `npm run dev`
serves them from there. Until something edits the table, change it with a new
migration, never by editing 0013.

Leadership bios and chapter text are copied from published sources
([docs/writing.md](../../docs/writing.md#content-we-dont-write)).
