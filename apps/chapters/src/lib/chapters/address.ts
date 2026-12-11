/** A chapter's address as it is shown, and typed to delete it: "dc.sortitionusa.org". */
export function chapterAddress(origin: string): string {
  return new URL(origin).host;
}

/** Whether `typed` is that address in full, with or without the scheme and closing slash a copied one carries. */
export function isChapterAddress(typed: string, origin: string): boolean {
  const bare = typed
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  return bare === chapterAddress(origin);
}
