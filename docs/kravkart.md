# Kravkart tab

Read before changing the Kravkart tab or IPRally import.

The «Kravkart» tab (`src/js/04d-claimchart.js` pure logic, `src/js/20b-claimchart-tab.js`
UI) reads the newest `IPRally_*_YYYY-MM-DD_HHMM*.xlsx` search export from the case
folder and suggests two documents. It stores nothing on its own (no `SCHEMA_VERSION` impact); the one write is the «+ Legg til» button, which appends a document (`ref` only, via `addCitedDoc`, action `DOC_ADD_FROM_CHART`, one undo step) to `docs[]` in `pt_sak_{id}` unless `citedDocIdFor` finds it already there.

The pick in the tab is «Valg 1»/«Valg 2» (`_kk.d1`/`_kk.d2` in the code), never
«D1»/«D2»: those numbers mean the case's `docs[]` only. `kkMothold` matches on
`docMatchKey` (no kind code) and drives the `.kk-mot` chips, the copy text
(`kkDocLabel`) and the «never hide a mothold» rule in `kkTableDocs`.
If both picks match the same mothold (A1 and B1), the copied text adds
«(Valg 1)»/«(Valg 2)» to the number.
