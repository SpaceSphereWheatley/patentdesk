# Timeline: Arbeidsplan, popup and the big view (⤢)

Read before changing the Arbeidsplan timeline, its hover popup or the big view.
No `SCHEMA_VERSION` impact.

## Popup (Hjem, case lists, «Legg til sak»)
`.tl-popup` (`src/js/19-events-modal-home.js`, placement `timelinePopupPosition`).
Shown on hover or keyboard focus; click opens the case.

## Dock height (Hjem, case lists)
- The track grows with the lanes, and each overdue case adds a band row, so
  `.tl-dock .tl-scroll-wrap` has a `max-height` (`--tl-dock-max`,
  `src/css/04-home-lists.css`) and scrolls vertically. Header, chips and legend
  don't scroll. The big view and dialog previews have no limit.
- The month labels sit under the track, so `_updateAxisLift` lifts them to the
  bottom of the visible area (`--tl-axis-lift`).
- Hovering a case row scrolls its bar into view (`tlRevealScrollTop`).
- Tests: `test/timelineDockScroll.test.js`, `test/e2e/dockHeight.e2e.js`.

## Previews in dialogs
`#modal-timeline` («Legg til saker») and `#fd-timeline` («Til fordeling») are only
for looking at (`inDialog` in `renderTimeline`: no drag, no click). Drafts:
`docs/fordeling.md`.

## Legends
- The dialog previews («Legg til saker», «Til fordeling») have no type chips, so their legend
  (`dialogTimelineLegend`) names the bar colours
  (Ny, Viderebehandling, Oppdrag, OP-sak; no Fristarkiv there), the draft, Ferie, Fridag
  and Forfalt.
- The big view has the «Historikk» chip and «Utført» only when opened from Hjem
  (`.no-history` on the wrap). The choice there does not change Hjem.

## Big view (⤢, `#big-timeline`)
Opened from Hjem or a case list with the same horizon, axis and types
(`openBigTimeline`). It has **no popup**: `showFor`/`request` hand the bar to the
detail panel (`bigTlDetailShow`).

### Opening (4.131.1, 4.131.3)
Measured in Chromium at 4× CPU throttle: the open must stay at one render frame.
- **No blur, no animation.** `#big-tl-backdrop` has `backdrop-filter: none` and
  `animation: none` (also on `.modal`), `src/css/07-timeline-rounds.css`
  (`test/bigTimelineOpen.test.js`). The full-screen blur and the scale-in of the
  near-full-screen dialog cost 5–7 slow frames, whatever the content. Don't put the
  dialog back on the staged motion.
- **No settle glide.** `.tl-track`/`.tl-bar` transition `height`/`top` (for lane
  changes while scrolling). A new track gets `tl-settle` (`_tlSettle`, off for two
  frames) so its first layout doesn't animate (`test/e2e/bigTimelineOpen.e2e.js`).
- **Belegg strip** is computed once per case (`beleggCaseOffsets`), not per day.

### Detail panel (`#big-tl-detail`, 4.126.0)
- Content: `timelineDetailModel` (pure, `src/js/05-storage.js`, raw text). The adapter
  `bigTlDetailInput` (`src/js/15-home-timeline.js`) gathers the values from the bar
  and the case, with `timelineCaseFacts` for whose turn it is, OP phase, belegg days
  and reason, and the work window (none for a case sent to medlesing, unless the belegg switch «medlesing teller» is on: then the panel says the same as the Belegg card).
  **Oppdrag** has an «Arbeidsvindu» too: its `duration` in workdays, ending on its
  actual `dueDate` (never buffered), counted like the others (weekends, holidays and
  vacation skipped, `workWindowStart`); none in Fristarkiv or Avsluttet, nor once the
  date has passed. An **Oppdrag in Fristarkiv** is the applicant's turn, as on the
  Belegg card (`fristarkiv`): the owner line reads «Søkerens frist — ingen belegg»,
  not «Oppdrag · n arb.dager». The belegg days and reason come from the real
  `countsInBelegg`/`beleggCaseDays`/`beleggExclusionReason`; `prio_overdue` only when
  `beleggCaseDays` gives that kind. `test/timelineDetailReal.test.js` checks the panel
  against the real switch logic (`beleggCounts` toggled).
  `bigTlDetailRender` builds the HTML, **every text through `esc`**. The status
  track is `trackHtml(c)`, the same as in the case rows. The belegg reason keys come
  from `beleggExclusionReason` (the same as «Hva teller?»); the short panel wording
  is `TIMELINE_BELEGG_WHY`.
- **No buttons and no stored setting.** The panel is only for looking at. (A ▾ to
  collapse it was tried and removed in 4.126.0: it caused focus and redraw bugs in
  four review rounds and nobody asked for it. Don't add controls without a plan for
  keyboard focus: a redraw replaces the DOM.)
- Hover or keyboard focus selects a bar; when the mouse or focus leaves it the
  panel shows the summary (`timelineSummaryModel`/`timelineSummaryText`: cases in
  the view, overdue, due within 7 days; history bars and the applicant's
  deadlines — Fristarkiv, OP wait phases — are not counted; a case that costs
  nothing in belegg — sent to medlesing, Prioritet past its real deadline — is
  counted but not as overdue or soon; for Prioritet only when `beleggCaseDays`
  gives `prio_overdue`, i.e. the planned date has passed too — a Prioritet case past
  its real deadline whose plan is still ahead counts in belegg and is «forfalt»; an
  unassigned case costs nothing while the «Ikke fordelt» belegg switch is off, but an
  Oppdrag or Viderebehandling left out of belegg keeps its real deadline and can be
  «forfalt»). The panel is only written when the
  content changes (it is an `aria-live` region).
- A click on a bar opens the case, as everywhere else. No pinning (owner's decision).
- **Fixed height** (`clamp(170px, 34vh, 260px)`, `.big-tl-detail`): the height depends
  on the window, never on the content, so the panel can't resize the track, the bar
  under the mouse can't move, and the panel doesn't flip between a case and the
  summary. On low screens (the track would get under ~150 px) the panel is shorter and
  its content scrolls; from about 765 px window height it is the full 260 px and
  nothing scrolls. The note is cut at 4 lines (`-webkit-line-clamp`; the full note is
  on the case page).
- **Frist** counts down to the date the app measures against (`deadlineFor`): for a
  buffered case the field says «buffret til …» like the popup; for a postponed case
  it counts to the real deadline.
- **Summary** (`timelineSummaryItems`): one item per case; an OP case in a wait phase
  with a projected «Avgjørelse» bar counts as your turn (`opProvisionalCase`).
- Layout: left column: status track, whose deadline it is, the note. Right: the
  fields in a 2-column grid (Frist, Planlagt ferdig, Arbeidsvindu, Belegg). The hints
  run full width under both. At full height nothing overflows: the worst case (Prioritet,
  «Ikke fordelt» (shown once: as the Belegg reason), buffer, long title, 6-line note) is tested at 820, 1024 and
  1440 wide (window height ≥ 800) in `test/e2e/bigTimeline.e2e.js`; low windows (1024×600, 1366×650) are tested for a usable track (≥ 150 px) and a reachable last hint.
- Leaving (`handleLeave(panel)` in `src/js/19-events-modal-home.js`): `'keep'` for a
  drag in progress and for Tab from one bar to another (no summary in between);
  `'mouse'` when the mouse leaves a bar — the bar with keyboard focus if there is
  one, else the summary; otherwise the bar under
  the mouse if any, else the summary (focus left the bars).
- **The panel can be reached with the mouse.** While the pointer is over
  `#big-tl-detail` the panel keeps what it shows (a low window needs scrolling it): a
  `mouseout` from a bar straight onto the panel is `'keep'`, and `handleLeave` does
  nothing to the panel while `#big-tl-detail:hover`. Not pinning: leaving the panel
  (`'panel'`) clears it at once (focused bar, else the summary). The pointer has to
  cross empty track and the legend to reach the panel, so leaving a bar (`'mouse'`)
  shows the summary only once the pointer has rested outside everything the panel can
  describe for `BIG_TL_LEAVE_GRACE_MS` (600 ms; every move over the track or the legend
  restarts it, `restartBigLeave`). On the way the pointer often crosses other cases'
  bars (always in «Én per linje»): a bar takes over the panel only after the pointer
  has stayed on it for `BIG_TL_HOVER_INTENT_MS` (150 ms, `requestBig`), so passing over
  bars changes nothing. Reaching the panel cancels the hover intent; a pending leave
  timer then does nothing while the panel is hovered (`bigLeaveNow`). Keyboard focus is not
  delayed.
  Focus leaving the bars while the pointer is on the panel does not change the panel
  either: what is being read is not swapped out. The panel is not a Tab stop.
- `bigHoveredTarget` (what the pointer rests on when focus leaves the bars) returns
  `{el, vl}` like `handleMove`: bar, history bar, overdue band, vacation or holiday field.
- Edge arrows (`applyTimelineLink`) and the overdue pin use `timelineLeftInset(hasRows,
  pinVisible)` (`15-home-timeline.js`): in «Én per linje» the 160 px label column always
  covers the left edge, the pin sits right of it. A bar behind the column counts as hidden.
- After the track is redrawn (drag, Alt+arrows, filters) the panel finds the same
  bar again (`bigTlSelectorFor`) or falls back to the summary.

### «Belegg per dag» (`.tl-bk`, 4.130.0)
- A strip under the track, big view only (`bigTlRenderBelegg`, called from
  `renderTimeline` before `_applyTimelineScroll`). One column per **workday** from
  today to the end of the track (365 days), whatever the horizon; weekends,
  holidays and vacation have no column (a gap, not 0 %). Nothing before today.
- Data: `beleggDailyCurve(days, log, today)` (pure, `src/js/10-ui-import-export-belegg.js`):
  per day the days that `beleggCaseOffsets(c, today, 0, days)` books, over
  `beleggCountedCases` — the same cases and belegg switches as the Belegg card
  (`beleggCaseDays` is the length of the same offsets), so the days 0..H-1 add up to
  `computeBelegg(H).busy`. Each case is computed **once**, not once per day: the old
  per-day loop froze the opening of the big view (≈ 240 ms at 400 cases, 4.131.1). The type
  filters do not change it: it is total belegg. A workday has capacity 1, so
  `pct = busy · 100`.
- Columns: `beleggStripCols` — scale 0–`BELEGG_CURVE_MAX_PCT` (200 %), dashed line
  at 100 % (half height), `.is-over` (red) above 100 %, `.is-capped` (▲) above 200 %.
  Placed with the track's own `pctDay`/`pctW` (`track._tl`), so they follow the
  horizontal scroll and the horizon zoom.
- Layout: 56 px, `position: sticky; bottom: 0` inside `#big-timeline`, so it stays
  visible when «Én per linje» scrolls vertically, and the last row ends above it.
  The label has its own line above the columns and never covers one. In «Pakket»
  `_timelineFillHeight` subtracts the strip, so nothing scrolls vertically.
- `aria-hidden`, no hover, no controls (see the panel note above). The peak inside the
  chosen horizon is the summary line «Høyest belegg: 300 % (tir 22. des)»
  (`beleggCurvePeak`, `beleggCurvePeakText`, `_bigBkPeak`).
- Tests: `test/beleggCurve.test.js`, `test/e2e/bigTimelineBelegg.e2e.js`.

### «Pakket / Én per linje» (switch in the big view header)
- Big view only; the small timelines (Hjem, lists) always pack. The switch
  (`.tl-layout-toggle`, `role="switch"`, `data-feature="timeline-layout"`, usage entry
  in `USAGE_DYNAMIC_FEATURES`) is built by `buildTimelineWidget` with `layoutToggle: true`.
- **Stored setting:** `pt_big_tl_layout` (`BIG_TL_LAYOUT_KEY`), per device, not in
  exports, no `SCHEMA_VERSION` impact. Value `rows` = «Én per linje»; **no key** =
  «Pakket» (default). Written only via `pdSetItem`/`pdRemoveItem`
  (`saveBigTlRows`), so a read-only tab toggles in memory but stores nothing. Read at
  startup into `_tlConfig['big-timeline'].onePerLine` (`loadBigTlRows`).
- **Rows:** `assignCaseRows` (pure, `src/js/15-home-timeline.js`) replaces
  `assignTimelineRows`: one row per case with a bar in the view, ordered by planned finish
  (`effDue`, the bar's date after buffer), ties by case number (numeric) then id. An OP
  case's phase bar and projected «Avgjørelse» bar share the case's row; the order uses
  the phase bar. History bars sit on their case's row. A case with only history bars in
  the view (its open bar is past the horizon or filtered out) still gets a row, ordered
  by its latest history date, so completed work does not vanish when switching layout.
  Avsluttet cases get no row and their history bars are left out.
- **Geometry** (`_setTimelineRows`): row pitch `TL_ROW_H` = 36 px; bar 26 px at +3 px;
  the overdue band (`data-band-row`) 5 px under the bar in the same row. All rows are
  drawn (not only those in the horizontal view); the scroll box scrolls vertically.
  Ghost, «+N d» tags and actual-due lines follow `data-row` as before.
- **Left column** (`.tl-rowlbls`, `TL_ROWLBL_W` = 160 px, keep in step with
  `--tl-rowlbl-w`): a zero-height `position: sticky; left: 0` element inside the track
  holding one `.tl-rowlbl` per case (case number, title cut with an ellipsis; text
  through `esc`). It covers bars scrolled under it. The overdue pin moves right of it
  (`.has-rows`, `_tlPinPx`).
- Detail panel, hover/focus, click, drag, Alt+arrows, filters and horizon are
  unchanged; the panel height rule is unchanged. Tests: `test/caseRows.test.js`,
  `test/e2e/bigTimelineRows.e2e.js`.
