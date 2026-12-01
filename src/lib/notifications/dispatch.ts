// src/lib/notifications/dispatch.ts

import { eq } from "drizzle-orm"
import { MAM_BONUS_CAP } from "@/data/platform-types"
import { registryEntryFor } from "@/data/tracker-registry"
import { db } from "@/lib/db"
import type { NotificationTargetRow } from "@/lib/db/schema"
import { appSettings, notificationDeliveryState, notificationTargets } from "@/lib/db/schema"
import { markQuietPending } from "@/lib/digest"
import {
  BUFFER_MILESTONE_DEFAULT_BYTES,
  RATIO_DROP_DELTA_DEFAULT,
  UNSATISFIED_LIMIT_PCT_DEFAULT,
  VIP_EXPIRING_DAYS_DEFAULT,
} from "@/lib/limits"
import { log } from "@/lib/logger"
import { isOutboundDisabled } from "@/lib/network"
import { decryptNotificationConfig } from "@/lib/notifications/decrypt"
import {
  type DeliveryResult,
  deliverDiscordWebhook,
  deliverNtfyMessage,
  deliverTelegramMessage,
} from "@/lib/notifications/deliver"
import {
  buildDiscordEmbed,
  buildNtfyMessage,
  buildTelegramMessage,
} from "@/lib/notifications/payload"
import {
  type DiscordConfig,
  isDiscordConfig,
  isNtfyConfig,
  isTelegramConfig,
  type NotificationEventType,
  type NotificationThresholds,
  type NtfyConfig,
  parseThresholds,
  type SnapshotContext,
  type TelegramConfig,
} from "@/lib/notifications/types"
import { isCriticalQuietEvent, isQuietHours, quietHoursConfigFromSettings } from "@/lib/quiet-hours"
import { ladderPosition } from "@/lib/rank-ladder"
import { parseSavedRankGoals } from "@/lib/rank-summary"
import {
  checkActiveHnrs,
  checkAnniversaryMilestone,
  checkBonusCapReached,
  checkBufferMilestoneCrossed,
  checkDownloadDisabled,
  checkHnrIncrease,
  checkRankChange,
  checkRatioBelowMinimumTransition,
  checkRatioDelta,
  checkRatioNearMinimum,
  checkUnsatisfiedLimitApproaching,
  checkVipExpiringSoon,
  checkWarnedTransition,
  checkZeroSeeding,
  EVENT_SNOOZE_MS,
} from "@/lib/tracker-events"

export async function dispatchNotifications(
  ctx: SnapshotContext,
  encryptionKey: Buffer,
  enabledTargets?: NotificationTargetRow[]
): Promise<void> {
  // Before the targets query, so no cooldown or delivery row is written either.
  if (isOutboundDisabled()) {
    log.debug(
      `dispatchNotifications: skipped for tracker ${ctx.trackerId}, outbound requests are off`
    )
    return
  }
  // Use pre-fetched targets if provided, otherwise query (backward-compat)
  let targets: NotificationTargetRow[]
  if (enabledTargets) {
    targets = enabledTargets
  } else {
    try {
      targets = await db
        .select()
        .from(notificationTargets)
        .where(eq(notificationTargets.enabled, true))
    } catch (err) {
      log.error(
        `dispatchNotifications: failed to query targets: ${err instanceof Error ? err.message : "Unknown"}`
      )
      return
    }
  }

  if (targets.length === 0) return

  // Batch-fetch all cooldown state for this tracker in one query
  let cooldownMap = new Map<string, Date | null>()
  try {
    const cooldownRows = await db
      .select({
        targetId: notificationDeliveryState.targetId,
        eventType: notificationDeliveryState.eventType,
        snoozedUntil: notificationDeliveryState.snoozedUntil,
      })
      .from(notificationDeliveryState)
      .where(eq(notificationDeliveryState.trackerId, ctx.trackerId))

    cooldownMap = new Map(cooldownRows.map((r) => [`${r.targetId}:${r.eventType}`, r.snoozedUntil]))
  } catch (err) {
    log.error(
      `dispatchNotifications: failed to fetch cooldown state for tracker ${ctx.trackerId}: ${err instanceof Error ? err.message : "Unknown"}. Proceeding without cooldown checks.`
    )
  }

  const now = new Date()
  const [quietSettings] = await db
    .select({
      quietHoursEnabled: appSettings.quietHoursEnabled,
      quietHoursStart: appSettings.quietHoursStart,
      quietHoursEnd: appSettings.quietHoursEnd,
      quietHoursTimezone: appSettings.quietHoursTimezone,
      quietHoursCriticalBypass: appSettings.quietHoursCriticalBypass,
      rankGoals: appSettings.rankGoals,
    })
    .from(appSettings)
    .limit(1)
  const quietConfig = quietSettings ? quietHoursConfigFromSettings(quietSettings) : null
  const quiet = quietConfig ? isQuietHours(quietConfig, now) : false

  // P52: target reached is a transition, not "currently at the target". The
  // ladder comparison uses the same registry order as the tracker page.
  const targetRank =
    parseSavedRankGoals(quietSettings?.rankGoals ?? null)[String(ctx.trackerId)]?.targetRank ?? null
  const entry = registryEntryFor({ registrySlug: ctx.trackerRegistrySlug ?? null })
  const requiredPosition =
    targetRank && entry ? ladderPosition(entry.userClasses, targetRank) : null
  const currentPosition = entry ? ladderPosition(entry.userClasses, ctx.currentGroup) : null
  const previousPosition = entry ? ladderPosition(entry.userClasses, ctx.previousGroup) : null
  const eventCtx: SnapshotContext = {
    ...ctx,
    targetRank,
    targetReached:
      requiredPosition !== null && currentPosition !== null
        ? currentPosition >= requiredPosition
        : null,
    previousTargetReached:
      requiredPosition !== null && previousPosition !== null
        ? previousPosition >= requiredPosition
        : null,
  }

  for (const target of targets) {
    try {
      // Scope filter. null means all trackers, array means specific tracker IDs
      if (target.scope !== null && !target.scope.includes(ctx.trackerId)) continue

      const events = detectEvents(eventCtx, target)
      if (events.length === 0) continue

      let activeEvents = events
      if (quiet && quietConfig) {
        if (!quietConfig.criticalBypass) {
          await markQuietPending([target.id], now).catch((err) => {
            log.error(err, "Failed to persist quiet-hours pending state")
          })
          continue
        }
        activeEvents = events.filter(isCriticalQuietEvent)
        if (activeEvents.length < events.length) {
          await markQuietPending([target.id], now).catch((err) => {
            log.error(err, "Failed to persist quiet-hours pending state")
          })
        }
        if (activeEvents.length === 0) continue
      }

      // Pre-compute anniversary label once per target (avoid double-calling checkAnniversaryMilestone)
      const anniversaryLabel = events.includes("anniversary")
        ? checkAnniversaryMilestone(ctx.trackerJoinedAt)?.label
        : undefined
      const targetThresholds = parseThresholds(target.thresholds)

      let discordConfig: DiscordConfig | null = null
      let telegramConfig: TelegramConfig | null = null
      let ntfyConfig: NtfyConfig | null = null
      try {
        const raw = decryptNotificationConfig(target, encryptionKey)
        if (target.type === "discord" && isDiscordConfig(raw)) {
          discordConfig = raw
        } else if (target.type === "telegram" && isTelegramConfig(raw)) {
          telegramConfig = raw
        } else if (target.type === "ntfy" && isNtfyConfig(raw)) {
          ntfyConfig = raw
        } else {
          log.error(
            `dispatchNotifications: decrypted config does not match target type "${target.type}" for "${target.name}" (id=${target.id})`
          )
          continue
        }
      } catch {
        log.error(
          `dispatchNotifications: cannot decrypt config for notification target "${target.name}" (id=${target.id})`
        )
        continue
      }

      // Collect per-target delivery results
      let finalStatus: "delivered" | "failed" | "rate_limited" | null = null
      let finalError: string | null = null

      for (const event of activeEvents) {
        try {
          // Cooldown check. In-memory lookup from batched query
          const snoozedUntil = cooldownMap.get(`${target.id}:${event}`)
          // A paused tracker's tracker_down is the retry that turned the pause hard, never snoozed.
          const hardened = event === "tracker_down" && ctx.trackerPausedAt !== null
          if (snoozedUntil && now < snoozedUntil && !hardened) continue

          const messageInput = {
            eventType: event,
            trackerName: ctx.trackerName,
            includeTrackerName: target.includeTrackerName,
            storeUsernames: ctx.storeUsernames,
            data: buildEventData(event, eventCtx, targetThresholds, anniversaryLabel),
          }

          let result: DeliveryResult
          if (discordConfig) {
            const embed = buildDiscordEmbed(messageInput)
            result = await deliverDiscordWebhook(target.id, discordConfig.webhookUrl, [embed])
          } else if (telegramConfig) {
            const text = buildTelegramMessage(messageInput)
            result = await deliverTelegramMessage(
              target.id,
              telegramConfig.botToken,
              telegramConfig.chatId,
              text
            )
          } else if (ntfyConfig) {
            const ntfyMessage = buildNtfyMessage(messageInput)
            result = await deliverNtfyMessage(
              target.id,
              ntfyConfig,
              ntfyMessage.title,
              ntfyMessage.message
            )
          } else {
            continue
          }

          // Track worst-case status for this target: failed > rate_limited > delivered
          if (
            !finalStatus ||
            result.status === "failed" ||
            (result.status === "rate_limited" && finalStatus === "delivered")
          ) {
            finalStatus = result.status
            finalError = result.error ?? null
          }

          if (result.success) {
            try {
              const snoozedUntilDate = new Date(now.getTime() + EVENT_SNOOZE_MS[event])
              await db
                .insert(notificationDeliveryState)
                .values({
                  targetId: target.id,
                  trackerId: ctx.trackerId,
                  eventType: event,
                  lastNotifiedAt: now,
                  snoozedUntil: snoozedUntilDate,
                })
                .onConflictDoUpdate({
                  target: [
                    notificationDeliveryState.targetId,
                    notificationDeliveryState.trackerId,
                    notificationDeliveryState.eventType,
                  ],
                  set: { lastNotifiedAt: now, snoozedUntil: snoozedUntilDate },
                })
            } catch (cooldownErr) {
              log.error(
                `dispatchNotifications: delivered "${event}" to "${target.name}" but failed to record cooldown (may re-send next cycle): ${cooldownErr instanceof Error ? cooldownErr.message : "Unknown"}`
              )
            }
          }
        } catch (err) {
          log.error(
            `dispatchNotifications: failed to deliver event "${event}" for target "${target.name}" (id=${target.id}): ${err instanceof Error ? err.message : "Unknown"}`
          )
        }
      }

      // Write delivery status
      if (finalStatus) {
        try {
          await db
            .update(notificationTargets)
            .set({
              lastDeliveryStatus: finalStatus,
              lastDeliveryAt: now,
              lastDeliveryError: finalError,
            })
            .where(eq(notificationTargets.id, target.id))
        } catch (statusErr) {
          log.error(
            `dispatchNotifications: delivered to "${target.name}" but failed to write delivery status: ${statusErr instanceof Error ? statusErr.message : "Unknown"}`
          )
        }
      }
    } catch (err) {
      log.error(
        `dispatchNotifications: failed processing target "${target.name}" (id=${target.id}): ${err instanceof Error ? err.message : "Unknown"}`
      )
    }
  }
}

/** @internal Used by tests. */
export function detectEvents(
  ctx: SnapshotContext,
  target: NotificationTargetRow
): NotificationEventType[] {
  const events: NotificationEventType[] = []
  const thresholds = parseThresholds(target.thresholds)

  if (
    target.notifyRatioDrop &&
    checkRatioDelta(
      ctx.previousRatio,
      ctx.currentRatio,
      thresholds.ratioDropDelta ?? RATIO_DROP_DELTA_DEFAULT
    )
  ) {
    events.push("ratio_drop")
  }

  if (target.notifyHitAndRun && checkHnrIncrease(ctx.previousHnrs, ctx.currentHnrs)) {
    events.push("hit_and_run")
  }

  if (target.notifyTrackerDown && ctx.trackerDown) {
    events.push("tracker_down")
  }

  if (
    target.notifyBufferMilestone &&
    checkBufferMilestoneCrossed(
      ctx.currentBufferBytes,
      ctx.previousBufferBytes,
      BigInt(thresholds.bufferMilestoneBytes ?? BUFFER_MILESTONE_DEFAULT_BYTES)
    )
  ) {
    events.push("buffer_milestone")
  }

  if (target.notifyWarned && checkWarnedTransition(ctx.previousWarned, ctx.currentWarned)) {
    events.push("warned")
  }

  if (
    target.notifyRatioDanger &&
    checkRatioBelowMinimumTransition(ctx.previousRatio, ctx.currentRatio, ctx.minimumRatio)
  ) {
    events.push("ratio_danger")
  }

  if (target.notifyRatioDanger && checkRatioNearMinimum(ctx.currentRatio, ctx.minimumRatio)) {
    events.push("ratio_near_danger")
  }

  if (target.notifyZeroSeeding && checkZeroSeeding(ctx.currentSeedingCount, ctx.trackerIsActive)) {
    events.push("zero_seeding")
  }

  const targetReachedNow =
    target.notifyRankChange && ctx.targetReached === true && ctx.previousTargetReached === false
  if (targetReachedNow) {
    events.push("target_reached")
  } else if (target.notifyRankChange) {
    const newGroup = checkRankChange(ctx.currentGroup, ctx.previousGroup)
    if (newGroup) events.push("rank_change")
  }

  if (
    target.notifyLoginDue &&
    ctx.loginDueInDays !== null &&
    ctx.loginDueInDays !== undefined &&
    ctx.loginDueInDays <= 7
  ) {
    events.push("login_due")
  }

  if (target.notifyAnniversary && checkAnniversaryMilestone(ctx.trackerJoinedAt)) {
    events.push("anniversary")
  }

  if (target.notifyBonusCap) {
    const capLimit = (thresholds?.bonusCapLimit as number | undefined) ?? MAM_BONUS_CAP
    if (
      checkBonusCapReached(
        ctx.platformContext?.currentSeedbonus ?? null,
        ctx.platformContext?.previousSeedbonus ?? null,
        capLimit
      )
    ) {
      events.push("bonus_cap")
    }
  }

  if (target.notifyVipExpiring) {
    const days = (thresholds?.vipExpiringDays as number | undefined) ?? VIP_EXPIRING_DAYS_DEFAULT
    if (checkVipExpiringSoon(ctx.platformContext?.vipUntil ?? null, days)) {
      events.push("vip_expiring")
    }
  }

  if (target.notifyUnsatisfiedLimit) {
    const pct =
      (thresholds?.unsatisfiedLimitPercent as number | undefined) ?? UNSATISFIED_LIMIT_PCT_DEFAULT
    if (
      checkUnsatisfiedLimitApproaching(
        ctx.platformContext?.unsatisfiedCount ?? null,
        ctx.platformContext?.unsatisfiedLimit ?? null,
        pct
      )
    ) {
      events.push("unsatisfied_limit")
    }
  }

  if (target.notifyActiveHnrs) {
    if (
      checkActiveHnrs(
        ctx.platformContext?.inactiveHnrCount ?? null,
        ctx.platformContext?.previousInactiveHnrCount ?? null
      )
    ) {
      events.push("active_hnrs")
    }
  }

  if (target.notifyDownloadDisabled) {
    if (
      checkDownloadDisabled(
        ctx.platformContext?.canDownload ?? null,
        ctx.platformContext?.previousCanDownload ?? null
      )
    ) {
      events.push("download_disabled")
    }
  }

  return events
}

/** @internal Used by tests. */
export function buildEventData(
  event: NotificationEventType,
  ctx: SnapshotContext,
  thresholds?: NotificationThresholds | null,
  anniversaryLabel?: string
): Record<string, unknown> {
  switch (event) {
    case "ratio_drop":
      return { previousRatio: ctx.previousRatio, currentRatio: ctx.currentRatio }
    case "hit_and_run":
      return { previousHnrs: ctx.previousHnrs, currentHnrs: ctx.currentHnrs }
    case "tracker_down":
      return { error: ctx.trackerError ?? "Unknown error", paused: ctx.trackerPausedAt !== null }
    case "buffer_milestone":
      return { bufferBytes: Number(ctx.currentBufferBytes ?? 0n) }
    case "warned":
      return {}
    case "ratio_danger":
      return { currentRatio: ctx.currentRatio, minimumRatio: ctx.minimumRatio }
    case "ratio_near_danger":
      return { currentRatio: ctx.currentRatio, minimumRatio: ctx.minimumRatio }
    case "zero_seeding":
      return {}
    case "rank_change":
      return { newGroup: ctx.currentGroup, previousGroup: ctx.previousGroup }
    case "target_reached":
      return { newGroup: ctx.currentGroup, targetRank: ctx.targetRank ?? null }
    case "login_due":
      return { daysUntilLogin: ctx.loginDueInDays ?? null }
    case "anniversary":
      return { label: anniversaryLabel ?? "Anniversary" }
    case "bonus_cap": {
      const effectiveCap = (thresholds?.bonusCapLimit as number | undefined) ?? MAM_BONUS_CAP
      return { currentBonus: ctx.platformContext?.currentSeedbonus ?? null, capLimit: effectiveCap }
    }
    case "vip_expiring":
      return { vipUntil: ctx.platformContext?.vipUntil ?? null }
    case "unsatisfied_limit":
      return {
        count: ctx.platformContext?.unsatisfiedCount ?? null,
        limit: ctx.platformContext?.unsatisfiedLimit ?? null,
      }
    case "active_hnrs":
      return { count: ctx.platformContext?.inactiveHnrCount ?? null }
    case "download_disabled":
      return {}
    default:
      return {}
  }
}
