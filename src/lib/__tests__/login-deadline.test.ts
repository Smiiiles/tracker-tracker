import { describe, expect, it } from "vitest"
import {
  calendarDayNumber,
  dateFromCalendarDay,
  isSafeWhileSeeding,
  loginActivityNote,
  readLoginDeadline,
} from "@/lib/login-deadline"

const NOW = new Date("2026-10-28T12:00:00.000Z")

describe("calendarDayNumber", () => {
  it("keeps a date-only value on its own calendar day", () => {
    const day = calendarDayNumber("2026-06-15")
    expect(day).not.toBeNull()
    const date = dateFromCalendarDay(day ?? 0)
    expect(date.getFullYear()).toBe(2026)
    expect(date.getMonth()).toBe(5)
    expect(date.getDate()).toBe(15)
  })

  it("reads a timestamp as the local calendar day, not elapsed hours", () => {
    const lateLogin = new Date(2026, 5, 15, 23, 30)
    expect(calendarDayNumber(lateLogin)).toBe(calendarDayNumber("2026-06-15"))
  })
})

describe("readLoginDeadline", () => {
  it("uses the calendar due date and the last login in the card footer", () => {
    const deadline = readLoginDeadline({
      lastAccessAt: "2026-10-25",
      intervalDays: 30,
      now: NOW,
    })
    expect(deadline.lastLoginText).toBe("Last login 3 days ago")
    expect(deadline.dueText).toBe("due in 27 days")
    expect(deadline.dueInDays).toBe(27)
    expect(deadline.overdueDays).toBeNull()
    expect(deadline.dueAt).toBe("2026-11-24")
    expect(deadline.tone).toBe("ok")
  })

  it("warns inside the seven-day window", () => {
    const deadline = readLoginDeadline({
      lastAccessAt: "2026-10-03",
      intervalDays: 30,
      now: NOW,
    })
    expect(deadline.dueText).toBe("due in 5 days")
    expect(deadline.tone).toBe("warn")
  })

  it("keeps the due day as a warning instead of calling it overdue", () => {
    const deadline = readLoginDeadline({
      lastAccessAt: "2026-09-28",
      intervalDays: 30,
      now: NOW,
    })
    expect(deadline.dueText).toBe("due today")
    expect(deadline.dueInDays).toBe(0)
    expect(deadline.overdueDays).toBeNull()
    expect(deadline.tone).toBe("warn")
  })

  it("reports overdue days in the danger tone", () => {
    const deadline = readLoginDeadline({
      lastAccessAt: "2026-09-01",
      intervalDays: 30,
      now: NOW,
    })
    expect(deadline.dueText).toBe("Overdue by 27 days")
    expect(deadline.overdueDays).toBe(27)
    expect(deadline.dueInDays).toBeNull()
    expect(deadline.dueAt).toBe("2026-10-01")
    expect(deadline.tone).toBe("crit")
  })

  it("says there is no login rule for a missing or zero interval", () => {
    for (const intervalDays of [undefined, 0]) {
      const deadline = readLoginDeadline({
        lastAccessAt: "2026-09-01",
        intervalDays,
        now: NOW,
      })
      expect(deadline.hasRule).toBe(false)
      expect(deadline.dueText).toBe("No login rule")
      expect(deadline.dueAt).toBeNull()
      expect(deadline.tone).toBe("muted")
    }
  })

  it("keeps a missing last login unknown instead of inventing a deadline", () => {
    const deadline = readLoginDeadline({
      lastAccessAt: null,
      intervalDays: 30,
      now: NOW,
    })
    expect(deadline.lastLoginText).toBe("Last login not recorded")
    expect(deadline.dueText).toBe("due date unknown")
    expect(deadline.dueAt).toBeNull()
    expect(deadline.tone).toBe("muted")
  })

  it("reports a login marked today without a negative age", () => {
    const deadline = readLoginDeadline({
      lastAccessAt: "2026-10-28",
      intervalDays: 7,
      now: NOW,
    })
    expect(deadline.lastLoginText).toBe("Last login today")
    expect(deadline.dueText).toBe("due in 7 days")
  })
})

describe("loginActivityNote", () => {
  it("names both M-Team dates when activity is newer than the login", () => {
    const note = loginActivityNote({
      platformType: "mteam",
      lastLoginAt: "2026-10-14",
      intervalDays: 40,
      platformMeta: { lastBrowseDate: "2026-10-24" },
    })
    expect(note?.note).toBe("Last login Oct 14, 2026. Last activity Oct 24, 2026.")
    expect(note?.tooltip).toContain("40-day counter")
    expect(note?.tooltip).toContain("only on a real login")
  })

  it("stays quiet when the tracker reports one date or the same day", () => {
    // Same day: a login already refreshed both dates.
    expect(
      loginActivityNote({
        platformType: "mteam",
        lastLoginAt: "2026-10-24",
        intervalDays: 40,
        platformMeta: { lastBrowseDate: "2026-10-24" },
      })
    ).toBeNull()

    // A poll that carried no browse date leaves nothing to compare.
    expect(
      loginActivityNote({
        platformType: "mteam",
        lastLoginAt: "2026-10-14",
        intervalDays: 40,
        platformMeta: {},
      })
    ).toBeNull()

    // Platforms with a single date never claim a second one.
    expect(
      loginActivityNote({
        platformType: "unit3d",
        lastLoginAt: "2026-10-14",
        intervalDays: 40,
        platformMeta: { lastBrowseDate: "2026-10-24" },
      })
    ).toBeNull()
  })

  it("omits the interval when the registry has no login rule", () => {
    const note = loginActivityNote({
      platformType: "mteam",
      lastLoginAt: "2026-10-14",
      platformMeta: { lastBrowseDate: "2026-10-24" },
    })
    expect(note?.tooltip).toContain("the inactivity counter")
  })
})

describe("seeding exemption", () => {
  const now = new Date("2026-09-01T12:00:00Z")
  const base = { required: 1, seedingCount: 1, lastPolledAt: "2026-09-01T11:00:00Z", now }

  it("needs a stated rule, enough torrents and a fresh poll", () => {
    expect(isSafeWhileSeeding(base)).toBe(true)
    expect(isSafeWhileSeeding({ ...base, required: undefined })).toBe(false)
    expect(isSafeWhileSeeding({ ...base, seedingCount: 0 })).toBe(false)
    expect(isSafeWhileSeeding({ ...base, seedingCount: null })).toBe(false)
    expect(isSafeWhileSeeding({ ...base, required: 5, seedingCount: 4 })).toBe(false)
    expect(isSafeWhileSeeding({ ...base, lastPolledAt: "2026-08-25T11:00:00Z" })).toBe(false)
    expect(isSafeWhileSeeding({ ...base, lastPolledAt: null })).toBe(false)
  })

  it("is never due or overdue while safe, and overdue again once seeding stops", () => {
    const input = { lastAccessAt: "2026-01-01", intervalDays: 90, now }
    const safe = readLoginDeadline({ ...input, safeWhileSeeding: true })
    expect(safe).toMatchObject({ tone: "ok", overdueDays: null, dueText: "seeding" })
    const running = readLoginDeadline({
      ...input,
      lastAccessAt: "2026-06-05",
      safeWhileSeeding: true,
    })
    expect(running).toMatchObject({ tone: "ok", dueInDays: 2, dueText: "due in 2 days" })
    expect(readLoginDeadline({ ...input, safeWhileSeeding: false }).tone).toBe("crit")
  })
})
