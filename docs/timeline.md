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
  and reason, and the work window (none for a case sent to medlesing).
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
  counted but not as overdue or soon). The panel is only redrawn when the
  selection changes (it is an `aria-live` region).
- A click on a bar opens the case, as everywhere else. No pinning (owner's decision).
- **Fixed height** (260 px, `.big-tl-detail`): the panel must never resize the
  track, or the bar under the mouse moves, the panel flips to the summary and back
  on every mouse move. The note is cut at 4 lines (`-webkit-line-clamp`; the full
  note is on the case page).
- Layout: left column: status track, whose deadline it is, the note. Right: the
  fields in a 2-column grid (Frist, Planlagt ferdig, Arbeidsvindu, Belegg). The hints
  run full width under both. Nothing may overflow: the worst case (Prioritet,
  «Ikke fordelt», buffer, long title, 6-line note) is tested at 820, 1024×600 and
  1440 wide in `test/e2e/bigTimeline.e2e.js`; nothing can be scrolled.
- Leaving (`handleLeave(panel)` in `src/js/19-events-modal-home.js`): `'keep'` for a
  drag in progress and for Tab from one bar to another (no summary in between);
  `'mouse'` when the mouse leaves a bar — the bar with keyboard focus if there is
  one, else the summary; otherwise the summary (focus left the bars).
- After the track is redrawn (drag, Alt+arrows, filters) the panel finds the same
  bar again (`bigTlSelectorFor`) or falls back to the summary.
- Planned next (separate releases): «Én per linje» (Gantt) switch and a belegg
  curve per day (from `beleggCaseDays(c, today, i, i+1)`).
