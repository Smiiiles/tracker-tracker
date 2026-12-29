// src/data/trackers/retroflix.ts

import type { TrackerRegistryEntry } from "@/data/tracker-registry"

const GiB = 1024 ** 3
const TiB = 1024 ** 4

export const retroflix: TrackerRegistryEntry = {
  // ── Identity ────────────────────────────────────────────────────────
  slug: "retroflix",
  name: "RetroFlix",
  abbreviation: "RF",
  url: "https://retroflix.net",
  description:
    "Private movie and TV tracker for releases at least ten years old, built around a retro-film archive.",

  // ── Platform & API ──────────────────────────────────────────────────
  platform: "speedapp",
  apiPath: "/api/me",
  // Index is the class id /api/me sends. The names are in the site config on the
  // public login page.
  speedappClassNames: [
    "Film Dummy",
    "Film Stunt",
    "Movie Lover",
    "Cinema Addicted",
    "Film Critic",
    "Film Buff",
    "Cinephile",
    "VIP",
    "Movie Star",
    "Projectionist",
    "Retiree",
    "Usher",
    "Scout",
    "Assistant",
    "Manager",
    "Film Editor",
    "Assistant Director",
    "Director",
    "Producer",
    "Studio Head",
    "Executive Producer",
    "Special Effects",
  ],

  // ── Content ─────────────────────────────────────────────────────────
  specialty: "Retro Movies / TV",
  contentCategories: ["Movies", "TV"],
  language: "English",

  // ── Visual ──────────────────────────────────────────────────────────
  color: "#daa520",
  logo: "/tracker-logos/retroflix_logo.png",

  // ── External Links ──────────────────────────────────────────────────
  trackerHubSlug: "",
  statusPageUrl: "",

  // ── Community ───────────────────────────────────────────────────────
  rankProgression: "automatic",
  rankRequirementsSource: {
    url: "https://retroflix.net/wiki/en/classes",
    title: "RetroFlix wiki, Classes and promotion",
    accessedAt: "2026-12-29",
    sourceLastModified: null,
    verification: "published",
    note: "The ladder changed when the site moved to SpeedApp's software on 2026-12-21. A class needs all three of account age, upload and ratio; the site promotes and demotes every hour, and each class is kept while the ratio stays above its keep ratio.",
  },
  rankUnresolved: [
    "GB and TB on the wiki are read as GiB and TiB, the larger values, so progress is never overstated.",
    "Each class's keep ratio is in its requirement text; the dashboard tracks the promotion thresholds.",
  ],
  userClasses: [
    {
      name: "Film Dummy",
      requirements:
        "Starting class for every new account, and where an account drops below the Film Stunt keep ratio of 0.95",
    },
    {
      name: "Film Stunt",
      requirements: "Age ≥ 28 days, uploaded ≥ 25 GB, ratio ≥ 1.05. Kept above 0.95",
      structured: {
        mode: "all",
        conditions: [
          {
            kind: "numeric",
            id: "rf-user-age",
            metric: "accountAgeDays",
            comparison: "gte",
            requiredValue: 28,
            scope: "account",
            label: "At least 28 days registered",
          },
          {
            kind: "numeric",
            id: "rf-user-upload",
            metric: "uploadedBytes",
            comparison: "gte",
            requiredValue: 25 * GiB,
            scope: "account",
            unitReading: "conservative",
            label: "At least 25 GiB uploaded",
          },
          {
            kind: "numeric",
            id: "rf-user-ratio",
            metric: "accountRatio",
            comparison: "gte",
            requiredValue: 1.05,
            scope: "account",
            label: "Ratio at least 1.05",
          },
        ],
      },
    },
    {
      name: "Movie Lover",
      requirements: "Age ≥ 90 days, uploaded ≥ 200 GB, ratio ≥ 2.0. Kept above 1.75",
      structured: {
        mode: "all",
        conditions: [
          {
            kind: "numeric",
            id: "rf-power-age",
            metric: "accountAgeDays",
            comparison: "gte",
            requiredValue: 90,
            scope: "account",
            label: "At least 90 days registered",
          },
          {
            kind: "numeric",
            id: "rf-power-upload",
            metric: "uploadedBytes",
            comparison: "gte",
            requiredValue: 200 * GiB,
            scope: "account",
            unitReading: "conservative",
            label: "At least 200 GiB uploaded",
          },
          {
            kind: "numeric",
            id: "rf-power-ratio",
            metric: "accountRatio",
            comparison: "gte",
            requiredValue: 2.0,
            scope: "account",
            label: "Ratio at least 2.0",
          },
        ],
      },
    },
    {
      name: "Cinema Addicted",
      requirements: "Age ≥ 180 days, uploaded ≥ 1 TB, ratio ≥ 3.0. Kept above 2.75",
      structured: {
        mode: "all",
        conditions: [
          {
            kind: "numeric",
            id: "rf-elite-age",
            metric: "accountAgeDays",
            comparison: "gte",
            requiredValue: 180,
            scope: "account",
            label: "At least 180 days registered",
          },
          {
            kind: "numeric",
            id: "rf-elite-upload",
            metric: "uploadedBytes",
            comparison: "gte",
            requiredValue: 1 * TiB,
            scope: "account",
            unitReading: "conservative",
            label: "At least 1 TiB uploaded",
          },
          {
            kind: "numeric",
            id: "rf-elite-ratio",
            metric: "accountRatio",
            comparison: "gte",
            requiredValue: 3.0,
            scope: "account",
            label: "Ratio at least 3.0",
          },
        ],
      },
    },
    {
      name: "Film Critic",
      requirements: "Age ≥ 360 days, uploaded ≥ 5 TB, ratio ≥ 4.0. Kept above 3.75",
      structured: {
        mode: "all",
        conditions: [
          {
            kind: "numeric",
            id: "rf-xtreme-age",
            metric: "accountAgeDays",
            comparison: "gte",
            requiredValue: 360,
            scope: "account",
            label: "At least 360 days registered",
          },
          {
            kind: "numeric",
            id: "rf-xtreme-upload",
            metric: "uploadedBytes",
            comparison: "gte",
            requiredValue: 5 * TiB,
            scope: "account",
            unitReading: "conservative",
            label: "At least 5 TiB uploaded",
          },
          {
            kind: "numeric",
            id: "rf-xtreme-ratio",
            metric: "accountRatio",
            comparison: "gte",
            requiredValue: 4.0,
            scope: "account",
            label: "Ratio at least 4.0",
          },
        ],
      },
    },
    {
      name: "Film Buff",
      requirements: "Age ≥ 720 days, uploaded ≥ 20 TB, ratio ≥ 5.0. Kept above 4.75",
      structured: {
        mode: "all",
        conditions: [
          {
            kind: "numeric",
            id: "rf-super-age",
            metric: "accountAgeDays",
            comparison: "gte",
            requiredValue: 720,
            scope: "account",
            label: "At least 720 days registered",
          },
          {
            kind: "numeric",
            id: "rf-super-upload",
            metric: "uploadedBytes",
            comparison: "gte",
            requiredValue: 20 * TiB,
            scope: "account",
            unitReading: "conservative",
            label: "At least 20 TiB uploaded",
          },
          {
            kind: "numeric",
            id: "rf-super-ratio",
            metric: "accountRatio",
            comparison: "gte",
            requiredValue: 5.0,
            scope: "account",
            label: "Ratio at least 5.0",
          },
        ],
      },
    },
    {
      name: "Cinephile",
      requirements: "Age ≥ 2160 days, uploaded ≥ 100 TB, ratio ≥ 6.0. Kept above 5.75",
      structured: {
        mode: "all",
        conditions: [
          {
            kind: "numeric",
            id: "rf-legend-age",
            metric: "accountAgeDays",
            comparison: "gte",
            requiredValue: 2160,
            scope: "account",
            label: "At least 2160 days registered",
          },
          {
            kind: "numeric",
            id: "rf-legend-upload",
            metric: "uploadedBytes",
            comparison: "gte",
            requiredValue: 100 * TiB,
            scope: "account",
            unitReading: "conservative",
            label: "At least 100 TiB uploaded",
          },
          {
            kind: "numeric",
            id: "rf-legend-ratio",
            metric: "accountRatio",
            comparison: "gte",
            requiredValue: 6.0,
            scope: "account",
            label: "Ratio at least 6.0",
          },
        ],
      },
    },
    { name: "VIP", requirements: "For donors, or VIP time bought with bonus points", outsideLadder: "above" },
    { name: "Movie Star", requirements: "For donors, or VIP time bought with bonus points", outsideLadder: "above" },
    { name: "Projectionist", requirements: "The ten members with the largest three-day seed size, from Cinema Addicted up", outsideLadder: "above" },
    { name: "Retiree", requirements: "Recognised by staff for their contributions", outsideLadder: "above" },
    { name: "Usher", requirements: "Staff", outsideLadder: "above" },
    { name: "Scout", requirements: "Uploader class, appointed by staff", outsideLadder: "above" },
    { name: "Assistant", requirements: "Uploader class, appointed by staff", outsideLadder: "above" },
    { name: "Manager", requirements: "Uploader class, appointed by staff", outsideLadder: "above" },
    { name: "Film Editor", requirements: "Encoder, appointed by staff", outsideLadder: "above" },
    { name: "Assistant Director", requirements: "Junior moderator", outsideLadder: "above" },
    { name: "Director", requirements: "Moderator", outsideLadder: "above" },
    { name: "Producer", requirements: "Administrator", outsideLadder: "above" },
    { name: "Studio Head", requirements: "Supervisor", outsideLadder: "above" },
    { name: "Executive Producer", requirements: "SysOp", outsideLadder: "above" },
    { name: "Special Effects", requirements: "Developer", outsideLadder: "above" },
  ],
  releaseGroups: [],
  bannedGroups: [],
  notableMembers: [],

  // ── Rules ───────────────────────────────────────────────────────────
  // Read from the wiki's Rules, Classes and FAQ pages on 2026-12-29.
  rules: {
    // The Film Stunt keep ratio. Below it an account drops to Film Dummy.
    requiredAccountRatio: 0.95,
    // The rules state no per-torrent ratio route: the 120 hours is the only way
    // out, so ratio is not one.
    requiredTorrentRatio: 0,
    minimumRatio: 0.95,
    seedTimeHours: 120,
    loginIntervalDays: 90,
    fulfillmentPeriodHours: 960,
    hnrBanLimit: 5,
    fullRulesMarkdown: [
      "## Seeding and Hit & Runs",
      "",
      "- Once a torrent is downloaded it must be seeded for 120 hours",
      "- The hours accumulate over the first 40 days after the download, they do not have to be consecutive",
      "- At 5 hit & runs downloading is blocked",
      "- Limiting your upload speed below 1 MB/s loses the right to download",
      "",
      "## Account",
      "",
      "- Inactive accounts are disabled after 90 days without a login and deleted after 150 days, parked or not",
      "- New members must log in at least once a week for their first 90 days",
      "",
      "## Classes",
      "",
      "- Classes grow with account age, uploaded volume and ratio, and the site moves members up or down on its own every hour",
      "- Film Dummy is the starting class, and where an account lands when its ratio falls below 0.95",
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
