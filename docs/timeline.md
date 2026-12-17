# Timeline: Arbeidsplan, popup and the big view (⤢)

Read before changing the Arbeidsplan timeline, its hover popup or the big view.
No `SCHEMA_VERSION` impact.

## Popup (Hjem, case lists, «Legg til sak»)
`.tl-popup` (`src/js/19-events-modal-home.js`, placement `timelinePopupPosition`).
Shown on hover or keyboard focus; click opens the case.

## Big view (⤢, `#big-timeline`)
Opened from Hjem or a case list with the same horizon, axis and types
(`openBigTimeline`). It has **no popup**: `showFor`/`request` hand the bar to the
detail panel (`bigTlDetailShow`).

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
- After the track is redrawn (drag, Alt+arrows, filters) the panel finds the same
  bar again (`bigTlSelectorFor`) or falls back to the summary.
- Planned next (separate releases): «Én per linje» (Gantt) switch and a belegg
  curve per day (from `beleggCaseDays(c, today, i, i+1)`).
