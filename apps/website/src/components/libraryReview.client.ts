import { unmountComboboxes } from "@sortitionusa/astro/components/combobox.client";
import { mountDialogs } from "@sortitionusa/astro/components/dialog.client";
import { mountLibraryFields } from "./libraryFields.client";
import { fetchPage, sendLibraryForm } from "./libraryForm.client";

/**
 * Edits the library's items on /admin/library without leaving it. Everything it shows is the
 * page's own: an item's edit icon links to the page with that item's dialog open, and saving
 * answers with the page as it then is. This fetches those pages and takes the dialog from the
 * one, the lists from the other.
 */

const LISTS = "[data-library-lists]";
const EDITING = "[data-library-editing]";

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
    const { page } = await fetchPage(LISTS, link.href);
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
  say("");
  const saved = await sendLibraryForm(form, LISTS);
  if (!saved) return;
  form.closest("dialog")?.close();
  take(LISTS, saved.page);
  say("Saved.");
  document.querySelector<HTMLElement>(`[data-library-open="${CSS.escape(id)}"]`)?.focus();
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
