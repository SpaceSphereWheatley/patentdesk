# TODO

Open work on PatentDesk that is not done yet, or is waiting on something.
This file is for development work. The in-app «Utviklingsliste» (`pt_dev_todos`) is the owner's personal list in the app, which is separate.

How to use this file:
- Add an item when work is parked, blocked, or found but not started.
- Remove the item in the same PR that finishes it. `CHANGELOG.md` records what was done.
- **Waiting on** says who or what the item needs before it can move.

## Blocked

## Planned

- **CPC: I/A per class** (owner, next PR). Mark a ticked («I bruk») class as I (inventive) or A (additional). Decided: only on ticked classes (unticking keeps the value dormant), a newly ticked class starts as I, «Sorter etter hierarki» puts I before A. New stored field on `classes[]`: `migrateSakData` (`src/js/05-storage.js`) and `src/js/04-domain.js` strip all but `{code, inUse}` today, so both must change. Needs a spec (Structural: stored data).

- **CSP without `'unsafe-inline'`** (security team, parked). Needs hashes or nonces for every inline script and the ~23 inline `on…=` handlers moved to listeners. Low value for a single-file offline app; not started.

- **Data safety follow-ups** (datasafety team, not started).
  - A read-only tab does not refresh when the writing tab saves; it shows the data from when it opened until «Ta over» / reload. A live refresh (storage event → reload data) was out of scope.
  - Banner buttons share one usage key (`storage-banner`); per-button counts would need the usage scan to accept a per-action key.
  - Real localStorage size per browser is still not measured; the meter assumes 5 MiB at 2 bytes/char (conservative for Chrome).
  - Waiting on: owner, if wanted.

## Test health

- **e2e tests are not in CI.** The key-order test was left stale by 4.109.1 and nobody noticed. Run `node --test test/e2e/*.e2e.js` before merging UI changes, or add a CI job.

## Ideas (not decided)

- Belegg: should Oppdrag count in the belegg figure? Today `countsInBelegg` leaves them out. Owner decision.
- Claim mapping hint: show the formal sub-types of the earlier round in «← n Uendret · R1 N✓ O✓» (`claimPrevVerdictText`). Left out of the first version to keep the line short.
- Formal sub-types: a separate type for § 13 (utvidelse) if «Annet» turns out to be used mostly for that. Owner decision after some use.
- Statistics: count formal defects per sub-type across cases. This needs reading every `pt_sak_*` record, so it was left out of the first version.
