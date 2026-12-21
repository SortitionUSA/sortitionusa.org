import { actions } from "astro:actions";

/**
 * A member's checklist (the members' home, the chapter start guide): each item's checkbox saves as
 * it's ticked, without leaving the page, and moves the checklist's progress bar on. Each item is a
 * form for members.checkItem whose Save button, shown without scripts, does the same by loading
 * the page again. If saving fails, the box goes back to how it was and the checklist says so.
 * A checklist may be split over several sections of a page, each its own `data-checklist` naming
 * the same progress bar, which counts them all.
 */
export function mountChecklists(): void {
  for (const list of document.querySelectorAll<HTMLElement>("[data-checklist]")) {
    const progress = document.querySelector<HTMLElement>(list.dataset.checklist!);
    const error = list.querySelector<HTMLElement>(".checklist-error");
    const count = () =>
      document.querySelectorAll(
        `[data-checklist="${CSS.escape(list.dataset.checklist!)}"] input[data-checklist-item]:checked`,
      ).length;

    for (const box of list.querySelectorAll<HTMLInputElement>("input[data-checklist-item]")) {
      box.addEventListener("change", async () => {
        const item = box.closest<HTMLElement>("[data-item]");
        item?.classList.toggle("done", box.checked);
        progress?.dispatchEvent(new CustomEvent("progress:set", { detail: count() }));
        if (error) error.hidden = true;
        const { error: failed } = await actions.members.checkItem(new FormData(box.form!));
        if (!failed) return;
        box.checked = !box.checked;
        item?.classList.toggle("done", box.checked);
        progress?.dispatchEvent(new CustomEvent("progress:set", { detail: count() }));
        if (error) error.hidden = false;
      });
    }
  }
}
