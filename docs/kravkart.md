# Kravkart tab

Read before changing the Kravkart tab or IPRally import.

The «Kravkart» tab (`src/js/04d-claimchart.js` pure logic, `src/js/20b-claimchart-tab.js`
UI) reads the newest `IPRally_*_YYYY-MM-DD_HHMM*.xlsx` search export from the case
folder and suggests D1 + D2. It stores nothing on its own (no `SCHEMA_VERSION` impact); the one write is the «+ Legg til» button, which appends a document (`ref` only, via `addCitedDoc`, action `DOC_ADD_FROM_CHART`, one undo step) to `docs[]` in `pt_sak_{id}` unless `citedDocIdFor` finds it already there.
