# PatentDesk — Claude Instructions

## Project overview

PatentDesk is a self-contained, offline patent case management application.
It ships as a **single HTML file** with all CSS and JavaScript embedded — no
dependencies, no server. The file is opened directly in a browser. The source
lives in `src/` and is joined into `PatentDesk.html` by `npm run build`.
All data is stored locally via **localStorage** (case list, settings) and
**IndexedDB** (CPC classification database).

Version: always grep `APP_VERSION` (in `src/js/01-config-templates.js`) to
confirm; never rely on memory or prior context.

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
- `cases[]` in localStorage — case list, used for filtering, stats, and the
  sidebar. Keyed `pt_cases`.
- `pt_sak_{id}` in localStorage — full per-case detail data, including
  `rounds[]` (frozen per-office-action snapshots of claim assessment and
  citations, plus claim mappings and objections).
  Each claim (in `claims[]` and in every `rounds[].claims[]`) has `formal`
  (`true|false|null`, formelle feil ja/nei/ikke vurdert) and `formalTypes`: a
  subset of `FORMAL_TYPES` (`klarhet`, `stotte`, `enhet`, `annet`, in that
  order). The types count and show **only when `formal === true`**
  (`activeFormalTypes`); then the list always exists and `[]` = uspesifisert.
  With `formal` nei/ikke vurdert a non-empty list is kept dormant (like a
  claim's docs), so ja again restores it, while a type key (4–7) on nei/ikke
  vurdert gives ja with only that type; frozen rounds keep it only for ja.
  Old `formal: true` data migrates to `[]` (schema 10, `migrateFormalTypes`),
  never guessed. Sub-types never cascade to dependent claims
  (`normalizeClaimFormal`, `toggleFormalType`, `setClaimFormal`).
- IndexedDB — CPC classification database (`cpc_v2.json`, 253 K+ symbols).
  Only `{code, inUse, role?, note?}` is persisted per case (`cpcKeepClassFields`;
  `role` `'I'|'A'` counts only when `inUse`, a ticked class without it is I
  (`cpcClassRole`); `note` one line ≤ 500, `cpcCleanNote`; schema 12, no rewrite); descriptions are looked up live
  from `_cpcDb` and never stored. The order of `classes[]` is the owner's
  order («Sorter etter hierarki» `CPC_SORT`, one undo; dragging or Alt + ↑/↓
  `CPC_MOVE`); the tree indent is computed (`cpcIndentLevels`). The copy
  buttons take only the `inUse` classes, or all when none are ticked
  (`cpcCopyList`); sorting puts I, then A, then unticked classes.

`pt_medlesing` holds the readings you do for colleagues («Jeg medleser»,
`{id, caseNumber, saksbehandler, type, date, due, checklist, notat, completed}`).
`due` is the owner's own deadline (required for new readings; schema 11 gave old
ones `due = date`, `fillMedlesingDue`/`normalizeMedlesingRec`). The Home card
«Medlesing – frist snart» (`medlesingDueRows`) lists ongoing readings with
`MEDL_DUE_WARN_WORKDAYS` (3) workdays or fewer left (`workDaysUntil`: weekends,
holidays and vacation don't count) and overdue ones. Readings never count in belegg,
the timeline or «⇄ Planlegg». Edits go through `MEDLESING_EDIT`
(`checkMedlesingFields`: an ongoing duplicate case number is refused); every
medlesing action except the note has one undo step (snapshot `mode: 'medlesing'`,
`medlesingAfterUndo`, which keeps the current note).

`pt_palette` holds the chosen colour palette (Innstillinger › Utseende, `PALETTES`
in `src/js/01-config-templates.js`; exported as `palette`; no `SCHEMA_VERSION`
impact). The colours live in `src/css/01a-palettes.css`: Standard is `:root`, the
others are `:root[data-palette="id"]` blocks. Every literal colour in Standard
must be set in every palette, and component CSS/JS uses only `var(--…)` colours
(`test/palettes.test.js`).

`pt_belegg_counts` holds the four «Hva teller i belegget» switches (Innstillinger ›
Belegg; `BELEGG_COUNTS_DEFAULTS` `{oppdrag:false, unassigned:false, medl:false,
viderebehandling:true}` = the old behaviour; exported as `beleggCounts`; no
`SCHEMA_VERSION` impact). The same switches also sit at the top of «Hva teller?» on the card (`BELEGG_COUNT_SWITCHES`, same action). Read only by `countsInBelegg`, `beleggExclusionReason`
and `countsAsPotentialBelegg`, so they change the Belegg card and «Hva teller?»
only — never «⇄ Planlegg», the timeline or vacation conflicts. Fristarkiv, OP wait
phases and Avsluttet never count.

`pt_plan_rules` holds the firm/soft settings and the «Planlegg» menu choices,
including `prioNoLimit` («Prio uten 3-månedersgrense», default false) (a setting,
exported as `planRules`; no `SCHEMA_VERSION` impact).

`pt_last_seen_version` holds the newest `APP_VERSION` this machine has started
(`src/js/17a-changelog.js`, `whatsNewOnStart`, `checkWhatsNewOnStart`). The first
start in a newer version opens «Hva er nytt» with the embedded changelog's versions
since then; with onboarding unfinished or another dialog open it waits (stores
nothing). First start and a downgrade only store; a read-only tab does nothing.
Device-local: not exported, no `SCHEMA_VERSION` impact.

`pt_dev_todos` holds the owner's development to-do list (`src/js/09b-dev-todos.js`,
Innstillinger › Utviklingsliste, under «Eierverktøy» next to «Bruk»). Exported as `devTodos`; «Importer» merges by id (local
items win), loading the work file replaces it. No `SCHEMA_VERSION` impact; touches no case data.

The «Kravkart» tab (`src/js/04d-claimchart.js` pure logic, `src/js/20b-claimchart-tab.js`
UI) reads the newest `IPRally_*_YYYY-MM-DD_HHMM*.xlsx` search export from the case
folder and suggests D1 + D2. It stores nothing on its own (no `SCHEMA_VERSION` impact); the one write is the «+ Legg til» button, which appends a document (`ref` only, via `addCitedDoc`, action `DOC_ADD_FROM_CHART`, one undo step) to `docs[]` in `pt_sak_{id}` unless `citedDocIdFor` finds it already there.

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

«Se etter oppdatering» (`src/js/17-cpc-search-misc.js`) can also **install**: when
the page runs on `http://localhost` and `Start-Apper.ps1` answers
`GET /update/ping` (`canApply`), a new version shows «Installer». One click
downloads `PatentDesk.html` from `main`, checks it (`isPatentDeskFile`) and
`POST`s it to `/update/apply`; the server (same-origin only, ≤ 5 MB, DOCTYPE +
`APP_VERSION` check, never older than the installed one) finds `PatentDesk.html`
(next to the script, else in exactly one subfolder; otherwise it refuses) and swaps it in with
`File.Replace` (restoring the old file if the swap fails) and keeps the old file
as `PatentDesk.previous.html` (not served; roll back by renaming), then the page
reloads. `test/updateServer.test.js` checks the script's guards as text. Never automatic; stores
nothing (no `SCHEMA_VERSION` impact). An old script (404) falls back to
«Last ned». The running server can't update itself: `.ps1` changes are manual.

Separately, the optional usage tracker (`src/js/09a-usage-tracker.js`, off by
default via `pt_usage_enabled`) writes per-day click counters to `usage.json`
in the data folder (not part of export/import, no `SCHEMA_VERSION` impact),
buffering unwritten counts in `pt_usage_buf`. It never stores case content.

Export files, snapshots and the work file carry `schemaVersion` and `appVersion`
(`makeExportPayload`). A file with a newer `schemaVersion` (`importSchemaCheck`)
gets a warning in the import dialog (`importNewerNotice`); a newer work file is
neither loaded nor overwritten (`_wfSync`). `workFileSignature` ignores both fields.

These two stores have distinct responsibilities. Do not conflate them.

**Writes and tabs.** All localStorage writes go through `pdSetItem`/`pdRemoveItem`
(`src/js/05-storage.js`; `test/dataSafety.test.js` fails on any other). The first tab
holds the Web Lock `patentdesk-writer`; another tab is read-only (`isReadOnlyTab()`):
those two write nothing, `_fsWriteText`, snapshots and usage flushing refuse, and
`dispatch` runs only `READ_ONLY_VIEW_ACTIONS` (`src/js/09c-tab-lock-banners.js`). New
write paths (files, IndexedDB) must check `isReadOnlyTab()`. The banner row
`#pd-banners` (read-only, storage %, data folder) sits under the active page's top bar.

### CSS conventions
- Component-scoped prefixes: `kt-` for the claims tree, etc.
- No utility frameworks. All styles are hand-written in the `<style>` block.

### Versioning
- Version string: `APP_VERSION` (SemVer, e.g. `v4.4.4`)
- Schema version: `SCHEMA_VERSION` (integer, currently `12`)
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
    see below). Until 4.99.0 this was a flat 3 workdays.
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
- **Firm and soft deadlines** are set per type in `planRules`
  (`pt_plan_rules`, `src/js/05a-autoplan.js`): `soft.ny` (default false) and
  `soft.viderebehandling` (default true), plus `maxPostpone` (default 14).
  `canPostpone` follows this, so dragging, «Rediger sak» and «⇄ Planlegg»
  always agree. Oppdrag and OP cases are always firm.
- **Prioritet fra annen søknad** (`hasPriority` on the case in `cases[]`, stored
  only when true; no `SCHEMA_VERSION` impact; `isPrioritySoft`, `src/js/04a-op-cases.js`):
  a Ny application with the flag is always soft, with no postponement limit,
  and «⇄ Planlegg» places it last (so it is the one pushed). It also has no
  limit the other way: the 3-month start limit and the 90-day cap do not apply
  (`maxBufferFor` gives `Infinity`); «⇄ Planlegg» uses that only with
  `planRules.prioNoLimit`, and otherwise leaves an earlier-placed prio case alone. Once its **real**
  deadline (`dueDate`, not the planned date; `isPriorityPastDue`) has passed it
  costs nothing: no overdue penalty in belegg (`beleggCaseDays` kind
  `prio_overdue`), no overdue band, not in the plan. With a positive buffer
  whose planned date has passed while `dueDate` has not, it counts as normal
  Ny work (overdue penalty). Postponed cases otherwise as before. Owner's decision (2026-12), an
  exception to «missing a deadline never makes belegg look better». Auto-ticked
  only when the owner changes a date in «Rediger sak» (priority date before the
  filing date; opening the dialog never ticks it); never auto-cleared. The drag
  chip gives no postponement warning for it. Only
  active in Ny.
- **«⇄ Planlegg»** (`planSchedule`) only proposes new `caseBuffer` values; the
  owner applies them with «Bruk» (one undo, `CASES_PLAN_APPLY`). It lowers the
  peak number of simultaneous cases first, then overlap days (both measured
  inside the timeline's horizon). Firm: never after
  `dueDate`. A Ny case is never started (first day of its work window) more than
  3 calendar months before `dueDate` (`planEarliestStart`); other types: window end
  at most 90 days before. The same limit holds everywhere: `bufferDaysFor` caps a Ny
  buffer at `maxBufferFor` (stored value, default buffer; the stored number is
  kept), and dragging and «Rediger sak» stop at it (not for a Ny case with Prioritet). «Rediger sak» also has
  «Planlagt ferdig», a date that is the same number as the buffer (`plannedDateFromBuffer`,
  `bufferFromPlannedDate`, `modalPlannedBuffer`). Soft: past `dueDate` only when needed, at most `maxPostpone` (except a Ny case with Prioritet: no limit, placed last);
  already-late soft cases (backlog) queue from today, oldest first, no limit.
  Oppdrag never move but take time. Fristarkiv, OP wait phases, Avsluttet and
  unassigned cases are not part of the plan.
- **OP-saker** (innsigelser, `type: 'op'`, `src/js/04a-op-cases.js`) are a
  third type with their own phases stored as `status` (`OP_PHASES`):
  `op_formalia → op_svar → op_oppstart → op_skrift → op_avgjorelse → avsluttet`.
  The examiner is always 1. voterende. Work phases (formalia, oppstart,
  avgjørelse) behave like Ny: a work window (`workWindows.op_*`, or the case's
  own `duration`) ending on `dueDate`, belegg, overdue penalty; no buffer, no
  postponing — except Avgjørelse, which can be planned earlier (positive
  `caseBuffer`), never later; overdue counts from `dueDate`. Wait phases (svar,
  skrift) behave like Fristarkiv: milestone, no belegg. Only the OP number and
  the inndato (`op.received`) are required. The whole plan is derived from the
  inndato (`opPlanDates`, settings `opPlan`: formalia/reply days), marked as an
  estimate (`opDueIsEstimate`) until a real date from SANT replaces it; all
  deadlines are calendar days. `dueDate` is the current phase's deadline,
  suggested unless set by hand (`op.dueManual`; «✓ Bekreft», `opConfirmChanges`, sets an
  estimate as real: in svar as `replyDue`, otherwise as `dueManual` with the same date); the two control deadlines
  (`opControlDeadlines`) are shown separately. Before Avgjørelse, a provisional
  Avgjørelse block (`opProvisionalCase`) is drawn and counted in belegg. Every
  phase change is confirmed. OP cases have their own checklist template
  (`OP_CHECKLIST_DEFAULT`, `pt_checklist_op_tpl`); ticks never change anything
  else. The case page shows it as «Oppgaver» (`opTaskGroups`, `opTasksHtml`):
  template items plus fixed date milestones (`OP_MILESTONES`, done when the date
  is set or the phase it ends has passed), with «Nå»/«Venter på» (`opNextTask`)
  also on the OP list cards and in the Home card «OP-saker» (`opHomeRows`; rows
  linked to the timeline via `TL_LINK_ROWS`). Stores nothing new. Case data lives on the
  case as `op` (`normalizeOp`). SANT is the source of truth: the app suggests,
  never sends, confirms or closes anything. Use `isApplication(c)` for "a
  patent application" — never `c.type !== 'oppdrag'`, which also matches OP.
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
| `.claude/agents/reviewer.md` | Independent reviewer agent (see Workflow) |
| `scripts/codemap.js` | Function/section map of `src/` (`npm run codemap`) |
| `test/*.test.js` | Unit tests (`npm test`; in sessions `npm run test:quiet`) |
| `test/e2e/*.e2e.js` | Browser layout tests, not in `npm test`; run `node --test test/e2e/*.e2e.js` (skipped if Playwright is missing). A test that reloads must load the app through `test/e2e/appOrigin.js` (`serveApp(ctx)`, `http://127.0.0.1:9`), not `file://`: Chrome under load can lose localStorage on a `file://` reload. Wait for a state (`waitForFunction`), not a fixed pause |
| `Start-Apper.ps1` | Optional local server (Windows PowerShell), shared by PatentDesk and other HTML apps: serves its own folder and subfolders on `http://localhost:8080` (all apps share that origin and its browser storage), case documents under `/docs?root=&case=&file=`, a file list of a case folder under `/docs/list?root=&case=`, and app updates under `/update/ping` and `POST /update/apply` (target: `PatentDesk.html` next to the script, else in exactly one subfolder — `Find-PatentDeskFile`). `-Page <path>` (relative to the script folder, default `PatentDesk.html`) picks the page; each app opens in its own Edge app window (`--app`), or an open window of it is brought to the front instead (`Show-OpenWindow`; matched by title: the page's `<title>`, or for PatentDesk a title ending in ` — PatentDesk`, so keep `document.title` in that format); an invalid page shows an error. Serve only the owner's own apps: every app shares the origin and can read the `pt_*` data (owner decision 2026-12; a port per app was not needed). The server records its PID, start time, script version and script path in `%TEMP%\Start-Apper.server` and keeps that file open so cleanup can't delete it; a launch attaches to that server without contacting it when version and path match, and otherwise replaces only that process (plus any old `Start-PatentDesk.ps1`). Formerly `Start-PatentDesk.ps1` |
| `cpc_v2.json` | CPC classification data (external, loaded into IndexedDB) |
