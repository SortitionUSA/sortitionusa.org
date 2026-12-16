# Code style

What every project's code has in common. Formatting is each project's
Prettier and ESLint config; `npm run lint` there is the arbiter.

## Comments explain why, and there are few of them

The codebase records the reasoning behind non-obvious choices, especially
security ones, in comments next to the code. Many of those guards look
removable until you read the comment. If you change such code, update the
comment or explain why the reasoning no longer holds — and if you find yourself
deleting a guard because it seems redundant, read the comment first; it
usually names the attack.

That is the whole budget. A comment earns its place by saying something
surprising that the code can't say itself; if it restates the lines, delete it
and let a better name carry the meaning. Never comment on the code's past —
what it used to do, that something moved, why it changed. Git history holds
that, and describing a version the reader can't see only misleads.

## Docs are written the same way

A doc says what is true now and why, not how it got that way. When a change
makes a doc wrong, the change fixes the doc. A rule that applies to more than
one project belongs in this folder, not repeated in each project's CLAUDE.md.

## Shared data is data

A package under `packages/` holds data — JSON with a schema beside it, or the
database's SQL migrations — or, for `packages/astro` and `packages/accounts`,
source the projects import as-is, and never a build of its own. Each project
turns it into what it needs, and checks only what it makes of it; the package
checks itself.
