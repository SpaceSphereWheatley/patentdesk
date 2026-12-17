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
- Content: `timelineDetailModel` (pure, `src/js/05-storage.js`, raw text). The
  adapter `bigTlDetailInput` (`src/js/15-home-timeline.js`) gathers the values from
  the bar and the case; `bigTlDetailRender` builds the HTML, **every text through
  `esc`**. The status track is `trackHtml(c)`, the same as in the case rows.
- Hover or keyboard focus selects a bar; when the mouse or focus leaves it the
  panel shows the summary (`timelineSummaryModel`/`timelineSummaryText`: cases in
  the view, overdue, due within 7 days; history bars and the applicant's
  deadlines — Fristarkiv, OP wait phases — are not counted; a case that costs
  nothing in belegg — sent to medlesing, Prioritet past its real deadline — is
  counted but not as overdue or soon). The panel is only redrawn when the
  selection changes (it is an `aria-live` region).
- The panel has a **fixed height** (230 px, `.big-tl-detail`; the header has a minimum height so the collapsed panel is also the same height with a case and with the summary) and the note is cut
  at 4 lines (`-webkit-line-clamp`; the full note is on the case page): the panel
  must never resize the track, or the bar under the mouse moves, the panel flips
  to the summary and back on every mouse move. Keep it that way.
- Leaving (`handleLeave(panel)` in `src/js/19-events-modal-home.js`): `'keep'` for a
  drag in progress and for Tab from one bar to another (no summary in between);
  `'mouse'` when the mouse leaves a bar — the bar with keyboard focus if there is
  one, else the summary; otherwise the summary (focus left the bars).
- Layout: two columns. Left: status track, whose deadline it is, the note (max 4
  lines). Right: the fields in a 2-column grid (Frist, Planlagt ferdig,
  Arbeidsvindu, Belegg), then the hints. Everything must fit without overflow, also
  for a buffered Ny case and a postponed Viderebehandling case at 820 px wide
  (`overflow` test in `test/e2e/bigTimeline.e2e.js`); nothing can be scrolled.
- Focus moving into the panel (Tab to ▾, or a click on it) never redraws the panel
  (`'keep'`), or the button would vanish before it gets focus or the click. Tab
  from ▾ out of the panel gives the summary. `bigTlDetailRender` puts focus back on
  the new ▾ when a redraw replaced a focused one.
- A click on a bar opens the case, as everywhere else; the panel has no «Åpne sak»
  button and no pinning (owner's decision, 4.126.0).
- Facts that need the case (whose turn, OP phase, belegg days and reason, work
  window — none for a case sent to medlesing) come from `timelineCaseFacts`.
- After the track is redrawn (drag, Alt+arrows, filters) the panel finds the same
  bar again (`bigTlSelectorFor`) or falls back to the summary.
- The ▾ before the title collapses the panel; `pt_big_tl_detail_collapsed`
  (`'1'` collapsed, written with `_lsSet` → `pdSetItem`), device-local.
- Planned next (separate releases): «Én per linje» (Gantt) switch and a belegg
  curve per day (from `beleggCaseDays(c, today, i, i+1)`).
