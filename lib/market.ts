/**
 * NYSE/Nasdaq trading-session check.
 *
 * Since 6 December 2026 Nasdaq and NYSE Arca run 23/5 trading: the trading
 * week runs from Sunday 21:00 ET to Friday 20:00 ET, with a one-hour
 * maintenance pause each weekday night from 20:00 to 21:00 ET. Within that
 * week the sessions are:
 *
 *   21:00 - 04:00 ET   overnight (the new one)
 *   04:00 - 09:30 ET   early session
 *   09:30 - 16:00 ET   regular session
 *   16:00 - 20:00 ET   late session
 *   20:00 - 21:00 ET   maintenance pause, no trading
 *
 * So the market is shut for 49 hours across the weekend (Friday 20:00 ET to
 * Sunday 21:00 ET) and for four hours a week of nightly pauses.
 *
 * This is a display-only helper for the market badge. It is not used to gate
 * any functionality: the whole point of the product is that buying works at
 * any hour, because the token trades on Solana around the clock.
 */

export type MarketSession = {
  /** Whether an equity can trade on an exchange right now. */
  open: boolean;
  /** Local (America/New_York) wall-clock time, e.g. "14:05". */
  nyTime: string;
  /** e.g. "Mon 8 Dec" */
  nyDate: string;
  /** Human-readable reason when closed. */
  reason: string;
  /**
   * Which session is running, or which will open next.
   *
   * "overnight" | "early" | "regular" | "late" while trading, and
   * "weekend" | "holiday" | "maintenance" while shut.
   */
  session:
    | "overnight"
    | "early"
    | "regular"
    | "late"
    | "weekend"
    | "holiday"
    | "maintenance";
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

/**
 * Session boundaries in ET, as minutes past midnight.
 *
 * The overnight session is the awkward one: it starts at 21:00 and ends at
 * 04:00, so it wraps past midnight. It is stored as its two edges rather
 * than a range, and the day it belongs to is the day it ENDS on. That
 * matters for the trade date: an overnight session that opens Sunday 21:00
 * is Monday's trade date.
 */
const OVERNIGHT_START = 21 * 60; // 21:00 ET
const REGULAR_START = 9 * 60 + 30; // 09:30 ET
const REGULAR_END = 16 * 60; // 16:00 ET
const LATE_END = 20 * 60; // 20:00 ET
const OVERNIGHT_END = 4 * 60; // 04:00 ET

/**
 * Whether 23/5 trading is in force.
 *
 * It started on 6 December 2026, at 21:00 ET. Before that the market only
 * traded the regular session, and the badge should say so rather than
 * pretend a schedule that did not exist yet.
 */
const TWENTY_THREE_FIVE_START = Date.UTC(2026, 11, 7, 2, 0); // 6 Dec 21:00 ET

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

/**
 * The market state, in the terms the badge shows.
 *
 * The overnight session is the only piece that needs care. It runs from
 * 21:00 to 04:00 ET, so on a Tuesday it covers Tuesday 21:00 through
 * Wednesday 04:00. The trading week starts Sunday 21:00 and ends Friday
 * 20:00, which means:
 *
 *   - 21:00-23:59 on Sun-Thu is an open overnight session
 *   - 00:00-03:59 on Mon-Fri is an open overnight session
 *   - the whole of Saturday is shut
 *   - Sunday before 21:00 is shut
 *   - Friday after 20:00 is shut
 */
export function marketSession(now: Date = new Date()): MarketSession {
  const p = zonedParts(now, "America/New_York");
  const iso = `${p.year}-${p.month}-${p.day}`;
  const minutes = Number(p.hour) * 60 + Number(p.minute);
  const nyTime = `${p.hour}:${p.minute}`;
  const nyDate = `${p.weekday} ${Number(p.month)}/${Number(p.day)}`;

  const regularClose = HALF_DAYS.has(iso) ? 13 * 60 : REGULAR_END;
  const twentyThreeFive = now.getTime() >= TWENTY_THREE_FIVE_START;

  // A holiday shuts the whole day, including the sessions around it.
  if (HOLIDAYS.has(iso)) {
    return {
      open: false,
      nyTime,
      nyDate,
      reason: "US market holiday",
      session: "holiday",
    };
  }

  if (!twentyThreeFive) {
    // Before 6 December 2026 the market only traded the regular session.
    if (p.weekday === "Sat" || p.weekday === "Sun") {
      return {
        open: false,
        nyTime,
        nyDate,
        reason: "Weekend",
        session: "weekend",
      };
    }
    if (minutes < REGULAR_START) {
      return {
        open: false,
        nyTime,
        nyDate,
        reason: "Pre-market",
        session: "early",
      };
    }
    if (minutes >= regularClose) {
      return {
        open: false,
        nyTime,
        nyDate,
        reason: "After hours",
        session: "late",
      };
    }
    return {
      open: true,
      nyTime,
      nyDate,
      reason: "",
      session: "regular",
    };
  }

  // 23/5 trading.
  const weekday = p.weekday;
  const isSat = weekday === "Sat";
  const isSun = weekday === "Sun";
  const isFri = weekday === "Fri";

  // Saturday is shut all day, and so is Sunday until the week opens at 21:00.
  if (isSat) {
    return {
      open: false,
      nyTime,
      nyDate,
      reason: "Weekend",
      session: "weekend",
    };
  }
  if (isSun && minutes < OVERNIGHT_START) {
    return {
      open: false,
      nyTime,
      nyDate,
      reason: "Weekend",
      session: "weekend",
    };
  }
  // The week ends Friday at 20:00 ET.
  if (isFri && minutes >= LATE_END) {
    return {
      open: false,
      nyTime,
      nyDate,
      reason: "Weekend",
      session: "weekend",
    };
  }

  // Inside the trading week. The overnight session runs 21:00 to 04:00, so
  // it straddles midnight: 00:00-03:59 on Monday to Friday is the tail of
  // the session that opened the previous evening, and 21:00 onwards on
  // Sunday to Thursday is the head of the one that closes at 04:00.
  if (minutes < OVERNIGHT_END) {
    return {
      open: true,
      nyTime,
      nyDate,
      reason: "",
      session: "overnight",
    };
  }

  // The nightly maintenance pause, 20:00 to 21:00 ET.
  if (minutes >= LATE_END && minutes < OVERNIGHT_START) {
    return {
      open: false,
      nyTime,
      nyDate,
      reason: "Maintenance pause",
      session: "maintenance",
    };
  }

  // The head of an overnight session, 21:00 to 23:59.
  if (minutes >= OVERNIGHT_START) {
    return {
      open: true,
      nyTime,
      nyDate,
      reason: "",
      session: "overnight",
    };
  }

  // Early session, 04:00 to 09:30 ET.
  if (minutes < REGULAR_START) {
    return {
      open: true,
      nyTime,
      nyDate,
      reason: "",
      session: "early",
    };
  }

  // Regular session, 09:30 to 16:00 ET (13:00 on a half day).
  if (minutes < regularClose) {
    return {
      open: true,
      nyTime,
      nyDate,
      reason: "",
      session: "regular",
    };
  }

  // Late session, 16:00 to 20:00 ET.
  return {
    open: true,
    nyTime,
    nyDate,
    reason: "",
    session: "late",
  };
}
