# Mothold (prior art)

Read before changing `data.docs[]`, the claims' doc references or the
Mothold list UI.

## Data
`pt_sak_{id}.docs[]` holds `{ id: 'D1', ref, pubDate, effDate, title,
applicants, inventors, cpc, ipc, p, e, d, withdrawn }`. The id is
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
