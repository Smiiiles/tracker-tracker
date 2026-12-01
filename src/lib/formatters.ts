// src/lib/formatters.ts
//
// Functions: formatBytesFromString, bytesToGiB, formatBytesNum,
// formatRatio, formatAccountAge, formatJoinedDate, formatStatValue,
// formatDuration, formatUnitCount, formatSpanInWords, formatTimeAgo, splitValueUnit,
// localDateStr, formatSpeed,
// formatRatioDisplay, formatCount, formatPercent, formatSignedChange, formatClockTime,
// formatDateTime, formatSeedSize, formatSeedTime, formatUnitCount, formatSpanInWords

import type { TrendDirection } from "@/components/ui/StatCard"
import type { TrackerLatestStats } from "@/types/api"

/**
 * Formats a bigint byte string (from API) to human-readable B, KiB, MiB, GiB
 * or TiB, on formatBytesNum's steps. Returns "—" for null/undefined/empty values.
 *
 * Scales on the magnitude and re-attaches the sign, the way formatBytesNum
 * does: buffer is signed, and a negative never passes a `>= 1` check.
 */
export function formatBytesFromString(bytesStr: string | null | undefined): string {
  if (!bytesStr) return "—"
  try {
    const bytes = Number(BigInt(bytesStr))
    const sign = bytes < 0 ? "-" : ""
    const abs = Math.abs(bytes)
    const tib = abs / 1024 ** 4
    if (tib >= 1) return `${sign}${tib.toFixed(2)} TiB`
    const gib = abs / 1024 ** 3
    if (gib >= 1) return `${sign}${gib.toFixed(2)} GiB`
    if (abs >= 1024 ** 2) return `${sign}${Math.round(abs / 1024 ** 2)} MiB`
    if (abs >= 1024) return `${sign}${Math.round(abs / 1024)} KiB`
    return `${sign}${abs} B`
  } catch {
    return "—"
  }
}

/**
 * Converts a bigint byte string to GiB as a number (for chart data).
 * Returns 0 for null, undefined, or empty string.
 */
export function bytesToGiB(bytesStr: string | null | undefined): number {
  if (!bytesStr) return 0
  try {
    return Number(BigInt(bytesStr)) / 1024 ** 3
  } catch {
    return 0
  }
}

/**
 * Formats a JS number of bytes into a human-readable string with auto-scaling.
 * Uses binary units (KiB, MiB, GiB, TiB, PiB) by default, or decimal (KB, MB, GB, TB, PB)
 * when binary is false. Handles negative values (i.e negative buffer).
 * Adaptive precision: 0dp for ≥100, 1dp for ≥10, 2dp for <10.
 */
export function formatBytesNum(bytes: number, binary = true): string {
  if (!Number.isFinite(bytes)) return "—"
  if (bytes === 0) return "0 B"
  const sign = bytes < 0 ? "-" : ""
  const abs = Math.abs(bytes)
  const k = binary ? 1024 : 1000
  const units = binary
    ? ["B", "KiB", "MiB", "GiB", "TiB", "PiB"]
    : ["B", "KB", "MB", "GB", "TB", "PB"]
  const i = Math.min(Math.floor(Math.log(abs) / Math.log(k)), units.length - 1)
  const val = abs / k ** i
  return `${sign}${val.toFixed(val >= 100 ? 0 : val >= 10 ? 1 : 2)} ${units[i]}`
}

// Built once, since toLocaleString with options builds a formatter per call.
const RATIO_FORMAT = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/**
 * Formats a ratio to 2 decimal places, grouped like formatCount.
 * Returns "—" for null/undefined.
 */
export function formatRatio(ratio: number | null | undefined, suffix = ""): string {
  if (ratio === null || ratio === undefined) return "—"
  if (!Number.isFinite(ratio)) return `∞${suffix}`
  // Intl prints an exact -0 as "-0.00", so it becomes 0 first.
  return `${RATIO_FORMAT.format(ratio === 0 ? 0 : ratio)}${suffix}`
}

/**
 * Formats a joinedAt date string (YYYY-MM-DD) into a relative duration.
 * Returns "2 years, 3 months", "5 months", "12 days", etc.
 * Returns null if joinedAt is null.
 */
export function formatAccountAge(joinedAt: string | null, now: Date = new Date()): string | null {
  if (!joinedAt) return null
  const bare = joinedAt.match(DATE_ONLY)
  const joined = bare ? new Date(`${joinedAt}T00:00:00`) : new Date(joinedAt)
  if (Number.isNaN(joined.getTime())) return null
  // Whole calendar days between local midnights, read the way formatJoinedDate
  // reads the date. A bare date parsed as UTC midnight is still in the future
  // east of UTC, which made the join day read as -1 days.
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const joinedDay = new Date(joined)
  joinedDay.setHours(0, 0, 0, 0)
  const days = Math.max(0, Math.round((today.getTime() - joinedDay.getTime()) / 86_400_000))
  if (days < 30) return `${days} day${days !== 1 ? "s" : ""}`

  let years = now.getFullYear() - joined.getFullYear()
  let months = now.getMonth() - joined.getMonth()
  if (now.getDate() < joined.getDate()) months -= 1
  if (months < 0) {
    years -= 1
    months += 12
  }

  if (years < 1) {
    const totalMonths = Math.max(1, months)
    return `${totalMonths} month${totalMonths !== 1 ? "s" : ""}`
  }
  if (months > 0) {
    return `${years} year${years !== 1 ? "s" : ""}, ${months} month${months !== 1 ? "s" : ""}`
  }
  return `${years} year${years !== 1 ? "s" : ""}`
}

/**
 * Formats a joinedAt date string (YYYY-MM-DD) into a human-readable date.
 * Returns "March 9, 2026" format. Returns null if joinedAt is null.
 */
export function formatJoinedDate(joinedAt: string | null): string | null {
  if (!joinedAt) return null
  const date = new Date(`${joinedAt}T00:00:00`)
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
}

/**
 * Formats a joinedAt date as a short member-since date, i.e. "4 Oct 2026".
 * A bare YYYY-MM-DD is read as local midnight so it cannot shift a day.
 */
export function formatMemberSinceDate(joinedAt: string | null): string | null {
  if (!joinedAt) return null
  const bare = joinedAt.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const date = bare
    ? new Date(Number(bare[1]), Number(bare[2]) - 1, Number(bare[3]))
    : new Date(joinedAt)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

export type StatMode = "ratio" | "seeding" | "uploaded" | "downloaded" | "buffer"

/**
 * Formats a stat value from TrackerLatestStats for display in the sidebar.
 * Returns "—" when stats are null or the requested field is missing.
 */
export function formatStatValue(stats: TrackerLatestStats | null, mode: StatMode): string {
  if (!stats) return "—"

  switch (mode) {
    case "ratio":
      // `ratio` is null both when unmeasured and when the account has an
      // infinite ratio; only the flag distinguishes them. formatRatio already
      // renders a non-finite value as "∞", so hand it Infinity rather than
      // showing the same "—" an account with no data gets.
      return formatRatioDisplay(stats.ratioIsInfinite ? Number.POSITIVE_INFINITY : stats.ratio)
    case "seeding":
      return stats.seedingCount !== null && stats.seedingCount !== undefined
        ? `${formatCount(stats.seedingCount)} seeding`
        : "—"
    case "uploaded":
      return stats.uploadedBytes ? `${formatBytesFromString(stats.uploadedBytes)} ↑` : "—"
    case "downloaded":
      return stats.downloadedBytes ? `${formatBytesFromString(stats.downloadedBytes)} ↓` : "—"
    case "buffer": {
      if (!stats.uploadedBytes || !stats.downloadedBytes) return "—"
      const up = BigInt(stats.uploadedBytes)
      const down = BigInt(stats.downloadedBytes)
      const buf = up - down
      return `${formatBytesFromString(buf.toString())} buf`
    }
  }
}

/**
 * Formats a duration in seconds to a compact human-readable string.
 * i.e 90 → "1m", 7200 → "2.0h", 172800 → "2.0d"
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "—"
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)}h`
  return `${(seconds / 86400).toFixed(1)}d`
}

/** A count and its unit, singular for exactly one: "1 day", "3 days". */
export function formatUnitCount(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`
}

/**
 * Formats a span of time in words, to the hour: "45 minutes", "3 hours",
 * "2 days, 5 hours". Days are left out under one day, minutes from one hour on.
 */
export function formatSpanInWords(ms: number): string {
  if (!Number.isFinite(ms)) return "—"
  const minutes = Math.floor(Math.abs(ms) / 60_000)
  if (minutes < 1) return "less than a minute"
  if (minutes < 60) return formatUnitCount(minutes, "minute")
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  if (days === 0) return formatUnitCount(hours, "hour")
  const dayPart = formatUnitCount(days, "day")
  return hours === 0 ? dayPart : `${dayPart}, ${formatUnitCount(hours, "hour")}`
}

function compactDecimal(value: number): string {
  if (Number.isInteger(value)) return String(value)
  return value.toFixed(1).replace(/\.0$/, "")
}

/**
 * Seed size is always read in binary GiB or TiB. Smaller units are noise for a
 * rank requirement and raw bytes are never shown.
 */
export function formatSeedSize(bytes: number): string {
  if (!Number.isFinite(bytes)) return "—"
  if (bytes === 0) return "0 GiB"
  const sign = bytes < 0 ? "-" : ""
  const abs = Math.abs(bytes)
  const tib = abs / 1024 ** 4
  if (tib >= 1) {
    return `${sign}${tib.toFixed(tib >= 100 ? 0 : tib >= 10 ? 1 : 2)} TiB`
  }
  const gib = abs / 1024 ** 3
  return `${sign}${gib.toFixed(gib >= 100 ? 0 : gib >= 10 ? 1 : 2)} GiB`
}

/**
 * Average seed time is read in days, weeks or months. Raw seconds are never
 * shown in a rank requirement.
 */
export function formatSeedTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "—"
  if (seconds === 0) return "0 days"
  const days = seconds / 86_400
  if (days < 14) {
    const rounded = compactDecimal(days)
    return `${rounded} day${rounded === "1" ? "" : "s"}`
  }
  if (days < 30) {
    const weeks = compactDecimal(days / 7)
    return `${weeks} week${weeks === "1" ? "" : "s"}`
  }
  const months = compactDecimal(days / 30)
  return `${months} month${months === "1" ? "" : "s"}`
}

/**
 * Formats a Date or ISO string as a compact relative time, i.e "just now", "5m ago", "3h ago", "2d ago".
 */
export function formatTimeAgo(dateOrIso: Date | string): string {
  const ms = typeof dateOrIso === "string" ? new Date(dateOrIso).getTime() : dateOrIso.getTime()
  if (Number.isNaN(ms)) return "—"
  const seconds = Math.floor((Date.now() - ms) / 1000)
  if (seconds < 60) return "just now"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

/**
 * Splits a formatted "123.45 GiB" string into { num, unit } for two-line StatCard rendering.
 */
export function splitValueUnit(formatted: string): { num: string; unit: string } {
  const idx = formatted.indexOf(" ")
  if (idx === -1) return { num: formatted, unit: "" }
  return { num: formatted.slice(0, idx), unit: formatted.slice(idx + 1) }
}

/**
 * Returns a YYYY-MM-DD date string in the server's local timezone (respects TZ env).
 */
export function localDateStr(date?: Date | number): string {
  const d = date instanceof Date ? date : date !== undefined ? new Date(date) : new Date()
  return d.toLocaleDateString("en-CA")
}

/** A date with no time part, which `new Date()` reads as UTC rather than local. */
const DATE_ONLY = /^(\d{4}-\d{2}-\d{2})$/

/**
 * Normalizes the date strings adapters return, which arrive in at least five
 * shapes because TrackerStats puts no format contract on them.
 *
 * A bare YYYY-MM-DD is already the calendar date the tracker meant, so it is
 * returned untouched. Passing it through `new Date()` would not be harmless:
 * ECMA-262 reads a date-only form as UTC midnight, and rendering that back in
 * any negative-offset zone yields the previous day. Shapes that carry a time
 * do have an instant to convert, so those still go through localDateStr.
 */
export function trackerDateStr(value: string): string | undefined {
  const bare = value.trim().match(DATE_ONLY)
  if (bare) return bare[1]

  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? undefined : localDateStr(parsed)
}

export function formatSpeed(bytesPerSec: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return "0 B/s"
  return `${formatBytesNum(bytesPerSec)}/s`
}

/** Formats a ratio with "x" suffix for display. Returns "—" for null/undefined, "∞x" for Infinity. */
export function formatRatioDisplay(ratio: number | null | undefined): string {
  return formatRatio(ratio, "x")
}

/** Formats an integer with locale-aware thousand separators. Returns "—" for null/undefined. */
export function formatCount(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—"
  return n.toLocaleString("en-US")
}

/**
 * Formats an integer as an English ordinal. The teens take "th" whatever their
 * last digit is, which is why the suffix cannot be read off that digit alone.
 */
export function formatOrdinal(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—"
  const abs = Math.abs(n)
  const lastTwo = abs % 100
  const last = abs % 10
  const suffix =
    lastTwo >= 11 && lastTwo <= 13
      ? "th"
      : last === 1
        ? "st"
        : last === 2
          ? "nd"
          : last === 3
            ? "rd"
            : "th"
  return `${n.toLocaleString("en-US")}${suffix}`
}

/**
 * Formats a percentage value, one decimal by default. The sign comes from the
 * rounded value, so -0.04 reads "0.0%", and signed mode never prints "+0.0%".
 */
export function formatPercent(
  value: number,
  { decimals = 1, signed = false }: { decimals?: number; signed?: boolean } = {}
): string {
  if (!Number.isFinite(value)) return "—"
  const digits = Math.abs(value).toFixed(decimals)
  if (Number(digits) === 0) return `${digits}%`
  const sign = value < 0 ? "-" : signed ? "+" : ""
  return `${sign}${digits}%`
}

const CHANGE_SIGN: Record<TrendDirection, string> = { up: "+", down: "-", flat: "" }

/**
 * Formats a change with its sign, taking the sign and direction from the value
 * rounded to `decimals`, so a change that displays as zero reads "0.0" and not
 * "+0.0" or "-0.0". `format` receives the unsigned magnitude and must round to
 * the same `decimals`, or a zero can still print with a sign.
 */
export function formatSignedChange(
  value: number,
  decimals: number,
  format: (magnitude: number) => string = (v) => v.toFixed(decimals)
): { text: string; direction: TrendDirection } {
  const magnitude = Number(Math.abs(value).toFixed(decimals))
  const direction = magnitude === 0 ? "flat" : value > 0 ? "up" : "down"
  return { text: CHANGE_SIGN[direction] + format(magnitude), direction }
}

/** Formats a Date, ISO date string, or timestamp as the app date format. */
export function formatDate(dateOrIso: Date | string | number): string {
  if (typeof dateOrIso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateOrIso)) {
    const [year, month, day] = dateOrIso.split("-").map(Number)
    const date = new Date(year, month - 1, day)
    return Number.isNaN(date.getTime())
      ? "\u2014"
      : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
  }
  const date =
    typeof dateOrIso === "string" || typeof dateOrIso === "number" ? new Date(dateOrIso) : dateOrIso
  if (Number.isNaN(date.getTime())) return "\u2014"
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

/** Formats a Date, ISO string, or timestamp as HH:MM in 24-hour time. */
export function formatClockTime(dateOrIso: Date | string | number): string {
  const d =
    typeof dateOrIso === "string" || typeof dateOrIso === "number" ? new Date(dateOrIso) : dateOrIso
  if (Number.isNaN(d.getTime())) return "\u2014"
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

/** Formats a Date, ISO string, or timestamp as a locale-pinned datetime string. */
export function formatDateTime(dateOrIso: Date | string | number): string {
  const d =
    typeof dateOrIso === "string" || typeof dateOrIso === "number" ? new Date(dateOrIso) : dateOrIso
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString("en-US")
}
