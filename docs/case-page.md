# Case page: tab row, «Fokus», sections

Read before changing the tab row, the case header, focus mode or the sections on Oversikt.

## Tab row (`#dp-bar`, `src/css/06-case-detail.css`, `src/js/20a-doc-panes.js`)
- First element in `#view-sak`, sticky at the top. The tabs (Oversikt, Kravkart, Dokumenter) and the «Fokus» button stand at the **same place on every tab**, at the top and scrolled (`test/e2e/caseTabRow.e2e.js`). Don't give a tab its own size, margin or position for them.
- The strip `#sak-tabs` is hidden when only Oversikt exists (`sakTabsVisible`); the row itself always stays, because «Fokus» is in it.
- When the case header is scrolled past (`is-head-out`, `initSakHeadObserver`) or hidden (focus), the row shows «Tilbake», case number and status (`#dp-id`), and on Oversikt and Kravkart «Saksmappe», the forward button and «Lagret» (`#dp-case`). Dokumenter has the pane controls there instead.
- `#dp-prog` (progress, Oversikt only, `has-checklist` for applications, claims with `has-summary`) and «Lagret» show what fits: the rest wraps to a second line that is clipped. Other parts give way by row width (`@container`).
- The side margins are painted with `box-shadow` from `--page-x` (set on `.main-content`); a negative margin would count as horizontal overflow.
- `#sak-docs-sync-note` in the «Saksmappe» list says when the browser refused access to the folder. Only a click on «Synk mappe» shows it, never opening a case; `_dpFolderNote` clears it on access, a new folder, or when the case is left.
- The status menu and the «Saksmappe» list exist once and are moved to the button that was pressed.

## «Fokus» (`docLayout.focus`, `_dpApplyFocus`)
- Applies to the whole case page, all tabs and the next case, and is remembered (`pt_doc_layout`).
- Hides the case header, folds the sidebar (only when focus is turned on or off, so a menu the user opens stays; `pt_drawer_collapsed` is not touched) and hides yellow banners. The deadline block, read-only and red storage banners are never hidden.
- The sidebar is not folded by the Dokumenter tab itself.

## Sections on Oversikt (`.sak-phase`, `src/js/12-case-render.js`)
- Order: Vurdering, Klasser, Notater og stikkord, Sjekkliste. What the examiner works in most is first, so the claims table stays on the first screen; the order is not the work order, so the sections have no numbers.
- `data-phase` is the key of the stored open/closed choice (`pt_phases_collapsed`), so the old names stay: `gransking` is Klasser, `saken` is Notater og stikkord.
- Default (`isPhaseCollapsed`): all open; in Viderebehandling Klasser and Sjekkliste are closed. A manual choice always wins, kept apart for Viderebehandling.
- Sjekkliste (`checklistHtml`) shows every template group in template order, one fold each. Groups without items are hidden, and so is the section when nothing is left. OP cases have their own checklist under the OP panel.
- `CHECKLIST_LABEL_FIXES` corrects (or, with `to: null`, drops) old default items when a saved template is read. Sending is recorded by medlesing and «Brev sendt», so the checklist has no items for it.

## Checklist warning when sending (`sendWarnLines`, `showSendWarn`)
- A yellow box in the dialogs already used: «Send til medlesing» from Ny (not when editing a medlesing), «Brev sendt» from Ny, and «Avgjør» in Viderebehandling, or the deadline dialog when «Avgjør» was not used. Shown once per send.
- Ny lists the template groups with open items; Viderebehandling uses the reply checklist (`RESPONSE_CHECKLIST`) for the round. Never for Oppdrag, OP cases, «Svar mottatt» or closing a case outside «Avgjør».
- It only informs: no button is disabled and nothing is stored.
