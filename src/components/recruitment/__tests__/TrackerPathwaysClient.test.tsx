import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { TrackerPathwaysClient } from "@/components/recruitment/TrackerPathwaysClient"
import { PATHWAYS_TRACKERS } from "@/data/pathways/catalog"
import { RECRUITMENT_CATALOG } from "@/data/recruitment-catalog"
import type { RecruitmentCatalog, RecruitmentRouteRecord } from "@/lib/recruitment-routes"
import { RECRUITMENT_ROUTE_FORMAT_VERSION } from "@/lib/recruitment-routes"
import { emptyRecruitmentState } from "@/lib/recruitment-state"
import type { TrackerSummary } from "@/types/api"

const fetchMock = vi.fn()

function route(
  sourceTrackerId: string,
  destinationTrackerId: string,
  overrides: Partial<RecruitmentRouteRecord> = {}
): RecruitmentRouteRecord {
  return {
    id: `tp:${sourceTrackerId}:${destinationTrackerId}`,
    sourceTrackerId,
    destinationTrackerId,
    sourceRegistrySlug: sourceTrackerId.toLowerCase(),
    destinationRegistrySlug: destinationTrackerId.toLowerCase(),
    requirements: null,
    requirementNotes: [],
    minimumDays: 0,
    availability: "open",
    availabilityRaw: "Yes",
    sourceUpdatedAt: "2026-09",
    sourceUpdatedRaw: "Sep 2026",
    ...overrides,
  }
}

const BASE_SOURCE: RecruitmentCatalog["source"] = {
  id: "fixture",
  name: "fixture",
  url: "https://example.invalid",
  license: "MIT",
  licenseUrl: "https://example.invalid/license",
  copyright: "fixture",
  version: "fixture-v1",
  snapshotUrl: "https://example.invalid/routes.json",
  accessedAt: "2026-10-26T00:00:00.000Z",
  attribution: "Fixture routes.",
}

const P38_CATALOG: RecruitmentCatalog = {
  formatVersion: RECRUITMENT_ROUTE_FORMAT_VERSION,
  source: BASE_SOURCE,
  routes: [
    route("TorrentLeech", "BroadcasTheNet", { minimumDays: 30 }),
    route("AlphaRatio", "BroadcasTheNet"),
    ...Array.from({ length: 7 }, (_, index) =>
      route("TorrentLeech", `Dest${index + 1}`, {
        requirementNotes: ["Invite forum access"],
      })
    ),
    route("AlphaRatio", "SecondDest", { requirementNotes: ["3TB upload"] }),
    route("TorrentLeech", "ClosedDest", {
      availability: "closed",
      availabilityRaw: "No",
    }),
    route("BroadcasTheNet", "Dest1", { requirementNotes: ["Elite+"] }),
    route("BroadcasTheNet", "ClosedDest", {
      availability: "closed",
      availabilityRaw: "No",
    }),
  ],
  sourceGates: [
    { trackerId: "TorrentLeech", days: 30, text: "Power User: 4 weeks" },
    { trackerId: "AlphaRatio", days: 0, text: "Sphinx: invite forum" },
    { trackerId: "BroadcasTheNet", days: 90, text: "Elite: 6 months, ratio>=2" },
  ],
  overrides: [],
}

const ROUTE_CATALOG: RecruitmentCatalog = {
  ...P38_CATALOG,
  routes: [
    route("AlphaRatio", "BroadcasTheNet", { minimumDays: 5 }),
    route("TorrentLeech", "BroadcasTheNet", { minimumDays: 0 }),
    route("AlphaRatio", "Mid", { minimumDays: 0 }),
    route("Mid", "BroadcasTheNet", { minimumDays: 2 }),
    route("AlphaRatio", "Mid2", { minimumDays: 0 }),
    route("Mid2", "Third", { minimumDays: 0 }),
    route("Third", "BroadcasTheNet", { minimumDays: 1 }),
  ],
  sourceGates: [{ trackerId: "BroadcasTheNet", days: 90, text: "Elite: 6 months" }],
}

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
    lastPolledAt: "2026-10-26T10:00:00.000Z",
    lastError: null,
    lastErrorAt: null,
    consecutiveFailures: 0,
    pausedAt: null,
    userPausedAt: null,
    color: "#123456",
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
      ratio: 2.5,
      ratioIsInfinite: false,
      uploadedBytes: "1000000000",
      downloadedBytes: "400000000",
      bufferBytes: "600000000",
      seedingCount: 3,
      leechingCount: 0,
      requiredRatio: 1,
      warned: false,
      freeleechTokens: 0,
      hitAndRuns: 0,
      seedbonus: 100,
      shareScore: null,
      username: "owner",
      group: "Power User",
    },
    ...overrides,
  }
}

const recentJoin = new Date(Date.now() - 5 * 86_400_000).toISOString()

function stateFor(desiredTrackerSlug: string | null) {
  return { ...emptyRecruitmentState(), desiredTrackerSlug }
}

async function openToTab(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("tab", { name: "To a tracker" }))
}

const bothTrackers = [
  tracker({ id: 1, name: "TorrentLeech", joinedAt: recentJoin }),
  tracker({ id: 2, name: "AlphaRatio", registrySlug: "alpharatio" }),
]

beforeEach(() => {
  window.localStorage.removeItem("tracker-tracker:pathways-tab")
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
  fetchMock.mockImplementation(async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "PUT") {
      const body = JSON.parse(String(init.body)) as { state: unknown }
      return { ok: true, status: 200, json: async () => ({ state: body.state }) }
    }
    return { ok: true, status: 200, json: async () => ({}) }
  })
})

describe("TrackerPathwaysClient", () => {
  it("switches between the two tabs and remembers the last one", async () => {
    const user = userEvent.setup()
    const { unmount } = render(
      <TrackerPathwaysClient
        trackers={[tracker()]}
        initialState={stateFor(null)}
        catalog={P38_CATALOG}
      />
    )

    const fromTab = screen.getByRole("tab", { name: "From my trackers" })
    const toTab = screen.getByRole("tab", { name: "To a tracker" })
    expect(fromTab).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("heading", { name: "Where your trackers can take you" })).toBeVisible()
    expect(screen.queryByRole("combobox", { name: "Search trackerpathways" })).toBeNull()

    await user.click(toTab)

    expect(toTab).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("button", { name: "Choose a tracker" })).toBeVisible()
    expect(screen.queryByRole("heading", { name: "Where your trackers can take you" })).toBeNull()
    expect(window.localStorage.getItem("tracker-tracker:pathways-tab")).toBe("to")

    unmount()
    render(
      <TrackerPathwaysClient
        trackers={[tracker()]}
        initialState={stateFor(null)}
        catalog={P38_CATALOG}
      />
    )
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "To a tracker" })).toHaveAttribute(
        "aria-selected",
        "true"
      )
    )
  })

  it("keeps pathways copy free of middle-dot separators in both tabs", async () => {
    const user = userEvent.setup()
    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={stateFor("BroadcasTheNet")}
        catalog={P38_CATALOG}
      />
    )
    const page = container.querySelector("[data-pathways-page]") as HTMLElement

    await user.click(screen.getByRole("tab", { name: "From my trackers" }))
    expect(page).not.toHaveTextContent("·")
    expect(page).toHaveTextContent("Invites open now")

    await openToTab(user)
    expect(page).not.toHaveTextContent("·")
  })

  it("uses the Tracker pathways name and the dashboard header row", async () => {
    const user = userEvent.setup()
    render(
      <TrackerPathwaysClient
        trackers={[tracker()]}
        initialState={stateFor(null)}
        catalog={P38_CATALOG}
      />
    )
    await openToTab(user)
    expect(screen.getByRole("heading", { name: "Tracker pathways" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "From my trackers" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "To a tracker" })).toBeInTheDocument()
    expect(screen.queryByText(/Your trackers \(/)).not.toBeInTheDocument()
  })

  it("groups destinations into one card per owned tracker with first 6 and +N more", async () => {
    const user = userEvent.setup()
    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={stateFor(null)}
        catalog={P38_CATALOG}
      />
    )

    const cards = [...container.querySelectorAll("[data-owned-card]")]
    expect(cards.map((card) => card.getAttribute("data-owned-card"))).toEqual([
      "AlphaRatio",
      "TorrentLeech",
    ])

    const alpha = container.querySelector('[data-owned-card="AlphaRatio"]') as HTMLElement
    expect(alpha.querySelectorAll("[data-destination-row]")).toHaveLength(2)
    expect(within(alpha).getByRole("columnheader", { name: "Destination" })).toBeInTheDocument()
    expect(within(alpha).getByRole("columnheader", { name: "Requirement" })).toBeInTheDocument()
    expect(within(alpha).getByRole("columnheader", { name: "Status" })).toBeInTheDocument()
    expect(alpha).toHaveTextContent("Invites open now")

    const tl = container.querySelector('[data-owned-card="TorrentLeech"]') as HTMLElement
    expect(tl.querySelectorAll("[data-destination-row]")).toHaveLength(6)
    expect(tl).toHaveTextContent("Invites open in")
    expect(tl).toHaveTextContent("25 days")

    await user.click(within(tl).getByRole("button", { name: "+2 more" }))
    expect(tl.querySelectorAll("[data-destination-row]")).toHaveLength(8)
    expect(tl.querySelector('[data-destination-row="ClosedDest"]')).toBeNull()

    await user.click(within(tl).getByRole("button", { name: "Show 1 closed" }))
    expect(tl.querySelectorAll("[data-destination-row]")).toHaveLength(9)
    const closed = tl.querySelector('[data-destination-row="ClosedDest"]')
    expect(closed).toHaveAttribute("data-closed", "true")
    expect(closed).toHaveTextContent("Closed")
  })

  it("keeps a long requirement to one truncated line with the full text in a tooltip", () => {
    const longRequirement =
      "Super User: two months, ratio at least 0.70, uploaded at least 5 TiB, plus a working invite forum account"
    const catalog: RecruitmentCatalog = {
      ...P38_CATALOG,
      routes: P38_CATALOG.routes.map((item) =>
        item.sourceTrackerId === "AlphaRatio" && item.destinationTrackerId === "SecondDest"
          ? { ...item, requirementNotes: [longRequirement] }
          : item
      ),
    }
    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={stateFor(null)}
        catalog={catalog}
      />
    )
    const row = container.querySelector('[data-destination-row="SecondDest"]') as HTMLElement
    const requirement = row.querySelector("td:nth-child(2) [title]") as HTMLElement

    expect(requirement).toHaveClass("truncate")
    expect(requirement).toHaveAttribute("title", longRequirement)
    expect(requirement).toHaveTextContent(longRequirement)
  })

  it("shows a card-wide invite class once in the header, not on every destination", () => {
    const { container } = render(
      <TrackerPathwaysClient
        trackers={[
          tracker({
            name: "Yu-Scene",
            registrySlug: "yuscene",
            latestStats: { group: "PowerUser" } as TrackerSummary["latestStats"],
          }),
        ]}
        initialState={stateFor(null)}
        catalog={RECRUITMENT_CATALOG}
      />
    )

    const card = container.querySelector('[data-owned-card="YuScene"]') as HTMLElement
    expect(card).toHaveTextContent("Yu-Scene")
    expect(card).toHaveTextContent("Invites from Super User")
    expect(card).toHaveTextContent("you are PowerUser")
    expect(card.querySelectorAll("[data-class-gate]")).toHaveLength(0)
  })

  it("lists owned destinations only as an already-a-member line", () => {
    const { container } = render(
      <TrackerPathwaysClient
        trackers={[
          tracker({ name: "Yu-Scene", registrySlug: "yuscene" }),
          tracker({ id: 2, name: "seedpool", registrySlug: "seedpool" }),
        ]}
        initialState={stateFor(null)}
        catalog={RECRUITMENT_CATALOG}
      />
    )

    const line = container.querySelector("[data-already-member]")
    expect(line).toHaveTextContent("Already a member:")
    expect(line).toHaveTextContent("Yu-Scene")
    expect(line).toHaveTextContent("seedpool")
    for (const card of container.querySelectorAll("[data-owned-card]")) {
      expect(card.querySelector('[data-destination-row="YuScene"]')).toBeNull()
      expect(card.querySelector('[data-destination-row="seedpool"]')).toBeNull()
    }
  })

  it("opens a target profile with invite class, invited-from and can-invite-to", async () => {
    const user = userEvent.setup()
    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={stateFor("BroadcasTheNet")}
        catalog={P38_CATALOG}
      />
    )
    await openToTab(user)

    const profile = container.querySelector('[data-target-profile="BroadcasTheNet"]') as HTMLElement
    expect(profile).toBeInTheDocument()
    expect(profile).toHaveTextContent("Elite: 6 months, ratio>=2")
    expect(profile).toHaveTextContent("Open")
    expect(profile).toHaveTextContent("Checked Sep 2026")

    const invitedFrom = within(profile).getByText("Invited from").closest("section") as HTMLElement
    expect(within(invitedFrom).getByText("AlphaRatio")).toBeInTheDocument()
    expect(within(invitedFrom).getByText("TorrentLeech")).toBeInTheDocument()

    const canInviteTo = within(profile).getByText("Can invite to").closest("section") as HTMLElement
    expect(within(canInviteTo).getByText("Dest1")).toBeInTheDocument()
    expect(
      canInviteTo.querySelector('[data-profile-route="tp:BroadcasTheNet:ClosedDest"]')
    ).toBeNull()
    await user.click(within(canInviteTo).getByRole("button", { name: "Show 1 closed" }))
    expect(
      canInviteTo.querySelector('[data-profile-route="tp:BroadcasTheNet:ClosedDest"]')
    ).toHaveAttribute("data-closed", "true")
  })

  it("lists every route, sorts by fewest hops, and applies both filters", async () => {
    const user = userEvent.setup()
    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={stateFor("BroadcasTheNet")}
        catalog={ROUTE_CATALOG}
      />
    )
    await openToTab(user)
    expect(container.querySelector("[data-route-controls]")).not.toBeNull()

    let rows = [...container.querySelectorAll("[data-route-choice]")]
    expect(rows).toHaveLength(4)
    expect(rows[0]).toHaveAttribute("data-route-choice", "tp:AlphaRatio:BroadcasTheNet")
    expect(rows[0]).toHaveAttribute("data-fastest", "true")
    expect(rows[0]).toHaveTextContent("Fastest")
    expect(rows[0].querySelector("[data-fastest-label]")).not.toBeNull()
    await user.hover(within(rows[0] as HTMLElement).getByRole("button", { name: "Pin route" }))
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Pin this route")
    expect(rows[1]).toHaveAttribute("data-route-choice", "tp:TorrentLeech:BroadcasTheNet")
    expect(rows[2]).toHaveAttribute(
      "data-route-choice",
      "tp:AlphaRatio:Mid2>tp:Mid2:Third>tp:Third:BroadcasTheNet"
    )
    expect(rows[3]).toHaveAttribute("data-route-choice", "tp:AlphaRatio:Mid>tp:Mid:BroadcasTheNet")

    await user.click(screen.getByRole("button", { name: "Fewest hops" }))
    rows = [...container.querySelectorAll("[data-route-choice]")]
    expect(rows[0]).toHaveAttribute("data-route-choice", "tp:AlphaRatio:BroadcasTheNet")
    expect(rows[1]).toHaveAttribute("data-route-choice", "tp:TorrentLeech:BroadcasTheNet")
    expect(rows[2]).toHaveAttribute("data-route-choice", "tp:AlphaRatio:Mid>tp:Mid:BroadcasTheNet")
    expect(rows[3]).toHaveAttribute(
      "data-route-choice",
      "tp:AlphaRatio:Mid2>tp:Mid2:Third>tp:Third:BroadcasTheNet"
    )

    await user.click(screen.getByRole("button", { name: "1" }))
    rows = [...container.querySelectorAll("[data-route-choice]")]
    expect(rows).toHaveLength(2)

    await user.click(screen.getByRole("button", { name: "3" }))
    rows = [...container.querySelectorAll("[data-route-choice]")]
    expect(rows).toHaveLength(4)

    await user.click(screen.getByRole("button", { name: "Start from" }))
    await user.click(screen.getByRole("option", { name: "TorrentLeech" }))
    rows = [...container.querySelectorAll("[data-route-choice]")]
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveAttribute("data-route-choice", "tp:TorrentLeech:BroadcasTheNet")
  })

  it("groups routes that share their last hops under one header", async () => {
    const user = userEvent.setup()
    const groupedCatalog: RecruitmentCatalog = {
      ...ROUTE_CATALOG,
      routes: [
        ...ROUTE_CATALOG.routes,
        route("TorrentLeech", "Mid", { minimumDays: 1 }),
        route("Mid", "BroadcasTheNet", { minimumDays: 2 }),
      ],
    }
    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={stateFor("BroadcasTheNet")}
        catalog={groupedCatalog}
      />
    )
    await openToTab(user)

    const headers = [...container.querySelectorAll("[data-route-group-header]")].map(
      (header) => header.textContent
    )
    expect(headers).toContain("via Mid → BroadcasTheNet")
    const group = [...container.querySelectorAll("[data-route-group]")].find((candidate) =>
      candidate.querySelector("[data-route-group-header]")?.textContent?.includes("via Mid")
    ) as HTMLElement
    expect(group.querySelectorAll("[data-route-choice]").length).toBeGreaterThanOrEqual(2)
  })

  it("shows the first 10 routes and then Show all", async () => {
    const user = userEvent.setup()
    const manyRoutes: RecruitmentCatalog = {
      ...P38_CATALOG,
      routes: Array.from({ length: 12 }, (_, index) => {
        const middle = `Mid${index}`
        return [route("AlphaRatio", middle), route(middle, "BroadcasTheNet")]
      }).flat(),
      sourceGates: [],
    }
    const { container } = render(
      <TrackerPathwaysClient
        trackers={[tracker({ registrySlug: "alpharatio", name: "AlphaRatio" })]}
        initialState={stateFor("BroadcasTheNet")}
        catalog={manyRoutes}
      />
    )
    await openToTab(user)
    let rows = [...container.querySelectorAll("[data-route-choice]")]
    expect(rows).toHaveLength(10)
    await user.click(screen.getByRole("button", { name: "Show all (12)" }))
    rows = [...container.querySelectorAll("[data-route-choice]")]
    expect(rows).toHaveLength(12)
    expect(screen.getByRole("button", { name: "Show first 10" })).toBeInTheDocument()
  })

  it("explains unverified route requirements from an info icon", async () => {
    const user = userEvent.setup()
    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={stateFor("BroadcasTheNet")}
        catalog={P38_CATALOG}
      />
    )
    await openToTab(user)

    const row = container.querySelector(
      '[data-route-choice][data-needs-checking="true"]'
    ) as HTMLElement
    const info = within(row).getByRole("button", { name: "Needs checking" })
    expect(row).not.toHaveTextContent("Needs checking")
    await user.hover(info)

    const tooltip = await screen.findByRole("tooltip")
    expect(tooltip).toHaveTextContent("Unverified on this route:")
    expect(tooltip).toHaveTextContent("Check the tracker before applying.")
  })

  it("keeps the pinned route first and shows the fastest row highlight", async () => {
    const user = userEvent.setup()
    const first = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={stateFor("BroadcasTheNet")}
        catalog={ROUTE_CATALOG}
      />
    )
    await openToTab(user)
    const pinnedKey = "tp:AlphaRatio:Mid2>tp:Mid2:Third>tp:Third:BroadcasTheNet"
    const pinnedRow = first.container.querySelector(
      `[data-route-choice="${pinnedKey}"]`
    ) as HTMLElement
    expect(pinnedRow).not.toBeNull()
    await user.click(within(pinnedRow).getByRole("button", { name: "Pin route" }))

    await waitFor(() => {
      const put = fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").at(-1)
      expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({
        state: { pinnedRoutes: { BroadcasTheNet: pinnedKey } },
      })
    })
    const put = fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").at(-1)
    const savedState = JSON.parse(String(put?.[1]?.body)).state
    first.unmount()

    const second = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={savedState}
        catalog={ROUTE_CATALOG}
      />
    )
    await openToTab(user)
    const remountedRows = [...second.container.querySelectorAll("[data-route-choice]")]
    expect(remountedRows[0]).toHaveAttribute("data-route-choice", pinnedKey)
    expect(remountedRows[0]).toHaveAttribute("data-pinned", "true")
    expect(remountedRows[1]).toHaveAttribute("data-fastest", "true")
    expect(remountedRows[1]).toHaveTextContent("Fastest")
  })

  it("keeps a pinned target in the tree after switching through the picker", async () => {
    const user = userEvent.setup()
    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={stateFor("BroadcasTheNet")}
        catalog={ROUTE_CATALOG}
      />
    )
    await openToTab(user)
    const pinnedKey = "tp:AlphaRatio:Mid2>tp:Mid2:Third>tp:Third:BroadcasTheNet"
    const pinnedRow = container.querySelector(`[data-route-choice="${pinnedKey}"]`) as HTMLElement
    await user.click(within(pinnedRow).getByRole("button", { name: "Pin route" }))
    await waitFor(() => {
      const put = fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").at(-1)
      expect(JSON.parse(String(put?.[1]?.body)).state.pinnedRoutes.BroadcasTheNet).toBe(pinnedKey)
    })

    await user.click(screen.getByRole("button", { name: "Choose a tracker" }))
    await user.type(screen.getByRole("combobox", { name: "Search trackerpathways" }), "Aither")
    await user.click(screen.getByRole("option", { name: "Aither" }))

    expect(screen.queryByText("Other targets")).toBeNull()
    expect(container.querySelector('[data-pinned-route="BroadcasTheNet"]')).not.toBeNull()
  })

  it("shows the no-route profile and the trackerpathways link", async () => {
    const user = userEvent.setup()
    const target = PATHWAYS_TRACKERS.find((item) => item.name === "Aither")
    expect(target).toBeDefined()
    render(
      <TrackerPathwaysClient
        trackers={[tracker()]}
        initialState={stateFor(target?.id ?? null)}
        catalog={P38_CATALOG}
      />
    )
    await openToTab(user)
    expect(
      screen.getByText(
        "Nobody in the data invites to Aither. It may recruit through open signups or interviews."
      )
    ).toBeInTheDocument()
    expect(screen.getByText("No invite routes in the data.")).toBeInTheDocument()
    expect(
      screen.getByRole("link", {
        name: "Tracker missing? It isn't in the trackerpathways data yet.",
      })
    ).toHaveAttribute("href", "https://github.com/handokota/trackerpathways")
  })

  it("marks an owned tracker missing from trackerpathways data", () => {
    render(
      <TrackerPathwaysClient
        trackers={[
          tracker({
            registrySlug: "not-in-pathways",
            name: "Mystery Tracker",
          }),
        ]}
        initialState={stateFor(null)}
        catalog={P38_CATALOG}
      />
    )
    expect(screen.getByText(/Not in trackerpathways data: Mystery Tracker\./)).toBeInTheDocument()
    expect(
      screen.getByText("No invite routes from your trackers in the data yet.")
    ).toBeInTheDocument()
  })

  it("saves the chosen target and replaces the picker label", async () => {
    const user = userEvent.setup()
    render(
      <TrackerPathwaysClient
        trackers={[tracker()]}
        initialState={stateFor("BroadcasTheNet")}
        catalog={P38_CATALOG}
      />
    )

    await user.click(screen.getByRole("button", { name: "Choose a tracker" }))
    await user.type(screen.getByRole("combobox", { name: "Search trackerpathways" }), "Aither")
    await user.click(screen.getByRole("option", { name: "Aither" }))

    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT")
      expect(put).toBeDefined()
      expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({
        state: { desiredTrackerSlug: "Aither" },
      })
    })

    const picker = screen.getByRole("button", { name: "Choose a tracker" })
    expect(within(picker).getByText("Aither")).toBeInTheDocument()
    expect(screen.queryByText("Other targets")).toBeNull()
  })

  it("compares a named gate class with the current class", () => {
    const classGateCatalog: RecruitmentCatalog = {
      ...P38_CATALOG,
      routes: [
        route("TorrentLeech", "BroadcasTheNet", {
          minimumDays: 30,
          requirementNotes: ["Power User+: 4 weeks"],
        }),
      ],
      sourceGates: [{ trackerId: "TorrentLeech", days: 30, text: "Power User+: 4 weeks" }],
    }

    const met = render(
      <TrackerPathwaysClient
        trackers={[tracker()]}
        initialState={stateFor("BroadcasTheNet")}
        catalog={classGateCatalog}
      />
    )
    expect(met.container.querySelector('[data-class-gate="met"]')).not.toBeNull()
    expect(met.container).toHaveTextContent("Power User reached")
    met.unmount()

    const current = tracker().latestStats
    const notYet = render(
      <TrackerPathwaysClient
        trackers={[
          tracker({
            latestStats: current ? { ...current, group: "Registered" } : null,
          }),
        ]}
        initialState={stateFor("BroadcasTheNet")}
        catalog={classGateCatalog}
      />
    )
    expect(notYet.container.querySelector('[data-class-gate="not-yet"]')).not.toBeNull()
    expect(notYet.container).toHaveTextContent("Needs Power User+")
  })

  it("shows waits, pin markers, and unlock counts on tree nodes", () => {
    const treeCatalog: RecruitmentCatalog = {
      ...P38_CATALOG,
      routes: [
        route("AlphaRatio", "Mid", { minimumDays: 1 }),
        route("Mid", "BroadcasTheNet", { minimumDays: 2 }),
        route("Mid", "Aither", { minimumDays: 4 }),
      ],
      sourceGates: [],
    }

    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={{
          ...stateFor("BroadcasTheNet"),
          pinnedRoutes: {
            BroadcasTheNet: "tp:AlphaRatio:Mid>tp:Mid:BroadcasTheNet",
            Aither: "tp:AlphaRatio:Mid>tp:Mid:Aither",
          },
        }}
        catalog={treeCatalog}
      />
    )

    expect(container.querySelectorAll("[data-pinned-tree]")).toHaveLength(1)

    const mid = container.querySelector('[data-tree-node="Mid"]') as HTMLElement
    expect(mid.querySelector("[data-node-wait]")).toHaveTextContent("Ready now")
    expect(mid).toHaveTextContent("unlocks 2 of your targets")

    const broad = container.querySelector('[data-pinned-route="BroadcasTheNet"]') as HTMLElement
    expect(broad.querySelector("[data-pin-marker]")).not.toBeNull()
    expect(broad.querySelector("[data-node-wait]")).toHaveTextContent("2 days left")
    expect(broad).not.toHaveTextContent("unlocks")

    const aither = container.querySelector('[data-pinned-route="Aither"]') as HTMLElement
    expect(aither.querySelector("[data-pin-marker]")).not.toBeNull()
    expect(aither.querySelector("[data-node-wait]")).toHaveTextContent("4 days left")
  })

  it("shows the soonest next step above the trees", () => {
    const youngAlpha = tracker({
      id: 2,
      name: "AlphaRatio",
      registrySlug: "alpharatio",
      joinedAt: recentJoin,
    })
    const treeCatalog: RecruitmentCatalog = {
      ...P38_CATALOG,
      routes: [
        route("AlphaRatio", "Mid", { minimumDays: 10 }),
        route("Mid", "BroadcasTheNet", { minimumDays: 2 }),
        route("Mid", "Aither", { minimumDays: 4 }),
      ],
      sourceGates: [],
    }

    const { container } = render(
      <TrackerPathwaysClient
        trackers={[tracker(), youngAlpha]}
        initialState={{
          ...stateFor("BroadcasTheNet"),
          pinnedRoutes: {
            BroadcasTheNet: "tp:AlphaRatio:Mid>tp:Mid:BroadcasTheNet",
            Aither: "tp:AlphaRatio:Mid>tp:Mid:Aither",
          },
        }}
        catalog={treeCatalog}
      />
    )

    expect(container.querySelector("[data-next-step]")).toHaveTextContent(
      "Next step: Mid from AlphaRatio in 5 days"
    )
  })

  it("unpins from the tree with a hover-revealed icon button", async () => {
    const user = userEvent.setup()
    const treeCatalog: RecruitmentCatalog = {
      ...P38_CATALOG,
      routes: [route("AlphaRatio", "BroadcasTheNet", { minimumDays: 2 })],
      sourceGates: [],
    }

    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={{
          ...stateFor("BroadcasTheNet"),
          pinnedRoutes: {
            BroadcasTheNet: "tp:AlphaRatio:BroadcasTheNet",
          },
        }}
        catalog={treeCatalog}
      />
    )

    const row = container.querySelector('[data-pinned-route="BroadcasTheNet"]') as HTMLElement
    const button = within(row).getByRole("button", {
      name: "Unpin route to BroadcasTheNet",
    })
    // Always visible on phones, revealed on hover or keyboard focus on desktop.
    expect(button.parentElement?.className).toContain("opacity-100")
    expect(button.parentElement?.className).toContain("sm:opacity-0")
    expect(button.parentElement?.className).toContain("sm:group-hover:opacity-100")

    await user.hover(button)
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Unpin route to BroadcasTheNet")

    await user.click(button)
    await waitFor(() => {
      const put = fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").at(-1)
      expect(JSON.parse(String(put?.[1]?.body)).state.pinnedRoutes).toEqual({})
    })
    await waitFor(() => {
      expect(container.querySelector('[data-pinned-route="BroadcasTheNet"]')).toBeNull()
    })
  })

  it("indents branches less on phones and keeps them wrappable", () => {
    const treeCatalog: RecruitmentCatalog = {
      ...P38_CATALOG,
      routes: [
        route("AlphaRatio", "Mid", { minimumDays: 1 }),
        route("Mid", "BroadcasTheNet", { minimumDays: 2 }),
      ],
      sourceGates: [],
    }

    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={{
          ...stateFor("BroadcasTheNet"),
          pinnedRoutes: {
            BroadcasTheNet: "tp:AlphaRatio:Mid>tp:Mid:BroadcasTheNet",
          },
        }}
        catalog={treeCatalog}
      />
    )

    const mid = container.querySelector('[data-tree-node="Mid"]') as HTMLElement
    const branch = mid.querySelector("ul") as HTMLElement
    expect(branch.className).toContain("ml-1.5")
    expect(branch.className).toContain("pl-2")
    expect(branch.className).toContain("sm:ml-3")
    expect(branch.className).toContain("sm:pl-4")
    expect(branch.className).toContain("min-w-0")
  })

  it("keeps pins per target when switching targets and lists them at the top", async () => {
    const user = userEvent.setup()
    const pinCatalog: RecruitmentCatalog = {
      ...P38_CATALOG,
      routes: [
        ...P38_CATALOG.routes,
        route("TorrentLeech", "Aither", { minimumDays: 10 }),
        route("AlphaRatio", "Aither", { minimumDays: 0 }),
      ],
    }

    const { container } = render(
      <TrackerPathwaysClient
        trackers={bothTrackers}
        initialState={stateFor("BroadcasTheNet")}
        catalog={pinCatalog}
      />
    )

    await openToTab(user)
    const pinnedHeading = screen.getByRole("heading", { name: "My pinned routes" })
    expect(pinnedHeading).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "From my trackers" })).toBeInTheDocument()

    await user.click(screen.getAllByRole("button", { name: "Pin route" })[0])
    await waitFor(() => {
      expect(container.querySelector('[data-pinned-route="BroadcasTheNet"]')).not.toBeNull()
    })

    await user.click(screen.getByRole("button", { name: "Choose a tracker" }))
    await user.type(screen.getByRole("combobox", { name: "Search trackerpathways" }), "Aither")
    await user.click(screen.getByRole("option", { name: "Aither" }))
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Get to a tracker" })).toBeInTheDocument()
      expect(container.querySelector("[data-route-choice]")).not.toBeNull()
    })

    await user.click(screen.getAllByRole("button", { name: "Pin route" })[0])
    await waitFor(() => {
      expect(container.querySelector('[data-pinned-route="Aither"]')).not.toBeNull()
    })
    expect(container.querySelector('[data-pinned-route="BroadcasTheNet"]')).not.toBeNull()

    await user.click(screen.getByRole("button", { name: "Choose a tracker" }))
    await user.type(
      screen.getByRole("combobox", { name: "Search trackerpathways" }),
      "BroadcasTheNet"
    )
    await user.click(screen.getByRole("option", { name: "BroadcasTheNet" }))
    await waitFor(() => {
      const firstChoice = container.querySelector("[data-route-choice]") as HTMLElement
      expect(firstChoice).toHaveAttribute("data-pinned", "true")
    })

    for (const target of ["Aither", "BroadcasTheNet"]) {
      const row = container.querySelector(`[data-pinned-route="${target}"]`) as HTMLElement
      expect(row).not.toBeNull()
      expect(row.querySelector("[data-pinned-route-summary]")).toHaveTextContent(
        /(Ready now|Wait unknown|days? left)/
      )
    }
    expect(container.querySelectorAll("[data-pinned-tree]").length).toBeGreaterThanOrEqual(1)
  })

  it("lists owned trackers whose account age is missing", async () => {
    const user = userEvent.setup()
    const { container } = render(
      <TrackerPathwaysClient
        trackers={[
          tracker({ id: 1, name: "TorrentLeech", joinedAt: "2026-01-01" }),
          tracker({ id: 2, name: "Zenith", registrySlug: "zenith", joinedAt: null }),
        ]}
        initialState={stateFor("BroadcasTheNet")}
        catalog={P38_CATALOG}
      />
    )
    await user.click(screen.getByRole("tab", { name: "From my trackers" }))

    const note = container.querySelector("[data-missing-account-age]")
    expect(note).not.toBeNull()
    expect(note).toHaveTextContent("Zenith")
    expect(note).not.toHaveTextContent("TorrentLeech")
  })
})
