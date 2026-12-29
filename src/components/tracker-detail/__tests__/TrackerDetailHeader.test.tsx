// src/components/tracker-detail/__tests__/TrackerDetailHeader.test.tsx
//
// A row the tracker list doesn't carry has no trustworthy address and can't be
// polled, so the header drops the site link and every control that polls or
// pauses it. Settings, which holds archive and delete, stays, and so does the
// credential vault.

import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { TrackerDetailHeader } from "@/components/tracker-detail/TrackerDetailHeader"
import { getTrackerBySlug, type TrackerRegistryEntry } from "@/data/tracker-registry"
import type { RankGoalSummary } from "@/lib/rank-summary"
import type { TrackerSummary } from "@/types/api"

const SITE = "https://old-host.example"

function makeTracker(overrides: Partial<TrackerSummary> = {}): TrackerSummary {
  return {
    id: 42,
    name: "Moved",
    baseUrl: SITE,
    registrySlug: null,
    platformType: "unit3d",
    linked: true,
    duplicateOf: null,
    isActive: true,
    lastPolledAt: "2026-10-30T09:00:00.000Z",
    lastError: null,
    lastErrorAt: null,
    consecutiveFailures: 0,
    pausedAt: null,
    userPausedAt: null,
    color: "#00d4ff",
    qbtTag: null,
    mouseholeUrl: null,
    hasMouseholeToken: false,
    useProxy: false,
    countCrossSeedUnsatisfied: false,
    hideUnreadBadges: false,
    isFavorite: false,
    sortOrder: 0,
    joinedAt: null,
    lastAccessAt: null,
    remoteUserId: null,
    platformMeta: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    latestStats: null,
    ...overrides,
  }
}

function renderHeader(tracker: TrackerSummary, registryEntry?: TrackerRegistryEntry) {
  return render(
    <TrackerDetailHeader
      tracker={tracker}
      stats={null}
      registryEntry={registryEntry}
      accentColor="#00d4ff"
      polling={false}
      onPollNow={vi.fn()}
      onOpenSettings={vi.fn()}
      onOpenCredentials={vi.fn()}
      onDebugPoll={vi.fn()}
      debugLoading={false}
      badgeSlots={[]}
      onTogglePause={vi.fn()}
      pauseLoading={false}
      onMarkLoginToday={vi.fn()}
      markLoginLoading={false}
      settingsSaves={0}
    />
  )
}

function siteLink(container: HTMLElement) {
  return container.querySelector(`a[href="${SITE}"]`)
}

function pollControls() {
  return [
    screen.queryByText("Debug poll"),
    screen.queryByRole("button", { name: "Pause" }),
    screen.queryByRole("button", { name: "Resume" }),
    screen.queryByRole("button", { name: "Poll now" }),
  ].filter(Boolean)
}

const PAUSED_AT = "2026-10-30T09:00:00.000Z"

describe("TrackerDetailHeader", () => {
  it("offers the site link and the poll controls on a linked row", () => {
    const { container } = renderHeader(makeTracker())

    expect(siteLink(container)).not.toBeNull()
    expect(pollControls()).toHaveLength(3)
  })

  it.each<[string, Partial<TrackerSummary>]>([
    ["paused by the poll", { pausedAt: PAUSED_AT }],
    ["paused by the user", { userPausedAt: PAUSED_AT }],
  ])("drops the site link and every poll control on an unlinked row %s", (_, state) => {
    const { container } = renderHeader(makeTracker({ ...state, linked: false }))

    expect(siteLink(container)).toBeNull()
    expect(pollControls()).toEqual([])
    expect(screen.getByText("Not in the tracker list, so it isn't polled")).toBeInTheDocument()
    expect(screen.getByText("Settings")).toBeInTheDocument()
    expect(screen.getByText("Credentials")).toBeInTheDocument()
  })

  // The poll and debug routes refuse a tracker that has shut down.
  it("drops every poll control on a tracker that has shut down", () => {
    const fearnopeer = getTrackerBySlug("fearnopeer")
    renderHeader(makeTracker({ registrySlug: "fearnopeer", name: "FearNoPeer" }), fearnopeer)

    expect(fearnopeer?.defunct).toBe(true)
    expect(pollControls()).toEqual([])
    expect(screen.getByText("Settings")).toBeInTheDocument()
    expect(screen.getByText("Credentials")).toBeInTheDocument()
  })
})

vi.mock("next/image", () => ({
  default: ({ alt }: { alt?: string }) => <span role="img" aria-label={alt} />,
}))

const actionsTracker: TrackerSummary = {
  id: 1,
  name: "TorrentLeech",
  baseUrl: "https://tl.invalid",
  registrySlug: "torrentleech",
  platformType: "unit3d",
  linked: true,
  duplicateOf: null,
  isActive: true,
  lastPolledAt: new Date().toISOString(),
  lastError: null,
  lastErrorAt: null,
  consecutiveFailures: 0,
  pausedAt: null,
  userPausedAt: null,
  color: "#6d56eb",
  qbtTag: null,
  mouseholeUrl: null,
  hasMouseholeToken: false,
  useProxy: false,
  countCrossSeedUnsatisfied: false,
  hideUnreadBadges: false,
  isFavorite: false,
  sortOrder: 1,
  joinedAt: "2025-01-01T00:00:00.000Z",
  lastAccessAt: null,
  remoteUserId: null,
  platformMeta: null,
  createdAt: "2025-01-01T00:00:00.000Z",
  latestStats: null,
}

function renderActionsHeader(
  onMarkLoginToday = vi.fn(),
  rankSummary: RankGoalSummary | null = null
) {
  return {
    onMarkLoginToday,
    ...render(
      <TrackerDetailHeader
        tracker={actionsTracker}
        stats={null}
        registryEntry={undefined}
        accentColor="#6d56eb"
        polling={false}
        onPollNow={vi.fn()}
        onOpenSettings={vi.fn()}
        onOpenCredentials={vi.fn()}
        onDebugPoll={vi.fn()}
        debugLoading={false}
        badgeSlots={[]}
        onTogglePause={vi.fn()}
        pauseLoading={false}
        onMarkLoginToday={onMarkLoginToday}
        markLoginLoading={false}
        settingsSaves={0}
        rankSummary={rankSummary}
      />
    ),
  }
}

describe("TrackerDetailHeader actions", () => {
  it("keeps Poll now and Pause visible and hides secondary actions in one menu", async () => {
    const user = userEvent.setup()
    const { container } = renderActionsHeader()
    expect(screen.getByRole("button", { name: "Poll now" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument()
    expect(screen.getByText("Unit3D")).toBeInTheDocument()
    expect(container.querySelector("[data-health-label]")).toHaveTextContent("Offline")

    const menu = container.querySelector("details")
    expect(menu).not.toBeNull()
    expect(menu).not.toHaveAttribute("open")
    await user.click(within(menu as HTMLElement).getByText("More actions"))
    expect(menu).toHaveAttribute("open")
    expect(screen.getByText("Debug poll")).toBeInTheDocument()
    expect(screen.getByText("Credentials")).toBeInTheDocument()
    expect(screen.getByText("Settings")).toBeInTheDocument()
  })

  it("confirms a login write and names the date", async () => {
    const user = userEvent.setup()
    const onMarkLoginToday = vi.fn()
    const { container } = renderActionsHeader(onMarkLoginToday)
    const menu = container.querySelector("details") as HTMLElement
    await user.click(within(menu).getByText("More actions"))
    await user.click(screen.getByText("Mark login today"))

    const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date())
    expect(screen.getByText(date)).toBeInTheDocument()
    expect(screen.getByText(/This records a login on/)).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Record login" }))
    expect(onMarkLoginToday).toHaveBeenCalledTimes(1)
  })

  it("shows current, target and remaining distance in the header", () => {
    const summary: RankGoalSummary = {
      trackerId: 1,
      trackerName: "TorrentLeech",
      color: "#6d56eb",
      currentRank: "Power User",
      currentRankHidden: false,
      targetRank: "Super User",
      targetInvalid: false,
      targetReached: false,
      automaticNextRank: null,
      nextRankName: null,
      nextIsTextOnly: false,
      highestAutomatic: false,
      ladderState: "next",
      status: "goal",
      metCount: 2,
      unmetCount: 1,
      unknownCount: 0,
      unmet: [],
      unknown: [],
      bars: [],
      totalChecks: 3,
      distanceText: "Super User: ratio above 2.00",
      nextRankRequirements: null,
      linkLabel: "Open rank goal",
      linkHref: "/trackers/1#rank-goal",
    }
    renderActionsHeader(vi.fn(), summary)
    const block = screen.getByLabelText("Rank target summary")
    expect(within(block).getByText("Current")).toBeInTheDocument()
    expect(within(block).getByText("Power User")).toBeInTheDocument()
    expect(within(block).getByText("Super User")).toBeInTheDocument()
    expect(within(block).getByText("ratio above 2.00")).toBeInTheDocument()

    cleanup()
    renderActionsHeader(vi.fn(), {
      ...summary,
      targetRank: null,
      ladderState: "top",
      distanceText: null,
    })
    expect(screen.getByText("Highest automatic class reached")).toBeInTheDocument()
  })
})
