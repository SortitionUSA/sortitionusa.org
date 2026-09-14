import flatpickr from "flatpickr";
import type { Instance as FlatpickrInstance } from "flatpickr/dist/types/instance";
import { TIME_STEP_MINUTES } from "./timeGranularity";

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
/** Rounds a typed time to the nearest step, leaving an empty field empty. */
function snapToIncrement(_selected: Date[], _value: string, instance: FlatpickrInstance): void {
  const picked = instance.selectedDates[0];
  if (!picked) return;

  const step = TIME_STEP_MINUTES;
  const snapped = Math.round(picked.getMinutes() / step) * step;
  if (snapped === picked.getMinutes()) return;

  const corrected = new Date(picked);
  // setMinutes carries an hour of its own accord, so 23:53 rounds up to the
  // next day's 00:00 rather than to an impossible 24:00.
  corrected.setMinutes(snapped, 0, 0);
  instance.setDate(corrected, false);
}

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
      minuteIncrement: TIME_STEP_MINUTES,
      // The arrows and the scroll wheel step by the increment, but typing is
      // free-form, so a time entered by hand is snapped to the same grid the
      // picker offers. Without this the control contradicts itself: 18:07 is
      // unreachable by clicking and perfectly acceptable by typing.
      onClose: isTime ? [snapToIncrement] : [],
    });
  }
}
