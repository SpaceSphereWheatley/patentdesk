# Case history: sakstidslinje and «Historikk»

No `SCHEMA_VERSION` impact: everything is derived from stored data.

- **One source:** `caseEvents(c, data, medlLog)` (`src/js/04-domain.js`, pure) builds
  the events from `c.history`, `priorityDate`/`filingDate` and `medlLog`. The
  timeline and the Historikk dialog both use it; add a new event kind there.
- **Timeline** (`#sak-tl`, `renderSakTimeline`): applications only, in the deadline
  block, vertical, oldest first, the coming deadline last (`caseNextEvent`, real
  `dueDate`, not the planned date). Only `major` events (case events): priority,
  filing, sent to medlesing, statements sent, response received, closed,
  reopened. «Lagt inn» and «Medlest» are not case events. At most 6 rows
  (`caseTimeline`); the oldest go first, but never a row with a pencil.
- **Next-deadline row colour** follows the deadline block: `--s-ny-bg`, or `--s-frist-bg`
  when the deadline is the applicant's (Fristarkiv), in the timeline and in Historikk.
- **Key dates** (`#sak-keys`, `caseKeyDates`): public date (18 months after
  priority, else filing; patentloven § 22) and case age (from filing). Hidden
  without dates, for closed cases, oppdrag and OP.
- The deadline's explanation is the tooltip on the ⓘ (`#sak-frist-note`).
- Without a `dueDate` the key dates and timeline stand alone in the block.
- **Order:** history rows keep their recorded order; filing/priority go first on
  their day, medlesing before that day's letter or closing.
- Dates copy on click (timeline and dialog). The pencil on «Prioritet»,
  «Innlevert» and the latest medlesing opens «Rediger sak»; the title line of an
  application therefore shows only the title.
- **Dialog** (`caseHistoryRows`): same list and order as the timeline, all rows
  (no cap). «Vis alle endringer» adds the non-major rows (also deadline changes
  and corrections); it is off on each opening. Oppdrag and OP show everything.
  Only history rows can be re-dated; filing, priority and medlesing are edited in
  «Rediger sak».
- An «uttalelse sendt» / «Lagt inn» date is the day it was recorded in the app.
  «Mottatt svar» uses `received`; re-dating that row moves `received` too.
- The top-bar «Historikk» button is hidden while the timeline shows; the sak ⋯
  menu always has «Historikk» (the Kravkart and Dokumenter tabs hide the block, and «Fokus» hides the header with the ⋯ menu).
