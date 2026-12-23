// src/data/platform-types.ts

export const VALID_PLATFORM_TYPES = [
  "unit3d",
  "gazelle",
  "ggn",
  "nebulance",
  "mam",
  "avistaz",
  "digitalcore",
  "filelist",
  "custom",
  "btn",
  "iptorrents",
  "torrentleech",
  "hawke",
  "retrotoon",
  "tr4ker",
  "c411",
  "mteam",
  "portugas",
  "carpt",
  "v3x",
  "apime",
  "animebytes",
  "luminance",
  "czteam",
  "teamhd",
  "fileiplay",
  "hdspace",
  "sportscult",
  "torrenttrader",
  "milkie",
] as const
export type PlatformType = (typeof VALID_PLATFORM_TYPES)[number]

export const PLATFORM_LABELS: Record<PlatformType, string> = {
  unit3d: "Unit3D",
  gazelle: "Gazelle",
  ggn: "GazelleGames",
  nebulance: "Nebulance",
  mam: "MAM",
  avistaz: "AvistaZ",
  digitalcore: "DigitalCore",
  filelist: "FileList",
  custom: "Custom",
  btn: "BTN",
  iptorrents: "IPTorrents",
  torrentleech: "TorrentLeech",
  hawke: "Hawke",
  retrotoon: "RetroToon",
  tr4ker: "Tr4ker",
  c411: "C411",
  mteam: "M-Team",
  portugas: "Portugas",
  carpt: "CarPT",
  v3x: "V3X",
  apime: "API /me",
  animebytes: "AnimeBytes",
  luminance: "Luminance",
  czteam: "CZTeam",
  teamhd: "TeamHD",
  fileiplay: "FileIplay",
  hdspace: "HD-Space",
  sportscult: "SportsCult",
  torrenttrader: "TorrentTrader",
  milkie: "Milkie",
}

export function platformTypeLabel(type: string): string {
  return PLATFORM_LABELS[type as PlatformType] ?? type
}

export const MAM_BONUS_CAP = 99999

export const DEFAULT_API_PATHS: Record<string, string> = {
  unit3d: "/api/user",
  gazelle: "/ajax.php",
  ggn: "/api.php",
  nebulance: "/api.php",
  mam: "/jsonLoad.php",
  avistaz: "/profile",
  digitalcore: "/api/v1/status",
  filelist: "/userdetails.php",
  btn: "/",
  iptorrents: "/profile",
  torrentleech: "/profile",
  hawke: "/api/profile",
  retrotoon: "/userdetails.php",
  tr4ker: "/api/me",
  c411: "/api/user/profile",
  mteam: "/api/member/profile",
  portugas: "/",
  carpt: "/userdetails.php",
  v3x: "/auth/me",
  apime: "/api/me",
  animebytes: "/api/stats/personal",
  luminance: "/user.php",
  czteam: "/userdetails.php",
  teamhd: "/index.php",
  fileiplay: "/profile",
  hdspace: "/index.php?page=usercp",
  sportscult: "/index.php",
  torrenttrader: "/account.php",
  milkie: "/api/v1/auth",
}

/**
 * How a platform expects its credential to be presented. These live with the
 * platform vocabulary rather than with the adapters because a registry entry
 * sets them and buildFetchOptions passes them through; src/data must not need
 * to import from src/lib to describe its own rows.
 */
export type GazelleAuthStyle = "token" | "raw"
export type Unit3dAuthStyle = "bearer" | "query"
export type NebulanceAuthParam = "api_key" | "apikey"
/** How an APIME site spells the bare key in its Authorization header. */
export type HeaderAuthStyle = "raw" | "bearer"
