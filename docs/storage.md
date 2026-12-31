# Storage, tabs, export and import

Read before adding a write path, or changing export, import, snapshots or the
work file.

## Writes and tabs
All localStorage writes go through `pdSetItem`/`pdRemoveItem`
(`src/js/05-storage.js`; `test/dataSafety.test.js` fails on any other). The first tab
holds the Web Lock `patentdesk-writer`; another tab is read-only (`isReadOnlyTab()`):
those two write nothing, `_fsWriteText`, snapshots and usage flushing refuse, and
`dispatch` runs only `READ_ONLY_VIEW_ACTIONS` (`src/js/09c-tab-lock-banners.js`). New
write paths (files, IndexedDB) must check `isReadOnlyTab()`. The banner row
`#pd-banners` (read-only, storage %, data folder, new version) sits under the active page's top bar.

## Export, snapshots and the work file
Export files, snapshots and the work file carry `schemaVersion` and `appVersion`
(`makeExportPayload`). A file with a newer `schemaVersion` (`importSchemaCheck`)
gets a warning in the import dialog (`importNewerNotice`); a newer work file is
neither loaded nor overwritten (`_wfSync`). `workFileSignature` ignores both fields.

## «Slett alt» and the picked document folder
The folder handle for the case folders lives in its own IndexedDB database
(`patentdesk_folder`, `src/js/20a-doc-panes.js`). «Slett alt» forgets it for both
choices (`dpForgetFolder`). An import that replaces everything keeps it: the folder
belongs to the machine, not to the data.
