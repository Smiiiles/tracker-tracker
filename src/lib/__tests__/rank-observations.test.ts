import { describe, expect, it } from "vitest"
import { buildRankObservations } from "@/lib/rank-observations"
import type { TrackerLatestStats } from "@/types/api"

const NOW = new Date("2026-10-28T12:00:00.000Z")

function stats(overrides: Partial<TrackerLatestStats> = {}): TrackerLatestStats {
  return {
    ratio: 2,
    ratioIsInfinite: false,
    uploadedBytes: "1000",
    downloadedBytes: "500",
    bufferBytes: "500",
    seedingCount: 3,
    leechingCount: 0,
    requiredRatio: 1,
    warned: false,
    freeleechTokens: 0,
    hitAndRuns: 0,
    seedbonus: 100,
    shareScore: null,
    username: "owner",
    group: "Power User",
    ...overrides,
  }
}

describe("buildRankObservations", () => {
  it("maps Gazelle community.uploaded as uploads with the same freshness/source", () => {
    const result = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "gazelle",
      platformMeta: { community: { uploaded: 3 }, ranks: { uploads: 99 } },
      now: NOW,
    })

    expect(result.uploads).toEqual({
      value: 3,
      freshness: "fresh",
      source: "api",
      observedAt: "2026-10-28T11:00:00.000Z",
    })
    expect(result.accountRatio?.freshness).toBe("fresh")
  })

  it("keeps missing uploads unknown and never uses ranks.uploads", () => {
    const result = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "gazelle",
      platformMeta: { community: {}, ranks: { uploads: 99 } },
      now: NOW,
    })

    expect(result.uploads).toBeUndefined()
  })

  it("turns a fresh profile read into observed values with the profile source", () => {
    const result = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "unit3d",
      platformMeta: {
        profileRead: {
          fetchedAt: "2026-10-28T06:00:00.000Z",
          attemptedAt: "2026-10-28T06:00:00.000Z",
          status: null,
          values: { seedSizeBytes: 1234, averageSeedTimeSeconds: 86_400, uploads: 7 },
        },
      },
      now: NOW,
    })

    expect(result.seedSizeBytes).toEqual({
      value: 1234,
      freshness: "fresh",
      source: "profile",
      observedAt: "2026-10-28T06:00:00.000Z",
    })
    expect(result.averageSeedTimeSeconds).toMatchObject({ value: 86_400, source: "profile" })
    expect(result.uploads).toMatchObject({ value: 7, source: "profile" })
  })

  it("marks profile values stale after a stopped read", () => {
    const result = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "unit3d",
      platformMeta: {
        profileRead: {
          fetchedAt: "2026-10-28T06:00:00.000Z",
          attemptedAt: "2026-10-28T09:00:00.000Z",
          status: "session_expired",
          values: { seedSizeBytes: 1234 },
        },
      },
      now: NOW,
    })

    expect(result.seedSizeBytes).toMatchObject({ value: 1234, freshness: "stale" })
  })

  it("keeps an infinite ratio as a usable observation", () => {
    const result = buildRankObservations({
      latestStats: stats({ ratio: null, ratioIsInfinite: true }),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "unit3d",
      platformMeta: null,
      now: NOW,
    })

    expect(result.accountRatio?.value).toBe(Number.POSITIVE_INFINITY)
    expect(result.accountRatio?.freshness).toBe("fresh")
  })

  it("marks stale observations consistently", () => {
    const result = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-27T10:00:00.000Z",
      platformType: "gazelle",
      platformMeta: { community: { uploaded: 3 } },
      now: NOW,
    })

    expect(result.uploads?.freshness).toBe("stale")
    expect(result.accountRatio?.freshness).toBe("stale")
  })

  it("ignores Gazelle metadata on another platform and returns empty without stats", () => {
    const other = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "unit3d",
      platformMeta: { community: { uploaded: 3 } },
      now: NOW,
    })
    expect(other.uploads).toBeUndefined()

    expect(
      buildRankObservations({
        latestStats: null,
        lastPolledAt: null,
        platformType: "gazelle",
        platformMeta: { community: { uploaded: 3 } },
        now: NOW,
      })
    ).toEqual({})
  })

  it("reads stored seed size from each platform's own metadata key", () => {
    const filelist = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "filelist",
      platformMeta: { totalSeedSizeBytes: 5 * 1024 ** 4 },
      now: NOW,
    })
    expect(filelist.seedSizeBytes?.value).toBe(5 * 1024 ** 4)

    const portugas = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "portugas",
      platformMeta: { seedSizeBytes: 2 * 1024 ** 4 },
      now: NOW,
    })
    expect(portugas.seedSizeBytes?.value).toBe(2 * 1024 ** 4)

    const digitalcore = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "digitalcore",
      platformMeta: { seedSizeBytes: 3 * 1024 ** 3 },
      now: NOW,
    })
    expect(digitalcore.seedSizeBytes?.value).toBe(3 * 1024 ** 3)

    for (const [platformType, value] of [
      ["mteam", 6 * 1024 ** 4],
      ["mam", 7 * 1024 ** 4],
      ["torrentleech", 8 * 1024 ** 4],
    ] as const) {
      const result = buildRankObservations({
        latestStats: stats(),
        lastPolledAt: "2026-10-28T11:00:00.000Z",
        platformType,
        platformMeta: { seedSizeBytes: value },
        now: NOW,
      })
      expect(result.seedSizeBytes?.value, platformType).toBe(value)
    }
  })

  it("reads M-Team and MAM upload counts from platformMeta", () => {
    for (const [platformType, uploads] of [
      ["mteam", 42],
      ["mam", 4],
    ] as const) {
      const result = buildRankObservations({
        latestStats: stats(),
        lastPolledAt: "2026-10-28T11:00:00.000Z",
        platformType,
        platformMeta: { uploads },
        now: NOW,
      })
      expect(result.uploads?.value, platformType).toBe(uploads)
      expect(result.uploads?.source).toBe("api")
    }
  })

  it("reads CarPT seeding points and leaves average seed time uncollected", () => {
    const result = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "carpt",
      platformMeta: { seedingPoints: 27730.1 },
      now: NOW,
    })
    expect(result.seedingPoints?.value).toBe(27730.1)
    expect(result.averageSeedTimeSeconds).toBeUndefined()
  })

  it("reads CZTeam's average seed time and upload count", () => {
    // CZTeam's ladder is built on average seedtime, which only its profile page
    // reports, so without these two the whole ladder reads as "no checks".
    const result = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "czteam",
      platformMeta: { avgSeedTimeSeconds: 3_257_880, uploads: 136 },
      now: NOW,
    })
    expect(result.averageSeedTimeSeconds?.value).toBe(3_257_880)
    expect(result.averageSeedTimeSeconds?.freshness).toBe("fresh")
    expect(result.uploads?.value).toBe(136)
  })

  it("reads CZTeam's total seed time and completed seeds from the profile sidebar", () => {
    const result = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "czteam",
      platformMeta: { totalSeedTimeSeconds: 75_000_000, completedSeeds: 87 },
      now: NOW,
    })
    expect(result.totalSeedTimeSeconds?.value).toBe(75_000_000)
    expect(result.totalSeedTimeSeconds?.source).toBe("api")
    expect(result.completedSeeds?.value).toBe(87)
    expect(result.completedSeeds?.freshness).toBe("fresh")
  })

  it("leaves CZTeam's seed figures absent when the sidebar read found no row", () => {
    const result = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "czteam",
      platformMeta: {},
      now: NOW,
    })
    expect(result.totalSeedTimeSeconds).toBeUndefined()
    expect(result.completedSeeds).toBeUndefined()
  })

  it("keeps a missing seed size or seeding points absent instead of zero", () => {
    const filelist = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "filelist",
      platformMeta: {},
      now: NOW,
    })
    expect(filelist.seedSizeBytes).toBeUndefined()

    const carpt = buildRankObservations({
      latestStats: stats(),
      lastPolledAt: "2026-10-28T11:00:00.000Z",
      platformType: "carpt",
      platformMeta: {},
      now: NOW,
    })
    expect(carpt.seedingPoints).toBeUndefined()
  })
})
