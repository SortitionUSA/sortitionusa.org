# Accounts

The accounts, roles and sign-in that apps/chapters and apps/website share,
imported as-is: no build of its own, like [packages/astro](../astro/README.md).
What reads or writes the shared D1 database
([packages/database](../database/README.md)) does so through a `D1Database` its
caller passes in, and nothing reads a Worker's bindings itself.

| Path               | What it is                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `src/auth/`        | Sessions, magic-link tokens, SSO handoffs and alignment, the account-switch prompt, cookie options                  |
| `src/accounts/`    | A person's profile, photo and who sees them (`visibility.ts`), becoming a member, revoking, admin notices           |
| `src/rbac/`        | Capabilities and the checks against them                                                                            |
| `src/db/`          | The queries, by table                                                                                               |
| `src/selections/`  | Choosing members at random: the groups, who can be selected, and the draw                                           |
| `src/oidc/`        | What the wiki's sign-in needs: its client, ID tokens, back-channel logout                                           |
| `src/chapters/`    | Chapters: their levels, states, links, co-chairs, resources, reserved subdomains, the import                        |
| `src/squarespace/` | Keeping a member's mailing-list contact in step                                                                     |
| `src/tenant/`      | Paths and return paths, read the same way on every host                                                             |
| `src/http/`        | The security headers chapters and the website's account pages carry, and retrying a request sent after the response |
| `src/time/`        | Reading the timestamps SQLite stores                                                                                |
| `src/*.ts`         | Ids, `Refusal` (a reason to tell the person asking), and numbers spelled as copy spells them                        |

Who signs in where is apps/chapters' [docs/auth.md](../../apps/chapters/docs/auth.md):
the accounts host signs everyone in, and hands each chapter and the main
website a session of its own.

## Using it from a project

As packages/astro is used: a path alias, `@sortitionusa/accounts/…`, onto
`src/` in the project's `tsconfig.json` and Vitest config, the package in its
Astro config's `vite.server.fs.allow`, and `astro` deduped. A project's deploy
installs only its own dependencies, so this package has none at run time: its
`package.json` lists only what checking it needs.

Cookies are taken as the structural `Cookies` in `src/auth/cookieOptions.ts`
rather than Astro's `AstroCookies`, which would be this package's copy of
Astro's types and not the project's.

## Checking it

```sh
npm ci
npm ci --prefix ../astro   # its source, which this imports, is typechecked too
npm run ci   # eslint, prettier, tsc
```

`accounts-pull-request.yml` runs the same on every pull request that touches
it. Its behavior is tested where it runs: apps/chapters' unit, integration
and e2e suites, and apps/website's, so a change here runs those too
([docs/dev-workflow.md](../../docs/dev-workflow.md)).
