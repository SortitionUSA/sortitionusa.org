import { dotColor, dotIndexOf, initialsOf, portraitSrc } from "./portrait";

/** Who is signed in, as a page learns it after loading: their address, public name and photo. */
export interface SignedInAccount {
  email: string;
  name: string | null;
  photo: string | null;
  /** Whether they are a global admin, which shows the menu's link to the admin area. */
  globalAdmin?: boolean;
}

/**
 * Names who is signed in in a `pending` AccountMenu, as the server would have drawn it, and shows
 * it. The portrait is filled as Portrait draws one — their photo, or else the silhouette it
 * already has (or, for a portrait without one, their name's initials) — and its new parts carry
 * the portrait's own scoping attributes, so Portrait's styles reach them.
 */
export function fillAccountMenu(menu: HTMLElement, account: SignedInAccount): void {
  const name = menu.querySelector<HTMLElement>(".account-name");
  if (name) {
    name.textContent = account.name;
    name.hidden = account.name === null;
  }
  const email = menu.querySelector<HTMLElement>(".account-email");
  if (email) email.textContent = account.email;

  const portrait = menu.querySelector<HTMLElement>(".portrait");
  if (portrait) {
    portrait.setAttribute("style", dotColor(dotIndexOf(account.name ?? "")));
    if (account.name) portrait.dataset.tooltip = account.name;
    const initials = account.name ? initialsOf(account.name) : "";
    let picture: HTMLElement | null = null;
    if (account.photo) {
      const img = document.createElement("img");
      img.src = portraitSrc(account.photo, "small");
      img.alt = "";
      img.decoding = "async";
      picture = img;
    } else if (initials && !portrait.hasAttribute("data-silhouette")) {
      picture = document.createElement("span");
      picture.className = "initials";
      picture.dataset.initials = initials;
    }
    if (picture) {
      for (const { name } of portrait.attributes) {
        if (name.startsWith("data-astro-cid-")) picture.setAttribute(name, "");
      }
      portrait.replaceChildren(picture);
    }
  }

  const admin = menu.querySelector<HTMLElement>(".account-admin");
  if (admin) admin.hidden = account.globalAdmin !== true;

  menu.hidden = false;
  delete menu.dataset.pending;
}
