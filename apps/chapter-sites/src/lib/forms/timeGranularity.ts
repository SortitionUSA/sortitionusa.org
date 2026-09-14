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
