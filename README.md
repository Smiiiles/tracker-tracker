## What this fork changes

This is [jordanlambrecht/tracker-tracker](https://github.com/jordanlambrecht/tracker-tracker) with [rednato25's fork](https://github.com/rednato25/tracker-tracker) merged in, plus a few changes of its own. Where both projects changed the same thing, upstream's behaviour wins and the fork's feature is folded into it. Everything below differs from upstream.

### From [rednato25's fork](https://github.com/rednato25/tracker-tracker)

- **Database migrations**: reviewed, checksummed SQL migrations run at startup instead of `drizzle-kit push`, with an advisory lock, a ledger and baseline adoption.
- **Backups**: backup format v2 with a dry-run preview, credential re-encryption and more tables carried across a restore.
- **Ranks and pathways**: structured class ladders, a rank overview with progression rows and per-tracker checks, rank goals with upload estimates, and tracker pathways with pinned routes and proof accounts.
- **Logins**: a login deadline ring on every card, detected or manually marked last logins with their source, and alerts when a login is due.
- **Profile reading**: opt-in daily reads of tracker profile pages for values the API lacks, such as seed size, seeding points and average seed time.
- **Notifications**: scheduled digests, quiet hours, Telegram delivery and alerts for a reached target or a ratio near the minimum.
- **Integrations**: read-only integration API with scoped tokens.
- **Dashboard**: the Cold Vault design, a first viewport built around totals, the account register and What's next, without the 3D charts. Bonus points stay per tracker, with no fleet-wide bonus total, since each tracker uses its own currency.
- **Trackers**: added adapters and registry entries, including SpeedApp (SpeedApp, RetroFlix), FileIplay, HD-Space, SportsCult, Lat-Team, NordicQuality, CZTeam, TeamHD, M-Team and more, plus retries with backoff for failure-paused trackers.

### Added here

- TL Points are read in every locale format, and the TorrentLeech join date is read from the profile ([upstream #324](https://github.com/jordanlambrecht/tracker-tracker/pull/324), [rednato25 #110](https://github.com/rednato25/tracker-tracker/pull/110)).
- The AvistaZ ratio bar is read in the ExoticaZ layout ([upstream #326](https://github.com/jordanlambrecht/tracker-tracker/pull/326), [rednato25 #111](https://github.com/rednato25/tracker-tracker/pull/111)).
- FileIplay profile links with a numeric id are accepted ([rednato25 #112](https://github.com/rednato25/tracker-tracker/pull/112)).
- Class ladders for AnimeZ, ExoticaZ and DarkPeers ([rednato25 #113](https://github.com/rednato25/tracker-tracker/pull/113)).
- TorrentTrader and Milkie platforms with 0DayFiles, ExecuteOrder66, ILoveTorzz and Milkie ([upstream #325](https://github.com/jordanlambrecht/tracker-tracker/pull/325), [rednato25 #114](https://github.com/rednato25/tracker-tracker/pull/114)).
- The UNIT3D buffer is computed as upload minus download, like every other adapter, instead of taking the site's figure.
- A ratio at or above the required ratio counts as healthy. There is no amber "Above minimum" level.
- Login timers respect trackers that keep seeding accounts active: while enough torrents are seeding, the timer never warns or reads overdue. Set for BitPorn, DarkPeers, DreadVault, OnlyEncodes and Rastastugan, and DreadVault gets its 90-day interval.
- BitPorn as a UNIT3D tracker, with its class ladder, seeding rules and profile reading for account age, average seed time and seed size.
- Rastastugan as a UNIT3D tracker, with its class ladder, seeding rules and profile reading.
- IPTorrents has no login deadline, as its FAQ no longer lists one.
- The HD-Space adapter reads the site's December 2026 redesign.
- RetroFlix follows its December 2026 move to SpeedApp's software, with the new class ladder and rules ([upstream #330](https://github.com/jordanlambrecht/tracker-tracker/pull/330)).

![CI](https://github.com/jordanlambrecht/tracker-tracker/actions/workflows/ci.yml/badge.svg)
![Version](https://img.shields.io/github/package-json/v/jordanlambrecht/tracker-tracker)
![Self-Hosted](https://img.shields.io/badge/self--hosted-Docker-2496ed)
![Docker Pulls](https://img.shields.io/docker/pulls/jordyjordy/tracker-tracker)

[![Documentation](https://img.shields.io/badge/Documentation-→-00d4ff)](https://jordanlambrecht.github.io/tracker-tracker/)

<p align="center">
  <img src="https://raw.githubusercontent.com/jordanlambrecht/tracker-tracker/main/public/img/trackerTracker_logo.svg" alt="Tracker Tracker" width="400" />
</p>

Self-hosted dashboard for monitoring private tracker stats over time. Track upload, download, ratio, buffer, seedbonus, and rank across all your trackers from one place.

## Features

- Per-tracker and fleet-wide stats with 30+ charts
- UNIT3D, Gazelle, GGn, Nebulance, MAM, and AvistaZ network support out of the box
- qBittorrent and Transmission integration, with cross-seed tracking, activity heatmaps, and speed history ([download clients](https://jordanlambrecht.github.io/tracker-tracker/features/download-clients/))
- Prowlarr integration that shows each tracker's indexer status and stats from one or more Prowlarr instances
- Everything stays on your machine. No telemetry, no phoning home.

## Screenshots

<p align="center">
  <img src="https://raw.githubusercontent.com/jordanlambrecht/tracker-tracker/main/docs/trackerTracker_screenshot_dashboard.png" alt="Tracker Tracker Dashboard" width="1080" />
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/jordanlambrecht/tracker-tracker/main/docs/trackerTracker_screenshot_trackerPage_v2.png" alt="Tracker Tracker tracker page" width="1080" />
</p>

More screenshots are in the [docs folder](https://github.com/jordanlambrecht/tracker-tracker/tree/main/docs).

## Supported trackers

Verified (tested against a live account): Aither, AnimeZ, Anthelion, AvistaZ, Blutopia, C411, CarPT, CinemaZ, Concertos, DarkPeers, DigitalCore.Club, FearNoPeer, FileList, GazelleGames, HAWKE-UNO, IPTorrents, Lat-Team, LST, M-Team, MyAnonaMouse, Nebulance, NordicQuality, OldToons, OnlyEncodes, Orpheus, Phoenix Project, Portugas, Racing4Everyone, REDacted, ReelFliX, RetroFlix, RetroToon World, seedpool, SkipTheCommercials, SpeedApp, TorrentLeech, Upload.cx, V3X, Yu-Scene.

Unverified (the adapter exists but has not been tested against a live account): AlphaRatio, AnimeBytes, BroadcasTheNet, Cathode-Ray.Tube, DreadVault, Empornium, ExoticaZ, Great Poster Wall, InfinityHD, Luminarr, MoreThanTV, PassThePopcorn, PrivateHD, Retro Movies Club, RocketHD, SeedCore, TR4KER, Zenith.

Not supported yet: 720pier, AB Torrents, AsianCinema, BeyondHD, Bibliotik, Cinemageddon, HDBits, HD-Torrents, Secret Cinema, Sportscult, TV-Vault, UHDBits.

## Quick Start

```bash
mkdir tracker-tracker && cd tracker-tracker
```

1. Download the compose file and example env:

   ```bash
   curl -LO https://raw.githubusercontent.com/jordanlambrecht/tracker-tracker/main/docker-compose.yml
   curl -L https://raw.githubusercontent.com/jordanlambrecht/tracker-tracker/main/.env.example -o .env
   ```

2. Generate secrets and paste them into `.env`:

   ```bash
   # Run these, then copy the output into .env
   openssl rand -base64 24   # → POSTGRES_PASSWORD
   openssl rand -base64 48   # → SESSION_SECRET
   ```

   Keep `SESSION_SECRET` safe and never change it, because it wraps your encryption key.

3. Start the stack:

   ```bash
   docker compose up -d
   ```

4. Visit `http://localhost:3000` to set your master password and start adding trackers.

To update:

```bash
docker compose pull && docker compose up -d
```

The reviewed migration runner applies the manifest-listed schema changes before the
server starts. PostgreSQL 18 is supported. Migration failures stop startup; keep a
database dump from before the upgrade.

### Rollback

To roll back, pin the `tracker-tracker-app` image to a previously verified
digest or `sha-<commit>` tag, then run:

```bash
docker compose pull && docker compose up -d
```

Rolling back the image does **not** reverse database schema changes. An older
image that still runs `drizzle-kit push --force` is **not** a safe rollback
against a newer schema; restore the pre-upgrade database dump instead. Take a
database dump before upgrading and keep the previous image reference. See
[Upgrade and Rollback](docs/UPGRADE_AND_ROLLBACK.md) for the full procedure and
backup v2/v1 compatibility.

Environment variables, volumes, ports, and reverse proxy examples are in [Docker Configuration](https://jordanlambrecht.github.io/tracker-tracker/getting-started/docker-config/). To use an existing Postgres, see [Using an external database](https://jordanlambrecht.github.io/tracker-tracker/getting-started/installation/#using-an-external-database).

## Locked out?

There is no "forgot password" email. The app container ships a recovery command instead:

Take a database dump before running it. A successful `--apply` also revokes every read-only integration token in the same transaction.

```bash
docker exec -it tracker-tracker-app tt-recover --check    # can I recover? writes nothing
```

Do not edit `password_hash` by hand. Every stored secret is encrypted with a key derived from your master password, so a hand edit orphans all of them permanently. The full walkthrough is in [Lost Master Password](https://jordanlambrecht.github.io/tracker-tracker/reference/password-recovery/).

## Documentation

Full documentation is at **[jordanlambrecht.github.io/tracker-tracker](https://jordanlambrecht.github.io/tracker-tracker/)**.

- [Installation](https://jordanlambrecht.github.io/tracker-tracker/getting-started/installation/)
- [Adding a tracker](https://jordanlambrecht.github.io/tracker-tracker/trackers/adding-a-tracker/)
- [Troubleshooting](https://jordanlambrecht.github.io/tracker-tracker/troubleshooting/)

## Contributing

PRs welcome. To run the app from source, see [Local Development](https://jordanlambrecht.github.io/tracker-tracker/contributing/local-development/). [Adding a tracker](https://jordanlambrecht.github.io/tracker-tracker/contributing/adding-a-tracker/) has the full guide for new trackers. Start from [`_template.ts`](https://github.com/jordanlambrecht/tracker-tracker/blob/main/src/data/trackers/_template.ts). Partial entries are fine if you set `draft: true`.

Other places help is useful:

- Download client adapters for Deluge and rTorrent. See [`src/lib/download-clients/`](https://github.com/jordanlambrecht/tracker-tracker/tree/main/src/lib/download-clients) for the pattern: an adapter under `adapters/`, its transport in a sibling folder, and one `case` in `factory.ts`.
- Adapters for trackers that do not run a supported platform (see the [adapter standard](https://jordanlambrecht.github.io/tracker-tracker/contributing/adapter-standard/))
- Verifying a tracker from the unverified list above against a live account
- Security review (see [SECURITY.md](https://github.com/jordanlambrecht/tracker-tracker/blob/main/SECURITY.md))
- Feedback on other screen sizes, since I only have a 16" MBP to test on
- Charts and data visualization

Tracker Tracker is free and independently maintained. [GitHub Sponsors](https://github.com/sponsors/jordanlambrecht) for recurring support, [Buy Me a Coffee](https://buymeacoffee.com/jordyjordy) for a one-off.

## Built with

Next.js 16 (App Router), PostgreSQL with Drizzle ORM, ECharts, node-cron, Argon2, and jose.

## License

[GPL-3.0](https://github.com/jordanlambrecht/tracker-tracker/blob/main/LICENSE)
