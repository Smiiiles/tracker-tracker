// src/components/ui/StatCard.tsx

//  four variants:
//   "basic"    . single hero value (default)
//   "stacked"  . multiple label/value rows with optional total
//   "ring"     . countdown ring (login deadline)
//   "deadline" . countdown ring to an absolute date (API key expiry)

import { InfinitySign } from "@icons"
import clsx from "clsx"
import type { HTMLAttributes, ReactNode } from "react"
import { DeadlineRing } from "@/components/ui/DeadlineRing"
import { TriangleWarningIcon } from "@/components/ui/Icons"
import { InfoTip } from "@/components/ui/InfoTip"
import { Tooltip } from "@/components/ui/Tooltip"
import { calendarDayNumber, dateFromCalendarDay } from "@/lib/login-deadline"

// ---------------------------------------------------------------------------
//  types
// ---------------------------------------------------------------------------

type TrendDirection = "up" | "down" | "flat"

interface StatCardRow {
  label: string
  prefix?: string
  value: string | number
  unit?: string
  colorClass?: string
}

interface StatCardTotal {
  label: string
  value: string
  unit?: string
}

// ---------------------------------------------------------------------------
// Variant prop types
// ---------------------------------------------------------------------------

type AlertLevel = "warn" | "danger"

interface StatCardBase extends HTMLAttributes<HTMLDivElement> {
  accentColor?: string
  icon?: ReactNode
  alert?: AlertLevel
  alertReason?: string
}

interface StatCardBasicProps extends StatCardBase {
  type?: "basic"
  label: string
  value: string | number
  subValue?: string
  unit?: string
  subtitle?: string
  trend?: TrendDirection
  tooltip?: string
  valueColor?: string
}

interface StatCardStackedProps extends StatCardBase {
  type: "stacked"
  title: string
  rows: StatCardRow[]
  total?: StatCardTotal
  sumIsHero?: boolean
  tooltip?: string
}

interface StatCardRingProps extends StatCardBase {
  type: "ring"
  title?: string
  lastAccessAt: string
  loginIntervalDays: number
  /** Seeding keeps the account alive, so the ring never warns or reads overdue. */
  safeWhileSeeding?: boolean
  /** A quiet line under the countdown, i.e. the two dates a tracker keeps. */
  note?: string
  tooltip?: string
}

/**
 * Countdown to an absolute date (an API key's expiry) rather than to
 * lastAccess + interval. The ring fills over the final `windowDays`, so a
 * far-off deadline shows an empty ring and the warn/danger thresholds land
 * at the same fractions the login ring uses.
 */
interface StatCardDeadlineProps extends StatCardBase {
  type: "deadline"
  title?: string
  deadlineAt: string
  windowDays: number
  tooltip?: string
}

type StatCardProps =
  StatCardBasicProps | StatCardStackedProps | StatCardRingProps | StatCardDeadlineProps

// ---------------------------------------------------------------------------
// Shell. Shared card wrapper
// ---------------------------------------------------------------------------

function Shell({
  alert,
  accentColor,
  children,
  className,
  style,
  center,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  accentColor?: string
  accentOverride?: string
  alert?: AlertLevel
  center?: boolean
}) {
  const alertColor =
    alert === "danger" ? "var(--color-danger)" : alert === "warn" ? "var(--color-warn)" : null
  return (
    <div
      className={clsx(
        "bg-raised p-4 flex flex-col gap-2 border border-t-2 border-border rounded-nm-lg overflow-visible relative",
        center && "items-center gap-3",
        className
      )}
      style={{
        borderColor: alertColor ?? undefined,
        borderTopColor: alertColor ?? accentColor ?? "var(--color-border)",
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Header. Title + optional icon + optional tooltip
// ---------------------------------------------------------------------------

function Header({
  label,
  icon,
  tooltip,
  alert,
  alertReason,
}: {
  label: string
  icon?: ReactNode
  tooltip?: string
  alert?: AlertLevel
  alertReason?: string
}) {
  const alertColor =
    alert === "danger" ? "var(--color-danger)" : alert === "warn" ? "var(--color-warn)" : null

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <p className="font-cond text-4xs font-semibold text-tertiary uppercase tracking-[0.14em]">
          {label}
        </p>
        {tooltip && (
          <InfoTip
            icon="question"
            size="sm"
            content={<span className="w-52 block">{tooltip}</span>}
          />
        )}
        {alertReason && alertColor && (
          <Tooltip content={<span className="w-52 block">{alertReason}</span>}>
            <button
              type="button"
              className="help-icon flex h-6 w-6 items-center justify-center outline-none transition-opacity hover:opacity-80"
              style={{ color: alertColor }}
              aria-label={`Alert: ${alertReason}`}
            >
              <TriangleWarningIcon width="10" height="10" />
            </button>
          </Tooltip>
        )}
      </div>
      {icon && (
        <span className="text-tertiary shrink-0" aria-hidden="true">
          {icon}
        </span>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Basic variant. Single hero value
// ---------------------------------------------------------------------------

const trendConfig: Record<TrendDirection, { symbol: string; colorClass: string; label: string }> = {
  up: { symbol: "+", colorClass: "text-success", label: "Trending up" },
  down: { symbol: "−", colorClass: "text-danger", label: "Trending down" },
  flat: { symbol: "·", colorClass: "text-secondary", label: "No change" },
}

function BasicContent({
  value,
  unit,
  trend,
  subtitle,
  subValue,
  valueColor,
}: {
  value: string | number
  unit?: string
  trend?: TrendDirection
  subtitle?: string
  subValue?: string
  valueColor?: string
}) {
  const trendInfo = trend ? trendConfig[trend] : null
  return (
    <>
      <div className="flex items-end gap-2">
        <span
          className="font-mono text-2xl font-semibold text-primary leading-none"
          style={valueColor ? { color: valueColor } : undefined}
        >
          {value === "∞" ? <InfinitySign /> : value}
        </span>
        {unit && (
          <span className="font-mono text-xs font-normal text-muted leading-none mb-0.5">
            {unit}
          </span>
        )}
        {trendInfo && (
          <Tooltip content={trendInfo.label}>
            <span className={clsx("font-mono text-sm leading-none mb-1", trendInfo.colorClass)}>
              <span className="sr-only">{trendInfo.label}</span>
              <span aria-hidden="true">{trendInfo.symbol}</span>
            </span>
          </Tooltip>
        )}
      </div>
      {subtitle && <p className="font-mono text-xs text-muted">{subtitle}</p>}
      {subValue && <p className="font-mono text-xs text-tertiary">{subValue}</p>}
    </>
  )
}

// ---------------------------------------------------------------------------
// Stacked variant
// ---------------------------------------------------------------------------

function StackedContent({
  rows,
  total,
  sumIsHero,
}: {
  rows: StatCardRow[]
  total?: StatCardTotal
  sumIsHero?: boolean
}) {
  return (
    <>
      {sumIsHero && total && (
        <div className="flex items-end gap-2">
          <span className="font-mono text-2xl font-semibold text-primary leading-none tabular-nums">
            {total.value}
          </span>
          {total.unit && (
            <span className="font-mono text-xs font-normal text-muted leading-none mb-0.5">
              {total.unit}
            </span>
          )}
        </div>
      )}
      <div className="flex flex-col gap-2">
        {rows.map((row, i) => {
          const isEmpty = row.value === "—" || row.value === 0 || row.value === ""
          const color = row.colorClass ?? (isEmpty ? "text-muted" : "text-primary")
          const display = row.prefix ? `${row.prefix}${row.value}` : row.value
          return (
            <div key={row.label}>
              {i > 0 && <div className="h-px bg-border opacity-50 mb-2" />}
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-mono text-muted truncate shrink min-w-0">
                  {row.label}
                </span>
                <span
                  className={clsx(
                    "font-mono text-lg font-semibold leading-none tabular-nums whitespace-nowrap shrink-0",
                    color
                  )}
                >
                  {display}
                  {row.unit && (
                    <span className="text-xs font-normal text-muted ml-1">{row.unit}</span>
                  )}
                </span>
              </div>
            </div>
          )
        })}
      </div>
      {total && !sumIsHero && (
        <>
          <div className="h-px bg-border opacity-50" />
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-mono text-tertiary">{total.label}</span>
            <span className="font-mono text-xl font-semibold leading-none text-primary tabular-nums">
              {total.value}
            </span>
          </div>
        </>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Ring variant
// ---------------------------------------------------------------------------

function getDeadlineColor(progress: number, accent: string): string {
  if (progress > 0.8) return "var(--color-danger)"
  if (progress > 0.5) return "var(--color-warn)"
  return accent
}

const DAY_MS = 24 * 60 * 60 * 1000

interface RingWindow {
  deadlineMs: number
  progress: number
  /** Whole calendar days for the login ring; null on the absolute deadline ring. */
  loginDaysLeft: number | null
  loginDaysOverdue: number | null
}

/**
 * Both ring shapes reduce to a start, a deadline and a progress fraction.
 *
 * The login ring counts whole calendar days in the browser's timezone, so a
 * login today shows the full interval instead of one day less. The absolute
 * deadline ring keeps elapsed-time progress over its window.
 */
function ringWindow(props: StatCardRingProps | StatCardDeadlineProps): RingWindow | null {
  if (props.type === "ring") {
    const startDay = calendarDayNumber(props.lastAccessAt)
    const today = calendarDayNumber(new Date())
    if (startDay === null || today === null) return null
    const interval = Number.isFinite(props.loginIntervalDays)
      ? Math.trunc(props.loginIntervalDays)
      : 0
    const dueDay = startDay + interval
    const daysLeft = dueDay - today
    const elapsed = today - startDay
    return {
      deadlineMs: dateFromCalendarDay(dueDay).getTime(),
      progress: interval > 0 ? Math.min(Math.max(elapsed / interval, 0), 1) : 1,
      loginDaysLeft: Math.max(0, daysLeft),
      loginDaysOverdue: today > dueDay ? today - dueDay : null,
    }
  }
  const deadlineMs = new Date(props.deadlineAt).getTime()
  if (Number.isNaN(deadlineMs)) return null
  const startMs = deadlineMs - props.windowDays * DAY_MS
  return {
    deadlineMs,
    progress: Math.min(Math.max((Date.now() - startMs) / (deadlineMs - startMs), 0), 1),
    loginDaysLeft: null,
    loginDaysOverdue: null,
  }
}

// A login deadline is a task the user is late for; an API key's expiry is a
// state the key is already in. Same ring, different past-tense wording.
const PAST_DEADLINE_COPY = {
  ring: {
    label: "OVERDUE",
    footer: (days: number) => `${days} ${days === 1 ? "day" : "days"} overdue`,
  },
  deadline: {
    label: "EXPIRED",
    footer: (days: number) => `expired ${days} ${days === 1 ? "day" : "days"} ago`,
  },
} as const

function RingContent({
  deadlineMs,
  progress,
  loginDaysLeft,
  loginDaysOverdue,
  accentColor,
  variant,
  note,
  safe,
}: RingWindow & {
  accentColor: string
  variant: "ring" | "deadline"
  note?: string
  safe: boolean
}) {
  const now = Date.now()
  const remainingMs = deadlineMs - now
  const isOverdue =
    !safe && (variant === "ring" ? loginDaysOverdue !== null : remainingMs <= 0)
  const overdueDays =
    variant === "ring"
      ? (loginDaysOverdue ?? 0)
      : isOverdue
        ? Math.ceil(Math.abs(remainingMs) / DAY_MS)
        : 0
  const seedingPastDue = safe && loginDaysOverdue !== null
  const color = safe ? accentColor : getDeadlineColor(progress, accentColor)

  const size = 80
  const strokeWidth = 6

  const deadlineDate = new Date(deadlineMs)
  const deadlineDateStr = deadlineDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })

  const days = variant === "ring" ? (loginDaysLeft ?? 0) : Math.floor(remainingMs / DAY_MS)
  const hours = Math.floor(remainingMs / (1000 * 60 * 60))
  const pastCopy = PAST_DEADLINE_COPY[variant]
  const valueText = isOverdue
    ? pastCopy.label
    : variant === "ring" || days >= 1
      ? `${days}`
      : `${Math.max(1, hours)}`
  const unitText = isOverdue ? "" : variant === "ring" || days >= 1 ? "days" : "hrs"
  const ariaLabel = isOverdue
    ? `${pastCopy.label.toLowerCase()}: ${pastCopy.footer(overdueDays)}`
    : seedingPastDue
      ? "Login interval passed, kept active by seeding"
      : `${valueText} ${unitText} left, due by ${deadlineDateStr}`

  return (
    <>
      <DeadlineRing
        progress={progress}
        color={color}
        ariaLabel={ariaLabel}
        size={size}
        strokeWidth={strokeWidth}
      >
        <span className="font-mono text-lg font-bold leading-none" style={{ color }}>
          {valueText}
        </span>
        {!isOverdue && <span className="timestamp mt-0.5">{unitText}</span>}
      </DeadlineRing>
      <p className="timestamp text-center">
        {isOverdue
          ? pastCopy.footer(overdueDays)
          : seedingPastDue
            ? "seeding"
            : `by ${deadlineDateStr}`}
      </p>
      {note && <p className="max-w-64 text-center text-xs leading-snug text-secondary">{note}</p>}
    </>
  )
}

// ---------------------------------------------------------------------------
// Unified StatCard
// ---------------------------------------------------------------------------

function StatCard(props: StatCardProps) {
  const {
    accentColor,
    icon,
    alert,
    alertReason,
    className,
    style,
    // Destructure component-only props so they don't leak into Shell's DOM spread
    ...rest
  } = props
  // Strip non-DOM props from rest before Shell spread
  const {
    label: _label,
    value: _value,
    unit: _unit,
    subValue: _subValue,
    subtitle: _subtitle,
    trend: _trend,
    valueColor: _valueColor,
    ...shellRest
  } = rest as Record<string, unknown>

  if (props.type === "ring" || props.type === "deadline") {
    const window = ringWindow(props)
    if (!window) return null
    const baseColor = accentColor ?? "var(--color-accent)"
    const safe = props.type === "ring" && Boolean(props.safeWhileSeeding)
    const ringColor = safe ? baseColor : getDeadlineColor(window.progress, baseColor)
    return (
      <Shell
        accentColor={accentColor}
        accentOverride={ringColor}
        alert={alert}
        className={className}
        style={style}
        center
      >
        <Header
          label={props.title ?? (props.type === "ring" ? "Login Deadline" : "Deadline")}
          icon={icon}
          tooltip={props.tooltip}
          alert={alert}
          alertReason={alertReason}
        />
        <RingContent
          {...window}
          accentColor={baseColor}
          variant={props.type}
          safe={safe}
          note={props.type === "ring" ? props.note : undefined}
        />
      </Shell>
    )
  }

  if (props.type === "stacked") {
    return (
      <Shell accentColor={accentColor} alert={alert} className={className} style={style}>
        <Header
          label={props.title}
          icon={icon}
          tooltip={props.tooltip}
          alert={alert}
          alertReason={alertReason}
        />
        <StackedContent rows={props.rows} total={props.total} sumIsHero={props.sumIsHero} />
      </Shell>
    )
  }

  // Default: basic. The tile is a label and a value, not a group of controls,
  // so it sets no role or aria-label.
  return (
    <Shell
      data-testid={`stat-card-${props.label}`}
      accentColor={accentColor}
      alert={alert}
      className={className}
      style={style}
      {...shellRest}
    >
      <Header
        label={props.label}
        icon={icon}
        tooltip={props.tooltip}
        alert={alert}
        alertReason={alertReason}
      />
      <BasicContent
        value={props.value}
        unit={props.unit}
        trend={props.trend}
        subtitle={props.subtitle}
        subValue={props.subValue}
        valueColor={props.valueColor}
      />
    </Shell>
  )
}

export type {
  AlertLevel,
  StatCardBasicProps,
  StatCardDeadlineProps,
  StatCardProps,
  StatCardRingProps,
  StatCardRow,
  StatCardStackedProps,
  StatCardTotal,
  TrendDirection,
}
export { StatCard }
