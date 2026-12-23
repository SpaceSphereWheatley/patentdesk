# Kravkart tab

Read before changing the Kravkart tab or IPRally import.

The «Kravkart» tab (`src/js/04d-claimchart.js` pure logic, `src/js/20b-claimchart-tab.js`
UI) reads the newest `IPRally_*_YYYY-MM-DD_HHMM*.xlsx` search export from the case
folder and suggests documents that together cover claim 1. It stores nothing on its own (no `SCHEMA_VERSION` impact); the one write is the «+ Legg til» button, which appends a document (`ref` only, via `addCitedDoc`, action `DOC_ADD_FROM_CHART`, one undo step) to `docs[]` in `pt_sak_{id}` unless `citedDocIdFor` finds it already there.

The choice is a list (`_kk.sel`), ticked with checkboxes, not stored. Nothing
chosen: the best pairs (`kkRankPairs`); otherwise the best next document
(`kkBestNext`, the chosen ones counted as one). A click on a suggestion only
adds (`kkSelAdd`). Table rows never move when ticked (`kkTableDocs`).
«D1»/«D2» on a chip means the case's `docs[]` (`kkMothold`, matched on
`docMatchKey`, no kind code). The only «D2» about the choice is the heading
«Beste D2 for …» (owner's wording). A mothold is never hidden by the filter.
