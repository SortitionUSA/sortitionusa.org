/**
 * A value made safe to put inside HTML, as text or as a quoted attribute. For
 * markup built as a string — an email's body, the chapter sites' rich text —
 * where Astro's own escaping doesn't reach.
 */
const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char]!);
}
