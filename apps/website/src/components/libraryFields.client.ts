import { mountComboboxes } from "@sortitionusa/astro/components/combobox.client";
import { shrinkPhotoOnChoose } from "@sortitionusa/astro/components/photoResize.client";
import { mountReveals } from "@sortitionusa/astro/components/reveal.client";
import { videoOf } from "../lib/library";

/** Keeps a field required except while the link is to a video on a service that gives it (`data-looks-up`). */
function requireUnlessLookedUp(field: HTMLInputElement): void {
  const { form } = field;
  if (!form) return;
  const services = field.dataset.looksUp?.split(" ") ?? [];
  const update = () => {
    const typed = new FormData(form);
    const video = typed.get("kind") === "video" ? videoOf(String(typed.get("url")).trim()) : null;
    field.required = !(video && services.includes(video.service));
  };
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  update();
}

/** Readies every LibraryFields.astro in the page that isn't yet, one put there later included. */
export function mountLibraryFields(): void {
  mountComboboxes();
  mountReveals();

  // Required here rather than in the markup: with no script both fields show for every kind, and
  // not every kind has a length or an image. Closed, a field is disabled, which nothing requires.
  for (const field of document.querySelectorAll<HTMLInputElement>("[data-looks-up]")) {
    if (field.dataset.mounted) continue;
    field.dataset.mounted = "1";
    if (field.dataset.libraryImage !== "held") requireUnlessLookedUp(field);
    if (field.type === "file") shrinkPhotoOnChoose(field.id);
  }
}
