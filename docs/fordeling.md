# Til fordeling (SharePoint bookmarklet)

Read before changing «Til fordeling», the bookmarklet or its message format.
It parses messages from another window: treat changes as security-relevant
(reviewer on opus).

«Til fordeling» (`src/js/04e-fordeling.js` pure logic and the bookmarklet,
`src/js/20c-fordeling.js` popup) shows the SharePoint list behind «Lenke til nye
saker» (`pt_case_source`). The app can't fetch it itself (CSP `connect-src`,
CORS, Entra login), so «Hent fra SharePoint» opens the page with `window.open`
and the owner clicks the bookmarklet «Send til PatentDesk» (`fdBookmarklet`,
made into a `javascript:` URL by `fdBookmarkletHref` with the app origin baked
in). It reads the page's own list web part and view over SharePoint REST
(read only; POST only to `contextinfo` and `RenderListDataAsStream`) and
`postMessage`s `{pdFordeling: FD_VERSION, list, view, fields, rows}` to the
opener. The app accepts only the configured page's origin **and** the window it
opened (`fdAcceptMessage`), validates and caps it (`fdParsePayload`), acks so
the bookmarklet closes the window, and keeps the table in memory only (no
`SCHEMA_VERSION` impact). Bump `FD_VERSION` when the message changes; an older
bookmarklet then gets «utdatert». «Opprett sak» only prefills «Legg til sak»
(`fdRowPrefill`: «yyyy nnnn», Saksbeskrivelse, Leveringsfrist, Ny, Ikke
tildelt). Needs an http(s) origin (Start-Apper), not `file://`.

The app can't see the favourites bar, so a successful fetch is the proof that
the bookmarklet is installed: `pt_fd_bm_ok` (device-local, not exported) then
stores `FD_VERSION`, and nothing from the list. `fdSetupOpen` keeps the
bookmarklet box closed from then on, also after a reload; its heading stays. The
box opens again when `FD_VERSION` is bumped or the bookmarklet is outdated.

The button by «Legg til saker» follows `fdOpenButton`: under `file://` it is a
direct link (label from the settings, `noopener`, no popup); with an http(s)
origin it is «Til fordeling» and opens the popup, which has no separate link to
the page.
