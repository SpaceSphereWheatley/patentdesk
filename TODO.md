# TODO

Open work on PatentDesk that is not done yet, or is waiting on something.
This file is for development work. The in-app «Utviklingsliste» (`pt_dev_todos`) is the owner's personal list in the app, which is separate.

How to use this file:
- Add an item when work is parked, blocked, or found but not started.
- Remove the item in the same PR that finishes it. `CHANGELOG.md` records what was done.
- **Waiting on** says who or what the item needs before it can move.

## Blocked

## Planned

- **Norwegian conclusion text.** The «Norsk (WIP)» button only says the text is not ready. Add `claimConclusionNo` next to `claimConclusionEn` (`src/js/11-case-helpers-ops.js`) and use it in the `btn-concl-no` handler (`src/js/14-case-events.js`).
  - Waiting on: an example text in Norwegian from the owner.

- **CSP without `'unsafe-inline'`** (security team, parked). Needs hashes or nonces for every inline script and the ~23 inline `on…=` handlers moved to listeners. Low value for a single-file offline app; not started.

- **Data safety follow-ups** (datasafety team, not started).
  - A read-only tab does not refresh when the writing tab saves; it shows the data from when it opened until «Ta over» / reload. A live refresh (storage event → reload data) was out of scope.
  - Banner buttons share one usage key (`storage-banner`); per-button counts would need the usage scan to accept a per-action key.
  - Real localStorage size per browser is still not measured; the meter assumes 5 MiB at 2 bytes/char (conservative for Chrome).
  - Waiting on: owner, if wanted.

- **Overdue timeline dock has no height limit** (found by test review, not started). `.tl-dock` (`src/css/04-home-lists.css`) is `position: fixed; bottom: 0` with no `max-height` or overflow. With very many overdue cases (after a long absence, or an import of old cases) it may grow taller than the viewport and cover the case list with no way to scroll to the cards. Not reproduced visually; the old `sakBack` e2e failure (30 overdue cases, nothing clickable) points to it. Cheap fix: `max-height` of about 40vh with `overflow: auto`, or collapse the dock automatically above N overdue cases (the `.is-collapsed` toggle exists but is manual). Needs a Fix spec and an e2e test with many overdue cases.

- **Reduced motion gaps** (motion review, parked by the owner, not started). `prefers-reduced-motion` is not respected in these places:
  - Four `behavior: 'smooth'` scroll calls: `src/js/12-case-render.js` (phase anchor), `src/js/14-case-events.js` (row into view), `src/js/15-home-timeline.js` (two: section jump, timeline `scrollTo`). Browsers do not turn smooth scrolling off by themselves. Cheap fix: one helper that returns `'auto'` when reduced motion is on.
  - Sidebar `width` / `main-content` `margin-left` (`src/css/02-shell-components.css`), sticky-bar slide and the progress-bar fills (`.sak-sticky-fill`, `.sak-progress-fill`) have no `reduce` rule.
  - Timeline dock `left` (`.tl-dock`, `src/css/04-home-lists.css`) slides together with the sidebar and has no `reduce` rule. Fix it with the sidebar, so the two don't move out of step.
  - Not reproduced with a user setting; found by reading the CSS.

## Ideas (not decided)

- Claim mapping hint: show the formal sub-types of the earlier round in «← n Uendret · R1 N✓ O✓» (`claimPrevVerdictText`). Left out of the first version to keep the line short.
- Formal sub-types: a separate type for § 13 (utvidelse) if «Annet» turns out to be used mostly for that. Owner decision after some use.
- Statistics: count formal defects per sub-type across cases. This needs reading every `pt_sak_*` record, so it was left out of the first version.
