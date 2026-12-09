# Dev workflow

How a change gets from an idea to a commit, for every project in the
repository. The project-specific detail — what each test tier is for, what a
command needs installed — is in that project's CLAUDE.md and README.

## Branch, commit, stop

1. Cut a branch from `main`, in this checkout. Not a git worktree; ask first if
   you think a change needs one, and expect the answer to be no.
2. Make the change, then run its checks and reviews (below) until they pass.
3. Commit, authored with a GitHub noreply address
   (`<id>+<username>@users.noreply.github.com`) so no personal email is
   published in the history.
4. Report the branch and the commit, and stop. Pushing is the maintainer's
   step; see [CLAUDE.md](../CLAUDE.md#never-push).

Work that builds on an unmerged branch is a new branch cut from that one, so
each can be reviewed and merged in order.

## Run every check the change can affect

A change is done when every lint, typecheck, test, build and end-to-end suite
that could notice it has run and passed. A check that could not notice the
change — a project's e2e suite after a change to another project, a build
after a change to a README — proves nothing by passing, so skip it. Anything
else, run, including the slow ones: the e2e suites are the only thing that sees
what a browser does.

Run each command from the directory it belongs to.

| What changed                    | Run                                                                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `apps/chapters`                 | `npm run ci`; `npm run test:e2e` unless the change can't reach a page or a response                                     |
| `apps/website`                  | `npm run ci`; `npm run test:e2e` unless the change can't reach a page; chapters' e2e too for `/admin`, `/join`, sign-in |
| `apps/wiki`                     | `npm run ci`; `npm run test:smoke`, which needs Docker, unless the change can't reach the container                     |
| `packages/database`             | its `npm run ci`, then both apps' `npm run ci` and e2e — both read the database                                         |
| `packages/skins`                | its `npm run ci`, then the `ci` and e2e of every app that draws skins                                                   |
| `packages/astro`                | the `ci` and e2e of every app that imports it                                                                           |
| `packages/accounts`             | its `npm run ci`, then both apps' `npm run ci` and chapters' e2e, which runs the website too                            |
| `.github/workflows`             | the commands the changed workflow runs, locally, where they can run outside CI                                          |
| Markdown only (docs, CLAUDE.md) | `npx prettier --check` on the files; in `apps/chapters`, also `npm run test:unit`, whose brand-name test reads the docs |

e2e suites need a browser installed once: `npx playwright install chromium`.

When a check fails for a reason unrelated to the change — a flaky test, a
missing local binding — say so in the report with the output, rather than
passing over it or "fixing" the test.

## Review every non-trivial change

A change is trivial if it alters no behavior and no decision: a typo, a
comment's wording, a formatting fix. Anything else gets three reviews of the
branch's diff against `main` once its checks pass, in this order:

1. `/simplify` — reuse, simplification, and altitude. It applies its fixes;
   read them.
2. `/code-review` — correctness. Fix what it finds, or say why a finding is
   wrong.
3. `/security-review` — the change as an attacker would read it.

Re-run the checks after any fix a review prompts. The report names the reviews
that ran and anything a review raised that was left unfixed, with why.

## Keep the design small

Every component, token, prop, variant and rule is something the next person has
to learn and keep consistent. Before adding one:

- **Reuse first.** Look for the component, token or helper that already does
  the job, in the project and in `packages/`. A near-duplicate of something
  that exists is the most common way the design grows by accident.
- **Styles are tokens.** A color, space, font size, radius, shadow or duration
  comes from a design token, and tokens are data in `packages/skins`. A literal
  `16px` or `#2d5f3a` in a component is a second copy of a decision.
- **One place per decision.** A value, a rule or a list lives in one file and
  everything else reads it. If two places would have to agree, make one of them
  derive from the other.
- **Enforce what matters.** A rule only a doc states drifts back one change at
  a time; when a rule is load-bearing, make a lint or a test hold it, the way
  the projects' ESLint configs and contrast tests do.
- **A new design decision is the maintainer's.** A new visual variant, a new
  token family or a new kind of page is a question to ask, not a choice to
  make in passing.
