# Kravkart tab

Read before changing the Kravkart tab or IPRally import.

The «Kravkart» tab (`src/js/04d-claimchart.js` pure logic, `src/js/20b-claimchart-tab.js`
UI) reads the newest `IPRally_*_YYYY-MM-DD_HHMM*.xlsx` search export from the case
folder and suggests documents that together cover claim 1. It stores nothing on its own (no `SCHEMA_VERSION` impact); the one write is the «+ Legg til» button, which appends a document (`ref` only, via `addCitedDoc`, action `DOC_ADD_FROM_CHART`, one undo step) to `docs[]` in `pt_sak_{id}` unless `citedDocIdFor` finds it already there.

The choice is a list (`_kk.sel`), ticked with checkboxes, not stored. Nothing
chosen: the best pairs (`kkRankPairs`); otherwise the best next document
(`kkBestNext`, the chosen ones counted as one). A click on a suggestion only
adds (`kkSelAdd`). Table rows never move when ticked (`kkTableDocs`).
«Velg motholdene» at the top (`_kkRenderCase`, 4.145.1) adds the case's
mothold to the choice in D order (`kkCaseSel`; `docMatchKey`, so A1 and B1 are
both ticked). Withdrawn ones are skipped; patents not in the export are named
beside the button («D3 er ikke i eksporten»), NPL separately («D2 er NPL», never
in an export, 4.145.2). Only NPL: the text, no button. No mothold in use: neither.
«D1»/«D2» on a chip means the case's `docs[]` (`kkMothold`, matched on
`docMatchKey`, no kind code). The only «D2» about the choice is the heading
«Beste D2 for …» (owner's wording). A mothold is never hidden by the filter.
