# Tracker Tracker — Design System

The dashboard must show in 3 seconds: total uploaded, total downloaded, overall ratio, and how far each tracker is from its next rank.

Status: active. Surface mode: **Operate**. Visual world: **Night Grid**
(Yata-inspired).

Reference: [Yata-Dash](https://github.com/Yata-Dash/Yata-Dash) at
`d4692e33d2a72b22d828de956cbd468fc3075949`, GPL-3.0. The reference audit and
surface briefs live in `docs/YATA_REFERENCE_NOTES.md`. No Yata code, CSS or
assets are copied by this document.

## Direction contract

**Thesis.** A calm, instrument-grade night dashboard: dark layered surfaces,
precise rules, vivid data inks and one violet interaction accent. It is dense
enough for an operator and quiet enough to read at a glance.

**Own-world.** Near-black blue ground, stepped blue-black surfaces, 1px borders,
three slate text levels, one violet accent, Yata's metric color mapping, Geist
and Geist Mono. Cards are flat panels with a 2px top signal rule, not floating
glass. Numbers carry the color; labels stay quiet.

**Story.** The operator sees the fleet total, the accounts that need attention,
and the distance to the next rank without opening a detail page. Tracker cards
and the register are two views of the same truth.

**First viewport.** A 58px sticky top bar with the Tracker Tracker identity,
Dashboard (Grid | Table | Ranks), Pathways and Settings. Beneath it, one 1600px content
frame starts with a five-tile totals row: uploaded, downloaded, buffer, overall
ratio and need attention. Sparklines use existing snapshot history only. The
dashboard body follows as tracker cards or the existing register, restyled.

## Shape briefs

The four shaped surfaces are documented in `docs/YATA_REFERENCE_NOTES.md`:

- **Dashboard** — totals row plus Grid | Table, answering "what needs attention
  and how far is the next rank".
- **Tracker card** — header, six-metric stat grid, current/required rank bars.
- **Pathways** — owned-tracker cards, searchable target profile, route-choice
  controls, pinned route, route chips and filterable route list.
- **Page shell** — one sticky top bar, one page width, shared navigation.

## Tokens

### Dark reference theme

| Token                   | Value                      | Use                                              |
| ----------------------- | -------------------------- | ------------------------------------------------ |
| `--color-bg`            | `#0d0f14`                  | Page ground, top bar base                        |
| `--color-surface`       | `#13161e`                  | Cards, tiles, table body                         |
| `--color-surface-2`     | `#1a1e2a`                  | Nested panels, table heads, controls             |
| `--color-surface-3`     | `#1f2433`                  | Hover, tracks, inset bands                       |
| `--color-border`        | `#252b3b`                  | Default 1px rule                                 |
| `--color-border-strong` | `#2e3548`                  | Control and focus-adjacent rules                 |
| `--color-text`          | `#e2e8f0`                  | Headings and primary values                      |
| `--color-text-2`        | `#94a3b8`                  | Body and secondary labels                        |
| `--color-text-3`        | `#8492ad`                  | Metadata; Yata's `#64748b` lifted for AA at 12px |
| `--color-accent`        | `#6d56eb`                  | Solid primary action fill                        |
| `--color-accent-hover`  | `#5a44d4`                  | Primary action hover                             |
| `--color-accent-text`   | `#9b8cff`                  | Accent text and links on dark                    |
| `--color-on-accent`     | `#ffffff`                  | Text on the accent fill                          |
| `--color-accent-bg`     | `rgba(109, 86, 235, 0.14)` | Selected row, active nav, soft accent            |
| `--color-focus`         | `#9b8cff`                  | Keyboard focus ring                              |

Yata's exact `--bg`, surfaces, borders, text levels and accent are the source.
`--color-text-3` and `--color-accent-text` are the only dark adjustments: the
Yata tertiary slate and the raw accent fail 4.5:1 as small text on the dark
ground, so text uses the lifted values while the exact Yata accent remains the
solid fill color.

### Light theme derived from the reference

| Token                   | Value                     | Use                                  |
| ----------------------- | ------------------------- | ------------------------------------ |
| `--color-bg`            | `#f6f7fb`                 | Page ground                          |
| `--color-surface`       | `#ffffff`                 | Cards, tiles, table body             |
| `--color-surface-2`     | `#eef1f7`                 | Nested panels, table heads, controls |
| `--color-surface-3`     | `#e4e8f2`                 | Hover, tracks, inset bands           |
| `--color-border`        | `#d5dae6`                 | Default 1px rule                     |
| `--color-border-strong` | `#bcc4d6`                 | Control and focus-adjacent rules     |
| `--color-text`          | `#141824`                 | Headings and primary values          |
| `--color-text-2`        | `#4b5366`                 | Body and secondary labels            |
| `--color-text-3`        | `#60687c`                 | Metadata; AA on every light surface  |
| `--color-accent`        | `#5b45d6`                 | Solid primary action fill            |
| `--color-accent-hover`  | `#4a35c4`                 | Primary action hover                 |
| `--color-accent-text`   | `#5b45d6`                 | Accent text and links                |
| `--color-on-accent`     | `#ffffff`                 | Text on the accent fill              |
| `--color-accent-bg`     | `rgba(91, 69, 214, 0.08)` | Selected row, active nav             |
| `--color-focus`         | `#5b45d6`                 | Keyboard focus ring                  |

Light is a derived parity theme, not a filter. The light palette is cool,
slightly blue-tinted paper that keeps the same hierarchy and data colors.

Contrast checks for the shipped pairs:

- Dark: primary text 15.5:1 on `bg`, secondary 7.5:1, tertiary 6.1:1, accent text
  6.9:1, accent fill with white text 5.0:1.
- Light: primary text 16.5:1 on `bg`, secondary 7.2:1, tertiary 5.2:1, accent
  text 6.0:1, accent fill with white text 6.4:1.
- Metric-colored text is only placed on `surface` and `surface-2`, where every
  mapped color clears 4.5:1. `surface-3` is for rules, tracks and empty bars, not
  small colored text.

### Metric colors

These tokens are global. The same hue follows each metric into totals, cards,
tables, charts, sparklines, details and pathways.

| Metric         | Dark                                         | Light                 | Rule                                                                                                                                                                                                      |
| -------------- | -------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Uploaded       | `#22c55e`                                    | `#166534`             | Green, always                                                                                                                                                                                             |
| Downloaded     | `#a855f7`                                    | `#7e22ce`             | Data violet, always; never used for controls or the accent                                                                                                                                                |
| Buffer         | `#3b82f6`                                    | `#1d4ed8`             | Blue, always                                                                                                                                                                                              |
| Ratio          | `#f59e0b`                                    | `#854d0e`             | One ratio metric color for the value everywhere. Status comes from MET/UNMET/UNKNOWN text and markers, never from the value hue. Equality follows the stored operator: gte is met at equality; gt is not. |
| Seeding        | `#3b82f6`                                    | `#1d4ed8`             | Blue, always                                                                                                                                                                                              |
| Bonus          | `#f97316`                                    | `#c2410c`             | Orange, always                                                                                                                                                                                            |
| Need attention | `#ef4444` when above zero, `#22c55e` at zero | `#b91c1c` / `#166534` | Written count plus color                                                                                                                                                                                  |

Green, amber and red are semantic state colors for availability, health and
eligibility. Purple is reserved for downloaded data. The interaction accent is
the only violet used for controls.

### Type

- **Geist** for interface and body text, loaded with `next/font`.
- **Geist Mono** for every number, value, date, count, ratio and duration, loaded
  with `next/font`. Numerals are tabular.
- Minimum visible size: **12px**. Never ship 10px or 11px interface text.
- Page title: 28px / 32px, 650.
- Section title: 18px / 24px, 600.
- Card title: 15px / 20px, 600.
- Body: 13px / 18px, 400–500.
- Labels and table heads: 12px, uppercase, 0.06em tracking, 500.
- Values: 14px / 20px mono; totals: 24px / 28px mono, 650.
- Long names wrap; do not truncate the only identifier.

### Shape and elevation

- Card and tile radius: 10px. Control radius: 6px. Chip radius: 6px.
- 1px borders at all times. A 2px top signal rule on totals and card accents.
- No glow, no gradient fills, no stacked shadows. Overlays get one soft shadow.
- Focus is a 2px ring in `--color-focus` with a 1px offset.

## Layout

- One page width for every surface: 1600px maximum, centered, with 24px desktop
  and 16px mobile gutters. Header contents share the same frame.
- Sticky top bar: 58px. Main is the scroll container; the header stays put.
- Totals row: 5 columns at wide widths, 3 at medium, 2 at narrow.
- Dashboard grid: 3 card columns at 1280px+, 2 at 768px+, 1 below. The table
  replaces the stacked cards from 1024px when it fits without horizontal scroll;
  it moves to the stacked register below that width.
- Settings form content is capped at 896px inside the page frame. Its tab strip
  wraps to two rows at narrow widths instead of scrolling.
- Tracker cards use a 3-column stat grid; target bars sit below the stats.
- Page sections use one vertical rhythm: 24px between major bands, 16px inside
  cards, 12px between rows.
- 390px is a first-class layout: no horizontal scroll, 44px touch targets and a
  header whose title clears the menu trigger.

## Components and patterns

### Page shell and header

- Tracker Tracker identity at the left. Keep the product name and mark; do not
  use the Yata name or logo.
- Primary navigation: **Dashboard** with a Grid | Table | Ranks segmented
  control, **Pathways**, **Settings**. Secondary tools (search, docs, add tracker,
  session) live in a right-side utility group or overflow menu.
- Active navigation uses the accent background and a 2px accent underline; it is
  never only color.
- The header is sticky and translucent over the page ground, with a 1px bottom
  border. No second navigation rail.

### Totals tile row

- Exactly five tiles: uploaded, downloaded, buffer, overall ratio, need attention.
- Each tile: 12px uppercase label, large mono value, optional delta, and a
  sparkline drawn from existing snapshot history.
- A sparkline appears only when at least two real points exist. Need attention
  shows a count and a written state; do not fabricate a series for it.
- Unknown totals show `—` and `?`, never `0`. Stale totals carry `*` and the
  "Needs checking" text.
- The top signal rule and value use the metric color.

### Dashboard views

- **Grid** is the tracker card grid. **Table** is the existing register restyled,
  not a new table with different semantics. Both use the same totals row and the
  same metric colors.
- **Ranks** is the verification view: one compact section per tracker with the
  current class, the saved target or next automatic class, and every condition
  in one row (requirement, current, required, status, and why an unknown value
  is unknown). It also carries the registry source, a tracker-site link, the
  user's own "Matches the site" / "Wrong" check, and Copy as Markdown.
- When an unknown value could come from the tracker's profile page, the row and
  the tracker page say the next step: turn on `Read profile page daily`, add a
  session cookie, or wait for the first read. A stopped read keeps its own
  notice and gets no second hint.
- A finished read older than a day says when it last succeeded and what the
  last attempt failed with. Its rows accept a manual value until the next read
  replaces it; a fresh read always wins over a manual value.
- The Ranks header counts how many trackers are checked automatically. Below it,
  `All`, `Automatic`, `Text only` and `No ladder` pills with counts filter the
  sections by registry coverage: structured conditions the evaluator reads, a
  class ladder with rule text only, or no ladder. The filter is not remembered.
- The Grid | Table | Ranks choice is a view toggle, not a route. Preserve the
  current register columns and default order. Sorting is owned by the register
  itself.
- Rank ladders show earned classes by default. Staff, VIP and other off-ladder
  classes sit behind a "Show all classes" toggle.
- Do not add a seedbox strip, per-tracker health score or a time-to-next-rank
  estimate built from transfer trends. An account-age-only wait may say
  `in N days` because the join date and registry threshold are exact.

### What's next

- One panel directly below the totals row, at most five rows, soonest first. The
  totals stay first so the 3-second read is unchanged.
- The panel uses the dashboard's shared section toggle, and the collapsed or
  expanded choice is remembered per browser like the other dashboard sections.
- The dashboard settings sheet has a `Show What's next` switch, on by default.
  Turning it off removes the panel and its empty line from the dashboard.
- Rows are: an account-age-only promotion wait, an all-met promotion waiting
  for the site, a login deadline inside 14 days, and a ratio within 10% above
  the tracker's demotion threshold.
- Each row is a link to the tracker that owns the work. No new action button
  and no notification control lives in the panel.
- Promotion rows use the exact registry threshold and `joinedAt`; never estimate
  an upload ETA. Ratio and login rows use the same rules and observation
  freshness as the register, so a stale row cannot claim urgency.
- An all-checks-met row for a dated off-ladder class says what it waits for. For
  example, FileList's `VIP (Until: 2026-12-29)` reads
  `All checks met. Applies after VIP ends on 29 Dec 2026.`, not `Waiting for
the site to promote.`
- With no items, the panel is replaced by the single line
  `Nothing coming up in the next 14 days`; it never prints a zero state or a
  fabricated deadline.

### Attention needed

- A to-do list below the tracker views. It lists only open items, each as one
  row: `Needs action` or `Needs checking`, the tracker, the reason in a plain
  sentence, a due date or an `As of` time, and the next step as a link.
- Trackers with nothing open are counted, not listed: `The other 21 trackers
are clear.` With nothing open at all it says `All 22 trackers clear as of …`.
- No filters, no internal keys, action types, priorities, source or freshness
  fields. All clear is never claimed while data is loading, failed, or the
  download client data is missing.

### Tracker page rank goal

- The rank goal shows the target, `n of N met`, and one row per condition. It
  has no Details block, and never an upload date estimated from the transfer
  trend.
- One closing line says whether the rules were checked against the site, and
  when. Sources, unresolved notes and your own checks live in the Ranks view.

### Tracker card

- Header: health dot plus written state, tracker name, host, class chip and
  account age. The account age is a real duration or `Unknown`.
- Stat grid: uploaded, downloaded, buffer, ratio, seeding, bonus. Values use the
  metric tokens; labels stay secondary.
- Rank progress prints `n of N` and the distance in words to the saved or next
  rank (for example `Super User: 340 GiB upload, 12 days account age left`) from
  the existing rank summary. State rank once per view. Grid cards replace the
  separate dashboard ladder section.
- Target bars: one row per active requirement, labelled `current / required`,
  with a threshold tick, MET/UNMET/UNKNOWN text and a fill that never contradicts
  the text. Fill uses the requirement state color, not a generic progress color.
  Unknown current or required values show `?`; stale values show `*`.
- Rank targets come from the registry and saved rank goals. There is no ETA
  from transfer trends, no guessed promotion date and no invented threshold.
  The only time forecast is an account-age-only wait where every other
  condition is already met; label it `in N days`, neutral, never red.
- At the top of the automatic ladder, say `Highest automatic class reached`.
  Never invent thresholds for staff, VIP, awarded or unpublished classes.
- Every active tracker gets a rank line. With no saved or next class, say why,
  and never claim the top of a ladder that was not evaluated:
  - top of the automatic ladder: `highest automatic class reached`
  - ladder branches: `ladder branches here, choose a target`
  - staff or appointed class: `staff or appointed class, no earned next class`
  - class not in the registry ladder: `not in the saved ladder, no next class inferred`
  - banned, disabled, pruned or unverified: `restricted account state, no next class`
  - class missing or hidden: `class not reported` or `class hidden`, `no next class inferred`
  - no ladder in the registry: `no class ladder for this tracker`
    The register and the Ranks view use the same states in place of `No target`.
- A saved target at or below the current class says `Target reached`; offer the
  next automatic class when one exists, otherwise repeat the highest-automatic
  line. Do not silently drop the saved target.
- A next class with only rule text shows the class name and its requirement,
  labelled `From tracker rules (not tracked automatically)`.
- A failure-paused tracker shows `Paused after N failed polls. Next retry HH:MM.`
  and the plain cause (`Timeout`, `Site down`, `Login expired, update
credentials`). Manual pauses never show a retry. A rejected login stops after
  the first retry.
- One-of groups are labelled "One of"; all-of groups stack normally.

### Register table

- Restyle the existing register with the Night Grid tokens: surface body, 1px
  rules, 12px uppercase heads, mono values, hover row tint, accent focus.
- Keep the existing columns and empty states. Ratio, Buffer, Login due and
  Rank are sortable with `aria-sort`, remembered per browser. There is no
  filter and no row expansion.
- Show the table from 1024px when it fits without horizontal scroll; otherwise
  use the smallest width that does.
- Status is written as well as colored. The table does not become a second
  product.

### Pathways page

- The page uses the dashboard frame: the same H1 rule row, 24px major gaps, flat
  raised cards, and Geist Mono for numbers, days and dates.
- Split the page into two tabs: **From my trackers** (source cards) and **To a
  tracker** (picker, pinned tree, route list). Remember the last tab per browser;
  a saved target opens **To a tracker** on a first visit.
- **From my trackers** comes first: one card per owned tracker that has routes,
  not one row per route. The card header names the tracker and shows when its
  invites open: `Invites open now` or `Invites open in N days`. Use the source
  `unlockInviteClass` gate for this timing, including MAM's gate.
- Sort the owned-tracker cards by soonest invite: open now first, then the
  smallest remaining days, then unknown.
- Each card is a compact table with three aligned columns: **Destination**,
  **Requirement**, **Status**. One line per row. Long requirements truncate with
  the full text in a tooltip. Status is short sentence case (`Open`, `Closed`,
  `Needs Super User`, `Power User reached`) and color carries the state.
- Show the first six open destinations, then a `+N more` control. Closed routes
  stay hidden behind `Show N closed`; they are never part of a best path.
- A source-wide invite class is stated once in the card header
  (`Invites from Super User, you are PowerUser, 27 days`), never repeated on
  every row. Rows keep only destination-specific requirements.
- Destinations the user already owns never appear as destinations. Name them at
  most in one muted `Already a member: …` line above the cards.
- **To a tracker** holds the picker, the pinned tree and the route list. Do not
  add a separate "Other targets" chip row; the picker and pinned tree cover it.
- The target picker opens a tracker profile. List every known route from owned
  trackers within the current max-hop limit, up to 10, then `Show all (N)`.
- Controls above the list: sort by `Fastest` (days left) or `Fewest hops`; max
  hops `1`, `2`, `3` (default `3`); `Start from` all owned trackers or one.
- Group routes that share their last hops under one header
  (`via LST → Aither`); list the starting options below, each with its wait.
  One row per route: chain as small chips, hop count, wait, gate status and a
  pin icon toggle with a tooltip. The fastest row gets a subtle highlight and a
  small `Fastest` label, not a separate badge row.
- "Needs checking" is a small info icon with a tooltip naming what is
  unverified. Do not spend row space on a text status.
- Unknown waits always sort after known waits in both sort orders.
- Pin one route per target. The pinned route comes first; when it differs, the
  fastest route sits directly below it.
- The profile card shows the target, the class needed on that tracker to send
  invites, its recruiting status and checked date, `Invited from` and
  `Can invite to`. Both lists mark closed routes.
- When no owned route reaches the target, list the open `Invited from` trackers
  and for each one show `Can reach` with the best path and time, or `Can't
reach`. If no open invite route exists, say:
  `Nobody in the data invites to <tracker>. It may recruit through open signups
or interviews.`
- Route chips use surface-2 with a 1px border. They are route facts, not
  decorative pills.
- No seedbox bar, no Yata target headline copy, no promotion estimate. An
  account-age-only wait is an exact threshold, not a promotion estimate.

### Controls

- Buttons: 6px radius, 1px border, 13px Geist. Primary is the accent fill with
  white text; secondary is surface-2; ghost is text with a border on hover.
- Inputs and search: surface-2 ground, 1px border, 2px focus ring.
- Chips: 6px radius, 12px label, surface-2 ground; active chip uses accent-bg and
  accent text.
- Tabs and segmented controls: a single bordered track with the active segment on
  surface; no sliding pill animation.
- Status dots: 8px, semantic color, always paired with a written label.

## Copy

- No `·` separators. Use columns, a sentence, or natural text:
  `Joined 2 Oct 2026 (1 month)`, `3 open, 2 closed`, `12 days, closed`.
- Sentence case for statuses: `Needs Trailblazer`, `Power User reached`,
  `Invites open now`. Never set a status in all caps.
- Color carries the state; words stay short. A written word always accompanies
  the color, but it does not need to repeat the whole rule.
- Use the names the registry uses. Trackerpathways spellings are data labels,
  not display names.
- Do not stack two facts with a middle dot when a column, a line break, or a
  comma reads naturally.
- No arrows as decoration (`TrackerHub →`, `← you`). Arrows stay only where they
  show a real path, such as a Pathways route or a menu path.
- Say what something means, not how it is stored. Never show keys, enum values,
  field names or words like registry, structured, observation or snapshot.
- Do not add a disclaimer the status already makes clear.
- One ellipsis character for busy states: `Saving…`, `Loading…`.

### Glossary

Use one name per idea everywhere: tiles, filters, banners and notifications.

| Idea                                | Say                          | Not                                                 |
| ----------------------------------- | ---------------------------- | --------------------------------------------------- |
| Something the user must do          | `Needs action`, `to fix`     | Action required, Critical item                      |
| Something to look at or confirm     | `Needs checking`, `to check` | Needs verification, Unverified, Unknown             |
| Nothing open                        | `Clear`                      | Healthy (that is a ratio state), No action recorded |
| What the user holds on a tracker    | class                        | rank, group                                         |
| A requirement not reached           | `Not met`                    | Unmet                                               |
| A tracker tracked from its own data | `Automatic`                  | Structured                                          |
| Logging in                          | log in, login                | sign in                                             |

## Truth and status language

- Zero is a known value and is rendered as `0`. Unknown is `—` plus `?` and an
  accessible "Unknown".
- `*` means stale source or snapshot. It always travels with "Needs checking" or
  an equivalent written explanation; never a bare asterisk.
- `?` means unknown or unverified. It is not a failure and never becomes `0`.
- "Needs checking" is the canonical label for unresolved community text, stale
  evidence, unknown waits and unverified availability.
- Do not invent thresholds, ratio rules, eligibility rules, recruiter activity,
  promotion dates or time-to-next-rank estimates. Use the tracker registry,
  saved goals and trackerpathways data as the only sources. The exact
  account-age-only `in N days` wait is allowed when every other condition is
  met; it is derived from `joinedAt` and the registry, not estimated.
- Availability, eligibility, time gates and admission remain separate. Meeting a
  requirement never guarantees an invitation or admission.
- Source text remains readable. Do not parse `reqs` prose into numbers.

## Charts

Choose each chart by the question it answers, using IBM Carbon's
data-visualization guidance only. The visual treatment — surfaces, type, rules and
metric colors — follows this document and Yata. Remove any chart that does not
answer a real operator question.

- Totals sparklines: "which direction is this fleet metric moving?"
- Rank target bars: "how far is this account from this requirement?"
- No decorative charts, no dual-axis charts, no invented health scores.

## Motion

- 150–200ms ease-out for color, border and opacity only.
- No page-load choreography, parallax, glowing pulses or animated gradients.
- Sparklines may draw once on first paint; hold still under
  `prefers-reduced-motion`.
- No new animation without explicit approval.

## Accessibility

- WCAG AA is the floor. All shipped text pairs meet 4.5:1; large text meets 3:1.
- 12px minimum text. 44px minimum touch targets on mobile primary controls.
- Keyboard focus is always visible; focus order follows the visual order.
- Status is never color-only: written state, `n/4`, `?` or "Needs checking"
  accompanies every semantic color.
- Sparklines carry a text summary or accessible label; they are not the only read.
- Both themes pass the same contrast and state rules. Reduced motion is respected.
- Long tracker names, long classes and missing data must not create horizontal
  scroll at 390px.

## Do not copy

- The Yata name, wordmark, logo or brand voice.
- The seedbox bar.
- The theme switcher / theme cycler.
- Time-to-next-rank estimates or promotion dates.
- Yata's six-tile health row as a direct composition; this product uses the five
  tiles above.
- Yata CSS or assets copied wholesale. If any CSS is adapted later, record the
  source file in `docs/THIRD_PARTY_NOTICES.md`.

## Anti-reference

The replaced Cold Vault: mineral-white paper, deep forest rail, Barlow/Barlow
Condensed, oxide accents and square stamps. Also rejected: the older all-dark
neumorphic surface with cyan glows, pill tags and stacked rounded cards. Do not
split the difference by polishing either one.

## Provenance

Direction chosen from the Yata-Dash reference at commit
`d4692e33d2a72b22d828de956cbd468fc3075949` (GPL-3.0), studied through
`dashboard-grid`, `dashboard-table`, `card-targets`, `pathways` and
`static/dashboard.css`. The shape briefs are in `docs/YATA_REFERENCE_NOTES.md`.
This rewrite is documentation only; no application code or CSS was changed.
