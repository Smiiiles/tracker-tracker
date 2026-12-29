// src/data/trackers/iptorrents.ts

import type { TrackerRegistryEntry } from "@/data/tracker-registry"

const GiB = 1024 ** 3

export const iptorrents: TrackerRegistryEntry = {
  // ── Identity ────────────────────────────────────────────────────────
  slug: "iptorrents",
  name: "IPTorrents",
  abbreviation: "IPT",
  url: "https://iptorrents.com",
  description:
    "General tracker with a controversial reputation. Extremely large userbase. Content quality can be inconsistent.",

  // ── Platform & API ──────────────────────────────────────────────────
  platform: "iptorrents",
  apiPath: "/profile",

  // ── Content ─────────────────────────────────────────────────────────
  specialty: "General",
  contentCategories: ["Movies", "TV", "Games", "Music", "Apps", "Books"],
  language: "English",

  // ── Visual ──────────────────────────────────────────────────────────
  color: "#e74c3c",
  logo: "/tracker-logos/iptorrents_logo.png",
  bonusName: "Bonus Points",

  // ── External Links ──────────────────────────────────────────────────
  trackerHubSlug: "",
  statusPageUrl: "",
  announceHosts: ["bgp.technology", "empirehost.me", "stackoverflow.tech"],

  // ── Community ───────────────────────────────────────────────────────
  rankProgression: "automatic",
  rankRequirementsSource: {
    url: "https://iptorrents.com/faq",
    title: "IPTorrents FAQ and rules",
    accessedAt: "2026-12-29",
    sourceLastModified: null,
    verification: "published",
    note: "The site prints GB but divides by 1024, so 50 GB is 50 GiB.",
  },
  userClasses: [
    {
      name: "Leecher",
      requirements: "Jailed by the H&R system: over the H&R limit again after 3 warnings",
      perks: [{ type: "custom", label: "No downloads, no invites" }],
      outsideLadder: "below",
    },
    {
      name: "User",
      requirements: "Default class for new members",
    },
    {
      name: "Power User",
      requirements: "4 weeks, 50 GB up, ratio ≥ 1.05. Automatic; demoted if ratio drops below 0.95",
      perks: [
        { type: "custom", label: "Make requests, view the Top 10" },
        { type: "custom", label: "Apply for Uploader" },
      ],
      structured: {
        mode: "all",
        conditions: [
          {
            kind: "numeric",
            id: "ipt-power-age",
            metric: "accountAgeDays",
            comparison: "gte",
            requiredValue: 28,
            scope: "account",
            label: "At least 4 weeks registered",
          },
          {
            kind: "numeric",
            id: "ipt-power-upload",
            metric: "uploadedBytes",
            comparison: "gte",
            requiredValue: 50 * GiB,
            scope: "account",
            label: "At least 50 GiB uploaded",
          },
          {
            kind: "numeric",
            id: "ipt-power-ratio",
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
      name: "VIP",
      requirements: "Assigned to the best of the best, or given on donation. Begging disqualifies",
      perks: [
        { type: "custom", label: "Power User privileges, Elite Member of IPT" },
        { type: "hnr-immune", label: "Immune to H&R warnings during VIP; cleared on donation" },
      ],
      outsideLadder: "above",
    },
    {
      name: "Uploader",
      requirements: "Appointed by staff",
      perks: [
        { type: "upload", label: "Upload rights" },
        { type: "custom", label: "Immune to automatic demotion" },
        { type: "custom", label: "More forums, peer lists on non-anonymous torrents" },
      ],
      outsideLadder: "above",
    },
    {
      name: "TCM/TDE",
      requirements: "Appointed by staff. Do not ask",
      perks: [{ type: "custom", label: "Staff: edit comments (TCM) or torrents (TDE)" }],
      outsideLadder: "above",
    },
    {
      name: "Moderator",
      requirements: "Appointed by staff",
      perks: [
        { type: "custom", label: "Edit and delete torrents, moderate comments, disable accounts" },
      ],
      outsideLadder: "above",
    },
    {
      name: "Administrator",
      requirements: "Staff",
      perks: [{ type: "custom", label: "Can do just about anything" }],
      outsideLadder: "above",
    },
    {
      name: "IPT Gods",
      requirements: "Staff leaders",
      outsideLadder: "above",
    },
  ],
  releaseGroups: [],
  bannedGroups: [],
  notableMembers: [],

  // ── Rules ───────────────────────────────────────────────────────────
  // The FAQ says accounts are not deleted for staying away. Only a User account
  // that has never uploaded or downloaded is disabled, 90 days after joining.
  rules: {
    minimumRatio: 1.0,
    seedTimeHours: 336,
    loginIntervalDays: 0,
  },

  // ── Status ──────────────────────────────────────────────────────────
  warning: false,
  warningNote: "",

  // ── Flags ───────────────────────────────────────────────────────────
  draft: false,
  supportsTransitPapers: false,
  profileUrlPattern: "/u/{id}",
}
