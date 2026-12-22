import { mountComboboxes } from "@sortitionusa/astro/components/combobox.client";
import { shrinkPhotoOnChoose } from "@sortitionusa/astro/components/photoResize.client";
import { mountReveals } from "@sortitionusa/astro/components/reveal.client";

/** Readies every LibraryFields.astro in the page that isn't yet, one put there later included. */
export function mountLibraryFields(): void {
  mountComboboxes();
  mountReveals();

  // Required here rather than in the markup: with no script both fields show for every kind, and
  // not every kind has a length or an image. Closed, a field is disabled, which nothing requires.
  for (const length of document.querySelectorAll<HTMLInputElement>("[data-library-length]")) {
    length.required = true;
  }
  for (const image of document.querySelectorAll<HTMLInputElement>("[data-library-image]")) {
    if (image.dataset.mounted) continue;
    image.dataset.mounted = "1";
    image.required = image.dataset.libraryImage !== "held";
    shrinkPhotoOnChoose(image.id);
  }
}
