import { dotColor, dotIndexOf, initialsOf } from "./portrait";

/** Who is signed in, as a page learns it after loading: their address, public name and photo. */
export interface SignedInAccount {
  email: string;
  name: string | null;
  photo: string | null;
}

/**
 * Names who is signed in in a `pending` AccountMenu, as the server would have drawn it, and shows
 * it. The portrait is filled as Portrait draws one — their photo, or else their name's initials,
 * or else the plain figure it already has — and its new parts carry the portrait's own scoping
 * attributes, so Portrait's styles reach them.
 */
export function fillAccountMenu(menu: HTMLElement, account: SignedInAccount): void {
  const label = account.name ?? account.email;
  const text = menu.querySelector<HTMLElement>(".person-text > span:first-child");
  if (text) text.textContent = label;
  const email = menu.querySelector<HTMLElement>(".account-email");
  if (email) {
    email.textContent = account.email;
    email.hidden = account.name === null;
  }

  const portrait = menu.querySelector<HTMLElement>(".portrait");
  if (portrait) {
    portrait.setAttribute("style", dotColor(dotIndexOf(account.name ?? "")));
    const initials = account.name ? initialsOf(account.name) : "";
    let picture: HTMLElement | null = null;
    if (account.photo) {
      const img = document.createElement("img");
      img.src = account.photo;
      img.alt = "";
      img.decoding = "async";
      picture = img;
    } else if (initials) {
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

  menu.hidden = false;
  delete menu.dataset.pending;
}
