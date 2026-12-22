// Heard on the document, capturing since these events don't bubble, so that a dialog put in the
// page later is served as well.
const dialogOf = (event: Event) =>
  event.target instanceof HTMLDialogElement && event.target.matches(".dialog") ? event.target : null;

// The dialog a button opening another sits in closes, so the new one takes its place.
function closeOpener(button: Element | null, opened: HTMLDialogElement) {
  const from = button?.closest("dialog");
  if (from && from !== opened && from.open) from.close();
}

let mounted = false;

/**
 * Serves every Dialog.astro in the page, and opens those that open as it loads. Dialog.astro calls
 * it where one is rendered; a page that puts one in later calls it too.
 */
export function mountDialogs(): void {
  if (mounted) return;
  mounted = true;

  // However it opened, focus goes to its close button. showModal does that itself, but not for a
  // dialog the page opens as it loads from a hash naming it: going to the hash's element then
  // focuses the <dialog>.
  document.addEventListener(
    "toggle",
    (event) => {
      if ((event as ToggleEvent).newState === "open")
        dialogOf(event)?.querySelector<HTMLElement>("[autofocus]")?.focus();
    },
    true,
  );
  for (const dialog of document.querySelectorAll<HTMLDialogElement>("dialog[data-open-on-load]")) {
    dialog.showModal();
  }
  document.addEventListener(
    "close",
    (event) => {
      const href = dialogOf(event)?.dataset.closeHref;
      if (href !== undefined) history.replaceState(null, "", href);
    },
    true,
  );

  if ("command" in HTMLButtonElement.prototype) {
    document.addEventListener(
      "command",
      (event) => {
        const { command, source } = event as Event & { command: string; source: Element | null };
        const dialog = dialogOf(event);
        if (dialog && command === "show-modal") closeOpener(source, dialog);
      },
      true,
    );
  } else {
    document.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>("button[commandfor]");
      if (!button) return;
      const dialog = document.getElementById(button.getAttribute("commandfor") ?? "");
      if (!(dialog instanceof HTMLDialogElement)) return;
      const command = button.getAttribute("command");
      if (command === "show-modal") {
        closeOpener(button, dialog);
        dialog.showModal();
      } else if (command === "close") dialog.close();
    });
  }
}
