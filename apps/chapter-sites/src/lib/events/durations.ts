/**
 * How long a meeting runs.
 *
 * A closed list rather than a free number, because the field it replaces was
 * a number input whose only rule was "positive, under 24 hours" — which let
 * someone type 90000 and describe a meeting lasting two months, and offered
 * no hint that half an hour was the usual answer. Thirty-minute steps to six
 * hours covers a chapter meeting, a workshop and a day-long training, and
 * nothing a local chapter does needs the minute between them.
 *
 * The list is the one definition: the form renders it and
 * src/actions/events.ts checks membership against it. A select that offers
 * twelve values while the action accepts any number is a restriction that
 * only exists in the browser.
 */
export const DURATION_STEP_MINUTES = 30;
export const MAX_DURATION_MINUTES = 6 * 60;

export const DEFAULT_DURATION_MINUTES = 60;

export interface DurationOption {
  value: number;
  label: string;
}

/**
 * "30 min", "1 hr", "1 hr 30 min", … "6 hr".
 *
 * Abbreviated on purpose. Written out, the longest label is "1 hour 30
 * minutes", and a control sized to hold that is wider than the date beside
 * it — for a field whose answer is nearly always one hour. The word the
 * abbreviations would carry is already above the control, in its label.
 */
export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} hr`);
  if (rest > 0) parts.push(`${rest} min`);
  return parts.join(" ");
}

export const DURATION_OPTIONS: readonly DurationOption[] = Array.from(
  { length: MAX_DURATION_MINUTES / DURATION_STEP_MINUTES },
  (_, index) => {
    const value = (index + 1) * DURATION_STEP_MINUTES;
    return { value, label: durationLabel(value) };
  },
);

export function isOfferedDuration(minutes: number): boolean {
  return DURATION_OPTIONS.some((option) => option.value === minutes);
}
