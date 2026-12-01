// src/components/dashboard/RankOverview.tsx
//
// P41 dashboard Ranks view. One compact section per active tracker answers:
// which class am I in, which class is the target, and does every condition
// meet its requirement? Unknown values carry a written reason.

"use client"

import { ExternalLinkSmallIcon } from "@icons"
import { useEffect, useMemo, useState } from "react"
import { ManualValueEditor } from "@/components/dashboard/ManualValueEditor"
import { Badge, Button, FilterPill } from "@/components/ui"
import { type ClipboardOutcome, copyTextToClipboard } from "@/lib/clipboard"
import { formatDate, localDateStr } from "@/lib/formatters"
import { formatProfileReadAge } from "@/lib/profile-reading/labels"
import type { RankGoalStatus, RankMetric } from "@/lib/rank-goals"
import { OUTSIDE_LADDER_NOTE } from "@/lib/rank-ladder"
import {
  apiDoesNotReportMessage,
  type RankManualValue,
  type RankManualValuesByTracker,
} from "@/lib/rank-manual-values"
import { buildRankOverviewMarkdown } from "@/lib/rank-markdown"
import {
  buildRankOverviews,
  type RankCoverage,
  type RankOverview as RankOverviewData,
} from "@/lib/rank-overview"
import { rankLadderStateLabel } from "@/lib/rank-summary"
import type { RankCheck, RankCheckVerdict } from "@/lib/recruitment-state"
import type { TrackerSummary } from "@/types/api"

interface RankOverviewProps {
  trackers: TrackerSummary[]
  savedGoals: Record<string, { targetRank: string }>
  checks: Record<string, RankCheck>
  onSaveCheck: (trackerId: number, check: RankCheck | null) => Promise<void>
  manualValues?: RankManualValuesByTracker
  onSaveManualValue?: (
    trackerId: number,
    metric: RankMetric,
    value: RankManualValue
  ) => Promise<void>
  onClearManualValue?: (trackerId: number, metric: RankMetric) => Promise<void>
  now?: Date
}

function statusLabel(status: RankGoalStatus): string {
  return status === "met" ? "Met" : status === "unmet" ? "Not met" : "Unknown"
}

function statusTone(status: RankGoalStatus): string {
  return status === "met" ? "text-success" : status === "unmet" ? "text-danger" : "text-warn"
}

function targetLabel(overview: RankOverviewData): string {
  if (!overview.targetClass) return rankLadderStateLabel(overview.ladderState)
  if (overview.targetKind === "saved") return `Target: ${overview.targetClass}`
  return `Next automatic class: ${overview.targetClass}`
}

function verificationLabel(verification: RankOverviewData["source"]["verification"]): string {
  if (verification === "published") return "Checked against the site"
  if (verification === "unresolved") return "Not checked against the site"
  return "No source"
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <span className="block font-cond text-2xs font-semibold uppercase tracking-[0.1em] text-tertiary md:hidden">
        {label}
      </span>
      <span className="block break-words text-xs text-secondary">{children}</span>
    </div>
  )
}

function ConditionRow({
  trackerName,
  condition,
  now,
  onSaveManual,
  onClearManual,
}: {
  trackerName: string
  condition: RankOverviewData["conditions"][number]
  now: Date
  onSaveManual?: (value: RankManualValue) => Promise<void>
  onClearManual?: () => Promise<void>
}) {
  const missing =
    condition.status === "unknown"
      ? condition.observed
        ? (condition.reason ?? "The observation needs checking.")
        : condition.manualUsed
          ? "Manual value is used for this check."
          : condition.metric
            ? apiDoesNotReportMessage(trackerName, condition.metric)
            : (condition.reason ?? "This condition cannot be read from the tracker's API.")
      : "\u2014"
  const showManual =
    Boolean(onSaveManual && onClearManual) &&
    condition.metric !== null &&
    (condition.manual !== null || (!condition.observed && condition.canEnterManual))

  return (
    <div
      className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-border py-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,1.5fr)] md:items-baseline"
      data-rank-condition={condition.id}
    >
      <Field label="Requirement" className="col-span-2 md:col-span-1">
        {condition.requirement}
      </Field>
      <Field label="Current">
        <span className="font-mono tabular-nums text-primary">{condition.current}</span>
        {condition.manualUsed && (
          <span className="ml-1 font-cond text-2xs uppercase tracking-[0.1em] text-accent">
            manual
          </span>
        )}
        {condition.source === "profile" && condition.observedAt && (
          <span className="mt-0.5 block font-mono text-4xs text-tertiary">
            {formatProfileReadAge(condition.observedAt, now)}
          </span>
        )}
      </Field>
      <Field label="Required">
        <span className="font-mono tabular-nums text-primary">{condition.required}</span>
      </Field>
      <Field label="Status">
        <span
          className={`whitespace-nowrap font-cond text-2xs font-semibold uppercase tracking-[0.1em] ${statusTone(condition.status)}`}
        >
          {statusLabel(condition.status)}
        </span>
      </Field>
      <Field label="Why unknown" className="col-span-2 md:col-span-1">
        <span className={condition.status === "unknown" ? "text-warn" : "text-tertiary"}>
          {missing}
        </span>
        {condition.profileHint && (
          <span className="mt-0.5 block text-secondary" data-profile-hint>
            {condition.profileHint}
          </span>
        )}
        {showManual && condition.metric && (
          <ManualValueEditor
            trackerName={trackerName}
            metric={condition.metric}
            label={condition.requirement}
            manual={condition.manual}
            manualUsed={condition.manualUsed}
            manualStale={condition.manualStale}
            observed={condition.observed}
            canEnter={condition.canEnterManual}
            now={now}
            onSave={onSaveManual as (value: RankManualValue) => Promise<void>}
            onClear={onClearManual as () => Promise<void>}
          />
        )}
      </Field>
    </div>
  )
}

function CheckControl({
  trackerName,
  check,
  onSave,
}: {
  trackerName: string
  check: RankCheck | null
  onSave: (check: RankCheck | null) => Promise<void>
}) {
  const [verdict, setVerdict] = useState<RankCheckVerdict | null>(check?.verdict ?? null)
  const [note, setNote] = useState(check?.note ?? "")
  const [checkedAt, setCheckedAt] = useState(check?.checkedAt ?? localDateStr())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setVerdict(check?.verdict ?? null)
    setNote(check?.note ?? "")
    setCheckedAt(check?.checkedAt ?? localDateStr())
  }, [check])

  function chooseVerdict(next: RankCheckVerdict) {
    setVerdict(next)
    if (!check) setCheckedAt(localDateStr())
  }

  async function save() {
    if (!verdict || saving) return
    setSaving(true)
    setError(null)
    try {
      await onSave({
        verdict,
        note: note.trim() ? note.trim() : null,
        checkedAt: checkedAt || localDateStr(),
      })
    } catch {
      setError("Could not save this check. Try again.")
    } finally {
      setSaving(false)
    }
  }

  async function clear() {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      await onSave(null)
      setVerdict(null)
      setNote("")
      setCheckedAt(localDateStr())
    } catch {
      setError("Could not clear this check. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-2" data-rank-check>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-cond text-2xs font-semibold uppercase tracking-[0.1em] text-secondary">
          My check
        </span>
        <span className="font-mono text-xs text-tertiary" aria-live="polite">
          {saving
            ? "Saving\u2026"
            : check
              ? `Checked ${formatDate(check.checkedAt)}`
              : "Not checked yet"}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={verdict === "matches" ? "primary" : "secondary"}
          aria-pressed={verdict === "matches"}
          onClick={() => chooseVerdict("matches")}
          disabled={saving}
          className="min-h-11 sm:min-h-9"
          data-rank-check-verdict="matches"
        >
          Matches the site
        </Button>
        <Button
          size="sm"
          variant={verdict === "wrong" ? "danger" : "secondary"}
          aria-pressed={verdict === "wrong"}
          onClick={() => chooseVerdict("wrong")}
          disabled={saving}
          className="min-h-11 sm:min-h-9"
          data-rank-check-verdict="wrong"
        >
          Wrong
        </Button>
        <label className="flex min-h-11 items-center gap-2 text-xs text-tertiary sm:min-h-9">
          Checked
          <input
            type="date"
            value={checkedAt}
            onChange={(event) => setCheckedAt(event.target.value)}
            aria-label={`Date checked for ${trackerName}`}
            className="min-h-11 rounded-nm-sm border border-border bg-control-bg px-2 py-1 font-mono text-xs text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-control-focus)] sm:min-h-9"
          />
        </label>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Optional note"
          aria-label={`Note for ${trackerName}`}
          maxLength={2000}
          className="min-h-11 flex-1 rounded-nm-sm border border-border bg-control-bg px-2.5 py-1.5 text-xs text-primary placeholder:text-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-control-focus)] sm:min-h-9"
        />
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void save()}
            disabled={saving || !verdict}
            className="min-h-11 sm:min-h-9"
          >
            Save check
          </Button>
          {check && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void clear()}
              disabled={saving}
              className="min-h-11 sm:min-h-9"
            >
              Clear
            </Button>
          )}
        </div>
      </div>
      {error && (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function TrackerRankSection({
  overview,
  savedGoal,
  check,
  onSaveCheck,
  onSaveManualValue,
  onClearManualValue,
  now,
}: {
  overview: RankOverviewData
  savedGoal: string | null
  check: RankCheck | null
  onSaveCheck: (check: RankCheck | null) => Promise<void>
  onSaveManualValue?: (metric: RankMetric, value: RankManualValue) => Promise<void>
  onClearManualValue?: (metric: RankMetric) => Promise<void>
  now: Date
}) {
  const [showAllClasses, setShowAllClasses] = useState(false)
  const earnedClasses = overview.classes.filter((userClass) => !userClass.outsideLadder)
  const hiddenClassCount = overview.classes.length - earnedClasses.length
  const visibleClasses = showAllClasses ? overview.classes : earnedClasses

  return (
    <section
      className="flex min-w-0 flex-col gap-3 border border-border border-t-2 bg-raised p-4"
      style={{ borderTopColor: overview.color }}
      data-rank-overview-tracker={overview.trackerId}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <h3 className="break-words font-cond text-sm font-semibold text-primary">
              {overview.trackerName}
            </h3>
            <a
              href={overview.siteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-accent underline-offset-2 hover:underline"
              aria-label={`Open ${overview.trackerName} site`}
              data-rank-site-link
            >
              Site
              <ExternalLinkSmallIcon width="12" height="12" aria-hidden="true" />
            </a>
          </div>
          <p className="mt-0.5 text-xs text-secondary">
            Current class:{" "}
            <span className="font-mono text-primary">
              {overview.currentClassHidden ? "Redacted" : (overview.currentClass ?? "Unknown")}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {overview.targetReached && <Badge variant="success">Target reached</Badge>}
          <Badge variant={overview.targetKind === "saved" ? "accent" : "default"}>
            {targetLabel(overview)}
          </Badge>
        </div>
      </div>

      {overview.targetReached && overview.reachedTarget && (
        <p className="text-xs text-secondary">
          Saved target: <span className="font-mono">{overview.reachedTarget}</span>
        </p>
      )}
      {savedGoal && !overview.targetReached && savedGoal !== overview.targetClass && (
        <p className="text-xs text-warn">Saved target is not in this ladder.</p>
      )}

      {overview.classes.length > 0 && (
        <div className="flex flex-col gap-2" data-rank-ladder>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-cond text-2xs font-semibold uppercase tracking-[0.1em] text-tertiary">
              Progression
            </span>
            {hiddenClassCount > 0 && (
              <Button
                size="sm"
                variant="ghost"
                aria-pressed={showAllClasses}
                onClick={() => setShowAllClasses((shown) => !shown)}
                className="min-h-11 px-2 sm:min-h-8"
                data-show-all-classes
              >
                {showAllClasses ? "Show earned classes" : "Show all classes"}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleClasses.map((userClass) => (
              <span
                key={userClass.name}
                data-rank-class={userClass.name}
                data-outside-ladder={userClass.outsideLadder ?? undefined}
                data-current-class={userClass.isCurrent ? "true" : undefined}
                data-target-class={userClass.isTarget ? "true" : undefined}
                title={
                  userClass.outsideLadder
                    ? OUTSIDE_LADDER_NOTE[userClass.outsideLadder]
                    : (userClass.requirements ?? undefined)
                }
                className={`inline-flex min-h-7 items-center gap-1 rounded-nm-sm border px-2 py-1 text-xs ${
                  userClass.isCurrent
                    ? "border-accent bg-accent-dim font-semibold text-primary"
                    : userClass.isTarget
                      ? "border-border-emphasis bg-elevated text-primary"
                      : userClass.outsideLadder
                        ? "border-dashed border-border bg-control-bg text-tertiary"
                        : "border-border bg-control-bg text-secondary"
                }`}
              >
                {userClass.name}
                {userClass.isCurrent && (
                  <span className="font-cond text-2xs uppercase tracking-[0.1em] text-accent">
                    current
                  </span>
                )}
                {userClass.outsideLadder && (
                  <span className="font-cond text-2xs uppercase tracking-[0.1em] text-tertiary">
                    off-ladder
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {overview.conditions.length > 0 ? (
        <div className="flex flex-col" data-rank-conditions>
          <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,1.5fr)] gap-x-3 pb-1 font-cond text-2xs font-semibold uppercase tracking-[0.1em] text-tertiary md:grid">
            <span>Requirement</span>
            <span>Current</span>
            <span>Required</span>
            <span>Status</span>
            <span>Why unknown</span>
          </div>
          {overview.conditions.map((condition) => (
            <ConditionRow
              key={condition.id}
              trackerName={overview.trackerName}
              condition={condition}
              now={now}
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
        </div>
      ) : (
        <div className="border-t border-border pt-2 text-xs text-secondary">
          <p>No requirements listed for this class.</p>
        </div>
      )}

      <CheckControl trackerName={overview.trackerName} check={check} onSave={onSaveCheck} />

      <div className="flex flex-col gap-1 border-t border-border pt-2 text-xs" data-rank-source>
        <p className="text-secondary">
          Tracker rules:{" "}
          <span className="text-tertiary">{overview.ruleText ?? "No rules text."}</span>
        </p>
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-tertiary">
          <span data-rank-source-verification>
            {verificationLabel(overview.source.verification)}
          </span>
          {overview.source.title && <span>{overview.source.title}</span>}
          {overview.source.url && (
            <a
              href={overview.source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="break-all text-accent underline-offset-2 hover:underline"
            >
              {overview.source.url}
            </a>
          )}
        </p>
        {overview.source.accessedAt && (
          <p className="text-tertiary">Accessed {formatDate(overview.source.accessedAt)}</p>
        )}
        {overview.source.note && <p className="text-tertiary">{overview.source.note}</p>}
      </div>
    </section>
  )
}

type CoverageFilter = "all" | RankCoverage

const COVERAGE_FILTERS: { value: CoverageFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "structured", label: "Automatic" },
  { value: "text", label: "Text only" },
  { value: "none", label: "No ladder" },
]

const COVERAGE_EMPTY: Record<RankCoverage, string> = {
  structured: "No tracker is tracked automatically yet.",
  text: "No tracker has rules text only.",
  none: "Every active tracker has a class ladder.",
}

export function RankOverview({
  trackers,
  savedGoals,
  checks,
  onSaveCheck,
  manualValues = {},
  onSaveManualValue,
  onClearManualValue,
  now = new Date(),
}: RankOverviewProps) {
  const overviews = useMemo(
    () => buildRankOverviews(trackers, savedGoals, now, manualValues),
    [trackers, savedGoals, now, manualValues]
  )
  const checkedCount = overviews.filter((overview) => checks[String(overview.trackerId)]).length
  const wrongCount = overviews.filter(
    (overview) => checks[String(overview.trackerId)]?.verdict === "wrong"
  ).length
  const notCheckedCount = overviews.length - checkedCount
  const [coverageFilter, setCoverageFilter] = useState<CoverageFilter>("all")
  const coverageCounts: Record<CoverageFilter, number> = {
    all: overviews.length,
    structured: overviews.filter((overview) => overview.coverage === "structured").length,
    text: overviews.filter((overview) => overview.coverage === "text").length,
    none: overviews.filter((overview) => overview.coverage === "none").length,
  }
  const visibleOverviews =
    coverageFilter === "all"
      ? overviews
      : overviews.filter((overview) => overview.coverage === coverageFilter)
  const [copyState, setCopyState] = useState<ClipboardOutcome | null>(null)

  async function copyOverview() {
    const outcome = await copyTextToClipboard(buildRankOverviewMarkdown(overviews, checks))
    setCopyState(outcome)
  }

  if (overviews.length === 0) {
    return (
      <p className="border border-border bg-raised p-4 text-sm text-secondary">
        No class ladders for your active trackers.
      </p>
    )
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Rank overview" data-rank-overview>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-cond text-lg font-semibold leading-6 tracking-[-0.01em] text-primary">
          Ranks
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-mono text-xs text-tertiary">
            {overviews.length} {overviews.length === 1 ? "tracker" : "trackers"},{" "}
            {coverageCounts.structured} tracked automatically
          </p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void copyOverview()}
            className="min-h-11 sm:min-h-9"
            data-copy-rank-overview
          >
            {copyState === "copied"
              ? "Copied"
              : copyState === "unavailable"
                ? "Copy unavailable"
                : "Copy as Markdown"}
          </Button>
          <span className="sr-only" aria-live="polite">
            {copyState === "copied" ? "Rank overview copied" : null}
            {copyState === "unavailable" ? "Clipboard unavailable" : null}
          </span>
        </div>
      </div>
      <div
        className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border border-border bg-raised px-3 py-2 font-mono text-xs"
        data-rank-check-summary
      >
        <span className="text-secondary">
          Your checks: <span className="text-primary">{checkedCount - wrongCount}</span> match the
          site,
        </span>
        <span className={wrongCount > 0 ? "text-danger" : "text-secondary"}>
          <span className="text-primary">{wrongCount}</span> wrong,
        </span>
        <span className="text-secondary">
          <span className="text-primary">{notCheckedCount}</span> not checked
        </span>
      </div>
      <fieldset className="flex flex-wrap items-center gap-1 border-0 p-0" data-rank-coverage>
        <legend className="sr-only">Filter by rank rule coverage</legend>
        {COVERAGE_FILTERS.map((filter) => (
          <FilterPill
            key={filter.value}
            active={coverageFilter === filter.value}
            onClick={() => setCoverageFilter(filter.value)}
            className="min-h-11 sm:min-h-7"
            data-rank-coverage-filter={filter.value}
          >
            {filter.label} <span className="tabular-nums">{coverageCounts[filter.value]}</span>
          </FilterPill>
        ))}
      </fieldset>
      {visibleOverviews.length === 0 && coverageFilter !== "all" ? (
        <p className="border border-border bg-raised p-4 text-sm text-secondary">
          {COVERAGE_EMPTY[coverageFilter]}
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {visibleOverviews.map((overview) => (
          <TrackerRankSection
            key={overview.trackerId}
            overview={overview}
            savedGoal={savedGoals[String(overview.trackerId)]?.targetRank ?? null}
            check={checks[String(overview.trackerId)] ?? null}
            onSaveCheck={(check) => onSaveCheck(overview.trackerId, check)}
            onSaveManualValue={
              onSaveManualValue
                ? (metric, value) => onSaveManualValue(overview.trackerId, metric, value)
                : undefined
            }
            onClearManualValue={
              onClearManualValue
                ? (metric) => onClearManualValue(overview.trackerId, metric)
                : undefined
            }
            now={now}
          />
        ))}
      </div>
    </section>
  )
}
