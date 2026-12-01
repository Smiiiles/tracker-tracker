// src/types/tracker-stats.ts
//
// What a poll returns. Declarations only. Its one import is the platform
// vocabulary, which has no imports of its own, so a React component can read
// these without pulling the adapter barrel (and with it server-only) into the
// client bundle.

import type { PlatformType } from "@/data/platform-types"
import type { ProfileReadRecord } from "@/lib/profile-reading/types"

export interface TrackerStats {
  username: string
  // null when the response carries no class. A placeholder such as "Unknown"
  // reads as a real class, so rank history and the rank-change alert act on it.
  group: string | null
  uploadedBytes: bigint
  downloadedBytes: bigint
  ratio: number
  bufferBytes: bigint
  // Nullable: some platforms (i.e. BTN) don't report these at all. The DB
  // columns and the charts already treat them as optional, null means
  // "unknown", which must stay distinguishable from a measured 0.
  seedingCount: number | null
  leechingCount: number | null
  seedbonus: number | null
  hitAndRuns: number | null
  requiredRatio: number | null
  warned: boolean | null
  freeleechTokens: number | null
  remoteUserId?: number
  joinedDate?: string
  lastAccessDate?: string
  /** The API field or page row that supplied lastAccessDate. */
  lastAccessField?: string
  shareScore?: number
  avatarUrl?: string
  // Declared once, below, so a new meta type cannot be added to one list and
  // missed in another.
  platformMeta?: PlatformMeta
}

export interface GGnPlatformMeta {
  achievements?: {
    userLevel: string
    nextLevel: string
    totalPoints: number
    pointsToNextLvl: number
  }
  buffs?: Record<string, number>
  donor?: boolean
  parked?: boolean
  enabled?: boolean
  invites?: number
  onIRC?: boolean
  hourlyGold?: number
  snatched?: number
  uniqueSnatched?: number
}

export interface GazelleRanks {
  uploaded: number
  downloaded: number
  uploads: number
  requests: number
  bounty: number
  posts: number
  artists: number
  overall: number
}

export interface GazelleCommunity {
  posts: number
  torrentComments: number
  // Optional because some Gazelle builds omit them, and a 0 would read as a
  // measured count.
  artistComments?: number
  collageComments?: number
  requestComments?: number
  collagesStarted: number
  collagesContrib: number
  requestsFilled: number
  requestsVoted: number
  perfectFlacs: number
  uploaded: number
  groups: number
  snatched: number
  invited: number
  bountyEarned: number | null
  bountySpent: number | null
}

export interface GazellePlatformMeta {
  donor?: boolean
  enabled?: boolean
  paranoia?: number
  paranoiaText?: string
  ranks?: GazelleRanks
  community?: GazelleCommunity
  notifications?: {
    messages: number
    notifications: number
    newAnnouncement: boolean
    newBlog: boolean
  }
  giftTokens?: number
  meritTokens?: number
}

export interface NebulancePlatformMeta {
  snatched?: number
  grabbed?: number
  forumPosts?: number
  invites?: number
}

export interface MamPlatformMeta {
  vipUntil?: string
  connectable?: string
  unsatisfiedCount?: number
  unsatisfiedLimit?: number
  inactiveSatisfiedCount?: number
  seedingHnrCount?: number
  seedingUnsatisfiedCount?: number
  inactiveUnsatisfiedCount?: number
  trackerErrorCount?: number
  recentlyDeleted?: number
  unreadPMs?: number
  openTickets?: number
  pendingRequests?: number
  unreadTopics?: number
  /** `snatch_summary.upAct.count + upInact.count`. */
  uploads?: number
  /** Sum of the seeding categories, only when every included category reported a size. */
  seedSizeBytes?: number
}

export interface DigitalCorePlatformMeta {
  donor?: boolean
  seedboxDonor?: boolean
  parked?: boolean
  enabled?: boolean
  invites?: number
  invitees?: number
  leechBonus?: number
  /** Bytes currently seeding, from `user.currentGbSeed` on /api/v1/status. */
  seedSizeBytes?: number
  uploadedReal?: number
  downloadedReal?: number
  torrents?: number
  requests?: number
  forumPosts?: number
  torrentComments?: number
  hnr?: number
  hnrWarned?: boolean
  downloadBan?: boolean
  uploadBan?: boolean
  connectable?: boolean
  crown?: boolean
  skull?: boolean
  pokal?: boolean
  coin?: boolean
  hearts?: number
}

export interface AvistazPlatformMeta {
  donor?: boolean
  vipExpiry?: string | null
  invites?: number
  canDownload?: boolean
  canUpload?: boolean
  totalUploads?: number
  totalDownloads?: number
  reseedRequests?: number
  twoFactorEnabled?: boolean
  bonusPerHour?: number
  bonusBreakdown?: {
    totalTorrents: { count: number; points: number }
    oldTorrents: { count: number; points: number }
    bigTorrents: { count: number; points: number }
    hugeTorrents: { count: number; points: number }
  }
}

/**
 * Hawke reports a handful of fields no other platform has: a per-division seed
 * breakdown, a warning count (not a boolean. See below), and four capability
 * flags the site uses to gate actions.
 */
export interface HawkePlatformMeta {
  /**
   * Seed counts per Hawke seeding division (vanguard, squire, knight,
   * champion, legend, guardian). A Record rather than a fixed key set, so a
   * division added site-side flows through instead of being dropped.
   */
  seedDivisions?: Record<string, number>
  /**
   * Count of active warnings, not a boolean. TrackerStats.warned stays null
   * for Hawke because a count of 0 and "not warnable" aren't distinguishable
   * from this field alone.
   */
  warnings?: number
  canUpload?: boolean
  canDownload?: boolean
  canRequest?: boolean
  canInvite?: boolean
}

/**
 * FileList exposes a few figures that fit no TrackerStats field. All plain
 * numbers: platformMeta is JSON-serialized into the trackers row, and bigint
 * does not survive JSON.
 */
export interface FileListPlatformMeta {
  invites?: number
  reputation?: number
  /** Total size currently seeding, as reported ("total seed size of X GB"). */
  totalSeedSizeBytes?: number
}

/**
 * Stock UNIT3D reports nothing beyond TrackerStats. LST's fork adds the API
 * key's expiry next to the user resource (issue #214), which is the one thing
 * worth keeping, since a lapsed key fails every poll until it is replaced.
 */
export interface Unit3dPlatformMeta {
  /** ISO 8601, as the tracker sent it. Absent when the key does not expire. */
  apiKeyExpiresAt?: string
}

/**
 * RetroToon counts that fit no TrackerStats field. Plain numbers only:
 * platformMeta is JSON-serialized, and bigint does not survive JSON.
 */
export interface RetrotoonPlatformMeta {
  /** Torrents snatched, from the profile's "Snatchlist (N)" row label. */
  snatched?: number
  /** Torrents uploaded, from the profile's "Uploaded (N)" row label. */
  uploadedTorrents?: number
  torrentComments?: number
  forumPosts?: number
  /** Bonus points earned per hour, from the bonus shop's "Earning Rate" card. */
  bonusPerHour?: number
  /**
   * H&R removal tokens held. A separate currency from `freeleechTokens`: these
   * clear a hit and run, they do not make a download free.
   */
  hnrCleanupTokens?: number
}

export interface C411PlatformMeta {
  /** `download.allowed`: false while the tracker refuses downloads. */
  canDownload?: boolean
}

/**
 * M-Team adds a VIP flag next to the standard stats.
 */
export interface MteamPlatformMeta {
  vip?: boolean
  /** `uploadCount` from `/api/tracker/myPeerStatistics`. */
  uploads?: number
  /** `seederSize` from `/api/tracker/myPeerStatistics`, in bytes. */
  seedSizeBytes?: number
  /**
   * `memberStatus.lastBrowse`, YYYY-MM-DD. Kept beside the login date because
   * the two differ: any request refreshes the browse date, including this
   * app's own polls, while only a real login moves the login date.
   */
  lastBrowseDate?: string
}

/** TorrentLeech's top bar carries the seeded size beside the count. */
export interface TorrentleechPlatformMeta {
  seedSizeBytes?: number
}

/**
 * Portugas exposes a few extra figures in its profile sidebar.
 */
export interface PortugasPlatformMeta {
  invites?: number
  /** H&R warnings currently on the account, from "Contagem de HnR". */
  hnrCount?: number
  /** Bytes currently seeding, from "Tamanho das Sementes". */
  seedSizeBytes?: number
  /** Real ratio, before BON credits, from "Real Rácio". */
  realRatio?: number
}

/**
 * CarPT is NexusPHP, whose profile carries a few figures the header omits.
 */
export interface CarptPlatformMeta {
  /** 做种积分 (seeding points). */
  seedingPoints?: number
  /** H&R torrents still under investigation (考察中). */
  hnrUnderInvestigation?: number
  /** H&R warning limit shown next to the counts (20). */
  hnrLimit?: number
  torrentComments?: number
  forumPosts?: number
}

/**
 * V3X reports the ratio floor and the H&R limit in the same payload.
 */
export interface V3xPlatformMeta {
  /** Hard ratio floor; downloads block below it. */
  ratioFloor?: number
  /** Ratio the site starts warning at. */
  ratioWarnAt?: number
  /** Site's own health label for the current ratio ("ok", ...). */
  ratioLevel?: string
  /** Active H&R limit before sanctions. */
  hnrMax?: number
  /** Total seed time in seconds. */
  seedTimeSeconds?: number
  /** Real downloaded bytes, before credits. */
  downloadedReal?: number
  /** Gamification level. */
  level?: number
  /** Total XP. */
  xp?: number
  /** Prestige stars after a level-100 reset. */
  prestige?: number
  /** XP earned inside the current level. */
  xpInto?: number
  /** XP the current level needs in total. */
  xpNeed?: number
  /** Consecutive daily logins. */
  loginStreak?: number
  /** Consecutive days with a seed. */
  seedStreak?: number
}

/**
 * Figures from `/api/stats/personal` that fit no TrackerStats field. The units
 * follow the invented test fixture until a live response confirms them. Plain
 * numbers: platformMeta is JSON-serialized, and bigint does not survive JSON.
 */
export interface AnimeBytesPlatformMeta {
  /** `hnrs.potential`. The active count is `hitAndRuns`. */
  potentialHnrs?: number
  /** `yen.per_hour`: yen earned per hour. */
  yenPerHour?: number
  /** `yen.per_day`: yen earned per day. */
  yenPerDay?: number
  /** `upload.raw`, in bytes. `uploadedBytes` is `upload.account`. */
  rawUploadedBytes?: number
  /** `download.raw`, in bytes. `downloadedBytes` is `download.account`. */
  rawDownloadedBytes?: number
  /** `tracker.snatched`: torrents snatched. */
  snatched?: number
  /** `tracker.seed_size`: total size seeding, in bytes. */
  seedSizeBytes?: number
  /** `tracker.avg_seed_time`: average seed time, unit unverified. */
  avgSeedTime?: number
  /** `torrents.uploaded`: torrents uploaded. */
  torrentsUploaded?: number
  /** `torrents.pruned`: torrents pruned. */
  torrentsPruned?: number
  /** `freeleech`: when personal freeleech ends, in unix seconds as sent (unverified). */
  freeleechUntil?: number
}

/**
 * CZTeam is a customised NexusPHP build whose public pages print more than the
 * header block allocates fields for.
 */
export interface CzteamPlatformMeta {
  /** "Avg seedtime": total seed time divided by snatched torrents, in seconds. */
  avgSeedTimeSeconds?: number
  /** "Total seedtime" across every torrent, in seconds. */
  totalSeedTimeSeconds?: number
  /** "Completed seeds": torrents seeded for at least seven days. */
  completedSeeds?: number
  /** Torrents the account has uploaded, from the activity summary. */
  uploads?: number
}

/**
 * TeamHD is a NexusPHP fork with no user API; seeding totals come from
 * bprate.php, which the welcome block does not carry.
 */
export interface TeamhdPlatformMeta {
  /** Seeding size from bprate.php, in bytes. */
  seedSizeBytes?: number
  /** Unread private messages the header counter reports. */
  unreadMessages?: number
}

/**
 * P49 daily profile read. Platform-agnostic: every supported tracker stores the
 * same latest-only record beside whatever its adapter wrote.
 */
export interface ProfileReadPlatformMeta {
  profileRead?: ProfileReadRecord
}

/** Union of all platform-specific metadata types */
export type PlatformMeta =
  | GGnPlatformMeta
  | GazellePlatformMeta
  | NebulancePlatformMeta
  | MamPlatformMeta
  | AvistazPlatformMeta
  | DigitalCorePlatformMeta
  | HawkePlatformMeta
  | FileListPlatformMeta
  | Unit3dPlatformMeta
  | RetrotoonPlatformMeta
  | C411PlatformMeta
  | MteamPlatformMeta
  | TorrentleechPlatformMeta
  | PortugasPlatformMeta
  | CarptPlatformMeta
  | V3xPlatformMeta
  | AnimeBytesPlatformMeta
  | CzteamPlatformMeta
  | TeamhdPlatformMeta
  | ProfileReadPlatformMeta

/** Maps platformType string → the corresponding PlatformMeta variant */
export interface PlatformMetaMap {
  ggn: GGnPlatformMeta
  gazelle: GazellePlatformMeta
  nebulance: NebulancePlatformMeta
  mam: MamPlatformMeta
  avistaz: AvistazPlatformMeta
  digitalcore: DigitalCorePlatformMeta
  hawke: HawkePlatformMeta
  filelist: FileListPlatformMeta
  unit3d: Unit3dPlatformMeta
  retrotoon: RetrotoonPlatformMeta
  c411: C411PlatformMeta
  mteam: MteamPlatformMeta
  torrentleech: TorrentleechPlatformMeta
  portugas: PortugasPlatformMeta
  carpt: CarptPlatformMeta
  v3x: V3xPlatformMeta
  animebytes: AnimeBytesPlatformMeta
  czteam: CzteamPlatformMeta
  teamhd: TeamhdPlatformMeta
}

/**
 * Fails to compile if a PlatformMetaMap key is not a real platform.
 *
 * The constraint on `Assert` is what makes it fire: a bare conditional type
 * would evaluate to `false` and compile.
 *
 * Nothing imports this; the underscore says so to the linter.
 */
type Assert<T extends true> = T
type _PlatformMetaMapKeysAreValid = Assert<
  keyof PlatformMetaMap extends PlatformType ? true : false
>

/**
 * Type-safe narrowing of PlatformMeta using the existing platformType discriminant.
 * Returns the narrowed meta if `ctx.tracker.platformType` matches, otherwise `null`.
 */
export function metaFor<P extends keyof PlatformMetaMap>(
  ctx: { tracker: { platformType: string }; meta: PlatformMeta | null },
  platform: P
): PlatformMetaMap[P] | null {
  if (!ctx.meta || ctx.tracker.platformType !== platform) return null
  return ctx.meta as PlatformMetaMap[P]
}

export interface DebugApiCall {
  label: string
  endpoint: string
  data: unknown | null
  error: string | null
}
