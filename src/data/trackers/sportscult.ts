// src/data/trackers/sportscult.ts

import type { TrackerRegistryEntry } from "@/data/tracker-registry"

const GiB = 1024 ** 3

export const sportscult: TrackerRegistryEntry = {
  // ── Identity ────────────────────────────────────────────────────────
  slug: "sportscult",
  name: "SportsCult",
  abbreviation: "SCult",
  url: "https://sportscult.org",
  announceHosts: ["sportscult-announce.org"],
  description: "Private sports tracker, online since 2014, with full games, races and events and occasional open signups. There is no API, so stats come from the user panel with the browser session.",

  // ── Platform & API ──────────────────────────────────────────────────
  platform: "sportscult",
  apiPath: "/index.php",

  // ── Content ─────────────────────────────────────────────────────────
  specialty: "Sports",
  contentCategories: ["Sports"],
  language: "English",

  // ── Visual ──────────────────────────────────────────────────────────
  color: "#ff5722",
  logo: "/tracker-logos/sportscult_logo.png",

  // ── External Links ──────────────────────────────────────────────────
  trackerHubSlug: "",
  statusPageUrl: "",

  // ── Community ───────────────────────────────────────────────────────
  rankProgression: "automatic",
  rankRequirementsSource: {
    url: "https://sportscult.org/index.php?page=rules",
    title: "SportsCult user classes and promotion rules",
    accessedAt: "2026-12-23",
    sourceLastModified: null,
    verification: "published",
    note: "The rules page is login-gated. GB is read as GiB.",
  },
  userClasses: [
    { name: "Validating", requirements: "Unconfirmed account. No privileges.", outsideLadder: "below" },
    { name: "Sportsman", requirements: "Default class." },
    {
      name: "Athlete",
      requirements: "At least 50 GB uploaded and ratio above 0.90.",
      structured: {
        mode: "all",
        conditions: [
          { kind: "numeric", id: "scult-athlete-upload", metric: "uploadedBytes", comparison: "gte", requiredValue: 50 * GiB, scope: "account", label: "At least 50 GiB uploaded" },
          { kind: "numeric", id: "scult-athlete-ratio", metric: "accountRatio", comparison: "gt", requiredValue: 0.9, scope: "account", label: "Ratio above 0.90" },
        ],
      },
    },
    {
      name: "ProAthlete",
      requirements: "At least 250 GB uploaded and ratio above 1.80.",
      structured: {
        mode: "all",
        conditions: [
          { kind: "numeric", id: "scult-proathlete-upload", metric: "uploadedBytes", comparison: "gte", requiredValue: 250 * GiB, scope: "account", label: "At least 250 GiB uploaded" },
          { kind: "numeric", id: "scult-proathlete-ratio", metric: "accountRatio", comparison: "gt", requiredValue: 1.8, scope: "account", label: "Ratio above 1.80" },
        ],
      },
    },
    { name: "VIP", requirements: "Donation class.", outsideLadder: "above" },
    { name: "Uploader", requirements: "Staff-approved application.", outsideLadder: "above" },
  ],
  releaseGroups: [],
  bannedGroups: [],
  notableMembers: [],

  // ── Rules ───────────────────────────────────────────────────────────
  // https://sportscult.org/index.php?page=rules (members only)
  rules: {
    // Main Rules ask for 0.90 "at all times"; the ratio section warns below 0.40.
    minimumRatio: 0.9,
    // NHL and MLB need 150 hours, everything else 36. The stricter one is used.
    seedTimeHours: 150,
    loginIntervalDays: 365,
    fullRulesMarkdown: [
      "## Seeding",
      "",
      "- Seed each torrent for 36 hours or to 1:1, within a week of finishing it",
      "- NHL and MLB: seed to ratio 2.00 or for 150 hours",
      "- A torrent under 24 hours old with fewer than 15 seeders must be seeded for 24 hours straight",
      "",
      "## Ratio",
      "",
      "- Keep an overall ratio of at least 0.90",
      "- Below 0.40 brings warnings once 20 GB is downloaded; the third disables the account",
      "",
      "## Inactivity",
      "",
      "- Log in or seed at least once a year",
    ],
  },

  // ── Status ──────────────────────────────────────────────────────────
  warning: false,
  warningNote: "",

  // ── Flags ───────────────────────────────────────────────────────────
  draft: false,
  supportsTransitPapers: false,
  profileUrlPattern: "",
}
