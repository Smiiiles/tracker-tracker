// src/components/dashboard/TodayAtAGlance.tsx

"use client"

import { H2 } from "@typography"
import { FleetActivity } from "@/components/dashboard/FleetActivity"
import { FleetHeadline } from "@/components/dashboard/FleetHeadline"
import { MoversAndShakers } from "@/components/dashboard/MoversAndShakers"
import { TrackerBreakdownBars } from "@/components/dashboard/TrackerBreakdownBars"
import { TrackerBreakdownTicker } from "@/components/dashboard/TrackerBreakdownTicker"
import { Card, Divider } from "@/components/ui"
import { formatTimeAgo } from "@/lib/formatters"
import type { GlanceDay, TodayAtAGlance as TodayAtAGlanceData } from "@/types/api"

interface TodayAtAGlanceProps {
  data: TodayAtAGlanceData
  variant?: "bars" | "ticker"
  day?: GlanceDay
}

function UpdatedAt({ iso }: { iso: string | null }) {
  if (!iso) return null
  const ago = formatTimeAgo(new Date(iso))
  return (
    <span className="timestamp" title={iso}>
      Updated {ago}
    </span>
  )
}

export function TodayAtAGlance({ data, variant = "bars", day = "today" }: TodayAtAGlanceProps) {
  // A connected client is enough to show the transfer section. With no
  // transfer today it still says so, instead of hiding the whole block.
  const hasClient = data.movers.clientCount > 0

  return (
    <Card className="w-full" data-today-at-a-glance>
      <div className="flex w-full min-w-0 flex-col gap-5">
        <p className="text-xs text-tertiary" data-fleet-period>
          {day === "today" ? "Today, since 00:00" : "Yesterday, 00:00 to 24:00"}
        </p>
        <FleetHeadline fleet={data.fleet} day={day} />

        <Divider compact />

        {/* Tracker breakdowns: upload and download side by side on lg, stacked on mobile */}
        <div className="flex items-center justify-between">
          <H2 className="uppercase tracking-wider">By Tracker</H2>
          <UpdatedAt iso={data.trackerLastUpdated} />
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-3 rounded-nm-md border border-border p-4">
            <H2 className="uppercase tracking-wider">Upload</H2>
            {variant === "bars" ? (
              <TrackerBreakdownBars trackers={data.trackers} metric="upload" day={day} />
            ) : (
              <TrackerBreakdownTicker trackers={data.trackers} />
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3 rounded-nm-md border border-border p-4">
            <H2 className="uppercase tracking-wider">Download</H2>
            {variant === "bars" ? (
              <TrackerBreakdownBars trackers={data.trackers} metric="download" day={day} />
            ) : (
              <TrackerBreakdownTicker trackers={data.trackers} />
            )}
          </div>
        </div>

        {hasClient && (
          <>
            <Divider compact />
            <div className="flex items-center justify-between gap-3">
              {data.activity.addedToday > 0 || data.activity.completedToday > 0 ? (
                <FleetActivity activity={data.activity} day={day} />
              ) : (
                <span className="text-sm font-mono text-tertiary">{`Torrent transfer ${day}`}</span>
              )}
              <UpdatedAt iso={data.clientLastUpdated} />
            </div>
            <MoversAndShakers movers={data.movers} day={day} />
          </>
        )}
      </div>
    </Card>
  )
}
