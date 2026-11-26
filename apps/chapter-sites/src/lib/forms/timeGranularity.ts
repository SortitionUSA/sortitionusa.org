/**
 * How finely a time can be chosen.
 *
 * Meetings are scheduled on the quarter hour, and a picker offering 1,440
 * choices to express that makes the common case slower than the rare one.
 * Exported in both units because the two consumers count differently: the
 * native input's `step` is seconds, flatpickr's `minuteIncrement` is minutes.
 */
export const TIME_STEP_MINUTES = 15;

export const TIME_STEP_SECONDS = TIME_STEP_MINUTES * 60;

/**
 * Every time of day a meeting can start, as `{ value, label }` for a
 * <Combobox>.
 *
 * A dropdown rather than a clock input because the list is short enough to
 * read and the search box makes it faster than either: typing "7:30" narrows
 * 96 options to two. The native time input it replaces enforced the same
 * granularity through `step`, but only by rejecting what you typed after you
 * typed it — an affordance that tells you the rule only when you break it.
 *
 * Values are 24-hour `HH:MM`, which is the shape the create action's regex
 * and the database column both expect; the labels are 12-hour because that is
 * how an American chapter says when it meets.
 */
export interface TimeOption {
  value: string;
  label: string;
}

export function timeOfDayOptions(stepMinutes = TIME_STEP_MINUTES): TimeOption[] {
  const options: TimeOption[] = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += stepMinutes) {
    const hour24 = Math.floor(minutes / 60);
    const minute = minutes % 60;
    const value = `${String(hour24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    // Built by hand rather than through Intl: this is a wall-clock time with
    // no date and no zone, and handing Intl a Date to format would invite
    // exactly the zone confusion the rest of the event code works to avoid.
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    const label = `${hour12}:${String(minute).padStart(2, "0")} ${hour24 < 12 ? "AM" : "PM"}`;
    options.push({ value, label });
  }
  return options;
}
