import { LOCALE, TIMEZONE } from "@/lib/constants";

/**
 * Formats an amount held in integer paise as Indian rupees, e.g. 100333 → "₹1,003.33".
 * Money is always stored and calculated in paise (see requirements section 6.4).
 */
export function formatINR(paise: number, opts: { alwaysShowPaise?: boolean } = {}): string {
  if (!Number.isInteger(paise)) throw new Error("formatINR expects integer paise");
  const showPaise = opts.alwaysShowPaise || paise % 100 !== 0;
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

/** "12 Dec 2026" in India time. */
export function formatDate(value: Date | string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TIMEZONE,
  }).format(new Date(value));
}

/** "8:30 am" in India time. */
export function formatTime(value: Date | string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TIMEZONE,
  })
    .format(new Date(value))
    .toLowerCase();
}

/** "112 km" */
export function formatKm(km: number): string {
  return `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(km)} km`;
}

/** "3 hours ago", "yesterday", "in 2 days" (rendered on the server). */
export function formatRelative(value: Date | string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(value).getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });
  const abs = Math.abs(seconds);
  if (abs < 60) return rtf.format(seconds, "second");
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(seconds / 86400), "day");
  return formatDate(value);
}

/** "08:30:00" → "8:30 am" (a time of day stored without a date). */
export function formatClock(hhmmss: string): string {
  const [h = 0, m = 0] = hhmmss.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "2026-12-12" → "Sat, 12 Dec" (a calendar date, no time zone shift). */
export function formatDay(yyyyMmDd: string): string {
  const [y, mo, d] = yyyyMmDd.split("-").map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (mo ?? 1) - 1, d ?? 1));
  return new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(date);
}
