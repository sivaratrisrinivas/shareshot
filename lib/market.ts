/**
 * NYSE/Nasdaq regular-session open/closed check.
 *
 * Regular session: 09:30–16:00 America/New_York, Mon–Fri, excluding US market
 * holidays. Uses the IANA timezone database (Intl) so US daylight-saving
 * transitions are handled correctly.
 *
 * This is a display-only helper for the "Nasdaq closed" badge. It is not used
 * to gate any functionality: the whole point of the product is that buying
 * works when the market is closed.
 */

export type MarketSession = {
  open: boolean;
  /** Local (America/New_York) wall-clock time, e.g. "14:05". */
  nyTime: string;
  /** e.g. "Mon 8 Dec" */
  nyDate: string;
  /** Human-readable reason when closed. */
  reason: string;
};

/** NYSE full-day closures. Extend as each year's calendar is published. */
const HOLIDAYS_2026 = new Set([
  "2026-01-01", // New Year's Day
  "2026-01-19", // Martin Luther King Jr. Day
  "2026-02-16", // Washington's Birthday
  "2026-04-03", // Good Friday
  "2026-05-25", // Memorial Day
  "2026-06-19", // Juneteenth
  "2026-07-03", // Independence Day (observed)
  "2026-09-07", // Labor Day
  "2026-11-26", // Thanksgiving
  "2026-12-25", // Christmas
]);

const HOLIDAYS_2027 = new Set([
  "2027-01-01",
  "2027-01-18",
  "2027-02-15",
  "2027-03-26",
  "2027-05-31",
  "2027-06-18",
  "2027-07-05",
  "2027-09-06",
  "2027-11-25",
  "2027-12-24",
]);

const HOLIDAYS = new Set([...HOLIDAYS_2026, ...HOLIDAYS_2027]);

/** NYSE closes early (13:00 ET) on these dates. */
const HALF_DAYS = new Set([
  "2026-11-27", // day after Thanksgiving
  "2026-12-24", // Christmas Eve
]);

/** Parts of a date/time as observed in a given IANA timezone. */
function zonedParts(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
  });
  const parts = fmt.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  // "24" appears for midnight in some environments; normalise to "00".
  const hour = get("hour") === "24" ? "00" : get("hour");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour,
    minute: get("minute"),
    weekday: get("weekday"),
  };
}

export function marketSession(now: Date = new Date()): MarketSession {
  const p = zonedParts(now, "America/New_York");
  const iso = `${p.year}-${p.month}-${p.day}`;
  const minutes = Number(p.hour) * 60 + Number(p.minute);
  const nyTime = `${p.hour}:${p.minute}`;
  const nyDate = `${p.weekday} ${Number(p.month)}/${Number(p.day)}`;

  if (HOLIDAYS.has(iso)) {
    return { open: false, nyTime, nyDate, reason: "US market holiday" };
  }
  if (p.weekday === "Sat" || p.weekday === "Sun") {
    return { open: false, nyTime, nyDate, reason: "Weekend" };
  }
  const close = HALF_DAYS.has(iso) ? 13 * 60 : 16 * 60;
  if (minutes < 9 * 60 + 30) {
    return { open: false, nyTime, nyDate, reason: "Pre-market" };
  }
  if (minutes >= close) {
    return { open: false, nyTime, nyDate, reason: "After hours" };
  }
  return { open: true, nyTime, nyDate, reason: "" };
}
