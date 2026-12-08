# PatentDesk v4.95.1: team assessment

Date: 2026-12-08

## How this was done

- Three roles (UI/UX expert, patent examiner, full stack developer) were played by one reviewer in one pass. No separate agents were started. The "discussion" is the three viewpoints argued against each other.
- Read: source structure, `index.html`, and the risky code paths (storage, update, dialogs, domain rules, checklist templates).
- Ran: unit tests (all pass). Loaded the built app at 1440, 800 and 420 px wide: no console errors, no horizontal overflow.
- **Not done:** walking every flow with real case data. `npm run lint` could not run here (`node_modules` missing, so `npx` fetched ESLint 10 while `package.json` pins ^8.57). Lint results were not checked.

---

## 1. Inventory

### Screens (6 main views)

| View | What it is |
|---|---|
| **Hjem / Oversikt** | Pipeline cards (Ny, Fristarkiv, Viderebehandling, Avgjort), Forfalt / Oppdrag / Belegg cards, next day off, deadline list with filter popup, Arbeidsplan timeline pinned at the bottom, "Hos medleser" strip, CPC notice |
| **Saksliste** | One view, several modes: Nye saker, Viderebehandling, Fristarkiv, Oppdrag, OP-saker (cards); Alle saker (sortable table with search). Arbeidsplan dock |
| **Saksside** | Tabs **Oversikt / Kravkart / Dokumenter**. Three phases: **Vurdering** (claims, prior art, report), **Gransking** (CPC), **Saken** (info, tags, notes). Also progress bars, sticky bar with anchors, status chip menu, forward button, unassigned banner, OP panel, round drawer for earlier rounds |
| **Medlesing** | List ("Jeg medleser" / "Hos medleser") and a detail view with a checklist |
| **Statistikk** | Year navigation, summary cards, monthly table, cumulative chart, medleser stats, event log |
| **Innstillinger** | 6 tabs, 14 sections: Arbeidsmengde (Produksjon, Standard per sakstype, Ferieperioder), Frister (Frister, Medlesere), Saksbehandling (Saksmappe/sjekkliste, CPC, EPO OPS), Data (Sikkerhetskopiering, Eksport/import, Faresone, Om), Utseende (palette), Bruk (usage tracker) |

### Popups

**25 dialogs:**

- Legg til sak (single / bulk paste), Arbeidsplan (large), Historikk
- Slett sak, Fjerne krav?, Nummeret er endret, Bekreft handling
- Svar mottatt, Avgjør, Fullføring (tags), Ny frist, Send til medlesing
- Last inn saker, Automatiske sikkerhetskopier, Arbeidsfilen er nyere
- Rediger sjekkliste-mal, Tilbakestill sjekkliste
- Slett all data (2 steps), Nullstill statistikk
- Utviklingsliste, Om, Søk (Ctrl+K), Tastatursnarveier, Oppstartsveiviser (3 steps)

**Non-modal popups:** status menu, ⋯ menu, Dokumenter dropdown, Frister filter, ⇄ Planlegg menu, timeline hover popup, date picker, toast with undo, round drawer.

### Flows

1. First run: name, document folder, CPC load.
2. Add cases: one at a time, bulk paste from Excel/saksoversikt, Oppdrag, OP-sak.
3. Status flow: Ny → brev sendt → Fristarkiv → svar mottatt → Viderebehandling → avgjør → fullføring/stikkord → Avsluttet, plus "Ny frist".
4. Examination work: claims (nyhet / oppfinnelseshøyde / formelle feil, cascade), mothold D1..Dn, Kravkart from the search export, CPC classes, checklist, granskingsrapport, AbS export.
5. Later rounds: frozen round snapshots, claim mapping, derived objections.
6. Medlesing, both directions.
7. Capacity planning: work windows, belegg, vacation, ⇄ Planlegg, "Bruk".
8. OP-saker: phases, estimated dates from inndato, control deadlines.
9. Data safety: localStorage, IndexedDB snapshots, data-folder work file, daily backup, restore, conflict dialog, JSON import/export.
10. Documents: PDF panes (1–5), claims side by side, folder sync.
11. Maintenance: update check and one-click install, EPO OPS lookup, usage tracker, dev to-do list.

---

## 2. Where the experts disagreed

- **Examiner:** the status-dependent deadline logic is the best part (Fristarkiv costs no work, Viderebehandling is soft, medlesing removes belegg).
  **Developer:** the medlesing rule changed twice. 4.33.0 kept belegg unchanged, 4.94.0 reversed it, 4.95.1 fixed an edge case the same day.
  **Outcome:** the rule is right, but domain-rule changes ship with edge-case bugs. Such changes need the Feature tier, the reviewer on opus, and a spec table of the states.

- **UX:** the case page is dense (3 tabs, 3 phases, 5 sections, sticky bar, drawer).
  **Examiner:** that is the daily screen and all of it is needed.
  **Outcome:** do not simplify the case page. Only move owner tools out of the main nav.

- **Developer:** one-click update is a risk.
  **Examiner:** it is the owner's machine and repository.
  **Outcome:** valid on one narrow point only: no content check on the downloaded file (section 3B).

---

## 3. Findings by theme

### A. Data safety: good design, one structural weak point

**Strengths**

- Several independent copies: localStorage, 20 IndexedDB snapshots, a work file in a data folder, one daily backup (30 kept).
- Corrupt JSON is preserved under `pt_korrupt_*` instead of being overwritten.
- Migrations run in steps and retry at next start if one fails.
- Undo for destructive actions. Delete-all has two steps and Avbryt as default focus.

**Problems**

1. **Everything lives in localStorage** (~5 MB, synchronous; `pt_cases` is re-serialised on every save). Round snapshots grow each case. On a full quota the app only shows a toast (`lsSetSafe`). Nothing shows how full storage is. Without a data folder, clearing browser data loses everything. The data folder works only in Chrome/Edge. Real data size was not measured.
   - Recommend: storage-usage indicator with a warning at ~70%, and a persistent "no data folder chosen" banner.
2. **Two tabs: last writer wins.** The app warns once (`17-cpc-search-misc.js:366`) but does not block writes.
   - Recommend: make the second tab read-only (BroadcastChannel or Web Locks).
3. **39 empty `catch` blocks.** Many are fine. Each should be checked for failures that hide a bad read.

### B. Security and integrity

1. **One-click update installs whatever is on `main`.** The only checks are DOCTYPE and an `APP_VERSION` string (`isPatentDeskFile`). Anyone who can merge to `main` gets code execution next to confidential case data. The same-origin guard and the `PatentDesk.previous.html` backup help, but do not verify content.
   - Recommend: publish a SHA-256 with each release and verify it before install.
2. **No Content-Security-Policy.** Inline script is needed, so `script-src` cannot be locked down. A `connect-src` limited to `ops.epo.org`, `raw.githubusercontent.com` and `localhost` would stop data leaving the page if an XSS ever slipped in. There are 156 `innerHTML` sites guarded by `esc()` (351 calls). They were not audited one by one.
3. **Shared origin `localhost:8080`.** `Start-Apper.ps1` serves other HTML apps on the same origin, so those apps can read all PatentDesk data. Acceptable if the owner wrote every app; worth knowing.
4. **EPO OPS key and secret are stored in plain text** in localStorage. Normal for an offline tool, but it ties in with point 3.

### C. Domain fit (patent examiner's view)

**Strong**

- The checklist mirrors NIPO practice: Formalia 2, SANT, IPRally, AbS, COMBI, nordisk søk, OT_ANKEFRIST, EQS 1870.
- E-documents are excluded from inventive step (patl. § 2 tredje ledd) in code. "No novelty → no inventive step" is enforced at save.
- Round snapshots and derived objections match how realitetsbrev rounds work.
- The app suggests but never sends or closes anything in SANT. That boundary is correct.
- OP-saker have their own phases and checklist.
- Confidentiality is good: no case content leaves the machine. Only publication numbers go to OPS.

**Gaps to discuss**

1. **"Formelle feil" is one yes/no per claim.** Clarity, support and unity live only in the checklist and report text, so they cannot be tracked per claim or counted.
2. **Inventive step allows at most 2 documents** (`MAX_INVENTIVE_DOCS`). Covers most cases; D1+D2+D3 cannot be expressed.
3. **Double entry with SANT.** SANT stays the source of truth, so dates in PatentDesk can drift. A "paste saksoversikt, show differences" check would catch this. Bulk paste already detects duplicates.
4. **Open, not verified:** whether priority dates per claim are modelled.
5. **Belegg is a model, not a measurement** (work windows, overdue penalty, medlesing exclusion). It was not confirmed whether a "why this number" breakdown exists. If not, add one.

### D. UX

**Strengths**

- Consistent flags (same size and shape, colour plus icon) and larger hit areas.
- Keyboard-first claim table with a shortcut sheet.
- Focus trap in dialogs, `aria-modal`, tab roles, `prefers-reduced-motion` support.
- Motion tuned by how often a dialog is used.
- Empty states have a message.
- No horizontal overflow at 420 px.

**Problems**

1. **Owner tools sit in the main nav.** "Utviklingsliste" is in the main nav and "Bruk" is a settings tab. Move them under Innstillinger or behind a setting if anyone else ever uses the app.
2. **Shortcut numbers do not follow nav order.** Nav: Hjem, Ny, Videre, Oppdrag, OP, Fristarkiv, Alle, Medlesing. Keys: 3 Videre, 4 Fristarkiv, 5 Oppdrag, 6 Alle, 7 Medlesing, 8 OP. The nav also puts Viderebehandling before Fristarkiv, against the workflow order.
3. **Onboarding "Hopp over" wraps onto two lines** at all three widths tested. Cosmetic.
4. **Generic dialog title "Bekreft handling".** Name the action.
5. **Hover-dependent info** (timeline popup) is desktop-only. Fine for this app; nothing replaces it on touch.
6. **Conflict with `CLAUDE.md`.** The rule says the search tool's name must never appear in the UI, but the default checklist says "Søk i IPRrally" (`01-config-templates.js:75`). Decide whether the rule covers only Kravkart or the whole UI.

### E. Code and process health

**Strengths**

- 123 unit test files and 37 browser (e2e) test files.
- CI runs lint and tests on Node 18/20/22.
- Clear storage layer and pure domain functions.
- A palette test that enforces colour variables.
- Human-written, complete changelog (186 releases).

**Problems**

1. **Giant functions.** `_dispatch` is 1,232 lines (82 action cases), `buildTimelineDiv` 405, `closeAllDropdowns` 347, `init` 343. The names suggest they do less than they do. One shared global scope holds 1,192 functions.
   - Recommend: split `_dispatch` into a map of action handlers in the same file. This keeps the single-file output.
2. **Release cadence.** 7 releases on 2026-12-08 and 5 on 2026-12-07. Same-day fix releases (4.94.0 → 4.95.1) suggest the review step catches too little on rule changes.
3. **Doc drift.** `CLAUDE.md` says `PatentDesk.html` is ~1.2 MB; it is 1.75 MB.
4. **Tests extract functions by text** (`loadFunctions`). Works, but couples tests to code formatting.

---

## 4. Assessment by app part

| Part | Verdict |
|---|---|
| Domain logic (deadlines, rounds, claims) | **Strong.** Best-tested area. Watch rule churn. |
| Hjem | **Good.** Dense but readable. Add belegg explanation. |
| Saklister | **Good.** Consistent flags and sorting. Fix nav and shortcut order. |
| Saksside | **Strong but heavy.** Fits the owner. Formelle feil is too coarse. |
| Kravkart / Dokumenter | **Good.** Useful integration, narrow scope. |
| Medlesing | **Good.** Clear two-way model, recently changed rules. |
| OP-saker | **Good.** Estimates are marked as estimates. |
| Statistikk | **Fine.** Plain and useful. |
| Innstillinger | **Good.** Clear tabs. Move owner tools out. |
| Backup / import / export | **Strong design, one weak point** (localStorage plus Chrome/Edge-only folder). |
| Update mechanism | **Convenient, no integrity check.** |
| Code structure | **Maintainable thanks to tests, but has god functions.** |

---

## 5. Priorities

**Do soon**

1. Storage usage indicator plus persistent "no data folder" warning.
2. Add `connect-src` CSP to limit where data can go.
3. Verify downloaded updates with a published SHA-256.
4. Read-only mode for a second tab.

**Do next**

5. Belegg "why this number" breakdown (if missing).
6. Fix shortcut and nav order, and the "Hopp over" wrap.
7. Move Utviklingsliste and Bruk out of the main nav.
8. Split `_dispatch` into handlers.

**Owner decision**

9. Per-claim formal sub-types (clarity / support / unity).
10. More than 2 documents for inventive step.
11. A saksoversikt diff check against SANT.

Not recommended: simplifying the case page UI. The density matches the owner's workflow.
