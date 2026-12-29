"use client"

import { H2 } from "@typography"
import { useEffect, useMemo, useState } from "react"
import { ManualValueEditor } from "@/components/dashboard/ManualValueEditor"
import { Badge } from "@/components/ui/Badge"
import { Button } from "@/components/ui/Button"
import { Notice } from "@/components/ui/Notice"
import { RequirementBarTrack } from "@/components/ui/RequirementBarTrack"
import type { TrackerRankPath, TrackerUserClass } from "@/data/tracker-registry"
import {
  formatBytesNum,
  formatDate,
  formatRatio,
  formatSeedSize,
  formatSeedTime,
} from "@/lib/formatters"
import {
  ladderUsesProfileMetrics,
  profileReadingHint,
  profileReadingStaleNotice,
} from "@/lib/profile-reading/hint"
import { readProfileReadRecord } from "@/lib/profile-reading/types"
import {
  evaluateRankGoal,
  evaluateRequirementGroup,
  type RankConditionResult,
  type RankGoalInput,
  type RankGroupResult,
  type RankMetric,
  type RankNumericCondition,
  type RankObservationMap,
  type RankRequirementGroup,
  rankDefinitionForSlug,
} from "@/lib/rank-goals"
import { buildRankLadder } from "@/lib/rank-ladder"
import type { RankManualValue, RankManualValues } from "@/lib/rank-manual-values"
import { buildRankObservations } from "@/lib/rank-observations"
import { requirementBarGeometry, strictThresholdRequirement } from "@/lib/requirement-bar"
import type { PlatformMeta, TrackerLatestStats } from "@/types/api"

interface RankGoalPanelProps {
  trackerId: number
  trackerName: string
  registrySlug: string | null
  userClasses: TrackerUserClass[]
  rankPaths?: TrackerRankPath[]
  currentRank: string | null
  stats: TrackerLatestStats | null
  joinedAt: string | null
  lastPolledAt: string | null
  accentColor: string
  platformType: string
  platformMeta: PlatformMeta | null
  /** P49 profile reading state, for the "turn it on" hint. */
  profileReadingEnabled?: boolean
  hasProfileCookie?: boolean
  initialSavedGoals?: Record<string, { targetRank: string }>
  onSavedGoalsChange?: (goals: Record<string, { targetRank: string }>) => void
  manualValues?: RankManualValues
  onSaveManualValue?: (metric: RankMetric, value: RankManualValue) => Promise<void>
  onClearManualValue?: (metric: RankMetric) => Promise<void>
}

function findUploadCondition(goal: RankRequirementGroup): RankNumericCondition | null {
  for (const condition of goal.conditions) {
    if ("conditions" in condition) {
      const found = findUploadCondition(condition)
      if (found) return found
    } else if (
      condition.kind === "numeric" &&
      condition.metric === "uploadedBytes" &&
      condition.scope !== "per-torrent"
    ) {
      return condition
    }
  }
  return null
}

function formatValue(metric: RankMetric | undefined, value: number | null): string {
  if (value === null) return "Unknown"
  if (metric === "uploadedBytes" || metric === "downloadedBytes" || metric === "bufferBytes") {
    return formatBytesNum(value)
  }
  if (metric === "seedSizeBytes") return formatSeedSize(value)
  if (metric === "averageSeedTimeSeconds" || metric === "totalSeedTimeSeconds") {
    return formatSeedTime(value)
  }
  if (metric === "accountAgeDays") return `${value} day${value === 1 ? "" : "s"}`
  if (metric === "accountRatio") return formatRatio(value)
  return String(value)
}

function statusLabel(status: "met" | "unmet" | "unknown"): string {
  return status === "met" ? "Met" : status === "unmet" ? "Not met" : "Unknown"
}

function ConditionRow({
  trackerName,
  condition,
  now,
  manual,
  onSaveManual,
  onClearManual,
}: {
  trackerName: string
  condition: RankConditionResult
  now: Date
  manual: RankManualValue | null
  onSaveManual?: (value: RankManualValue) => Promise<void>
  onClearManual?: () => Promise<void>
}) {
  const [editingManual, setEditingManual] = useState(false)
  const isTimeOnly = condition.metric === "accountAgeDays"
  const timeOnlyUnmet = isTimeOnly && condition.status === "unmet"
  const statusClass =
    condition.status === "met"
      ? "text-success"
      : timeOnlyUnmet
        ? "text-secondary"
        : condition.status === "unmet"
          ? "text-danger"
          : "text-warn"
  const barClass =
    condition.status === "met"
      ? "bg-success"
      : timeOnlyUnmet
        ? "bg-secondary"
        : condition.status === "unmet"
          ? "bg-danger"
          : "bg-warn"
  const comparison = condition.comparison ?? "gte"
  const geometry =
    condition.requiredValue !== null
      ? requirementBarGeometry({
          currentValue: condition.observedValue,
          requiredValue: condition.requiredValue,
          comparison,
          status: condition.status,
        })
      : null
  const requirementText =
    geometry?.atStrictThreshold && condition.requiredValue !== null
      ? strictThresholdRequirement(
          comparison,
          formatValue(condition.metric ?? "accountRatio", condition.observedValue),
          formatValue(condition.metric ?? "accountRatio", condition.requiredValue)
        )
      : null
  const observed =
    condition.observedValue !== null && condition.source !== "manual" && condition.manual !== true
  // A stale profile value is shown but cannot establish a condition. The user
  // can replace it with their own value until the next profile read succeeds.
  const staleProfileObservation =
    condition.source === "profile" &&
    condition.freshness === "stale" &&
    condition.observedValue !== null
  const canEnter =
    condition.status === "unknown" &&
    (!observed || staleProfileObservation) &&
    !manual &&
    condition.metric !== undefined &&
    condition.scope !== "per-torrent" &&
    condition.verification !== "unresolved" &&
    Boolean(onSaveManual && onClearManual)
  const showEditor =
    Boolean(onSaveManual && onClearManual && condition.metric) && (manual !== null || editingManual)
  const statusText =
    timeOnlyUnmet && condition.remaining !== null
      ? `in ${condition.remaining} day${condition.remaining === 1 ? "" : "s"}`
      : statusLabel(condition.status)

  return (
    <li
      className="border-t border-border py-2 first:border-t-0"
      data-rank-condition
      data-time-only={isTimeOnly}
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,auto)_auto_minmax(6rem,0.35fr)]">
        <span className="min-w-0 break-words text-xs text-primary">{condition.label}</span>
        <span className="whitespace-nowrap font-mono text-xs text-secondary">
          {formatValue(condition.metric, condition.observedValue)} /{" "}
          {formatValue(condition.metric, condition.requiredValue)}
        </span>
        <span className="col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1 sm:col-span-1">
          {condition.manual && (
            <span className="font-mono text-3xs uppercase tracking-[0.1em] text-accent">
              Manual
            </span>
          )}
          <span className={`font-mono text-2xs uppercase tracking-[0.1em] ${statusClass}`}>
            {statusText}
          </span>
          {canEnter && !editingManual && (
            <button
              type="button"
              onClick={() => setEditingManual(true)}
              className="w-fit text-2xs font-medium text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus)] focus-visible:ring-offset-1"
              data-enter-manual-value
            >
              Enter value
            </button>
          )}
        </span>
        <div className="col-span-2 sm:col-span-1" data-rank-condition-bar>
          {geometry ? (
            <RequirementBarTrack
              percent={geometry.percent}
              fillClassName={barClass}
              shortfall={geometry.atStrictThreshold}
            />
          ) : (
            <div className="h-1 rounded-full bg-control-bg" aria-hidden="true" />
          )}
        </div>
      </div>
      {requirementText && (
        <p className="mt-1 font-mono text-2xs text-danger" data-strict-requirement>
          {requirementText}
        </p>
      )}
      {showEditor && condition.metric && (
        <ManualValueEditor
          trackerName={trackerName}
          metric={condition.metric}
          label={condition.label}
          manual={manual}
          manualUsed={condition.manual === true}
          manualStale={condition.manualStale === true}
          observed={observed && !staleProfileObservation}
          canEnter={canEnter}
          now={now}
          onSave={onSaveManual as (value: RankManualValue) => Promise<void>}
          onClear={onClearManual as () => Promise<void>}
          triggerVariant="link"
          hideTrigger
          open={editingManual ? true : undefined}
          onOpenChange={setEditingManual}
        />
      )}
    </li>
  )
}

function groupConditions(result: RankGroupResult | null): RankConditionResult[] {
  if (!result) return []
  return result.conditions.flatMap((condition) =>
    "conditions" in condition ? groupConditions(condition) : [condition]
  )
}

export function RankGoalPanel({
  trackerId,
  trackerName,
  registrySlug,
  userClasses,
  rankPaths,
  currentRank,
  stats,
  joinedAt,
  lastPolledAt,
  accentColor,
  platformType,
  platformMeta,
  profileReadingEnabled,
  hasProfileCookie,
  initialSavedGoals,
  onSavedGoalsChange,
  manualValues = {},
  onSaveManualValue,
  onClearManualValue,
}: RankGoalPanelProps) {
  const pilot = useMemo(() => rankDefinitionForSlug(registrySlug), [registrySlug])
  // Seed size and average seed time are unknown on every ladder rung until the
  // profile page is read, so the hint is not tied to the selected target.
  const profileHint = ladderUsesProfileMetrics(userClasses)
    ? profileReadingHint(
        { registrySlug, profileReadingEnabled, hasProfileCookie, platformMeta },
        "seedSizeBytes"
      )
    : null
  const targetOptions = useMemo(() => Object.keys(pilot?.goals ?? {}), [pilot])
  const nextRequirements = useMemo(() => {
    const ladder = buildRankLadder(userClasses, currentRank)
    const next = ladder?.rungs[ladder.currentIndex + 1]
    return next?.requirements ?? null
  }, [userClasses, currentRank])
  const initialTarget = initialSavedGoals?.[String(trackerId)]?.targetRank ?? null
  const [target, setTarget] = useState<string | null>(
    initialTarget && targetOptions.includes(initialTarget) ? initialTarget : null
  )
  const [savedGoals, setSavedGoals] = useState<Record<string, { targetRank: string }>>(
    initialSavedGoals ?? {}
  )
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState<Date | null>(null)

  useEffect(() => {
    setNow(new Date())
    fetch("/api/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { rankGoals?: string | null } | null) => {
        let parsed: Record<string, { targetRank: string }> = {}
        try {
          if (data?.rankGoals) {
            parsed = JSON.parse(data.rankGoals) as Record<string, { targetRank: string }>
          }
        } catch {
          parsed = {}
        }
        setSavedGoals(parsed)
        onSavedGoalsChange?.(parsed)
        const saved = parsed[String(trackerId)]?.targetRank
        setTarget(saved && targetOptions.includes(saved) ? saved : null)
      })
      .catch(() => setTarget(null))
      .finally(() => setLoaded(true))
  }, [trackerId, targetOptions, onSavedGoalsChange])

  const profileRead = readProfileReadRecord(platformMeta)
  const profileStopped =
    profileRead?.status === "session_expired"
      ? "Session expired"
      : profileRead?.status === "page_changed"
        ? "Page changed"
        : null

  // A finished read older than the freshness window is not a stop, but the
  // values below it are still out of date. Say so instead of leaving the
  // UNKNOWN rows unexplained.
  const profileStale = useMemo(
    () =>
      now && ladderUsesProfileMetrics(userClasses)
        ? profileReadingStaleNotice(
            { registrySlug, profileReadingEnabled, hasProfileCookie, platformMeta },
            now
          )
        : null,
    [now, userClasses, registrySlug, profileReadingEnabled, hasProfileCookie, platformMeta]
  )

  const observationMap = useMemo<RankObservationMap>(
    () =>
      buildRankObservations({
        latestStats: stats,
        lastPolledAt,
        platformType,
        platformMeta,
        now: now ?? new Date(0),
      }),
    [stats, lastPolledAt, now, platformType, platformMeta]
  )
  const savedTarget = savedGoals[String(trackerId)]?.targetRank ?? null
  const targetInvalid = Boolean(savedTarget && !targetOptions.includes(savedTarget))
  const goalInput = useMemo<RankGoalInput>(
    () => ({
      userClasses,
      rankPaths,
      currentRank,
      observations: observationMap,
      manualValues,
      now: now ?? new Date(0),
      joinedAt,
      structuredGoals: pilot?.goals,
    }),
    [userClasses, rankPaths, currentRank, observationMap, manualValues, now, joinedAt, pilot]
  )
  const goal = target ? pilot?.goals[target] : undefined
  const result = goal && now ? evaluateRequirementGroup(goal, goalInput) : null
  const nextRank = !target && now ? evaluateRankGoal(goalInput).nextRank : null
  // A class without checks can't be a target, it would read "0 of 0 met".
  const suggestion = nextRank && targetOptions.includes(nextRank) ? nextRank : null
  const conditions = groupConditions(result)
  const upload = goal ? findUploadCondition(goal) : null
  const uploadUnresolved = upload?.verification === "unresolved"
  const counts = result?.progress ?? { met: 0, unmet: 0, unknown: 0, total: 0 }
  const eligible = result?.status === "met"

  async function chooseTarget(nextTarget: string) {
    const previous = target
    setTarget(nextTarget)
    setSaving(true)
    setError(null)
    try {
      const updated = {
        ...savedGoals,
        [String(trackerId)]: { targetRank: nextTarget },
      }
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rankGoals: updated }),
      })
      if (!res.ok) {
        setTarget(previous)
        setError("Could not save the selected rank goal")
        return
      }
      setSavedGoals(updated)
      onSavedGoalsChange?.(updated)
    } catch {
      setTarget(previous)
      setError("Network error. Could not save the selected rank goal")
    } finally {
      setSaving(false)
    }
  }

  async function clearTarget() {
    if (!savedTarget) {
      setTarget(null)
      return
    }
    const updated = { ...savedGoals }
    delete updated[String(trackerId)]
    setSaving(true)
    setError(null)
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rankGoals: updated }),
      })
      if (!res.ok) {
        setError("Could not clear the selected rank goal")
        return
      }
      setSavedGoals(updated)
      onSavedGoalsChange?.(updated)
      setTarget(null)
    } catch {
      setError("Network error. Could not clear the selected rank goal")
    } finally {
      setSaving(false)
    }
  }

  if (!pilot || targetOptions.length === 0) {
    return (
      <section
        id="rank-goal"
        className="scroll-mt-16 border border-border border-t-2 bg-raised p-4"
      >
        <H2 className="uppercase tracking-wider">Rank goal</H2>
        {nextRequirements ? (
          <div className="mt-2 flex flex-col gap-0.5">
            <span className="text-xs text-tertiary">
              From tracker rules (not tracked automatically)
            </span>
            <p className="text-xs text-secondary">{nextRequirements}</p>
          </div>
        ) : (
          <p className="mt-2 text-xs text-secondary">
            No next-class requirements are published for this tracker.
          </p>
        )}
      </section>
    )
  }

  return (
    <section
      id="rank-goal"
      className="scroll-mt-16 border border-border border-t-2 bg-raised p-4"
      style={{ borderTopColor: accentColor }}
      data-rank-goal-panel
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <H2 className="uppercase tracking-wider">Rank goal</H2>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className="font-cond text-4xs uppercase tracking-[0.12em] text-secondary">
              Target rank
            </span>
            <select
              className="border border-border bg-control-bg px-3 py-2 font-mono text-xs text-primary"
              value={target ?? ""}
              onChange={(e) => {
                if (e.target.value) void chooseTarget(e.target.value)
              }}
              disabled={saving || !loaded}
              aria-label="Target rank"
            >
              <option value="">Choose a target</option>
              {targetOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          {savedTarget && (
            <Button
              size="sm"
              variant="ghost"
              text="Clear target"
              onClick={() => void clearTarget()}
              disabled={saving}
            />
          )}
        </div>
      </div>

      {profileStopped && (
        <p className="mt-3 font-mono text-4xs text-warn" data-profile-read-stopped>
          <span className="font-semibold">{profileStopped}.</span> Profile reading stopped, so the
          last values are out of date. Save a new cookie in this tracker's settings.
        </p>
      )}
      {!profileStopped && profileHint && (
        <p className="mt-3 font-mono text-4xs text-warn" data-profile-hint>
          {profileHint}
        </p>
      )}
      {!profileStopped && !profileHint && profileStale && (
        <p className="mt-3 font-mono text-4xs text-warn" data-profile-stale>
          {profileStale}
        </p>
      )}

      {!loaded || !now ? (
        <p className="mt-3 font-mono text-xs text-secondary" role="status">
          Loading…
        </p>
      ) : !target ? (
        <div className="mt-3 flex flex-col gap-2">
          {targetInvalid && savedTarget && (
            <p className="font-mono text-4xs text-warn">
              Your saved target "{savedTarget}" has no requirements that can be tracked. Clear it or
              choose another.
            </p>
          )}
          {suggestion && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                text={`Use ${suggestion} as target`}
                onClick={() => void chooseTarget(suggestion)}
                disabled={saving}
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge variant={eligible ? "success" : "default"}>
              {counts.met} of {counts.total} met
              {counts.unknown > 0 ? `, ${counts.unknown} unknown` : ""}
            </Badge>
            {eligible && (
              <span className="font-mono text-4xs text-secondary">
                All met. The site promotes on its own schedule.
              </span>
            )}
          </div>
          {uploadUnresolved && (
            <p className="mt-2 font-mono text-4xs text-warn">
              Upload target unclear: the rules don't say whether GB means GB or GiB.
            </p>
          )}
          <ul className="mt-2">
            {conditions.map((condition) => (
              <ConditionRow
                key={condition.id}
                trackerName={trackerName}
                condition={condition}
                now={now ?? new Date(0)}
                manual={condition.metric ? (manualValues[condition.metric] ?? null) : null}
                onSaveManual={
                  onSaveManualValue && condition.metric
                    ? (value) => onSaveManualValue(condition.metric as RankMetric, value)
                    : undefined
                }
                onClearManual={
                  onClearManualValue && condition.metric
                    ? () => onClearManualValue(condition.metric as RankMetric)
                    : undefined
                }
              />
            ))}
          </ul>
          <p
            className="mt-3 border-t border-border pt-2 font-mono text-2xs text-tertiary"
            data-rank-source
          >
            {pilot.source.verification === "published" && pilot.source.accessedAt
              ? `Rules checked against the site on ${formatDate(pilot.source.accessedAt)}.`
              : "These rules have not been checked against the site yet."}{" "}
            Sources and your own checks are in the dashboard's Ranks view.
          </p>
          <Notice message={error} />
        </>
      )}
    </section>
  )
}
