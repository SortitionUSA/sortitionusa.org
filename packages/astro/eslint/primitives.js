/*
 * The raw elements a site writes only through packages/astro's components, as entries for
 * ESLint's `no-restricted-syntax`. The components are the only place these elements are
 * spelled out, so the tokens, the type scale and the spacing all come from one file; a raw
 * element renders as browser chrome beside them, and nothing about that fails until someone
 * looks at the page. A project spreads these into its own rule, after any of its own:
 *
 *   "no-restricted-syntax": ["error", ...PRIMITIVES, ...projectEntries]
 *
 * and exempts the files that render the element in question — the components themselves.
 */
const use = (component, instead, usage = component) =>
  `Use <${usage}> from @sortitionusa/astro/components/${component}.astro rather than ${instead}.`;

export const PRIMITIVES = [
  {
    selector: 'JSXOpeningElement > JSXIdentifier[name="button"]',
    message: use("Button", "a raw <button>"),
  },
  {
    selector: "JSXOpeningElement > JSXIdentifier[name=/^h[1-6]$/]",
    message: use("Heading", "a raw heading", "Heading level={n}"),
  },
  {
    selector: 'JSXOpeningElement > JSXIdentifier[name="a"]',
    message: use("Link", "a raw <a>"),
  },
  {
    selector: 'JSXOpeningElement > JSXIdentifier[name="nav"]',
    message: use("NavMenu", "a raw <nav>"),
  },
  {
    selector: 'JSXOpeningElement > JSXIdentifier[name="table"]',
    message: use("Table", "a raw <table>"),
  },
  {
    selector: 'JSXOpeningElement > JSXIdentifier[name="figure"]',
    message: use("Figure", "a raw <figure>"),
  },
  {
    // Everything a person types into, which is every input except the ones that wear none
    // of the control skin: a checkbox, a radio, a file picker, a hidden field, and a date or
    // time, which a project gives a picker of its own. An input with no type at all is a
    // text input, and is caught here.
    selector:
      'JSXOpeningElement[name.name="input"]:not(:has(JSXAttribute[name.name="type"][value.value=/^(hidden|checkbox|radio|file|date|time|submit|button|reset|image)$/]))',
    message: use("TextInput", "a raw text input"),
  },
  {
    selector: 'JSXOpeningElement > JSXIdentifier[name="select"]',
    message: use("Combobox", "a raw <select>"),
  },
  {
    selector: 'JSXOpeningElement > JSXIdentifier[name="textarea"]',
    message: use("TextArea", "a raw <textarea>"),
  },
  {
    // A label and the control it names are a pair, and how far apart they sit is one
    // decision rather than each form's own. `for` is what names the shape: a checkbox or
    // radio wraps its own input instead, wears none of the control skin, and is not what
    // <Field> is for.
    selector: 'JSXOpeningElement[name.name="label"] > JSXAttribute[name.name="for"]',
    message: use("Field", "a <label for> of your own"),
  },
  {
    // A browser's own title tooltip is unstyled, waits, and never shows to a keyboard or a
    // touch. An iframe's title is something else, its accessible name, and stays.
    selector:
      'JSXOpeningElement[name.name=/^[a-z]/]:not([name.name="iframe"]) > JSXAttribute[name.name="title"]',
    message:
      "Use data-tooltip rather than title (@sortitionusa/astro/components/tooltip.client.ts), with the same words given to assistive technology another way.",
  },
];
