// src/lib/login-deadline.ts
//
// One calendar-day read of a tracker's inactivity rule. The card footer, the
// register "Login due" column and the checks strip all read this module so a
// tracker cannot be overdue in one view and fine in another.

import { formatDate } from "@/lib/formatters"

const SEEDING_FRESH_MS = 24 * 60 * 60 * 1000

/**
 * True when the tracker exempts seeding accounts from its inactivity rule and
 * the account is seeding enough. An old poll proves nothing about today, so it
 * never counts.
 */
export function isSafeWhileSeeding(input: {
  required: number | null | undefined
  seedingCount: number | null | undefined
  lastPolledAt: string | Date | null | undefined
  now: Date
}): boolean {
  if (!input.required || input.seedingCount == null || !input.lastPolledAt) return false
  const age = input.now.getTime() - new Date(input.lastPolledAt).getTime()
  return input.seedingCount >= input.required && age <= SEEDING_FRESH_MS
}

export type LoginTone = "ok" | "warn" | "crit" | "muted"

export interface LoginDeadline {
  /** Positive inactivity interval, or null when the registry has no policy. */
  intervalDays: number | null
  hasRule: boolean
  lastLoginDays: number | null
  dueInDays: number | null
  overdueDays: number | null
  /** Seeding holds off the disable. The count still runs, but nothing warns or alerts. */
  safeWhileSeeding: boolean
  /** Calendar due date as YYYY-MM-DD, or null when it cannot be known. */
  dueAt: string | null
  tone: LoginTone
  lastLoginText: string
  dueText: string
}

const DAY_MS = 24 * 60 * 60 * 1000
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

function dayNumber(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS)
}

/**
 * The local calendar day of a stored login date, as a whole-day number. A bare
 * `YYYY-MM-DD` is already a calendar date and is read from its own components;
 * an ISO timestamp is converted to the local date first. Using elapsed
 * milliseconds instead makes "today" read as one day less whenever the login
 * happened earlier in the day, and shifts the date across a UTC offset.
 */
export function calendarDayNumber(value: string | Date): number | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    return dayNumber(value.getFullYear(), value.getMonth() + 1, value.getDate())
  }
  const bare = DATE_ONLY.exec(value)
  if (bare) {
    return dayNumber(Number(bare[1]), Number(bare[2]), Number(bare[3]))
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return dayNumber(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

/** Local midnight of a whole-day number, for rendering the due date. */
export function dateFromCalendarDay(day: number): Date {
  const utc = new Date(day * DAY_MS)
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate())
}

function isoDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

function pluralDays(count: number): string {
  return `${count} ${count === 1 ? "day" : "days"}`
}

export function readLoginDeadline(input: {
  lastAccessAt: string | null | undefined
  intervalDays: number | null | undefined
  safeWhileSeeding?: boolean
  now: Date
}): LoginDeadline {
  const interval =
    typeof input.intervalDays === "number" &&
    Number.isFinite(input.intervalDays) &&
    input.intervalDays > 0
      ? Math.floor(input.intervalDays)
      : null
  const lastDay = input.lastAccessAt ? calendarDayNumber(input.lastAccessAt) : null
  const today = calendarDayNumber(input.now)
  const lastLoginDays = lastDay === null || today === null ? null : Math.max(0, today - lastDay)

  const lastLoginText =
    lastLoginDays === null
      ? "Last login not recorded"
      : lastLoginDays === 0
        ? "Last login today"
        : `Last login ${pluralDays(lastLoginDays)} ago`

  if (interval === null) {
    return {
      intervalDays: null,
      hasRule: false,
      lastLoginDays,
      dueInDays: null,
      overdueDays: null,
      safeWhileSeeding: false,
      dueAt: null,
      tone: "muted",
      lastLoginText,
      dueText: "No login rule",
    }
  }

  if (lastDay === null || today === null) {
    return {
      intervalDays: interval,
      hasRule: true,
      lastLoginDays: null,
      dueInDays: null,
      overdueDays: null,
      safeWhileSeeding: false,
      dueAt: null,
      tone: "muted",
      lastLoginText,
      dueText: "due date unknown",
    }
  }

  const dueDay = lastDay + interval
  if (input.safeWhileSeeding) {
    return {
      intervalDays: interval,
      hasRule: true,
      lastLoginDays,
      dueInDays: Math.max(0, dueDay - today),
      overdueDays: null,
      safeWhileSeeding: true,
      dueAt: isoDay(dueDay),
      tone: "ok",
      lastLoginText,
      dueText: today > dueDay ? "seeding" : `due in ${pluralDays(dueDay - today)}`,
    }
  }

  const dueInDays = Math.max(0, dueDay - today)
  const overdueDays = today > dueDay ? today - dueDay : null

  if (overdueDays !== null) {
    return {
      intervalDays: interval,
      hasRule: true,
      lastLoginDays,
      dueInDays: null,
      overdueDays,
      safeWhileSeeding: false,
      dueAt: isoDay(dueDay),
      tone: "crit",
      lastLoginText,
      dueText: `Overdue by ${pluralDays(overdueDays)}`,
    }
  }

  return {
    intervalDays: interval,
    hasRule: true,
    lastLoginDays,
    dueInDays,
    overdueDays: null,
    safeWhileSeeding: false,
    dueAt: isoDay(dueDay),
    tone: dueInDays <= 7 ? "warn" : "ok",
    lastLoginText,
    dueText: dueInDays === 0 ? "due today" : `due in ${pluralDays(dueInDays)}`,
  }
}

export interface LoginActivityNote {
  /** One line under the ring naming both dates. */
  note: string
  /** The rule behind the gap, for the card's info tip. */
  tooltip: string
}

/**
 * The login date and the browse date are different facts on M-Team, and only
 * one of them drives the countdown. A request refreshes the browse date, this
 * app's polls included, so the two routinely disagree while the countdown
 * stays put. Naming both dates stops that from reading as a broken poll.
 *
 * Every other platform reports a single date, so this returns null.
 */
export function loginActivityNote(input: {
  platformType: string | null | undefined
  lastLoginAt: string | null | undefined
  intervalDays?: number | null
  platformMeta: unknown
}): LoginActivityNote | null {
  if (input.platformType !== "mteam" || !input.lastLoginAt) return null
  const loginDay = calendarDayNumber(input.lastLoginAt)
  const browse = (input.platformMeta as { lastBrowseDate?: unknown } | null | undefined)
    ?.lastBrowseDate
  if (typeof browse !== "string") return null
  const browseDay = calendarDayNumber(browse)
  if (loginDay === null || browseDay === null || browseDay <= loginDay) return null

  const interval = input.intervalDays
  const counter =
    typeof interval === "number" && Number.isFinite(interval) && interval > 0
      ? `the ${Math.floor(interval)}-day counter`
      : "the inactivity counter"
  return {
    note: `Last login ${formatDate(input.lastLoginAt)}. Last activity ${formatDate(browse)}.`,
    tooltip: `M-Team restarts ${counter} only on a real login. Opening the site, or an API call, changes the activity date but not the login date.`,
  }
}
