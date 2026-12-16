# Planning: work windows, firm/soft deadlines, Prioritet, «⇄ Planlegg»

Read before changing belegg, the overdue penalty, buffers/postponing,
`planRules`, Prioritet or «⇄ Planlegg». The core rules (whose deadline it is)
are in `CLAUDE.md` › Domain rules; this file has the details.

## Ny work window — history
Until 4.99.0 the overdue penalty for a Ny case was a flat 3 workdays; now an
overdue Ny case costs its whole work window (`workWindowDays`).

## Firm and soft deadlines
Set per type in `planRules` (`pt_plan_rules`, `src/js/05a-autoplan.js`):
`soft.ny` (default false) and `soft.viderebehandling` (default true), plus
`maxPostpone` (default 14). `canPostpone` follows this, so dragging, «Rediger
sak» and «⇄ Planlegg» always agree. Oppdrag and OP cases are always firm.

## Prioritet fra annen søknad
(`hasPriority` on the case in `cases[]`, stored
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

## «⇄ Planlegg»
(`planSchedule`) only proposes new `caseBuffer` values; the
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

### Glide (presentation only, 4.123.0)
`planStart`, `planRecalc`, `planEnd` and `planApply` run through
`planWithGlide` (`src/js/15-home-timeline.js`): bars that moved
(`timelineGlideMoves`, keyed `id` + `:p` for an OP provisional block) are put
back at the old `left`/`width`/`top`, then set to the new values while the track
has `.tl-gliding` (250 ms, `src/css/07-timeline-rounds.css`). On «Bruk» a
`.tl-glide-ghost` fades where the case was (from the preview's
`.tl-plan-ghost[data-plan-key]`) and the bar gets a short `.tl-glide-ring`.
The end position is what the timeline draws anyway; nothing here touches
`caseBuffer` or the plan. Never on first render, never on a `.dragging` bar,
and only under `prefers-reduced-motion: no-preference`.
