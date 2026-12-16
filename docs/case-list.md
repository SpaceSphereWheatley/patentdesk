# Saklista (`renderCaseList`)

Kortlista på Hjem-underlistene og Alle saker (`#case-list`, `.case-card`).

## Tastatur

- Lista er `role="list"`, radene `role="listitem"`: **ett Tab-stopp** (roving tabindex). Raden med `tabindex="0"` er den som sist hadde fokus; resten har `-1`, og det har også ⏱/⋯-knappene.
- ↑/↓ flytter, Home/End hopper, Enter åpner saken (`openCaseRow`), «m» åpner ⋯-menyen og flytter fokus til første menyvalg.
- Lytteren (`src/js/18-events-routing-cases.js`) reagerer bare når `e.target` er selve `.case-card`. Taster i ⏱/⋯ eller en åpen meny (barn av kortet) ignoreres.
- Etter en ny render beholdes fokus/tabindex på samme sak-id; er den borte, brukes raden på samme plass (`rovingRowIndex`, klemt). Tom liste: ingen rader, ingenting å gjenopprette.
- Rene funksjoner (`src/js/07-ui-nav-lists.js`, testet i `test/caseListKeys.test.js`): `caseRowLabel`, `caseRowDaysWords`, `clampRowIndex`, `nextRowIndex`, `rovingRowIndex`.

## aria-label

`saksnummer, tittel[, Oppdrag|OP-sak], frist …`. Fristen følger eieren: Ny/Viderebehandling/Oppdrag/OP-arbeidsfase = «frist …», Fristarkiv (søknad) = «søkerens svarfrist …», OP-ventefase = «partenes frist …», Avsluttet = «avsluttet» uten frist, uten dato = «ingen frist». Søknad avgjøres med `isApplication(c)`.

## Bevegelse

Fokusglorie (150 ms) og åpne-fargeskiftet (`.go-open`, 0,6 s) ligger i `@media (prefers-reduced-motion: no-preference)` i `05-cards-track-medlesing.css`. Fokusringen er den globale `:focus-visible`-regelen.

## Rad som forlater lista og fristendring (v4.124.0)

- `renderCaseList` tegner alltid lista straks. Et bilde av forrige render (`_caseListSnap`: liste, side+filter-nøkkel, id-er, frist og merkeklasse per rad) brukes bare for samme liste og nøkkel (`caseListKey`, `rowSnapshotUsable`), så sidebytte og filtertasting gir ingen bevegelse. Bildet har ingen aldersgrense: dialogene i statuskjeden kan stå åpne så lenge de vil.
- **Engangsmerke (`_rowMark`).** Bare en handling som endrer saken setter merket: `dispatch` kaller `markRow(payload.id)` for `ROW_MARK_ACTIONS` (`CASE_STATUS_CHANGE`, `CASE_EDIT` (Rediger), `OP_UPDATE`, `CASE_COMPLETE_OPPDRAG`). Neste `renderCaseList` bruker det én gang (`takeRowMark`), og `dispatch` nullstiller det etter handlingen. Bare den merkede raden får bevegelse; en omtegning etter en skriving fra en annen fane eller et storage-event har ikke merke og gir ingen glid eller lys.
- **Forlater lista:** `rowsToGhost(prev, next, finnes, merket)` = den merkede saken sto der sist, er borte nå, og saken finnes fortsatt (slettede saker glir ikke). Kopien av raden (`.case-ghost`) er inert, `aria-hidden`, uten `data-id`/`role`/`tabindex`, og settes inn på samme plass etter fokusgjenopprettingen. Merket skifter til saken slik den er nå (`leaveBadgeClass`: Fristarkiv = `theirs`, Avsluttet = lukket) på 150 ms, så lukkes raden på 180 ms (høyde + opasitet). Spøkelser teller ikke som rader: `setRovingRow` og piltastlytteren hopper over `.case-ghost`, og fjernes ved neste render.
- **Frist endret:** `dueChangedIds(prev, next, merket)` (den merkede raden var der før, `dueDate` er annerledes). Merket går fra gammel til ny klasse (`days-badge-ease`, 300 ms) og raden får `.case-due-changed` (0,7 s). **Bevisst avvik: tallet i merket animeres ikke**, bare fargen; tallet skifter med en gang.
- Klassen på merket kommer fra `daysBadgeClass(c, days)`: Fristarkiv (søknad) og OP-ventefase = `theirs` (aldri arbeid), uten dato = `ok`.
- All bevegelse er bak `prefers-reduced-motion: no-preference` (CSS og `_rowMotionOk()`); ellers oppdateres lista uten spøkelse. Dialoger lukkes fortsatt synkront.
