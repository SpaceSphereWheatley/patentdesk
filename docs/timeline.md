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
