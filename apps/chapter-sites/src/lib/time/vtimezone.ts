/**
 * A zone's VTIMEZONE, derived from ICU rather than written down.
 *
 * An RRULE only repeats correctly against a local DTSTART: a series at 18:30
 * in New York is 22:30Z for half the year and 23:30Z for the other half, so a
 * rule anchored to a UTC instant moves the meeting an hour every spring. That
 * makes `DTSTART;TZID=` mandatory, and RFC 5545 in turn requires the calendar
 * to carry the VTIMEZONE the TZID names.
 *
 * The transitions are found by asking ICU where the offset changes and reading
 * the rule off the answer, rather than hard-coding the federal DST statute.
 * Both are assumptions about a future that tzdata can revise; this one at
 * least re-derives itself from whatever ICU ships, and
 * tests/unit/vtimezone.spec.ts re-checks the emitted rule against ICU a decade
 * out, so a change in the rules fails a test rather than quietly moving
 * everyone's meetings.
 */

const WEEKDAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

/**
 * How far `zone` is from UTC at `date`, in milliseconds.
 *
 * The instant is truncated to the second first: ICU formats no milliseconds,
 * so subtracting a millisecond-precise `getTime()` from the reassembled parts
 * leaves that remainder in the answer, and an offset a few milliseconds off a
 * whole minute never compares equal to itself across two instants — which is
 * the comparison the transition search is built on.
 */
export function zoneOffsetMs(date: Date, zone: string): number {
  const parts: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  return (
    Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    ) -
    (date.getTime() - date.getUTCMilliseconds())
  );
}

/** The zone's short name at `date` — "EST", "EDT", or "-05" where ICU has no abbreviation. */
function zoneAbbreviation(date: Date, zone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" }).formatToParts(
    date,
  );
  return parts.find((part) => part.type === "timeZoneName")?.value ?? "";
}

function formatOffset(ms: number): string {
  const sign = ms < 0 ? "-" : "+";
  const total = Math.round(Math.abs(ms) / 60_000);
  return `${sign}${String(Math.floor(total / 60)).padStart(2, "0")}${String(total % 60).padStart(2, "0")}`;
}

/** The wall-clock stamp of a UTC instant as seen at a given offset. */
function localStamp(instantMs: number, offsetMs: number): string {
  const local = new Date(instantMs + offsetMs);
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${local.getUTCFullYear()}${p(local.getUTCMonth() + 1)}${p(local.getUTCDate())}` +
    `T${p(local.getUTCHours())}${p(local.getUTCMinutes())}${p(local.getUTCSeconds())}`
  );
}

interface Transition {
  /** The first instant at which the new offset applies. */
  instantMs: number;
  fromMs: number;
  toMs: number;
}

/**
 * The instant between `startMs` and `endMs` at which the offset changes.
 *
 * Bisected to the second: a transition is a step function, so the only way to
 * locate it is to narrow the bracket. Returns null when the offset is the same
 * at both ends, which is how a zone with no daylight saving answers.
 */
function findTransition(zone: string, startMs: number, endMs: number): Transition | null {
  const fromMs = zoneOffsetMs(new Date(startMs), zone);
  if (zoneOffsetMs(new Date(endMs), zone) === fromMs) return null;

  let lo = startMs;
  let hi = endMs;
  while (hi - lo > 1000) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (zoneOffsetMs(new Date(mid), zone) === fromMs) lo = mid;
    else hi = mid;
  }
  return { instantMs: hi, fromMs, toMs: zoneOffsetMs(new Date(hi), zone) };
}

/** `FREQ=YEARLY;BYMONTH=3;BYDAY=2SU` — the rule a transition's local date follows. */
function yearlyRule(instantMs: number, fromMs: number): string {
  const local = new Date(instantMs + fromMs);
  const position = Math.floor((local.getUTCDate() - 1) / 7) + 1;
  const weekday = WEEKDAY_CODES[local.getUTCDay()];
  return `FREQ=YEARLY;BYMONTH=${local.getUTCMonth() + 1};BYDAY=${position}${weekday}`;
}

function subcomponent(kind: "STANDARD" | "DAYLIGHT", zone: string, at: Transition): string[] {
  return [
    `BEGIN:${kind}`,
    `TZOFFSETFROM:${formatOffset(at.fromMs)}`,
    `TZOFFSETTO:${formatOffset(at.toMs)}`,
    `TZNAME:${zoneAbbreviation(new Date(at.instantMs), zone)}`,
    `DTSTART:${localStamp(at.instantMs, at.fromMs)}`,
    `RRULE:${yearlyRule(at.instantMs, at.fromMs)}`,
    `END:${kind}`,
  ];
}

/**
 * The VTIMEZONE for `zone`, covering everything from `fromYear` onwards.
 *
 * The transitions are sampled from the year *before* `fromYear`, because a
 * client resolving a DTSTART earlier than every change in the VTIMEZONE has no
 * rule to apply and falls back to UTC — an event on 1 March would come out
 * five hours off a VTIMEZONE whose own DTSTART is the 8th. Sampling a year
 * early puts both changes behind anything the document can refer to.
 *
 * A zone that doesn't move gets the single STANDARD component RFC 5545 requires
 * — a VTIMEZONE with no subcomponent at all is invalid, and Phoenix, Honolulu,
 * Puerto Rico, Guam and Pago Pago all land here.
 */
export function vtimezoneLines(zone: string, fromYear: number): string[] {
  const year = fromYear - 1;
  const january = Date.UTC(year, 0, 1);
  const july = Date.UTC(year, 6, 1);
  const nextJanuary = Date.UTC(year + 1, 0, 1);

  const toDaylight = findTransition(zone, january, july);
  const toStandard = findTransition(zone, july, nextJanuary);

  const body =
    toDaylight && toStandard
      ? [...subcomponent("DAYLIGHT", zone, toDaylight), ...subcomponent("STANDARD", zone, toStandard)]
      : [
          "BEGIN:STANDARD",
          `TZOFFSETFROM:${formatOffset(zoneOffsetMs(new Date(january), zone))}`,
          `TZOFFSETTO:${formatOffset(zoneOffsetMs(new Date(january), zone))}`,
          `TZNAME:${zoneAbbreviation(new Date(january), zone)}`,
          "DTSTART:19700101T000000",
          "END:STANDARD",
        ];

  return ["BEGIN:VTIMEZONE", `TZID:${zone}`, ...body, "END:VTIMEZONE"];
}
