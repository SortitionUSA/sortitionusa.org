import { unmountComboboxes } from "@sortitionusa/astro/components/combobox.client";
import { mountLibraryFields } from "./libraryFields.client";

/**
 * Edits the library's items in place on /admin/library. Everything it shows is the page's own:
 * an item's edit icon links to the page with that item's form in its place, and saving answers
 * with the page as it then is. This fetches those pages and takes from each the one item it is
 * about, so nothing else on the page is lost, another item's half-made edit included. With no
 * script the same links and forms load the pages whole.
 */

const itemOf = (page: Document, id: string) => page.getElementById(`item-${id}`);

async function reviewPage(url: string, init?: RequestInit): Promise<Document> {
  const response = await fetch(url, init);
  const page = new DOMParser().parseFromString(await response.text(), "text/html");
  // Somewhere else's page: logged out, say, or no longer a librarian.
  if (!page.querySelector("[data-library-status]")) throw new Error(`No library review at ${response.url}`);
  return page;
}

/** Puts an item here as it is in `page`, in the list it is in there: another kind's, once its kind is changed. */
function place(id: string, page: Document): HTMLElement | null {
  const old = itemOf(document, id);
  const fresh = itemOf(page, id);
  const list = fresh?.parentElement?.id;
  const before = fresh?.previousElementSibling?.id;
  if (old) unmountComboboxes(old);
  if (!fresh || !list) {
    old?.remove();
    return null;
  }
  if (old?.parentElement?.id === list) {
    old.replaceWith(fresh);
  } else {
    old?.remove();
    const neighbor = before ? document.getElementById(before) : null;
    if (neighbor) neighbor.insertAdjacentElement("afterend", fresh);
    else document.getElementById(list)?.insertAdjacentElement("afterbegin", fresh);
  }
  mountLibraryFields();
  return fresh;
}

function say(message: string): void {
  const status = document.querySelector("[data-library-status]");
  if (status) status.textContent = message;
}

/** An item's form, or the item again on Cancel. */
async function open(link: HTMLAnchorElement, id: string): Promise<void> {
  // A second click while the first is answered would put a fresh form over one being typed in.
  const old = itemOf(document, id);
  if (old?.ariaBusy === "true") return;
  if (old) old.ariaBusy = "true";
  try {
    const item = place(id, await reviewPage(link.href));
    if (!item) say("That item is no longer in the library.");
    item?.querySelector<HTMLElement>('[name="title"], [data-library-open]')?.focus();
  } catch {
    location.assign(link.href);
  }
}

async function save(form: HTMLFormElement, id: string): Promise<void> {
  const problem = form.querySelector<HTMLElement>("[data-library-problem]");
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const refuse = (...reason: Node[]) => {
    problem?.replaceChildren(...reason);
    problem?.scrollIntoView({ block: "center" });
    if (button) button.disabled = false;
  };

  const body = new FormData(form);
  // Disabled, it keeps Enter in a field from sending the form again too.
  if (button) button.disabled = true;
  say("");
  try {
    const page = await reviewPage(form.action, { method: "POST", body });
    // What was typed stays in this form; only the reason comes from the page: from the item's
    // form there, or from the page itself if the item has gone.
    const reason = page.querySelector("[data-library-problem]")?.children;
    if (reason?.length) return refuse(...reason);
    const item = place(id, page);
    say("Saved.");
    item?.querySelector<HTMLElement>("[data-library-open]")?.focus();
  } catch {
    const failed = document.querySelector<HTMLTemplateElement>("[data-library-failed]");
    refuse(...(failed ? [failed.content.cloneNode(true)] : []));
  }
}

export function mountLibraryReview(): void {
  document.addEventListener("click", (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-library-open]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void open(link, link.dataset.libraryOpen!);
  });
  document.addEventListener("submit", (event) => {
    const form = event.target as HTMLFormElement;
    const id = form.dataset.libraryForm;
    if (!id) return;
    event.preventDefault();
    void save(form, id);
  });
}
