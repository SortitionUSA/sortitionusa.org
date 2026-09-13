import flatpickr from "flatpickr";

/**
 * Enhances every <input data-datefield> on the page.
 *
 * The markup ships as a native type="date" / type="time" input, which is what
 * a browser running no scripts keeps: a real picker, real validation, and the
 * same value format. This swaps the type to text before handing the element to
 * flatpickr, because leaving it as `date` gets both pickers at once — the
 * browser's own and ours, fighting over the same click.
 *
 * The formats below are deliberately the ones the native inputs submit
 * (YYYY-MM-DD and 24-hour HH:MM). The actions parse exactly that, so enhancing
 * a field must not change the string that reaches them.
 */
export function mountDateFields(): void {
  // See combobox.client.ts for why this is a cast and not a generic.
  const nodes = document.querySelectorAll("input[data-datefield]");

  for (const node of nodes) {
    const input = node as unknown as HTMLInputElement;
    if (input.dataset.datefieldMounted === "1") continue;
    input.dataset.datefieldMounted = "1";

    const isTime = input.dataset.datefield === "time";
    input.type = "text";

    flatpickr(input, {
      allowInput: true,
      dateFormat: isTime ? "H:i" : "Y-m-d",
      enableTime: isTime,
      noCalendar: isTime,
      time_24hr: true,
    });
  }
}
