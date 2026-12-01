import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/db", () => ({
  db: { select: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn() },
}))
vi.mock("@/lib/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/lib/tracker-outages", () => ({
  recordTrackerPollFailure: vi.fn(async () => {}),
  pruneTrackerOutages: vi.fn(async () => 0),
}))
vi.mock("@/lib/app-liveness", () => ({ pruneCoverageGaps: vi.fn(async () => 0) }))
vi.mock("@/lib/crypto", () => ({ decrypt: vi.fn(() => "token") }))
vi.mock("@/lib/notifications/dispatch", () => ({ dispatchNotifications: vi.fn(async () => {}) }))
vi.mock("@/lib/alert-pruning", () => ({ pruneDismissedAlerts: vi.fn(async () => 0) }))
vi.mock("@/lib/server-data", () => ({ recordDatabaseSize: vi.fn(async () => {}) }))
vi.mock("@/lib/tunnel", () => ({ buildProxyAgentFromSettings: vi.fn(() => undefined) }))
vi.mock("@/data/tracker-registry", () => {
  const entry = {
    slug: "aither",
    url: "https://aither.cc",
    apiPath: "/api/user",
    platform: "unit3d",
  }
  return {
    registryEntryFor: vi.fn(() => entry),
    registryHostname: vi.fn(() => "aither.cc"),
    trackerSiteFor: vi.fn(() => ({
      url: entry.url,
      apiPath: entry.apiPath,
      platform: entry.platform,
      entry,
    })),
  }
})
vi.mock("node-cron", () => ({ default: { schedule: vi.fn() } }))

const fetchStats = vi.fn()
vi.mock("@/lib/tracker-platforms", () => ({
  getAdapter: vi.fn(() => ({ fetchStats })),
  buildFetchOptions: vi.fn(() => ({})),
}))

import { db } from "@/lib/db"
import { pollTracker } from "@/lib/tracker-scheduler"

function chain(result: unknown): Record<string, unknown> {
  const settled = Promise.resolve(result)
  const proxy: Record<string, unknown> = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") return settled.then.bind(settled)
        if (prop === "catch") return settled.catch.bind(settled)
        if (prop === "finally") return settled.finally.bind(settled)
        return () => proxy
      },
    }
  )
  return proxy
}

const STATS = {
  uploadedBytes: 1_000n,
  downloadedBytes: 500n,
  ratio: 2,
  seedbonus: null,
  hitAndRuns: null,
  seedingCount: null,
  leechingCount: null,
  requiredRatio: null,
  warned: null,
  freeleechTokens: null,
  shareScore: null,
  username: "owner",
  group: null,
  remoteUserId: null,
  joinedDate: null,
  lastAccessDate: "2026-10-20T15:00:00.000Z",
  lastAccessField: "last_login",
  platformMeta: null,
  avatarUrl: null,
}

const TRACKER = {
  id: 42,
  name: "Aither",
  isActive: true,
  encryptedApiToken: "enc",
  platformType: "unit3d",
  baseUrl: "https://aither.cc",
  registrySlug: "aither",
  apiPath: "/api/user",
  useProxy: false,
  remoteUserId: null,
  joinedAt: null,
  platformMeta: null as string | null,
  profileReadingEnabled: false,
  lastAccessAt: "2026-10-24" as string | null,
  lastPolledAt: null,
  lastError: null,
  lastErrorAt: null,
  consecutiveFailures: 0,
  pausedAt: null,
  userPausedAt: null,
}

const KEY = Buffer.alloc(32)
const setCalls: Record<string, unknown>[] = []
let trackerRow = TRACKER

beforeEach(() => {
  vi.clearAllMocks()
  setCalls.length = 0
  trackerRow = TRACKER
  fetchStats.mockResolvedValue(STATS)
  vi.mocked(db.select).mockImplementation(((cols: Record<string, unknown>) => {
    const keys = Object.keys(cols ?? {})
    return chain(keys.includes("encryptedApiToken") ? [trackerRow] : [])
  }) as never)
  vi.mocked(db.insert).mockImplementation((() => chain([])) as never)
  vi.mocked(db.update).mockImplementation((() => ({
    set: (values: Record<string, unknown>) => {
      setCalls.push(values)
      return chain([{ consecutiveFailures: 0, pausedAt: null }])
    },
  })) as never)
  vi.mocked(db.delete).mockImplementation((() => chain([])) as never)
})

describe("pollTracker last-access provenance", () => {
  it("stores an adapter-reported last access as detected", async () => {
    trackerRow = { ...TRACKER, lastAccessAt: "2026-10-18" }
    await pollTracker(42, KEY, false, undefined)

    const metadata = setCalls.find((values) => "lastAccessAt" in values)
    expect(metadata).toMatchObject({
      lastAccessAt: "2026-10-20",
      lastAccessSource: "detected",
      lastAccessField: "last_login",
    })
    expect(metadata?.lastAccessUpdatedAt).toBeInstanceOf(Date)
  })

  it("keeps a newer marked login when the tracker reports an older date", async () => {
    // TRACKER holds 2026-10-24; the API still says 2026-10-20.
    await pollTracker(42, KEY, false, undefined)

    const metadata = setCalls.find((values) => "lastAccessSource" in values)
    expect(metadata).toMatchObject({ lastAccessSource: "manual" })
    expect(metadata).not.toHaveProperty("lastAccessAt")
  })

  it("falls back to manual and keeps the last known date when the API stops reporting one", async () => {
    fetchStats.mockResolvedValueOnce({ ...STATS, lastAccessDate: undefined })

    await pollTracker(42, KEY, false, undefined)

    const metadata = setCalls.find((values) => "lastAccessSource" in values)
    expect(metadata).toMatchObject({ lastAccessSource: "manual" })
    expect(metadata).not.toHaveProperty("lastAccessAt")
  })

  it("uses an enabled UNIT3D profile read's Last login when the API has none", async () => {
    trackerRow = {
      ...TRACKER,
      profileReadingEnabled: true,
      platformMeta: JSON.stringify({
        profileRead: {
          fetchedAt: "2026-10-31T11:00:00.000Z",
          attemptedAt: "2026-10-31T11:00:00.000Z",
          status: null,
          values: { lastLoginAt: "2026-10-31" },
        },
      }),
    }
    fetchStats.mockResolvedValueOnce({ ...STATS, lastAccessDate: undefined })

    await pollTracker(42, KEY, false, undefined)

    const metadata = setCalls.find((values) => "lastAccessAt" in values)
    expect(metadata).toMatchObject({
      lastAccessAt: "2026-10-31",
      lastAccessSource: "detected",
      lastAccessField: "Last login (profile page)",
    })
    expect(metadata?.lastAccessUpdatedAt).toEqual(new Date("2026-10-31T11:00:00.000Z"))
  })

  it("keeps a newer manual date over an older profile Last login", async () => {
    trackerRow = {
      ...TRACKER,
      profileReadingEnabled: true,
      lastAccessAt: "2026-10-31",
      platformMeta: JSON.stringify({
        profileRead: {
          fetchedAt: "2026-10-30T11:00:00.000Z",
          attemptedAt: "2026-10-30T11:00:00.000Z",
          status: null,
          values: { lastLoginAt: "2026-10-30" },
        },
      }),
    }
    fetchStats.mockResolvedValueOnce({ ...STATS, lastAccessDate: undefined })

    await pollTracker(42, KEY, false, undefined)

    const metadata = setCalls.find((values) => "lastAccessSource" in values)
    expect(metadata).toMatchObject({ lastAccessSource: "manual" })
    expect(metadata).not.toHaveProperty("lastAccessAt")
  })
})
