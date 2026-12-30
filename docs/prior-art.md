# Mothold (prior art)

Read before changing `data.docs[]`, the claims' doc references or the
Mothold list UI.

## Data
`pt_sak_{id}.docs[]` holds `{ id: 'D1', ref, pubDate, effDate, title,
applicants, inventors, cpc, ipc, p, e, d, withdrawn, npl, url, retrieved }`
(`npl`/`url`/`retrieved` since schema 13, `publisher`/`passage` since
schema 14, see below). The id is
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
The rows slide to their new places (`slideRows`, 180 ms, 4.155.0); after a drag
(`dragged` in the payload) only the other rows do. «Angre» does not slide.

## Mothold per krav, uansett utfall (4.132.0)
The chips in Vurdering show which docs the assessment was made against,
also when the claim has novelty / inventive step. Pure functions in
`src/js/11-case-helpers-ops.js`, tests in `test/claimDocBasis.test.js`.

- **Nyhet.** `noveltyDoc` is one doc per **independent** claim, shown and
  pickable at ✓, ✗ and not assessed. A dependent claim follows the independent
  claim it depends on (`claimNoveltyDocId`, read-only chip, nothing stored).
  Old data: if the independent claim has no pick, a dependent's own stored
  `noveltyDoc` still counts. No migration.
- **Exception: claims not assessed («i.v.», 4.142.0, `docs/claims.md`).** They
  show no docs, give no category and can't be picked for or copied to/from. A
  dependent claim assessed anyway under such a claim picks its own novelty doc
  (`claimOwnsNoveltyDoc`), with seed and `C` like an independent claim, and its
  own dependents follow it. Its pick never fills other claims, and the first
  pick never fills a claim that is «i.v.».
- **Default.** The first novelty pick (`act_CLAIM_DOC_TOGGLE`) is copied to the
  other independent claims without a pick (`fillEmptyNoveltyDocs`); a pick
  already there is never overwritten.
- **Oppfinnelseshøyde.** `inventiveDocs` is seeded with the novelty doc
  (`toggleClaimDoc`). The seed follows a changed or removed novelty doc only
  while it is untouched (empty, or exactly the previous novelty doc). An E doc
  is not seeded. Up to `MAX_INVENTIVE_DOCS`; pickable at ✓ too. A claim without
  novelty still inherits the novelty doc (locked).
- **Categories unchanged.** X/Y/A (`claimDocCategory`) count only when the
  field is ✗, so a doc on a claim that holds gives «A», never «X». For a
  dependent claim without novelty, X follows `claimNoveltyDocId`.
- **Only the very first pick fills.** `act_CLAIM_DOC_TOGGLE` fills the other
  independent claims only when no independent claim had a novelty doc before
  (`anyIndependentNoveltyDoc`), so a later pick, or a deliberate clear on one
  claim, is never overwritten. «Som krav n» / `C` (`copyClaimDocsFromAbove`)
  goes through `setClaimNoveltyDoc` like a pick, so it seeds inventive too.
- **Inventive on a claim without novelty is locked**; the action refuses a pick
  there (`canCopyClaimDocs`), not just the UI.
- **Dependent claims** (apart from the exception above) get no novelty pick and no seed: their novelty chip
  follows the independent claim, and their `inventiveDocs` stay their own
  (empty until picked). Switching a claim from dependent to independent does
  not fill it; pick or copy a doc. A dependent's stale stored `noveltyDoc`
  (old data) shows only while its independent claim has no pick.
- **Rounds.** Snapshots keep each claim's stored `noveltyDoc`
  (`roundClaimVerdicts` copies it as before). Where a round is *read* (the
  drawer lines, objection docs, the letter check) a dependent claim follows its
  independent claim (`claimNoveltyDocId`).
- «Som krav n» / key `C` copies novelty only onto claims that pick their own (`claimOwnsNoveltyDoc`);
  inventive copy is allowed unless the claim lacks novelty.

## Dates against the application (4.154.0)
- `suggestDocFlags` gives P and E from the dates. E is suggested only for NO,
  EP, WO or an unrecognised number (`docMayBeE`, patentloven § 2 third ledd),
  and `eAuto` is true only for NO.
- `autoDocFlags` sets P and E (NO only) when `pubDate`/`effDate` or the
  application's filing/priority date changes. A flag is touched only when the
  conclusion from the dates or the number changes, so a manual click stays.
  A changed number is handled when it is committed (`mhRefAutoFlags`). After an
  «Erstatt» lookup the flags follow the new dates. Never after the first
  letter. No stored data change.
- E set this way removes the doc from `inventiveDocs`; then the toast has
  «Angre».
- `docDateWarning` (`.mh-late`, edit list only, not Rapport) warns when the
  document is not published before the filing date and is neither marked E nor
  an E candidate (a NO/EP/WO patent without its own date may be one, so
  nothing is said). A partial NPL date that straddles the filing date asks for a
  check. Tests: `test/docFlagSuggest.test.js`.

## Patent and NPL (4.128.0)
`npl: true` (schema 13) marks non-patent literature: an article, a web
page and the like (`docIsNpl`). The «Patent | NPL» switch in front of the
reference field sets it (`setDocKind`, action `DOC_FIELD_CHANGE` with
field `npl`).

| | Patent | NPL |
|---|---|---|
| `ref` | publication number | «Forfatter/organisasjon», free text (was «Kilde») |
| Fields | Publisert, Prioritet/inng., Søker, Oppfinner, CPC/IPC, Tittel, Relevante deler (`passage`, 4.151.0) | Utgiver (`publisher`), Publisert, Hentet (`retrieved`), Tittel, URL (`url`), Relevante deler (`passage`) |
| ↗ | Espacenet (`espacenetUrl`) | `url`, only if `http(s)://` (`safeDocUrl`) |
| OPS ⤓ and auto lookup | yes | never (`opsAutoAction` → `'none'`; a reply that arrives after the switch is dropped, `opsResultApplies`) |
| Flags | P, E, D | P, D. E is cleared on the switch and by `ensureSakDocs`, and never suggested |
| AbS export (.xft) | yes | no (`absExportableDocs`); tried in 4.134.0 with the citation line as value, but AbS and SANT do not accept it, rolled back in 4.134.2 |
| «Sitert i andre saker» | yes | no (`buildCitationIndex`, `mhCitedFor`) |
| Rapport view | Number, date, Søker; Relevante deler on its own line when filled (`.mr-passage`) | the whole citation as one field (`nplCitationText`, click copies); Søker kept in data |

- Patent fields on an NPL citation are hidden, not deleted, so switching
  back restores them. `url` and `retrieved` likewise stay on a patent.
- `nplDateWarning`: Hentet before Publisert shows a warning; the date is
  still saved.
- `nplCitationText` gives the line for the letter, after Patentretningslinjene
  del B kap. IV pkt. 4.2 (WIPO ST.14), 4.133.0:
  `FORFATTER. Tittel. Utgiver, dato [Hentet ÅÅÅÅ.MM.DD fra internett]. (URL) Relevante deler: …`.
  - The author is shown in capitals (`toLocaleUpperCase('nb')`); the stored
    `ref` is unchanged. A part ends in «.» unless it already ends in `.`, `?`
    or `!` (`citeSentence`). Empty parts are left out with their punctuation.
  - Empty `retrieved` gives the placeholder `[Hentet ÅÅÅÅ.MM.DD fra internett]`
    so it is not forgotten. A mothold with nothing filled in gives `''`.
  - It appears as «Sitering» in the read view and as one field in Rapport;
    both copy it with a click.
- NPL `pubDate` may be a year (`2002`), a month (`2022-09`) or a full date
  (`partialDateFromInput`). `formatCiteDate` writes «2002», «september 2022»
  or `2019.06.07`. Flag suggestion P counts a partial date only when the whole
  period (`partialDateRange`) lies in [priority, filing); `nplDateWarning`
  compares Hentet with the first day of the period. Patents keep full dates.
- A partial `pubDate` is kept when an NPL is switched back to patent (no field
  is lost), but the patent field takes full dates only: it shows the value and
  rejects it until a full date is typed. E counts it only when the whole period
  is on or after filing.
- `publisher` and `passage` are free text (`capCiteText`, `CITE_MAX_LEN`),
  edited with `.mh-cite-inp`. `publisher` is hidden but kept on a patent;
  `passage` is shown on both kinds (4.151.0).
- In the .xft, `passage` is a new line under the categories in
  `yellow-sticker-content` (`absStickerText`), without a label; the owner has
  verified that AbS and SANT accept the line break. With no assessed claims the
  sticker holds only the passage. An OPS reply never touches `passage`.
  «Erstatt» empties it at the click (`closeMhReplace`), before the lookup, so
  it is gone also when the lookup fails, and text typed while waiting is kept.
  The dialog says so (`mhReplaceText`).
- `url` is rendered via `esc` and only becomes an `href` through
  `safeDocUrl`; stored `url` is capped at `URL_MAX_LEN` (`capUrlText`) and
  `retrieved` must be an ISO date (`isoDateOrEmpty`), so imported files
  can't carry other shapes. Import (`normalizeImportSakDetails`) cleans
  `npl`, `url` and `retrieved` the same way and clears `e` on NPL.
- Migration 12 → 13 (`migrateDocNplFields`) adds `npl: false`, `url: ''`
  and `retrieved: ''` where missing. Migration 13 → 14 (`migrateDocCiteFields`)
  adds `publisher: ''` and `passage: ''`. Old NPL text in «Kilde» stays in `ref`
  (and is shown in capitals in the citation until the owner splits it).

Not covered: Kravkart's «+ Legg til» adds patents only. Tests:
`test/nplDocs.test.js`, `test/nplCitation.test.js`, `test/e2e/nplDocs.e2e.js`.

## Row layout in narrow lists (4.129.1)

- A row needs about 610 px on one line: the reference column is a fixed `18rem`
  (4.128.0), so a long number such as «WO 2020/123456 A1» is never cut.
- `.mh-list` is a size container (`container-type: inline-size`). Below 640 px of
  list width (Vurdering in a ~1024 px window or smaller, a half screen, mobile) the
  row breaks into lines: D-number, reference and «×» on the first line; categories,
  flags, «Ferdig» (its own width) and the details below. The rule comes after the
  720 px media rule in `src/css/06-case-detail.css`, so it wins where both apply.
- Tests: `test/e2e/nplDocs.e2e.js` (1400, 1024 and 960 px: no overflow, number not
  cut, «×» on the first line) and `test/e2e/claimMapping2b.e2e.js` (no horizontal
  overflow in Vurdering at 960 px).

## Application numbers in OPS (4.131.0)

A mothold `ref` is always a **publication** number. OPS looks up publications
only, so an application number such as `US14647780A` (US 14/647,780) gives 404.

- `opsAppNumber(ref)`: US with 8 digits (series + serial) or EP with 8 digits,
  kind code ignored; otherwise `null` (WO is not supported). An 8-digit US
  number can also be a granted patent, so the app never guesses: it looks up
  the publication first and only after a `notfound` offers the application
  lookup (`opsOffersAppLookup`; never for NPL).
- Dialog `#mh-app-backdrop` (`openMhApp`, `mhAppOk`): step 1 asks, step 2 lists
  the publications (`opsFetchApps` → `parseOpsAppHits`, earliest first, default
  selection). «Bruk» sets the field to the chosen publication and runs the
  normal fetch (`mhOpsFetch`), in the mode of the lookup that gave 404:
  `replace` after «Erstatt» (4.151.1), else `fill`. Nothing is saved before «Bruk»; a
  changed number drops the result. No hits: `opsErrorMessage('appnone')`.
- `opsFetchApps` calls `published-data/search/biblio?q=ap=<CC><number>`
  (CQL), with only the `Authorization` and `Accept` headers (a custom header such
  as `X-OPS-Range` caused a CORS preflight and a «no contact» error, 4.131.2).
  **Not verified against live OPS** at release: check the query form
  and that the year-less number matches (docdb application numbers may carry a
  filing year).

The dialog is not offered in a read-only tab, when a newer lookup is pending, or when the field no longer holds the looked-up number. Esc closes it (`closeAllBackdrops`). Undated hits sort last.

While OPS answers, the list shows three grey placeholder rows (`.mh-app-skel`, `aria-busy`, pulse only without `prefers-reduced-motion`), the text says «Slår opp …» and the button is disabled.

Tests: `test/opsAppLookup.test.js` (helpers, `opsFetchApps`) and `test/e2e/opsAppLookup.e2e.js` (dialog, skeleton, Esc during lookup, no hits, escaping, stale 404). The read-only guard has no browser test.
