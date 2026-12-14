/** A sent form's text field, trimmed, or "" if it wasn't sent. A browser sends a textarea's line
 * breaks as \r\n, though its maxlength counted each as one, so they're counted as one here too. */
export function formText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
}
