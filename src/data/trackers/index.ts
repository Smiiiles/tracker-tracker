// src/data/trackers/index.ts

import type { TrackerRegistryEntry } from "@/data/tracker-registry"

export * from "./720pier"
export * from "./abtorrents"
export * from "./aither"
export * from "./alpharatio"
export * from "./animebytes"
export * from "./animez"
export * from "./anthelion"
export * from "./asiancinema"
export * from "./avistaz"
export * from "./beyondhd"
export * from "./bibliotik"
export * from "./bitporn"
export * from "./blutopia"
export * from "./broadcasthenet"
export * from "./c411"
export * from "./carpt"
export * from "./cathoderaytube"
export * from "./cinemageddon"
export * from "./cinemaz"
export * from "./concertos"
export * from "./czteam"
export * from "./darkpeers"
export * from "./digitalcore"
export * from "./dreadvault"
export * from "./empornium"
export * from "./executeorder66"
export * from "./exoticaz"
export * from "./fearnopeer"
export * from "./fileiplay"
export * from "./filelist"
export * from "./gazellegames"
export * from "./greatposterwall"
export * from "./hawkeuno"
export * from "./hdbits"
export * from "./hdspace"
export * from "./hdtorrents"
export * from "./ilovetorzz"
export * from "./infinityhd"
export * from "./iptorrents"
export * from "./latteam"
export * from "./lst"
export * from "./luminarr"
export * from "./milkie"
export * from "./morethantv"
export * from "./mteam"
export * from "./myanonamouse"
export * from "./nebulance"
export * from "./nordicq"
export * from "./oldtoons"
export * from "./onlyencodes"
export * from "./orpheus"
export * from "./passthepopcorn"
export * from "./phoenixproject"
export * from "./portugas"
export * from "./privatehd"
export * from "./racing4everyone"
export * from "./rastastugan"
export * from "./redacted"
export * from "./reelflix"
export * from "./retroflix"
export * from "./retromoviesclub"
export * from "./retrotoon"
export * from "./rockethd"
export * from "./secretcinema"
export * from "./seedcore"
export * from "./seedpool"
export * from "./skipthecommercials"
export * from "./speedapp"
export * from "./sportscult"
export * from "./teamhd"
export * from "./torrentleech"
export * from "./tr4ker"
export * from "./tvvault"
export * from "./uhdbits"
export * from "./uploadcx"
export * from "./v3x"
export * from "./yuscene"
export * from "./zenith"
export * from "./zerodayfiles"

import { pier720 } from "./720pier"
import { abtorrents } from "./abtorrents"
import { aither } from "./aither"
import { alpharatio } from "./alpharatio"
import { animebytes } from "./animebytes"
import { animez } from "./animez"
import { anthelion } from "./anthelion"
import { asiancinema } from "./asiancinema"
import { avistaz } from "./avistaz"
import { beyondhd } from "./beyondhd"
import { bibliotik } from "./bibliotik"
import { bitporn } from "./bitporn"
import { blutopia } from "./blutopia"
import { broadcasthenet } from "./broadcasthenet"
import { c411 } from "./c411"
import { carpt } from "./carpt"
import { cathoderaytube } from "./cathoderaytube"
import { cinemageddon } from "./cinemageddon"
import { cinemaz } from "./cinemaz"
import { concertos } from "./concertos"
import { czteam } from "./czteam"
import { darkpeers } from "./darkpeers"
import { digitalcore } from "./digitalcore"
import { dreadvault } from "./dreadvault"
import { empornium } from "./empornium"
import { executeorder66 } from "./executeorder66"
import { exoticaz } from "./exoticaz"
import { fearnopeer } from "./fearnopeer"
import { fileiplay } from "./fileiplay"
import { filelist } from "./filelist"
import { gazellegames } from "./gazellegames"
import { greatposterwall } from "./greatposterwall"
import { hawkeuno } from "./hawkeuno"
import { hdbits } from "./hdbits"
import { hdspace } from "./hdspace"
import { hdtorrents } from "./hdtorrents"
import { ilovetorzz } from "./ilovetorzz"
import { infinityhd } from "./infinityhd"
import { iptorrents } from "./iptorrents"
import { latteam } from "./latteam"
import { lst } from "./lst"
import { luminarr } from "./luminarr"
import { milkie } from "./milkie"
import { morethantv } from "./morethantv"
import { mteam } from "./mteam"
import { myanonamouse } from "./myanonamouse"
import { nebulance } from "./nebulance"
import { nordicq } from "./nordicq"
import { oldtoons } from "./oldtoons"
import { onlyencodes } from "./onlyencodes"
import { orpheus } from "./orpheus"
import { passthepopcorn } from "./passthepopcorn"
import { phoenixproject } from "./phoenixproject"
import { portugas } from "./portugas"
import { privatehd } from "./privatehd"
import { racing4everyone } from "./racing4everyone"
import { rastastugan } from "./rastastugan"
import { redacted } from "./redacted"
import { reelflix } from "./reelflix"
import { retroflix } from "./retroflix"
import { retromoviesclub } from "./retromoviesclub"
import { retrotoon } from "./retrotoon"
import { rockethd } from "./rockethd"
import { secretcinema } from "./secretcinema"
import { seedcore } from "./seedcore"
import { seedpool } from "./seedpool"
import { skipthecommercials } from "./skipthecommercials"
import { speedapp } from "./speedapp"
import { sportscult } from "./sportscult"
import { teamhd } from "./teamhd"
import { torrentleech } from "./torrentleech"
import { tr4ker } from "./tr4ker"
import { tvvault } from "./tvvault"
import { uhdbits } from "./uhdbits"
import { uploadcx } from "./uploadcx"
import { v3x } from "./v3x"
import { yuscene } from "./yuscene"
import { zenith } from "./zenith"
import { zerodayfiles } from "./zerodayfiles"

export const ALL_TRACKERS: TrackerRegistryEntry[] = [
  pier720,
  abtorrents,
  aither,
  asiancinema,
  alpharatio,
  animebytes,
  animez,
  anthelion,
  avistaz,
  beyondhd,
  bibliotik,
  bitporn,
  blutopia,
  broadcasthenet,
  c411,
  cathoderaytube,
  cinemageddon,
  carpt,
  cinemaz,
  concertos,
  czteam,
  darkpeers,
  digitalcore,
  dreadvault,
  empornium,
  exoticaz,
  fearnopeer,
  fileiplay,
  filelist,
  gazellegames,
  greatposterwall,
  hawkeuno,
  hdbits,
  hdspace,
  hdtorrents,
  infinityhd,
  iptorrents,
  latteam,
  lst,
  luminarr,
  morethantv,
  mteam,
  myanonamouse,
  nebulance,
  nordicq,
  oldtoons,
  onlyencodes,
  orpheus,
  passthepopcorn,
  phoenixproject,
  portugas,
  privatehd,
  racing4everyone,
  rastastugan,
  redacted,
  reelflix,
  retroflix,
  retromoviesclub,
  retrotoon,
  rockethd,
  secretcinema,
  seedcore,
  seedpool,
  skipthecommercials,
  speedapp,
  sportscult,
  teamhd,
  torrentleech,
  tr4ker,
  tvvault,
  uhdbits,
  uploadcx,
  v3x,
  yuscene,
  zenith,
  milkie,
  executeorder66,
  ilovetorzz,
  zerodayfiles,
]
