# PatentDesk — Claude Instructions

## Project overview

PatentDesk is a self-contained, offline patent case management application.
It ships as a **single HTML file** with all CSS and JavaScript embedded — no
dependencies, no server. The file is opened directly in a browser. The source
lives in `src/` and is joined into `PatentDesk.html` by `npm run build`.
All data is stored locally via **localStorage** (case list, settings) and
**IndexedDB** (CPC classification database).

---

## Hard rules

1. One HTML file: no imports, modules, external libraries or CDN links.
2. Edit `src/`, never `PatentDesk.html`. Run `npm run build` after every
   change to `src/` or `CHANGELOG.md`, and commit both.
3. A new source file needs an include line in `src/index.html`.
4. All localStorage writes go through `pdSetItem`/`pdRemoveItem`. A new
   write path (files, IndexedDB) checks `isReadOnlyTab()`.
5. Escape user, pasted or imported text rendered via `innerHTML` with `esc`.
6. «A patent application» is `isApplication(c)`, never
   `c.type !== 'oppdrag'` (that also matches OP cases).
7. A change to stored data shape bumps `SCHEMA_VERSION`, with a migration;
   old data loads without loss.
8. Test first. Never weaken, skip or delete a test to get green.
9. Every PR that changes the app bumps `APP_VERSION` and adds a dated
   `CHANGELOG.md` entry (see *Release*).
10. Check `APP_VERSION` (`src/js/01-config-templates.js`) and
    `SCHEMA_VERSION` by grepping; never rely on memory or prior context.
11. Never read `PatentDesk.html` broadly; use `npm run codemap -- <word>`.
12. Before changing a feature area, read its doc in `docs/` (see
    *Feature docs*), and update that doc in the same PR.

---

## Architecture

### Single-file constraint
The delivered app is **one HTML file — intentional and non-negotiable**. No
imports, modules, external dependencies or CDN links; the owner downloads
`PatentDesk.html` from GitHub and opens it, and never runs a build.

### Source layout and build
- **Edit `src/`, never `PatentDesk.html`.** `PatentDesk.html` is generated
  but committed, so it stays downloadable.
- `src/index.html` — the page markup. Each line
  `<!-- @include css/xx.css -->` is replaced by that file, byte for byte.
- `src/css/`, `src/js/` — CSS and JS split by area, numbered in build order.
  All JS still runs as one `<script>` with shared globals, so a file split
  changes nothing at runtime. `src/vendor/` — embedded Chart.js; don't edit.
- `npm run build` writes `PatentDesk.html`. Run it after every change to
  `src/` and commit both. `npm test` fails if they're out of sync.
- A new source file must be added as an include line in `src/index.html`
  (the build refuses unincluded files).
- `<!-- @changelog -->` in `src/index.html` becomes `var CHANGELOG_EMBEDDED`:
  the newest 25 versions of `CHANGELOG.md`, for the «Endringslogg» dialog
  (`src/js/17a-changelog.js`; «Hva er nytt» fetches `CHANGELOG.md` from `main`).
  So a `CHANGELOG.md` edit also needs `npm run build`.

### Data stores
- `cases[]` in localStorage (`pt_cases`) — the case list, used for
  filtering, stats and the sidebar.
- `pt_sak_{id}` in localStorage — full per-case detail data, including
  `rounds[]` (frozen per-office-action snapshots of claim assessment and
  citations, plus claim mappings and objections).
- IndexedDB — the CPC classification database (`cpc_v2.json`). A case stores
  only its class codes and flags, never descriptions.

localStorage and IndexedDB have distinct responsibilities. Do not conflate them.
Other `pt_*` keys are settings or device-local state; each is described in its
feature doc below.

### Feature docs
Read the doc before changing its area.

| Area | Doc |
|---|---|
| Claim formal defects (`formal`, `formalTypes`), not assessed (`skipped`) | `docs/claims.md` |
| Mothold (`docs[]`, D-numbers, order, claim references, Patent/NPL) | `docs/prior-art.md` |
| CPC classes (IndexedDB, `classes[]`, sorting, copying) | `docs/cpc.md` |
| «Jeg medleser» (`pt_medlesing`) | `docs/medlesing.md` |
| Palettes, belegg switches, plan rules, «Hva er nytt», Utviklingsliste, usage tracker | `docs/settings.md` |
| Kravkart tab | `docs/kravkart.md` |
| «Til fordeling» (SharePoint bookmarklet) | `docs/fordeling.md` |
| «Se etter oppdatering» install, `Start-Apper.ps1` | `docs/updater.md` |
| Write paths, read-only tabs, export/import, work file | `docs/storage.md` |
| Belegg details, firm/soft, Prioritet, «⇄ Planlegg» | `docs/planning.md` |
| OP-saker | `docs/op-cases.md` |
| Case list (rows as keyboard targets, `renderCaseList`) | `docs/case-list.md` |
| Arbeidsplan timeline: popup, big view (⤢), detail panel | `docs/timeline.md` |
| Case page: fixed tab row, «Fokus», case header, section order, checklist warning when sending | `docs/case-page.md` |
| Sakstidslinje in the deadline block, Historikk dialog | `docs/case-history.md` |

### CSS conventions
- Component-scoped prefixes: `kt-` for the claims tree, etc.
- No utility frameworks. All styles are hand-written in the `<style>` block.

### Versioning
- Version string: `APP_VERSION` (SemVer, e.g. `v4.4.4`)
- Schema version: `SCHEMA_VERSION` (integer, currently `15`)
- Versioning follows **Semantic Versioning**: bump patch for fixes, minor for
  meaningful features, major for breaking changes. Every PR that changes the
  app is its own release: it bumps the version itself (see *Release*), so a
  merge to `main` is a release.

### Changelog
`CHANGELOG.md` follows the **Keep a Changelog 1.1.0** conventions
(https://keepachangelog.com/en/1.1.0/):
- Newest version first; there is an entry for every released version.
- Each entry is headed by the version and, when known, its release date in ISO
  form, e.g. `## [4.14.0] - 2026-06-22`. Historical entries with unknown dates
  omit the date.
- Group changes under the standard headings, omitting any that are empty:
  **Added, Changed, Deprecated, Removed, Fixed, Security**.
- Keep an empty `## [Unreleased]` section at the top. Because each PR
  releases itself, it normally stays empty on `main`.
- Entries are written for humans — describe the change and its effect, not the
  raw diff or commit log.

---

## Domain rules

- Workflow states: `Ny → Fristarkiv ↔ Viderebehandling → Avsluttet`
- **Whose deadline is it.** The meaning of `dueDate` depends on the status, and
  this drives most workload logic:
  - `Ny` — the examiner's own deadline to examine the application. Real work,
    modelled as a working window of 10 **workdays** (`WORK_WINDOW_DEFAULTS`,
    user-adjustable) ending on the due date. Weekends, public holidays and
    vacation do not count, so the window stretches back past them
    (`workWindowStart`) — work due right after a vacation lands before it.
    The window represents time remaining, so it shrinks as the deadline
    approaches; once a case is overdue it costs its whole work window
    (`workWindowDays`) in belegg instead, booked on the first workdays from
    today (`overduePenaltyOffsets`, shared by belegg, the overdue band and
    «⇄ Planlegg»), whatever its age, so missing a deadline can never make the
    occupancy figure look better (the one exception: a Ny case with Prioritet,
    see below).
  - `Fristarkiv` — the office action has **already been sent out**. The due date
    is the **applicant's** deadline to answer, not the examiner's. It costs the
    examiner no work: no work window, no occupancy (belegg), no vacation
    conflict, and no due-date buffer. Treat a Fristarkiv date as a milestone
    marking when the case may come back, not as a block of work.
  - `Viderebehandling` — the applicant has answered and the examiner must
    process the response. Real work again. Its deadline is soft by default,
    so it can be **postponed** past the due date (a negative buffer,
    `canPostpone`). Any type set to soft (see below; Ny can be too) is
    postponed the same way.
    The deadline does not move: the case is overdue from the real `dueDate`
    (`deadlineFor`). The bar and the belegg follow the plan (`effDueFor`)
    like any other case, so postponing costs nothing extra; the overdue
    penalty applies only once the planned date has passed.
  - `Avsluttet` — done; excluded from all workload logic.
  - **Sent to medlesing** (`isMedlDone`, `src/js/04-domain.js`) — a Ny or
    Viderebehandling case with a medlesing entry (open or returned) sent on or
    after the day it entered its current status (`medlPhaseStart`, from
    `history`; for Viderebehandling with no such entry, only an open medlesing
    counts). The work is as good as done: no belegg, no overdue penalty or
    band, not in «⇄ Planlegg», no vacation conflict. The deadline and the
    bar are unchanged. Supersedes the 4.33.0 rule that belegg was unchanged.
- Oppdrag are separate from this: they carry an explicit `duration` (in
  workdays) and always use their actual `dueDate` (never buffered).
- **Firm and soft deadlines** are set per type in `planRules`: Ny firm and
  Viderebehandling soft by default; Oppdrag and OP cases are always firm.
  `canPostpone` follows this everywhere. Details: `docs/planning.md`.
- **Prioritet fra annen søknad** (`hasPriority`, Ny only): always soft, with
  no postponement or start limit, and it costs nothing once its real
  `dueDate` has passed — an owner's exception to the rule above. Details:
  `docs/planning.md`.
- **«⇄ Planlegg»** (`planSchedule`) only proposes new `caseBuffer` values;
  the owner applies them with «Bruk». Details: `docs/planning.md`.
- **OP-saker** (`type: 'op'`) are a third type with their own phases: work
  phases behave like Ny, wait phases like Fristarkiv. SANT is the source of
  truth; the app suggests, never sends, confirms or closes anything.
  Details: `docs/op-cases.md`.
- Claims (krav): independent (selvstendige) and dependent (uselvstendige)
- Novelty (nyhet) and inventive step (oppfinnelseshøyde) are per-claim
  properties. A claim without novelty is automatically locked to no inventive
  step — this is a hard domain rule encoded in the logic.
- Cascade: novelty/inventive step on an independent claim propagates to its
  dependents, but each dependent's value can be overridden manually.

---

## Response style

- Answer first, then only the detail needed to act on it.
- Short bullets over paragraphs. No restating the question, no recap of what
  the owner said, no closing summary of what was just shown.
- End-of-task summaries: 5 lines or fewer, plus the download link (below).
- Explain alternatives, reasoning or background only when asked, or when the
  owner must make a decision.
- Disagree plainly when something looks wrong; don't pad with praise.

---

## Workflow

The main session does the work. The **owner** (the user) has the final say;
⏸ marks a real stop where you wait for the owner's answer. Pick a tier and
state it; the owner can override.

- **Fix** — a bug or small logic change, no UI or stored-data change.
  Write a failing test → fix in `src/` → `npm run build` → `npm run test:quiet` +
  `npm run --silent lint`. No agents.
- **Feature** — new or changed behaviour, possibly UI.
  1. Write a short spec: problem, scope (in/out), numbered testable
     acceptance criteria (cover each workflow state, Oppdrag, overdue,
     weekends/holidays/vacation, empty data), UI impact, open questions.
     Push back if the request conflicts with a domain rule or an earlier
     decision in `CHANGELOG.md`, bundles separate features, or could be
     solved smaller. ⏸ owner approves.
  2. If UI changes: a mockup (small standalone HTML in the scratchpad using
     the app's colours and CSS prefixes, or an ASCII sketch for small
     changes). ⏸ owner approves. Mockups and sketches show a **Ny** case — a
     new application at its first office action (runde 1, no earlier rounds)
     — because that is what the owner mainly works on. Don't default to
     Viderebehandling / runde 2 (round line, claim mapping, earlier-round
     snapshots); show those only when the change is about them.
     The owner uses the **Skog** palette day to day, so mockups use its
     colours (the `:root[data-palette="skog"]` block in
     `src/css/01a-palettes.css`), not Standard.
  3. Tests from the acceptance criteria first, then the code.
  4. `reviewer` agent (see below). ⏸ owner approves.
- **Structural** — new stored data, `SCHEMA_VERSION` bump, import/export
  format, or a change across many functions. As Feature, with a design
  section in the spec: stored data shape, migration (old data must load
  without loss), functions to add/change, risks. The reviewer runs on
  **opus**.

### Reviewer agent
`.claude/agents/reviewer.md` is the only agent. It gives an independent
review of Feature and Structural changes (correctness, tests, security, UX in
one pass).
- Give it the approved spec and the branch — never your own reasoning or a
  summary of the implementation.
- It runs on sonnet by default. Pass `model: opus` for Structural changes and
  for changes that touch rendering of user/pasted/imported text
  (`innerHTML`, attributes), import/export/paste parsing, localStorage or
  IndexedDB writes or migrations, or anything adding network access or
  dynamic code.
- On CHANGES REQUIRED: fix, then re-review. After two rounds without PASS,
  stop and bring it to the owner. If you disagree with a finding, give the
  owner both positions.
- Never weaken, skip or delete a test to get green.

### Model choice
The owner picks the model when starting a session (web/mobile); Claude can't change it.
- **Questions, docs, CHANGELOG/TODO edits** — Sonnet.
- **Fix** — Sonnet.
- **Feature** — Opus when it touches belegg, «⇄ Planlegg», deadlines/work
  windows or OP phases; otherwise Sonnet.
- **Structural** — Opus.
- **Reviewer agent** — as in *Reviewer agent* above.
After picking the tier, Claude checks its model (`get_session`) and says in
one line if it doesn't fit: "Fix on Opus: Sonnet is enough" or
"Structural on Sonnet: start an Opus session". It never blocks the work.

### Release
No separate release PR. Every PR that changes the app (`src/`,
`PatentDesk.html`, `Start-Apper.ps1`) releases itself: choose the SemVer
bump, update `APP_VERSION`, and write a dated `CHANGELOG.md` entry for that
version in the same PR. Further commits on the same open PR stay in that
version; don't bump again. Before merging, check that `main` hasn't taken the
same version number in the meantime; if it has, renumber to the next one and
rebuild. Changes to docs, tests or tooling only get no bump. If stored data
changed, confirm `SCHEMA_VERSION` was bumped and this file states the current
value.

Merge PRs with a normal merge commit (`merge_method=merge`), never squash or
rebase-merge, so each commit on the branch stays in `main`'s history.

---

## Working conventions

### Finding your way in the file
Never read `PatentDesk.html` broadly (~1.75 MB); work in `src/`. Run
`npm run codemap -- <word>` to list matching functions with their source
file and line number (no argument prints the full map), then read only those
ranges. Test errors and lint report lines in the built `PatentDesk.html`;
find the function there and look it up in the map.

### Change discipline
- List planned changes before implementing.
- One `CHANGELOG.md` entry per version bump.
- Do not introduce new external libraries or CDN links.
- Escape user-provided text rendered via `innerHTML` with `esc`.
- Hand-written CSS with component prefixes; logic in small pure functions.

### Test first
Every new change — bug fix, new logic, refactor of a pure function — must
come with a test before the implementation. Add or update a test in
`test/*.test.js` using the `loadFunctions` harness
(`test/extractFunctions.js`) that exercises the new/changed behavior; stub
dates and `isNonWorkday` so tests don't drift with the calendar. Run
`npm run test:quiet` (see *Running tests*) before considering the change done. UI-only/render code with no
extractable pure logic is exempt, but extract pure logic into its own
function where possible so it can be tested this way.

### Running tests (token budget)
- In a session, run **`npm run test:quiet`**, not `npm test`. The full
  report is ~250 KB (tens of thousands of tokens); the quiet one prints a dot
  per test and full details only for failures. Exit code 0 = all pass.
- To run one file while working: `node --test --test-reporter=dot test/<file>.test.js`.
- Browser tests: `node --test --test-reporter=dot test/e2e/*.e2e.js` (same short output).
- Lint: run **`npm run --silent lint`** with no pipe. ESLint prints nothing
  when clean and only the problems otherwise, so it is already short. Never
  pipe lint or tests through `tail`/`head`: the pipe replaces the exit code, so
  a failure looks like a pass.
- Never read the full `npm test` report; the quiet runs above are enough.
- `npm test` stays the full report for CI (GitHub Actions runs it on every
  PR and push to `main`).

### Download link after each push
After committing and pushing a change to the app (`src/`), always include a
direct GitHub link to the file on the working branch:

```
https://github.com/SpaceSphereWheatley/patentdesk/blob/<branch-name>/PatentDesk.html
```

Provide this link as part of the summary for that change — don't wait to be
asked.

---

## Files

| File | Purpose |
|---|---|
| `PatentDesk.html` | The entire application — built from `src/`, committed, never edited by hand |
| `src/` | Source: `index.html` (markup + include lines), `css/`, `js/`, `vendor/` |
| `scripts/build.js` | Joins `src/` into `PatentDesk.html` (`npm run build`) |
| `CHANGELOG.md` | Version history (Keep a Changelog 1.1.0 format) |
| `TODO.md` | Open, parked and blocked development work; remove an item in the PR that finishes it |
| `CLAUDE.md` | These instructions |
| `docs/*.md` | Feature docs: details per area (see *Feature docs*) |
| `.claude/agents/reviewer.md` | Independent reviewer agent (see Workflow) |
| `scripts/e2e-shard.js` | Splits the browser tests over the CI jobs, by duration |
| `scripts/codemap.js` | Function/section map of `src/` (`npm run codemap`) |
| `test/*.test.js` | Unit tests (`npm test`; in sessions `npm run test:quiet`) |
| `test/e2e/*.e2e.js` | Browser tests, not in `npm test`; CI runs them in the `e2e` jobs, where a skipped test fails. Run `node --test test/e2e/*.e2e.js` (skipped if Playwright is missing). A test that reloads must load the app through `test/e2e/appOrigin.js` (`serveApp(ctx)`, `http://127.0.0.1:9`), not `file://`: Chrome under load can lose localStorage on a `file://` reload. Wait for a state (`waitForFunction`), not a fixed pause |
| `Start-Apper.ps1` | Optional local Windows server for PatentDesk and the owner's other HTML apps (`http://localhost:8080`); see `docs/updater.md` |
| `cpc_v2.json` | CPC classification data (external, loaded into IndexedDB) |
