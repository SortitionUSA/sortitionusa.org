/**
 * An item of NavMenu.astro, which says what each field does. In a .ts file of its own so that
 * TypeScript outside Astro can read it: the menu and the bands built as strings
 * (../organization/) are checked by a site's tsc, which can't follow an import from .astro.
 */
export interface NavItem {
  label: string;
  href?: string;
  pending?: boolean;
  items?: NavItem[];
  show?: "signed-in" | "signed-out";
}
