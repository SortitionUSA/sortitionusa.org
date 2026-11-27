# website

The main Sortition USA website: a static Astro 7 site, meant to serve the bare
domain, `sortitionusa.org`. Not deployed yet, and not yet wired to
[chapter-sites](../chapter-sites/)' chapter data.

Needs Node 26.8.1 (see `.nvmrc`), the same as chapter-sites. Run commands from this directory.

```sh
nvm use
npm install
npm run dev      # localhost:4321
npm run build    # outputs to dist/
npm run ci       # lint, typecheck and build, as CI should
npm run lint:fix # ESLint --fix and Prettier --write
```

## Skins

Each folder in `public/skins` is a skin, and appears in the skin testing dropdown automatically. It holds:

- `skin.css`: starts with a comment naming the skin, like `/* Mushroom forest (style guide E) */`; then fonts, header sizes, five color groups, grayscale, buttons, and any other styles
- `logo-large.svg`, `logo-horizontal.svg`, `favicon.svg`: the logo in the skin's colors

To make one, copy an existing folder, rename it, change the name in the first line of `skin.css`, edit the rest, and replace the `fill` colors in the SVGs. Keep the variable names the same. The words in the logos are outlines, so changing their font means redrawing them. Restart the dev server to list a new folder.

Link to a particular skin with `/?skin=my-skin`.
