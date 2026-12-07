/**
 * A value made safe to put inside HTML, as text or as a quoted attribute. For
 * markup built as a string — an email's body, the chapter sites' rich text —
 * where Astro's own escaping doesn't reach.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
