import { unmountComboboxes } from "@sortitionusa/astro/components/combobox.client";
import { mountDialogs } from "@sortitionusa/astro/components/dialog.client";
import { mountLibraryFields } from "./libraryFields.client";

/**
 * Edits the library's items on /admin/library without leaving it. Everything it shows is the
 * page's own: an item's edit icon links to the page with that item's dialog open, and saving
 * answers with the page as it then is. This fetches those pages and takes the dialog from the
 * one, the lists from the other.
 */

const LISTS = "[data-library-lists]";
const EDITING = "[data-library-editing]";

async function reviewPage(url: string, init?: RequestInit): Promise<Document> {
  const response = await fetch(url, init);
  const page = new DOMParser().parseFromString(await response.text(), "text/html");
  // Somewhere else's page: logged out, say, or no longer a librarian.
  if (!page.querySelector(LISTS)) throw new Error(`No library review at ${response.url}`);
  return page;
}

/** Puts part of a fetched page in the place of the same part of this one. */
function take(part: string, page: Document): void {
  const old = document.querySelector<HTMLElement>(part);
  const fresh = page.querySelector<HTMLElement>(part);
  if (!old || !fresh) return;
  unmountComboboxes(old);
  old.replaceWith(fresh);
}

function say(message: string): void {
  const status = document.querySelector("[data-library-status]");
  if (status) status.textContent = message;
}

let opening = false;

async function open(link: HTMLAnchorElement): Promise<void> {
  if (opening) return;
  opening = true;
  try {
    const page = await reviewPage(link.href);
    take(EDITING, page);
    const dialog = document.querySelector<HTMLDialogElement>(`${EDITING} dialog`);
    if (!dialog) {
      take(LISTS, page);
      say("That item is no longer in the library.");
      return;
    }
    mountLibraryFields();
    dialog.showModal();
    // Its first field is a combobox, whose hidden <select> would be focused.
    dialog.querySelector<HTMLElement>('[name="title"]')?.focus();
  } catch {
    location.assign(link.href);
  } finally {
    opening = false;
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
    form.closest("dialog")?.close();
    take(LISTS, page);
    say("Saved.");
    document.querySelector<HTMLElement>(`[data-library-open="${CSS.escape(id)}"]`)?.focus();
  } catch {
    const failed = document.querySelector<HTMLTemplateElement>("[data-library-failed]");
    refuse(...(failed ? [failed.content.cloneNode(true)] : []));
  }
}

export function mountLibraryReview(): void {
  mountDialogs();
  document.addEventListener("click", (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-library-open]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void open(link);
  });
  document.addEventListener("submit", (event) => {
    const form = event.target as HTMLFormElement;
    const id = form.dataset.libraryForm;
    if (!id) return;
    event.preventDefault();
    void save(form, id);
  });
}
