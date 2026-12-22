# Case history: sakstidslinje and «Historikk»

No `SCHEMA_VERSION` impact: everything is derived from stored data.

- **One source:** `caseEvents(c, data, medlLog)` (`src/js/04-domain.js`, pure) builds
  the events from `c.history`, `priorityDate`/`filingDate` and `medlLog`. The
  timeline and the Historikk dialog both use it; add a new event kind there.
- **Timeline** (`#sak-tl`, `renderSakTimeline`): applications only, in the deadline
  block, oldest first, the coming deadline last (real `dueDate`, not the planned
  date). At most 6 rows (`caseTimeline`); the oldest go first, but never a row
  with a pencil. Read-only.
- Without a `dueDate` the timeline stands alone in the block.
- **Order:** history rows keep their recorded order; filing/priority go first on
  their day, medlesing before that day's letter or closing.
- Dates copy on click (timeline and dialog). The pencil on «Prioritet»,
  «Innlevert» and the latest medlesing opens «Rediger sak»; the title line of an
  application therefore shows only the title.
- **Dialog:** all events, newest first, including deadline changes and corrections.
  Only history rows can be re-dated; filing, priority and medlesing are edited in
  «Rediger sak».
- A «brev sendt» / «Lagt inn» date is the day it was recorded in the app.
  «Svar mottatt» uses `received`; re-dating that row moves `received` too.
- The top-bar «Historikk» button is hidden while the timeline shows; the sak ⋯
  menu always has «Historikk» (the Kravkart and Dokumenter tabs hide the block).
