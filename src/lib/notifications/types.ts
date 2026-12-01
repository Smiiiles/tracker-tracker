// src/lib/notifications/types.ts

export const SUPPORTED_NOTIFICATION_TYPES = ["discord", "telegram", "ntfy"] as const
export const VALID_NOTIFICATION_TYPES = [
  "discord",
  "gotify",
  "telegram",
  "ntfy",
  "slack",
  "email",
] as const
export type NotificationTargetType = (typeof VALID_NOTIFICATION_TYPES)[number]

export const VALID_EVENT_TYPES = [
  "ratio_drop",
  "hit_and_run",
  "tracker_down",
  "buffer_milestone",
  "warned",
  "ratio_danger",
  "zero_seeding",
  "rank_change",
  "target_reached",
  "ratio_near_danger",
  "login_due",
  "anniversary",
  "bonus_cap",
  "vip_expiring",
  "unsatisfied_limit",
  "active_hnrs",
  "download_disabled",
] as const
export type NotificationEventType = (typeof VALID_EVENT_TYPES)[number]

export interface NotificationThresholds {
  ratioDropDelta?: number
  bufferMilestoneBytes?: number
  bonusCapLimit?: number // default 99999, used for MAM specifically
  vipExpiringDays?: number // default 7
  unsatisfiedLimitPercent?: number // default 80
}

export interface DiscordConfig {
  webhookUrl: string
}
export interface GotifyConfig {
  serverUrl: string
  appToken: string
}
export interface TelegramConfig {
  botToken: string
  chatId: string
}

export interface NtfyConfig {
  serverUrl: string
  topic: string
  authToken?: string
  /** Explicit per-target opt-in for a homelab/private ntfy server. */
  allowPrivateNetwork?: boolean
}
export interface SlackConfig {
  webhookUrl: string
}
export interface EmailConfig {
  host: string
  port: number
  username: string
  password: string
  from: string
  to: string
}

export type NotificationConfig =
  DiscordConfig | GotifyConfig | TelegramConfig | NtfyConfig | SlackConfig | EmailConfig

export interface SnapshotContext {
  trackerId: number
  trackerName: string
  storeUsernames: boolean
  currentRatio: number | null
  previousRatio: number | null
  currentHnrs: number | null
  previousHnrs: number | null
  currentBufferBytes: bigint | null
  previousBufferBytes: bigint | null
  trackerDown: boolean
  trackerError: string | null
  currentWarned: boolean | null
  previousWarned: boolean | null
  currentSeedingCount: number | null
  currentGroup: string | null
  previousGroup: string | null
  trackerIsActive: boolean
  trackerPausedAt: string | null
  trackerJoinedAt: string | null
  /** Registry slug, used to resolve the saved target's ladder position. */
  trackerRegistrySlug?: string | null
  /** Calendar days until the login deadline; 0 means overdue or due today. */
  loginDueInDays?: number | null
  /** Current and previous polls against the saved target, when one exists. */
  targetReached?: boolean | null
  previousTargetReached?: boolean | null
  targetRank?: string | null
  // The effective requirement: live requiredRatio when the adapter reports
  // one, registry minimumRatio otherwise (resolveRequiredRatio).
  minimumRatio: number | undefined
  // Platform-specific fields. pollTracker fills them for MAM and for the
  // DOWNLOAD_ALERT_PLATFORMS in tracker-scheduler.ts, and leaves them undefined for others.
  platformContext?: {
    currentSeedbonus: number | null
    previousSeedbonus: number | null
    vipUntil: string | null
    unsatisfiedCount: number | null
    unsatisfiedLimit: number | null
    inactiveHnrCount: number | null
    previousInactiveHnrCount: number | null
    canDownload: boolean | null
    previousCanDownload: boolean | null
  }
}

/** Safely parse JSONB thresholds with runtime field validation */
export function parseThresholds(raw: unknown): NotificationThresholds {
  if (!raw || typeof raw !== "object") return {}
  const r = raw as Record<string, unknown>
  return {
    ...(typeof r.ratioDropDelta === "number" ? { ratioDropDelta: r.ratioDropDelta } : {}),
    ...(typeof r.bufferMilestoneBytes === "number"
      ? { bufferMilestoneBytes: r.bufferMilestoneBytes }
      : {}),
    ...(typeof r.bonusCapLimit === "number" ? { bonusCapLimit: r.bonusCapLimit } : {}),
    ...(typeof r.vipExpiringDays === "number" ? { vipExpiringDays: r.vipExpiringDays } : {}),
    ...(typeof r.unsatisfiedLimitPercent === "number"
      ? { unsatisfiedLimitPercent: r.unsatisfiedLimitPercent }
      : {}),
  }
}

// Type guards: validates shape only. Callers must also check target.type
// since DiscordConfig and SlackConfig share the same { webhookUrl } shape.
export function isDiscordConfig(config: NotificationConfig): config is DiscordConfig {
  return "webhookUrl" in config && typeof config.webhookUrl === "string"
}

export function isTelegramConfig(config: NotificationConfig): config is TelegramConfig {
  return (
    "botToken" in config &&
    "chatId" in config &&
    typeof config.botToken === "string" &&
    typeof config.chatId === "string"
  )
}

export function isNtfyConfig(config: NotificationConfig): config is NtfyConfig {
  return (
    "serverUrl" in config &&
    "topic" in config &&
    typeof config.serverUrl === "string" &&
    typeof config.topic === "string"
  )
}

export function isNotificationConfig(value: unknown): value is NotificationConfig {
  if (!value || typeof value !== "object") return false
  const obj = value as Record<string, unknown>
  if (typeof obj.webhookUrl === "string") return true
  if (typeof obj.serverUrl === "string" && typeof obj.appToken === "string") return true
  if (typeof obj.botToken === "string" && typeof obj.chatId === "string") return true
  if (typeof obj.serverUrl === "string" && typeof obj.topic === "string") return true
  if (
    typeof obj.host === "string" &&
    typeof obj.port === "number" &&
    typeof obj.from === "string" &&
    typeof obj.to === "string"
  )
    return true
  return false
}

/**
 * Every boolean notify column on notification_targets. The PATCH route writes
 * only the keys listed here, so a column missing from this list is accepted
 * and silently dropped. notification-toggle-keys.test.ts pins it to the schema.
 */
export const NOTIFY_TOGGLE_KEYS = [
  "notifyRatioDrop",
  "notifyHitAndRun",
  "notifyTrackerDown",
  "notifyBufferMilestone",
  "notifyWarned",
  "notifyRatioDanger",
  "notifyZeroSeeding",
  "notifyRankChange",
  "notifyLoginDue",
  "notifyAnniversary",
  "notifyBonusCap",
  "notifyVipExpiring",
  "notifyUnsatisfiedLimit",
  "notifyActiveHnrs",
  "notifyDownloadDisabled",
] as const

// Telegram bot tokens look like 123456:ABC-DEF...; reject whitespace and
// obviously malformed values without echoing them.
export const TELEGRAM_BOT_TOKEN_RE = /^\d{5,}:[A-Za-z0-9_-]{20,}$/

// Discord webhook URL pattern
export const DISCORD_WEBHOOK_RE = /^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]+$/
