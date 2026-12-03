// src/components/dashboard/TrackerRegister.tsx
//
// The account register: one ruled sheet, one row per tracker, and a
// four-segment viability strip in the last column. This is the dashboard's
// primary read, not a grid of cards.

"use client"

import clsx from "clsx"
import Link from "next/link"
import { useMemo } from "react"
import { platformTypeLabel } from "@/data/platform-types"
import { registryEntryFor } from "@/data/tracker-registry"
import { type AggregateStats, computeAggregateStats } from "@/lib/dashboard"
import {
  formatAccountAge,
  formatBytesFromString,
  formatCount,
  formatRatioDisplay,
  formatTimeAgo,
} from "@/lib/formatters"
import { findClassIndex } from "@/lib/rank-ladder"
import { type RankGoalSummary, rankLadderStateLabel } from "@/lib/rank-summary"
import { getSnapshotReadout, type SnapshotReadout } from "@/lib/snapshot-freshness"
import {
  getTrackerChecks,
  type LoginWindow,
  readBuffer,
  readLoginWindow,
  type TrackerChecks,
  type TrackerCheckTone,
} from "@/lib/tracker-checks"
import { getHealthLabel, getTrackerHealth, type TrackerHealth } from "@/lib/tracker-status"
import type { TrackerSummary } from "@/types/api"
import { TrackerChecksStrip } from "./TrackerChecksStrip"
import { type RegisterSort, type RegisterSortKey, useRegisterSort } from "./useRegisterSort"

type Tone = TrackerCheckTone

interface RegisterRow {
  tracker: TrackerSummary
  health: TrackerHealth
  statusTone: Tone
  ratio: string
  ratioValue: number | null
  buffer: string
  bufferValue: bigint
  seeding: string
  uploaded: MetricReadout
  downloaded: MetricReadout
  bonus: MetricReadout
  login: LoginWindow
  loginDays: number | null
  rank: string
  rankOrder: number | null
  targetRank: string | null
  /** What to say instead of a target when no next class is named. */
  noTargetText: string
  distanceText: string | null
  remainingText: string | null
  shortAge: string | null
  abbreviation: string
  statusLabel: string
  checks: TrackerChecks
}

interface MetricReadout {
  text: string
  title: string
  marker: "*" | "?" | null
}

const REGISTER_HEADERS: { label: string; key?: RegisterSortKey }[] = [
  { label: "Account" },
  { label: "Ratio", key: "ratio" },
  { label: "Buffer", key: "buffer" },
  { label: "Transfer" },
  { label: "Seeding" },
  { label: "Login due", key: "login" },
  { label: "Rank", key: "rank" },
  { label: "Checks" },
]

const TONE_MARK: Record<Tone, string> = {
  ok: "bg-success",
  warn: "bg-warn",
  crit: "bg-danger",
  muted: "bg-muted",
}

function healthTone(health: TrackerHealth): Tone {
  if (health === "healthy") return "ok"
  if (health === "warning" || health === "no-seeds" || health === "paused-user") return "warn"
  if (health === "critical" || health === "error" || health === "paused") return "crit"
  return "muted"
}

function readMetric(
  value: string | number | null | undefined,
  format: (value: string | number) => string,
  snapshot: SnapshotReadout
): MetricReadout {
  if (value === null || value === undefined || value === "") {
    return {
      text: "\u2014",
      title: snapshot.hasStats ? "The tracker didn't report this." : "No data yet.",
      marker: null,
    }
  }

  const text = format(value)
  const baseTitle = `${text} from the last poll.`
  if (snapshot.state === "stale") {
    return {
      text,
      title: `${baseTitle} That poll was ${snapshot.age ?? "some time"} ago, over 2 hours.`,
      marker: "*",
    }
  }
  if (snapshot.state === "unknown") {
    return {
      text,
      title: `${baseTitle} The poll time is unknown.`,
      marker: "?",
    }
  }
  return { text, title: baseTitle, marker: null }
}

function MetricValue({
  readout,
  color,
  metric,
}: {
  readout: MetricReadout
  color: string
  metric: string
}) {
  const resolvedColor =
    readout.marker === "?" || readout.text === "\u2014" ? "var(--color-tertiary)" : color
  return (
    <span
      className="inline-flex items-center gap-0.5 whitespace-nowrap font-mono tabular-nums"
      style={{ color: resolvedColor }}
      title={readout.title}
      data-metric={metric}
    >
      {readout.text}
      {readout.marker && (
        <span
          role="img"
          className="text-warn"
          aria-label={readout.marker === "*" ? "stale snapshot" : "snapshot age unknown"}
          title={readout.title}
        >
          {readout.marker}
        </span>
      )}
    </span>
  )
}
function distanceWithoutTarget(
  distanceText: string | null,
  targetRank: string | null
): string | null {
  if (!distanceText) return null
  const prefix = targetRank ? `${targetRank}: ` : null
  return prefix && distanceText.startsWith(prefix)
    ? distanceText.slice(prefix.length)
    : distanceText
}

function compactAge(value: string | null): string | null {
  if (!value) return null
  return value
    .replace(/,\s*/g, " ")
    .replace(/\s*years?/g, "y")
    .replace(/\s*months?/g, "m")
    .replace(/\s*days?/g, "d")
    .replace(/\s+/g, " ")
    .trim()
}

function buildRows(
  trackers: TrackerSummary[],
  now: Date,
  summaries: RankGoalSummary[] = []
): RegisterRow[] {
  const summaryById = new Map(summaries.map((summary) => [summary.trackerId, summary]))
  return trackers.map((tracker) => {
    const health = getTrackerHealth(tracker)
    const login = readLoginWindow(tracker)
    const checks = getTrackerChecks(tracker, login)
    const buffer = readBuffer(tracker)
    const entry = registryEntryFor(tracker)
    const abbreviation = entry?.abbreviation ?? platformTypeLabel(tracker.platformType)
    const ratio = formatRatioDisplay(tracker.latestStats?.ratio ?? null)
    const snapshot = getSnapshotReadout(tracker, now)
    const stats = tracker.latestStats
    const summary = summaryById.get(tracker.id)

    return {
      tracker,
      health,
      statusTone: healthTone(health),
      statusLabel: getHealthLabel(health),
      ratio: ratio.endsWith("x") ? `${ratio.slice(0, -1)}\u00d7` : ratio,
      buffer: buffer.display,
      ratioValue: stats?.ratioIsInfinite ? Number.POSITIVE_INFINITY : (stats?.ratio ?? null),
      bufferValue: (() => {
        try {
          return BigInt(stats?.bufferBytes ?? "0")
        } catch {
          return 0n
        }
      })(),
      loginDays: login.days,
      seeding: formatCount(tracker.latestStats?.seedingCount),
      uploaded: readMetric(
        stats?.uploadedBytes,
        (value) => formatBytesFromString(String(value)),
        snapshot
      ),
      downloaded: readMetric(
        stats?.downloadedBytes,
        (value) => formatBytesFromString(String(value)),
        snapshot
      ),
      bonus: readMetric(stats?.seedbonus, (value) => formatCount(Number(value)), snapshot),
      login,
      rank: tracker.latestStats?.group ?? "Unknown",
      rankOrder: findClassIndex(entry?.userClasses ?? [], stats?.group ?? "Unknown"),
      targetRank: summary?.targetRank ?? summary?.automaticNextRank ?? null,
      noTargetText: summary ? rankLadderStateLabel(summary.ladderState) : "No target",
      distanceText: summary?.distanceText ?? null,
      remainingText: distanceWithoutTarget(
        summary?.distanceText ?? null,
        summary?.targetRank ?? summary?.automaticNextRank ?? null
      ),
      shortAge: compactAge(formatAccountAge(tracker.joinedAt)),
      abbreviation,
      checks,
    }
  })
}
function sortRows(rows: RegisterRow[], sort: RegisterSort | null): RegisterRow[] {
  if (!sort) return rows
  const sign = sort.direction === "asc" ? 1 : -1
  const compare = (a: number | bigint | null, b: number | bigint | null): number => {
    if (a === null && b === null) return 0
    if (a === null) return 1
    if (b === null) return -1
    if (a < b) return -1
    if (a > b) return 1
    return 0
  }
  return [...rows].sort((left, right) => {
    const a =
      sort.key === "ratio"
        ? left.ratioValue
        : sort.key === "buffer"
          ? left.bufferValue
          : sort.key === "login"
            ? left.loginDays
            : left.rankOrder
    const b =
      sort.key === "ratio"
        ? right.ratioValue
        : sort.key === "buffer"
          ? right.bufferValue
          : sort.key === "login"
            ? right.loginDays
            : right.rankOrder
    const primary = compare(a, b)
    if (primary !== 0) return primary * sign
    return left.tracker.name.localeCompare(right.tracker.name)
  })
}

function StatusMark({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
      <span className={clsx("h-1.5 w-1.5 shrink-0", TONE_MARK[tone])} aria-hidden="true" />
      <span className="font-cond text-xs font-semibold uppercase tracking-[0.12em] text-primary">
        {label}
      </span>
    </span>
  )
}

function AccountCell({ row }: { row: RegisterRow }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        className={clsx("h-1.5 w-1.5 shrink-0", TONE_MARK[row.statusTone])}
        aria-hidden="true"
      />
      <span className="min-w-0">
        <span className="block break-words text-sm font-semibold text-primary">
          {row.tracker.name}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 font-mono text-xs text-secondary">
          <span
            className={clsx(
              "hidden shrink-0 font-cond font-semibold uppercase tracking-[0.08em] md:inline",
              row.statusTone === "ok" ? "text-secondary" : "text-primary"
            )}
            data-health-label
          >
            {row.statusLabel}
          </span>
          <span className="truncate">
            {row.abbreviation}
            {row.shortAge ? `, ${row.shortAge}` : ""}
          </span>
        </span>
      </span>
    </span>
  )
}

function RegisterFoot({ rows }: { rows: RegisterRow[] }) {
  const windows = rows
    .filter((row) => row.login.days !== null)
    .sort((a, b) => (a.login.days ?? 0) - (b.login.days ?? 0))
    .slice(0, 4)

  const hnr = rows
    .filter((row) => (row.tracker.latestStats?.hitAndRuns ?? 0) > 0)
    .sort(
      (a, b) => (b.tracker.latestStats?.hitAndRuns ?? 0) - (a.tracker.latestStats?.hitAndRuns ?? 0)
    )
    .slice(0, 4)

  const polled = rows.filter((row) => row.tracker.lastPolledAt)
  const latestPoll = polled
    .map((row) => row.tracker.lastPolledAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1)
  const errors = rows.filter((row) => row.tracker.lastError).length

  return (
    <div id="today" className="border-t border-border-emphasis bg-raised">
      <div className="flex items-center justify-between border-b border-border px-4 py-1.5">
        <span className="font-cond text-xs font-semibold uppercase tracking-[0.16em] text-secondary">
          Today
        </span>
      </div>
      <div className="grid md:grid-cols-3">
        <section className="border-b border-border px-4 py-3 md:border-b-0 md:border-r">
          <h2 className="font-cond text-xs font-semibold uppercase tracking-[0.16em] text-secondary">
            Login windows
          </h2>
          {windows.length === 0 ? (
            <p className="mt-2 text-xs text-secondary">No login intervals on record.</p>
          ) : (
            <ul className="mt-1.5 flex flex-col">
              {windows.map((row) => (
                <li
                  key={row.tracker.id}
                  className="flex items-center justify-between gap-3 border-b border-border-soft py-1.5 last:border-b-0"
                >
                  <Link
                    href={`/trackers/${row.tracker.id}`}
                    className="flex min-h-6 min-w-6 items-center truncate text-xs font-medium text-secondary hover:text-primary"
                  >
                    {row.tracker.name}
                  </Link>
                  <span className="font-mono text-xs text-secondary">{row.login.label}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-b border-border px-4 py-3 md:border-b-0 md:border-r">
          <h2 className="font-cond text-xs font-semibold uppercase tracking-[0.16em] text-secondary">
            H&amp;R watch
          </h2>
          {hnr.length === 0 ? (
            <p className="mt-2 text-xs text-secondary">No open H&amp;R on the register.</p>
          ) : (
            <ul className="mt-1.5 flex flex-col">
              {hnr.map((row) => (
                <li
                  key={row.tracker.id}
                  className="flex items-center justify-between gap-3 border-b border-border-soft py-1.5 last:border-b-0"
                >
                  <Link
                    href={`/trackers/${row.tracker.id}`}
                    className="flex min-h-6 min-w-6 items-center truncate text-xs font-medium text-secondary hover:text-primary"
                  >
                    {row.tracker.name}
                  </Link>
                  <span className="font-mono text-xs text-danger">
                    {row.tracker.latestStats?.hitAndRuns} open
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="px-4 py-3">
          <h2 className="font-cond text-xs font-semibold uppercase tracking-[0.16em] text-secondary">
            Poll status
          </h2>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
            <div>
              <dt className="font-mono text-xs text-secondary">Polled</dt>
              <dd className="font-mono text-sm text-primary">
                {polled.length}/{rows.length}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-xs text-secondary">Errors</dt>
              <dd
                className={clsx("font-mono text-sm", errors > 0 ? "text-danger" : "text-primary")}
              >
                {errors}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="font-mono text-xs text-secondary">Last poll</dt>
              <dd className="font-mono text-xs text-secondary">
                {latestPoll ? formatTimeAgo(latestPoll) : "Not polled yet"}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  )
}

function TrackerRegister({
  trackers,
  now = new Date(),
  aggregateStats,
  attentionCount = 0,
  showTotals = true,
  summaries = [],
}: {
  trackers: TrackerSummary[]
  now?: Date
  aggregateStats?: AggregateStats
  attentionCount?: number
  showTotals?: boolean
  summaries?: RankGoalSummary[]
}) {
  const rows = buildRows(trackers, now, summaries)
  const { sort, toggle: toggleSort } = useRegisterSort()
  const sortedRows = useMemo(() => sortRows(rows, sort), [rows, sort])
  const aggregate = aggregateStats ?? computeAggregateStats(trackers)
  const included = trackers.filter((tracker) => tracker.latestStats)
  const missing = trackers.length - included.length
  const staleIncluded = included.some(
    (tracker) => getSnapshotReadout(tracker, now).state !== "fresh"
  )
  const overallRatio = aggregate.avgRatio
  const uploadedDisplay =
    included.length === 0 ? "\u2014" : formatBytesFromString(aggregate.totalUploaded)
  const downloadedDisplay =
    included.length === 0 ? "\u2014" : formatBytesFromString(aggregate.totalDownloaded)
  const ratioDisplay = overallRatio === null ? "—" : formatRatioDisplay(overallRatio)

  return (
    <section id="register" className="flex scroll-mt-16 flex-col gap-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-cond text-lg font-semibold leading-6 tracking-[-0.01em] text-primary">
            Account register
          </h2>
          <p className="mt-2 font-mono text-xs text-secondary">
            {rows.length} {rows.length === 1 ? "tracker" : "trackers"}, last poll{" "}
            {rows
              .map((row) => row.tracker.lastPolledAt)
              .filter((value): value is string => Boolean(value))
              .sort()
              .at(-1)
              ? formatTimeAgo(
                  rows
                    .map((row) => row.tracker.lastPolledAt)
                    .filter((value): value is string => Boolean(value))
                    .sort()
                    .at(-1) as string
                )
              : "not yet"}
          </p>
        </div>
      </div>

      {showTotals && (
        <>
          <div className="grid grid-cols-2 border-y border-border-emphasis bg-raised md:grid-cols-4">
            <div className="border-b border-r border-border px-4 py-3 md:border-b-0">
              <span className="block font-mono text-2xl font-medium leading-none tracking-[-0.04em] text-primary">
                {uploadedDisplay}
              </span>
              <span className="mt-1.5 block font-cond text-xs font-semibold uppercase tracking-[0.16em] text-secondary">
                Total uploaded
              </span>
            </div>
            <div className="border-b border-border px-4 py-3 md:border-b-0 md:border-r">
              <span className="block font-mono text-2xl font-medium leading-none tracking-[-0.04em] text-download">
                {downloadedDisplay}
              </span>
              <span className="mt-1.5 block font-cond text-xs font-semibold uppercase tracking-[0.16em] text-secondary">
                Total downloaded
              </span>
            </div>
            <div className="border-r border-border px-4 py-3">
              <span className="block font-mono text-2xl font-medium leading-none tracking-[-0.04em] text-primary">
                {ratioDisplay}
              </span>
              <span className="mt-1.5 block font-cond text-xs font-semibold uppercase tracking-[0.16em] text-secondary">
                Overall ratio
              </span>
            </div>
            <div className="px-4 py-3">
              <span className="block font-mono text-2xl font-medium leading-none tracking-[-0.04em] text-primary">
                {String(attentionCount).padStart(2, "0")}
              </span>
              <span className="mt-1.5 block font-cond text-xs font-semibold uppercase tracking-[0.16em] text-secondary">
                Need attention
              </span>
            </div>
          </div>
          {(missing > 0 || staleIncluded) && (
            <p className="font-mono text-xs text-tertiary">
              {missing > 0
                ? `Totals from ${included.length} of ${trackers.length} trackers with a snapshot.`
                : `Totals from ${trackers.length} trackers.`}
              {staleIncluded && (
                <span
                  className="ml-1 text-warn"
                  title="One or more included snapshots are older than two hours."
                >
                  * Needs checking
                </span>
              )}
            </p>
          )}
        </>
      )}

      {/* biome-ignore lint/a11y/useSemanticElements: CSS-grid register; each row is one link, which a table cannot express */}
      <div
        role="table"
        data-register-table
        className="hidden border border-border bg-raised min-[1024px]:block"
      >
        {/* biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useSemanticElements: header row mirrors the CSS-grid table */}
        <div
          role="row"
          className="grid h-8 grid-cols-[1.45fr_.55fr_.85fr_1.1fr_.55fr_.8fr_.9fr_1.05fr] items-center border-b border-border-emphasis bg-elevated px-1"
        >
          {REGISTER_HEADERS.map(({ label, key }) => (
            // biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useSemanticElements: the sort button is the focus target inside this column header
            <span
              key={label}
              role="columnheader"
              aria-label={label}
              aria-sort={
                key
                  ? sort?.key === key
                    ? sort.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                  : undefined
              }
              className="px-3 font-cond text-xs font-semibold uppercase tracking-[0.14em] text-secondary"
            >
              {key ? (
                <button
                  type="button"
                  onClick={() => toggleSort(key)}
                  aria-label={`Sort by ${label}`}
                  className="flex w-full items-center gap-1 text-left hover:text-primary"
                >
                  {label}
                  <span aria-hidden="true">
                    {sort?.key === key ? (sort.direction === "asc" ? "↑" : "↓") : "↕"}
                  </span>
                </button>
              ) : (
                label
              )}
            </span>
          ))}
        </div>
        <ul className="m-0 list-none p-0">
          {sortedRows.map((row) => (
            <li key={row.tracker.id} className="border-b border-border last:border-b-0">
              <Link
                href={`/trackers/${row.tracker.id}`}
                className={clsx(
                  "grid min-h-16 grid-cols-[1.45fr_.55fr_.85fr_1.1fr_.55fr_.8fr_.9fr_1.05fr] items-center px-1 py-1.5 transition-colors duration-150 hover:bg-elevated",
                  row.statusTone === "crit" && "bg-danger-dim",
                  row.statusTone === "warn" && "bg-warn-dim"
                )}
              >
                <span className="px-3">
                  <AccountCell row={row} />
                </span>
                <span
                  className="px-3 font-mono text-sm tabular-nums"
                  style={{
                    color: row.ratio === "\u2014" ? "var(--color-tertiary)" : "var(--color-ratio)",
                  }}
                  data-metric="ratio"
                >
                  {row.ratio}
                </span>
                <span
                  className="whitespace-nowrap px-3 font-mono text-sm tabular-nums"
                  style={{
                    color:
                      row.buffer === "\u2014" ? "var(--color-tertiary)" : "var(--color-buffer)",
                  }}
                  data-metric="buffer"
                >
                  {row.buffer}
                </span>
                <span
                  className="flex flex-col gap-[1px] whitespace-nowrap px-3 font-mono text-sm tabular-nums"
                  title="Totals and bonus points from the last poll. Bonus points differ per tracker."
                >
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="text-xs text-tertiary">Upload</span>
                    <MetricValue
                      readout={row.uploaded}
                      color="var(--color-upload)"
                      metric="uploaded"
                    />
                  </span>
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="text-xs text-tertiary">Download</span>
                    <MetricValue
                      readout={row.downloaded}
                      color="var(--color-download)"
                      metric="downloaded"
                    />
                  </span>
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="text-xs text-tertiary">Bonus</span>
                    <MetricValue readout={row.bonus} color="var(--color-bonus)" metric="bonus" />
                  </span>
                </span>
                <span
                  className="px-3 font-mono text-sm tabular-nums"
                  style={{
                    color:
                      row.seeding === "\u2014" ? "var(--color-tertiary)" : "var(--color-seeding)",
                  }}
                  data-metric="seeding"
                >
                  {row.seeding}
                </span>
                <span className="flex cursor-help items-center gap-2 px-3" title={row.login.reason}>
                  <span className="block h-1 w-10 bg-border">
                    <span
                      className={clsx("block h-1", TONE_MARK[row.login.tone])}
                      style={{
                        width:
                          row.login.days === null
                            ? "0%"
                            : `${Math.max(10, Math.min(100, row.login.days * 3))}%`,
                      }}
                    />
                  </span>
                  <span className="font-mono text-sm text-primary">{row.login.label}</span>
                </span>
                <span className="flex min-w-0 flex-col gap-0.5 px-3">
                  <span className="truncate font-mono text-sm text-secondary" title={row.rank}>
                    {row.rank}
                  </span>
                  <span className="break-words font-cond text-2xs font-semibold uppercase tracking-[0.08em] text-tertiary">
                    {row.targetRank ? `Target: ${row.targetRank}` : row.noTargetText}
                  </span>
                  {row.remainingText && (
                    <span className="break-words text-xs leading-snug text-secondary">
                      {row.remainingText}
                    </span>
                  )}
                </span>
                <span className="px-3">
                  <TrackerChecksStrip checks={row.checks} />
                </span>{" "}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div data-register-mobile className="border border-border bg-raised min-[1024px]:hidden">
        <ul className="m-0 list-none p-0">
          {sortedRows.map((row) => (
            <li key={row.tracker.id} className="border-b border-border last:border-b-0">
              <Link
                href={`/trackers/${row.tracker.id}`}
                className={clsx(
                  "flex flex-col gap-2 px-3 py-3",
                  row.statusTone === "crit" && "bg-danger-dim",
                  row.statusTone === "warn" && "bg-warn-dim"
                )}
              >
                <span className="flex items-start justify-between gap-3">
                  <AccountCell row={row} />
                  <StatusMark tone={row.statusTone} label={getHealthLabel(row.health)} />
                </span>
                <span className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-border-soft pt-2">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="slot-label">Ratio</span>
                    <span
                      className="font-mono text-sm"
                      style={{
                        color:
                          row.ratio === "\u2014" ? "var(--color-tertiary)" : "var(--color-ratio)",
                      }}
                      data-metric="ratio"
                    >
                      {row.ratio}
                    </span>
                  </span>
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="slot-label">Buffer</span>
                    <span
                      className="font-mono text-sm"
                      style={{
                        color:
                          row.buffer === "\u2014" ? "var(--color-tertiary)" : "var(--color-buffer)",
                      }}
                      data-metric="buffer"
                    >
                      {row.buffer}
                    </span>
                  </span>
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="slot-label">Seeding</span>
                    <span
                      className="font-mono text-sm"
                      style={{
                        color:
                          row.seeding === "\u2014"
                            ? "var(--color-tertiary)"
                            : "var(--color-seeding)",
                      }}
                      data-metric="seeding"
                    >
                      {row.seeding}
                    </span>
                  </span>
                  <span className="col-span-2 grid grid-cols-2 gap-2 border-t border-border-soft pt-2 sm:grid-cols-3">
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="slot-label">Uploaded</span>
                      <MetricValue
                        readout={row.uploaded}
                        color="var(--color-upload)"
                        metric="uploaded"
                      />
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="slot-label">Downloaded</span>
                      <MetricValue
                        readout={row.downloaded}
                        color="var(--color-download)"
                        metric="downloaded"
                      />
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="slot-label">Bonus (pts)</span>
                      <MetricValue readout={row.bonus} color="var(--color-bonus)" metric="bonus" />
                    </span>
                  </span>
                  <span
                    className="flex items-baseline justify-between gap-2"
                    title={row.login.reason}
                  >
                    <span className="slot-label">Login</span>
                    <span className="cursor-help font-mono text-xs text-primary">
                      {row.login.label}
                    </span>
                  </span>
                  <span className="col-span-2 flex flex-col gap-1 border-t border-border-soft pt-2">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="slot-label">Rank</span>
                      <span className="font-mono text-xs text-primary">{row.rank}</span>
                    </span>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="slot-label">Target</span>
                      <span className="font-cond text-2xs font-semibold uppercase tracking-[0.08em] text-tertiary">
                        {row.targetRank ?? row.noTargetText}
                      </span>
                    </span>
                    {row.remainingText && (
                      <span className="text-xs leading-snug text-secondary">
                        {row.remainingText}
                      </span>
                    )}
                    <span className="flex items-center justify-between gap-2 pt-1">
                      <span className="slot-label">Checks</span>
                      <TrackerChecksStrip checks={row.checks} />
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <p className="font-mono text-xs text-tertiary">
        Values come from the last poll. {"\u2014"} means no data, * means older than 2 hours, ?
        means the poll time is unknown. Bonus points differ per tracker.
      </p>

      <RegisterFoot rows={rows} />
    </section>
  )
}

export { TrackerRegister }
