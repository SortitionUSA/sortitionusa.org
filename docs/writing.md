# Writing

The conventions for copy in every project — page text, headings, nav labels,
email, alt text, seed data and docs. A stylesheet holds the tokens honest;
copy has only this page and the brand-name test.

## The name is **Sortition USA** — two words

In anything a person reads, the organization is `Sortition USA`. Not
`SortitionUSA`, not `Sortition-USA`, not `SUSA`, and not `sortition USA`. It's a
proper noun with a space in it, and the closed-up form reads as a domain name
rather than as an organization.

The closed-up spelling survives only where a space is illegal or meaningless,
and none of those are prose:

| Closed-up form is correct                                                                          | Because                   |
| -------------------------------------------------------------------------------------------------- | ------------------------- |
| `sortitionusa.org`, `sortitionusa.dev`, `sortitionusa-previews.dev`, `sortitionusa-test.localhost` | they're hostnames         |
| repo, package, CSS class, and database id names                                                    | identifiers, not language |

`apps/chapters/tests/unit/brand-name.spec.ts` scans chapters' sources, docs and
e2e tests, this folder, and the root README and CLAUDE.md, for the closed-up
spelling outside a hostname and fails on it. A naming rule nothing checks is a
naming rule that drifts back one PR at a time.

## Sentence case, always

Headings, buttons, labels, page titles and nav items are sentence case: `Add a
chapter`, `Pending membership requests`, `Log out`. Not Title Case, and not
ALL CAPS in the markup — an uppercase eyebrow is a CSS treatment, so the text
stays sentence case in the HTML and screen readers and search results get the
readable form.

Proper nouns keep their capitals inside a sentence-cased string — a chapter's
`display_name` and `Sortition USA` itself, as in `Log in to DC Chapter` and
`Log in to Sortition USA`. Sentence case governs the words we choose, not
the names we're printing.

## Auth verbs are two words; the nouns are hyphenated

`Log in`, `Log out` and `Sign up` are what a button says, because they're verbs.
`sign-in` and `sign-up` are hyphenated when they name the thing: `Confirm your
sign-up`, `That sign-in link had already been used`. `Login`, `Signin` and
`Signup` as single words appear nowhere in copy — they're reserved for route
paths (`/login`, `/signup`) and identifiers.

We log people **in**, not **on**, and there is no "register" or "create an
account" anywhere: the flow is a magic link, so `Sign up` and `Log in` are the
only two words for it.

## Chapter, lowercase

`chapter` is a common noun — `the DC chapter`, `your chapter`, `chapter
settings`. It's only capitalized as part of a chapter's own `display_name`
(`DC Chapter`), which is the chapter's to choose and ours to render verbatim.
Never invent a chapter's name in copy; read `display_name` and print it.

It's `chapter`, not `local chapter`: a local chapter is one that covers a
locality, like Los Angeles, as against a state's, so the phrase is only for
telling the two apart.

## Content we don't write

Biographies, chapter descriptions and other text about real people and groups
are copied from published sources, not written here. Ask for them.

Beyond a heading or a label of a word or two, every word a visitor reads is
written by a person, not drafted by an assistant. Where a page needs text no
one has written yet, it says `[add detail]` until someone does.
