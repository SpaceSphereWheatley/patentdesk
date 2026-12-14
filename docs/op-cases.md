# OP-saker (innsigelser)

Read before changing anything with `type: 'op'`, `OP_PHASES`, `opPlan` or
the OP checklist/tasks.

OP-saker (innsigelser, `type: 'op'`, `src/js/04a-op-cases.js`) are a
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
