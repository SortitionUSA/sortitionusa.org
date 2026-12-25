/** A form's text, trimmed. A browser sends a textarea's line breaks as \r\n, though its maxlength
 * counted each as one, so they're counted as one here too. */
export const cleanText = (value: string) => value.replace(/\r\n?/g, "\n").trim();

/** A sent form's text field, cleaned, or "" if it wasn't sent. */
export function formText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? cleanText(value) : "";
}
