// src/data/trackers/rastastugan.ts

import type { TrackerRegistryEntry, TrackerUserClass } from "@/data/tracker-registry"

const TiB = 1024 ** 4
const DAY = 86_400

interface Rank {
  name: string
  requirements: string
  days: number
  upload?: number
  avgSeedDays?: number
  seedSize?: number
}

// Every class asks for ratio 0.40. UNIT3D counts a month as 30 days.
function rank(r: Rank): TrackerUserClass {
  const row = (metric: string, requiredValue: number, label: string) => ({
    kind: "numeric" as const,
    id: `ras-${r.name.toLowerCase()}-${metric.toLowerCase()}`,
    metric,
    comparison: "gte" as const,
    requiredValue,
    scope: "account" as const,
    label,
  })
  const conditions = [
    row("accountRatio", 0.4, "Ratio at least 0.40"),
    row("accountAgeDays", r.days, `At least ${r.days} days registered`),
  ]
  if (r.upload) conditions.push(row("uploadedBytes", r.upload, "Upload"))
  if (r.avgSeedDays)
    conditions.push(
      row("averageSeedTimeSeconds", r.avgSeedDays * DAY, `Average seed time ≥ ${r.avgSeedDays} days`)
    )
  if (r.seedSize) conditions.push(row("seedSizeBytes", r.seedSize, "Seed size"))
  return {
    name: r.name,
    requirements: r.requirements,
    structured: { mode: "all", conditions },
  } as TrackerUserClass
}

export const rastastugan: TrackerRegistryEntry = {
  slug: "rastastugan",
  name: "Rastastugan",
  abbreviation: "RAS",
  url: "https://rastastugan.org",
  description: "Nordic general tracker for movies, TV, music, books and audiobooks. Runs UNIT3D.",
  platform: "unit3d",
  apiPath: "/api/user",
  specialty: "General (Nordic)",
  contentCategories: ["Movies", "TV", "Music", "Books", "Audiobooks", "Games", "Apps"],
  language: "English",
  color: "#f59e0b",
  trackerHubSlug: "",
  statusPageUrl: "",
  announceHosts: ["rastastugan.org"],
  rankProgression: "automatic",
  rankRequirementsSource: {
    url: "https://rastastugan.org/stats/groups/requirements",
    title: "Rastastugan Groups page",
    accessedAt: "2026-12-19",
    sourceLastModified: null,
    verification: "published",
    note: "Read every threshold as at least. UNIT3D counts a month as 30 days.",
  },
  userClasses: [
    { name: "Leech", requirements: "Ratio below the minimum", outsideLadder: "below" },
    { name: "User", requirements: "Default class for new members" },
    rank({
      name: "PowerUser",
      requirements: "Upload ≥ 1 TiB, ratio ≥ 0.40, age ≥ 1 month",
      days: 30,
      upload: 1 * TiB,
    }),
    rank({
      name: "SuperUser",
      requirements: "Upload ≥ 5 TiB, ratio ≥ 0.40, age ≥ 2 months",
      days: 60,
      upload: 5 * TiB,
    }),
    rank({
      name: "ExtremeUser",
      requirements: "Upload ≥ 20 TiB, ratio ≥ 0.40, age ≥ 3 months. Skips torrent moderation",
      days: 90,
      upload: 20 * TiB,
    }),
    rank({
      name: "InsaneUser",
      requirements: "Upload ≥ 50 TiB, ratio ≥ 0.40, age ≥ 6 months. Skips torrent moderation",
      days: 180,
      upload: 50 * TiB,
    }),
    rank({
      name: "Veteran",
      requirements: "Upload ≥ 100 TiB, ratio ≥ 0.40, age ≥ 1 year. Freeleech",
      days: 365,
      upload: 100 * TiB,
    }),
    rank({
      name: "Seeder",
      requirements:
        "Seed size ≥ 5 TiB, avg seed time ≥ 1 month, ratio ≥ 0.40, age ≥ 1 month. H&R immune",
      days: 30,
      avgSeedDays: 30,
      seedSize: 5 * TiB,
    }),
    rank({
      name: "Archivist",
      requirements:
        "Seed size ≥ 10 TiB, avg seed time ≥ 2 months, ratio ≥ 0.40, age ≥ 3 months. Freeleech, H&R immune",
      days: 90,
      avgSeedDays: 60,
      seedSize: 10 * TiB,
    }),
  ],
  releaseGroups: [],
  notableMembers: [],
  // Rules page: ratio 0.8; every torrent to 1:1 or 48 hours once 20% is
  // downloaded, freeleech included. A login or an announce every 90 days.
  rules: {
    minimumRatio: 0.8,
    requiredTorrentRatio: 1,
    satisfactionMode: "any",
    seedTimeHours: 48,
    loginIntervalDays: 90,
    safeWhileSeeding: 1,
  },
  warning: false,
  warningNote: "",
  draft: false,
  supportsTransitPapers: false,
  profileUrlPattern: "/users/{username}",
}
