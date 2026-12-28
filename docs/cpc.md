# CPC classes

Read before changing the CPC database, a case's `classes[]`, sorting or copying.

IndexedDB holds the CPC classification database (`cpc_v2.json`, 253 K+ symbols).
Only `{code, inUse, role?, note?}` is persisted per case (`cpcKeepClassFields`;
`role` `'I'|'A'` counts only when `inUse`, a ticked class without it is I
(`cpcClassRole`); `note` one line ≤ 500, `cpcCleanNote`; schema 12, no rewrite);
descriptions are looked up live from `_cpcDb` and never stored. The order of
`classes[]` is the owner's order («Sorter etter hierarki» `CPC_SORT`, one undo;
dragging or Alt + ↑/↓ `CPC_MOVE`); the tree indent is computed
(`cpcIndentLevels`). Copying: «Grovklasser» (`H04L`) and
«Hovedgrupper» (`H04L9/low`), each with **Alle**, **Valgte** (`inUse` only;
none ticked copies nothing) and per-row buttons (`cpcCopyList(arr, scope, idx)`,
scope `all|selected|one`; `cpcCopyText`, never a space inside a code).
Clicking a row's code (`.sak-class-tag`, kind `full`) copies that one whole code (`H04L9/0819`); there is no «Alle»/«Valgte» for whole codes. The copied text is **always in CPC order** (`cpcCompare`), whatever the owner's list order or I/A marks. Only «Sorter etter hierarki» puts I, then A, then unticked classes.
