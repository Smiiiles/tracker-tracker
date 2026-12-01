import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TrackerGrid } from "@/components/dashboard/TrackerGrid"
import type { RankGoalSummary } from "@/lib/rank-summary"
import type { TrackerSummary } from "@/types/api"

const NOW = new Date("2026-10-28T12:00:00.000Z")
const TIB = 1024 ** 4

function tracker(overrides: Partial<TrackerSummary> = {}): TrackerSummary {
  return {
    id: 1,
    linked: true,
    duplicateOf: null,
    name: "TorrentLeech",
    baseUrl: "https://tl.invalid",
    registrySlug: "torrentleech",
    platformType: "unit3d",
    isActive: true,
    lastPolledAt: "2026-10-28T11:00:00.000Z",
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
    latestStats: {
      ratio: 2,
      ratioIsInfinite: false,
      uploadedBytes: String(2 * TIB),
      downloadedBytes: String(1 * TIB),
      bufferBytes: String(1 * TIB),
      seedingCount: 8,
      leechingCount: 1,
      requiredRatio: 1,
      warned: false,
      freeleechTokens: 0,
      hitAndRuns: 0,
      seedbonus: 1234,
      shareScore: null,
      username: "owner",
      group: "Power User",
    },
    ...overrides,
  }
}

function summary(overrides: Partial<RankGoalSummary> = {}): RankGoalSummary {
  return {
    trackerId: 1,
    trackerName: "TorrentLeech",
    color: "#6d56eb",
    currentRank: "Power User",
    currentRankHidden: false,
    targetRank: "Elite",
    targetInvalid: false,
    targetReached: false,
    automaticNextRank: null,
    nextRankName: null,
    nextIsTextOnly: false,
    highestAutomatic: false,
    ladderState: "next",
    status: "goal",
    metCount: 1,
    unmetCount: 1,
    unknownCount: 0,
    unmet: [],
    unknown: [],
    bars: [
      {
        id: "uploaded",
        label: "Uploaded",
        current: "2.00 TiB",
        required: "3.00 TiB",
        currentValue: 2 * TIB,
        requiredValue: 3 * TIB,
        comparison: "gte",
        status: "unmet",
        metric: "uploadedBytes",
      },
      {
        id: "accountAgeDays",
        label: "Account age",
        current: "300 days",
        required: "30 days",
        currentValue: 300,
        requiredValue: 30,
        comparison: "gte",
        status: "met",
        metric: "accountAgeDays",
      },
    ],
    totalChecks: 2,
    distanceText: "Elite: 1.00 TiB upload left",
    nextRankRequirements: null,
    linkLabel: "Open rank goal",
    linkHref: "/trackers/1#rank-goal",
    ...overrides,
  }
}

describe("TrackerGrid", () => {
  // Marking a login uses the clock at click time, not the rendered `now`.
  // The suite's single afterEach below restores real timers.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(NOW)
  })

  it("renders the stat grid and rank target bars as current / required", () => {
    render(<TrackerGrid trackers={[tracker()]} summaries={[summary()]} now={NOW} />)
    expect(screen.getByRole("heading", { name: "Trackers" })).toBeInTheDocument()
    expect(screen.getByText("TorrentLeech")).toBeInTheDocument()
    expect(screen.getByText(/Joined 1 Jan 2025/)).toBeInTheDocument()
    expect(screen.getByText(/as of Oct 28, 2026/)).toBeInTheDocument()
    expect(screen.getByText("Power User")).toBeInTheDocument()
    expect(screen.getByText("Elite")).toBeInTheDocument()
    expect(screen.getByText("1 of 2 met")).toBeInTheDocument()
    expect(screen.queryByText(/upload left/)).not.toBeInTheDocument()
    expect(screen.getAllByLabelText("Checks: 3 of 4").length).toBeGreaterThan(0)
    expect(screen.getByText("2.00 TiB")).toBeInTheDocument()
    expect(screen.getByText("1.00 TiB")).toBeInTheDocument()
    expect(screen.getByText("8")).toBeInTheDocument()
    expect(screen.getByText("1,234")).toBeInTheDocument()
    expect(screen.getByText("2.00 TiB / 3.00 TiB")).toBeInTheDocument()
    expect(screen.getByText("300 days / 30 days")).toBeInTheDocument()
    expect(screen.getAllByText("Not met").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Met").length).toBeGreaterThan(0)
    expect(document.querySelectorAll("[data-threshold-tick]").length).toBeGreaterThan(0)
    expect(screen.getByRole("link", { name: /Joined 1 Jan 2025/ })).toHaveAttribute(
      "href",
      "/trackers/1"
    )
  })

  it("shows member since and the duration, with no health word when healthy", () => {
    render(
      <TrackerGrid
        trackers={[tracker({ joinedAt: "2026-10-02" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(screen.getByText(/Joined 2 Oct 2026/)).toBeInTheDocument()
    expect(screen.getByText(/\(26 days\)/)).toBeInTheDocument()
    expect(screen.queryByText("Healthy")).not.toBeInTheDocument()
    expect(document.querySelector("[data-card-status]")).toBeNull()
    expect(document.querySelector("[data-tracker-card]")).not.toHaveTextContent("·")
  })

  it("shows years and calendar months once the account is older than a year", () => {
    render(
      <TrackerGrid
        trackers={[tracker({ joinedAt: "2021-08-01" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(screen.getByText(/Joined 1 Aug 2021/)).toBeInTheDocument()
    expect(screen.getByText(/\(5 years, 2 months\)/)).toBeInTheDocument()
  })

  it("writes card statuses in sentence case", () => {
    render(
      <TrackerGrid
        trackers={[
          tracker({
            latestStats: tracker().latestStats
              ? { ...tracker().latestStats!, ratio: 1.2, requiredRatio: 1 }
              : null,
          }),
        ]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(screen.getByText("Above minimum")).toBeInTheDocument()
    expect(document.querySelector("[data-tracker-card]")).not.toHaveTextContent("·")
  })

  it("marks a stale card with the register's star and a written status", () => {
    render(
      <TrackerGrid
        trackers={[tracker({ lastPolledAt: "2026-10-28T08:00:00.000Z" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(screen.getByText("Stale")).toBeInTheDocument()
    expect(screen.queryByText("Healthy")).not.toBeInTheDocument()
    expect(screen.getAllByLabelText("stale snapshot").length).toBeGreaterThan(0)
  })

  it("writes Paused and Login expired instead of the healthy word", () => {
    const { rerender } = render(
      <TrackerGrid
        trackers={[tracker({ userPausedAt: "2026-10-28T10:00:00.000Z" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(screen.getByText("Paused")).toBeInTheDocument()
    expect(screen.queryByText("Healthy")).not.toBeInTheDocument()

    rerender(
      <TrackerGrid
        trackers={[
          tracker({
            pausedAt: "2026-10-28T10:00:00.000Z",
            lastError: "Login expired, update credentials",
            lastErrorAt: "2026-10-28T10:00:00.000Z",
          }),
        ]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(screen.getByText("Login expired")).toBeInTheDocument()
    expect(screen.queryByText("Paused")).not.toBeInTheDocument()
  })

  it("keeps a tracker with no stats explicitly unknown", () => {
    render(
      <TrackerGrid
        trackers={[tracker({ latestStats: null })]}
        summaries={[summary({ bars: [], status: "unsupported" })]}
        now={NOW}
      />
    )
    expect(screen.getAllByText("—").length).toBeGreaterThan(0)
    expect(
      screen.getByText("No next-class requirements are published for this tracker.")
    ).toBeInTheDocument()
  })

  it("caps the visible rank bars and reports the remainder", () => {
    const bars = Array.from({ length: 5 }, (_, index) => ({
      ...summary().bars[0],
      id: `bar-${index}`,
      label: `Requirement ${index}`,
    }))
    render(<TrackerGrid trackers={[tracker()]} summaries={[summary({ bars })]} now={NOW} />)
    expect(screen.getByText("Requirement 2")).toBeInTheDocument()
    expect(screen.queryByText("Requirement 3")).not.toBeInTheDocument()
    expect(screen.getByText("+2 more requirements")).toBeInTheDocument()
    expect(screen.getAllByLabelText("Checks: 3 of 4").length).toBeGreaterThan(0)
  })

  it("says Highest automatic class reached instead of No structured requirement", () => {
    render(
      <TrackerGrid
        trackers={[tracker({ latestStats: { ...tracker().latestStats!, group: "TL GOD" } })]}
        summaries={[
          summary({
            currentRank: "TL GOD",
            targetRank: null,
            automaticNextRank: null,
            highestAutomatic: true,
            ladderState: "top",
            bars: [],
            status: "no-target",
          }),
        ]}
        now={NOW}
      />
    )
    expect(screen.getByText("highest automatic class reached")).toBeInTheDocument()
    expect(screen.queryByText("No structured requirement to show.")).not.toBeInTheDocument()
  })

  it.each([
    ["no-ladder", "no class ladder for this tracker"],
    ["off-ladder", "not in the saved ladder, no next class inferred"],
    ["appointed", "staff or appointed class, no earned next class"],
    ["branch", "ladder branches here, choose a target"],
    ["no-rank", "class not reported, no next class inferred"],
  ] as const)("does not claim the top of the ladder for %s", (ladderState, text) => {
    render(
      <TrackerGrid
        trackers={[tracker({ registrySlug: "aither", name: "Aither" })]}
        summaries={[
          summary({
            trackerName: "Aither",
            targetRank: null,
            automaticNextRank: null,
            ladderState,
            bars: [],
            status: "unsupported",
          }),
        ]}
        now={NOW}
      />
    )
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByText("highest automatic class reached")).not.toBeInTheDocument()
    expect(
      screen.queryByText("No next-class requirements are published for this tracker.")
    ).not.toBeInTheDocument()
  })

  it("says no rank data when a card has no summary", () => {
    render(<TrackerGrid trackers={[tracker()]} summaries={[]} now={NOW} />)
    expect(screen.getByText("no rank data")).toBeInTheDocument()
    expect(screen.queryByText("highest automatic class reached")).not.toBeInTheDocument()
  })

  it("offers the next automatic class without dropping a reached saved target", () => {
    render(
      <TrackerGrid
        trackers={[tracker({ latestStats: { ...tracker().latestStats!, group: "Super User" } })]}
        summaries={[
          summary({
            currentRank: "Super User",
            targetRank: "Power User",
            targetReached: true,
            automaticNextRank: "Extreme User",
            distanceText: "Extreme User: 1.00 TiB upload left",
          }),
        ]}
        now={NOW}
      />
    )
    expect(screen.getByText("Super User")).toBeInTheDocument()
    expect(screen.getByText("Extreme User")).toBeInTheDocument()
    expect(screen.getByText("Next class")).toBeInTheDocument()
    expect(screen.getByText("Power User reached")).toBeInTheDocument()
  })

  it("marks an unsaved automatic next class as automatic", () => {
    render(
      <TrackerGrid
        trackers={[tracker()]}
        summaries={[
          summary({
            targetRank: null,
            automaticNextRank: "Elite",
            status: "no-target",
          }),
        ]}
        now={NOW}
      />
    )
    expect(screen.getByText("Power User")).toBeInTheDocument()
    expect(screen.getByText("Elite")).toBeInTheDocument()
    expect(screen.getByText("Next class")).toBeInTheDocument()
    expect(screen.getByText("1 of 2 met")).toBeInTheDocument()
    expect(screen.queryByText(/upload left/)).not.toBeInTheDocument()
  })

  it("names a text-only next class and labels its rule text", () => {
    render(
      <TrackerGrid
        trackers={[tracker({ registrySlug: "v3x", name: "V3X" })]}
        summaries={[
          summary({
            targetRank: null,
            automaticNextRank: "Second rÃ´le",
            nextRankName: "Second rÃ´le",
            nextIsTextOnly: true,
            nextRankRequirements: "Level 10, 11 088 XP",
            bars: [],
            status: "unsupported",
          }),
        ]}
        now={NOW}
      />
    )
    expect(screen.getByText("From tracker rules (not tracked automatically)")).toBeInTheDocument()
    expect(screen.getByText("Second rÃ´le: Level 10, 11 088 XP")).toBeInTheDocument()
  })

  it("shows the failed-poll pause, next retry and plain error", () => {
    const pausedAt = "2026-10-28T10:00:00.000Z"
    const { container } = render(
      <TrackerGrid
        trackers={[
          tracker({
            pausedAt,
            lastErrorAt: pausedAt,
            consecutiveFailures: 5,
            lastError: "Request timed out",
            latestStats: null,
          }),
        ]}
        summaries={[summary({ bars: [], targetRank: null, status: "no-target" })]}
        now={NOW}
      />
    )
    const block = container.querySelector("[data-failed-poll-pause]") as HTMLElement
    expect(block).toHaveTextContent("Paused after 5 failed polls")
    expect(block).toHaveTextContent(/Next retry \d{2}:\d{2}/)
    expect(block).toHaveTextContent("Timeout")
  })

  it("stops a login-expired pause without a next retry", () => {
    const pausedAt = "2026-10-28T10:00:00.000Z"
    const { container } = render(
      <TrackerGrid
        trackers={[
          tracker({
            pausedAt,
            lastErrorAt: pausedAt,
            consecutiveFailures: 6,
            lastError: "Login expired, update credentials",
            latestStats: null,
          }),
        ]}
        summaries={[summary({ bars: [], targetRank: null, status: "no-target" })]}
        now={NOW}
      />
    )
    const block = container.querySelector("[data-failed-poll-pause]") as HTMLElement
    expect(block).toHaveTextContent("Paused after 6 failed polls")
    expect(block).toHaveTextContent("Login expired, update credentials")
    expect(block).not.toHaveTextContent(/next retry/)
  })

  it("never shows an automatic retry for a manual pause", () => {
    const { container } = render(
      <TrackerGrid
        trackers={[
          tracker({
            userPausedAt: "2026-10-28T10:00:00.000Z",
            pausedAt: null,
          }),
        ]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(container.querySelector("[data-failed-poll-pause]")).toBeNull()
  })

  it("writes the strict requirement and shortfall marker at equality", () => {
    const { container } = render(
      <TrackerGrid
        trackers={[tracker()]}
        summaries={[
          summary({
            bars: [
              {
                ...summary().bars[0],
                id: "ratio",
                label: "Ratio above 2.0",
                current: "2.00",
                required: "2.00",
                currentValue: 2,
                requiredValue: 2,
                comparison: "gt",
                status: "unmet",
              },
            ],
            metCount: 0,
            unmetCount: 1,
            totalChecks: 1,
          }),
        ]}
        now={NOW}
      />
    )
    expect(screen.getByText("Needs above 2.00, now 2.00")).toBeInTheDocument()
    expect(container.querySelector("[data-shortfall-marker]")).not.toBeNull()
    expect(container.querySelector("[data-bar-fill]")?.getAttribute("style")).toContain("width: 0%")
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  function manualTracker(overrides: Partial<TrackerSummary> = {}) {
    return tracker({
      name: "MyAnonaMouse",
      registrySlug: "myanonamouse",
      platformType: "mam",
      lastAccessAt: "2026-10-25",
      ...overrides,
    })
  }

  it("offers quick login marking only when there is no detected login", () => {
    const { rerender } = render(
      <TrackerGrid
        trackers={[manualTracker()]}
        summaries={[summary({ currentRank: "Power User" })]}
        now={NOW}
      />
    )
    expect(screen.getByLabelText("Login due in 117 days, by Feb 22, 2027")).toBeInTheDocument()
    expect(screen.getByText("117")).toBeInTheDocument()
    expect(document.querySelector("[data-login-by]")).toHaveTextContent(/^by\s+Feb 22, 2027$/)
    expect(screen.getByRole("button", { name: "Logged in today" })).toBeInTheDocument()

    rerender(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-10-25", lastAccessSource: "detected" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(screen.queryByRole("button", { name: "Logged in today" })).not.toBeInTheDocument()
    expect(screen.getByLabelText("Login due in 117 days, by Feb 22, 2027")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Detected from the tracker" })).toBeInTheDocument()
  })

  it("keeps the button for a detecting adapter that has no value yet", () => {
    render(
      <TrackerGrid
        trackers={[tracker({ registrySlug: "hawkeuno" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(screen.getByRole("button", { name: "Logged in today" })).toBeInTheDocument()
    expect(screen.getByText("No login rule")).toBeInTheDocument()
    expect(document.querySelector("[data-login-ring]")).toBeNull()
  })

  it("offers the manual button on a detecting platform whose latest poll had no value", () => {
    render(
      <TrackerGrid
        trackers={[
          tracker({
            registrySlug: "yuscene",
            platformType: "unit3d",
            lastAccessAt: "2026-10-24",
            lastAccessSource: "manual",
          }),
        ]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(screen.getByRole("button", { name: "Logged in today" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Marked by you" })).toHaveAttribute(
      "data-login-source",
      "manual"
    )
  })

  it("marks a login and restores the previous date from a 10-second Undo", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { lastAccessAt: string | null }
      return {
        ok: true,
        json: async () => manualTracker({ lastAccessAt: body.lastAccessAt }),
      } as Response
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<TrackerGrid trackers={[manualTracker()]} summaries={[summary()]} now={NOW} />)
    fireEvent.click(screen.getByRole("button", { name: "Logged in today" }))

    await waitFor(() => expect(screen.getByText("Logged in today")).toBeInTheDocument())
    expect(screen.getByLabelText("Login due in 120 days, by Feb 25, 2027")).toBeInTheDocument()
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      lastAccessAt: "2026-10-28",
    })

    fireEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() =>
      expect(screen.getByLabelText("Login due in 117 days, by Feb 22, 2027")).toBeInTheDocument()
    )
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      lastAccessAt: "2026-10-25",
    })
  })

  it("labels where the last login came from with an icon and a tooltip", () => {
    const { rerender } = render(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-10-25", lastAccessSource: "detected" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    const detected = screen.getByRole("button", { name: "Detected from the tracker" })
    expect(detected).toHaveAttribute("data-login-source", "detected")
    fireEvent.mouseEnter(detected)
    expect(screen.getByRole("tooltip")).toHaveTextContent("Detected from the tracker")

    rerender(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-10-25" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    expect(screen.getByRole("button", { name: "Marked by you" })).toHaveAttribute(
      "data-login-source",
      "manual"
    )

    rerender(
      <TrackerGrid
        trackers={[
          tracker({
            registrySlug: "hawkeuno",
            lastAccessAt: "2026-10-25",
            lastAccessSource: "manual",
          }),
        ]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    // No login rule: the footer only carries the muted rule notice.
    expect(screen.queryByRole("button", { name: "Marked by you" })).not.toBeInTheDocument()
  })

  it("names the field, source and update time on the login ring tooltip", () => {
    render(
      <TrackerGrid
        trackers={[
          manualTracker({
            lastAccessAt: "2026-10-25",
            lastAccessSource: "detected",
            lastAccessField: "last_login",
            lastAccessUpdatedAt: "2026-10-25T09:30:00.000Z",
          }),
        ]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    fireEvent.mouseEnter(screen.getByLabelText(/Login due in/))
    const tooltip = screen.getByRole("tooltip")
    expect(tooltip).toHaveTextContent("Detected from the tracker")
    expect(tooltip).toHaveTextContent("Field: last_login")
    expect(tooltip).toHaveTextContent(/Last updated:/)
  })

  it("shows no ring for a tracker without a login rule, only muted text", () => {
    const { container } = render(
      <TrackerGrid
        trackers={[tracker({ registrySlug: "hawkeuno", lastAccessAt: "2026-10-20" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    const noRule = screen.getByText("No login rule")
    expect(noRule).toHaveClass("text-tertiary")
    expect(noRule).toHaveAttribute("data-login-no-rule")
    expect(container.querySelector("[data-login-ring]")).toBeNull()
    expect(screen.queryByText(/^by /)).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Marked by you" })).not.toBeInTheDocument()
  })

  it("keeps the ring, source, site link and login button in one footer row", () => {
    const { container } = render(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-10-25" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    const footer = container.querySelector("[data-card-footer]")
    if (!footer) throw new Error("footer not found")
    const actions = footer.querySelector("[data-card-footer-actions]")
    if (!actions) throw new Error("footer actions not found")

    const ring = footer.querySelector<HTMLElement>("[data-login-ring]")
    if (!ring) throw new Error("ring not found")

    expect(actions.parentElement).toBe(footer)
    expect(footer).toContainElement(ring)
    expect(actions).toContainElement(screen.getByRole("link", { name: "Open MyAnonaMouse site" }))
    expect(actions).toContainElement(screen.getByRole("button", { name: "Logged in today" }))
    const source = screen.getByRole("button", { name: "Marked by you" })
    expect(footer).toContainElement(source)
    expect(actions).not.toContainElement(source)
  })

  it("wraps the footer controls at narrow widths instead of overlapping", () => {
    const { container } = render(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-10-25" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    const footer = container.querySelector("[data-card-footer]")
    const actions = container.querySelector("[data-card-footer-actions]")
    if (!footer || !actions) throw new Error("footer not found")

    expect(footer).toHaveClass("flex-wrap", "min-w-0")
    expect(footer.firstElementChild).toHaveClass("min-w-0", "xl:flex-1", "xl:flex-nowrap")
    expect(actions).toHaveClass("flex-wrap")
    expect(actions).toHaveClass("w-full")
    expect(actions).toHaveClass("sm:w-auto")
    expect(container.querySelector("[data-login-by]")).toHaveClass("min-w-0")
  })

  it("keeps only the day number in the ring and shows the due date beside it", () => {
    render(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-10-25" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    const ring = screen.getByLabelText("Login due in 117 days, by Feb 22, 2027")
    const value = ring.querySelector("[data-ring-value]")
    if (!value) throw new Error("ring value not found")

    expect(value).toHaveTextContent(/^117$/)
    expect(value).toHaveClass("text-[13px]", "tabular-nums", "font-mono")
    expect(ring).not.toHaveTextContent("days")
    expect(ring).toHaveStyle({ width: "40px", height: "40px" })
    const loginBy = document.querySelector("[data-login-by]")
    expect(loginBy).toHaveTextContent(/^by\s+Feb 22, 2027$/)
    expect(loginBy).toHaveClass("text-tertiary")
  })

  it("shows the login deadline ring in the state's tone", () => {
    const { rerender, container } = render(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-06-01" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    const overdueRing = screen.getByLabelText("Login overdue by 29 days, due by Sep 29, 2026")
    expect(overdueRing.closest("[data-login-ring]")).toHaveAttribute("data-login-tone", "crit")
    expect(overdueRing).toHaveTextContent(/^!$/)
    const overdueValue = overdueRing.querySelector("[data-ring-value]")
    expect(overdueValue).toHaveClass("text-[14px]")
    expect(document.querySelector("[data-login-by]")).toHaveTextContent("overdue by 29 days")
    expect(document.querySelector("[data-login-by]")).toHaveClass("text-danger")
    expect(container.querySelectorAll("circle")[1]?.getAttribute("stroke")).toBe(
      "var(--color-danger)"
    )

    rerender(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-06-30" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    const todayRing = screen.getByLabelText("Login due in 0 days, by Oct 28, 2026")
    expect(todayRing.closest("[data-login-ring]")).toHaveAttribute("data-login-tone", "warn")
    expect(todayRing).toHaveTextContent("0")
    expect(container.querySelectorAll("circle")[1]?.getAttribute("stroke")).toBe(
      "var(--color-warn)"
    )
  })

  it("turns the login ring danger only once the deadline has passed", () => {
    const { rerender, container } = render(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-07-01" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    // 119 days elapsed of a 120-day rule: still inside the warning window.
    const warningRing = screen.getByLabelText(/Login due in 1 day/)
    expect(warningRing.closest("[data-login-ring]")).toHaveAttribute("data-login-tone", "warn")
    expect(document.querySelector("[data-login-by]")).toHaveTextContent(/^by\s+Oct 29, 2026$/)
    expect(container.querySelectorAll("circle")[1]?.getAttribute("stroke")).toBe(
      "var(--color-warn)"
    )

    rerender(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-10-20" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    const normalRing = screen.getByLabelText(/Login due in 112 days/)
    expect(normalRing.closest("[data-login-ring]")).toHaveAttribute("data-login-tone", "ok")
    expect(container.querySelectorAll("circle")[1]?.getAttribute("stroke")).toBe(
      "var(--color-success)"
    )
  })

  it("highlights the login button when the login deadline is within seven days", () => {
    const { rerender } = render(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-06-30" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    const dueButton = screen.getByRole("button", { name: "Logged in today" })
    expect(dueButton).toHaveAttribute("data-login-due", "true")
    expect(dueButton.className).toContain("bg-accent-fill")

    rerender(
      <TrackerGrid
        trackers={[manualTracker({ lastAccessAt: "2026-10-25" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    const laterButton = screen.getByRole("button", { name: "Logged in today" })
    expect(laterButton).not.toHaveAttribute("data-login-due")
    expect(laterButton.className).not.toContain("bg-accent-fill")
  })

  it("records today's login when the site link opens for an undetectable tracker", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { lastAccessAt: string | null }
      return {
        ok: true,
        json: async () => manualTracker({ lastAccessAt: body.lastAccessAt }),
      } as Response
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<TrackerGrid trackers={[manualTracker()]} summaries={[summary()]} now={NOW} />)
    fireEvent.click(screen.getByRole("link", { name: "Open MyAnonaMouse site" }))

    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      lastAccessAt: "2026-10-28",
    })
  })

  it("records the day of the click, not the day the page was rendered", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { lastAccessAt: string | null }
      return {
        ok: true,
        json: async () => manualTracker({ lastAccessAt: body.lastAccessAt }),
      } as Response
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<TrackerGrid trackers={[manualTracker()]} summaries={[summary()]} now={NOW} />)
    // The tab stayed open past midnight.
    vi.setSystemTime(new Date("2026-10-29T12:00:00.000Z"))
    fireEvent.click(screen.getByRole("link", { name: "Open MyAnonaMouse site" }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      lastAccessAt: "2026-10-29",
    })
  })

  it("records the site-link mark for a detecting adapter without a detected value", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { lastAccessAt: string | null }
      return {
        ok: true,
        json: async () => tracker({ lastAccessAt: body.lastAccessAt, lastAccessSource: "manual" }),
      } as Response
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<TrackerGrid trackers={[tracker()]} summaries={[summary()]} now={NOW} />)
    fireEvent.click(screen.getByRole("link", { name: "Open TorrentLeech site" }))

    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      lastAccessAt: "2026-10-28",
    })
  })

  it("does not record a login from the site link when the setting is off", () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    render(
      <TrackerGrid
        trackers={[manualTracker()]}
        summaries={[summary()]}
        now={NOW}
        markLoginOnSiteOpen={false}
      />
    )
    fireEvent.click(screen.getByRole("link", { name: "Open MyAnonaMouse site" }))

    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument()
  })

  it("does not record a login from the site link when the login was detected", () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    render(
      <TrackerGrid
        trackers={[tracker({ lastAccessAt: "2026-10-25", lastAccessSource: "detected" })]}
        summaries={[summary()]}
        now={NOW}
      />
    )
    fireEvent.click(screen.getByRole("link", { name: "Open TorrentLeech site" }))

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("removes the Undo affordance after ten seconds", async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as { lastAccessAt: string | null }
        return {
          ok: true,
          json: async () => manualTracker({ lastAccessAt: body.lastAccessAt }),
        } as Response
      })
    )

    render(<TrackerGrid trackers={[manualTracker()]} summaries={[summary()]} now={NOW} />)
    fireEvent.click(screen.getByRole("button", { name: "Logged in today" }))
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument()
  })
})
