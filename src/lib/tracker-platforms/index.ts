// src/lib/tracker-platforms/index.ts

// Everything under tracker-platforms is server-side. The shapes a component
// needs live in @/types/tracker-stats and the vocabulary in
// @/data/platform-types, so importing this from a client file is a mistake
// this makes fail at build time rather than at runtime.
import "server-only"
import type { Agent as HttpAgent } from "node:http"
import { registryEntryFor } from "@/data/tracker-registry"
import { AnimeBytesAdapter } from "./adapters/animebytes"
import { ApimeAdapter } from "./adapters/apime"
import { AvistazAdapter } from "./adapters/avistaz"
import { BtnAdapter } from "./adapters/btn"
import { C411Adapter } from "./adapters/c411"
import { CarptAdapter } from "./adapters/carpt"
import { CzteamAdapter } from "./adapters/czteam"
import { DigitalCoreAdapter } from "./adapters/digitalcore"
import { FileiplayAdapter } from "./adapters/fileiplay"
import { FilelistAdapter } from "./adapters/filelist"
import { GazelleAdapter } from "./adapters/gazelle"
import { GGnAdapter } from "./adapters/ggn"
import { HawkeAdapter } from "./adapters/hawke"
import { HdspaceAdapter } from "./adapters/hdspace"
import { IptorrentsAdapter } from "./adapters/iptorrents"
import { LuminanceAdapter } from "./adapters/luminance"
import { MamAdapter } from "./adapters/mam"
import { MilkieAdapter } from "./adapters/milkie"
import { MteamAdapter } from "./adapters/mteam"
import { NebulanceAdapter } from "./adapters/nebulance"
import { PortugasAdapter } from "./adapters/portugas"
import { RetrotoonAdapter } from "./adapters/retrotoon"
import { TeamhdAdapter } from "./adapters/teamhd"
import { TorrentleechAdapter } from "./adapters/torrentleech"
import { TorrentTraderAdapter } from "./adapters/torrenttrader"
import { Tr4kerAdapter } from "./adapters/tr4ker"
import { Unit3dAdapter } from "./adapters/unit3d"
import { V3xAdapter } from "./adapters/v3x"
import type { FetchOptions, TrackerAdapter } from "./contract"

const adapters: Record<string, TrackerAdapter> = {
  apime: new ApimeAdapter(),
  animebytes: new AnimeBytesAdapter(),
  avistaz: new AvistazAdapter(),
  btn: new BtnAdapter(),
  c411: new C411Adapter(),
  carpt: new CarptAdapter(),
  czteam: new CzteamAdapter(),
  digitalcore: new DigitalCoreAdapter(),
  fileiplay: new FileiplayAdapter(),
  filelist: new FilelistAdapter(),
  gazelle: new GazelleAdapter(),
  ggn: new GGnAdapter(),
  hawke: new HawkeAdapter(),
  hdspace: new HdspaceAdapter(),
  iptorrents: new IptorrentsAdapter(),
  luminance: new LuminanceAdapter(),
  mam: new MamAdapter(),
  mteam: new MteamAdapter(),
  nebulance: new NebulanceAdapter(),
  portugas: new PortugasAdapter(),
  retrotoon: new RetrotoonAdapter(),
  torrenttrader: new TorrentTraderAdapter(),
  milkie: new MilkieAdapter(),
  teamhd: new TeamhdAdapter(),
  torrentleech: new TorrentleechAdapter(),
  tr4ker: new Tr4kerAdapter(),
  v3x: new V3xAdapter(),
  unit3d: new Unit3dAdapter(),
}

export function getAdapter(platformType: string): TrackerAdapter {
  const adapter = adapters[platformType]
  if (!adapter) {
    throw new Error(`Unknown platform type: "${platformType}"`)
  }
  return adapter
}

/**
 * Resolve registry config plus caller-supplied infra options into one FetchOptions.
 * The registry entry comes from the row's slug; a row with none gets no registry
 * options and polls by its stored URL alone.
 */
export function buildFetchOptions(opts?: {
  registrySlug?: string | null
  proxyAgent?: HttpAgent
  remoteUserId?: number
}): FetchOptions {
  const fetchOptions: FetchOptions = {}
  if (opts?.proxyAgent) fetchOptions.proxyAgent = opts.proxyAgent
  if (opts?.remoteUserId) fetchOptions.remoteUserId = opts.remoteUserId

  const entry = registryEntryFor({ registrySlug: opts?.registrySlug ?? null })
  if (entry?.gazelleAuthStyle) fetchOptions.authStyle = entry.gazelleAuthStyle
  if (entry?.gazelleEnrich) fetchOptions.enrich = true
  if (entry?.unit3dAuthStyle) fetchOptions.unit3dAuthStyle = entry.unit3dAuthStyle
  if (entry?.apimeAuthStyle) fetchOptions.headerAuthStyle = entry.apimeAuthStyle
  if (entry?.apimeClassMap) fetchOptions.apimeClassMap = entry.apimeClassMap
  if (entry?.nebulanceAuthParam) fetchOptions.nebulanceAuthParam = entry.nebulanceAuthParam

  return fetchOptions
}

export type { FetchOptions, TrackerAdapter } from "./contract"
