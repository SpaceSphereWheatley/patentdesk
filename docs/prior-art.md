# Mothold (prior art)

Read before changing `data.docs[]`, the claims' doc references or the
Mothold list UI.

## Data
`pt_sak_{id}.docs[]` holds `{ id: 'D1', ref, pubDate, effDate, title,
applicants, inventors, cpc, ipc, p, e, d, withdrawn, npl, url, retrieved }`
(`npl`/`url`/`retrieved` since schema 13, see below). The id is
**positional**: `D` + (index + 1), restored by `ensureSakDocs`. Each claim
points to docs by id: `noveltyDoc` (one) and `inventiveDocs` (up to
`MAX_INVENTIVE_DOCS`). The X/Y/A categories per doc are derived from the
claim assessment (`buildSearchReport`), never stored.

## D-numbers are locked after the first letter
Once a letter is sent (`lettersSent(history) > 0`, `docRemoveWithdraws`),
the applicant has the numbers, and rounds (`rounds[].docIds`) and objections
store them. Then:
- «Fjern» marks a doc «Ikke lenger relevant» (`withdrawDocAt`) instead of
  deleting and renumbering (`removeDocAt`).
- The order cannot be changed (`docMoveAllowed`).

## Changing the order (4.127.0)
Before the first letter, in Detaljer with two or more docs, each row has a
grip (`.mh-grip`) in front of the D-number: drag it, or Alt + ↑/↓ on it.
`DOC_MOVE` → `moveDocTo(docs, claims, from, to)` renumbers all docs and
rewrites every claim's `noveltyDoc`/`inventiveDocs`, so each claim keeps
pointing at the same document; the assessments are unchanged. One undo step
(`mode: 'docs'`), toast «D3 er nå D1». Edit state per row follows
(`mhEditingAfterMove`, `docIndexAfterMove`), also for the row whose field has focus. Free text that mentions «D2» is not rewritten. Not in
the Rapport view.

## Patent and NPL (4.128.0)
`npl: true` (schema 13) marks non-patent literature: an article, a web
page and the like (`docIsNpl`). The «Patent | NPL» switch in front of the
reference field sets it (`setDocKind`, action `DOC_FIELD_CHANGE` with
field `npl`).

| | Patent | NPL |
|---|---|---|
| `ref` | publication number | «Kilde», free text |
| Fields | Publisert, Prioritet/inng., Søker, Oppfinner, CPC/IPC, Tittel | Publisert, Hentet (`retrieved`), Tittel, URL (`url`) |
| ↗ | Espacenet (`espacenetUrl`) | `url`, only if `http(s)://` (`safeDocUrl`) |
| OPS ⤓ and auto lookup | yes | never (`opsAutoAction` → `'none'`; a reply that arrives after the switch is dropped, `opsResultApplies`) |
| Flags | P, E, D | P, D. E is cleared on the switch and by `ensureSakDocs`, and never suggested |
| AbS export (.xft) | yes | no (`absExportableDocs`) |
| «Sitert i andre saker» | yes | no (`buildCitationIndex`, `mhCitedFor`) |
| Rapport view, Søker column | Søker | empty (kept in data) |

- Patent fields on an NPL citation are hidden, not deleted, so switching
  back restores them. `url` and `retrieved` likewise stay on a patent.
- `nplDateWarning`: Hentet before Publisert shows a warning; the date is
  still saved.
- `nplCitationText` gives the line for the letter:
  `Kilde, «Tittel», URL (hentet dd.mm.åååå)`. Empty parts are left out. It
  appears as «Sitering» in the read view and is copied with a click.
- `url` is rendered via `esc` and only becomes an `href` through
  `safeDocUrl`; stored `url` is capped at `URL_MAX_LEN` (`capUrlText`) and
  `retrieved` must be an ISO date (`isoDateOrEmpty`), so imported files
  can't carry other shapes. Import (`normalizeImportSakDetails`) cleans
  `npl`, `url` and `retrieved` the same way and clears `e` on NPL.
- Migration 12 → 13 (`migrateDocNplFields`) adds `npl: false`, `url: ''`
  and `retrieved: ''` where missing.

Not covered: Kravkart's «+ Legg til» adds patents only. Tests:
`test/nplDocs.test.js`, `test/e2e/nplDocs.e2e.js`.
