# Claims: formal defects (formelle feil)

Read before changing claim formal fields, `FORMAL_TYPES`, `skipped` or their UI.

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

## Not assessed because of formal defects (`skipped`, «i.v.»)

Optional claim field (schema 15; no rewrite of older data, never guessed):
`true` = novelty/inventive step deliberately not assessed, `false` = assessed
although the parent claim is marked, missing = follows the parent.
- **Always ask `claimSkipSource(claims, claim)`**, never read `skipped`: it
  returns the number of the marked claim (own or nearest parent), or null.
  `true` counts only while `formal === true`; otherwise it is dormant. Ja on
  `formal` restores it; a type key (4–7) on nei/ikke vurdert drops it.
- Marking sets `formal` to ja on that claim only. Dependents follow at every
  level, but their own `formal` is untouched.
- Stored novelty/inventive step and mothold stay, hidden. `effectiveClaimValue`
  returns null for them, so **live code must not read `novelty`/`inventive` raw**
  without checking `claimSkipSource`. Frozen rounds (`normalizeRoundClaims`)
  clear the hidden values, so code reading rounds may.
- Setting ja/nei on an «i.v.» claim assesses it (`setClaimAssessment`); clearing
  both values on an override makes it follow the parent again. Key `8` and the
  last choice in the formal menu toggle it (`toggleClaimSkip`).
- An overridden dependent under a marked parent picks its own novelty document
  (`claimOwnsNoveltyDoc`), because the parent shows none.
- It counts as finished in progress (`claimAssessed`) and has its own group in
  the summary (`claimResultGroups`).
- Kravkobling: «uendret» copies the claim's own value, «endret»/«ny» clear it.

## Claims tree (kravtreet, `renderSakClaimsTree`)

The tree mirrors the answers the claims table shows (`effectiveClaimValue`,
`claimSkipSource`), and never says whether an answer is inherited (owner's
decision). `claimDotClass`:
- red: at least one nei; grey: an answer is missing and none is nei;
- green: ja/ja; yellow: ja/ja with formal defects;
- yellow ring: «i.v.», own or inherited.

Red and grey claims with formal defects also get a yellow mark
(`claimTreeFormalMark`), never yellow dots or rings. `claimTreeText` gives the
status in words for the tooltip and `aria-label`. The group's left edge follows
the independent claim (dashed yellow for «i.v.»). There is no legend.

## Light on claims that follow (4.155.0, `src/js/07a-list-motion.js`)

After a change to one claim, the *other* claims whose shown value changed get a
0.6 s light: the cell in the table, and the row in the tree if its dot changed
(`claimShownValues` before and after, `claimCascadeChanges`,
`lightClaimCascade`). Only «ja» is inherited, so ja → nei empties the
dependents, and those cells light up too; «i.v.» counts as a shown value. The
values are drawn first, and the light never touches focus. Not in the claims
panel on Dokumenter, not after «Angre», and not with reduced motion.

## Conclusion for the letter («Konklusjon», `#sak-conclusion`)

`claimConclusionText(claims, lang)` builds the text (`en`, or `no` = bokmål) from
`claimResultGroups`, with the phrases per language in `CLAIM_CONCL`. Two copy
buttons under the claims table, «Engelsk» and «Norsk», show once one claim is
`claimAssessed` (`claimConclusionReady`). The text is not shown on the case (owner's
decision) and nothing is stored; it is built on click. After copying,
`showCopiedToast` shows the copied text for 10 s (see *Toasts* in
`docs/settings.md`).
- **Own wording** («Konklusjon-mal» in Innstillinger, `src/js/11a-conclusion-template.js`):
  `pt_conclusion_tpl` = `{ no, en }`, only the languages that differ from `CLAIM_CONCL`;
  a missing one follows the standard text. Each sentence is `[one claim, several]` and
  must contain `{k}` (`conclInvalidFields`), so claims never drop out of the letter;
  only «Avslutning» may be empty. Order and joining words are fixed. Exported as
  `conclusionTemplate` (null = standard); an invalid language in a file is ignored.
  No `SCHEMA_VERSION` impact: a setting, like the checklist template.
- Order: not novel, no inventive step, novel and inventive, formal defects, «i.v.».
  A claim without novelty is never repeated under inventive step.
- Formal defects are one fixed sentence («formal deficiencies that need to be
  remedied»), without the sub-types: owner's decision.
- Consecutive claim numbers are a range with a plain hyphen: «claims 1-3 and 8»,
  also for two in a row, «1-2» (`claimNumList`; owner's decision, 4.152.1).
- What the app doesn't know stays in brackets for the letter: `[XXX]`,
  `[Additional info here]` / `[Tilleggsinformasjon her]`. Unfinished claims are also put in brackets, and named
  in the toast (`claimConclusionToast`), so they are never left out silently.
- The Norwegian wording («mangler nyhet», «anses å inneha») follows NIPO letters;
  the owner approved it.

## Claim origin (kravkobling) quick choices

The sub-row of an unmapped claim (`claimMappingRowHtml`) asks «Fra hvilket krav
i brev N?»: «Krav n» (only if R(n) has that number), «Nytt krav» (`origin: []`)
and «Annet…» (free text, `parseOrigin`). All set the mapping through
`applyClaimChange`, so verdicts are cleared for «endret»/«ny»; «Angre» is offered
when something was cleared.
«Samme nummer for resten» (`applySameNumberRest`, `#km-tools`) maps every
unmapped claim with a same-numbered claim in R(n) as «endret»; one «Angre»
restores all. It is hidden when there is nothing to fill.
