// src/app/(auth)/trackers/[id]/TrackerDetailClient.tsx
"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { type CSSProperties, useCallback, useEffect, useMemo, useState } from "react"
import { CHART_THEME } from "@/components/charts/lib/theme"
import { RankProgress } from "@/components/dashboard/RankProgress"
import { TorrentsTab } from "@/components/dashboard/TorrentsTab"
import { TrackerCredentialsSheet } from "@/components/TrackerCredentialsSheet"
import { TrackerDefunctBanner } from "@/components/TrackerDefunctBanner"
import { TrackerSettingsSheet } from "@/components/TrackerSettingsSheet"
import { AnalyticsTab } from "@/components/tracker-detail/AnalyticsTab"
import type { DebugData } from "@/components/tracker-detail/DebugResponseDialog"
import { DebugResponseDialog } from "@/components/tracker-detail/DebugResponseDialog"
import { RankGoalPanel } from "@/components/tracker-detail/RankGoalPanel"
import { resolveSlots } from "@/components/tracker-detail/resolve-slots"
import { TrackerDetailHeader } from "@/components/tracker-detail/TrackerDetailHeader"
import { TrackerInfoTab } from "@/components/tracker-detail/TrackerInfoTab"
import { TrackerStatusBanner } from "@/components/tracker-detail/TrackerStatusBanner"
import { TabBar } from "@/components/ui"
import { registryBonusName, registryEntryFor } from "@/data/tracker-registry"
import { useTrackerTorrents } from "@/hooks/useTrackerTorrents"
import { hexToRgba } from "@/lib/color-utils"
import { computeDelta, ratioTrend24h } from "@/lib/data-transforms"
import { localDateStr } from "@/lib/formatters"
import { trackerQueryOptions } from "@/lib/query-options"
import type { RankMetric } from "@/lib/rank-goals"
import type { RankManualValue, RankManualValuesByTracker } from "@/lib/rank-manual-values"
import { putRankManualValue } from "@/lib/rank-manual-values-client"
import { buildRankObservations } from "@/lib/rank-observations"
import { buildRankGoalSummaries, parseSavedRankGoals } from "@/lib/rank-summary"
import { PAUSE_RESET } from "@/lib/tracker-status"
import type {
  DayRange,
  GazellePlatformMeta,
  QbitmanageTagConfig,
  Snapshot,
  TagGroup,
  TrackerSummary,
} from "@/types/api"
import type { SlotContext } from "@/types/slots"

type Tab = "analytics" | "info" | "torrents"

const VALID_TABS: Tab[] = ["analytics", "info", "torrents"]

const TRACKER_DETAIL_TABS: { key: Tab; label: string }[] = [
  { key: "analytics", label: "Data & Analytics" },
  { key: "info", label: "Tracker Info" },
  { key: "torrents", label: "Torrents" },
]

interface TrackerDetailClientProps {
  trackerId: number
  initialTracker: TrackerSummary
  initialAllTimeSnapshots: Snapshot[]
  /** The last two days unbucketed, for the 24-hour figures */
  initialRecentSnapshots: Snapshot[]
  initialTagGroups: TagGroup[]
  initialQbitmanageConfig: { enabled: boolean; tags: QbitmanageTagConfig } | null
  initialRankGoals: string | null
  initialRankManualValues: RankManualValuesByTracker
  initialTab?: string | null
}

export function TrackerDetailClient({
  trackerId,
  initialTracker,
  initialAllTimeSnapshots,
  initialRecentSnapshots,
  initialTagGroups,
  initialQbitmanageConfig,
  initialRankGoals,
  initialRankManualValues,
  initialTab: initialTabProp,
}: TrackerDetailClientProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const id = String(trackerId)

  const initialTab = VALID_TABS.includes(initialTabProp as Tab)
    ? (initialTabProp as Tab)
    : "analytics"

  const [tracker, setTracker] = useState<TrackerSummary>(initialTracker)
  const [allTimeSnapshots, setAllTimeSnapshots] = useState<Snapshot[]>(initialAllTimeSnapshots)
  const [recentSnapshots, setRecentSnapshots] = useState<Snapshot[]>(initialRecentSnapshots)
  const tagGroups = initialTagGroups
  const qbitmanageConfig = initialQbitmanageConfig
  const [days, setDays] = useState<DayRange>(30)
  const [polling, setPolling] = useState(false)
  const [pollError, setPollError] = useState<string | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [showCredentials, setShowCredentials] = useState(false)
  const [activeTab, setActiveTab] = useState<Tab>(initialTab)
  const [showDebugDialog, setShowDebugDialog] = useState(false)
  const [debugData, setDebugData] = useState<DebugData | null>(null)
  const [debugLoading, setDebugLoading] = useState(false)
  const [debugError, setDebugError] = useState<string | null>(null)
  const [pauseLoading, setPauseLoading] = useState(false)
  const [markLoginLoading, setMarkLoginLoading] = useState(false)
  const [settingsSaves, setSettingsSaves] = useState(0)
  const [savedRankGoals, setSavedRankGoals] = useState(() => parseSavedRankGoals(initialRankGoals))
  const [rankManualValues, setRankManualValues] =
    useState<RankManualValuesByTracker>(initialRankManualValues)

  const torrentData = useTrackerTorrents({
    trackerId,
    qbtTag: tracker.qbtTag,
    rules: registryEntryFor(tracker)?.rules,
    tagGroups,
    trackerSeedingCount: tracker.latestStats?.seedingCount,
    qbitmanageConfig,
    isActive: activeTab === "torrents",
  })

  const snapshots = useMemo(() => {
    if (days === 0) return allTimeSnapshots
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
    return allTimeSnapshots.filter((s) => s.polledAt >= since)
  }, [allTimeSnapshots, days])

  // Tint the page scrollbar to the tracker's color
  const scrollbarColor = tracker?.color || CHART_THEME.accent
  useEffect(() => {
    const main = document.querySelector("main.themed-scrollbar") as HTMLElement | null
    if (!main) return
    main.style.setProperty("--scrollbar-color", hexToRgba(scrollbarColor, 0.4))
    main.style.setProperty("--scrollbar-hover", hexToRgba(scrollbarColor, 0.6))
    main.style.scrollbarColor = `${hexToRgba(scrollbarColor, 0.4)} transparent`
    return () => {
      main.style.removeProperty("--scrollbar-color")
      main.style.removeProperty("--scrollbar-hover")
      main.style.scrollbarColor = ""
    }
  }, [scrollbarColor])

  // `updated` is a PATCH or link response already written through the shared
  // ["trackers"] cache, so this needs no follow-up GET. An archived tracker
  // leaves the active list, and the page goes home with it.
  function handleTrackerUpdated(updated: TrackerSummary) {
    if (!updated.isActive) {
      router.push("/")
      return
    }
    setTracker(updated)
  }

  const syncTrackerCache = useCallback(
    (next: TrackerSummary) => {
      queryClient.setQueryData<TrackerSummary[]>(trackerQueryOptions.queryKey, (prev) =>
        prev ? prev.map((t) => (t.id === next.id ? next : t)) : prev
      )
      queryClient.invalidateQueries({ queryKey: trackerQueryOptions.queryKey })
    },
    [queryClient]
  )

  async function handleResume() {
    setPollError(null)
    try {
      const res = await fetch(`/api/trackers/${id}/resume`, { method: "POST" })
      if (res.ok) {
        const trackerRes = await fetch(`/api/trackers/${id}`)
        if (trackerRes.ok) {
          const updated = (await trackerRes.json()) as TrackerSummary
          setTracker(updated)
          syncTrackerCache(updated)
        }
      } else {
        const body = await res.json().catch(() => ({ error: "Resume failed" }))
        setPollError((body as { error?: string }).error ?? "Failed to resume polling")
      }
    } catch {
      setPollError("Network error while resuming polling")
    }
  }

  async function handleTogglePause() {
    setPauseLoading(true)
    const wasPaused = !!tracker.userPausedAt
    const originalUserPausedAt = tracker.userPausedAt

    setTracker((prev) => ({
      ...prev,
      userPausedAt: wasPaused ? null : new Date().toISOString(),
      ...(wasPaused ? PAUSE_RESET : {}),
    }))

    try {
      const res = await fetch(`/api/trackers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pollingPaused: !wasPaused }),
      })
      if (!res.ok) throw new Error("Failed to toggle pause")
      const updated = (await res.json()) as TrackerSummary
      setTracker(updated)
      syncTrackerCache(updated)
    } catch {
      setTracker((prev) => ({ ...prev, userPausedAt: originalUserPausedAt }))
      setPollError("Failed to toggle pause. Please try again")
    } finally {
      setPauseLoading(false)
    }
  }

  async function handleMarkLoginToday() {
    setMarkLoginLoading(true)
    setPollError(null)
    try {
      const res = await fetch(`/api/trackers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lastAccessAt: localDateStr() }),
      })
      if (!res.ok) throw new Error("Failed to mark login")
      const updated = (await res.json()) as TrackerSummary
      setTracker(updated)
      syncTrackerCache(updated)
    } catch {
      setPollError("Failed to mark login today. Please try again.")
    } finally {
      setMarkLoginLoading(false)
    }
  }

  async function handlePollNow() {
    setPolling(true)
    setPollError(null)
    try {
      const res = await fetch(`/api/trackers/${id}/poll`, { method: "POST" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: "Poll failed" }))
        setPollError((body as { error?: string }).error ?? "Poll failed")
      } else {
        const [trackerRes, allTimeRes, recentRes] = await Promise.all([
          fetch(`/api/trackers/${id}`),
          fetch(`/api/trackers/${id}/snapshots?days=0`),
          fetch(`/api/trackers/${id}/snapshots?days=2`),
        ])
        if (trackerRes.ok) {
          const updated = (await trackerRes.json()) as TrackerSummary
          setTracker(updated)
          syncTrackerCache(updated)
        }
        if (allTimeRes.ok) setAllTimeSnapshots(await allTimeRes.json())
        if (recentRes.ok) setRecentSnapshots(await recentRes.json())
      }
    } catch {
      setPollError("Network error during poll")
    } finally {
      setPolling(false)
    }
  }

  async function handleDebugPoll() {
    setDebugLoading(true)
    setDebugError(null)
    setDebugData(null)
    setShowDebugDialog(true)
    try {
      const res = await fetch(`/api/trackers/${id}/debug`, { method: "POST" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: "Debug poll failed" }))
        setDebugError((body as { error?: string }).error ?? "Debug poll failed")
      } else {
        setDebugData(await res.json())
      }
    } catch {
      setDebugError("Network error during debug poll")
    } finally {
      setDebugLoading(false)
    }
  }

  const handleTabChange = useCallback((tab: Tab) => {
    setActiveTab(tab)
    const url = new URL(window.location.href)
    if (tab === "analytics") {
      url.searchParams.delete("tab")
    } else {
      url.searchParams.set("tab", tab)
    }
    window.history.replaceState(null, "", url.pathname + url.search)
  }, [])

  const latestSnapshot = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null
  const stats = tracker?.latestStats ?? null
  // The all-time series is bucketed by hour past two days stored and by day past 90,
  // so the 24-hour figures read the raw last two days
  const delta = useMemo(() => computeDelta(recentSnapshots), [recentSnapshots])
  const ratioTrend = useMemo(() => ratioTrend24h(recentSnapshots), [recentSnapshots])

  const tc = tracker?.color || CHART_THEME.accent
  const trackerStyle = useMemo(
    () =>
      ({
        "--tracker-color": tc,
        "--tracker-color-dim": hexToRgba(tc, 0.15),
        "--tracker-color-glow": hexToRgba(tc, 0.25),
      }) as CSSProperties,
    [tc]
  )
  const registrySlug = tracker?.registrySlug ?? null
  const registryEntry = useMemo(() => registryEntryFor({ registrySlug }), [registrySlug])

  const { statCardSlots, badgeSlots, progressSlots } = useMemo(() => {
    if (!tracker) return { statCardSlots: [], badgeSlots: [], progressSlots: [] }
    const ctx: SlotContext = {
      tracker,
      latestSnapshot,
      meta: tracker.platformMeta as SlotContext["meta"],
      registry: registryEntry,
      accentColor: tc,
    }
    const resolved = resolveSlots(ctx)
    return {
      statCardSlots: resolved.get("stat-card") ?? [],
      badgeSlots: resolved.get("badge") ?? [],
      progressSlots: resolved.get("progress") ?? [],
    }
  }, [tracker, latestSnapshot, registryEntry, tc])

  const rankSummary = useMemo(
    () =>
      buildRankGoalSummaries([tracker], savedRankGoals, new Date(), {
        [String(trackerId)]: rankManualValues[String(trackerId)] ?? {},
      })[0] ?? null,
    [tracker, savedRankGoals, rankManualValues, trackerId]
  )

  const rankObservations = useMemo(
    () =>
      buildRankObservations({
        latestStats: stats,
        lastPolledAt: tracker.lastPolledAt,
        platformType: tracker.platformType,
        platformMeta: tracker.platformMeta,
        now: new Date(),
      }),
    [stats, tracker.lastPolledAt, tracker.platformMeta, tracker.platformType]
  )

  const saveRankTarget = useCallback(
    async (target: string | null) => {
      const updated = { ...savedRankGoals }
      if (target) {
        updated[String(trackerId)] = { targetRank: target }
      } else {
        delete updated[String(trackerId)]
      }
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rankGoals: updated }),
      })
      if (!res.ok) throw new Error("Could not save the rank target")
      setSavedRankGoals(updated)
    },
    [savedRankGoals, trackerId]
  )

  const saveManualValue = useCallback(
    async (metric: RankMetric, value: RankManualValue) => {
      const next = await putRankManualValue(trackerId, metric, value)
      setRankManualValues(next)
    },
    [trackerId]
  )

  const clearManualValue = useCallback(
    async (metric: RankMetric) => {
      const next = await putRankManualValue(trackerId, metric, null)
      setRankManualValues(next)
    },
    [trackerId]
  )

  const gazelleMeta: GazellePlatformMeta | null =
    tracker.platformType === "gazelle" ? (tracker.platformMeta as GazellePlatformMeta | null) : null

  const tabs = TRACKER_DETAIL_TABS

  return (
    <div className="flex flex-col gap-10 pb-24" style={trackerStyle} data-page-frame>
      {/* Header */}
      <TrackerDetailHeader
        tracker={tracker}
        stats={stats}
        registryEntry={registryEntry}
        accentColor={tc}
        polling={polling}
        onPollNow={handlePollNow}
        onOpenSettings={() => setShowSettings(true)}
        onOpenCredentials={() => setShowCredentials(true)}
        onDebugPoll={handleDebugPoll}
        debugLoading={debugLoading}
        badgeSlots={badgeSlots}
        onTogglePause={handleTogglePause}
        pauseLoading={pauseLoading}
        onMarkLoginToday={handleMarkLoginToday}
        markLoginLoading={markLoginLoading}
        settingsSaves={settingsSaves}
        rankSummary={rankSummary}
      />

      {/* Rank Progression */}
      <RankProgress
        userClasses={registryEntry?.userClasses ?? []}
        rankPaths={registryEntry?.rankPaths}
        currentRank={stats?.group ?? null}
        snapshots={allTimeSnapshots}
        joinedAt={tracker.joinedAt}
        savedTargetRank={savedRankGoals[String(trackerId)]?.targetRank ?? null}
        onSetTarget={saveRankTarget}
        observations={rankObservations}
        manualValues={rankManualValues[String(trackerId)] ?? {}}
        now={new Date()}
      />

      <RankGoalPanel
        trackerId={tracker.id}
        trackerName={tracker.name}
        registrySlug={tracker.registrySlug}
        userClasses={registryEntry?.userClasses ?? []}
        rankPaths={registryEntry?.rankPaths}
        currentRank={stats?.group ?? null}
        stats={stats}
        joinedAt={tracker.joinedAt}
        lastPolledAt={tracker.lastPolledAt}
        accentColor={tc}
        platformType={tracker.platformType}
        platformMeta={tracker.platformMeta}
        profileReadingEnabled={tracker.profileReadingEnabled}
        hasProfileCookie={tracker.hasProfileCookie}
        initialSavedGoals={savedRankGoals}
        onSavedGoalsChange={setSavedRankGoals}
        manualValues={rankManualValues[String(trackerId)] ?? {}}
        onSaveManualValue={saveManualValue}
        onClearManualValue={clearManualValue}
      />

      {/* Shutdown notice. Ranks above the pause/error banners because a defunct
          tracker's poll failures are a symptom of the shutdown, not a separate
          problem to troubleshoot. */}
      <TrackerDefunctBanner
        registryEntry={registryEntry}
        tracker={tracker}
        onArchived={handleTrackerUpdated}
      />

      {/* Error / pause banners */}
      <TrackerStatusBanner
        tracker={tracker}
        pollError={pollError}
        onDismissPollError={() => setPollError(null)}
        onResume={handleResume}
        onArchived={handleTrackerUpdated}
        onLinked={handleTrackerUpdated}
        onDeleted={() => router.push("/")}
      />

      {/* Tabs */}
      <TabBar tabs={tabs} activeTab={activeTab} onChange={handleTabChange} />

      {/* Tab content */}
      {activeTab === "analytics" && (
        <AnalyticsTab
          tracker={tracker}
          snapshots={snapshots}
          stats={stats}
          latestSnapshot={latestSnapshot}
          gazelleMeta={gazelleMeta}
          accentColor={tc}
          days={days}
          onDaysChange={setDays}
          delta={delta}
          ratioTrend={ratioTrend}
          bonusName={registryBonusName(registryEntry)}
          userClasses={registryEntry?.userClasses ?? []}
          rankPaths={registryEntry?.rankPaths}
          statCardSlots={statCardSlots}
          progressSlots={progressSlots}
        />
      )}

      {activeTab === "info" && (
        <TrackerInfoTab registryEntry={registryEntry} stats={stats} accentColor={tc} />
      )}

      {activeTab === "torrents" && (
        <TorrentsTab
          trackerName={tracker.name}
          qbtTag={tracker.qbtTag}
          accentColor={tc}
          data={torrentData}
          trackerSeedingCount={stats?.seedingCount}
        />
      )}

      {/* Keyed on the tracker id so one tracker's draft vault does not carry
          into another's sheet. */}
      <TrackerCredentialsSheet
        key={`credentials-${tracker.id}`}
        open={showCredentials}
        trackerId={tracker.id}
        trackerName={tracker.name}
        trackerRegistrySlug={tracker.registrySlug}
        onClose={() => setShowCredentials(false)}
      />

      <TrackerSettingsSheet
        // Remount per tracker: the sheet holds one credential slot for every
        // platform, so without this a paste typed for one tracker would still
        // be in the textarea when the next tracker's sheet opens.
        key={tracker.id}
        open={showSettings}
        tracker={tracker}
        onClose={() => setShowSettings(false)}
        onUpdated={(updated) => {
          handleTrackerUpdated(updated)
          if (updated.isActive) setSettingsSaves((n) => n + 1)
        }}
      />

      {showDebugDialog && (
        <DebugResponseDialog
          open
          loading={debugLoading}
          data={debugData}
          error={debugError}
          onClose={() => setShowDebugDialog(false)}
        />
      )}
    </div>
  )
}
