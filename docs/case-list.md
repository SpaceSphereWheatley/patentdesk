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
