# TODO

Open work on PatentDesk that is not done yet, or is waiting on something.
This file is for development work. The in-app «Utviklingsliste» (`pt_dev_todos`) is the owner's personal list in the app, which is separate.

How to use this file:
- Add an item when work is parked, blocked, or found but not started.
- Remove the item in the same PR that finishes it. `CHANGELOG.md` records what was done.
- **Waiting on** says who or what the item needs before it can move.

## Blocked

- **SANT diff: reader for the SANT case-list format.**
  - What exists: the comparison, the dialog and apply-by-choice are merged into `claude/assessment-2026-12`, marked «Under arbeid». `parseSantOverview` is a stub that refuses all input.
  - Why it's blocked: the bulk paste in «Legg til sak» reads a separate SharePoint table, not SANT.
  - Waiting on: the owner, for a sample of text copied from the SANT case list (anonymised is fine; keep the layout and the dates).
  - Then: write the reader with tests in `test/santDiff.test.js` and review it on opus.
  - Reader contract: `parseSantOverview(text)` returns rows of `{caseNo, dueDate?, status?, title?, kind?}`. Dates are `YYYY-MM-DD` or `YYYY.MM.DD`. A status is returned only when SANT states it for certain, and a missing field is not compared.
  - Reader security contract (security cross-review 2026-12). The dialog already caps the paste (`SANT_MAX_CHARS`, 150 ms input debounce), strips invisible/bidi characters (`santClean`), caps titles (`SANT_TITLE_MAX`) and drops unknown statuses. The reader must also:
    - read plain text only (`text/plain`), never `text/html` from the clipboard; if HTML is ever needed, parse it with `new DOMParser().parseFromString(html, 'text/html')`, read only `textContent`, and never put `innerHTML` on a live element or insert a parsed node into the page;
    - use regexes without nested quantifiers (no `(\s*\w+)*`), work line by line, and have a test per pattern with a 100 kB line;
    - return a status only from a fixed allow-list (the `STATUS_CONFIG` keys), never free text;
    - report errors as fixed messages (like `SANT_FORMAT_UNSUPPORTED`): never `e.message` from a parse, never the line that failed (it can hold applicant names and case numbers); keep pasted text out of the usage tracker.
  - Reader fixture contract: when the owner provides the sample, commit an anonymised fixture under `test/fixtures/` and add in the same PR: (1) the output has only the five keys, each a string; (2) the fixture with injected `<img onerror>`, quotes and zero-width characters is still matched and escaped; (3) the status is always inside the allow-list.
  - If SANT also gives the OP inndato, add it to the row and to `santDiff`.
  - When the reader lands, remove the «Under arbeid» marker: set `SANT_READER_READY = true` in `src/js/19b-sant-diff.js` (the badge on the button and the note in the dialog follow it; `test/santDiff.test.js` checks the flag matches the stub).

## Planned

- **Split `_dispatch` into a map of action handlers** (assessment 2026-12-08, §E.1).
  - Do it in the same file, with no behaviour change. The reviewer runs on opus.
  - Waiting on: all assessment teams having merged into `claude/assessment-2026-12`, to avoid conflicts.

- **Shared origin with other apps on `Start-Apper.ps1`** (security team, out of scope).
  - Every app the server serves runs on `http://localhost:8080` and shares localStorage/IndexedDB with PatentDesk, so any of them can read `pt_*` case data. A CSP can't separate them.
  - The tab lock (`patentdesk-writer`, channel `patentdesk-tabs`, token `pt_writer`) is not a security boundary: any page on the origin can post «yield», steal the lock or rewrite the token. It only keeps PatentDesk's own tabs from overwriting each other.
  - Options: a port per app, or only serving trusted apps. Also: `frame-ancestors` is ignored in a meta CSP; clickjacking protection would need a header from the server.
  - Waiting on: owner decision (`.ps1` changes are manual).
- **CSP without `'unsafe-inline'`** (security team, parked). Needs hashes or nonces for every inline script and the ~23 inline `on…=` handlers moved to listeners. Low value for a single-file offline app; not started.

- **Data safety follow-ups** (datasafety team, not started).
  - A read-only tab does not refresh when the writing tab saves; it shows the data from when it opened until «Ta over» / reload. A live refresh (storage event → reload data) was out of scope.
  - Banner buttons share one usage key (`storage-banner`); per-button counts would need the usage scan to accept a per-action key.
  - Real localStorage size per browser is still not measured; the meter assumes 5 MiB at 2 bytes/char (conservative for Chrome).
  - Waiting on: owner, if wanted.

- **Export format carries no schema version** (formal team cross-review). A new export opened in an older app silently drops `formalTypes` in rounds. Idea: `schemaVersion` in the export, and a warning when importing newer data. Also open for the owner: a fifth formal type «utvidelse» (§ 13) would change `FORMAL_TYPES` and needs a schema bump.

## Test health

- **Load-sensitive timing tests:**
  - `test/claimChart.test.js` «avvises raskt» (300 ms)
  - `test/e2e/caseMorph.e2e.js` AC14 (frame time) and, once, AC11
  - `test/docx.test.js` «render in linear time» / «unclosed field codes» (both linear-time checks)
  - `test/e2e/timelinePopup.e2e.js` «keyboard focus on a bar scrolled out of view…» and `test/e2e/folderSync.e2e.js` «files found in the folder…» (fail only in a full parallel run; pass alone)
  - `test/e2e/mhReportView.e2e.js` «valget huskes etter omlasting…», `test/e2e/listTimeline.e2e.js` AC2/AC3 and `test/e2e/objections2c.e2e.js` AC11 «state buttons…» (each failed now and then, also on the base build for the first two; pass alone)

  They fail when the machine is busy, and AC14 also failed on the base build. Check them on a quiet machine. If AC14 still fails, find out why; otherwise make the limits robust without weakening what they test.

- **Write-scan gaps (`test/dataSafety.test.js`).** The scan that keeps all writes behind `pdSetItem`/`pdRemoveItem` and `isReadOnlyTab()` misses: `window['localStorage'].setItem`; `f(localStorage)` passed to a helper; `db.transaction(store, modeVar)`; `{create:true}` via a variable; a function that mentions `isReadOnlyTab()` only in a comment. No such code exists today; harden the scan (data-safety review round 2, finding 4).

## Ideas (not decided)

- Belegg: should Oppdrag count in the belegg figure? Today `countsInBelegg` leaves them out. Owner decision.
- Claim mapping hint: show the formal sub-types of the earlier round in «← n Uendret · R1 N✓ O✓» (`claimPrevVerdictText`). Left out of the first version to keep the line short.
- Formal sub-types: a separate type for § 13 (utvidelse) if «Annet» turns out to be used mostly for that. Owner decision after some use.
- Statistics: count formal defects per sub-type across cases. This needs reading every `pt_sak_*` record, so it was left out of the first version.
