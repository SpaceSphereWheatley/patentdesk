# TODO

Open work on PatentDesk that is not done yet, or is waiting on something.
This file is for development work. The in-app «Utviklingsliste» (`pt_dev_todos`) is the owner's personal list in the app, which is separate.

How to use this file:
- Add an item when work is parked, blocked, or found but not started.
- Remove the item in the same PR that finishes it. `CHANGELOG.md` records what was done.
- **Waiting on** says who or what the item needs before it can move.

## Blocked

## Planned

- **Timeline detail panel: round-7 review findings** (4.126.0, reviewer round 7, not started). Read `docs/timeline.md` first. Needs a Fix spec; belegg logic is involved, so an Opus session.
  1. Low windows (panel shorter than 260 px): the part that does not fit cannot be reached. Moving the mouse from the bar onto the panel (`handleLeave('mouse')`, `src/js/19-events-modal-home.js`) swaps in the summary before it can be scrolled; the panel is not a Tab stop. Fix: keep the shown bar while the pointer is over `#big-tl-detail` (not pinning: leaving the panel clears it). The e2e test sets `scrollTop` by script; it needs a real-mouse test (bar → panel, case still shown).
  2. `timelineSummaryItem` sets `costsNothing` from `isPriorityPastDue` alone, but `beleggCaseDays` gives 0 only when the planned date has passed too. A Prioritet case past its real deadline with a plan still in the future counts in belegg (the panel says so) but is left out of «forfalt». Use the real day calculation; add a unit test.
  3. Oppdrag in Fristarkiv: `timelineDetailModel` checks `type === 'oppdrag'` before `applicantTurn`, so the owner line reads «Oppdrag · n arb.dager» and there is no Belegg line, while the Belegg card says `fristarkiv`. Make the panel say the same; add a test.
  4. `bigHoveredBar` ignores history bars, overdue bands and vacation/holiday fields: after focus leaves the bars the panel shows the summary although the mouse rests on one of them.
  5. Oppdrag has no «Arbeidsvindu» (`timelineCaseFacts`: `!f.isOppdrag`). Show it (its `duration` ending on the due date) or state the exception in `docs/timeline.md`.
  6. Tests stub `countsInBelegg`, `beleggExclusionReason` and `beleggCaseDays`, so nothing checks the panel against the real switch logic. Add tests with the real functions and `beleggCounts` toggled (also unassigned + sent to medlesing at once).
  - Waiting on: owner, to start.

- **Arbeidsplan big view: «Én per linje» (Gantt) switch, then belegg curve** (4.127 and 4.128, spec for the first approved, not started). Read `docs/timeline.md` first.
  - **4.127 «Pakket / Én per linje»:** a switch in the big view header, off by default, remembered per device (new `pt_` key via `pdSetItem`; no `SCHEMA_VERSION` bump). One row per case: case number and title in a left column (sticky when scrolling sideways, `esc`, long titles cut with an ellipsis), the bar at its dates; rows ordered by planned finish (`effDueFor`), fixed 36 px, scroll vertically. History bars, overdue band and the projected OP «Avgjørelse» bar stay on their case's row; Avsluttet not shown. Detail panel, hover/focus, click, drag, Alt+arrows, filters and horizon work as before; the panel height rule is unchanged. The switch needs `data-feature` and a `USAGE_DYNAMIC_FEATURES` entry. Where: `buildTimelineDiv` / `_setTimelineLanes` in `src/js/15-home-timeline.js` (lane placement). Feature tier: Sonnet is enough.
  - **4.128 belegg curve:** per workday, follows the horizon, 100 % line, from `beleggCaseDays(c, today, i, i+1)`. It touches belegg: Feature tier on Opus.
  - Do the panel bugs above first or alongside: they share the same code.
  - Waiting on: owner, to start.

- **CSP without `'unsafe-inline'`** (security team, parked). Needs hashes or nonces for every inline script and the ~23 inline `on…=` handlers moved to listeners. Low value for a single-file offline app; not started.

- **Data safety follow-ups** (datasafety team, not started).
  - A read-only tab does not refresh when the writing tab saves; it shows the data from when it opened until «Ta over» / reload. A live refresh (storage event → reload data) was out of scope.
  - Banner buttons share one usage key (`storage-banner`); per-button counts would need the usage scan to accept a per-action key.
  - Real localStorage size per browser is still not measured; the meter assumes 5 MiB at 2 bytes/char (conservative for Chrome).
  - Waiting on: owner, if wanted.

- **Overdue timeline dock has no height limit** (found by test review, not started). `.tl-dock` (`src/css/04-home-lists.css`) is `position: fixed; bottom: 0` with no `max-height` or overflow. With very many overdue cases (after a long absence, or an import of old cases) it may grow taller than the viewport and cover the case list with no way to scroll to the cards. Not reproduced visually; the old `sakBack` e2e failure (30 overdue cases, nothing clickable) points to it. Cheap fix: `max-height` of about 40vh with `overflow: auto`, or collapse the dock automatically above N overdue cases (the `.is-collapsed` toggle exists but is manual). Needs a Fix spec and an e2e test with many overdue cases.

## Test health

- **e2e tests are not in CI.** The key-order test was left stale by 4.109.1 and nobody noticed. Run `node --test test/e2e/*.e2e.js` before merging UI changes, or add a CI job.

## Ideas (not decided)

- Belegg: should Oppdrag count in the belegg figure? Today `countsInBelegg` leaves them out. Owner decision.
- Claim mapping hint: show the formal sub-types of the earlier round in «← n Uendret · R1 N✓ O✓» (`claimPrevVerdictText`). Left out of the first version to keep the line short.
- Formal sub-types: a separate type for § 13 (utvidelse) if «Annet» turns out to be used mostly for that. Owner decision after some use.
- Statistics: count formal defects per sub-type across cases. This needs reading every `pt_sak_*` record, so it was left out of the first version.
