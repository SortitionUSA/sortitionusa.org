import { describe, expect, it } from "vitest";
import { timeOfDayOptions } from "../../src/lib/forms/timeGranularity";
import {
  DEFAULT_DURATION_MINUTES,
  DURATION_OPTIONS,
  durationLabel,
  isOfferedDuration,
} from "../../src/lib/events/durations";

describe("timeOfDayOptions", () => {
  it("covers the whole day on the quarter hour", () => {
    const options = timeOfDayOptions();
    expect(options).toHaveLength(96);
    expect(options[0]).toEqual({ value: "00:00", label: "12:00 AM" });
    expect(options.at(-1)).toEqual({ value: "23:45", label: "11:45 PM" });
  });

  it("emits the 24-hour value the create action's regex expects", () => {
    // The action validates /^\d{2}:\d{2}$/ and the column stores wall-clock
    // time, so a label leaking into the value would fail every submission.
    for (const option of timeOfDayOptions()) {
      expect(option.value, option.label).toMatch(/^\d{2}:\d{2}$/);
    }
  });

  it("names noon and midnight the way a person does, not as 0 o'clock", () => {
    const byValue = new Map(timeOfDayOptions().map((o) => [o.value, o.label]));
    expect(byValue.get("00:00")).toBe("12:00 AM");
    expect(byValue.get("00:30")).toBe("12:30 AM");
    expect(byValue.get("12:00")).toBe("12:00 PM");
    expect(byValue.get("11:45")).toBe("11:45 AM");
    expect(byValue.get("13:00")).toBe("1:00 PM");
  });
});

describe("DURATION_OPTIONS", () => {
  it("runs from half an hour to six, in half hours", () => {
    expect(DURATION_OPTIONS).toHaveLength(12);
    expect(DURATION_OPTIONS[0]).toEqual({ value: 30, label: "30 min" });
    expect(DURATION_OPTIONS.at(-1)).toEqual({ value: 360, label: "6 hr" });
    expect(DURATION_OPTIONS.map((o) => o.value)).toEqual([
      30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360,
    ]);
  });

  it("reads as a length of time, short enough to keep the control narrow", () => {
    expect(durationLabel(30)).toBe("30 min");
    expect(durationLabel(60)).toBe("1 hr");
    expect(durationLabel(90)).toBe("1 hr 30 min");
    expect(durationLabel(120)).toBe("2 hr");
  });

  it("opens on the common case", () => {
    expect(isOfferedDuration(DEFAULT_DURATION_MINUTES)).toBe(true);
  });

  it("rejects anything the form doesn't offer", () => {
    // What the handler checks. The select narrows what a person can pick; this
    // is what stops a hand-built POST describing a two-month meeting.
    for (const minutes of [0, -30, 45, 1, 361, 90000]) {
      expect(isOfferedDuration(minutes), String(minutes)).toBe(false);
    }
  });
});
