# Medlesing (readings for colleagues)

Read before changing «Jeg medleser», `pt_medlesing` or the Home card
«Medlesing – frist snart». For how a case *sent* to medlesing affects workload,
see «Sent to medlesing» in `CLAUDE.md` › Domain rules.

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

A Ny application that has never been sent must be read before the letter goes
out (`needsMedlesing`: «Send til medlesing» is the main button, «Brev sendt uten
medlesing» is in the ⋯ menu). With «Prioritet fra annen søknad» it is optional:
the main button is «Brev sendt», and «Send til medlesing…» is in the ⋯ menu.

Sending your own case to medlesing (`MEDL_SEND`) removes its «Pågår» mark
(`activeCase`). Correcting an open medlesing doesn't, and neither does
«Rediger sak» (`MEDL_SET`), which records a reading after the fact. The mark
does not come back when the case is returned; it can be set again at any time.
