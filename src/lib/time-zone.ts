/**
 * Dependency-free helpers for the institutional time-zone rules:
 * lesson times are authored in a cohort's IANA zone, stored as UTC instants,
 * and displayed in each viewer's chosen zone without moving the lesson.
 */

export const INSTITUTION_TIME_ZONE =
  process.env.INSTITUTION_TIME_ZONE?.trim() || "Africa/Harare";

export function isValidTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function zoneOffsetMinutes(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);

  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");

  const asIfUtc = Date.UTC(
    value("year"),
    value("month") - 1,
    value("day"),
    value("hour") % 24,
    value("minute"),
    value("second"),
  );

  return Math.round((asIfUtc - date.getTime()) / 60_000);
}

/**
 * Converts a wall-clock time on a calendar date in `timeZone` to the matching
 * UTC instant. Two passes settle daylight-saving transitions.
 */
export function zonedTimeToUtc(
  isoDate: string,
  minutes: number,
  timeZone: string,
) {
  const [year, month, day] = isoDate.split("-").map(Number);

  if (!year || !month || !day) {
    return null;
  }

  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const intended = Date.UTC(year, month - 1, day, hours, mins);
  let instant = intended;

  for (let pass = 0; pass < 2; pass += 1) {
    instant = intended - zoneOffsetMinutes(new Date(instant), timeZone) * 60_000;
  }

  return new Date(instant);
}

export function minutesToLabel(minutes: number) {
  const hours = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function parseTimeLabel(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());

  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  if (hours > 23 || minutes > 59) {
    return null;
  }

  return hours * 60 + minutes;
}

export function formatTimeInZone(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatInstantRange(
  startsAt: Date | null,
  endsAt: Date | null,
  timeZone: string,
) {
  if (!startsAt) {
    return null;
  }

  const start = formatTimeInZone(startsAt, timeZone);
  const end = endsAt ? formatTimeInZone(endsAt, timeZone) : null;
  return end ? `${start} – ${end}` : start;
}

export function formatZoneLabel(timeZone: string, date = new Date()) {
  return (
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      timeZoneName: "short",
    })
      .formatToParts(date)
      .find((part) => part.type === "timeZoneName")?.value ?? timeZone
  );
}

/** Common IANA zones offered in pickers, with the institution's zone first. */
export const TIME_ZONE_OPTIONS = Array.from(
  new Set([
    INSTITUTION_TIME_ZONE,
    "Africa/Harare",
    "Africa/Johannesburg",
    "Africa/Lagos",
    "Africa/Nairobi",
    "Africa/Cairo",
    "Europe/London",
    "Europe/Dublin",
    "Europe/Paris",
    "Europe/Berlin",
    "Europe/Madrid",
    "Europe/Lisbon",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "America/Sao_Paulo",
    "Asia/Dubai",
    "Asia/Karachi",
    "Asia/Kolkata",
    "Asia/Singapore",
    "Asia/Tokyo",
    "Australia/Sydney",
    "Pacific/Auckland",
    "UTC",
  ]),
);
