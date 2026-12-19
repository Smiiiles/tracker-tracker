// src/data/trackers/bitporn.ts

import type { TrackerRegistryEntry, TrackerUserClass } from "@/data/tracker-registry"

const GiB = 1024 ** 3
const TiB = 1024 ** 4
const DAY = 86_400

interface Rank {
  name: string
  requirements: string
  upload: number
  days: number
  avgSeedDays?: number
  seedSize?: number
  uploads?: number
}

function rank(r: Rank): TrackerUserClass {
  const row = (metric: string, requiredValue: number, label: string) => ({
    kind: "numeric" as const,
    id: `bp-${r.name.toLowerCase()}-${metric.toLowerCase()}`,
    metric,
    comparison: "gte" as const,
    requiredValue,
    scope: "account" as const,
    label,
  })
  const conditions = [
    row("uploadedBytes", r.upload, "Upload"),
    row("accountAgeDays", r.days, `At least ${r.days} days registered`),
  ]
  if (r.avgSeedDays)
    conditions.push(
      row("averageSeedTimeSeconds", r.avgSeedDays * DAY, `Average seed time ≥ ${r.avgSeedDays} days`)
    )
  if (r.seedSize) conditions.push(row("seedSizeBytes", r.seedSize, "Seed size"))
  if (r.uploads) conditions.push(row("uploads", r.uploads, `At least ${r.uploads} uploads`))
  return {
    name: r.name,
    requirements: r.requirements,
    structured: { mode: "all", conditions },
  } as TrackerUserClass
}

export const bitporn: TrackerRegistryEntry = {
  slug: "bitporn",
  name: "BitPorn",
  abbreviation: "BP",
  url: "https://bitporn.eu",
  description: "Hungarian and English adult tracker. Ratio is informational only.",
  platform: "unit3d",
  apiPath: "/api/user",
  specialty: "Adult",
  contentCategories: ["XXX"],
  language: "English",
  color: "#00e5ff",
  trackerHubSlug: "",
  statusPageUrl: "",
  announceHosts: ["bitporn.eu"],
  rankProgression: "automatic",
  rankRequirementsSource: {
    url: "https://bitporn.eu/wiki/user-class-ranks",
    title: "Ranks and Roles",
    accessedAt: "2026-12-19",
    sourceLastModified: "2026-11-09",
    verification: "published",
    note: "Thresholds as printed in the wiki table. Ratio is not a rank requirement.",
  },
  userClasses: [
    { name: "User", requirements: "Default class" },
    rank({
      name: "PowerUser",
      requirements: "Upload ≥ 100 GiB, age ≥ 90 days, avg seed time ≥ 1 day. Requests, invites",
      upload: 100 * GiB,
      days: 90,
      avgSeedDays: 1,
    }),
    rank({
      name: "SuperUser",
      requirements: "Upload ≥ 200 GiB, age ≥ 180 days, avg seed time ≥ 7 days",
      upload: 200 * GiB,
      days: 180,
      avgSeedDays: 7,
    }),
    rank({
      name: "ExtremeUser",
      requirements: "Upload ≥ 500 GiB, age ≥ 270 days, avg seed time ≥ 14 days, 1 upload",
      upload: 500 * GiB,
      days: 270,
      avgSeedDays: 14,
      uploads: 1,
    }),
    rank({
      name: "InsaneUser",
      requirements: "Upload ≥ 1 TiB, age ≥ 365 days, avg seed time ≥ 30 days, 5 uploads",
      upload: TiB,
      days: 365,
      avgSeedDays: 30,
      uploads: 5,
    }),
    rank({
      name: "Veteran",
      requirements:
        "Upload ≥ 5 TiB, age ≥ 545 days, avg seed time ≥ 90 days, 15 uploads. Freeleech, H&R immune",
      upload: 5 * TiB,
      days: 545,
      avgSeedDays: 90,
      uploads: 15,
    }),
    rank({
      name: "Seeder",
      requirements: "Upload ≥ 100 GiB, age ≥ 90 days, seed size ≥ 8 TiB. Freeleech",
      upload: 100 * GiB,
      days: 90,
      seedSize: 8 * TiB,
    }),
    rank({
      name: "Archivist",
      requirements:
        "Upload ≥ 50 TiB, age ≥ 545 days, avg seed time ≥ 300 days, seed size ≥ 10 TiB, 20 uploads. Freeleech, H&R immune",
      upload: 50 * TiB,
      days: 545,
      avgSeedDays: 300,
      seedSize: 10 * TiB,
      uploads: 20,
    }),
    rank({
      name: "BitPornMaster",
      requirements:
        "Upload ≥ 500 TiB, age ≥ 1825 days, avg seed time ≥ 365 days, 300 uploads. Freeleech, 2x upload, H&R immune",
      upload: 500 * TiB,
      days: 1825,
      avgSeedDays: 365,
      uploads: 300,
    }),
  ],
  releaseGroups: [],
  notableMembers: [],
  rules: {
    minimumRatio: 0,
    requiredTorrentRatio: 1,
    satisfactionMode: "any",
    seedTimeHours: 72,
    loginIntervalDays: 90,
    safeWhileSeeding: 1,
    fulfillmentPeriodHours: 336,
    hnrBanLimit: 5,
  },
  warning: false,
  warningNote: "",
  draft: false,
  supportsTransitPapers: false,
  profileUrlPattern: "/users/{username}",
}
