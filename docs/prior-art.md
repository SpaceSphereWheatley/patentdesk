# Prior art (mothold)

Read before changing `docs[]` in `pt_sak_*`, the Mothold section or its
helpers (`src/js/11-case-helpers-ops.js`, `src/js/13-cpc-prior-art-render.js`,
`src/js/14-case-events.js`).

## Stored shape
A case's `docs[]` holds one object per citation, normalised by
`ensureSakDocs` (unknown keys are dropped, so a new field must be added
there):

`{ id: 'D1', ref, pubDate, effDate, title, applicants, inventors, cpc, ipc,
p, e, d, withdrawn, npl, url, retrieved }`

- `id` is positional (`D1`, `D2`, …). Before the first letter, removing a
  citation renumbers the rest; after it, «Fjern» marks it `withdrawn`.
- Rounds (`rounds[].docIds`) store only the ids, never the citation itself.
- Dates are ISO strings.

## Patent and NPL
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

Not covered: Kravkart's «+ Legg til» adds patents only.

Tests: `test/nplDocs.test.js`.
