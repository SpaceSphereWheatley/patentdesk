# Updater and Start-Apper.ps1

Read before changing «Se etter oppdatering», the install flow or `Start-Apper.ps1`.

## «Se etter oppdatering» — install
«Se etter oppdatering» (`src/js/17-cpc-search-misc.js`) can also **install**: when
the page runs on `http://localhost` and `Start-Apper.ps1` answers
`GET /update/ping` (`canApply`), a new version shows «Installer». One click
downloads `PatentDesk.html` from `main`, checks it (`isPatentDeskFile`) and
`POST`s it to `/update/apply`; the server (same-origin only, ≤ 5 MB, DOCTYPE +
`APP_VERSION` check, never older than the installed one) finds `PatentDesk.html`
(next to the script, else in exactly one subfolder; otherwise it refuses) and swaps it in with
`File.Replace` (restoring the old file if the swap fails) and keeps the old file
as `PatentDesk.previous.html` (not served; roll back by renaming), then the page
reloads. `test/updateServer.test.js` checks the script's guards as text. Never installs or downloads without a click; stores
nothing (no `SCHEMA_VERSION` impact). An old script (404) falls back to
«Last ned». The running server can't update itself: `.ps1` changes are manual.

## Check at startup
`checkUpdateOnStart` (bootstrap) checks once per page load, after the first
render, and stores nothing. Only a newer version shows anything: a banner in
`#pd-banners` (`pdUpdateBanner`, `src/js/09c-tab-lock-banners.js`) with
«Installer» or «Last ned», «Hva er nytt» and «Ikke nå» (hidden until the next
start). Offline and errors are silent. Read-only tabs don't check. The banner
waits for the next page change if the page is scrolled, and is hidden in the
Dokumenter tab and «Fokus». The banner and the menu share `_updBusy`, so only one install or
download runs at a time (a second install would overwrite
`PatentDesk.previous.html` with the new version). The check is skipped when `navigator.webdriver` is
true, so browser tests don't depend on the version on `main`;
`test/e2e/updateBanner.e2e.js` turns that off.

## `Start-Apper.ps1`
Optional local server (Windows PowerShell), shared by PatentDesk and other HTML apps: serves its own folder and subfolders on `http://localhost:8080` (all apps share that origin and its browser storage), case documents under `/docs?root=&case=&file=`, a file list of a case folder under `/docs/list?root=&case=`, and app updates under `/update/ping` and `POST /update/apply` (target: `PatentDesk.html` next to the script, else in exactly one subfolder — `Find-PatentDeskFile`). `-Page <path>` (relative to the script folder, default `PatentDesk.html`) picks the page; each app opens in its own Edge app window (`--app`), or an open window of it is brought to the front instead (`Show-OpenWindow`; matched by title: the page's `<title>`, or for PatentDesk a title ending in ` — PatentDesk`, so keep `document.title` in that format); an invalid page shows an error. Serve only the owner's own apps: every app shares the origin and can read the `pt_*` data (owner decision 2026-12; a port per app was not needed). The server records its PID, start time, script version and script path in `%TEMP%\Start-Apper.server` and keeps that file open so cleanup can't delete it; a launch attaches to that server without contacting it when version and path match, and otherwise replaces only that process (plus any old `Start-PatentDesk.ps1`). Formerly `Start-PatentDesk.ps1`.
