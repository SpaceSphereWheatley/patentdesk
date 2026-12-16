# Settings and device-local stores

Read before changing any of these localStorage keys or the settings that use
them. None of them affects `SCHEMA_VERSION`.

## `pt_palette` — colour palette
Holds the chosen colour palette (Innstillinger › Utseende, `PALETTES`
in `src/js/01-config-templates.js`; exported as `palette`; no `SCHEMA_VERSION`
impact). The colours live in `src/css/01a-palettes.css`: Standard is `:root`, the
others are `:root[data-palette="id"]` blocks. Every literal colour in Standard
must be set in every palette, and component CSS/JS uses only `var(--…)` colours
(`test/palettes.test.js`).

## `pt_belegg_counts` — «Hva teller i belegget»
Holds the four «Hva teller i belegget» switches (Innstillinger ›
Belegg; `BELEGG_COUNTS_DEFAULTS` `{oppdrag:false, unassigned:false, medl:false,
viderebehandling:true}` = the old behaviour; exported as `beleggCounts`; no
`SCHEMA_VERSION` impact). The same switches also sit at the top of «Hva teller?» on the card (`BELEGG_COUNT_SWITCHES`, same action). Read only by `countsInBelegg`, `beleggExclusionReason`
and `countsAsPotentialBelegg`, so they change the Belegg card and «Hva teller?»
only — never «⇄ Planlegg», the timeline or vacation conflicts. Fristarkiv, OP wait
phases and Avsluttet never count.

## `pt_plan_rules` — firm/soft and «Planlegg» choices
Holds the firm/soft settings and the «Planlegg» menu choices,
including `prioNoLimit` («Prio uten 3-månedersgrense», default false) (a setting,
exported as `planRules`; no `SCHEMA_VERSION` impact). See `docs/planning.md`.

## `pt_last_seen_version` — «Hva er nytt»
Holds the newest `APP_VERSION` this machine has started
(`src/js/17a-changelog.js`, `whatsNewOnStart`, `checkWhatsNewOnStart`). The first
start in a newer version opens «Hva er nytt» with the embedded changelog's versions
since then; with onboarding unfinished or another dialog open it waits (stores
nothing). First start and a downgrade only store; a read-only tab does nothing.
Device-local: not exported, no `SCHEMA_VERSION` impact.

## `pt_dev_todos` — Utviklingsliste
Holds the owner's development to-do list (`src/js/09b-dev-todos.js`,
Innstillinger › Utviklingsliste, under «Eierverktøy» next to «Bruk»). Exported as `devTodos`; «Importer» merges by id (local
items win), loading the work file replaces it. No `SCHEMA_VERSION` impact; touches no case data.

## Usage tracker — `pt_usage_enabled`, `pt_usage_buf`, `usage.json`
The optional usage tracker (`src/js/09a-usage-tracker.js`, off by
default via `pt_usage_enabled`) writes per-day click counters to `usage.json`
in the data folder (not part of export/import, no `SCHEMA_VERSION` impact),
buffering unwritten counts in `pt_usage_buf`. It never stores case content.

## Search and filter feedback (no stored data)
- Sidebar button `#btn-open-global-search` opens the same global search as Ctrl+K (`openGlobalSearch`).
- Each hit row (`_searchHitHtml`) starts with the status track (`trackHtml`), then case number, title and the due text (`_searchHitDue`; empty for avsluttet or no `dueDate`).
- Case-list filter `#tag-filter-input`: `/` focuses it when the filter bar is visible and the target is not a field or contenteditable; Esc clears it (`TAG_FILTER_SET`).
- `#filter-count` (aria-live) shows `filterCountLabel(matched, total, filter)`: «N av M saker matcher»; empty with no filter or an empty case list. M is the list the page shows before the text filter; the filter logic itself is unchanged (`renderCaseList`).
- Fade-in (180 ms, `.is-filter-fade`) and the count's update animation run only under `prefers-reduced-motion: no-preference`.
