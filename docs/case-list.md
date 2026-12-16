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
