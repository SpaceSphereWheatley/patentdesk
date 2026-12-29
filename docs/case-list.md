# Case list (`renderCaseList`)

The card list on the Hjem sub-lists and Alle saker (`#case-list`, `.case-card`).

## Keyboard

- The list is `role="list"`, the rows `role="listitem"` with `aria-keyshortcuts="m"`: **one Tab stop** (roving tabindex). The row with `tabindex="0"` is the one that last had focus; the others, and the ⏱/⋯ buttons, have `-1`.
- ↑/↓ move, Home/End jump, Enter opens the case (`openCaseRow`), «m» opens the ⋯ menu and focuses its first item. In the menu, Esc closes it and returns focus to the row; Tab out closes it too. Choosing an item returns focus to the row first, then runs the action.
- «Historikk» is also a ⋯ menu item, since ⏱ is no longer in the Tab order.
- The listener (`src/js/18-events-routing-cases.js`) handles arrows/Home/End/Enter/m only when `e.target` is the `.case-card` itself. Keys in ⏱/⋯ or an open menu (children of the card) are ignored.
- After a re-render, focus/tabindex stays on the same case id (focus is restored when it was anywhere inside the list); if the id is gone, the row at the same position is used (`rovingRowIndex`, clamped). Empty list: no rows, nothing to restore.
- Pure functions (`src/js/07-ui-nav-lists.js`, tested in `test/caseListKeys.test.js`): `caseRowLabel`, `caseRowDaysWords`, `clampRowIndex`, `nextRowIndex`, `rovingRowIndex`. Browser tests: `test/e2e/caseListKeys.e2e.js`. The keys are listed in the «?» dialog.

## aria-label

`case number, title[, Oppdrag|OP-sak], deadline …` (empty parts are dropped). The deadline follows its owner: Ny/Viderebehandling/Oppdrag/OP work phase = «frist …», Fristarkiv (application) = «søkerens svarfrist …», OP wait phase = «partenes frist …», Avsluttet = «avsluttet» with no deadline, no date = «ingen frist». Applications are decided with `isApplication(c)`.

## Motion

The focus halo (150 ms) and the open wash (`.go-open`, 0.6 s) sit inside `@media (prefers-reduced-motion: no-preference)` in `05-cards-track-medlesing.css`. The focus ring is the global `:focus-visible` rule; on the active-case row the halo is combined with its accent stripe.

## Row leaves the list and deadline change (v4.124.0)

- `renderCaseList` always redraws the list immediately. A snapshot of the previous render (`_caseListSnap`: list element, page+filter key, ids, due date and badge class per row) is used only for the same list and key (`caseListKey`, `rowSnapshotUsable`), so page switches and filter typing give no motion. The snapshot has no age limit: the dialogs in the status chain may stay open as long as they like.
- **One-shot marker (`_rowMark`).** Only an action that changes a case sets the marker: `dispatch` calls `markRow(payload.id)` for `ROW_MARK_ACTIONS` (`CASE_STATUS_CHANGE`, `CASE_EDIT` («Rediger»), `OP_UPDATE`, `CASE_COMPLETE_OPPDRAG`). The next `renderCaseList` uses it once (`takeRowMark`), and `dispatch` clears it after the action. Only the marked row moves; a redraw after a write from another tab or a storage event has no marker and gives no slide or highlight.
- **Leaving the list:** `rowsToGhost(prev, next, existing, marked)` = the marked case was in the list last time, is gone now, and still exists (deleted cases do not slide). The row copy (`.case-ghost`) is inert, `aria-hidden`, without `data-id`/`role`/`tabindex`, and is inserted at the same position after focus restore. The badge changes to the case as it is now (`leaveBadgeClass`: Fristarkiv = `theirs`, Avsluttet = closed) over 150 ms, then the row collapses over 180 ms (height + opacity). Ghosts do not count as rows: `setRovingRow` and the arrow-key listener skip `.case-ghost`, and they are removed at the next render.
- **New place after a deadline change (4.155.0, `src/js/07a-list-motion.js`):** «Rediger sak» redraws the list several times in one go, so nothing is played in `renderCaseList`. The first marked render calls `captureCaseMove` (row positions before the redraw), and `playCaseMove` runs once in the next animation frame, on the final list.
  - New place fully visible (`rowFullyInView`, `caseListBounds`: above the Arbeidsplan dock): the rows slide (`slideRows`, 180 ms).
  - Otherwise the old row fades where it stood, its neighbours close the gap, and a notice («… er flyttet ned i lista», 10 s, paused on hover/focus) offers «Vis» (`revealCaseRow`: scroll, focus, light). **The page never scrolls by itself.** The notice closes on page change, filter change or when the case leaves the list, and also appears with reduced motion.
  - Not in «Alle saker» (only the light), not when the place is unchanged, and it waits while another dialog is open (a status change from «Rediger sak»), so a cancelled status change still shows the move.
- **Deadline changed:** `dueChangedIds(prev, next, marked)` (the marked row was there before and its `dueDate` differs). The badge goes from the old to the new class (`days-badge-ease`, 300 ms) and the row gets `.case-due-changed` (0.7 s). **Deliberate deviation: the number in the badge is not animated**, only the colour; the number changes immediately.
- The badge class comes from `daysBadgeClass(c, days)`: Fristarkiv (application) and OP wait phase = `theirs` (never work), no date = `ok`.
- All motion is behind `prefers-reduced-motion: no-preference` (CSS and `_rowMotionOk()`); otherwise the list updates without a ghost. Dialogs still close synchronously.
