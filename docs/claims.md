# Claims: formal defects (formelle feil)

Read before changing claim formal fields, `FORMAL_TYPES` or their UI.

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

## Claim origin (kravkobling) quick choices

The sub-row of an unmapped claim (`claimMappingRowHtml`) asks «Fra hvilket krav
i brev N?»: «Krav n» (only if R(n) has that number), «Nytt krav» (`origin: []`)
and «Annet…» (free text, `parseOrigin`). All set the mapping through
`applyClaimChange`, so verdicts are cleared for «endret»/«ny»; «Angre» is offered
when something was cleared.
«Samme nummer for resten» (`applySameNumberRest`, `#km-tools`) maps every
unmapped claim with a same-numbered claim in R(n) as «endret»; one «Angre»
restores all. It is hidden when there is nothing to fill.
