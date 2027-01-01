# Endringslogg

Alle vesentlige endringer i PatentDesk dokumenteres i denne filen.

Formatet er basert på [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
og prosjektet følger [Semantisk Versjonering](https://semver.org/lang/no/).

## [Unreleased]

## [4.156.0] - 2026-12-31
PatentDesk ser etter ny versjon når du åpner appen. Du bestemmer fortsatt selv om den skal installeres.

### Added
- **Varsel om ny versjon ved oppstart.** Finnes det en nyere versjon, står det en linje øverst på siden med «Installer» (eller «Last ned» uten den lokale serveren), «Hva er nytt» og «Ikke nå». Ingenting lastes ned eller installeres før du klikker. «Ikke nå» skjuler linjen til neste gang du åpner appen.
- Har du nyeste versjon, eller er du uten nett, vises ingenting. En fane som bare leser, sjekker ikke.

### Changed
- Appen henter nå versjonsnummeret fra GitHub hver gang den åpnes, ikke bare når du klikker «Se etter oppdatering». Ingen saksdata sendes.

## [4.155.1] - 2026-12-31
### Changed
- **Nye søknader med Prioritet trenger ikke medlesing.** Hovedknappen og neste steg i sakslistene er «Brev sendt». «Send til medlesing…» ligger i ⋯-menyen, for når du likevel vil sende saken.

## [4.155.0] - 2026-12-29
### Added
- **Krav som følger med, lyser kort.** Når du endrer et krav og andre krav viser noe nytt fordi de arver, lyser cellene deres og raden i kravtreet i 0,6 sekunder. Krav du har satt selv, står stille.
- **Mothold glir til ny plass** når du flytter dem med Alt + ↑/↓. Drar du med musen, glir de andre radene.
- **Saken glir til ny plass i lista når fristen endres.** Havner den utenfor det du ser, for eksempel bak Arbeidsplan, står det «20261002 er flyttet ned i lista» med knappen «Vis». Siden ruller ikke av seg selv.
- **Med redusert bevegelse** står alt dette stille, men varselet med «Vis» kommer fortsatt.

### Fixed
- **Lyset på raden når fristen endres, synes nå også når du lagrer i «Rediger sak».** Før ble det slettet med en gang, fordi lista ble tegnet flere ganger.

## [4.154.2] - 2026-12-29
### Fixed
- **Arbeidsplan nederst dekker ikke lenger hele siden.** Med mange saker, særlig forfalte, vokste feltet uten grense og skjulte sakslisten. Nå stopper det på rundt halve vindushøyden, og tidslinjen ruller loddrett. Månedsnavnene står fast nederst, og holder du over en sak i listen, rulles bjelken frem.

## [4.154.1] - 2026-12-29
### Changed
- **Søkerens foreslåtte frist etter 1. realitetsbrev er nå 6 måneder** (før 3). Etter senere brev og for egen frist til å behandle svaret er den fortsatt 3 måneder. Frister på eksisterende saker endres ikke. Har du lagret egne verdier under Innstillinger → Frister, beholdes de.

## [4.154.0] - 2026-12-29
### Added
- **Motholdene sjekkes mot innleveringsdatoen.** Er et mothold publisert på innleveringsdagen eller senere, og ikke kan være en eldre søknad (E), står det «Ikke kjent teknikk» i rødt under det.

### Changed
- **P og E settes av seg selv fra datoene.** Det skjer når en dato skrives inn eller hentes fra OPS, og når søknadens innleverings- eller prioritetsdato endres. Du kan slå dem av igjen med knappen. E settes bare av seg selv for NO-dokumenter; for EP og WO vises det som forslag, og andre land foreslås ikke lenger som E. Etter første brev endres ingenting automatisk. Tar E et mothold ut av oppfinnelseshøyden, kan du angre.

## [4.153.1] - 2026-12-29
### Fixed
- **Søkerens frist har samme farge i tidslinjen på saken og i Historikk som i fristblokken.** Før var raden grønn også i Fristarkiv.
- **Forklaringen i forhåndsvisningen i «Legg til saker» og «Til fordeling» stemmer med fargene** på stolpene, og viser også Ferie, Fridag og Forfalt.
- **Stor visning fra Hjem har «Historikk»-bryteren** og «Utført» i forklaringen.

## [4.153.0] - 2026-12-29
### Added
- **«Til fordeling»: kryss av saker og se dem i tidslinjen din.** Avkryssede saker vises straks som utkast under dine egne saker, hver i sin rad med saksnummer. Pek på en rad i tabellen for å markere saken i tidslinjen. Valgene beholdes når du søker, filtrerer eller lukker vinduet.
- **«Legg til N saker» oppretter de avkryssede sakene direkte,** som Ny og ikke fordelt. Saker som finnes fra før, hoppes over. Saker uten leveringsfrist er merket «Mangler frist» og åpnes i «Flere saker», der du fyller inn datoen.
- **Datofelt i «Flere saker».** En rad uten gyldig dato får et felt der du kan skrive eller velge datoen, også når du limer inn fra Excel.

### Fixed
- **Ingen tom gul boks i «Flere saker»** når ingen av sakene finnes fra før.

## [4.152.5] - 2026-12-29
### Changed
- **Boksen «Bokmerket «Send til PatentDesk»» i «Til fordeling» holder seg lukket** når du har hentet saker én gang, også etter at siden er lastet på nytt. Overskriften står der fortsatt, så du finner bokmerket igjen. Boksen åpnes av seg selv bare hvis bokmerket er utdatert.

## [4.152.4] - 2026-12-28
### Changed
- **«Pågår» fjernes når du sender saken til medlesing.** Du kan markere saken igjen når som helst, for eksempel når den kommer tilbake.

## [4.152.3] - 2026-12-28
### Fixed
- **Knappene nederst i «Rediger sjekkliste-mal» er lette å lese.** «Lagre endringer», «Avbryt» og «Tilbakestill til standard» ser nå ut som i de andre dialogene.

## [4.152.2] - 2026-12-28
### Added
- **Du kan endre teksten i konklusjonen.** «Konklusjon-mal» i Innstillinger har hver setning på norsk og engelsk, for ett krav og for flere. `{k}` blir kravene, og eksempelet nederst viser resultatet mens du skriver. Malen gjelder alle saker og følger med i eksport, import og arbeidsfilen.

## [4.152.1] - 2026-12-28
### Changed
- **Varselet viser teksten når du kopierer konklusjonen.** Det står i 10 sekunder, venter mens musen er på det, og kan lukkes med ×. Uferdige krav nevnes øverst, som før.
- **Etterfølgende krav skrives som område i konklusjonen,** for eksempel «kravene 1-3 og 8» i stedet for «kravene 1, 2, 3 og 8».

### Fixed
- **Varsler som vises samtidig, overlapper ikke** når et av dem er høyt.

## [4.152.0] - 2026-12-28
### Added
- **Klikk på en klassekode i «Klasser» kopierer hele koden uten mellomrom**, for eksempel `H04L9/0819`. Koden vises fortsatt som `H04L 9/0819`.

## [4.151.1] - 2026-12-28
### Fixed
- **«Erstatt» gjelder også når det nye nummeret slås opp som søknadsnummer.** Før ble tittel, datoer, søker, oppfinner og klasser fra det gamle dokumentet stående. Nå byttes de ut, og det OPS ikke har, blir tomt.

## [4.151.0] - 2026-12-28
### Added
- **«Relevante deler» på patentmothold.** Feltet står nederst under «Rediger», som for NPL, og vises i Detaljer og på en egen linje i Rapport. Klikk kopierer teksten.
- **xft-filen tar med relevante deler** på ny linje i den gule lappen, under kategoriene. Er ingen krav vurdert, inneholder lappen bare teksten.

### Changed
- Når du bytter til et annet publikasjonsnummer og svarer ja til å erstatte opplysningene, tømmes «Relevante deler» også. Dialogen sier fra om det.

### Fixed
- **Feltene «Utgiver» og «Relevante deler» på NPL** har nå samme bredde og utseende som de andre feltene.

## [4.150.0] - 2026-12-28
### Added
- **Advarsel når du sender ut en sak og sjekklisten ikke er fullført.** «Send til medlesing» og «Brev sendt» viser hvilke grupper som har åpne punkter, for eksempel «Gransking: 2 av 17 gjenstår». I Viderebehandling gjelder advarselen sjekklisten for svaret og står i «Avgjør». Den stopper ikke utsendingen.

### Changed
- **Ny rekkefølge på sakssiden:** Vurdering, Klasser, Notater og stikkord, Sjekkliste. Tallene 1–3 er fjernet, for de så ut som arbeidssteg.
- **Sjekklistene står samlet** nederst, i arbeidsrekkefølge: Forberedelse, Gransking, Rapport. Egne grupper fra malen får hver sin rad, i malens rekkefølge.
- **Notatene er åpne som standard også i Viderebehandling,** så et internt notat fra forrige runde synes. Klasser og Sjekkliste er lukket der. Har du selv åpnet eller lukket en seksjon, gjelder valget ditt fortsatt.

### Removed
- **«Send utvalgsoppgave» og «Send brev» er tatt ut av sjekklisten.** Medlesingen og «Brev sendt» registrerer det allerede. Punktene forsvinner også fra en egen mal, med mindre du har endret teksten.

## [4.149.1] - 2026-12-24
### Fixed
- **Markeringen i kravtreet følger med når du bytter krav i kravtabellen** med Tab eller museklikk. Før kunne det forrige kravet stå markert til neste endring eller piltast.

## [4.149.0] - 2026-12-24
### Added
- **Kravtreet sier hva fargene betyr.** Hold musepekeren over et krav, så står statusen der, for eksempel «Krav 6: mangler oppfinnelseshøyde, formelle feil (klarhet)». Skjermlesere får samme tekst.
- **Formelle feil synes også på røde og grå krav** i kravtreet, som en liten gul rute ved nummeret.

### Changed
- **«i.v.» har egen status i kravtreet:** en gul ring i stedet for grå prikk. Grå betyr nå bare at kravet ikke er ferdig vurdert.
- **Nei på oppfinnelseshøyde gir rød prikk selv om nyhet ikke er satt.** Før var prikken grå.

### Fixed
- **Et valgt selvstendig krav markeres i kravtreet,** slik uselvstendige krav alt ble.

## [4.148.0] - 2026-12-24
### Added
- **Norsk konklusjon.** Knappen «Norsk» under kravtabellen kopierer nå konklusjonen på bokmål, med samme oppsett som den engelske. Det appen ikke vet, står i klammer («[XXX]», «[Tilleggsinformasjon her]») og fylles ut i brevet.

## [4.147.0] - 2026-12-24
### Changed
- **Konklusjonen er nå bare to kopiknapper under kravtabellen:** «Engelsk» og «Norsk (WIP)». Selve teksten vises ikke lenger på saken. Er noen krav ikke ferdig vurdert, står kravnumrene i meldingen når du kopierer. Norsk tekst er ikke klar ennå.

## [4.146.0] - 2026-12-24
### Added
- **Konklusjon laget av kravvurderingen.** Under kravtabellen står en engelsk konklusjon til brevet: krav uten nyhet, krav uten oppfinnelseshøyde, krav som ser patenterbare ut, krav med formelle feil og krav som ikke er vurdert. «Kopier» kopierer teksten. Det appen ikke vet, står i klammer («[XXX]», «[Additional info here]») og fylles ut i brevet.
- **Uferdige krav synes i konklusjonen,** både i klammer i teksten og som et varsel ved siden av. Konklusjonen vises når minst ett krav er ferdig vurdert.
- **Valget «Norsk» er lagt inn, men teksten er ikke klar ennå.**

## [4.145.2] - 2026-12-24
### Changed
- **NPL har egen tekst ved «Velg motholdene» i Kravkart:** «D2 er NPL» i stedet for «D2 er ikke i eksporten», siden NPL aldri er i søkeeksporten. «Ikke i eksporten» gjelder nå bare patenter. Har saken bare NPL, vises teksten uten knapp.

## [4.145.1] - 2026-12-24
### Added
- **«Velg motholdene» øverst i Kravkart.** Ett klikk krysser av motholdene i saken (D1, D2 …) som finnes i søkeeksporten. Det du alt har valgt, blir stående, og mothold merket «Ikke lenger relevant» tas ikke med. Mangler et mothold i eksporten, står det ved knappen.

## [4.145.0] - 2026-12-23
### Changed
- **Velg så mange dokumenter du vil i Kravkart.** «1» og «2» i tabellen er byttet ut med avkrysningsbokser.
- **De valgte dokumentene står øverst,** med en rad som viser hva de dekker sammen.
- **Ett klikk på et forslag velger dokumentet.** Med ett valgt vises «Beste D2 for …», med flere vises det beste neste dokumentet. Det du alt har valgt, blir stående.
- **Forslagene er ryddigere:** uten dokumenttitler (de ligger i verktøytipset), og merkene for trekkene står nær nummeret.

### Removed
- **Delen «Valgt: …» i Kravkart,** med «Trekk Valg 1 ikke har», «Trekk i krav 1» og «Kopier som tekst».

## [4.144.0] - 2026-12-23
### Changed
- **Valget i Kravkart heter «Valg 1» og «Valg 2».** Før het det D1 og D2, som så ut som numrene i motholdslisten. Valget endrer fortsatt ingenting i saken.
- **«Kopier som tekst» bruker motholdsnummeret.** Et dokument som ikke er mothold, heter «Valg 1» eller «Valg 2».

### Added
- **Motholdsnummeret vises der dokumentet vises i Kravkart:** i forslagene, nyhetsbanneret, det valgte paret og tabellen. Et mothold som ikke lenger er relevant, er stiplet og gjennomstreket («D3 utgått»).
- **Mothold skjules aldri av filteret «uten treff i kravet».**

## [4.143.2] - 2026-12-23
### Fixed
- **«Slett alt» glemmer også mappen du har valgt for saksdokumenter.** Før ble mappenavnet og tilgangen liggende i nettleseren. Filene i mappen røres ikke. Import beholder mappen, så du slipper å velge den på nytt.

## [4.143.1] - 2026-12-23
### Fixed
- **«Synk mappe» sier fra når nettleseren ikke gir tilgang til mappen.** Før skjedde det ingenting. Nå står det en kort forklaring under knappen, med hva du kan gjøre. Den forsvinner når tilgangen gis, når du velger en ny mappe, eller når du forlater saken.

## [4.143.0] - 2026-12-23
### Added
- **Fokus på hele saken.** «Fokus» står fast øverst til høyre på Oversikt, Kravkart og Dokumenter, og følger med når du bytter fane eller sak. Fokus skjuler sakshodet og trekker inn sidemenyen. Fristen, «kun lesing» og røde lagringsvarsler vises fortsatt; gule varsler skjules på saksiden så lenge fokus er på.

### Changed
- **Fanene står fast øverst på saksiden**, på samme sted på Oversikt, Kravkart og Dokumenter, også når du blar. Når sakshodet er bladd bort, viser linjen saksnummer, status, saksmappe og neste handling, og fremdriften på Oversikt når det er plass.
- **Sidemenyen trekkes inn i fokus**, ikke lenger av seg selv på Dokumenter.
- Knappen «Dokumenter» i sakshodet heter nå **«Saksmappe»**, så den ikke forveksles med fanen.

### Removed
- Snarveiene Vurdering, Gransking og Saken i linjen øverst. Fanene har tatt plassen.

## [4.142.0] - 2026-12-23
### Added
- **Krav kan merkes «ikke vurdert pga. formelle feil».** Velg «Nyhet og OH ikke vurdert» i menyen for formelle feil, eller trykk 8 i kravtabellen. Nyhet og oppfinnelseshøyde viser da «i.v.», og kravet teller som ferdig. Krav som avhenger av det, følger med. Setter du nyhet eller oppfinnelseshøyde på et av dem, vurderes det likevel; tømmer du verdiene, følger det igjen.
- **Sammendraget har linjen «Ikke vurdert pga. formelle feil»**, og merket blir med i rundene og i eksporten. Tidligere vurdering og mothold skjules, men slettes ikke.

### Changed
- **Dataformat (schema 15).** Eldre saker endres ikke, og ingenting gjettes.

### Fixed
- **«Formelle feil» i sammendraget viser alle krav med formelle feil**, også de som ikke er vurdert for nyhet og oppfinnelseshøyde.

## [4.141.0] - 2026-12-22
### Added
- **Nøkkeldatoer i fristblokken.** Når søknaden har innleverings- eller prioritetsdato, ser du når den blir offentlig tilgjengelig (18 måneder) og hvor gammel saken er.

### Changed
- **Tidslinjen viser bare sakshendelser:** prioritet, innlevering, sendt til medlesing, uttalelser sendt til søker, mottatt svar, avsluttet og gjenåpnet. «Lagt inn» og «Medlest» vises ikke der. Neste frist er uthevet.
- **Historikk ser ut som tidslinjen**, med eldste øverst. «Vis alle endringer» viser resten (lagt inn, medlest, fristendringer og rettelser). Oppdrag og OP-saker viser alltid alt.
- Forklaringen til fristen ligger bak ⓘ ved «Din frist».

## [4.140.0] - 2026-12-22
### Changed
- **Linjen ved tittelen på en søknad viser bare tittelen.** Innlevert, prioritet og medlesing står i tidslinjen, med blyanten der. Oppdrag og OP-saker er som før.
- **Datoene i tidslinjen og i Historikk kopieres med ett klikk.**

## [4.139.0] - 2026-12-22
### Added
- **Tidslinje på sakssiden.** Til høyre i fristblokken ser du hva som har skjedd i søknaden: prioritet, innlevering, lagt inn, medlesing, brev sendt, svar mottatt og avsluttet, med neste frist nederst. «Vis hele historikken» åpner Historikk.

### Changed
- **Historikk viser de samme hendelsene som tidslinjen**, altså også prioritet, innlevering og medlesing, i tillegg til fristendringer. Retter du datoen på «Svar mottatt», følger mottaksdatoen med.
- «Historikk»-knappen øverst vises bare der det ikke er noen tidslinje (oppdrag og OP-saker). Historikk ligger også i ⋯-menyen.

## [4.138.0] - 2026-12-22
### Added
- **«Samme nummer for resten».** En knapp over kravtabellen kobler alle krav uten opphav til kravet med samme nummer i forrige brev, som «Endret». Kan angres.

### Changed
- **Opphavet til et endret krav er lettere å forstå.** «← ? angi opphav» er byttet ut med spørsmålet «Fra hvilket krav i brev 1?» og valgene «Krav 1», «Nytt krav» og «Annet…». Et valgt opphav står som «Fra krav 1+4».

## [4.137.0] - 2026-12-22
### Changed
- **Knappen ved «+ Legg til saker» avhenger av hvordan PatentDesk er åpnet.** Er filen åpnet direkte, er den en direktelenke til siden med nye saker (for eksempel «Åpne Oppgavefordeling ↗»), uten popup. Er appen startet med Start-Apper, heter den «Til fordeling» og åpner popupen som før.
- Lenken til siden nederst i popupen «Til fordeling» er fjernet. Den gikk til samme side som «Hent fra SharePoint».

## [4.136.0] - 2026-12-20
### Changed
- **Nedtellingen i fristblokken er mye tydeligere.** Antall dager står nå som et stort, fet tall i en nøytral pille ved siden av datoen, med enheten («arbeidsdager igjen») på samme grunnlinje. Gjelder alle statuser. «i dag», «Avsluttet» og «Utført» vises som tekst uten tall.
- Nedtellingen har ikke lenger oransje og rød farge. Overtid vises bare med teksten («7 dager på overtid»).

## [4.135.1] - 2026-12-19
### Fixed
- **OPS-oppslag fant ikke kinesiske brukbarhetsmodeller (f.eks. CN202789304U).** Gir oppslaget uten kind-kode 404, prøver appen nå nummeret med kind-kode, så docdb-formatet, før «OPS fant ikke dokumentet» vises.

## [4.135.0] - 2026-12-18
### Changed
- **Kopiering av CPC-klasser har fått tre valg per type.** «Grovklasser» (`H04L`) og «Hovedgrupper» (`H04L9/low`) har hver knappene **Alle** (alle klassene i saken) og **Valgte** (bare de «I bruk»). «Alle klasser» heter nå «Hovedgrupper», siden det er hovedgrupper som kopieres.
- **«Valgte» kopierer ikke lenger alle når ingen er valgt.** Du får meldingen «Ingen valgte klasser». Bruk «Alle» for å ta hele listen.

### Added
- **Enkeltvis kopiering:** hver klasselinje har to små knapper, som kopierer grovklassen eller hovedgruppen for bare den raden.
- Kopiert tekst har aldri mellomrom inni klassen (`B63B35/low`).
- **Kopierte klasser står alltid i CPC-rekkefølge,** uansett hvordan du har sortert listen eller satt I/A.

## [4.134.2] - 2026-12-18
### Removed
- **NPL tas ikke lenger med i xft-filen.** 4.134.0 la sitatlinjen inn som verdi, men AbS og SANT godtar den ikke. Filen har bare patentmothold, som før 4.134.0. Knappen heter fortsatt «xft».

## [4.134.1] - 2026-12-18
### Changed
- Knappen for å laste ned motholdene heter nå «xft» i stedet for «AbS», siden filen også kan brukes i SANT.

## [4.134.0] - 2026-12-18
### Changed
- **AbS-filen (.xft) tar nå med NPL.** Sitatlinjen (som i «Sitering») står i stedet for publikasjonsnummeret, på én linje, med de gule lappene som før. En NPL uten noe utfylt, og trukne mothold, tas ikke med.

## [4.133.0] - 2026-12-18
### Changed
- **NPL siteres etter Patentretningslinjene del B kap. IV pkt. 4.2 (WIPO ST.14).** Sitatlinjen er nå `FORFATTER. Tittel. Utgiver, dato [Hentet ÅÅÅÅ.MM.DD fra internett]. (URL) Relevante deler: …`. Forfatteren skrives med store bokstaver i linjen (lagres som du skrev den). Tom hentedato gir plassholderen `[Hentet ÅÅÅÅ.MM.DD fra internett]`, så den ikke glemmes. Før var linjen `Kilde, «Tittel», URL (hentet dd.mm.åååå)`.
- **Rapport-visningen viser hele NPL-siteringen som ett felt** (klikk kopierer), i stedet for kilde, dato og søker hver for seg.
- «Kilde» heter nå «Forfatter/organisasjon» for NPL. Eksisterende tekst i feltet beholdes; del den selv i forfatter og utgiver.

### Added
- To nye felt på NPL: **Utgiver** (publikasjon eller utgiver) og **Relevante deler** (avsnitt, punkt eller første og siste ord).
- **Publisert** for NPL kan oppgis som bare år (`2002`) eller måned (`2022.09`). Sitatlinjen skriver da «2002» eller «september 2022». P-forslaget gis bare når hele perioden ligger mellom prioritet og inngivelse, og advarselen «Hentet er før publisert» regnes fra periodens første dag.
- Datastruktur: schema 14 (`publisher`, `passage` på hvert mothold). Gamle data og eksportfiler lastes uten tap.

## [4.132.0] - 2026-12-18
### Changed
- **Mothold per krav i kravsvurderingen, uansett utfall.** Chipen for mothold viser nå hvilke dokumenter vurderingen ble gjort mot, også når kravet har nyhet eller oppfinnelseshøyde. Før kunne du bare velge mothold når kravet manglet nyhet eller oppfinnelseshøyde.
  - **Nyhet:** hvert selvstendige krav har ett eget mothold. Uselvstendige krav viser motholdet til kravet de avhenger av (ikke klikkbart). Det første valget du gjør, gjelder også de andre selvstendige kravene som ikke har noe valg, til du overstyrer ett enkelt krav.
  - **Oppfinnelseshøyde:** starter med nyhetsmotholdet. Du kan legge til flere (maks 2). Et E-dokument tas ikke med. Byttes nyhetsmotholdet og utgangspunktet er urørt, følger det med.
  - X/Y/A-kategoriene i søkerapporten er uendret: et mothold satt på et krav som har nyhet og oppfinnelseshøyde gir «A», aldri «X». Gamle saker laster uendret (ingen datamigrering).

## [4.131.3] - 2026-12-18
### Fixed
- **Stor visning av Arbeidsplan (⤢) åpnes jevnere.** 4.131.1 fjernet den tunge utregningen, men det hakket fortsatt av to andre grunner: hele skjermen ble gjort uskarp og dialogen skalerte inn (5–7 trege bilder), og sporet og bjelkene gled på plass fra standardhøyder akkurat mens dialogen åpnet. Nå åpnes visningen uten uskarphet og uten innglid (samme mørklegging som før), og sporet står riktig fra første bilde. Åpningen kommer ikke lenger i trinn som de andre store dialogene.

## [4.131.2] - 2026-12-18
### Fixed
- **«Slå opp som søknadsnummer» fikk ikke kontakt med OPS.** Søket sendte en ekstra header som nettleseren må få godkjent av OPS først, og det ble avvist, så dialogen ga «Fikk ikke kontakt med OPS» selv om vanlige oppslag virket. Søket sender nå bare de samme headerne som vanlig oppslag.

## [4.131.1] - 2026-12-18
### Fixed
- **Stor visning av Arbeidsplan (⤢) åpnes uten hakking.** «Belegg per dag» regnet ut hver sak på nytt for hver eneste dag, så åpningen frøs mens animasjonen gikk, og mer jo flere saker du har. Hver sak regnes nå én gang. Tallene i stripen og i Belegg-kortet er uendret. Med 400 saker gikk utregningen fra ca. 240 ms til ca. 4 ms.

## [4.131.0] - 2026-12-18
### Added
- **«Slå opp som søknadsnummer» for mothold.** Skriver du et søknadsnummer i stedet for et publikasjonsnummer (f.eks. US 14/647,780 eller et åttesifret EP-søknadsnummer), fant OPS ingenting og du fikk bare «OPS fant ikke dokumentet». Nå spør appen etter et slikt treff om nummeret skal slås opp som søknadsnummer. Du får en liste over publikasjonene (nummer, dato, tittel), velger én, og motholdets nummer byttes til den publikasjonen før de tomme feltene fylles som vanlig. Ingenting lagres før du trykker «Bruk». Oppslaget gjøres aldri av seg selv, fordi et åttesifret US-nummer også kan være et utstedt patent. Mens OPS svarer, viser listen grå plassholdere i stedet for en tom dialog. WO og NPL er ikke med.

## [4.130.0] - 2026-12-18
### Added
- **Belegg per dag i stor visning av Arbeidsplan (⤢).** Under sporet står en stripe med én søyle per arbeidsdag fra i dag: hvor mye arbeid dagen har, regnet på samme måte og med de samme bryterne som Belegg-kortet (sakstypevalget i tidslinjen endrer den ikke). Stiplet linje er 100 %, søyler over 100 % er røde, og en søyle over 200 % kuttes med ▲ på toppen. Forfalte saker legger hele arbeidsvinduet på de første arbeidsdagene fra i dag, som i belegget, så de synes som en topp der. Helger, røde dager og ferie har ingen søyle. Stripen står fast nederst når du ruller i «Én per linje». Oppsummeringen i panelet viser høyeste dag innen valgt horisont, f.eks. «Høyest belegg: 300 % (tir 22. des)». Arbeidsplan på Hjem og i sakslistene er som før.

## [4.129.1] - 2026-12-17
### Fixed
- **Motholdslisten passer i smale vinduer.** Siden referansefeltet ble bredere i 4.128.0, stakk hver motholdsrad ut av Vurdering i vinduer rundt 960–1024 px. Når listen er for smal, brytes raden nå over flere linjer: D-nummer, referanse og «×» øverst, kategorier, flagg, «Ferdig» og detaljene under. Publikasjonsnummeret kuttes fortsatt ikke. I brede vinduer er raden som før.

## [4.129.0] - 2026-12-17
### Added
- **«Én per linje» i stor visning av Arbeidsplan (⤢).** En bryter i toppen av stor visning skifter mellom «Pakket» (som før) og «Én per linje»: én rad per sak med saksnummer og tittel i en kolonne til venstre som står fast når du ruller sidelengs, sortert etter planlagt ferdig. Utført arbeid, forfalt-båndet og OP-sakens anslåtte Avgjørelse ligger i sakens egen rad; en sak med bare utført arbeid i utsnittet får også rad. Avsluttede saker vises ikke. Valget huskes på denne maskinen. Arbeidsplan på Hjem og i sakslistene er som før.
- **Oppdrag viser arbeidsvindu i detaljpanelet:** varigheten i arbeidsdager, fram til fristen.

### Fixed
- **Detaljpanelet kan nås med musen.** Panelet bytter ikke til oppsummeringen før musen har stått stille i 0,6 s utenfor bjelkene, og en bjelke tar over panelet først når musen blir værende på den. Musen kan dermed gå fra en bjelke, over andre saker, ned på panelet og rulle det på et lavt vindu. Utført arbeid, forfalt-bånd, ferie og røde dager under musen vises også når tastaturfokus forlater bjelkene.
- **«forfalt» i oppsummeringen følger belegget.** En sak med prioritet regnes som forfalt til også den planlagte datoen er passert, og en sak som ikke er fordelt regnes ikke som forfalt mens «Ikke fordelt» er slått av i belegget.
- **Oppdrag i Fristarkiv** vises i detaljpanelet som søkerens frist uten belegg, som på Belegg-kortet.

## [4.128.0] - 2026-12-17
### Added
- **NPL-mothold.** Hvert mothold har en bryter **Patent | NPL** foran referansefeltet. Et NPL-mothold (artikkel, nettside o.l.) har feltene Kilde (hovedfeltet), Tittel, URL, Publisert og Hentet. Er Hentet før Publisert, får du en advarsel, men datoen lagres. ↗ åpner URL-en, og bare adresser som begynner med `http://` eller `https://` blir lenker. Lesevisningen har en linje «Sitering» (`Kilde, «Tittel», URL (hentet dd.mm.åååå)`) som kopieres med et klikk.
- For NPL skjules det som bare gjelder patenter: Espacenet-lenken, OPS-oppslaget (⤓), Prioritet/inng., Søker, Oppfinner, CPC/IPC og E-flagget. P foreslås fortsatt ut fra Publisert. Bytter du tilbake til patent, er patentfeltene der som før; E fjernes når et mothold blir NPL.
- NPL-mothold kommer ikke med i AbS-eksporten (.xft) og vises ikke i «Sitert i andre saker».

### Changed
- Referansekolonnen i motholdslisten er bredere, så bryteren får plass uten at et publikasjonsnummer kuttes. I et smalt vindu kan kategoriene (X/Y/A) da brytes over to linjer.
- Lagret data er schema 13: hvert mothold får `npl`, `url` og `retrieved`. Eksisterende mothold blir patenter med tomme NPL-felt; ingenting går tapt.

## [4.127.0] - 2026-12-17
### Added
- **Endre rekkefølgen på mothold.** I Detaljer har hvert mothold et håndtak foran D-nummeret: dra det, eller bruk Alt + ↑/↓. Motholdene nummereres på nytt etter ny plass, og kravvurderingen følger med, så hvert krav peker på det samme dokumentet som før (også X/Y/A-kategoriene). Flyttingen kan angres. Når første brev er sendt, er D-numrene låst og håndtaket vises ikke, som for sletting.

## [4.126.0] - 2026-12-17
### Added
- **Detaljpanel i stor visning av Arbeidsplan (⤢).** Under sporet står saken musen eller tastaturfokuset er på: saksnummer og tittel, forløpssporet fra sakslistene, hvem sin frist det er (din, myk, søkerens eller oppdragets varighet, med OP-fasen), frist med nedtelling, planlagt dato ved buffer eller utsettelse, arbeidsvindu, hva saken teller i belegget (og hvorfor ikke: medlesing, prioritet, ikke fordelt eller bryteren av), notatet (opptil 4 linjer) og hint. Utført arbeid, ferie og røde dager vises også der. Uten valgt bjelke viser panelet en oppsummering: saker i utsnittet, forfalte og frist innen 7 dager (saker som ikke koster noe i belegget regnes ikke som forfalt). Panelet har fast høyde for vinduet (lavere på små skjermer, der innholdet ruller), så sporet over aldri flytter seg, og har ingen knapper. Frist teller ned mot datoen appen måler mot («buffret til …»).

### Changed
- **Stor visning har ikke lenger popup.** Informasjonen står i detaljpanelet i stedet, så den ikke dekker filtrene og tittelen. Popupen i Arbeidsplan på Hjem og i sakslistene er som før, og et klikk på en bjelke åpner fortsatt saken.

## [4.125.0] - 2026-12-16
### Changed
- **Globalt søk (Ctrl+K) viser forløpssporet.** Hver treffrad har samme chevron-spor som sakslistene (status og steg) til venstre. Til høyre står bare fristen («4 d igjen», «frist i dag», «2 d forfalt»); avsluttede saker har ingen fristtekst. Statusnavnet står ikke lenger som tekst i tillegg.

## [4.124.0] - 2026-12-16
### Added
- **Saken forlater lista rolig.** Når en statusendring gjør at saken ikke lenger hører hjemme i lista, skifter merket farge (150 ms), så lukkes raden (180 ms) og de andre radene glir opp. Endringen er lagret og lista tegnet med en gang; bare et speilbilde av raden beveger seg, så ingenting kan klikkes på to ganger. Tastaturfokus går til raden på samme plass.
- **Fristendring gir tilbakemelding.** Når fristen på en sak endres, glir fargen på dagsmerket over i den nye over 300 ms, og raden får et kort lys. Fristarkiv vises fortsatt som søkerens svarfrist. Bare fargen glir; tallet i merket skifter med en gang (bevisst, ingen tallanimasjon). Bevegelsen gjelder bare saken du selv endret, ikke omtegninger etter skriving fra en annen fane.
- Ingen av bevegelsene brukes med redusert bevegelse: da oppdateres lista rett og slett.

## [4.123.0] - 2026-12-16
### Changed
- **Belegg-kortet viser endringen.** Når belegget endres, glir søylen og fargen over til den nye verdien, og prosenten teller opp eller ned, så du ser hva handlingen gjorde og når den går over 60 % eller 80 %. Tallet som regnes ut er det samme som før. Skjermlesere får det endelige tallet med en gang, og første visning står stille.
- **«⇄ Planlegg» viser flyttingen.** Når forslaget vises, endres eller avbrytes, glir sakene fra der de lå til den nye plassen. Ved «Bruk» blekner et stiplet omriss der saken lå, og saken får en kort ring. Forslaget og det som lagres ved «Bruk» er uendret. Ingen glid mens du drar en sak.
- Med «redusert bevegelse» slått på i operativsystemet står alt dette stille.

## [4.122.0] - 2026-12-16
### Changed
- **⏱ og ⋯ på saksradene står ikke lenger i Tab-rekkefølgen.** Lista er ett stopp. Historikk ligger nå også i ⋯-menyen, og «m» på en rad åpner menyen (Esc lukker, Tab går ut av den). Med musa virker knappene som før.

### Added
- **Saklista kan betjenes med tastaturet.** Lista er ett stopp i Tab-rekkefølgen. ↑/↓ flytter mellom radene, Home/End går til første og siste, Enter åpner saken, og «m» åpner ⋯-menyen på raden. Piltaster og Enter virker bare når selve raden har fokus, så ⏱, ⋯ og menyen beholder sin egen oppførsel. Fokus blir stående på samme sak når lista tegnes på nytt. Hver rad har en tekst for skjermlesere med saksnummer, tittel og frist, og i Fristarkiv leses fristen som søkerens svarfrist. Raden får en myk glorie ved fokus og et kort fargeskifte når den åpnes (ikke med redusert bevegelse).

## [4.121.0] - 2026-12-16
### Added
- **Ctrl+Z angrer.** Mens «Angre»-varselet vises, angrer Ctrl+Z (Cmd+Z på Mac) handlingen, så lenge fokus ikke står i et tekstfelt og ingen dialog er åpen.
- **«Angre»-varselet viser hvor lenge det står.** En strek under varselet krymper, og både strek og nedtelling står stille mens pekeren eller fokus er på varselet.

### Changed
- **Feilvarsler blir stående til du lukker dem.** De har en lukkeknapp (×) og leses opp av skjermlesere som varsel. Samme feil flere ganger på rad telles opp med «(×3)» i stedet for å stable seg. Esc lukker et feilvarsel med fokus. Vanlige varsler forsvinner som før etter 2,8 sekunder.
- **«Angre»-varselet står i minst 10 sekunder** (før 6).
- **Varsler glir ut.** Et varsel (også Angre) som forsvinner glir 16 px til siden på 200 ms, og varslene over glir ned. Bevegelsen er av når systemet er satt til redusert bevegelse.

## [4.120.1] - 2026-12-16
### Fixed
- **Stikkord: piltast ned + Enter på et forslag legger bare inn forslaget.** Før ble også teksten du hadde skrevet (for eksempel «privats») lagt inn som et eget stikkord ved siden av «privatsøker».

## [4.120.0] - 2026-12-16
### Added
- **«Søk i alle saker»-knapp i menyen til venstre.** Åpner det globale søket, som Ctrl+K.
- **Filterfeltet i sakslistene:** `/` hopper til feltet (ikke mens du skriver i et felt), og Esc tømmer det.
- **Tellelinje under filteret:** «N av M saker matcher» oppdateres mens du skriver, også ved null treff. Skjermlesere får den som statusmelding.
- Radene som vises etter filtrering toner inn på 180 ms, og tellelinjen endres mykt. Gjelder ikke når systemet ber om redusert bevegelse.

## [4.119.0] - 2026-12-14
### Changed
- **Notatet på CPC-klassene er et felt rett i raden.** Hver klasse har et notatfelt til høyre for beskrivelsen, og feltene står i én kolonne nedover lista, så alle notatene er synlige samtidig. Skriv rett i feltet. Enter eller å gå ut av feltet lagrer, og Esc setter tilbake det som var lagret. Alt + ↑/↓ i feltet flytter raden og lagrer det du har skrevet. Tab går fra notat til notat nedover kolonnen, og Shift+Tab oppover. Blyantknappen og notatlinja under raden er fjernet.

## [4.118.1] - 2026-12-14
### Fixed
- **Søker og oppfinner på mothold hentes med latinske bokstaver.** Når navnene i OPS er skrevet på for eksempel kinesisk, koreansk eller japansk, brukes nå EPOs latinske form (som «HUAWEI TECH CO LTD [CN]»). Navn som allerede er latinske hentes som før, slik de ble innlevert. Felter som alt er fylt ut endres ikke; tøm feltet og hent på nytt for å få den latinske formen.

## [4.118.0] - 2026-12-14
### Added
- **I eller A på CPC-klassene.** En klasse som er krysset av som «I bruk», får en liten knapp med I (oppfinnelsesinformasjon) eller A (tilleggsinformasjon). Klikk på den for å bytte. En ny avkryssing gir I. Krysser du av en klasse, beholdes merket til du krysser den av igjen. Klasser som var krysset av fra før, regnes som I.
- **Notat på hver CPC-klasse.** Blyanten på raden åpner et felt under klassen. Enter eller å klikke utenfor lagrer, og Esc avbryter. Notatet vises under koden, og søket finner tekst i det. Kopiknappene tar aldri med notatene.

### Changed
- **«Sorter etter hierarki» setter I-klassene først**, så A-klassene og til slutt de som ikke er i bruk. Hver gruppe står i CPC-rekkefølge.
- Lagringsformatet er versjon 12. Eksisterende data trenger ingen omskriving. En eksportfil fra denne versjonen gir en advarsel om nyere versjon i eldre apper.

## [4.117.0] - 2026-12-14
### Added
- **Sorter CPC-klassene etter hierarki.** Knappen «Sorter etter hierarki» setter klassene på saken i CPC-rekkefølge (seksjon, klasse, underklasse, hovedgruppe, undergruppe). Sorteringen kan angres. Står en undergruppe rett under en overordnet klasse i lista, får den innrykk.
- **Flytt CPC-klasser for hånd.** Dra i grepet til venstre på raden, eller flytt raden med Alt + ↑/↓. Nye klasser legges fortsatt nederst.

### Changed
- **CPC-klassene vises med mellomrom etter underklassen**, for eksempel «B63B 35/00», på saken, i hierarki-tooltipen og i forslagslista. De lagres og kopieres fortsatt uten mellomrom («B63B35/low»).
- **Kopiknappene tar bare med de valgte klassene.** Er én eller flere klasser krysset av som «I bruk», kopierer «Grovklasser» og «Alle klasser» bare dem, i rekkefølgen i lista. Er ingen krysset av, kopieres alle som før.

## [4.116.1] - 2026-12-14
### Fixed
- **CPC-feltet tømmes når du åpner en annen sak.** Tekst du hadde skrevet, og en melding om en ukjent kode, ble stående med til neste sak, og ett trykk på Enter der lagret den ukjente koden i feil sak. Nå starter feltet tomt i hver sak. Tegnes den samme saken på nytt, blir det du har skrevet stående.

## [4.116.0] - 2026-12-14
### Changed
- **CPC-søket finner koden uten skråstrek.** «b63b3514» gir nå treff på B63B35/14, på samme måte som «B63B35/14» og «b63b 35/14». En kode som passer nøyaktig står først i lista. Når teksten uten skråstrek passer to koder (som A44B1/126 og A44B11/26), vises begge.
- **Enter lagrer den riktige koden.** Skriver du en kode uten å velge fra lista, lagres koden slik den står i CPC-databasen, uten mellomrom. Før ble «H04L 9/32» lagret med mellomrommet og viste «beskrivelse ikke tilgjengelig».

### Added
- **Varsel for koder som ikke finnes.** Finnes ikke koden i CPC-databasen, står det en melding under feltet, og koden lagres først når du trykker Enter en gang til. Passer teksten to koder, lagres ingenting før du velger en av dem i lista.

## [4.115.0] - 2026-12-14
### Added
- **Prioritetsdatoen kan også kopieres fra sakshodet.** Klikk på datoen etter «Prioritet» for å kopiere den, uten ordet «Prioritet».
- **«Hva er nytt» etter en oppdatering.** Første gang du åpner appen i en nyere versjon, åpnes «Hva er nytt» av seg selv og viser alle versjonene siden den du hadde, nyeste først. Det virker uansett om du oppdaterte med «Installer», «Last ned» eller ved å bytte filen selv, og uten nett. Dialogen vises én gang per versjon. Den vises ikke første gang appen åpnes på en maskin, og heller ikke i en fane som bare kan lese.

## [4.114.1] - 2026-12-14
### Changed
- **Bare «Til fordeling» ved «+ Legg til saker».** Den lille lenkeknappen «↗» til SharePoint-siden er fjernet fra Oversikt og Nye saker, siden popupen har den samme lenken. Lenken i popupen bærer etiketten fra Innstillinger, for eksempel «Åpne Oppgavefordeling ↗».

## [4.114.0] - 2026-12-14
### Added
- **«Til fordeling»: sakene fra SharePoint-siden i en popup.** Knappen står ved «+ Legg til saker» på Oversikt og Nye saker, når lenken til nye saker er satt i Innstillinger. «Hent fra SharePoint» åpner siden i et nytt vindu. Der klikker du på bokmerket «Send til PatentDesk». Bokmerket leser listen og visningen siden viser, med din egen innlogging, og sender radene tilbake. Så lukker vinduet seg. Bokmerket drar du til favorittlinjen én gang, fra popupen.
- **Søk og filter i tabellen.** Søk i alle kolonner, velg faggruppe, eller skjul saker du allerede har. Fristen for tilbakemelding er gul når det er 3 arbeidsdager eller færre igjen.
- **«Opprett sak» per rad.** Knappen fyller ut «Legg til sak» med saksnummeret (delt etter årstallet, for eksempel «2024 1187»), tittelen (Saksbeskrivelse) og fristen (Leveringsfrist), som Ny og ikke tildelt. Saken lagres først når du lagrer. Saker du allerede har, er merket «Finnes».

### Security
- **PatentDesk tar bare imot tabellen fra SharePoint-siden og fra vinduet appen selv åpnet.** All tekst fra listen vises som ren tekst. Tabellen lagres ikke, og ingenting sendes til SharePoint. Henting krever at PatentDesk kjører via Start-Apper (http://localhost). Den virker ikke når filen er åpnet direkte.

## [4.113.0] - 2026-12-14
### Added
- **Kopier fra sakshodet med ett klikk.** Klikk på saksnummeret, tittelen eller innleveringsdatoen for å kopiere verdien nøyaktig slik den står. Klikk på fristen kopierer alltid den faktiske fristen, også når saken har buffer og blokken viser den planlagte datoen. Du får meldingen «✓ Kopiert: …». Enter eller mellomrom gjør det samme. Drar du for å markere en del av teksten, kopieres bare det du markerte.
- **Blyant ved feltene i sakshodet.** Hold musa over saksnummer, tittel, datoene, buffer, medlesing, varighet eller frist, og en blyant dukker opp. Den åpner «Rediger sak» med det feltet valgt, så du slipper å lete i dialogen. Blyanten vises ikke i en fane som bare kan lese.

## [4.112.0] - 2026-12-14
### Added
- **«Planlagt ferdig» i «Rediger sak».** Et datofelt ved siden av «Buffer (dager)». Skriv datoen du vil være ferdig, så regnes bufferen ut, og omvendt. Tom buffer viser standarddatoen som plassholder. Datoen lagres som buffer, så den følger fristen hvis fristen endres. En dato etter fristen godtas bare der saken kan utsettes.
- **«Prio uten 3-månedersgrense» i «⇄ Planlegg ▾».** Av som standard. Er den på, kan Planlegg flytte en Ny-sak med prioritet mer enn 3 måneder før fristen. Er den av, blir en prio-sak du selv har lagt tidligere stående. Planlegg henter fortsatt ikke inn saker som ligger etter horisonten.

### Changed
- **Ny-saker med prioritet kan legges så tidlig du vil.** 3-månedersgrensen og taket på 90 dager gjelder ikke for dem, verken når du drar bjelken, i «Rediger sak», i belegget eller i fristlista. Tas prioriteten bort, gjelder grensen igjen; det lagrede tallet beholdes.

## [4.111.0] - 2026-12-14
### Added
- **Frist på medlesinger du gjør for andre.** «+ Ny medlesing» har et felt for frist, og det må fylles ut. Fristen vises i lista under «Jeg medleser».
- **«Medlesing – frist snart» på Hjem.** Kortet viser hver pågående medlesing som har 3 arbeidsdager eller færre igjen til fristen, og de som har passert den. Helg, helligdager og ferie teller ikke, så kortet dukker opp før ferien når fristen ligger like etter. Et klikk åpner medlesingen. Fullførte medlesinger vises ikke.
- **Angre på medlesing.** Opprettelse, avkrysning, typebytte, «Merk som fullført»/«Gjenåpne», endringer og sletting kan angres fra varselet nederst.

### Changed
- **Saksnummer, saksbehandler, dato og frist kan rettes** i detaljvisningen for en medlesing. Saksbehandler velges fra kollegalista, eller du legger til en ny. Statistikken følger med.
- **Lista «Jeg medleser» har pågående øverst**, sortert etter frist, og fullførte under, nyeste først.
- **Dubletter stoppes.** En ny medlesing med samme saksnummer som en pågående blir avvist. Er den forrige fullført, får du en advarsel og kan opprette likevel (for eksempel en ny runde). Er datoen frem i tid, får du også en advarsel. Fristen kan ikke være før datoen.
- **Eldre medlesinger får datoen sin som frist** (dataversjon 11). Pågående gamle medlesinger kan derfor stå som forfalt på Hjem til du retter fristen.
- **Flytter du datoen på en medlesing der fristen er lik datoen**, flytter fristen med, så du ikke må rette fristen først.

### Fixed
- **Notatet på en medlesing lagres mens du skriver.** Før ble det bare lagret når du forlot feltet, så teksten kunne gå tapt hvis du lukket fanen rett etter at du skrev.
- **Importerte medlesinger tas bare inn med kjente felt.** Ukjente felt og ugyldige typer i en importfil kan ikke lenger komme inn i lista.
- **«Hos medleser» viser saksnummeret saken har nå.** Endret du saksnummeret i «Rediger sak» etter at saken var sendt til medlesing, sto det gamle nummeret igjen i lista.

## [4.110.0] - 2026-12-11
### Added
- **Eksportfilen sier hvilken dataversjon den har.** Eksport, sikkerhetskopier og arbeidsfilen får `schemaVersion` og `appVersion`.
- **Advarsel ved import av en fil fra en nyere PatentDesk.** Import-dialogen sier at noen data kan gå tapt og ber deg oppdatere appen først. Du kan fortsatt laste inn. Gjelder også gjenoppretting av sikkerhetskopier. Eldre filer uten versjon gir ingen advarsel. Advarselen virker bare fra denne versjonen av; eldre installerte versjoner kjenner ikke feltet.

### Changed
- **En arbeidsfil fra en nyere PatentDesk blir verken lest inn eller overskrevet.** Før kunne en eldre app laste den inn og skrive den tilbake uten feltene den ikke kjente (for eksempel formelle undertyper i rundene). Nå vises en melding om å oppdatere appen, og filen står urørt.

## [4.109.1] - 2026-12-11
### Changed
- **Medlesing står over Alle saker i menyen til venstre.** Tastatursnarveiene følger med: 7 åpner nå Medlesing og 8 Alle saker, og oversikten («?») viser det samme.

## [4.109.0] - 2026-12-11
### Changed
- **Samme statusfarge i hele appen.** Statusmerkene (sidefelt, lister, sakssiden, runder), diagrammet i Statistikk, medleser-stolpene og hendelsesloggen bruker nå fargene fra forløpssporet, som tidslinjen og Saksflyt allerede gjør. Fristarkiv er sand i stedet for grå. Viderebehandling har sporets farge, for eksempel plomme i Skog i stedet for olivengrønn, så den ligner ikke lenger «I dag»-markøren. I Patentstyret-temaet er Ny mørkegrønn i stedet for blå. Runde-knapper, «Utsatt»-merker og D2 i Kravkart følger Viderebehandling-fargen som før.
- **«Faktisk frist» på tidslinjen er nøytral grå** i alle temaer. Den stiplede streken bak bufferen ligner ikke lenger en status eller «I dag».
- **Avsluttet er fortsatt nøytral grå.** I Sand-temaet er den gjort kjøligere, så den ikke ligner det nye sandfargede Fristarkiv-merket. «Avsluttet» i loggen, «Ingen mål satt» og de stiplede kantene for «ikke fordelt» og forslagene fra «⇄ Planlegg» bruker nå den nøytrale fargen i stedet for Fristarkiv-fargen.

## [4.108.2] - 2026-12-11
### Fixed
- **Tidslinjen har samme statusfarger som sakslistene og Saksflyt.** Stolpene på «Arbeidsplan» (og prikkene i filterknappene) henter nå fargene fra forløpssporet. Viderebehandling har samme farge som i listene, for eksempel plomme i Skog i stedet for olivengrønn. Fristarkiv er sand i stedet for grå. I Skog er Viderebehandling-stolpene derfor ikke lenger lette å forveksle med den olivengrønne «I dag»-markøren. I Patentstyret-temaet er Ny mørkegrønn, som i sporet, i stedet for blå.

## [4.108.1] - 2026-12-11
### Fixed
- **Saksflyt-kortene på Hjem står rett.** Etiketten og tallet står på samme linje i alle fire kortene, uansett vindusbredde. Før var innholdet midtstilt, så tallene hoppet opp og ned når et kort hadde mer tekst. Klokka foran «Fristarkiv» er fjernet, som i sakslistene. «Avgjort» har fått en nøytral grå tone og stripe, så kortet ikke ligner «Nye saker». Fargene for utfallene står fortsatt i søylen. Varselmerket for saker i 3.+ runde har fått ⚠, som «⚠ R3» i listene.

## [4.108.0] - 2026-12-11
### Added
- **Bryterne for belegget står også i «Hva teller?».** Øverst i panelet på belegg-kortet kan du nå velge om Oppdrag, saker som ikke er fordelt, saker hos medleser og Viderebehandling skal telle. Tallet og listen oppdateres med en gang, og panelet blir stående åpent. Det er de samme bryterne som i Innstillinger › Belegg, så en endring det ene stedet vises det andre. Grupper under «Teller ikke» som kan slås på, sier nå «(kan slås på over)».

## [4.107.1] - 2026-12-11
### Fixed
- **Statusblokken i sakslistene står rett.** Sporet er nå like bredt som blokken, så statusteksten («Viderebehandling R2») aldri går forbi chevronene, og høyre kant er lik i alle rader. Teksten starter likt i alle rader: klokka foran Fristarkiv og ⚠ foran Viderebehandling er fjernet, og ⚠ står i stedet i rundemerket («⚠ R3»). Avsluttede saker har samme radhøyde som aktive, og oppdrag viser «Oppdrag · 5 d» i stedet for bare «5 dager».

## [4.107.0] - 2026-12-11
### Added
- **«Sjekk mot SANT» leser saksoversikten fra SANT.** Marker oppgavelista i SANT, kopier (Ctrl+C) og lim den inn i dialogen. Saksnummer, frist og oppgavetekst leses for hver sak, også når fristen står som «Utløpt frist 2026.06.27». Tittelen leses når raden har alle kolonnene. Status leses ikke fra SANT. Merket «Under arbeid» er borte.

### Changed
- **«Sjekk mot SANT» står på alle sakslistene.** Knappen står nå på Nye saker, Fristarkiv, Viderebehandling, Oppdrag og OP-saker i tillegg til Alle saker. Sammenligningen gjelder fortsatt hele sakslista.
- **Avkortede titler fra SANT.** SANT korter ned lange titler med «(...)». Stemmer starten med tittelen i PatentDesk, regnes tittelen som lik. Ellers står saken under «Uklart», og tittelen brukes aldri.
- **Mindre støy under «Bare i PatentDesk».** Saksoversikten i SANT viser bare oppgavene dine på patentsøknader. Saker i Fristarkiv, oppdrag og OP-saker som ikke står der, listes derfor ikke lenger som «Bare i PatentDesk». En linje sier hvor mange som ikke er sammenlignet. Står en Fristarkiv-sak i SANT-lista, sammenlignes den som før.

## [4.106.0] - 2026-12-11
### Added
- **Velg selv hva som teller i belegget.** Under Innstillinger › Belegg finnes det nå fire brytere: «Oppdrag teller», «Saker som ikke er fordelt teller», «Saker sendt til medlesing teller» og «Viderebehandling teller». Som standard er det slik det har vært: bare Viderebehandling er på. Et oppdrag teller med varigheten sin fram til fristen, og hele varigheten fra i dag hvis det er forfalt. Slår du på «ikke fordelt», er de sakene med i tallet, og linjen «mulig tillegg» forsvinner. Bryterne gjelder bare belegg-kortet og «Hva teller?», ikke «⇄ Planlegg», tidslinjen eller ferievarselet. Fristarkiv, OP i ventefase og avsluttede saker teller aldri. «Hva teller?» viser hvorfor en sak er med («ikke fordelt», «hos medleser») eller holdt utenfor. Bryterne følger med eksport og import.

## [4.105.0] - 2026-12-11
### Changed
- **Forløpssporet viser tydeligere hvor saken står.** Sporet har nå de samme tre stegene som Saksflyt på Hjem: Ny → Fristarkiv → Viderebehandling. Formalia (alltid fullført) og Avgjørelse (aldri startet på en aktiv sak) er fjernet, og Fristarkiv og Viderebehandling har hver sin plass i stedet for å dele én.
- **Én farge per status, i hvert fargetema.** Bare steget saken står på er farget, og det er litt høyere enn de andre; fullførte steg er nøytrale grå. Fristarkiv er sand med striper (søkerens tur), og Viderebehandling har en egen farge som ikke ligner Ny. I Skog var Ny, fullført og Viderebehandling før alle grønne. Saksflyt-kortene på Hjem bruker de samme fargene.
- **Runden står som et merke** («R2») fra 2. runde, i stedet for i teksten. Fra 3. runde er merket i varselfargen og får ⚠, og «Viderebehandling» skrives helt ut.
- **Alle saker ser ut som de andre listene.** Statusblokken (teksten over minisporet) står først i raden, og de brede pilene til høyre er borte. En avsluttet søknad viser utfallet som en farget etikett (Meddelt, Avslått, Henlagt) i sporets sted, eller «Avsluttet» når utfallet ikke er registrert. «Ingen runde» (en sak som ble avsluttet rett fra Ny) vises ikke lenger i lista, men står i saksloggen.

## [4.104.4] - 2026-12-10
### Fixed
- **OP-kortet på Hjem står likt med fristlista.** Hver OP-rad starter nå med minisporet (fasen og de fem chevronene, samme bredde som for søknader), så dager-merket og saksnummeret står i samme kolonne som i radene over. Fasenavnet til høyre i raden er fjernet, siden det nå står over sporet.

## [4.104.3] - 2026-12-10
### Fixed
- **OP-saker: en svarfrist du har lagt inn, vises som «bekreftet».** I fasen «Venter på svar» sto det «forslag · kontroller i SANT» ved fristen selv om datoen var «Svarfrist patenthaver» som du hadde lagt inn selv, eller bekreftet med «✓ Bekreft». Nå står det «bekreftet». Utregnede frister i andre faser er fortsatt merket som forslag.

## [4.104.2] - 2026-12-10
### Fixed
- **3-månedersgrensen for Ny gjelder overalt.** En buffer som ville startet en ny sak mer enn 3 måneder før fristen, regnes nå som den største tillatte bufferen i tidslinjen, belegget, fristlista og «⇄ Planlegg». Det gjelder også standardbufferen fra Innstillinger og saker som allerede hadde en større buffer. Det lagrede tallet endres ikke, så ingenting går tapt.

## [4.104.1] - 2026-12-10
### Fixed
- **En Ny-sak planlegges aldri påbegynt mer enn 3 måneder før fristen.** Grensen gjelder første arbeidsdag i arbeidsvinduet og er nøyaktig 3 kalendermåneder (frist 31. mai → tidligst 28./29. februar). Ferie og helligdager tas med, så grensen blir lavere når vinduet strekker seg over dem.
  - «⇄ Planlegg»: grensen gjaldt før datoen saken skulle være ferdig (90 dager), så vinduet kunne starte rundt to uker for tidlig.
  - Dra i tidslinjen og Alt + ←/→: bjelken stopper ved grensen.
  - «Rediger sak»: en buffer som er for stor, gir en melding med største tillatte buffer, og saken lagres ikke.
  - Viderebehandling, oppdrag og OP-saker er som før.

## [4.104.0] - 2026-12-10
### Added
- **Oppgaver i OP-saker: hva du skal gjøre nå, og hva du venter på.** Sjekklisten under OP-panelet er nå kortet «Oppgaver». Det viser sjekklistepunktene og milepælene fra «Saksdatoer» i én liste, fase for fase: svar mottatt, oppstartsmøte holdt, varsel om tilstrekkelig opplyst, kontrollfristene (a) og (b) og avgjørelse sendt. Punktene krysser du av selv. Milepælene krysses av når datoen er lagt inn, eller når saken har gått videre fra fasen. Øverst står «Nå» med første punkt som ikke er gjort i fasen, og med fasens frist. I ventefasene står det «Venter på» (svar fra patenthaver, eller partene) og et ev. punkt du fortsatt kan gjøre. Fasene som er ferdige, er slått sammen. Datoer som er anslag, er merket.
- **Linjen «Nå» på kortene i OP-saker-lista**, eller «Venter på … · frist» i ventefasene.
- **Kortet «OP-saker» på Hjem**, under fristlista. Det viser én rad per aktiv OP-sak, også i ventefasene, delt i «Din tur» og «Venter». Peker du på en rad, markeres bjelkene til saken i tidslinjen (også den anslåtte Avgjørelse-blokken), og omvendt. Klikk eller Enter åpner saken. Kortet vises bare når du har minst én aktiv OP-sak. En frist i en ventefase er stiplet (den er partenes), men blir rød når den er passert, som i Fristarkiv.

### Changed
- Sjekklistepunktet «Varsel om tilstrekkelig opplyst sendt» vises nå som milepælen med samme navn i Skriftveksling, så det ikke står to ganger. Et kryss du har satt der, teller fortsatt. Kryssene og malen (Innstillinger → «Sjekkliste-mal (OP-sak)») er ellers uendret.

## [4.103.0] - 2026-12-10
### Changed
- **Status står først i sakskortene.** På sidene Nye saker, Viderebehandling, Fristarkiv, Oppdrag og OP-saker, og i fristlista på Oversikt, står statusen nå helt til venstre, før dager til frist: statusteksten øverst og forløpspilene under, som én blokk. Kortet leses da fra venstre: status og frist, saksnummer og tittel, merker (prioritet, utsatt, notat osv.) og til slutt menyen. Tittelen får plassen som ble ledig til høyre, og på mellomstore skjermer blir den stående på første linje. Alle saker er uendret. På telefon vises bare statusteksten, slik Oversikt alt gjorde.

## [4.102.0] - 2026-12-10
### Added
- **«✓ Bekreft» på en anslått OP-frist.** Når fristen for fasen er et anslag regnet fra inndatoen, står det en «✓ Bekreft»-knapp ved siden av den i OP-panelet. Er fristen i SANT den samme, klikker du på knappen i stedet for å skrive inn datoen. «Anslag»-merket forsvinner da fra saken, listene og tidslinjen, og fristen står som «bekreftet». I «Venter på svar» blir datoen lagret som svarfristen til patenthaver, så Oppstart regnes fra en reell dato. Avgjørelse er fortsatt et anslag til en kontrollfrist gjelder. Datoen, belegget og tidslinjen er uendret, og «Angre» tar bekreftelsen tilbake.

## [4.101.1] - 2026-12-10
### Fixed
- **Valgmenyen for «⇄ Planlegg» gikk under vinduskanten.** Når arbeidsplanen ligger nederst på skjermen, åpnes menyen nå oppover, så hele lista vises. Er det ikke plass noen vei, kan menyen rulles.

## [4.101.0] - 2026-12-10
### Added
- **«Status [år]» i Statistikk.** Et kort øverst viser årets nybehandlinger mot årsmålet. Fremdriftsstolpen viser det som er gjort, anslaget og en strek for hvor du burde vært i dag. Under stolpen står gjort av mål, antall foran eller bak skjema, anslaget ved årsslutt, hvor mange som trengs per uke for å nå målet, og samme tid i fjor.
  - Skjemaet regnes i arbeidsdager, så helg, helligdager og ferie teller ikke.
  - «Samme tid i fjor» vises bare når hendelsesloggen går tilbake til januar i fjor.
  - Tidligere år viser resultatet mot målet. Framtidige år viser bare det som er planlagt.

### Removed
- **Avgjørelser i Statistikk.** Kortet «Avgjort i [år]» og kolonnen «Avgjort» i månedstabellen er fjernet.
- **«Alle år» i Statistikk.** Kortet er erstattet av «Status [år]».
- **Statusmerket under grafen** («På sporet / Nær målet / Under mål» med anslag). Det står nå i statuskortet.

## [4.100.0] - 2026-12-10
### Changed
- **En forfalt sak koster hele arbeidsvinduet i belegget.** Før kostet en forfalt sak fast 3 arbeidsdager, uansett type. Det undervurderte gamle restanser: en forfalt Ny-sak der arbeidet ikke er gjort, er fortsatt et helt vindu med arbeid, men talte mindre enn en sak med frist om to uker. Nå teller en forfalt sak hele arbeidsvinduet sitt (Ny 10, Viderebehandling 3, OP etter fase eller sakens egen varighet, eller det du har satt i Innstillinger), lagt på de første arbeidsdagene fra i dag. Helg, røde dager og ferie hoppes over. Er vinduet lengre enn perioden, går resten over i «neste periode». Kostnaden vokser ikke med hvor gammel saken er. Belegget hopper derfor opp dagen etter at en frist ryker, og et stort etterslep holder tallet høyt til sakene er sendt. Dette erstatter valget fra 4.19.0.
- Forfalt-båndet i tidslinjen er like langt som sakens vindu, og popupen viser antall dager. «⇄ Planlegg» regner med de samme dagene når den måler topp og overlapp, så en forfalt Ny-sak tar mer plass i planen enn før. «Hva teller?» viser «Forfalt · vindu N d».
- Uendret: sendt til medlesing, Fristarkiv, OP i ventefase, ikke fordelt, oppdrag og Ny med Prioritet der fristen er passert koster fortsatt ingenting.

## [4.99.1] - 2026-12-10
### Changed
- **Endringsloggen åpnes i PatentDesk.** «Endringslogg» i menyfoten viser nå de 25 siste versjonene i en dialog i stedet for å åpne GitHub, også uten nett. Nyeste versjon er åpen, de eldre er sammenfoldet, og gruppene står på norsk (Lagt til, Endret, Rettet …). Eldre versjoner finner du via «Åpne på GitHub» nederst.
- **«Hva er nytt» viser bare det som er nytt.** Etter «Se etter oppdatering» henter lenken endringsloggen fra GitHub og viser bare versjonene som er nyere enn din. Uten nett får du en melding og lenken til GitHub. Ctrl-klikk på begge lenkene åpner GitHub som før.

## [4.99.0] - 2026-12-10
### Added
- **«Prioritet fra annen søknad».** En ny avkrysning i «Legg til sak» og «Rediger sak» for søknader. En Ny søknad som krever prioritet fra en annen søknad, får myk frist: den kan utsettes uten grense, og «⇄ Planlegg» skyver den først når det er trangt. Når den faktiske fristen (ikke den planlagte datoen) er passert, gir den ingen straff i belegget og intet forfalt-bånd, og den er ikke med i planen; «Hva teller?» viser den for seg. Er bare den planlagte datoen passert (positiv buffer), teller den som vanlig Ny-arbeid. Dra-brikken advarer ikke om utsettelse for den. Boksen krysses av når du endrer en dato i dialogen og prioritetsdatoen er før innleveringsdatoen; den krysses ikke av når dialogen åpnes, og fjernes aldri av seg selv. Saken får et «prio»-merke i listene og tidslinjen. Flagget virker bare i Ny.

### Fixed
- **Bufferfeltet i «Rediger sak» følger innstillingen for myk frist.** Et negativt tall (utsettelse) tillates nå for typene som er satt til myk frist i Innstillinger, ikke bare Viderebehandling — det samme som dra i tidslinjen og «⇄ Planlegg».

## [4.98.0] - 2026-12-10
### Changed
- **Medlesere i Statistikk viser begge veier.** Tabellen har én rad per kollega med «Leste for meg» (dine saker de har lest) og «Jeg leste for» (registreringer i «Jeg medleser», pågående og fullførte), hver med siste 12 måneder og totalt. «Sist» er den nyeste datoen i begge retninger. Navn matches uten hensyn til store og små bokstaver; gamle fritekstnavn som ikke står på lista, får egen rad. Stolpen er delt i to farger, én per retning. Sortert etter flest medlesinger siste 12 måneder i sum.

## [4.97.0] - 2026-12-10
### Changed
- **Én kollegaliste for medlesing begge veier.** Lista under Innstillinger › Medlesere («Kolleger du medleser med») brukes nå både når du sender en sak til medlesing og når du registrerer en medlesing du gjør selv.
- **«+ Ny medlesing» har nedtrekksliste for saksbehandler.** I stedet for et tekstfelt velger du blant de aktive kollegene på lista. «+ Ny saksbehandler…» gir et tekstfelt; navnet legges da på lista som aktiv. Står navnet der fra før (også som inaktiv), brukes listas skrivemåte og det legges ikke til to ganger. Medlesinger du alt har registrert, er uendret.

## [4.96.0] - 2026-12-10
### Added
- **Formelle feil: bedre hjelp for tastatur og skjermleser.** Typemerkelappens tekst forklarer at 4–7 gjelder når markøren står i kravtabellen, ✗-knappen leses opp med typene, velgeren er en navngitt gruppe, og snarveisarket har 4–7 rett under 1–3.
- **Nettleserlagring i Innstillinger › Data.** En ny rad viser hvor mye av nettleserens lagring (antatt ~5 MB) som er brukt, med en stolpe fordelt på saker, saksdetaljer, annet i PatentDesk og andre apper på samme adresse.
- **Varsellinje når lagringen fylles opp.** Fra 70 % vises en gul linje under sidens tittel på alle sider; fra 90 % blir den rød og ber deg eksportere JSON. Lagringen måles ved oppstart og etter lagring, høyst hvert 30. sekund.
- **Varsellinje når dataene bare ligger i nettleseren.** Uten valgt datamappe, eller uten gitt tilgang, vises en linje med «Velg mappe» eller «Gi tilgang» og «Ikke nå» (skjuler den til neste oppstart). I en nettleser uten mappestøtte ber linjen deg eksportere JSON jevnlig. Linjen erstatter den gamle meldingen «Datamappen er ikke tilkoblet».
- **En fane til er kun for lesing.** Åpner du PatentDesk i en fane til, kan den bare leses («Åpen i en annen fane — kun lesing», og «Kun lesing ·» foran fanetittelen). Ingenting lagres fra den fanen: ikke saker, innstillinger, arbeidsfil, daglig kopi, øyeblikksbilder eller brukstellere. «Ta over» laster fanen inn på nytt med ferske data og gjør den andre fanen kun for lesing. Lukkes den andre fanen, sier linjen fra, og «Rediger her» gjør fanen redigerbar. Uten støtte for Web Locks virker appen som før, med varselet om endringer i en annen fane.
- **«Hva teller?» på Belegg-kortet.** En knapp under belegget på Hjem åpner et panel som viser hva tallet består av: hver sak som teller, med arbeidsvindu eller fast forfalt-straff, OP-faser og den anslåtte Avgjørelse-blokken, og hvor mange arbeidsdager hver gir. Summen er den samme som på kortet. Under står sakene som ikke teller, gruppert etter grunn (Fristarkiv, sendt til medlesing, OP i ventefase, ikke fordelt, oppdrag, arbeid etter perioden, avsluttet). Panelet åpnes med klikk, Enter eller Mellomrom og lukkes med Esc; saksnumrene åpner saken.
- **«Sjekk mot SANT» på «Alle saker».** En dialog der du limer inn saksoversikten fra SANT og ser forskjellene mot sakene dine: frist, status, tittel, saker som bare står i SANT og saker som bare står i PatentDesk. Uklare tilfeller (OP-frister, samme nummer to ganger, 20261406P mot 20261406, avsluttet her men åpen i SANT) vises for seg og endres aldri. Frist og tittel kan brukes per rad eller alle valgte på én gang, med én «Angre». Fristendringen føres i historikken, og planen (bufferen) røres ikke. Status endrer du på sakssiden. SANT er fasit, og ingenting sendes dit. Funksjonen er ikke ferdig og er merket «Under arbeid» på knappen og i dialogen: formatet på teksten fra SANT er ikke kjent ennå, så foreløpig svarer dialogen «Formatet fra SANT er ikke støttet ennå.»
- **Formelle feil har typer.** I kravtabellen står en liten merkelapp ved ✗ i «Formelle feil» som viser hvilken feil det gjelder: Klarhet (K), Støtte i beskrivelsen (S), Enhetlighet (E) eller Annet (A). Klikk merkelappen for å velge, eller trykk 4, 5, 6 eller 7 når markøren står i kravtabellen. «velg» betyr at typen ikke er valgt ennå. Typene arves ikke til uselvstendige krav. Settes «Formelle feil» til nei ved et feilklikk, huskes typene og kommer tilbake når den settes til ✗ igjen. Trykker du en typetast på et krav uten formelle feil, får kravet bare den typen.
- **Sammendraget viser formelle feil per type** med antall krav, f.eks. «· Klarhet (2): 1–2».

### Changed
- Intern omstrukturering av handlingsbehandlingen (`_dispatch` er nå en tabell over handlere), ingen endring i bruk.
- **Tallsnarveiene følger menyen.** 1 Hjem, 2 Nye saker, 3 Viderebehandling, 4 Oppdrag, 5 OP-saker, 6 Fristarkiv, 7 Alle saker, 8 Medlesing. Oversikten over snarveier («?») er oppdatert.
- **Utviklingslisten er flyttet til Innstillinger.** Den står ikke lenger i menyen til venstre, men som fanen «Utviklingsliste» under «Eierverktøy», sammen med «Bruk». Lista vises direkte i fanen, med antallet åpne punkter på fanen. Innholdet er uendret.
- **Bekreftelsen sier hva som skjer.** Dialogen het «Bekreft handling». Nå heter den for eksempel «Send til Fristarkiv» eller «Fullfør «Formalia»», og knappen sier det samme.
- **Innvendinger og avslagsmerknader nevner typen.** En innvending leses nå f.eks. «Formelle feil (klarhet)», og «Avgjør» varsler når kravet har en type som ikke ble reist i forrige brev, f.eks. «Krav 4: formelle feil (enhetlighet) er ikke reist i brev 1».
- **Dataformat (schema 10).** Formelle feil som allerede er registrert, beholdes og vises som «velg» (type ikke valgt). Ingenting gjettes. Eldre eksportfiler kan importeres som før, og nye eksportfiler tar med typene.
- **Stille feil meldes i konsollen.** Lese- og skrivefeil som før ble svelget uten spor (korrupte innstillinger, medlesingslisten, sletting av alle data, eksport av saksdata, arbeidsfilen i datamappen m.m.), gir nå en advarsel i nettleserkonsollen. Advarselen viser bare feiltypen, aldri innholdet som ikke kunne leses. Appen oppfører seg ellers som før, og ingen nye varsler vises. Bevisst stille feil er kommentert i koden, og en test krever det for nye.
- **Full lagring sier tydelig fra.** Får ikke en endring plass, står en melding om at endringen IKKE ble lagret, med «Eksporter JSON», til du lukker den (før: en kort melding som forsvant).
- **Full lagring meldes også for sikkerhetskopier og små innstillinger.** Kopien av korrupt saksdata (`pt_korrupt_*`), skjemaversjonen etter datamigrering, arbeidsvindu-oppgraderingen og synkroniseringsmerkene for arbeidsfilen bruker nå den vanlige meldingen «ikke lagret, lagringen er full». Migreringsfeil logges med bare feilnavnet, aldri lagret tekst, og «Slett alt» gir én advarsel i stedet for én per nøkkel. Vaktene i testene er strengere (alle former for å logge en feil, og flere stille `.catch`).

### Fixed
- **Utviklingslisten mister ikke tekst i en fane som bare leser.** Trykker du Enter der, blir teksten stående, og et kryss eller en redigering som ikke ble lagret, tegnes tilbake til lagret tilstand.
- **«Hva teller?»-panelet hopper ikke.** Når tallene er uendret tegnes panelet ikke på nytt, så åpne grupper, rulling og fokus blir stående. Panelet er nå en vanlig utvidelse (ikke en dialog), tallet og delene regnes fra samme dag, og «Oppdrag» forklares som «tar tid i planen, men teller ikke i belegget».
- **Omlasting av fanen som skriver (F5, eller etter «Installer») mens en fane til er åpen.** Før ble begge fanene kun for lesing, og den andre fanen sa feilaktig at den første var lukket. Nå tar fanen som lastes inn på nytt, skrivingen tilbake, og den andre fanen forblir «Åpen i en annen fane».
- **«Ta over» venter til den andre fanen har lagret.** En arbeidsfil som ventet på å bli skrevet, skrives nå før fanen som tar over, laster inn data (før ble den forkastet).
- **En frosset eller treg gammel fane kan ikke skrive etter «Ta over».** Fanen som skriver, merkes i nettleserlagringen; en fane som ikke lenger er merket, skriver ingenting og blir kun for lesing. Det gjelder også arbeidsfilen og andre filer i datamappen, og merket overlever «Slett alt». Er lagringen full når fanen tar skrivelåsen, blir den likevel stående som den som skriver.
- **En fane til rydder ikke ved oppstart.** Oppryddingen av saksdetaljer uten sak og andre oppstartsjobber som skriver, venter til fanen vet at den er den som skriver. Før kunne en fane som åpnet idet den andre lagret, slette detaljene til en ny sak.
- **Lagrede OPS-nøkler i en fane som er kun for lesing** sier nå fra at endringen ikke ble lagret (før skjedde ingenting).
- **«Hopp over» i velkomstveiviseren står på én linje** ved alle vindusbredder.
- **«Søk i IPRally»** var stavet «IPRrally» i sjekklisten. En lagret sjekklistemal med den gamle standardteksten vises rettet; en tekst du har endret selv, røres ikke, og avkrysningene beholdes.

### Security
- **«Sjekk mot SANT» tåler rotete tekst.** Usynlige tegn og retningstegn (nullbreddemellomrom, bløt bindestrek, BOM, RLO) fjernes fra saksnummer og titler fra SANT, så de ikke skaper doble saker eller snur teksten. En tittel over 200 tegn brukes ikke (vises som uklart). En innliming over 1 000 000 tegn avvises med en melding, og beregningen venter 150 ms etter siste tastetrykk. Ukjent status fra SANT regnes som manglende. I en skrivebeskyttet fane er «Bruk» av, med en forklaring. Tittelen som tilbys og lagres er SANTs egen tekst (CO₂ forblir CO₂); tegnformen jevnes bare ut ved sammenligning. «Bare i SANT» viser renset saksnummer og tittel. Venter en utsatt utregning når dialogen lukkes eller «Bruk» trykkes, avbrytes den.
- **Innholdssikkerhet (CSP).** Siden har nå en Content-Security-Policy: den kan bare snakke med EPO OPS (ops.epo.org), oppdateringssjekken (raw.githubusercontent.com) og den lokale serveren, bare vise dokumenter fra den lokale serveren eller fra disk, og ingen skript utenfra eller `eval` er tillatt. Fungerer både når filen åpnes direkte og via `Start-Apper.ps1`.

## [4.95.1] - 2026-12-08
### Fixed
- **Medlesing fra en tidligere runde holder ikke saken ute av belegget.** Mangler byttet til Viderebehandling i sakens historikk (gamle eller importerte saker), vet ikke appen når runden startet. Da holdes saken bare ute av belegget mens den faktisk er hos medleser. En medlesing som er kommet tilbake, kan være fra en tidligere runde og teller ikke. Saker med fullstendig historikk og Ny-saker er uendret.

## [4.95.0] - 2026-12-08
### Added
- **Notatet er et flagg i sakslistene.** Notatet «Synlig i oversikten» står nå som et flagg ved siden av Pågår, Hos X osv. i sakslistene og i fristlista på Oversikt, ikke som en egen linje under tittelen. Teksten kuttes med «…» når raden blir trang, og hele notatet står i verktøytipset. Medlesing-siden viser notatet som før.

### Changed
- **Alle saksflaggene ser like ut.** Pågår, Ikke fordelt, Utsatt til, anslag (OP), Hos X og notatet har samme størrelse, form og skrift, og ingen av dem bruker lenger store bokstaver. De skilles bare av farge, kant (hel eller stiplet) og ikon, og fargene betyr det samme som før.
- **«Synlig i oversikten» er maks 40 tegn på én linje**, både på sakssiden og i «Ny sak»/«Rediger sak». Enter lager ingen ny linje, innlimte linjeskift blir mellomrom før teksten kuttes, og en teller viser «n / 40». Notater som allerede er lengre eller har flere linjer, beholdes uendret. De vises kuttet i listene, og sakssiden viser en advarsel med knappen «Flytt hele notatet til Intern», som legger notatet under det interne notatet. Flyttingen kan angres.
- **Begge notatfeltene vises alltid på sakssiden.** «Synlig i oversikten» står øverst og «Intern» under. Velgeren som viste ett felt om gangen (fra en tidligere versjon) er fjernet.

## [4.94.0] - 2026-12-08
### Changed
- **Saker sendt til medlesing teller ikke i belegget.** Når en Ny-sak eller en sak i Viderebehandling er sendt til medleser, er arbeidet så godt som ferdig. Saken teller da ikke i belegget, heller ikke etter at den er kommet tilbake, fordi det som gjenstår er lite. Den tas heller ikke med i «⇄ Planlegg», gir ingen ferie-konflikt og ingen forfalt-straff eller forfalt-bånd. Fristen er uendret, og en forfalt sak vises fortsatt som forfalt på fristlista. En medlesing fra en tidligere runde teller ikke: kommer saken tilbake i Viderebehandling, teller den igjen til den sendes til medlesing på nytt. Dette erstatter valget fra 4.33.0, der belegget var uendret mens saken var hos medleser.

## [4.93.0] - 2026-12-08
### Added
- **«Nye saker» viser saker som venter på fordeling.** Står det saker som ikke er fordelt ennå, vises antallet som et lite grått tillegg etter tallet i menyen til venstre, for eksempel «5 +3». Tallet i merket teller fortsatt bare sakene som er dine. Tillegget vises ikke når ingen saker venter, og det skjules sammen med tallet når menyen er slått sammen.

## [4.92.2] - 2026-12-08
### Fixed
- **Saken vokser nå virkelig ut av kortet.** Saken vokste til hele sin egen høyde, så bunnen var utenfor skjermen fra første bilde, og det så ut som saken kom opp nedenfra – tydeligst fra fristlista på Hjem. Nå vokser kortet både opp og ned til det fyller vinduet. «Tilbake» krymper på samme måte fra vinduet inn i kortet.

## [4.92.1] - 2026-12-08
### Fixed
- **En sak åpnes øverst.** Åpnet du en sak fra en liste du hadde rullet ned i, åpnet saken seg også nedrullet, med overskriften utenfor skjermen, og saken så ut til å vokse opp nedenfra i stedet for ut av kortet. Nå starter saken øverst og vokser ut av kortet du trykket på. «Tilbake» finner fortsatt lista der du forlot den.
- **Rullingen huskes riktig.** Appen husker selv hvor du var på hver side, så «Tilbake», «Fram» og omlasting åpner der du var.

## [4.92.0] - 2026-12-08
Saken vokser ut av kortet du klikket på, og seksjonene på sakssiden glir opp og igjen.

### Changed
- **Saken vokser ut av kortet.** Når du åpner en sak fra en saksliste (Nye saker, Fristarkiv, Viderebehandling, Alle saker, Oppdrag, OP-saker) eller fra fristlista på Hjem, vokser saken ut av kortet på 100 ms i stedet for å bytte ut lista. «Tilbake» (eller nettleserens tilbake-knapp) krymper saken inn i samme kort, lista står der du forlot den, og kortet får en gyllen kant som blekner på 0,6 sekunder, så du ser hvor du var. Er kortet ikke lenger i lista (f.eks. fordi statusen er endret) eller utenfor skjermen, vises lista som før. Saker du åpner andre steder fra (skuffen, søk, tidslinjen, medlesing, adressen), åpnes som før.
- **Faser og sjekklister på sakssiden glir opp og igjen** på 150 ms i stedet for å hoppe. Hva som er åpent og lukket huskes som før.
- **«Reduser bevegelse»** i operativsystemet slår av begge deler: alt åpnes straks, uten kant.

## [4.91.0] - 2026-12-07
Større klikkflater, roligere og tydeligere dialoger, og en kort puls når en sjelden lagring er gjort.

### Added
- **Puls som bekreftelse.** Knappen du trykket, trekker seg kort sammen og tilbake, med grønn ring og et ✓-merke på hjørnet i 1,2 sekunder (merket tar ingen plass, så knappene ved siden av står stille): «Kopier klasser», «Kopier grovklasser», eksport til fil (JSON, CSV og bruksdata). Der skjemaet eller dialogen lukkes, får det som står igjen pulsen: raden for en ny eller endret ferieperiode, og «Rediger»-knappen for sjekkliste-malen. Alle innstillinger som lagres når du forlater feltet (f.eks. produksjonsmål, belegg-horisont, frister, arbeidsvindu, buffer, fast/myk, maks utsettelse, saksmappe-rot, lenke til nye saker, EPO-nøkler), får ringen på feltet. Toasten vises fortsatt. Hyppige handlinger (sjekkliste, nyhet og oppfinnelseshøyde, status, faner) pulserer aldri.

### Changed
- **Større klikkflater.** Små knapper du bruker ofte, kan nå treffes i minst 24 × 24 px uten at de ser annerledes ut: ↗ og hent-knappen ved motholdene, flaggene, D1+D2-merket og kravnummeret i kravtabellen, «Grovklasser»-knappene, 3 mnd / 6 mnd, ⋯ og Historikk på sakskortene, kalenderikonet i datofeltene, og «Se etter oppdatering» / «Endringslogg». Noen få er blitt litt større i stedet, der en usynlig flate ville dekket naboen: kravets etikett, «⇄ Planlegg» og ▾, og pilene og dagene i datovelgeren.
- **Dialogene beveger seg etter hvor ofte du bruker dem.** Dialoger du åpner mange ganger om dagen (Rediger sak, Brev sendt, Svar mottatt, Avgjør, frist, stikkord, medlesing, søk, historikk, utviklingslisten m.fl.) toner raskt inn uten å skalere. Sjeldne dialoger (Om, oppstartsveiviseren, import, gjenoppretting, sletting, hurtigtaster, sjekkliste-malen, stor tidslinje) kommer i trinn: bakgrunnen først, så dialogen.
- **Sakslistene vises med én gang.** De toner ikke lenger inn hver gang du åpner en liste.
- **Oppstartsveiviseren** setter markøren i «Navn»-feltet i stedet for på «Lukk».
- **«Slett all data?»** åpner med markøren på «Avbryt» i stedet for «Bare nettleseren», så Enter ikke fører videre mot sletting.
- **«Reduser bevegelse»** i operativsystemet gjelder nå også dialoger, toaster og pulsen: ingenting beveger seg, men ringen og ✓ vises fortsatt.

## [4.90.0] - 2026-12-07
Én felles lokal server for PatentDesk og andre HTML-apper, med hver app i sitt eget vindu.

### Added
- **Flere apper på samme server.** Serveren viser nå mappen der skriptet ligger og alle undermappene, så hver app kan ha sin egen mappe (f.eks. `Apper\Patentdesk\` og `Apper\Task manager\`) og sin egen snarvei. `-Page` velger siden, regnet fra skriptets mappe: `-Page "Task manager\arbeidsoversikt.html"`. Uten `-Page` åpnes `PatentDesk.html` ved siden av skriptet, som før.
- **Hver app åpnes i sitt eget Edge-vindu,** uten faner og adressefelt, med eget ikon på oppgavelinjen.
- **En app som allerede er åpen, hentes frem** når snarveien dobbeltklikkes igjen, i stedet for å åpne en kopi til. Et minimert vindu gjenopprettes. Det hindrer to PatentDesk-vinduer som overskriver hverandres endringer. Appen kjennes igjen på vindustittelen; vanlige Edge-faner og andre programmer telles ikke med. Nekter Windows å flytte vinduet frem, blinker ikonet på oppgavelinjen i stedet.
- **«Installer» finner PatentDesk der den ligger.** Oppdateringen skriver til `PatentDesk.html` ved siden av skriptet, eller i den ene undermappen som har en (f.eks. `Apper\Patentdesk\`). Finnes den ingen steder, eller i flere undermapper, avbrytes installeringen med en feil i stedet for å gjette.
- **Feil side gir en feilmelding.** Finnes ikke siden i `-Page`, vises en melding med stien som ble prøvd, i stedet for at PatentDesk åpnes i stedet.

### Changed
- **Skriptet heter nå `Start-Apper.ps1`** (før `Start-PatentDesk.ps1`). Gjør dette én gang: legg `Start-Apper.ps1` i mappen over appmappene, slett den gamle `Start-PatentDesk.ps1`, og endre snarveiene (eksempel øverst i skriptet). Dataene i nettleseren beholdes, fordi adressen fortsatt er `http://localhost:8080`.
- **Serveren startes ikke på nytt ved hver oppstart.** Kjører den allerede, åpnes bare siden, også mens serveren er opptatt med en treg dokumentmappe; ellers startes den først. Den byttes ut bare når skriptet er endret. To snarveier som dobbeltklikkes samtidig starter bare én server, og begge appene åpnes.

### Security
- **Alle apper på serveren deler nettleserlagring og tilgang.** De har samme adresse (`localhost:8080`). «Slett nettstedsdata» for den adressen sletter derfor dataene til alle appene, og enhver HTML-fil i skriptets mappe eller en undermappe som åpnes via serveren, kan lese PatentDesk-dataene og saksdokumentene og be serveren installere en PatentDesk-oppdatering (som fortsatt må være en gyldig PatentDesk-fil, ikke eldre enn den installerte). Legg bare apper du stoler på der. Serveren svarer fortsatt bare på denne maskinen.

## [4.89.3] - 2026-12-07
### Changed
- **Saksiden:** fanene står nå i rekkefølgen «Oversikt», «Kravkart», «Dokumenter». «Dokumenter» ligger sist, så fanene ikke flytter seg når den dukker opp eller forsvinner. Piltastene følger samme rekkefølge.

## [4.89.2] - 2026-12-07
### Fixed
- Tidslinjen: Er en sakstype skjult (f.eks. Viderebehandling), lyser ikke lenger sakens utførte arbeid i fortiden opp når du holder musen over saken i listen. Utført-bjelkene markeres bare sammen med sakens egen bjelke.

## [4.89.1] - 2026-12-07
### Fixed
- **Kravkart:** er tabellen smalere enn kortet (få trekk), slutter rammen nå ved tabellen. Før sto høyre kant åpen, med tom plass til en ramme langt til høyre.

## [4.89.0] - 2026-12-07
Fra Kravkart kan du legge et dokument rett i motholdslisten til saken med ett klikk.

### Added
- **«+ Legg til» i Kravkart:** en liten knapp i den nye kolonnen «Mothold» på hver rad legger dokumentet sist i motholdslisten til saken, med neste D-nummer og bare publikasjonsnummeret utfylt. Dato og kategori fyller du ut i Dokumenter som før; kravkoblingene røres ikke. Et varsel med «Angre» (ett steg) sier hva som ble lagt til.
- Er dokumentet allerede i listen (også skrevet på en annen måte, for eksempel «EP 1 000 023 A1» og «EP1000023B1»), vises «D3 ✓» i stedet for knappen, og ingenting legges til. Står det «ikke lenger relevant» på det, regnes det også som i listen. Et nummer som ikke kan leses som publikasjonsnummer får en strek.

### Changed
- Kravkart skrev tidligere aldri noe; nå er den knappen det eneste Kravkart skriver til saken. Valg av D1/D2 lagrer fortsatt ingenting.

## [4.88.0] - 2026-12-07
Du kan installere en ny versjon med ett klikk, uten å laste ned og bytte filen selv.

### Added
- **«Installer» i «Se etter oppdatering».** Når en ny versjon finnes og du bruker PatentDesk via den lokale serveren (`Start-PatentDesk.ps1`), står det «Installer» foran «Last ned». Et klikk henter filen fra GitHub, kontrollerer at det er PatentDesk med den varslede versjonen, og sender den til serveren, som bytter den inn. Siden lastes så inn på nytt. Dataene dine er uberørt. Den gamle filen ligger igjen som `PatentDesk.previous.html`.
- Ingenting sjekkes, lastes ned eller installeres av seg selv: det skjer bare når du klikker «Se etter oppdatering» og så «Installer».
- Serveren tar bare imot oppdateringer fra PatentDesk selv, bare HTML med riktig versjonsmerke, høyst 5 MB, og aldri en eldre versjon enn den installerte. Filen byttes helt eller ikke i det hele tatt: går byttet galt, settes den gamle tilbake.
- `PatentDesk.previous.html` åpnes ikke i nettleseren (gammel kode mot dagens data). Skal du rulle tilbake, gi filen navnet `PatentDesk.html` og start på nytt.
- Uten støtte (gammel `Start-PatentDesk.ps1`, eller filen åpnet direkte) vises «Last ned» som før.

### Changed
- `Start-PatentDesk.ps1` har nye adresser, `/update/ping` og `/update/apply`. **Første gang må du bytte ut denne filen selv** og starte den på nytt; først da vises «Installer». Senere endringer i selve skriptet må også byttes for hånd.

## [4.87.0] - 2026-12-04
Kravkart tåler en ekte eksport (flere hundre dokumenter og mange trekk), lover ikke mer enn trekkartet kan, og kan kopieres inn i rapporten. «Tilbake» finnes igjen i fokusmodus.

### Added
- **«Kopier som tekst»** under det valgte paret: en ren tekst med «Maskinutkast – ikke en vurdering», D1 og D2, hvert trekk i målkravet med ordlyd, status og passasjen fra eksporten (kuttet etter 300 tegn), «Trekk D1 ikke har», og tomme linjer for «Teknisk effekt» og «Objektivt teknisk problem». Teksten står alltid i et felt med alt markert, så Ctrl+C virker også når nettleseren ikke tillater kopiering.
- **«Trekk i krav N»:** under paret står hvert trekk med full ordlyd og en sirkel for D1 og D2. «Trekk D1 ikke har» viser nå ordlyden og ikke bare F1.1.
- **«D1 + D2 sammen»:** en rad rett under D2 i tabellen som viser hva de to dekker til sammen.
- **«Rangér på K1 / K3»** vises når saken har flere selvstendige krav. Forslagene, nyhetsbanneret og treff-tallet følger det valgte kravet; et valgt D1/D2 beholdes, så du kan sammenligne krav.
- **Tre former på sirklene:** fylt = finnes, halvfylt = utledet (maskinen slutter seg til trekket, og dokumentet teller fortsatt som å ha det), ring = ikke funnet. En celle uten gjenkjent status vises som en ring med «?» og telles i linjen øverst.
- **Skjulte dokumenter:** linjen over tabellen sier hvor mange dokumenter uten treff som er skjult, hvor mange av dem som har treff i andre krav, og har «Vis alle». Et dokument med celler uten kjent status skjules aldri. Skjuler filteret alt, står det en melding med «Vis alle dokumentene».
- «Tilbake» finnes også i **fokusmodus** på fanen Dokumenter, som en liten pil først i stripen.

### Changed
- **Ingenting er forhåndsvalgt.** Før du velger vises forslagene uten D1/D2-merker, og oppsummeringen kommer først når du har valgt. Ett klikk på et forslag eller på «D1» på en rad velger. Velger du D1 selv, vises «Beste D2 for valgt D1» med «Tilbake til beste kombinasjoner», som også fjerner valget. En ny D1 nullstiller D2.
- **Ordlyden lover mindre.** «Beste kombinasjon» heter «Størst dekning av krav N», med forklaringen «trekkene finnes i dokumentet; ikke en vurdering av nyhet». Banneret heter «Mulig nyhetsskadelig – kontroller mot dokumentet», er i nøytral farge, og sier «(N utledet)» når trekk er utledet. «Maskinforslag – ikke en vurdering» er én rolig linje uten farget boks.
- **De tre første forslagene** vises, resten bak «Vis alle N forslag». De to valgboksene til høyre (D1 og D2) er fjernet; forslagene og «D1»/«D2»-knappene på radene gjør det samme med dataene i syne.
- **Tabellen:** to faste overskriftsrader (krav og trekk) og treff-tallet og publikasjonen fast til venstre. Tittelen står på to linjer med hele teksten i hint. Kolonnen «Rang» er fjernet (det var eksportens rekkefølge, og den så ut som en feil). Ikke funnet er en tynn grå ring, ikke rød. Lenkene til Espacenet har appens lenkefarge i alle paletter. Raden under musen markeres. «D1»/«D2»-knappene er minst 24 px høye. Esc lukker begrunnelsen og tekstboksen, og fokus blir stående der du var etter et valg.
- **Rangeringen gjelder kravet med nummer 1**, ikke det første kravet i arket.
- Feilmeldingen når filen ikke er et trekkart sier hvilket ark eller hvilken kolonne som mangler.

### Fixed
- Trekk-overskrifter med mellomrom eller små bokstaver («F1.1 », «f1.1») gjorde at trekk som var til stede ble vist som «ikke funnet». Overskriftene matches nå uten hensyn til mellomrom og store/små bokstaver, og mangler en kolonne helt, står det i en advarsel og cellene vises som uten kjent status.
- Eksporter med mer enn 26 trekk-kolonner (forbi Z) er nå dekket av testene.

## [4.86.0] - 2026-12-04
Ny fane «Kravkart» viser trekkartet fra et nyhetssøk og foreslår hvilke to dokumenter som sammen dekker kravene best.

### Added
- **Fanen «Kravkart»** på saksiden. Legger du eksporten fra nyhetssøket (regnearket med navn som slutter på dato og klokkeslett, `…_ÅÅÅÅ-MM-DD_TTMM_GMT.xlsx`) i saksmappen, får patentsøknaden en ny fane ved siden av Oversikt og Dokumenter. Ligger det flere eksporter i mappen, brukes den nyeste (tidspunktet i filnavnet). Fanen finnes ikke for oppdrag og OP-saker. Den virker både via den lokale serveren og med mappen du har valgt i nettleseren.
- **Kombinasjon:** «Beste kombinasjon» viser de ti beste parene D1 + D2, hver med en rad sirkler per dokument (grønn fylt = til stede, rød ring = ikke funnet), gruppert per krav med K1–K10 over. Rangert på krav 1: flest trekk i krav 1 til sammen, så flest i D1 alene, så flest trekk i alt. Bare par der D2 tilfører noe D1 mangler er med, og høyst to forslag har samme D1. Har D1 alle trekkene i krav 1, vurderes D2 på de øvrige kravene.
- Velger du D1 selv, viser listen «Beste D2 for valgt D1», med «Tilbake til beste kombinasjoner». D2 kan aldri være samme dokument som D1.
- **Mulig nyhetshinder for krav 1:** dokumenter som har alle trekkene i krav 1 alene vises øverst og merkes «alle trekk i krav 1». Et klikk setter dokumentet som D1.
- Under paret står hvilke trekk i krav 1 D1 mangler (og om D2 har dem), og hvilke avhengige krav D1 + D2 dekker.
- **Alle dokumenter:** en tabell med én sirkel per trekk, D1 og D2 øverst. Klikk en krav- eller trekkoverskrift for teksten, og en sirkel for begrunnelsen, som åpnes rett under raden og kan merkes og kopieres. Står det at trekket er «inherently»/«implicitly» beskrevet, vises «utledet» og ordet utheves. Dokumenter med samme tittel får hintet «samme tittel som …». Piltastene flytter mellom sirklene.
- Fanen er merket «Maskinforslag – ikke en vurdering». Søkeverktøyets navn vises ikke, lenkene går til Espacenet, og ingenting lagres: valget av D1 og D2 gjelder til du bytter sak.

## [4.85.1] - 2026-12-04

### Changed
- **Røde dager i tidslinjen** vises nå med grønne striper i samme farge som ferie, i stedet for gult. Gult betyr ellers varsel i appen, og en fridag er ikke et problem. Stripene skiller røde dager fra ferie, som er helt grønn. Forklaringen under tidslinjen viser det samme.

## [4.85.0] - 2026-12-04
Du kan velge mellom sju fargepaletter.

### Added
- **Innstillinger › Utseende** har en ny fane med fargepaletter: Standard (dagens farger), Patentstyret, Skifer, Skog, Sand, Lavendel og Nøytral. Hver palett vises som en liten fargeprøve. Et klikk bytter farger i hele appen med en gang, også i sidepanelet, logoen, statusfargene, fristmerkene, belegget, tidslinjen og grafen. Piltastene flytter valget.
- **Patentstyret-paletten** bruker fargene fra patentstyret.no: mosegrønt sidepanel, spirelime som aksent og en kremhvit bakgrunn.
- Skifer og Patentstyret har mørkt sidepanel; de andre er lyse.
- Valget lagres i nettleseren og følger med eksportfilen og arbeidsfilen. En eldre fil uten palett endrer ikke valget. «Slett alle data» setter Standard tilbake.

### Changed
- All lesbar tekst har minst 4.5:1 kontrast mot bakgrunnen i alle palettene. I Standard er Fristarkiv- og Avsluttet-etikettene derfor litt mørkere grå, og valgt dag i datovelgeren har hvit tekst i stedet for svart.
- I de nye palettene har «snart» (4–14 dager) en svakere farge enn «haster» (3 dager eller mindre). I Standard er de like, som før.
- Tellerne for forfalte og snart forfalte saker i venstremenyen og «forfalt»-merket under Frister på Oversikt bruker de samme fargene som fristmerkene ellers i appen.

## [4.84.0] - 2026-12-04
Arbeidsplan står på samme måte overalt, og kan åpnes i stor visning.

### Added
- **Stor visning av Arbeidsplan (⤢).** Knappen helt til høyre i tidslinjen på Hjem og på sakslistene åpner tidslinjen i et stort vindu. Radene er høyere (de fyller vinduet, mellom 28 og 48 px), så hele saksnummeret får plass i bjelkene. Er det flere rader enn plass, blar du loddrett. Visningen starter med samme horisont, mnd/uke og sakstyper som tidslinjen du åpnet den fra. Åpner du den fra Hjem, vises også «Historikk» når den er slått på der. Endrer du dem der, påvirker det ikke tidslinjen bak. Bjelkene kan dras og flyttes med Alt + ←/→ som ellers, og klikk på en sak åpner den. Lukk med ✕, Esc eller klikk utenfor. «⇄ Planlegg» finnes bare på Hjem, og ⤢ er sperret mens et forslag vises.

### Changed
- **Kontrollene i tidslinjen står samlet til høyre.** Valget mellom 3 mnd, 6 mnd og 1 år står nå alltid helt til høyre, ved siden av «⇄ Planlegg». Før havnet det midt i headeren på Hjem. Er vinduet smalt, flyttes kontrollene ned på en egen linje sammen.
- **Arbeidsplan står fast nederst på sakslistene**, som på Hjem. På Ny, Viderebehandling, Fristarkiv, Oppdrag og OP-saker ligger tidslinjen nå i bunnen av vinduet og blir stående når du blar. Lista får luft nederst, så den siste saken alltid kan blas fram, og varslene løftes over feltet. «▾ Arbeidsplan» slår den sammen som før, og valget huskes for listene og Hjem hver for seg.
- **Tidslinjen i «Legg til sak» står nederst i dialogen**, under feltene og rett over «Lagre sak», og ser ut som Arbeidsplan ellers. Horisont og mnd/uke huskes som før, uavhengig av Hjem.

### Fixed
- Bytter du horisont eller mnd/uke i «Legg til sak», blir saken du holder på å legge inn, fortsatt vist i forhåndsvisningen.

## [4.83.0] - 2026-12-04
Tidslinjen på Hjem viser arbeidet du har gjort, bakover i tid.

### Added
- **Historikk i tidslinjen.** Utført arbeid tegnes som grå, skraverte bjelker med ✓ i fortiden: brev sendt (med runde når saken har flere, «· R2»), saker avsluttet rett fra Ny eller Viderebehandling, fullførte oppdrag og utførte OP-faser. Avsluttede saker er med. Vinduet slutter den dagen statusen ble endret og regnes bakover i arbeidsdager med sakens varighet, så helger, røde dager og ferie hoppes over.
- Popupen viser hva som ble gjort og når, og hvor saken står nå, f.eks. «✓ Brev sendt 25.11.2026 (runde 1) · nå i Fristarkiv». Et klikk åpner saken.
- Bryteren «Historikk» ved sakstypene slår visningen av og på. Den er på som standard, gjelder uansett hvilke sakstyper som er valgt, og huskes til neste gang. «Utført» er lagt til i fargeforklaringen.
- Bjelkene er bare til å se på: de kan ikke dras, teller ikke i belegget, er ikke med i «Planlegg» og er aldri forfalt.
- Datoen er den i Historikk (når du endret status i appen); rett den der hvis den ikke stemmer. Varigheten er dagens innstilling per sakstype. Saker uten statusoverganger i historikken viser ingenting, og bare de siste 180 dagene vises.

## [4.82.0] - 2026-12-03
«I dag» i tidslinjen er lettere å se og står lenger inn.

### Changed
- **«I dag» står 20 % inn i tidslinjen** når den åpnes, i stedet for helt i venstre kant. Litt av fortiden synes dermed alltid. Det gjelder alle horisontene (3 mnd: 18 dager, 6 mnd: 36, 1 år: 73) og forhåndsvisningen i sak-dialogen.
- **«I dag»-linja er tydeligere.** Streken er bredere og helt dekket, og etiketten er en gullfarget pille med datoen, f.eks. «I dag 3. des».
- Fortiden til venstre for i dag har en svak grå tone, så skillet synes også der det ikke ligger saker.

## [4.81.0] - 2026-12-03
En egen liste for ting du vil ha endret eller lagt til i appen.

### Added
- **Utviklingsliste** nederst i venstremenyen. Skriv et punkt og trykk Enter. Punktene kan krysses av, redigeres, slettes og flyttes opp eller ned. Ferdige punkter samles under «Ferdige». Tallet ved ikonet viser antall åpne punkter. Lista påvirker ingen saker, frister eller belegg.
- Lista lagres i nettleseren og følger med eksportfilen og arbeidsfilen. Når arbeidsfilen lastes inn, erstatter den lista, så slettede og avkryssede punkter følger med mellom PC-er. Ved «Importer» og gjenoppretting fra sikkerhetskopi flettes den inn: punktene du har, beholdes som de er, og punkter fra filen som mangler, legges til.

## [4.80.0] - 2026-12-02
En ny sak sendes til medlesing før brevet går ut, med mindre du aktivt velger noe annet.

### Changed
- **«Send til medlesing» er hovedknappen på en Ny-sak som ikke er medlest.** Knappen åpner den vanlige medlesingsdialogen. Når saken er sendt (eller kommet tilbake, eller du har ført inn en medlesing i «Rediger sak»), blir knappen «Brev sendt» igjen. Det samme gjelder neste steg i ⋯-menyen i sakslistene. Viderebehandling, oppdrag og OP-saker er uendret.
- **«Brev sendt uten medlesing»** ligger i ⋯-menyen på saken og i sakslistene, for når du vil sende brevet uten medlesing. Det gjør det samme som «Brev sendt».

## [4.79.0] - 2026-12-02
Motholdene kan lastes ned som AbS-fil.

### Added
- **«AbS»-knapp i overskriften «Mothold og granskingsrapport».** Den laster ned motholdene som en `.xft`-fil i samme format som AbS selv eksporterer, klar til å importeres der. Filen heter `<saksnummer> mothold.xft`. Numrene skrives slik AbS bruker dem, uten mellomrom, skråstrek og kind-kode: «WO 2013/171333 A1» blir `WO2013171333`. Kategoriene og kravene står på den gule lappen, med semikolon mellom kategoriene og P, E og D tatt med, f.eks. `X 1-4; Y,P 5-6`. Et mothold uten vurderte krav får ingen lapp. Mothold som er merket «ikke lenger relevant», eller som mangler nummer, tas ikke med. Knappen vises bare når det finnes noe å eksportere.

## [4.78.0] - 2026-12-02
Mothold uten CPC-klasser viser IPC-klassene i stedet.

### Added
- **IPC når motholdet mangler CPC.** Har dokumentet ingen CPC-klasser i EPO OPS (typisk eldre dokumenter og en del JP-, CN- og KR-publikasjoner), henter oppslaget de fire første IPC-klassene i stedet, skrevet på samme måte (G01F25/00). Raden heter da «IPC» i stedet for «CPC» (har motholdet begge, vises begge radene); klikk kopierer en klasse, og hold over for hierarkiet fra CPC-databasen når samme symbol finnes der. IPC har et eget felt under «Rediger», er med i eksport og import, og Ctrl+K finner saker på motholdenes IPC-klasser. Et mothold med tom CPC fylles med IPC ved neste ⤓; det du har skrevet selv, overskrives ikke.

### Changed
- Ingen oppgradering av dataformatet er nødvendig (skjemaversjon er fortsatt 9). Eldre mothold får et tomt IPC-felt.

## [4.77.1] - 2026-12-02
Plassreglene for dokumentpanelene åpner også .docx- og .md-filer.

### Changed
- **Plassreglene treffer nå .docx og .md, ikke bare PDF-er.** Et søkeord sammenlignes med filnavnet uten filendelse, så regelen `notater` åpner `notater.md` av seg selv. Som før vinner første ord som treffer, og et filnavn som er lik ordet går foran ett som bare inneholder det. Treffer flere filer like godt, vinner PDF, så .docx, så .md; finnes både `rapport.pdf` og `rapport.docx`, åpnes PDF-en. Merk: en .docx eller .md med nøyaktig samme navn som ordet går nå foran en PDF som bare inneholder ordet, så en eksisterende regel kan velge en annen fil enn før. .doc, .odt og andre filtyper treffes fortsatt ikke.

## [4.77.0] - 2026-12-02
Datamappen kan kobles fra i innstillingene.

### Added
- **«Koble fra» for datamappen** under Innstillinger → Sikkerhetskopiering. Knappen vises når en mappe er tilkoblet, også om tilgangen ikke er gitt. Data som venter på å bli skrevet, lagres i arbeidsfilen først; deretter slutter denne nettleseren å bruke mappen, og filene der røres ikke. Kobler du til samme mappe igjen senere, avstemmes den som en ny mappe, så ingenting overskrives uten at du blir spurt.

## [4.76.0] - 2026-12-02
Fanen «Dokumenter» kan vise opptil fem paneler.

### Added
- **4 og 5 dokumentpaneler.** Velg 1–5 paneler på fanen Dokumenter. Hvert antall husker sine egne panelbredder, og hvert panel er minst 15 % bredt. Innstillinger har nye plassregler for panel 4 og 5 (tomt = velges for hånd). Lagrede oppsett med 1–3 paneler lastes som før.

## [4.75.3] - 2026-12-02
«Slett all data» kan ikke lenger tømme arbeidsfilen uten at du har valgt det.

### Fixed
- **«Slett all data» tømte også `patentdesk-data.json` uten å si fra.** Var datamappen tilkoblet, ble den tomme nettleseren skrevet til arbeidsfilen rett etterpå, og da mistet også andre kopier av appen som bruker samme mappe (for eksempel den som kjøres via `Start-PatentDesk.ps1`) sakene sine. Nå velger du i første steg:
  - **«Bare nettleseren»** tømmer nettleseren og kobler fra datamappen. Filene i mappen røres ikke, heller ikke om du kobler til samme mappe igjen senere.
  - **«Også filen»** (vises bare når en datamappe er tilkoblet) kopierer først filen til `backup/patentdesk-data-for-sletting-<dato-tid>.json` og tømmer den deretter. Kan ikke kopien tas, slettes ingenting.

## [4.75.2] - 2026-12-02
PDF-er åpnes i full bredde i dokumentpanelene, og filer som er åpne i Word kan vises.

### Fixed
- **PDF-er i dokumentpanelene åpnes nå i full bredde.** Leseren fikk ingen beskjed om zoom og valgte selv. Nå får den beskjed om å fylle panelets bredde. Zoomen du velger selv beholdes så lenge filen står i panelet.
- **Filer som var åpne i Word ga «Kunne ikke lese filen (500)» i dokumentpanelene.** `Start-PatentDesk.ps1` åpnet filen på en måte som Windows avviser når et annet program har den åpen for skriving. Filen åpnes nå bare for lesing, men slik at Word kan fortsette å skrive til den; panelet viser sist lagrede versjon, og PatentDesk endrer aldri filen.

## [4.75.1] - 2026-12-01
«Tilbake» forlater saken også etter at en fil er flyttet mellom dokumentpanelene.

### Fixed
- **«Tilbake» ble stående i saken etter et filvalg i dokumentpanelene.** Valgte du en fil som et annet panel allerede viste (for eksempel samme PDF etter en .md- eller .docx-fil), ble det andre panelet tømt på en måte som la et steg i nettleserens historikk. Første trykk på «Tilbake» gikk da til det steget i stedet for ut av saken. Panelet tømmes nå uten å legge noe i historikken.

## [4.75.0] - 2026-12-01
Word-filer (.docx) i saksmappen kan leses formatert i dokumentpanelene og i en ny fane.

### Added
- **Word-filer (.docx) kan leses i PatentDesk.** Når appen åpnes via `Start-PatentDesk.ps1`, kan en .docx i saksmappen velges for hånd i et dokumentpanel, og et klikk på den i fillisten åpner den i en ny fane, på samme måte som .md-filer. Teksten vises formatert: overskrifter, avsnitt, fet, kursiv, understreket, gjennomstreket, senket og hevet skrift (H₂O, 10⁻³), midtstilling og høyrestilling, linje- og sideskift, tabeller med sammenslåtte celler og Words egen nummerering (1., 2., 1.1, a), punkter), så nummererte krav får riktige numre. Ved sporede endringer vises den endelige teksten, og felt vises med resultatet. Bilder, formler, innebygde objekter og tekstbokser vises som [bilde], [formel], [objekt] og [tekstboks]; topp- og bunntekst, fotnoter og kommentarer tas ikke med. Plassreglene for panelene treffer fortsatt bare PDF-er. .doc og .odt vises ikke. Uten den lokale serveren virker lenken som før.
- **Skadede eller beskyttede .docx-filer gir en tydelig melding** i panelet i stedet for en tom side: tom fil, skadet fil, feil filtype, passordbeskyttet fil, og filer over 20 MB (eller over 20 MB tekst når de pakkes ut).

### Security
- **.docx vises uten å kunne kjøre noe.** All tekst fra filen escapes, og bare http-, https- og mailto-lenker blir klikkbare. Visningen ligger i den samme sandkassen med streng innholdspolicy som Markdown. Utpakkingen stopper ved 20 MB uansett hvilken størrelse filen selv oppgir, så en «zip-bombe» ikke kan fylle minnet. Også en liten fil med fiendtlig oppbygning (tusenvis av løse sluttagger, innholdskontroller eller sammenslåtte celler) leses på kort tid, så den ikke kan fryse appen.

## [4.74.0] - 2026-12-01
«Legg til sak» og sjekkliste-editoren kan gjøres større og mindre.

### Added
- **«Legg til sak» og «Rediger sjekkliste-mal» kan gjøres større og mindre.** Dra i venstre, høyre eller nedre kant, eller i et av de nedre hjørnene. Vinduet blir stående midt på skjermen, og kanten du drar i følger musepekeren. Størrelsen huskes for hver av de to dialogene til neste gang, også etter omstart. Dobbeltklikk på en kant gir standardstørrelsen tilbake. Med tastaturet: sett fokus på en kant (Tab) og bruk piltastene, med Shift for større steg. Drar du bare i en sidekant, huskes bare bredden, og høyden følger fortsatt innholdet. Dialogen er minst 420 × 320 px, men alltid så høy at knappene nederst får plass, og høyst 96 % av vinduets bredde og 92 % av høyden; i et mindre vindu krympes den uten at den lagrede størrelsen endres. I vinduer under 600 px brede vises dialogene som før. Størrelsen følger ikke med i eksport og import, siden den hører til skjermen.

## [4.73.0] - 2026-12-01
Automatisk planlegging av sakene i Arbeidsplan, med fast eller myk frist per sakstype.

### Added
- **«⇄ Planlegg» i Arbeidsplan på Hjem.** Ett klikk lager et forslag til ny plassering av sakene i tidslinjen, så færrest mulig saker ligger oppå hverandre. Forslaget vises i den samme tidslinjen: sakene som flyttes, har blå ring, et stiplet omriss der de ligger nå og et merke («7 d tidligere», «utsatt 7 d»); resten dempes. Stripa over viser hvor mange saker som flyttes, flest saker samtidig før og etter, dager med overlapp før og etter, og når et etterslep er tatt igjen. Ingenting lagres før du trykker «Bruk», og «Angre» tar tilbake hele planen i ett steg. Avbryt, Esc eller å forlate Hjem forkaster forslaget.
- **Valgene under ▾** (huskes): «Så sent som mulig» eller «Så tidlig som mulig», og hvilke sakstyper som kan flyttes (Ny, Viderebehandling, OP Avgjørelse). Planen gjelder sakene og horisonten tidslinjen viser; horisont og sakstyper er låst mens forslaget vises.
- **Hold en sak i ro:** klikk på en sak som flyttes (eller Enter), så blir den liggende og resten planlegges rundt den. «Vis endringer» lister sakene med «La ligge» og «Flytt likevel».
- **Fast eller myk frist per sakstype** (Innstillinger → Standard per sakstype, ny kolonne «Frist»), og hvor mange dager en myk frist kan utsettes (standard 14). En fast frist planlegges aldri etter fristen; en myk bare når det ikke er plass før. Saker der fristen alt er passert (etterslep), settes i kø fra i dag, eldste først, uten grense. Oppdrag flyttes aldri, men tar plass i planen. Innstillingene følger med i eksport og import.

### Changed
- **Fast/myk styrer også dra og «Rediger sak».** Gjør du Ny myk, kan en Ny-sak dras forbi fristen som en viderebehandling. Gjør du typen fast igjen, går sakene av den typen tilbake til fristen. Standard er som før: Ny fast, Viderebehandling myk.

## [4.72.0] - 2026-12-01
Statistikk kan vise år fram i tid, så langt Ny-sakene dine er planlagt.

### Added
- **Statistikk kan vise år fram i tid.** «Neste år» går så langt som dine Ny søknader er planlagt, regnet etter den planlagte fristen (med buffer). Fristarkiv, Viderebehandling, oppdrag, OP-saker og saker som ikke er fordelt, åpner ikke et senere år, og en forfalt sak teller i inneværende måned som før.
- **Et år fram i tid viser bare prognosen.** Grafen viser prognosen fra januar og mållinjen, uten produksjonslinje og lineær trend. Anslaget vises uten «På sporet / Nær målet / Under mål», siden det bare er det som er planlagt så langt. Tabellene og loggen er tomme, som for andre år uten data.

## [4.71.0] - 2026-11-20
Markdown-filer i saksmappen kan leses formatert i dokumentpanelene og i en ny fane.

### Added
- **Markdown-filer (.md) kan leses i PatentDesk.** Når appen åpnes via `Start-PatentDesk.ps1`, tas .md-filer i saksmappen med i fillisten, og de kan velges for hånd i et dokumentpanel, der de vises formatert: overskrifter, lister (også avkrysningslister), fet og kursiv, kode, sitater, tabeller og lenker. Et klikk på en .md-fil i fillisten åpner den formatert i en ny fane. Plassreglene for panelene treffer fortsatt bare PDF-er. Uten den lokale serveren virker lenken som før.

### Security
- **Markdown vises uten å kunne kjøre noe.** All tekst fra filen escapes, og HTML i filen vises som tekst. Bare http-, https- og mailto-lenker blir klikkbare, og bilder vises som tekst. Visningen ligger dessuten i en iframe med sandkasse og streng innholdspolicy.

## [4.70.0] - 2026-11-19
Sjekkliste for OP-saker, og strengere kontroll av importerte sjekkliste-maler.

### Added
- **Sjekkliste for OP-saker.** OP-saker har en egen huskeliste under OP-panelet, med én gruppe per fase. Gruppen for fasen saken står i, er åpen, og de andre viser framdriften. Standardmalen har 16 korte punkter (blant annet mottakerliste, skjerming, OT_ANKEFRIST og EQS 1870 ved endret form). Du redigerer den under Innstillinger → Saksmappe og sjekkliste → «Sjekkliste-mal (OP-sak)», adskilt fra søknadsmalen. Kryssene lagres på saken og blir stående når saken bytter fase, men endrer aldri fase, frister eller belegg. Malen følger med i eksport og import.

### Security
- **Importerte sjekkliste-maler kontrolleres strengere.** Punktenes id kan bare inneholde bokstaver, tall, bindestrek og understrek, og den escapes på siden. En importert fil kan dermed ikke lenger legge inn kode via en sjekkliste-mal, verken for søknader eller OP-saker. Malene du har laget i appen, er ikke berørt.

## [4.69.0] - 2026-11-19
Ny sakstype for innsigelser (OP-saker), med plan fra inndatoen og Avgjørelse i belegget fra første dag.

### Added
- **Ny sakstype: OP-saker (innsigelser).** Egen side «OP-saker» i menyen (tast 8), og «OP-sak» i «Legg til sak». Bare saksnummer (`OP ÅÅÅÅ/xxxxx`) og inndato er påkrevd; patentnummer, patenthaver, innsigere og resten er valgfritt. Alt annet fylles ut på sakssiden: innsigere med fullmektig, patenthavers fullmektig, ansvarlig enhet, 2. og 3. voterende, patentjurist, utfall og saksdatoene fra SANT. Ukjente datoer står tomme.
- **Fem faser som oppfører seg som vanlige saker.** Formalia, Oppstart og Avgjørelse er arbeid: de har et arbeidsvindu som slutter på fasens frist og teller i belegget (standard 1, 1 og 10 arbeidsdager, kan endres under Innstillinger og per sak). Venter på svar og Skriftveksling er milepæler, som Fristarkiv: de gir ikke belegg, ingen ferieoverlapp og ingen forfalt-straff. Hvert fasebytte må bekreftes. Når saken avsluttes, spør dialogen om utfall (påkrevd) og stikkord, som for andre saker, og avgjørelsen telles i statistikken (kolonnen «OP»).
- **Hele planen regnes fra inndatoen.** Formalia (inndato + 1 dag), patenthavers svarfrist (inndato + 112 dager), oppstartsmøtet (svar eller fristutløp + 10 dager) og Avgjørelse (svar eller fristutløp + 3 måneder) regnes ut med en gang og er merket «anslag» på sakssiden, i listene, på Hjem og i tidslinjen. De to første tallene kan endres under Innstillinger → Frister. En faktisk dato fra SANT tar over, og datoene etter den regnes på nytt fra den. Alle frister er kalenderdager.
- **To kontrollfrister, hver for seg.** (a) Tatt opp til avgjørelse innen 3 måneder etter en ubesvart svarfrist, og (b) protokoll ferdig innen 3 måneder etter varselet om at saken er tilstrekkelig opplyst. Avgjørelse følger den tidligste som ikke er oppfylt. En frist du setter selv blir stående, og «Bruk forslag» gir deg forslaget tilbake. SANT er fasit, så appen sender ingenting og lukker ingenting av seg selv.
- **Avgjørelse kan planlegges fra første dag.** Mens saken venter, ligger Avgjørelse som en stiplet, anslått blokk i tidslinjen og teller i belegget, så du kan sette av tiden lenge før saken kommer dit. Blokken kan dras tidligere (eller flyttes med Alt + ←/→), men aldri forbi fristen. Saken er forfalt fra fristen, ikke fra den planlagte datoen: passerer planen før fristen, følger arbeidsvinduet og belegget fristen til den også har passert. Planen beholdes når du redigerer saken, og OP-saker lagret før planen fantes får fristene sine regnet ut når appen åpnes.
- OP-saker vises på Hjem (fristlista og tidslinjen, i rosa, også når du har endret sakstypene i tidslinjen tidligere), i «Alle saker», i søket og i CSV-eksporten. Søknadsdelene (krav, CPC, mothold, sjekkliste, medlesing) er skjult på OP-saker. En avsluttet OP-sak viser utfallet i statusmerket.

### Changed
- `SCHEMA_VERSION` er 9. Eksisterende data lastes uendret. Fasene lagres som tekst, så en eldre versjon som importerer en fil med OP-saker hopper over dem i stedet for å gjøre dem om til nye søknader.

## [4.68.1] - 2026-11-17
Rettelse: «Lagre sak» i «Én sak» virker igjen, og saken vises i dialogens tidslinje.

### Fixed
- **«Lagre sak» virket ikke i «Én sak».** Dialogen åpner i «Flere saker» på de fleste sider, og der er knappen av til en rad er valgt. Ved bytte til «Én sak» fikk knappen ny tekst, men ble ikke slått på igjen, så et klikk gjorde ingenting. Knappen er nå alltid på i «Én sak».
- **«Én sak» vises i tidslinjen i dialogen.** Mens saken fylles ut, tegnes den som utkast i forhåndsvisningen, slik «Flere saker» alt gjorde, med valgt status (Fristarkiv som milepæl, oppdrag med sin varighet). En sak som redigeres ligger allerede på tidslinjen og får ikke noe utkast.

## [4.68.0] - 2026-11-16
Valgfri bruksstatistikk: se hva du bruker og hva som ikke blir brukt.

### Added
- **Bruksstatistikk (Innstillinger → Bruk).** Valgfri og avslått som standard. Når den er på, telles klikk per knapp og side, per dag, og tellerne skrives til `usage.json` i datamappen (ingen saksinnhold, bare funksjons-ID, antall og appversjon). Visningen i appen kan filtreres på 7, 30 og 90 dager eller alt, og viser hva som er brukt, hva som ikke er brukt i perioden og hva som aldri er brukt. Funksjons-ID-ene utledes fra markeringen, så nye knapper kommer med uten eget register. Uten tilgang til datamappen venter tellerne i nettleseren til tilgang er gitt. Eksport til JSON og nullstilling finnes. Filen er ikke en del av saksdataene og er ikke med i eksport/import.
- **Tegnede knapper i bruksstatistikken.** Knapper og avkrysninger som koden tegner underveis (kravvurdering, innvendinger, dokumentknapper, sakskort-menyer, datovelger m.fl.) får faste navn (`data-feature`) og telles nå, og står i «Aldri brukt» med norsk visningsnavn selv om de ikke er på skjermen. Listen (`USAGE_DYNAMIC_FEATURES`) holdes i takt med koden av testene: en ny tegnet knapp uten navn eller oppføring stopper `npm test`.

### Removed
- Ubrukt kode og ubrukte stiler ryddet bort (ca. 11 KB mindre fil): funksjonen `sakSubtitle` (undertittelen i sakshodet er for lengst fjernet fra visningen) og 102 CSS-velgere for klasser som ingen skjerm bruker lenger (bl.a. gamle bulk-, historikk- og diagramstiler). Ingen synlig endring.

## [4.67.0] - 2026-11-13
Mappesynk uten lokal server, og fanen Dokumenter skjules når serveren ikke kjører.

### Added
- **Mappesynk uten lokal server.** Åpnes PatentDesk direkte som fil, kan
  nettleseren (Chrome/Edge) lese saksmappen selv. Knappen «Velg mappe» i
  «Dokumenter»-nedtrekket velger dokumentroten én gang; «Synk mappe» legger til
  nye filer og merker filer som mangler på disk, som med serveren. Saken
  synkes av seg selv når nettleseren allerede har lesetilgang, ellers må
  tillatelsen gis med et klikk. «Bytt mappe» velger en annen dokumentrot. Mappen
  huskes i IndexedDB. Nettlesere uten mappevelger får ingen knapp.

### Changed
- **Uten lokal server skjules det som krever den.** Fanen «Dokumenter»
  (dokumentpanelene) og innstillingene for dokumentpaneler vises bare når
  appen åpnes via `Start-PatentDesk.ps1`. Forklaringsvarselet er fjernet.

## [4.66.1] - 2026-11-13
«Tilbake» på saksiden virker igjen etter bruk av fanen Dokumenter.

### Fixed
- **«Tilbake» på saksiden virker igjen etter at fanen Dokumenter er brukt.**
  Hver fil som ble lastet i et dokumentpanel, la et steg i nettleserens
  historikk, så «Tilbake» byttet filene i panelene bakover i stedet for å gå ut
  av saken — og på Oversikt, der panelene er skjult, så det ut som knappen ikke
  gjorde noe. Panelene laster nå filer uten å legge igjen historikk. Gjelder
  bare når appen kjøres via Start-PatentDesk.ps1.

## [4.66.0] - 2026-11-13
Plassreglene for dokumentpanelene tar flere søkeord, og nye saker starter uten faste filnavn.

### Changed
- **Plassreglene for dokumentpanelene tar flere søkeord.** Skriv ord skilt med
  komma, f.eks. «patentkrav, claims, krav»: ordene prøves i rekkefølge, og
  første ord som treffer en PDF bestemmer filen. Et filnavn som er lik ordet
  går nå foran ett som bare inneholder det («krav» velger Krav.pdf framfor
  Kravbrev.pdf). Feltet tar opptil 120 tegn (før 40). Eksisterende regler med
  ett ord virker som før.
- **Nye søknadssaker starter med tom filliste.** De fem faste filnavnene
  (Claims.pdf, Description.pdf osv.) legges ikke lenger inn; fillisten fylles
  fra saksmappen når saken åpnes via den lokale serveren. Eksisterende saker
  beholder listen sin. Merknaden om faste filnavn under «Saksmappe-rot» i
  Innstillinger og oppstartsveiviseren er erstattet med en kort forklaring.

## [4.65.0] - 2026-11-12
Fokusmodus og «Skjul PDF-verktøy» gir dokumentene mer høyde på fanen Dokumenter.

### Added
- **Fokusmodus på fanen Dokumenter.** Knappen «Fokus» ved panelvalgene folder
  toppfeltet sammen til én stripe med saksnummer, status, faner og panelvalg,
  så dokumentene starter helt oppe (rundt 40 piksler fra toppen i stedet for
  rundt 100, i vinduer fra ca. 1200 piksler bredde; i smalere vinduer kan
  stripen bli to rader) og fyller resten av vinduet. «Avslutt fokus» (samme knapp) henter
  hele toppfeltet tilbake, og Oversikt har alltid hele toppfeltet. Valget
  huskes.
- **«Skjul PDF-verktøy».** Ber PDF-leseren i panelene skjule sin egen
  verktøylinje og sidepanel, så PDF-en får mer høyde. Verktøylinjen er også
  der Edges uthevingsverktøy ligger, så valget er av som standard og kan slås
  av og på; panelene lastes på nytt når du bytter. Valget huskes. Om leseren
  følger ønsket, avhenger av Edge.

## [4.64.2] - 2026-11-11
Fillisten i Dokumenter-nedtrekket er begrenset og ruller.

### Changed
- **Fillisten i «Dokumenter»-nedtrekket er begrenset til ca. ti rader og
  ruller.** Har en sak mange filer (f.eks. etter at saksmappen er lest), vokser
  ikke nedtrekket nedover siden lenger. Feltet for å legge til filer og
  knappene under blir stående i vinduet.

## [4.64.1] - 2026-11-11
Små rettelser på fanen Dokumenter og i mappelesingen.

### Fixed
- **Dokumentflaten fyller vinduet også når toppfeltet bytter linjer.** Høyden
  måles nå på nytt hver gang toppfeltet endrer høyde (f.eks. når sidemenyen
  glir inn på et smalt vindu), så det ikke blir et tomrom under dokumentene.
- **Rundeskuffen følger sidemenyen.** Når sidemenyen trekkes inn eller ut av seg
  selv mens fanen Dokumenter åpnes eller lukkes, tegnes en åpen rundeskuff på
  nytt, som ved et vanlig trykk på menyknappen.
- **Mellomrom først i et filnavn beholdes** når mappen leses. Windows tillater
  det, og navnet ble ellers kuttet slik at lenken ikke traff filen.
- **«Slett alle data» glemmer også mappelesingene** som er gjort for de slettede
  sakene.

## [4.64.0] - 2026-11-11
Saksdokumentene kan vises side om side i én fane på saksiden, saksmappen leses når en sak åpnes, og Tilbake virker alltid.

### Added
- **Fanen «Dokumenter» på saksiden.** Saksfilene (PDF) vises side om side i
  1–3 paneler, med kravoversikten (nyhet og oppfinnelseshøyde per krav) i et
  eget panel. Kravpanelet kan stå til venstre eller høyre, og kan skjules helt.
  Skillelinjene mellom panelene kan dras (dobbeltklikk nullstiller), og
  oppsettet huskes og følger med i eksport og sikkerhetskopi. Du markerer i PDF-en
  med Edges egne fargeverktøy. Fanen krever den lokale serveren
  (`Start-PatentDesk.ps1`); åpnet som vanlig fil vises en forklaring.
- **Plassregler for panelene** (Innstillinger → Saksbehandling). Hver plass har
  en tekst, og første PDF der filnavnet inneholder teksten havner der — f.eks.
  «claims» i panel 1 og «figures» i panel 2. Du kan alltid velge en annen fil
  for hånd i et panel; «Automatisk» går tilbake til regelen.
- **Saksmappen leses når en sak åpnes.** Gjennom den lokale serveren hentes
  filene i saksmappen (`/docs/list`, én undermappe ned). Filer som ligger i
  mappen, men ikke i fillisten, legges til av seg selv, og de går rett inn i
  plassreglene til dokumentpanelene. Filer i listen som ikke finnes på disk får
  merket «mangler» i fillisten og i panelvalget — ingenting slettes. Finnes ikke
  selve saksmappen, står det én melding i stedet for et merke på hver fil. Uten
  serveren, eller ved feil, skjer ingenting. Endrer du saksnummeret på en
  åpen sak, leses den nye mappen. **Start `Start-PatentDesk.ps1` på
  nytt** for at serveren skal kunne liste mappen.

### Changed
- **Fanen Dokumenter har et mye mindre toppfelt.** Saksnavn og knapper står på
  én rad, og faner og panelvalg på én rad, slik at dokumentene starter rundt
  100 piksler fra toppen i stedet for 240 og fyller resten av vinduet.
  Sidemenyen trekkes inn mens fanen er åpen og kommer tilbake når du forlater
  den (valget ditt i menyen endres ikke).

### Fixed
- **Tilbake på saksiden virker også når saken er åpnet direkte.** Åpnes en sak
  fra en adresse, et bokmerke eller en ny fane, finnes ingen side i appen å gå
  tilbake til, og knappen gjorde ingenting eller forlot appen. Da åpnes nå Hjem.
- **Kravpanelet på fanen Dokumenter kan nå redigeres.** Nyhet og
  oppfinnelseshøyde endres med de samme knappene som i kravtabellen (samme
  regler: oppfinnelseshøyde er låst uten nyhet, og et trykk på en arvet verdi
  overstyrer den). Panelet viser også verdiene som arves fra overordnet krav,
  som før bare sto som tomme streker.

## [4.63.0] - 2026-11-11
Motholdene kan vises som en kort rapport, D markerer dokumenter sitert av søker, og «Bakgrunn» er borte.

### Added
- **Rapport-visning av motholdene.** «Detaljer | Rapport» i overskriften til
  Mothold og granskingsrapport. Rapport viser én linje per mothold:
  D-nummer, publikasjonsnummer, publiseringsdato, søker og kategoriene med
  krav, som i granskingsrapporten. Knapper, felt og øvrige opplysninger er
  skjult. Verdiene kopieres med et klikk, og et klikk på D-nummeret går til
  motholdet i Detaljer. Valget gjelder alle saker og huskes. Et nytt mothold
  åpner Detaljer, så det kan fylles ut.
- **D — sitert av søker.** Ny knapp ved siden av P og E. Den endrer bare
  kategorien slik den skrives («X,D»), ikke hvilke krav motholdet kan
  brukes mot. D foreslås aldri automatisk.

### Changed
- **Kategoriene skrives i EPO-stil:** hovedkategorien først, så P, E og D —
  «X,P», «Y,P,D», «X,E» (før «P,X» og «E,X»). Gjelder også «også i N saker».

### Removed
- **«Bakgrunn» er fjernet.** Et mothold som ikke er koblet til et krav, får
  uansett A på alle vurderte krav. Tidligere bakgrunnsmothold kan nå velges
  som nyhets- eller oppfinnelseshøydemothold i kravstabellen. Ingen
  oppgradering av dataformatet er nødvendig (skjemaversjon er fortsatt 8);
  det gamle bakgrunnsmerket forsvinner når saken lagres.

## [4.62.1] - 2026-11-10
Popupen i tidslinjen dekker ikke lenger bjelkene og blafrer ikke.

### Changed
- **Popupen i tidslinjen dekker ikke lenger bjelkene.** Holder du over en
  bjelke, ferie, rød dag eller et forfalt-bånd, vises teksten over tidslinjen
  med en pil ned mot det du peker på. Er det ikke plass over, som når
  tidslinjen står øverst på en saksliste, vises den under. Det samme gjelder
  brikken som viser bufferen når du drar en bjelke.
- **Popupen venter et halvt sekund.** Den vises ikke lenger med en gang du
  fører musen over tidslinjen. Står en popup allerede, bytter den med en gang
  når du går videre til neste bjelke. Med tastaturet vises den med en gang.

## [4.62.0] - 2026-11-10
### Added
- **Medlesing viser begge retninger.** Siden har to seksjoner: «Jeg medleser»
  (lesingene du gjør for andre, som før) og «Hos medleser» (dine egne saker som
  er sendt til en kollega). «Hos medleser» er en historikk, ikke bare det som
  ligger ute nå: saksnummer (lenke til saken hvis den finnes), medleser, sendt,
  tilbake, antall dager og status. Åpne utsendinger står øverst, eldst først, med
  **Endre** og **Tilbake ✓**; de som er kommet tilbake står under, nyeste først.
  En sak som går til Fristarkiv eller Avsluttet, eller slettes, regnes som
  tilbake den dagen. Antallet øverst sier også hvor mange som er ute, og tallet
  ved «Medlesing» i menyen teller åpne lesinger pluss saker som er ute. Hjem
  beholder sin egen «Hos medleser»-blokk.
- **Notater på Medlesing-siden.** Under saksnummeret i «Jeg medleser» står
  lesingens eget notat, og i «Hos medleser» står sakens notat «Synlig i
  oversikten». De interne notatene vises ikke. Teksten kuttes med «…», og hele
  notatet står i verktøytipset. Notatene redigeres der de alltid har vært:
  lesingens i detaljvisningen og sakens på saken.
- **Arbeidsplan kan slås sammen på sakslistene.** Over tidslinjen på Ny,
  Viderebehandling, Fristarkiv og Oppdrag står nå «▾ Arbeidsplan», som på Hjem.
  Et klikk skjuler tidslinjen så lista får plassen. Valget huskes på tvers av
  listene; som før er tidslinjen åpen til du lukker den. En skjult tidslinje
  tegnes ikke.
- **Tom tilstand i aktivitetsgrafen.** Uten nybehandlinger i året og uten
  prognose viser Statistikk en kort beskjed med årstallet i stedet for en flat
  linje.

### Changed
- **Metalinjen i sakshodet viser bare felt med data.** Innlevert, Prioritet og
  Medlesing står ikke lenger med «—» når de er tomme; de skjules. Bufferen vises
  bare når saken har en egen verdi — standarden for sakstypen står ikke i hodet.
- CPC-varselet på Hjem har fått luft under seg, så det ikke ligger tett mot
  «Oversikt».
- Testkommandoer for utviklingsøkter: `npm run test:quiet` gir en kort
  utskrift (feilkode og full detalj bare ved feil), og lint kjøres uten rør slik
  at en feil ikke skjules. `npm test` er uendret for CI.

### Fixed
- **Fristblokken står på én grunnlinje.** «DIN FRIST», datoen, nedtellingen,
  «Faktisk frist …» og forklaringen til høyre ble sentrert hver for seg og lå
  opptil 5 px skjevt. Raden er nå justert på felles tekstlinje.
- **Skjermleser-navn på symbolknapper.** «Tøm filter» (✕), årspilene (‹ ›) på
  Statistikk og kolonnen med knapper i «Hos medleser» har fått navn for
  skjermlesere, ikke bare `title`.
- «Tid» i «Hos medleser» viser «—» ved ugyldig dato og aldri negative dager.

## [4.61.0] - 2026-11-10
### Changed
- **Saksvisningen: Vurdering først.** Rekkefølgen er nå Vurdering (krav og
  mothold), Gransking, Saken — det du jobber mest med står øverst. Fasene er
  nummerert 1–3 i stedet for A–C, og ankerne i sticky-baren følger samme
  rekkefølge.
- **Sjekklistene er sammenleggbare.** Forberedelse, Gransking og Rapport står
  som én rad med navn, framdrift (f.eks. 3 / 12) og pil, og åpnes ved klikk.
  Valget huskes. Avkrysning og tellerne i sammendraget virker som før.
- **Ett Notater-felt om gangen.** «Synlig i oversikten» og «Intern» byttes med
  en velger; en prikk viser at det andre feltet har tekst. Begge lagres som før.
- **Metalinje i sakshodet.** Tittel, innlevering, prioritet, buffer og
  medlesing står på én linje under saksnummeret (varighet for oppdrag).
  Saksinformasjon-kortet viser nå bare stikkord og «Rediger sak», så
  opplysningene ikke står to ganger.
- **Tom kravtabell erstattes av en tomtilstand.** Uten krav vises en kort
  beskjed og en knapp som flytter fokus til «Antall krav».
- **Kompaktere sammendrag.** Sjekkliste og kravvurdering står side om side, og
  radavstanden i resultatoversikten er mindre, så kravtabellen er synlig uten å
  rulle ved 900 px høyde.


## [4.60.1] - 2026-11-10
### Added
- **Endringslogg fra appen.** Lenken «Endringslogg» i menyfoten, under
  versjonsnummeret, åpner endringsloggen på GitHub i en ny fane. Finner
  «Se etter oppdatering» en ny versjon, står det også «Hva er nytt» ved siden
  av «Last ned».

## [4.60.0] - 2026-11-09
### Added
- **Eget navn på saksdokumenter.** Blyanten i dokumentlisten har nå to felt:
  **Navn**, som bare vises i PatentDesk (f.eks. «WO - ISA»), og **Filnavn**,
  som lenken åpner. Filnavnet vises når du holder musen over dokumentet.
  Tomt navn gir filnavnet tilbake. Lenker, «Kopier sti» og «Åpne alle
  PDF-er» bruker fortsatt filnavnet.

### Changed
- Dokumentlisten er bredere (380 px), så lange navn og redigeringsfeltene får
  plass.

## [4.59.3] - 2026-11-09
### Fixed
- **Markørrammen i kravtabellen slipper når du klikker utenfor.** Rammen rundt
  den aktive cellen ble stående etter Tab fra «Avh. av» eller et klikk på en
  ja/nei-knapp, selv når fokus var flyttet ut av tabellen. Nå vises den bare
  mens tabellen har fokus; det uthevede kravet blir stående som før.

## [4.59.2] - 2026-11-09
### Added
- **↺ setter kravtilhørigheten tilbake til automatisk.** Når et krav er satt
  manuelt — som uselvstendig med et tall eller som selvstendig — står en ↺ ved
  «Avh. av»-feltet. Et klikk lar kravet igjen følge nærmeste selvstendige krav
  over seg. Knappen har ingen egen Tab-stopp; fra tastaturet gjør Backspace i
  et tomt felt det samme som før.

### Changed
- **Mer luft mellom «Avh. av» og Nyhet.** Feltet er smalere (tre sifre får
  fortsatt plass) og står nå 24 px fra Nyhet-knappen. Ved 960 px tas plassen
  fra Notater, som blir 74 px bred der.

## [4.59.1] - 2026-11-09
### Changed
- **Kravnummeret viser og bytter selvstendig/uselvstendig.** S/U-knappen ved
  «Avh. av» er fjernet. Selvstendige krav har fet nummer i en ramme,
  uselvstendige et dempet nummer. Klikk på nummeret — eller **S** i
  tastaturmodus — bytter. Krav 1 er alltid selvstendig. Tab fra «Avh. av» går
  rett til Nyhet.
- **«Som krav n» lukker mothold-velgeren.** Etter kopiering fra kravet over
  lukkes velgeren også under oppfinnelseshøyde, ikke bare under nyhet — ett
  klikk mindre per krav.

## [4.59.0] - 2026-11-09
### Changed
- **«Last ned» henter ny versjon direkte.** Når «Se etter oppdatering» finner
  en nyere versjon, laster et klikk på «Last ned» nå `PatentDesk.html` rett
  ned til nedlastingsmappen i stedet for å åpne GitHub. Filen sjekkes først:
  den må være PatentDesk med den varslede versjonen, ellers lagres ingenting og
  du får en lenke til GitHub-siden. Ctrl/⌘-klikk åpner fortsatt GitHub.

## [4.58.0] - 2026-11-09
### Added
- **S/U-knapp for kravtilhørighet.** Ved siden av «Avh. av» i kravtabellen
  står en knapp som bytter mellom selvstendig (S) og uselvstendig (U). Et krav
  som gjøres uselvstendig henges på nærmeste selvstendige krav over. Krav 1 er
  alltid selvstendig.
- **Enter og Tab i kravtabellen.** Enter i «Avh. av» eller Notat lagrer og går
  til samme felt på neste krav. Tab fra «Avh. av» går videre til S/U-knappen
  og Nyhet også når verdien ble endret; før forsvant fokus når tabellen ble
  tegnet på nytt.
- **Kopier mothold fra kravet over.** Mothold-velgeren for nyhet og
  oppfinnelseshøyde har en knapp «Som krav n (D1+D2)» som erstatter valget med
  det kravet rett over viser. Mangler kravet over nyhet, er det
  nyhetsmotholdet som kopieres til oppfinnelseshøyde, slik det vises der.
  Hurtigtasten **C** gjør det samme i tastaturmodus, så et langt kravsett kan
  fylles ut med J C J C …. Bare mothold som kan velges for feltet kopieres
  (ikke E-dokumenter til oppfinnelseshøyde, ikke tilbaketrukne).
- Snarveioversikten (**?**) viser C og de nye tastene i Avh. av- og Notat-feltene.
### Changed
- **Tømt «Avh. av» nullstiller kravet.** Et tomt felt betyr ikke lenger
  «selvstendig» — det setter kravet tilbake til automatisk tilhørighet
  (nærmeste selvstendige krav over), og kravene under følger med igjen.
  Selvstendig settes med S/U-knappen. Et krav som er gjort selvstendig for
  hånd (tomt felt) nullstilles med Backspace eller Delete i feltet. Enter
  eller Tab gjennom et felt uten endring låser ikke et automatisk krav, og et
  ugyldig tegn i feltet tilbakestilles i stedet for å nullstille.

## [4.57.1] - 2026-11-09
### Fixed
- «Se etter oppdatering» kunne svare «Du har nyeste versjon» i flere minutter
  etter at en ny versjon var lagt ut, fordi GitHub og proxyer på jobbnettet
  mellomlagret versjonsfilen. Hver sjekk ber nå om en fersk kopi.

## [4.57.0] - 2026-11-09
### Added
- **CPC-klasser på motholdene.** Oppslaget i EPO OPS (automatisk eller med ⤓)
  henter nå også de fire første CPC-klassene i OPS sin rekkefølge, skrevet som
  sakens egne klasser (G01F25/15). De står på en egen linje før tittelen; klikk
  på en klasse kopierer den, og hold over (eller tab til) en klasse for å se
  hierarkiet fra CPC-databasen, som for sakens egne klasser. Feltet kan
  endres under «Rediger», er med i eksport og import, og Ctrl+K finner saker
  på motholdenes klasser.
- **Saksdokumenter åpnes når PatentDesk kjører via localhost.** Edge stopper
  `file:///`-lenker fra en side på `http://localhost`, så dokumentlenkene og
  «Åpne alle PDF-er» virket ikke der. Den nye `Start-PatentDesk.ps1` starter
  en lokal server som også leverer filer fra saksmappene. Dokumentmappen
  stilles inn bare i PatentDesk (Innstillinger → Dokumentrot) og følger med i
  lenken. PDF-er åpnes direkte i Edge; Word, Excel, PowerPoint, tekst og bilder
  lastes ned; andre filtyper avvises. Serveren nekter alt utenfor saksmappen.
  Starter du skriptet mens en server kjører, stoppes den gamle først, så
  endringer i skriptet tas i bruk. Åpnet som fil virker lenkene som før.
### Changed
- Ingen oppgradering av dataformatet er nødvendig (skjemaversjon er fortsatt 8).
  Eldre mothold får et tomt CPC-felt.

## [4.56.0] - 2026-11-06

### Added
- «Se etter oppdatering» nederst i venstremenyen: leser versjonsnummeret på
  `main` i GitHub og viser om en nyere versjon finnes, med lenke til nedlasting.
  Kjører kun ved klikk, sender ingen data og laster ikke ned noe automatisk.

## [4.55.0] - 2026-11-06
### Added
- **Søker og oppfinner på motholdene.** Hentes fra EPO OPS sammen med datoene
  og tittelen, slik navnene ble innlevert og i OPS sin rekkefølge. Kan også
  skrives inn for hånd, og er med i eksport og import. Mangler OPS navnene,
  sier meldingen det.
- **Oppslaget i OPS skjer av seg selv.** Når du fører inn et nytt
  publikasjonsnummer (Enter, Tab eller klikk utenfor), hentes datoer, søker,
  oppfinner og tittel med en gang. Bare tomme felt fylles. Endrer du nummeret
  på et mothold som allerede har opplysninger, spør appen om de skal byttes ut
  med data for det nye nummeret. ⤓-knappen står igjen for å hente på nytt.
- **Opplysningene står som tekst.** Under nummeret står publisert,
  prioritet/inng., søker, oppfinner og tittel som vanlig tekst — tittelen
  sist, og ingenting kuttes. Klikk på en verdi (eller Enter) for å kopiere
  den. «✎ Rediger» gir feltene for det ene motholdet; «✓ Ferdig» eller Esc
  går tilbake. Et mothold uten opplysninger står i redigering fra start.
- **Søket (Ctrl+K) finner saker på søker og oppfinner** på motholdene.
- **«også i N saker» på motholdene.** Er samme dokument mothold i andre saker,
  også avsluttede, får raden et merke. Klikk viser sakene med saksnummer,
  tittel, status, D-nummer og kategori der (eller «ikke lenger relevant»), og
  et klikk på en sak åpner den. Dokumentet gjenkjennes uansett skrivemåte og
  kind-kode, så WO 2020/123456 A1 og WO2020123456A3 regnes som samme dokument.
### Changed
- Ingen oppgradering av dataformatet er nødvendig (skjemaversjon er fortsatt 8).
  Eldre mothold får tomme søker- og oppfinnerfelt.
### Removed
- «Kopier rapport» under Mothold og granskingsrapport. Rapporten lages et
  annet sted; enkeltverdier kopieres nå med et klikk.
### Security
- Søker- og oppfinnernavn fra OPS og importerte filer gjøres til ren tekst og
  kuttes ved 300 tegn, og escapes overalt der de vises.

## [4.54.0] - 2026-11-04

### Added
- Kravkartlegging: når svaret har «endrede krav», får hvert krav i
  Viderebehandling en linje under seg med hvor kravet kom fra («←1+4», «Ny»),
  Endret/Uendret, forrige runde sin vurdering som hint, og § 13 (✓ / ✗ mangler
  grunnlag, med grunnlagstekst) for endrede og nye krav.
- Endret og Ny starter uten vurdering. Uendret kopierer vurderingen fra forrige
  runde. «Angre» gjenoppretter verdier som er nullstilt. Kartleggingen lagres
  sammen med neste runde.
- «Innvendinger fra brev N» i «Svar og endringer»: innvendinger opprettes
  automatisk fra den frosne runden (mangler nyhet / mangler OH / formelle feil
  per krav, gruppert), med gammelt kravnummer og hvor kravet ble av
  («→ nå krav N» / «→ strøket»).
- Status per innvending: Åpen, Løst, Opprettholdt eller Frafalt. Egne
  innvendinger legges til med «+ Innvending», eventuelt som «Ny i denne runden».
- Avgjør viser advarsler under «Avslag», for eksempel at noe ikke var tatt opp
  i brevet, at nytt mothold ikke er sitert, at kravene er endret, at noe ikke er
  vurdert ennå, eller at ingen grunner gjenstår. Advarslene blokkerer aldri.

### Changed
- Ingen oppgradering av dataformatet er nødvendig (skjemaversjon er fortsatt 8).
  Belegg og frister påvirkes ikke.

### Security
- Kravnumre fra importerte filer gjøres trygge, og kravnumre escapes overalt i
  kravtabellen.

## [4.53.0] - 2026-11-03

### Added
- Runder: hvert realitetsbrev («Brev sendt» eller Avgjør → nytt realitetsbrev)
  lagrer nå en frossen kopi av kravvurderingen og motholdene som ble brukt.
  «Svar mottatt» fyller inn søkerens svar i runden.
- «Runde N ⇥» på rundelinjen åpner en skuff med forrige runde, med én linje per
  krav. Har saken flere runder, velger du runde i en veljer. På brede vinduer
  kan skuffen festes.
- Mothold som kom til i en senere runde får merket «ny i runde N».
- «Lagre nåværende vurdering som runde N» for saker som allerede er forbi runde
  1. Slike runder merkes «lagret i ettertid».
- Runder tas med i eksport og import.
- Angrer du «Brev sendt», fjernes runden som ble lagret sammen med den.
  Belegg og frister påvirkes ikke av runder.

### Changed
- Dataformatet oppgraderes automatisk (skjema 8). Ellers er alt som før.

### Fixed
- Import: saksdetaljer som ikke er gyldige hoppes nå over, og en
  sammenslåingsimport overskriver ikke lenger detaljer for saker som ikke
  finnes i filen.

## [4.52.3] - 2026-11-03

### Fixed
- «Angre» etter at du har fjernet et mothold eller redusert antall krav kunne
  overskrive endringer du rakk å gjøre i kravene eller motholdene før du
  trykket. Nå forsvinner «Angre»-meldingen så snart du endrer krav,
  kravkoblinger, mothold eller antall krav i saken; endringer i sjekkliste,
  notater eller andre saker påvirker den ikke.

## [4.52.2] - 2026-11-03

### Changed
- Kravsvurdering: et kravnotat som ikke får plass i feltet slutter nå på «…»
  så lenge du ikke redigerer det. Klikker du inn i feltet, vises hele teksten.
  Ingenting som er lagret, endres.
- Overskriften «Notater» står nå venstrejustert på linje med notatteksten, i
  stedet for sentrert.

## [4.52.1] - 2026-11-03

### Changed
- Edge husker ikke «Tillat ved hvert besøk» for sider som åpnes som fil
  (file://), så tilgangen til datamappen forsvinner hver gang fanen lukkes.
  Nå ber appen om tilgang ved det første klikket i appen, så du slipper å
  trykke «Gi tilgang» på linjen «Datamappen er ikke tilkoblet». Du må
  fortsatt si ja i Edges spørsmål.
- Appen spør høyst én gang hver gang den åpnes. Den spør ikke igjen etter
  «Senere», og ikke når du klikker på selve linjen eller på «Velg mappe»,
  som har sin egen flyt.

### Fixed
- Fristblokken på sakssiden viser ikke lenger ferdige saker og oppdrag som
  forsinket. Et utført oppdrag kunne stå med f.eks. «257 dager på overtid» i
  rødt; nå står det «Utført» (oppdrag) eller «Avsluttet», uten farge.
- En avsluttet sak viser nå sin egentlige frist i fristblokken, uten
  buffret dato og uten linjen «Faktisk frist … · N dagers buffer trukket fra».

## [4.52.0] - 2026-11-03

### Added
- Mothold kan angres: «Fjern» før første brev gir en «Angre»-melding som
  også sier hvilke mothold som fikk nytt nummer («D2 fjernet – D3 heter nå
  D2»).
- Når et brev er sendt, er D-numrene låst. «Fjern» merker da motholdet
  «Ikke lenger relevant» i stedet for å slette det: det beholder nummeret,
  vises gjennomstreket, forsvinner fra nyhets- og OH-velgerne, og
  kravkoblingene til det fjernes. Granskingsrapporten tar det med som
  «(ikke lenger relevant)», så numrene fortsatt stemmer med brevene.
  «Gjenopprett» gjør motholdet vanlig igjen, men kravkoblingene gjenopprettes
  ikke og må settes på nytt.
- Sakssiden viser hvilken runde saken er i, under tittelen: «Runde 2 · brev
  2026.03.02 · svar 2026.10.20 (endrede krav)», eller «venter på svar» i
  Fristarkiv.
- **Svar mottatt** (knappen i Fristarkiv) registrerer søkerens svar i én
  dialog: mottaksdato, hva som kom inn (endrede krav, endret beskrivelse
  eller kun argumenter) og din frist. Fristen foreslås fra mottaksdatoen,
  med antall måneder fra Innstillinger → Frister. Erstatter valget mellom
  viderebehandling og avslutning; avslutning ligger som en lenke i dialogen.
- **Avgjør** (knappen i Viderebehandling) gir tre utfall: nytt
  realitetsbrev (til Fristarkiv med søkers frist), godkjenning (avsluttes
  som meddelt) eller avslag (avsluttes som avslått). Godkjenning teller ikke
  som en ny runde.
- «Svar og endringer» øverst i Vurdering i Viderebehandling: en sjekkliste
  for svaret (lest, § 13-grunnlag, ny vurdering, tilleggsgransking) som
  starter tom i hver runde.
- Ny side under Innstillinger: **Frister**. Her endrer du fristene som
  foreslås i dialogene: søkers frist etter 1. realitetsbrev, søkers frist
  etter senere realitetsbrev og din egen frist for å behandle svar (1–24
  måneder). Datoen kan fortsatt endres i dialogen, og eksisterende saker
  endres ikke. Fristene følger med i eksport og import.

### Changed
- I Viderebehandling viser fremdriftslinjen øverst og i sticky-baren
  sjekklisten for svaret («Svar – runde 2 · 2 / 4») i stedet for
  førsterundesjekklisten, som ikke lenger sier noe om arbeidet som gjenstår.
- I Viderebehandling er fasene Saken og Gransking lukket som standard, så
  svaret og vurderingen står først. Åpner eller lukker du dem selv, huskes
  det for seg i Viderebehandling og påvirker ikke de andre statusene.
- Søkers frist foreslås nå til 3 måneder etter både første og senere
  realitetsbrev (før 6 måneder).
- Kravtabellen passer nå i vindusbredder fra 960 til 1440 px: smalere
  kolonner, overskriften «Oppfinnelses-høyde» brytes over to linjer, og
  Notater får resten av bredden (smal ved ca. 960 px). Kravtreet står ved
  siden av tabellen når kravseksjonen er bred nok (≥ 900 px) og under den
  ellers. Det følger seksjonens bredde, så å lukke sidemenyen kan få treet
  tilbake ved siden av tabellen.

### Removed
- Scriptet `Lag-PatentDesk-snarvei.ps1`, som lagde en Edge-snarvei med eget
  ikon, er fjernet sammen med beskrivelsen i README. Snarveien forsvant med
  jevne mellomrom fra skrivebordet; åpne `PatentDesk.html` med en vanlig
  snarvei i stedet.

### Fixed
- E-dokumenter (eldre søknader) kan ikke lenger brukes mot
  oppfinnelseshøyden. De teller bare for nyhet, jf. patentloven § 2 tredje
  ledd. Velgeren for oppfinnelseshøyde viser dem ikke, eksisterende
  koblinger ryddes bort når saken åpnes eller dokumentet merkes E, og
  granskingsrapporten kan ikke lenger vise «E,Y» eller «E,X» for
  oppfinnelseshøyde. Som nyhetsmothold («E,X») fungerer de som før.
- Et krav uten nyhet regnes nå alltid som uten oppfinnelseshøyde, også når
  lagrede data (f.eks. importerte) sier noe annet. Regelen ligger nå i én
  felles funksjon, så tabell, sammendrag, fremdrift og rapport alltid er
  enige.
- Sakssiden knekker ikke lenger hvis en importert historikkoppføring har
  ugyldig «svar mottatt»-dato; den bruker da datoen for statusendringen.
- Svarsjekklisten teller bare de fire kjente punktene, én gang hver, også
  når lagrede eller importerte data inneholder ukjente eller dupliserte
  punkter («50 / 4» kan ikke lenger oppstå).
- Et krav kan ikke kobles til et bakgrunnsmothold, et mothold merket «Ikke
  lenger relevant», eller (for oppfinnelseshøyde) et E-dokument — samme
  regel som i velgerne. En kobling som allerede finnes kan fortsatt fjernes.

### Security
- Ugyldig «svar mottatt»-dato i importerte data kan ikke lenger bryte
  visningen av sakssiden.

## [4.51.0] - 2026-11-02

### Added
- Alle saker har kolonneoverskrifter du kan sortere på: Frist, Saksnr,
  Tittel og Status. Et nytt klikk på samme kolonne snur retningen, og
  sorteringen huskes til neste gang. Status sorteres i saksflytens rekkefølge
  (Oppdrag, Ny, Viderebehandling, Fristarkiv, Avsluttet). På smale skjermer
  blir overskriftene en «Sorter:»-linje.
- Avsluttede saker viser hvor lenge siden de ble avsluttet («41d siden», med
  datoen i verktøytipset) der fristen sto tom.

### Changed
- Alle saker sorteres på frist som standard, med avsluttede saker sist. Før
  var standarden saksnummer, nyeste først — velg Saksnr to ganger for å få
  den tilbake.

## [4.50.0] - 2026-11-02

### Changed
- Status endres ett sted på sakssiden: en statusknapp ved saksnummeret
  («Ny ▾») åpner en meny med Ny, Viderebehandling, Fristarkiv og Avsluttet.
  Statusknappene i Saksinformasjon er fjernet. Menyen kan brukes med
  piltaster, og Esc lukker den.
- Tittelen står i vanlig tekst under saksnummeret, uten statusen etter seg.
- Fristblokken er en stripe over hele bredden, med luft over.
- «Marker som fullført» heter «Brev sendt» – det er det knappen gjør fra Ny
  og Viderebehandling. Gjelder også ⋯-menyen i listene og stikkord-dialogen.

### Fixed
- ⋯-knappen i sakshodet var lavere enn knappene ved siden av. Alle knappene
  i sakshodet har nå samme høyde.

## [4.49.0] - 2026-11-02

### Changed
- Statusene heter det samme overalt som i menyen. Saksflyten på Oversikt har
  overskriftene Nye saker, Fristarkiv og Viderebehandling (før 1. brev,
  Venter på svar og Svarrunder), med en forklaring under: «til 1. brev»,
  «venter på svar», «svar til behandling». I forløpet heter steget saken står
  på, det samme som lista den ligger i: Ny, Fristarkiv eller
  Viderebehandling. Rundenummeret står fortsatt («Fristarkiv · 2»).
- Blått betyr nå «her kan du gjøre noe», og gull er bare identitet. Knapper
  som «Marker som fullført», «+ Legg til», JSON og CSV, avkrysningsbokser,
  felt i fokus, valgt fane og valgt dag i datovelgeren er blå. Logo,
  saksnummer, CPC-koder, A/B/C-merkene, aktiv sak, i dag-linja og grafene
  beholder gullfargen.

## [4.48.0] - 2026-11-02

### Added
- CPC-banneret på Oversikt kan lukkes med ×, og forblir lukket. CPC-databasen
  lastes fortsatt inn under Innstillinger → Saksbehandling.

### Changed
- Belegg er et eget kort på Oversikt, der «Dager til fridag» sto: prosent i
  beleggsfargen, en søyle mot 100 % kapasitet og trenden for neste periode.
  Går belegget over 100 %, vises overskuddet som et skravert felt etter
  100 %-merket og som tekst («26% over kapasitet»).
- Neste fridag er en linje under kortene i stedet for et eget kort.
- Sakslistene med én status (Nye saker, Viderebehandling, Fristarkiv,
  Oppdrag) viser det kompakte forløpet fra Oversikt i stedet for de brede
  pilene, så titlene får plass og ikke kuttes. Rundenummeret står fortsatt
  («Viderebeh. · 3»). Alle saker beholder hele forløpet.

## [4.47.1] - 2026-11-02

### Changed
- Dempet tekst og gull tekst er mørkere, så de er lesbare: grå hjelpetekst,
  inaktive menypunkter og etiketter går fra kontrast 2,4 til 4,5, og
  saksnummer og annen gull tekst fra 3,2 til 4,8 mot bakgrunnen. Knapper,
  kanter og flater beholder fargene sine.

### Fixed
- «Alle saker» i menyen viser ikke lenger et tall. Merket telte bare de
  avsluttede sakene, så det sto 1 selv om lista hadde 13 saker.

### Security
- Datamappe-raden i Innstillinger → Data er et tydelig varsel så lenge dataene
  bare ligger i nettleseren: tømmes nettleserdata, er alt borte. Varselet
  gjelder også når tilgangen til mappen ikke er gitt. I nettlesere som ikke kan
  lagre til en mappe, var raden skjult; nå vises varselet der også, med råd om
  å eksportere JSON jevnlig.

## [4.47.0] - 2026-11-02
Motholdene kan nå hente datoer og tittel fra EPO sin Open Patent Services
(OPS), og har fått tilbake et tittelfelt.

### Added
- **Hent datoer og tittel fra OPS.** En ⤓-knapp ved siden av Espacenet-lenken
  på hvert mothold henter tre ting fra OPS. Deretter regnes P/E-forslagene ut
  som før.
  - Publiseringsdatoen.
  - Motholdets egen dato: tidligste prioritet, ellers inngivelsesdatoen.
  - Tittelen: den engelske når den finnes, ellers den første. Teksten står slik
    OPS leverer den, ofte med store bokstaver.
  - Bare tomme felt fylles. En dato eller tittel du har ført inn selv, blir
    aldri overskrevet. Er OPS uenig, sier meldingen det, for eksempel «OPS sier
    publisert 2016.10.27, du har 2016.10.28 — ikke endret».
  - Har nummeret flere publiseringer (A1, B1 …), brukes den med samme
    kind-kode som i referansen, ellers den første.
  - Knappen er grå når referansen ikke er et publikasjonsnummer, eller når
    nøklene mangler. Verktøytipset sier hvorfor.
  - Feil som ukjent nummer, avviste nøkler, brukt kvote og manglende nett gir
    en kort melding, og feltene blir ikke rørt.
- **Tittel på motholdene.** Hvert mothold har igjen et tittelfelt, nå på en egen
  linje under datoene. Det fylles av ⤓, eller du kan skrive i det selv. Lange
  titler kuttes med «…», og hele tittelen vises når du holder musen over.
  Tittelen er ikke med i teksten «Kopier rapport» gir.
- **EPO OPS i Innstillinger.** Under Saksbehandling er det en ny seksjon for
  consumer key og secret fra EPO, med en knapp som tester tilkoblingen.
  Nøklene lagres bare i denne nettleseren. De tas ikke med i eksport, backup
  eller arbeidsfil, men fjernes av «Slett alle data».

## [4.46.0] - 2026-11-02

### Added
- «Formalia 2» er nytt første punkt i sjekklisten under Forberedelse (A · Saken),
  for formaliakontrollen som gjøres når saken kommer inn. Gjelder
  standardmalen; har du en egen sjekkliste-mal, legg punktet til under
  Innstillinger → Saksmappe og sjekkliste.

### Changed
- «Avh. av» i kravsvurderingen følger nå nærmeste selvstendige krav i stedet
  for å kopiere kravet over. Nye krav avhenger som standard av krav 1 (eller
  det nærmeste selvstendige kravet over), og når du endrer avhengigheten på et
  krav, peker kravene under det på nærmeste selvstendige krav. Gjør du et krav
  selvstendig, henger kravene under det på det nye kravet.
- Et krav du selv gjør selvstendig, regnes som manuelt satt og stopper
  kaskaden, så et nytt kravsett ikke viskes ut av en endring lenger opp.

## [4.45.1] - 2026-10-30

### Changed
- «Finnes»-merket i forhåndsvisningen under Legg til saker er bare et merke og
  ikke lenger en lenke.

### Fixed
- Ferielista i Innstillinger sorteres: pågående og kommende perioder kommer
  først etter dato, og ferdige perioder sist med den nyeste øverst. Før sto
  periodene i den rekkefølgen de ble lagt inn.
- Legger du inn eller endrer en ferieperiode som overlapper en annen, sier
  varselet hvilke perioder den overlapper. Perioden lagres likevel.
- Klikk på «Finnes» i Legg til saker lukker ikke lenger dialogen. Før gikk
  hele den innlimte lista tapt.

## [4.45.0] - 2026-10-30
Viderebehandlinger kan flyttes etter fristen, så tidslinjen blir en
arbeidsplan.

### Added
- **Utsatt viderebehandling.** En viderebehandling kan dras forbi fristen i
  tidslinjen, eller flyttes med Alt + →. Du kan også skrive et negativt tall i
  bufferfeltet i «Rediger sak». Ny-saker og oppdrag stopper fortsatt ved
  fristen, og dra-brikken sier hvorfor. Det er ingen grense for hvor langt en
  sak kan utsettes, men brikken blir gul når saken legges mer enn 14 dager
  etter fristen.
- **Utsatte saker er merket.** I tidslinjen er delen av bjelken etter fristen
  skravert. Ved enden står «+N d» når det er plass til det, så merket aldri
  dekker andre saker, og en stiplet strek går fra den faktiske fristen til
  bjelken. I sakslistene og fristlista på Hjem står «Utsatt til
  …». På sakssiden står datoen saken er planlagt til, med knappen «Fjern
  utsettelse». Forklaringen under tidslinjen har fått «Utsatt etter fristen».

### Changed
- **Fristen flytter seg ikke når saken utsettes.** En utsatt sak er forfalt
  fra den faktiske fristen: bjelken blir rød, saken telles i Forfalt-kortet,
  og nedtellingen måler mot fristen. Belegget følger planen, som for en vanlig
  sak. En utsettelse koster altså ingenting ekstra, og straffen for forfalt
  kommer først når den planlagte datoen har passert.

## [4.44.1] - 2026-10-30

### Changed
- Arbeidsplan står nå alltid fast nederst på Hjem, som en hvit bunnlinje i
  hele innholdsområdets bredde ved siden av menyen. Feltet løsner ikke lenger
  når du blar helt ned. Tidslinjen er like bred som fristlista, og Hjem får
  luft nederst, så feltet aldri dekker de siste radene.

## [4.44.0] - 2026-10-30
Hjem viser forfalte frister ett sted, og Arbeidsplan er alltid synlig nederst.

### Changed
- **Arbeidsplan ligger fast nederst på Hjem.** Tidslinjen står i bunnen av
  vinduet mens du blar i fristlista, og legger seg på plassen sin når du blar
  helt ned. «▾ Arbeidsplan» slår den sammen til en stripe som viser antall
  forfalte og neste frist; valget huskes. Varsler som «Angre» vises over den.
  Sakslistene er som før.
- **Fristlista står rett under kortene**, med merkene «N forfalt» og «N innen
  7 dager» i overskriften. Søkerens frister i Fristarkiv telles ikke i merkene.
- **Forfalt-kortet teller alle dine forfalte frister** — Ny, Viderebehandling
  og oppdrag — og viser fordelingen under tallet. Før telte kortet bare Ny,
  mens fristvarselet telte alle, så Hjem kunne vise to ulike tall. Klikk på
  kortet hopper ned til fristlista.

### Removed
- **Fristvarsel-banneret** øverst på Hjem. Det samme står nå i Forfalt-kortet
  og fristlista.
- «x forfalt» under Nye saker i saksflyten, som telte det samme som
  Forfalt-kortet.

## [4.43.0] - 2026-10-29
En lenke til siden der nye saker fordeles, rett ved «Legg til saker».

### Added
- **Lenke til nye saker.** Under Innstillinger → Saksbehandling kan du legge inn
  adressen til siden der du finner nye saker, f.eks. oppgavefordelingen på
  SharePoint, og en valgfri etikett. Da vises en lenkeknapp ved siden av
  «Legg til saker» på Oversikt og i sakslistene, og den åpner siden i en ny fane.
  Sporingsparametere fra Teams-lenker (blant annet e-postadressen i `ovuser`)
  fjernes automatisk, og bare `https://`-adresser godtas. Lenken følger med i
  eksport og import. Uten adresse vises ingen knapp.

## [4.42.1] - 2026-10-29
Søket finner saker på mothold og klasser, CSV-eksporten har flere kolonner,
og noen småfeil er rettet.

### Added
- **Søket (Ctrl+K) leter også i saksdetaljene.** Det finner saker på
  publikasjonsnummer for mothold, CPC-klasse og saksnotater. Numre og klasser
  kan skrives med eller uten mellomrom og skråstrek, så «WO 2020/1234» finner
  WO2020123456A1. Treff i saksnummer, tittel, stikkord og notater står fortsatt
  øverst.
- **Flere kolonner i CSV-eksporten:** type (søknad eller oppdrag), utfall,
  innleveringsdato og «ikke fordelt». Oppdrag står som «Aktiv» eller «Utført».
- **Tastene 6 og 7** går til Alle saker og Medlesing.

### Fixed
- **Esc slipper ikke tastaturet ut av konfliktdialogen for arbeidsfilen.**
  Dialogen ble stående åpen, men Tab kunne gå til siden bak den.
- **Varselet om endringer i en annen fane gjelder også medlesinger.**
- **Eksportfilen oppgir ikke lenger en status som ikke finnes** (4 = oppdrag).

## [4.42.0] - 2026-10-29
Arbeidsvinduet regnes i arbeidsdager, og tidslinjen viser tydeligere hvor
arbeidet havner.

### Changed
- **Varighet i arbeidsdager.** Hvor lenge en sak er arbeid før fristen,
  regnes nå i arbeidsdager. Helger, røde dager og ferie telles ikke, så
  vinduet strekker seg bakover forbi dem. En sak med frist rett etter to ukers
  ferie ser dermed ikke lenger billig ut i belegget: arbeidet legges før
  ferien, der det faktisk må gjøres. Gjelder belegget, tidslinjen,
  ferievarselet og forhåndsvisningen i «Flere saker».
- **Ny standard for Ny: 10 arbeidsdager** (før 14 kalenderdager, omtrent det
  samme i en vanlig uke). Viderebehandling (3) og oppdrag (2) beholder tallet,
  som nå betyr arbeidsdager, og det samme gjør varigheten på hvert oppdrag.
  Hadde du 14 lagret for Ny, blir det 10 én gang; andre tall du har valgt,
  beholdes. Eksportfiler fra før denne versjonen leses på samme måte.
- **Radhøyden i tidslinjen følger det du ser.** Sporet får så mange rader som
  bjelkene i utsnittet bruker, og høyden følger med når du scroller. Saker som
  overlapper langt fram i tid, gjør ikke lenger bjelkene du ser, tynne.
- **Bjelker kan dras også i tidslinjen på sakslistene**, ikke bare på Hjem.
- **Røde dager som henger sammen, vises som ett felt.** Julaften til 2. juledag
  og nyttårsaften til nyttårsdag er nå ett gult felt hver i tidslinjen, ikke
  flere streker. En enkelt rød dag er like bred som dagen. Holder du over
  feltet, ser du hvilke dager det er, datoene og hvor mange dager.

### Added
- **Ferie og røde dager skraveres inne i bjelkene**, så du ser hvilke saker
  som strekker seg forbi en ferie og må gjøres før den. Vanlige helger
  skraveres ikke; de er i nesten hver bjelke og ville bare blitt støy.
- **Forfalt-bånd.** En forfalt sak koster de neste 3 arbeidsdagene i
  belegget. Et tynt rødt bånd langs bunnen av tidslinjen viser nå de dagene,
  ett bånd per forfalt sak, så tidslinjen og belegget forteller det samme.
- **Du ser hva et drag gjør.** Når du drar en bjelke, viser en brikke over den
  bufferen før og nå («Buffer 0 → 5 dager») og datoene det gir. Popupen sier
  at bjelken kan dras.
- **Bufferen kan endres fra tastaturet:** med en bjelke i fokus flytter
  Alt + ← den én dag tidligere og Alt + → én dag senere.

### Fixed
- **Popupen i tidslinjen holder seg innenfor vinduet.** Holdt du over en
  bjelke, ferie eller rød dag nær høyre kant, gikk popupen utenfor skjermen.
- **Siden følger med når datoen skifter.** Står PatentDesk åpen over natten,
  tegnes siden nå på nytt når en ny dag starter, så «i dag»-linjen i
  tidslinjen, forfalt-markeringen, nedtellingene, belegget og datoen i
  menyen viser riktig dag. Før lå alt én dag etter til noe annet tegnet siden
  på nytt. Det sjekkes hvert minutt og når fanen blir synlig igjen. Står en
  dialog åpen eller du skriver i et felt, venter oppdateringen til du er
  ferdig, så ingenting du holder på med går tapt.

## [4.41.0] - 2026-10-29
«Flere saker» legger ikke inn samme sak to ganger, færre krav krever
bekreftelse, og Statistikk viser viderebehandlinger og avgjørelser.

### Added
- **Saker som finnes fra før, tas bort i «Flere saker».** Har et saksnummer
  du limer inn allerede en sak, vises raden grå med «Finnes · Ny» (eller
  statusen saken har) og er ikke krysset av. Merket lenker til saken. Kryss
  av hvis du vil legge den inn likevel. Samme saksnummer limt inn flere ganger
  tas med bare én gang. Et varsel over lista sier hvor mange det gjelder.
- **Bekreftelse før krav fjernes.** Setter du ned «Antall krav» slik at krav
  med vurdering, mothold, notat eller etikett forsvinner, spør PatentDesk
  først og viser hva som går tapt. «Behold» setter tallet tilbake. Fjerner du
  kravene, kan det angres i noen sekunder. Tomme krav fjernes uten å spørre.
- **Viderebehandlinger og avgjørelser i Statistikk.** Måned-tabellen har
  fått kolonnene Viderebehandlinger og Avgjort. Over tabellen viser
  «Avgjort i [år]» fordelingen på meddelt, avslått og henlagt, og «Alle år»
  viser totalt antall nybehandlinger, viderebehandlinger og avgjørelser.
  Avgjørelser telles på samme måte som saksflyten på Hjem: avsluttede saker
  med utfall.

### Changed
- Tabellen og grafen i Statistikk deler bredden likt, og legger seg under
  hverandre på smale skjermer.

## [4.40.2] - 2026-10-29
Flere rettelser i kravtreet, prognosen, angre og fristforslaget, og litt
opprydding i kode som ikke ble brukt.

### Fixed
- **Kravtreet viser uvurdert oppfinnelseshøyde som uvurdert.** Et krav med
  nyhet ✓ og oppfinnelseshøyde ikke satt fikk rød prikk, som om det var
  avslått.
- **Prognosen i Statistikk teller bare nybehandlinger som gjenstår.** Saker i
  Fristarkiv (søkerens frist), Viderebehandling og saker som ikke er fordelt
  ble regnet med. Prognosen bruker nå fristen med buffer, og forfalte Ny-saker
  regnes med i inneværende måned i stedet for å falle ut.
- **Omlasting på en saksside blir stående på saken.** Adressen ble skrevet om
  til «#sak», så en omlasting sendte deg til Hjem. Det samme gjaldt en åpen
  medlesing.
- **«Angre» tar bare tilbake det handlingen gjorde.** Hele sakslisten ble
  satt tilbake, så det du endret på andre saker mens varselet sto framme,
  forsvant. Stikkord fra avslutningsdialogen angres nå også.
- **Foreslått frist havner ikke i feil måned.** 31. august + 6 måneder ble
  3. mars; nå blir det 28. februar (siste dag i måneden).
- **Import godtar bare gyldig belegg-horisont og produksjonsmål.** Andre
  verdier enn 30, 60 og 90 dager, eller et negativt mål, ble lagret som de var.
- **Forklaringen «Faktisk frist» i tidslinjen følger bufferne.** Den ble
  avgjort én gang ved oppstart; nå vises den når en aktiv sak har buffer.

### Removed
- Den skjulte stikkordskyen i Statistikk, som ble tegnet men aldri vist.
- Tellerne for nybehandlinger, viderebehandlinger og avsluttede saker i
  statistikken. De ble aldri vist, og alt de inneholdt står i hendelsesloggen.
  Eldre eksportfiler med tellerne kan fortsatt importeres.
- Hendelsestypen «Sendt til meddelelse», som ingenting lenger fører.

## [4.40.1] - 2026-10-29
Seks feil som kunne gi feil data i saksflyten, statistikken og belegget er rettet,
og sakssiden husker igjen hvilke faser du har lukket.

### Fixed
- **Statusbytte i «Rediger sak» går gjennom saksflyten.** Byttet du status i
  dialogen, ble den bare overskrevet: overgangen kom ikke i historikken eller
  statistikken, og en sak som ble flyttet til Fristarkiv, beholdt din egen
  frist som om den var søkerens. Nå lagres de andre feltene først, og så
  spørres det om stikkord, utfall og ny frist akkurat som fra statusknappene
  på sakssiden. Avbryter du, står saken i sin gamle status.
- **Endret dato i historikken flytter riktig hendelse i statistikken.** Å endre
  datoen da saken ble sendt til Fristarkiv flyttet ikke nybehandlingen, mens å
  endre datoen da saken ble opprettet gjorde det. Det samme gjaldt
  viderebehandlinger og utførte oppdrag.
- **«Slett all data» sletter alt.** Medlesinger, varighet per sakstype og
  filteret for fristlista ble liggende igjen, og medlesingene ble skrevet
  tilbake til arbeidsfilen. En åpen «Angre» kan heller ikke lenger hente
  sakene tilbake.
- **Saksnotater, endret dato i hendelsesloggen og tilbakestilt sjekkliste
  sikkerhetskopieres.** De ble lagret i nettleseren, men kom ikke med i
  arbeidsfilen og øyeblikksbildene før neste andre endring.
- **Belegget teller riktige dager over overgangen fra sommertid.** Etter
  siste søndag i oktober ble hver dag regnet som dagen før, så helger,
  helligdager og ferie havnet én dag feil. Ukenumrene i tidslinjen hadde
  samme feil.
- **Datoer som ikke finnes, avvises.** 31. februar og 31. april ble godtatt og
  lagret, og regnet som en dag i måneden etter.
- **Lukkede faser på sakssiden huskes etter omstart.** Valget ble lagret, men
  slettet igjen ved neste oppstart av oppryddingen av gamle saksdata.

## [4.40.0] - 2026-10-29
Tidslinjen viser eget arbeid øverst når saker overlapper.

### Changed
- **Ny-saker prioriteres i tidslinjen.** Når bjelker overlapper, ligger Ny-saker
  og oppdrag nå alltid øverst, fulgt av Viderebehandling, med Fristarkiv
  nederst. Innenfor samme status kommer den som starter først, øverst. Saker
  som ikke overlapper noe, kan fortsatt bruke den øverste raden, så tidslinjen
  blir ikke høyere enn nødvendig.

## [4.39.0] - 2026-10-28
Nye saker kan limes rett inn fra saksoversikten, ikke bare fra Excel.

### Added
- **Innliming av saksoversikten med én verdi per linje.** I «Flere saker» kan
  du nå lime inn saker der hver verdi står på sin egen linje: saksnummer,
  sakstype, tittel, fagområde, eventuelle interessenter, frist for
  tilbakemelding, frist for saken og CPC-klasse. Flere saker kan limes inn
  etter hverandre. Frist for saken blir forfallsdato, og fagområdet
  («Maskin», «Skip» …) legges inn som stikkord. Sakstype, interessenter,
  tilbakemeldingsfrist og CPC-klasse hoppes over. Mangler en av de to fristene,
  vises datoen som ugyldig i stedet for at feil frist brukes. Innliming fra
  Excel virker som før.
- **Eget ikon for Windows-snarveien.** `PatentDesk.ico` har samme sekskant-
  ikon som appen. `Lag-PatentDesk-snarvei.ps1` lager en snarvei på
  skrivebordet og i Start-menyen som åpner PatentDesk i eget Edge-vindu uten
  adresselinje og faner, med dette ikonet i stedet for Edge-ikonet. Dataene er
  de samme som når du åpner filen direkte.

- **«+ Legg til saker» på Oversikt.** Hovedsiden har fått en egen knapp som
  åpner «Flere saker», så du slipper å gå via en saksliste.

### Changed
- **«Flere saker» er standard i «Legg til».** Fanen ligger nå først og er
  valgt når dialogen åpnes, med markøren i innlimingsfeltet. Knappen på
  sakslistene heter «+ Legg til saker». Fra Fristarkiv, Viderebehandling og
  Oppdrag åpnes fortsatt «Én sak», siden «Flere saker» alltid legger inn Ny
  søknader og oppdrag legges inn ett og ett. Knappen der heter fortsatt
  «+ Legg til sak». Redigering åpner som før.
- **Nye saker er «Ikke fordelt ennå» som standard.** Haken er satt når du
  legger til en ny sak, både én og én og under «Flere saker». Fjern haken hvis
  saken allerede er fordelt til deg. Når du redigerer en sak, beholder den sin
  egen verdi.

## [4.38.0] - 2026-10-27
Sakslisten og tidslinjen henger nå sammen: pek på en sak i listen, så ser du
hvor den ligger i arbeidsplanen.

### Added
- **Markering mellom listen og tidslinjen.** Når du holder pekeren over en sak
  i Frister-listen på Hjem eller i kortlisten på sakssidene, får sakens bjelke
  i tidslinjen en ring og de andre bjelkene dempes. Det virker også motsatt
  vei: pek på en bjelke, så markeres raden. Tastaturfokus gjør det samme.
- **Pil i kanten for saker utenfor utsnittet.** Ligger bjelken utenfor det du
  ser av tidslinjen, vises saksnummeret med en pil i kanten den ligger mot.
  Tidslinjen flytter seg ikke.

## [4.37.0] - 2026-10-26
Tidslinjen viser nå det som haster: saker som nylig har forfalt er synlige når
den åpnes, og forhåndsvisningen i «Legg til sak» viser igjen arbeidsplanen
fram i tid. Fristbufferen trekker fra riktig antall dager.

### Added
- **Tidslinjen husker visningen.** Horisont (3 mnd / 6 mnd / 1 år), måned
  eller uke og sakstypene du har valgt på Hjem er som du forlot dem neste gang
  appen åpnes. Det samme gjelder horisont og akse i forhåndsvisningen i «Legg
  til sak». Sakstypene i sakslisten følger fortsatt siden du står på.
- **Forfalt-pinnen følger synsfeltet.** Den røde pinnen i venstre kant teller
  forfalte saker som ligger utenfor bildet, står fast mens du scroller og
  scroller tilbake til dem når du klikker på den.
- **Tastatur.** Bjelkene i tidslinjen kan nås med Tab, viser popupen når de
  har fokus og åpnes med Enter eller mellomrom.
- **Berøring.** Bufferen kan nå dras også på berøringsskjerm og med penn.
- **Popupen viser den bufrede fristen** i tillegg til den faktiske, så
  nedtellingen ikke ser ut til å stride mot datoen foran den.

### Changed
- **Forfalte saker vises når tidslinjen åpnes.** Har en sak forfalt de siste
  14 dagene, starter utsnittet litt før i dag så bjelken synes. Eldre forfalte
  saker telles i forfalt-pinnen.
- **Smale bjelker viser de siste sifrene** i saksnummeret («…1005») i stedet
  for «20…», og ingenting når ikke engang det får plass.
- Ferie som allerede er over vises nå også i tidslinjens fortid.
- Nye saker i forhåndsvisningen tegnes med samme arbeidsvindu og
  frist-tidspunkt som de lagrede, og dekker alle radene.
- Toppen av tidslinjen brytes over flere linjer på smale skjermer.

### Fixed
- **Fristbufferen trakk fra én dag for mye** i norsk tid. Det påvirket
  effektiv frist overalt i appen, også belegg og ferievarsel.
- **Forhåndsvisningen i «Legg til sak» var tom** — den sto fast et halvt år
  tilbake i tid.
- Et klikk på en bjelke i forhåndsvisningen lukket dialogen og kastet det du
  hadde skrevet inn.
- Månedsnavn og ukenumre havnet inne blant bjelkene når tidslinjen hadde flere
  rader; de står nå alltid under.
- «i dag»-etiketten over tidslinjen ble klippet bort.
- Bjelken hoppet en dag når du slapp den etter å ha dratt bufferen, og linjen
  til den faktiske fristen ble tegnet dobbelt mens du dro. Bufferen kan heller
  ikke lenger dras forbi 90 dager.
- Skjulingen av «dagens oppsummering» fulgte UTC-datoen og kunne gjelde feil
  dag rett etter midnatt.

## [4.36.0] - 2026-10-26
Menyen i Innstillinger har nå tre hovedseksjoner i stedet for elleve. Når du
velger en hovedseksjon, vises alle underseksjonene i den samtidig.

### Changed
- **Tre hovedseksjoner i menyen.** Arbeidsmengde viser Produksjon, Standard
  per sakstype og Ferieperioder. Saksbehandling viser Medlesere, Saksmappe og
  sjekkliste og CPC-database. Data viser Sikkerhetskopiering, Eksport og
  import, Faresone og Om. På smale skjermer er menyen tre faner øverst.
- **«Om» ligger nå nederst under Data.** Det egne menypunktet «Appen» er
  fjernet.
- **Saksmappe og Sjekkliste-mal er slått sammen** til underseksjonen
  «Saksmappe og sjekkliste».
- Hadde du en underseksjon åpen sist, åpnes nå hovedseksjonen den hører til.

## [4.35.0] - 2026-10-26
Innstillinger har fått en meny til venstre, og siden viser én seksjon om
gangen. Du slipper å bla gjennom en lang side for å finne det du skal endre.

### Changed
- **Meny i Innstillinger.** Seksjonene er samlet i fire grupper i en meny til
  venstre: Arbeidsmengde, Saksbehandling, Data og Appen. Klikk på en seksjon
  for å vise den. Menyen står stille, så siden hopper ikke når du bytter.
  Piltastene flytter mellom seksjonene. Appen husker hvilken seksjon du sist
  hadde åpen. På smale skjermer ligger menyen som en rad øverst.
- **Ny inndeling.** «Arbeidsflyt» er delt i Ferieperioder, Sjekkliste-mal og
  Saksmappe. CPC-databasen har fått sin egen seksjon. Eksport og import ligger
  nå for seg, adskilt fra Sikkerhetskopiering.

### Removed
- **«Vis/Skjul» i Ferieperioder.** Ferieperiodene har nå sin egen seksjon, så
  lista vises alltid, og knappen for å skjule den er fjernet.

## [4.34.0] - 2026-10-26
Du kan nå føre inn medlesing i ettertid på alle saker, også avsluttede og
saker i Fristarkiv.

### Added
- **Medlesing i «Rediger sak».** Når du redigerer en søknad, kan du velge
  medleser og dato, uansett status. Hver sak har én medlesing. Har saken vært
  sendt til medlesing før, vises den medlesingen, og du kan rette den. Velger
  du «— Ingen —», fjernes den. Medlesinger du fører inn her teller med i
  statistikken over medlesere. De gir ikke «Hos <navn>», fordi saken allerede
  er lest, og de endrer verken belegg eller frist.
- **Ny medleser rett fra dialogen.** Velg «+ Ny medleser…» og skriv navnet.
  Navnet legges samtidig til medleserlista i Innstillinger. Inaktive medlesere
  kan også velges.
- **Medlesing på sakssiden.** Saksinformasjonen viser hvem som leste saken og
  når.

### Fixed
- **En avsluttet sak ble gjenåpnet som Ny når du lagret «Rediger sak».**
  Avsluttet har ingen statusknapp i dialogen, og uten valgt knapp ble saken
  lagret som Ny, og utfallet ble borte. Saken beholder nå status og utfall.
  Valget «Ikke fordelt ennå» og bufferfeltet vises heller ikke lenger for
  avsluttede saker.

## [4.33.0] - 2026-10-26
Du kan nå markere at en av dine saker er sendt til medlesing, og hvem som
leser den. Appen foreslår en medleser slik at du fordeler sakene, og
statistikken viser hvor mange saker hver medleser har lest.

### Added
- **Hos medleser.** Ny sak og Viderebehandling har et nytt valg i ⋯-menyen:
  «Send til medlesing…». Der velger du medleser og dato. Mens saken er ute,
  står «Hos <navn>» ved saken i listene. Sakssiden og Oversikt viser en linje
  med medleser, dato og antall dager siden saken ble sendt, med knappen
  «Tilbake ✓». «Endre medlesing…» retter medleser eller dato. Belegget og
  fristen er uendret, fordi saken fortsatt er ditt arbeid. Markeringen lukkes
  av seg selv når saken går til Fristarkiv, avsluttes eller slettes. Angrer
  du, kommer den tilbake.
- **Medleserliste i Innstillinger.** Legg inn kollegene som kan medlese, og
  sett dem inaktive når de ikke skal foreslås, for eksempel i en permisjon.
- **Forslag til medleser.** Dialogen foreslår den aktive medleseren med færrest
  medlesinger de siste 12 månedene. Står flere likt, foreslås den det er
  lengst siden du brukte. Du kan alltid velge en annen.
- **Medlesere i Statistikk.** En tabell viser antall medlesinger per medleser
  de siste 12 månedene og totalt, og når hver medleser sist ble brukt.
  Utsendingene lagres i en egen logg, så statistikken blir stående selv om
  saken eller medleseren slettes. Medleserlista og loggen følger med i
  eksport og import.

## [4.32.0] - 2026-10-26
Motholdene har fått en lenke til Espacenet og egne datoer. Ut fra datoene
foreslår appen P- og E-flagg, og saken har fått et felt for prioritetsdato.

### Added
- **Espacenet-lenke på motholdene.** Et ↗-ikon rett etter publikasjonsnummeret
  åpner dokumentet i Espacenet i en ny fane. Nummeret ryddes først, så
  «WO 2020/123456 A1» søkes opp som `WO2020123456A1`. Ikonet er grått og gjør
  ingenting når feltet er tomt. Appen gjør selv ingen nettverkskall; dette er
  bare en vanlig lenke.
- **Prioritetsdato på saken.** «Rediger sak» har fått et valgfritt felt for
  tidligste prioritetsdato, og datoen vises i saksopplysningene. En
  prioritetsdato etter innleveringsdatoen avvises.
- **Datoer på motholdene.** Under hvert mothold kan du føre inn når det ble
  publisert, og motholdets egen prioritets- eller inngivelsesdato. En ugyldig
  dato lagres ikke, og feltet markeres rødt.
- **Forslag til P og E.** Når datoene er fylt ut, får P- eller E-knappen
  stiplet kant hvis flagget passer. Verktøytipset forklarer hvorfor, og et klikk
  godtar forslaget. Flaggene settes aldri av seg selv.
  - P foreslås når motholdet er publisert på eller etter søknadens
    prioritetsdato, men før innleveringsdatoen.
  - E foreslås når motholdet har eldre dato enn søknaden (prioritet, ellers
    innleveringsdato) og er publisert på eller etter innleveringsdatoen.

## [4.31.0] - 2026-10-26
Du kan nå legge inn saker du har meldt deg på, men ikke fått fordelt ennå.
De vises nedtonet overalt og teller ikke som ditt arbeid før du bekrefter at
du har fått dem.

### Added
- **«Ikke fordelt ennå».** Kryss av i «Legg til sak» (eller «Rediger sak») når
  du har meldt deg på en sak og venter på svar. Gjelder bare Ny søknader.
  Under «Flere saker» kan du krysse av for alle sakene du limer inn.
- **Nedtonet visning.** Sakene vises grå og kursiv med merkelappen «Ikke
  fordelt» i sakslistene og fristlista på Oversikt. På tidslinjen er bjelken
  grå og skravert, og hover-boksen sier «ikke fordelt ennå».
- **Bekreft eller avvis.** På sakssiden står det en linje over fristen med
  «Bekreft fordelt» og «Fikk den ikke». De samme valgene finnes i ⋯-menyene,
  sammen med «Marker som ikke fordelt» for vanlige Ny søknader. «Fikk den
  ikke» sletter saken, og den kan angres fra varselet.
- **Påminnelse.** Under Innstillinger → Produksjon velger du hvor mange dager
  en sak kan vente før den merkes (standard 14, 0 = av). Merkelappen blir da
  rav og viser antall dager, og sakssiden spør om du har fått svar.
- **Mulig belegg.** Belegg-linjen på Oversikt viser hvor mye de ikke-fordelte
  sakene ville lagt til, for eksempel «+9 % hvis du får de ikke-fordelte».
- Påminnelsen og markeringen på sakene følger med i eksporten og arbeidsfilen.

### Changed
- **Ikke-fordelte saker holdes utenfor tellingene.** De teller ikke i
  belegget, forfalt-kortet, fristvarselet, tallet ved «Nye saker» i menyen
  eller «1. brev» i saksflyten. Antallet vises i stedet for seg, for eksempel
  «3 saker · 2 ikke fordelt».
- **Ferievarselet er dempet** for saker som ikke er fordelt, fordi
  kollisjonen bare gjelder hvis du får saken.
- **En sak som ikke er fordelt, kan ikke markeres som pågående.**
- **Markeringen forsvinner av seg selv** når saken bytter status, for
  eksempel til Fristarkiv. Da er saken din.

## [4.30.0] - 2026-10-21
Fristbufferen kan nå settes per sakstype, i samme tabell som varigheten. En
sak sin egen buffer gjelder bare fristen den ble satt for. Notatene på sakene
vises nå i oversiktene.

### Added
- **Notater i sakslistene og fristlista.** Feltet «Notater» på sakssiden, det
  som er merket «Synlig i oversikten», vises nå på en egen linje under
  tittelen i Alle saker, Nye saker, Viderebehandling, Fristarkiv, Oppdrag og
  fristlista på Oversikt. Linjen kuttes med «…», og hele notatet vises når du
  holder musen over. Notatet står også i hover-boksen på tidslinjen. Saker
  uten notat ser ut som før.
- **Buffer per sakstype.** «Standard varighet» i Innstillinger er nå en tabell,
  «Standard per sakstype», med én kolonne for varighet og én for buffer. Ny og
  Viderebehandling kan få hver sin buffer. Oppdrag og Fristarkiv har ingen
  buffer: oppdrag bruker alltid faktisk frist, og i Fristarkiv er fristen
  søkerens. På smal skjerm vises hver sakstype som et lite kort.

### Changed
- **Den globale fristbufferen er erstattet** av bufferne i tabellen. Ved
  oppgradering kopieres den gamle verdien til både Ny og Viderebehandling, så
  ingen frister flytter seg. Eksportfiler fra tidligere versjoner importeres
  på samme måte.
- **Egen buffer fjernes når saken bytter status.** Bufferen gjaldt fristen den
  ble satt for, og når statusen endres er den fristen behandlet. Saken får da
  standardbufferen for den nye typen. Bytter du status i «Rediger sak», tømmes
  bufferfeltet; skriver du inn en ny verdi i samme lagring, beholdes den. Angre
  gir den gamle bufferen tilbake.
- **«Rediger sak»** viser standardbufferen for valgt type i bufferfeltet, og
  feltet er skjult for Fristarkiv, der buffer ikke gjelder.
- **Sakssiden** viser om bufferen er sakens egen eller standarden for typen,
  for eksempel «2 dager · standard».

### Fixed
- **Buffer satt ved opprettelse ble ikke lagret.** Fylte du inn buffer i
  «Legg til sak», forsvant den. Nå lagres den.
- **Teksten under fristen på sakssiden** kunne vise «Globalt dagers buffer
  trukket fra». Nå står antall dager.

## [4.29.0] - 2026-10-21
Hvor lenge en sak regnes som arbeid kan nå stilles inn per sakstype, og
Viderebehandling skiller seg tydelig fra nye saker i sakslistene.

### Added
- **Standard varighet i Innstillinger.** En ny seksjon lar deg endre hvor
  mange dager en sak legger beslag på før fristen: Ny (14 dager som før),
  Viderebehandling og oppdrag uten egen varighet. Verdiene gjelder både
  tidslinjen, belegget og ferievarselet, og de følger med i eksport og import.
  «Tilbakestill til standard» setter alle tilbake.
- **Innleveringsdato kan registreres.** Feltet finnes nå i «Legg til sak» og
  «Rediger sak». Tidligere viste sakssiden datoen, men den kunne ikke legges
  inn noe sted.

### Changed
- **Viderebehandling er lett å skille fra nye saker i forløpssporet.** Steget
  heter nå «Viderebehandling» i stedet for «2. brev» og er lilla, samme farge
  som Viderebehandling ellers i appen. «1. brev» på nye saker er fortsatt blått.
  Fra tredje runde står det «Viderebeh. · 3» osv. i oransje, som før. Det
  samme gjelder minisporet i fristlista på Oversikt.
- **Viderebehandling regnes som 3 dagers arbeid**, ikke 14. Å behandle
  søkerens svar er en kortere jobb enn en førstegangsbehandling. Det gir
  kortere bjelker på tidslinjen og lavere belegg.
- **Oppdrag uten varighet følger innstillingen.** Lar du varighetsfeltet stå
  tomt, gjelder standardverdien fra Innstillinger. Før ble 2 dager lagret på
  oppdraget for godt.

### Fixed
- **Tidslinjen og ferievarselet er enige om oppdrag.** Et oppdrag på 1 dag ble
  tegnet som 2 dager, og et oppdrag uten varighet ble tegnet som 2 dager, men
  sjekket mot ferie som 1 dag.
- **Belegget teller nøyaktig arbeidsvinduet.** Hver sak ble regnet én dag for
  lenge (15 dager for et vindu på 14). Belegget blir derfor litt lavere enn
  før.

## [4.28.0] - 2026-10-20
Du kan nå markere saken du holder på med som «pågående», så du husker hvor
du var. Markeringen er bare en påminnelse. Den er ikke en status, og den
påvirker verken belegg eller frister.

### Added
- **Marker en sak som pågående.** Bruk knappen «Marker som pågående» i hodet
  på sakssiden, eller valget i ⋯-menyen på sakslistene og fristlista på
  Oversikt. Bare én sak kan være pågående om gangen. Markerer du en annen,
  flyttes markeringen dit. Saker i Ny og Viderebehandling og aktive oppdrag
  kan markeres. Saker i Fristarkiv kan ikke, fordi brevet er sendt og fristen
  er søkerens.
- **Pågående sak i navigasjonen.** Øverst i sidemenyen står saksnummer og
  tittel. Ett klikk åpner saken, og × fjerner markeringen. Er menyen skjult,
  vises bare en prikk, og saken står i verktøytipset sammen med datoen den
  ble markert.
- **Markering i lister og tidslinjer.** Saken får en stripe i aksentfargen og
  merkelappen «Pågår» i sakslistene og fristlista. På tidslinjen beholder
  bjelken fargen for sakstypen, men får en ring og en prikk foran
  saksnummeret. Rekkefølgen i listene endres ikke.
- **Markeringen fjernes av seg selv** når saken sendes til Fristarkiv, blir
  avsluttet eller slettes. Angrer du handlingen, kommer markeringen tilbake,
  med mindre du har markert en annen sak i mellomtiden.
- **Markeringen følger med i eksporten.** Den er dermed også med i
  arbeidsfilen og hentes inn igjen ved «Erstatt alt». Eldre eksportfiler uten
  markeringen endrer ingenting.

## [4.27.0] - 2026-10-19
Oversikt har nå én samlet fristliste, og du velger selv hva den skal vise.

### Added
- **Filter på fristlista.** «Filter ▾» ved siden av overskriften åpner et
  lite rutenett der du krysser av forfalte og kommende frister for hver type
  for seg: førstesøknader (Ny), viderebehandlinger, svarfrister i Fristarkiv
  og oppdrag. Du kan også begrense de kommende til 14, 30, 60 eller 90 dager.
  Forfalte frister vises uansett denne grensen. Endringene gjelder med én
  gang og blir husket. De følger også med i eksporten og arbeidsfilen.
  «Tilbakestill» gir standardvalget: alt unntatt svarfrister, uten
  tidsgrense.
- **Linjen «Viser: …»** under overskriften sier hva lista tar med, så du ikke
  glemmer at noe er filtrert bort.

### Changed
- **«Kommende frister» og «Viderebehandlinger over frist» er slått sammen**
  til én liste, «Frister», sortert etter dato med de eldste forfalte øverst.
  Forfalte står i rødt som før. Lista har ikke lenger tak på 8 og 3 rader,
  og forfalte førstesøknader forsvinner ikke etter 30 dager. Kommende
  viderebehandlinger vises nå også.
- **Svarfrister i lista** beholder den stiplede, nøytrale stilen fordi
  fristen er søkerens. Er den passert, står teksten i rødt. Svarfristene
  påvirker fortsatt ikke belegg eller fristvarsel.

## [4.26.0] - 2026-10-19
Sjekklisten ligger nå i fasen den hører til, i stedet for samlet under
Gransking. «Rapport»-punktene står rett under granskingsrapporten,
forberedelsespunktene sammen med saksopplysningene. Kravetiketten er
synlig uten å måtte lete etter den.

### Changed
- **Sjekklisten er fordelt på fasene.** Sjekklisten var delt i Forberedelse,
  Gransking og Rapport — de samme stegene som sakssiden deler seg inn i som
  A, B og C — men hele listen lå inni fase B. «Rapport»-punktene sto dermed
  en fase unna rapporten de gjelder, og forberedelsespunktene en fase unna
  saksopplysningene. Hver gruppe ligger nå i sin egen fase. Har du endret
  sjekkliste-malen og gitt gruppene andre navn, samles de der hele listen lå
  før, nederst i Gransking — ingen punkter forsvinner, og malen redigeres som
  før. Avkryssingene dine er uendret.
- **Fase B heter nå «Klasser og søk».** Den beskrev seg selv som
  «Klassifisering og fremdrift», men fremdriften er ikke lenger dens alene.

### Fixed
- **Kravetiketten var usynlig til du hovret over raden.** Feltet var helt
  gjennomsiktig og dukket bare opp når musepekeren var over kravet, så det
  gikk ikke an å se at det fantes — og med tastatur fikk du det aldri å se.
  Plassholderen er nå alltid synlig, dempet og med en stiplet strek som viser
  at den kan fylles ut. Den kan også nås med tabulator og åpnes med Enter
  eller mellomrom.
- **«Lagret 12:34» ble stående for alltid.** Indikatoren ble tent ved hver
  lagring, men slukket aldri, så den viste etter hvert et klokkeslett som
  ikke sa noe om det du nettopp hadde gjort. Den toner nå ut etter noen
  sekunder, og tennes på nytt ved neste lagring.
- **Skjermleser leste ikke opp etiketter som var fylt ut.** Etikettens navn
  overstyrte verdien, så «fremgangsmåte» ble aldri lest opp. Verdien er nå
  med i navnet.

## [4.25.1] - 2026-10-19
Opprydding etter omleggingen av sakssiden: tekst du skriver blir ikke
lenger borte når du forlater siden, tastatursnarveiene i kravtabellen
gjelder bare når du faktisk står i tabellen, og søkerens frist regnes i
kalenderdager slik den faktisk løper.

### Fixed
- **Tekst forsvant ved navigering bort.** Kravnotat, motholdreferanse,
  antall krav og kravetikett ble bare lagret når feltet mistet fokus.
  Trykket du på en annen side, lukket fanen eller byttet vindu mens
  markøren sto i feltet, var teksten tapt. Feltene lagres nå løpende
  mens du skriver, og eventuelle ulagrede endringer skrives ned før
  siden forlates.
- **Tastatursnarveiene i kravtabellen tok over tastaturet.** Så lenge en
  kravrad var markert, fanget `1`–`3`, `y`, `n` og `?` tastetrykkene
  dine selv om fokus sto et helt annet sted på siden. Snarveiene virker
  nå bare når fokus er inne i kravtabellen, så `?` åpner igjen
  snarveisoversikten ellers på sakssiden.
- **Søkerens frist ble regnet i arbeidsdager.** I Fristarkiv er fristen
  søkerens, og den løper i kalenderdager. Nedtellingen viser nå «133
  dager igjen» der den før viste et arbeidsdagstall som ikke svarte til
  noen faktisk frist. Din egen frist i Ny og Viderebehandling regnes
  fortsatt i arbeidsdager.
- **Seksjonsankrene fulgte ikke rulling.** Lenkene øverst på sakssiden
  markerte bare den seksjonen du sist klikket på. De følger nå hvilken
  seksjon du faktisk ser.
- **Skjermleser i kravtabellen.** Feltene for avhengighet, notat og
  etikett hadde ingen tilgjengelig navn, og ble lest opp uten å si
  hvilket krav de hørte til.

### Removed
- Ubrukt CSS fra omleggingen av sakssiden.

## [4.25.0] - 2026-10-19
Eksporten, og dermed arbeidsfilen og de daglige kopiene, tar nå med alt du har
lagt inn selv. Blir nettleseren tømt, får du tilbake hele oppsettet, ikke bare
sakene.

### Added
- **Navn, sjekkliste-mal og fristbuffer følger med i eksporten.** De hentes
  inn igjen når du laster inn en eksportfil, et øyeblikksbilde eller
  arbeidsfilen med «Erstatt alt». Har du ikke endret sjekkliste-malen, lagres
  den som «standardmal», slik at du fortsatt får forbedringer i standardmalen
  i nye versjoner. Eldre eksportfiler uten disse feltene endrer ingenting.
- **Ingen velkomstdialog etter gjenoppretting.** Når navnet ditt kommer
  tilbake fra arbeidsfilen etter at nettleseren er tømt, lukkes
  velkomstdialogen av seg selv.

### Fixed
- **Medlesingene var ikke med i eksporten.** Dermed var de heller ikke med i
  arbeidsfilen, de daglige kopiene eller øyeblikksbildene, og de ville gått
  tapt hvis nettleserdata ble slettet. Nå er de med og hentes inn igjen ved
  «Erstatt alt». «Flett» rører dem fortsatt ikke, på samme måte som andre
  data enn sakene.

## [4.24.0] - 2026-10-19
Sakene vises nå som et forløpsspor med fire faste steg, og Oversikt viser
hvor mange saker som står på hvert av dem. Du ser med ett blikk hvor langt
saken er kommet og hvor mange runder den har gått, uten statusmerker og
knapper i hver rad.

### Added
- **Forløpsspor på alle sakslister.** Hver sak har fire piler: Formalia →
  1. brev → Svar → Avgjørelse. Søk og første realitetsbrev er ett steg, og
  alle svarrunder deler det tredje: «Venter på svar» mens søkeren har fristen,
  «2. brev» når svaret skal behandles, og «3. brev» og oppover i rav som et
  varsel om at saken trekker ut. Runden regnes ut fra sakens historikk.
- **Utfall når en sak avsluttes.** Avslutningsdialogen spør nå om saken ble
  meddelt, avslått eller henlagt, og utfallet vises i siste pil. Utfallet kan
  endres senere fra ⋯-menyen, eller ved å trykke «Avsluttet» på sakssiden.
  Saker som ble avsluttet før denne versjonen står uten utfall og vises
  nøytralt som «Avsluttet».
- **Saksflyt på Oversikt.** Kortene «Nye saker» og «Fristarkiv» er erstattet
  av fire pilkort: 1. brev, Venter på svar, Svarrunder og Avgjort i år.
  Viderebehandling har nå et eget tall, med et varsel når saker er i tredje
  runde eller senere. «Avgjort» teller kalenderåret, fordelt på meddelt,
  avslått og henlagt.

### Changed
- **Ryddigere saksrader.** Hver rad viser nå frist, saksnummer, tittel og
  sporet. Notater vises ikke i lista lenger, men de er fortsatt søkbare.
  Ferieoverlapp står i verktøytipset på fristen. Handlingsknappen («Marker som
  fullført», «Registrer svar …») har flyttet inn i ⋯-menyen, og fungerer nå
  også fra «Alle saker».
- **Søkerens frist ser annerledes ut.** I Fristarkiv er fristen stiplet og
  nøytral, uansett hvor nær den er. Den er søkerens svarfrist, ikke din.
- **Kommende frister** på Oversikt viser et lite spor med steget saken står på,
  i stedet for statusmerket.
- Datamodellen er løftet til schema-versjon 7 (feltet `outcome`).

## [4.23.0] - 2026-10-14
Dataene dine kan nå leve i en fil du selv kontrollerer, ikke bare i nettleseren.
Blir nettleserdata slettet, henter PatentDesk sakene tilbake av seg selv.

### Added
- **Arbeidsfil i datamappen.** Når du har valgt en mappe under Innstillinger →
  Sikkerhetskopiering (Chrome/Edge), skrives alle data til
  `patentdesk-data.json` et par sekunder etter hver endring. Filen leses når
  PatentDesk starter. Er nettleseren tom, for eksempel etter opprydding av
  nettleserdata eller en ny profil, hentes sakene inn igjen automatisk.
  Nettleseren er fortsatt arbeidskopien mens appen er åpen, så alt går like
  raskt som før. Arbeidsfilen skrives også når automatisk sikkerhetskopi er
  slått av.
- **Dialog når arbeidsfilen og nettleseren er uenige.** Er arbeidsfilen endret
  siden PatentDesk sist skrev den, får du se når hver versjon sist ble lagret,
  hvor mange saker hver har og hvor mange som er ulike, og velger selv hvilken
  som gjelder. Den du velger bort, lagres som et øyeblikksbilde og kan hentes
  tilbake. Arbeidsfilen skrives ikke før du har valgt.
- **Melding når datamappen ikke er tilkoblet.** Chrome krever et klikk for å
  gi tilgang til mappen igjen etter omstart. En melding øverst med «Gi
  tilgang» blir stående til du har gjort det eller valgt «Senere». Endringer
  du gjør i mellomtiden, skrives til filen når tilgangen er på plass.

### Changed
- **Daglige kopier er faste punkter.** Dagens kopi ble før skrevet over ved hver
  endring og ble dermed lik arbeidsfilen. Nå tas den én gang per dag, rett før
  dagens første endring, og endres ikke etterpå. Kopiene havner i undermappen
  `backup/`, og de 30 nyeste beholdes. Eldre daglige filer som ligger direkte i
  mappen, røres ikke.
- **«Sikkerhetskopimappe» heter nå «Datamappe»** og står øverst blant
  sikkerhetsinnstillingene. Den viser når arbeidsfilen sist ble lagret og når
  siste daglige kopi ble tatt.

## [4.22.0] - 2026-09-16
Siste etappe i oppryddingen av saksvisningen. Kravtabellen kan nå betjenes uten
mus, og de små tingene som irriterte er borte.

### Added
- **Tastaturnavigasjon i kravtabellen.** Dette er tabellen du går gjennom tjue
  ganger på rad, så nå slipper du å flytte hånden til musa mellom hvert krav.
  Tabb inn i tabellen eller klikk en ja/nei-knapp, så eier tabellen tastene:
  <kbd>J</kbd> og <kbd>K</kbd> flytter mellom krav, <kbd>1</kbd> <kbd>2</kbd>
  <kbd>3</kbd> velger nyhet, oppfinnelseshøyde eller formelle feil, og
  <kbd>Y</kbd> <kbd>N</kbd> <kbd>?</kbd> setter verdien. Mellomrom veksler.
  <kbd>Esc</kbd> forlater tabellen, og da gjelder de vanlige snarveiene igjen.
  Det aktive kravet og den aktive kolonnen er markert mens du holder på.
  Snarveiene står i oversikten du får med <kbd>?</kbd>.
- **Lagret-indikator.** Alt har alltid blitt lagret umiddelbart, men ingenting
  sa det. En diskré «Lagret 14:32» i topplinja bekrefter at det skjedde.

### Changed
- **Tomtilstandene er blitt handlinger.** «Ingen klasser lagt til» og «Ingen
  mothold lagt til» var konstateringer du ikke kunne gjøre noe med. Nå er de
  knapper som fører rett til det de beskriver.
- **Sjekklista fyller bredden.** Den sto alltid i tre kolonner uansett hvor
  mange faser malen har, noe som ga ujevn underkant og unødig tomrom. Kolonnene
  tilpasser seg nå både antall faser og skjermbredden.


## [4.21.0] - 2026-09-16
Denne versjonen rydder under overflaten. Det eneste du ser rett på er at
ikonene er blitt like, og at CPC-radene ikke lenger ser ødelagte ut uten
CPC-databasen. Det du derimot merker, er at kravtabellen ikke lenger rykker
til under fingrene.

### Fixed
- **Kravtabellen tok fokus fra deg.** Hvert klikk på en ja/nei-knapp bygget hele
  tabellkroppen på nytt, så et notatfelt du holdt på i mistet både fokus og
  markørposisjon. Nå tegnes bare kravet du endret — og de kravene som arver fra
  det. Står markøren i et felt, blir den stående der den var. Ved 60–80 krav er
  forskjellen godt merkbar.
- **CPC-radene manglet en kolonne uten CPC-databasen.** Beskrivelsen ble bare
  skrevet ut når den fantes, så slettekrysset gled inn i dens plass i stedet for
  å stå ytterst. Kolonnen er nå alltid der, og sier «beskrivelse ikke
  tilgjengelig» når databasen ikke er lastet — så det er tydelig at det er
  databasen som mangler, ikke noe ved klassen. «Last inn»-knappen står i samme
  seksjonshode.

### Changed
- **Ett ikonspråk.** Saksvisningen blandet SVG-ikoner og fargeemoji, ofte i
  samme knapperad. Emojiene ble tegnet av systemfonten, så de så forskjellige ut
  på Windows, Mac og Linux og tok ikke farge fra knappen de satt i. Kopier,
  rediger, fjern, åpne-mappe og legg-til er nå tegnede ikoner i samme stil som
  resten. ✓ og ✗ i kravtabellen er verdier og ikke ikoner, og står som før; det
  samme gjør filtype-ikonene i dokumentlista, der fargen skiller filtyper.
- **Hierarki-tooltipen på CPC-klasser kan nås fra tastaturet.** Den kom bare på
  museblikk. Nå vises den straks du tabber inn i raden, og lukkes med Escape.
  Ingen nye tabbstopp er lagt til.
- Fargene i kravtabellen, resultatsammendraget og motholdradene er samlet som
  navngitte verdier ett sted i stedet for å ligge hardkodet på hvert brukssted.
  Ingenting ser annerledes ut; det gjør bare fremtidige justeringer til én
  endring i stedet for tolv. Samtidig er to regler som overskrev hverandre
  ryddet bort.


## [4.20.0] - 2026-09-16
Saksvisningen er bygget om. Sju likeverdige seksjoner på rad er blitt tre faser
som følger arbeidsflyten, fristen sier nå hvem den tilhører, og saken har fått
en «Marker som fullført»-knapp der arbeidet faktisk gjøres.

### Added
- **«Marker som fullført» på sakssiden.** Handlingen fantes bare i sakslista, så
  du måtte gå tilbake og finne saken igjen for å avslutte noe du nettopp var
  ferdig med. Knappen står nå øverst til høyre på saken, og speiles i
  sticky-baren når du har scrollet ned — for det er nederst i kravtabellen du
  blir ferdig, ikke øverst. Teksten følger statusen: «Marker som fullført» på en
  ny sak, «Registrer svar …» i Fristarkiv, «Merk som utført» på et oppdrag, og
  ingen knapp på en avsluttet sak. Den kjører nøyaktig samme flyt som fra
  lista — bekreftelse, stikkord og fristdialog.
- **Dokumenter i sticky-baren.** Dokumentmappen brukes gjennom hele arbeidet, og
  er nå tilgjengelig uten å måtte scrolle til toppen.
- **Fristblokk som sier hvem fristen tilhører.** Fristen sto tre steder — øverst
  til høyre, som «Forfallsdato» og som «Buffer» — uten å si hvem den gjaldt. Nå
  er det én blokk, merket «Din frist» på en sak du skal behandle og «Søkers
  frist» i Fristarkiv, med en linje som forklarer forskjellen. Søkerens frist
  farges ikke lenger som en hastesak, for den er ikke ditt etterslep.
- **Seksjonsankere** i sticky-baren, så du kan hoppe mellom de tre fasene.

### Changed
- **Tre faser i stedet for sju sidestilte seksjoner.** Saken (frist, status,
  metadata, notater) → Gransking (klassifisering, sjekkliste) → Vurdering (krav,
  mothold, rapport). Hver fase er en egen flate med seksjonene som hvite kort
  inni, og hver fase kan slås sammen. Valget huskes på tvers av saker, så
  kollapser du «Saken» én gang, er den lukket neste gang også.
- **Mothold og granskingsrapport er slått sammen til én seksjon.** De to listet
  de samme dokumentene rett etter hverandre. Nå bærer hver motholdrad sin egen
  utledede kategori og kravnumre — `X 1–2  A 4–6` — rett ved siden av
  publikasjonsnummeret. «Kopier rapport» gir nøyaktig samme tekst som før.
- **Tittelfeltet på mothold er fjernet.** Publikasjonsnummeret er det som
  brukes. Titler som allerede var skrevet, blir ikke borte: der referansefeltet
  var tomt, flyttes tittelen dit ved oppgradering.
- **Advarselen om uvurderte krav** har flyttet fra en fotnote under rapporten
  opp i seksjonshodet, der den er til å få øye på.
- **Saksopplysningene er blitt lesefelt.** Saksnummer, tittel, innleveringsdato
  og buffer så ut som skjemafelt, men kunne bare endres via ⋯-menyen. De vises
  nå som ren tekst, med en synlig «Rediger sak»-knapp i seksjonshodet.
- **«Antall krav» er flyttet** til Kravsvurdering-seksjonen, der tabellen det
  styrer faktisk står.
- **Notatfeltene** står nå side ved side med merkene «Synlig i oversikten» og
  «Kun her», i stedet for å forklare forskjellen i en parentes.
- **Sammendraget vises først når saken har krav.** På en fersk sak var det bare
  `0 / 0` og fire kolonner med streker.

### Fixed
- Saksvisningen tålte ikke smale vinduer: kravtabellen og kravtreet lå side om
  side uten brytepunkt, og resultatkolonnene sprengte bredden. Kravtreet legger
  seg nå under tabellen, kolonnene brytes, og sticky-baren viker status —
  først resultatbadgene, så fremdriften, så ankerne — mens saksnummeret og de
  to knappene blir stående.
- Seksjoner ble skjult for oppdrag ved å sammenligne overskriftsteksten mot
  faste strenger, noe som ville brutt ved neste omskriving av en overskrift.
  De merkes nå eksplisitt.


## [4.19.1] - 2026-09-16
Denne versjonen retter fire feil i saksvisningen. To av dem kostet arbeid: den
ene slettet kravnotater, den andre lot en sak havne i Fristarkiv med feil frist.

### Fixed
- **Kravnotater forsvant.** Notatet ble lagret på ett felt og lest fra et annet,
  så det forsvant fra skjermen med én gang kravstabellen ble tegnet på nytt —
  i praksis ved neste klikk på en nyhets- eller oppfinnelseshøydeknapp. Teksten
  har hele tiden ligget trygt lagret uten å bli vist, og hentes nå fram igjen
  automatisk når appen åpnes. Gamle notater du trodde var tapt, kommer tilbake.
- **Statusknappene på sakssiden hoppet over fristdialogen.** Flyttet du en sak
  til Fristarkiv fra sakslista, ble du bedt om søkerens svarfrist. Gjorde du det
  samme fra knappene inne på saken, skjedde det ingenting — saken beholdt din
  egen frist, nå tolket som om den var søkerens. Det ga feil frist i
  fristarkivoversikten og feil belegg. Begge veier går nå gjennom nøyaktig samme
  flyt, med de samme dialogene og den samme statistikkføringen.
- **Endring av «Avh. av» oppdaterte bare tabellen.** Avhengigheten mellom krav
  styrer arven av nyhet og oppfinnelseshøyde, og dermed også
  resultatsammendraget, granskingsrapporten og fremdriftsindikatorene. Disse ble
  stående med gamle tall til du forlot saken og gikk inn i den igjen. Nå
  oppdateres alt sammen med én gang.
- **To felt ble lagret utenom den vanlige veien.** Avhengighet og kravetikett
  ble skrevet direkte til lagringen og havnet dermed ikke i den automatiske
  sikkerhetskopien. Begge går nå samme vei som alt annet, og saneres for
  ugyldige tegn slik resten av tekstfeltene gjør.

### Changed
- Kravstabellens ja/nei-knapper har fått tilgjengelige navn, slik at en
  skjermleser sier «Krav 3 — nyhet: ikke vurdert» i stedet for å lese sju
  navnløse knapper per rad. Låste og arvede verdier forklarer hvorfor de er det.
- Etikettene for saksnummer, tittel, frist, buffer, innleveringsdato og varighet
  er nå riktig knyttet til verdiene sine i oppmerkingen.


## [4.19.0] - 2026-09-03
Denne versjonen retter opp en gjennomgående feil: fristen på en sak i
**Fristarkiv** er søkerens frist til å svare oss, ikke saksbehandlerens frist
til å gjøre noe. Realitetsbrevet er allerede sendt ut. Appen behandlet likevel
slike saker som arbeid — med 14-dagers arbeidsvindu, belegg, feriekonflikt,
fristbuffer og fristvarsel. Det er nå ryddet opp overalt.

### Fixed
- **Belegg-kortet regnet på feil saker.** Det telte saker med status Ny og
  Fristarkiv, men ikke Viderebehandling. Fristarkivsaker er ikke arbeid, mens
  viderebehandling — å behandle søkerens svar — er det. Belegget regnes nå på
  Ny og Viderebehandling. Prosenten vil endre seg merkbart, og viser nå faktisk
  arbeidsbelastning.
- **Forfalte saker kostet ingenting i belegget.** Arbeidsvinduet modellerer
  tiden som er igjen fram til fristen, så det var tomt når fristen hadde
  passert — og en sak du hadde sprukket på falt dermed helt ut av regnestykket.
  Å bomme på en frist fikk altså belegget til å se *bedre* ut. En forfalt sak
  koster nå en fast straff på tre arbeidsdager, bokført på de nærmeste
  arbeidsdagene fra i dag. Straffen vokser ikke med hvor gammelt etterslepet
  er — en sak som er ett år på overtid er ikke mer arbeid enn en som er én dag
  på overtid — og den treffer bare inneværende periode.
- Ferievarselet (⛱) dukket opp på fristarkivsaker fordi de fikk et
  14-dagers arbeidsvindu de skulle hatt. En sak i Fristarkiv har ingen
  arbeidsperiode og kan derfor ikke kollidere med ferie.

### Changed
- Fristbufferen gjelder ikke lenger for saker i **Fristarkiv**. Slike saker
  vises nå med sin faktiske frist overalt — hjemtidslinjen, saksliste- og
  modaltidslinjene, kortlistene, fristvarselet, sortering og
  ferieoverlapp-varselet — på linje med hvordan oppdrag alltid har oppført seg.
  Det gjelder både den globale bufferen og en eventuell buffer satt på den
  enkelte saken: i fristarkivet er det den reelle fristen man forholder seg
  til. Bufferen slår inn igjen av seg selv når saken går videre til
  viderebehandling.
- Buffer-verdien på en sak i Fristarkiv beholdes og vises fortsatt på
  sakssiden, men er merket «ikke aktiv i Fristarkiv» så det går fram at den
  ikke trekkes fra akkurat nå.
- Bjelker for fristarkivsaker på hjemtidslinjen kan ikke lenger dras for å
  justere buffer, siden en buffer der uansett ikke ville hatt noen effekt.
- Tidslinjen i «Legg til / Rediger sak»-modalen viser ikke lenger saker i
  Fristarkiv. Den er en forhåndsvisning av arbeidsplanen du legger en ny sak
  inn i, og fristarkivsaker ligger bare og venter på forfall — de sier
  ingenting om arbeidsbelastningen og gjorde bare bildet travlere enn det er.
  Hjem- og sakslistetidslinjene er uendret; der kan Fristarkiv fortsatt slås
  av og på med filterchipsene.
- Fristarkivsaker tegnes nå som en **milepæl** på selve fristdatoen i stedet
  for som en 14-dagers arbeidsbjelke. Bjelken markerte to uker med arbeid som
  ikke finnes, og dyttet ekte arbeid ned i ekstra rader fordi radpakkingen
  fordeler etter overlapp. Milepælen markerer når saken kan komme tilbake.
  Saksnummeret vises i hover-popupen som før.
- Fristvarselet på hjemsiden tar ikke lenger med fristarkivsaker. Varselet er
  til for oppgaver du skal gjøre noe med; en svarfrist hos søkeren er ikke det.
  «Kommende frister»-listen tok dem allerede ikke med.
- `WORK_WINDOW_DAYS` (14) er trukket ut som én felles konstant. Belegget,
  tidslinjen og ferieoverlapp-sjekken hadde hver sin lokale kopi av tallet og
  kunne komme i utakt.
- Belegg-beregningen summerer overlappende arbeidsvinduer, slik den alltid har
  gjort — to saker med frist samme uke teller dobbelt. Kommentaren i koden sa
  «unike arbeidsdager», noe koden aldri har gjort, og inviterte til en
  «opprydding» som ville gjort tallet ubrukelig: ti saker med frist samme dag
  ville gitt samme belegg som én. Kommentaren er rettet, og oppførselen er
  låst med tester. Belegg over 100 % er derfor meningsfullt og betyr
  overbooket.

## [4.18.0] - 2026-08-21
### Added
- Ny **Medlesing**-modul for å følge opp saker du medleser for andre
  saksbehandlere — erstatter den manuelle Excel-oversikten. En liste viser
  saksnummer, saksbehandler, dato, type medvirkning og fremdrift for hver
  medlesing. Hver medlesing har en sjekkliste bygget på RBS
  (Retningslinjer for behandling av søknader): **Normal medvirkning**
  dekker Granskingsrapport og Realitetsuttalelse, mens **Medium eller stor
  medvirkning** i tillegg dekker Innledende sparring, Vesentlige mangler av
  betydning for vurdering, Granskingsstrategi og resultater, og Drøfting av
  resultat fra gransking. Fremdriften (antall punkter krysset av) vises
  løpende, men du markerer selv når medlesingen er **Fullført** — nyttig når
  noe mangler og saksbehandleren får beskjed om det utenfor sjekklisten;
  medlesingen kan da fullføres med mangelen notert i det frie notatfeltet.
  Punkter som fortsatt ikke er krysset av når medlesingen merkes fullført,
  får en tydelig **Mangler**-merking i sjekklisten.

## [4.17.1] - 2026-08-07
### Fixed
- Mothold-chipen ved siden av nyhet-/OH-knappene i kravsvurderingen kunne få
  selve knappen til å hoppe sidelengs idet chipen dukket opp eller forsvant,
  fordi cellen sentrerer knapp og chip sammen og chipens bredde endret den
  sentrerte wrapperens totalbredde. Det reserveres nå alltid plass til
  chipen — en usynlig plassholder når den ikke er aktuell — slik at knappen
  ligger stille. Kravstabellen brukte i tillegg `table-layout: auto`, som
  regnet ut kolonnebreddene på nytt fra innholdet i hele tabellen ved hvert
  klikk — dette kunne få knappen og alt til høyre for den til å forskyve seg.
  Tabellen har nå faste kolonnebredder som ikke lenger endres av innhold, og
  mothold-chipen har fått en fast minstebredde slik at den ikke lenger
  endrer størrelse når et dokument velges.

## [4.17.0] - 2026-08-06
### Added
- Ny **Mothold**-seksjon på sakssiden der du registrerer nærmeste kjente
  teknikk. Motholdene nummereres automatisk D1, D2, D3 … og har felt for
  referanse og tittel. Hvert mothold kan flagges som **P** (mellomliggende
  dokument) eller **E** (eldre søknad publisert på eller etter
  inngivelsesdagen); flaggene prefikser kategorien i granskingsrapporten
  («P,X»). Mothold som bare er bakgrunn kan merkes med **Bakgrunn** — de tas
  ut av kravsvelgerne og får A på alle vurderte krav. Fjerner du et mothold,
  renummereres de øvrige og kravenes henvisninger flyttes med.
- Kravsvurderingen kobler nå hvert avslag til motholdet som tar det. Når
  nyhet eller oppfinnelseshøyde settes til ✗, dukker det opp en chip ved
  siden av knappen der du velger mothold: nyhet tar nøyaktig ett, mens
  oppfinnelseshøyde tar ett eller to i kombinasjon. Krav uten nyhet har
  låst oppfinnelseshøyde fra før, og arver nyhetsmotholdet i stedet for å be
  om et nytt valg.
- Ny **Granskingsrapport**-seksjon som utledes automatisk av kravsvurderingen
  — ingenting skal tastes inn. For hvert mothold vises hvilke krav det er X,
  Y eller A for: motholdet som tar nyheten eller oppfinnelseshøyden alene blir
  X, motholdet som inngår i en kombinasjon blir Y, og resten blir A. Krav som
  ikke er ferdig vurdert holdes utenfor og listes under tabellen. Knappen
  «Kopier rapport» legger hele rapporten på utklippstavlen som ren tekst.
- Tidslinjen har et nytt filter der du fritt kan krysse av hvilke sakstyper
  (Ny, Fristarkiv, Viderebehandling, Oppdrag) som skal vises, i stedet for å
  være låst til «Ny». Saksliste-tidslinjen forhåndskrysser av sakstypen som
  svarer til siden du står på, men valget kan overstyres fritt. Hver sakstype
  har nå også en egen farge på tidslinje-bjelken, som gjenbruker de samme
  fargene som status-pillene ellers i appen.
- Tidslinjen kan nå scrolles opptil 6 måneder tilbake i tid, mot bare 14
  dager før. Saker som er mer enn et par uker over frist vises nå som
  vanlige bjelker man kan scrolle til og klikke på, i stedet for å bare bli
  telt i «forfalt»-indikatoren i venstre kant (den brukes fortsatt for saker
  som er mer enn 6 måneder over frist).

### Changed
- Expanded the automated test suite (date/holiday/workday logic, vacation
  overlap, import validation and case migration, status encode/decode, file
  and slug helpers) and broadened CI to run tests across Node 18/20/22 with a
  separate lint job and a function-coverage report.
- Added a systematic design-token layer (spacing, type, radius, shadow and
  motion scales, plus design-system-convention color aliases) to `:root`,
  and pointed every `border-radius`, `box-shadow`, `font-size`,
  `font-weight`, `line-height`, `letter-spacing`, `padding`/`margin`/`gap`,
  and transition/animation duration that already exactly matched one of
  those tokens — including three extended motion tokens
  (`--dur-instant`/`--dur-slower`/`--dur-slowest`) added to cover durations
  the original three-step scale didn't — at the new variable instead of its
  literal value (roughly 700 declarations across the stylesheet). Purely
  internal — no visual output changes, verified by `npm run lint` and
  `npm test` (66/66) after each step; this is prep work from the new
  PatentDesk Design System project (see its `readme.md`) for a later,
  separately-reviewed pass on the values that don't already land on the
  scale.
- Snapped the remaining `font-size`, `letter-spacing`, and
  `padding`/`margin`/`gap` values that were close to but not exactly on the
  design-token scale onto their nearest token (roughly 300 further
  declarations), and added a `--shadow-ring` token for the two `box-shadow`
  declarations that share a focus/selection-ring shape. Unlike the token
  layer itself, **this does change a handful of rendered pixel sizes** —
  up to ~1.3px per snapped value — since it reuses the existing 9-step type
  scale and 10-step spacing scale rather than adding new steps. A small set
  of outliers that would have drifted more than that (a few singleton
  heading sizes, hairline 1-2px paddings, and the drawer's fixed 260px
  width) were intentionally left as literals rather than forced onto a
  distant token. Also snapped two one-off transition/animation durations
  (`0.08s` → `--dur-instant`, `0.18s` → `--dur-slow`, both ~20ms
  differences). Verified with `npm run lint` and `npm test` (81/81); the
  full snap-vs-outlier breakdown is in the pull request description.
- Normaliserte de resterende pille-formede `border-radius`-verdiene
  (`999px`/`9999px` på tri-state-knapper, oppdrag-varighetspillen og
  sakstype-bryterne på tidslinjen) til det eksisterende
  `--radius-pill`-tokenet. Ingen visuell endring — verdiene klippes uansett
  til halve elementhøyden.
- Tomtilstanden for sakslisten skiller nå mellom «ingen saker i det hele
  tatt» og «filteret ga ingen treff»: med et aktivt søk vises «Ingen saker
  matcher «…»» og en lenke for å tømme filteret, i stedet for den generiske
  «bruk + Legg til sak»-meldingen som før vistes uansett årsak.
- CPC-innlasting og «Gjenopprett»-knappen for sikkerhetskopier viser nå en
  spinner og deaktiveres mens handlingen pågår, slik at det er tydelig at
  klikket registrerte og man ikke ved et uhell kan trigge samme handling to
  ganger.
- Lagt til et synlig tastaturfokus (ring i aksentfargen) på knapper, lenker
  og andre tabbare elementer som før enten hadde nettleserens standardfokus
  eller ingen synlig indikator i det hele tatt.
- Saksradene i kortlisten bryter nå til flere linjer i stedet for å klemme
  tittelen uleselig sammen på smale skjermer (under 700px bredde);
  notatkolonnen skjules ved samme bruddpunkt for å gi tittelen plassen den
  trenger.

### Fixed
- Tidslinjens rad-tildeling for overlappende saker var begrenset til to
  rader; en tredje sak som overlappet i tid ble tegnet oppå en annen bjelke
  uten noe tegn på at den var skjult. Tidslinjen bruker nå like mange rader
  som faktisk trengs, og vokser i høyden ved behov.
- Rad-tildelingen behandlet saker i lagringsrekkefølge i stedet for
  kronologisk rekkefølge, som kunne gi unødvendige eller feil
  rad-plasseringer for overlappende saker.
- Helligdager fra i fjor manglet på tidslinjen når man scrollet tilbake over
  et årsskifte, fordi helligdags-oppslaget aldri hentet forrige års
  helligdager og filtrerte bort alt før i dag.
- Zoom-nivået («3 mnd» / «6 mnd» / «1 år») ble kunstig komprimert av
  fortidsvinduet i beregningen av piksler per dag, slik at f.eks. «3 mnd»
  viste mindre enn tre måneder i praksis. Fortiden legges nå til ved samme
  tetthet i stedet for å dele på samme plassbudsjett som horisonten.
- Flere lagre-varsler («toasts») som dukket opp rett etter hverandre la seg
  oppå hverandre i samme hjørne av skjermen. De stables nå ovenfor
  hverandre i stedet for å overlappe.

## [4.16.0] - 2026-06-29
### Added
- Hovering over a vacation in the timeline now shows its title, dates and
  duration in days, matching the existing tooltip for case deadlines.
- Vacations in Settings can now be edited in place (title and dates), instead
  of having to delete and re-create them.

### Fixed
- Vacation bars in the timeline rendered far wider than their actual date
  range, because the bar's width reused the formula meant for absolute
  positioning instead of the one for a duration. The bar now stops at the
  correct end date.

## [4.15.0] - 2026-06-22
### Added
- «Åpne alle PDF-er»-knapp ved siden av «Kopier mappe-sti» i dokument-
  nedtrekket. Åpner alle PDF-dokumentene i listen som bakgrunnsfaner.

### Changed
- Dokumentikonene i sak-nedtrekket viser nå filtype: PDF-er har sitt vanlige
  dokumentikon, mens andre filtyper (Word, Excel, PowerPoint, bilder, arkiver,
  tekstfiler m.m.) får et eget ikon som skiller dem fra PDF-er.

## [4.14.0] - 2026-06-22
### Added
- «Kopier mappe-sti»-knapp nederst i dokument-nedtrekket som kopierer banen til
  selve sakmappen til utklippstavlen.

### Changed
- Dokumentene i sak-nedtrekket er nå ekte lenker i stedet for knapper.
  Venstreklikk åpner filen i ny fane som før, men midtklikk (og Ctrl+klikk)
  åpner nå filen i en bakgrunnsfane via nettleserens egen håndtering.

## [4.13.0]
### Added
- Import: ny «Slå sammen»-modus ved siden av «Erstatt alt». Flett beholder
  nåværende saker, oppdaterer dem som har samme id fra filen og legger til de
  nye (med detaljdata). Modalen viser hvor mange som oppdateres og hvor mange
  som er nye. «Erstatt alt» er fortsatt forvalg og uendret. Gjelder både
  filimport og gjenoppretting fra automatisk sikkerhetskopi.
- Søke-/filterlinjen som før bare fantes på «Alle saker» vises nå på alle
  sakslister (Ny, Viderebehandling, Fristarkiv, Oppdrag). Samme oppførsel —
  matcher saksnummer, tittel, stikkord og notater — og nullstilles ved
  sidebytte.
- Tastatursnarveier: «?» åpner en snarveisoversikt; «N» ny sak; «1»–«5»
  navigerer mellom sidene. Snarveiene er inaktive mens man skriver i et felt
  eller har en dialog åpen. Ctrl+K (søk) og Esc (lukk) virker som før.

### Changed
- Ytelse: backupEnabled() caches i minnet i stedet for å lese localStorage i
  hver auto-backup-syklus; bufferen invalideres når bryteren endres.

## [4.12.1]
### Changed
- Schema-migrasjoner er nå et sekvensielt register (SCHEMA_MIGRATIONS[n] løfter
  fra versjon n til n+1). Hvert steg lagrer versjonen umiddelbart, så delvis
  framgang bevares; ved feil stopper kjeden og prøves på nytt ved neste
  oppstart. Nye versjonsløft slottes inn uten å røre eksisterende steg.
- IndexedDB-åpning (både CPC-databasen og sikkerhetskopiene) tåler nå at
  indexedDB.open kaster synkront (privat modus / blokkert lagring) — feilen
  rutes til callbacken i stedet for å krasje oppstarten. Objektlagre opprettes
  idempotent, og databasene har eksplisitte versjonskonstanter.

### Added
- Flerfane-vakt: dersom saksdata endres i en annen åpen fane, varsles brukeren
  (én gang) om å laste siden på nytt for å unngå at denne fanens lagring
  overskriver den andre fanens endringer.

### Security
- Angre-toasten bygges nå med textContent i stedet for innerHTML, så et
  saksnummer som inneholder HTML ikke lenger kan injiseres i DOM-en.

## [4.12.0]
### Added
- Nytt fristvarsel-banner øverst på hjemskjermen: viser antall forfalte saker
  og frister som forfaller innen 7 dager, med de inntil 5 mest presserende
  sakene som klikkbare rader (forfalte først). Rød venstrekant ved forfalte,
  gull ved kun kommende. «Lukk» skjuler banneret resten av dagen
  (pt_digest_hidden). Teller aktive saker, oppdrag og fristarkiv med
  forfallsdato.
- Nytt globalt søk: Ctrl+K (eller Cmd+K) åpner et søkefelt som søker i
  saksnummer, tittel, stikkord og notater på tvers av alle arbeidsflyt-statuser.
  Beste treff først (saksnummer-prefiks > saksnummer > tittel > stikkord >
  notater), maks 10 treff. Piltaster velger, Enter åpner saken, Esc lukker.
- claimResultLabel/claimResultClass (fjernet som død kode i 4.10.2) er
  gjeninnført: de uttrykker domenereglene per krav og holdes i live som kjørbar
  dokumentasjon via test/claimRules.test.js.

### Changed
- Banneret og søket er tastatur- og skjermleservennlige (role, aria-label,
  fokusmarkering) i tråd med tilgjengelighetsarbeidet i 4.10.4.

## [4.11.0]
### Changed
- Oppdrag er nå en ren sakstype: type-feltet alene avgjør om en sak er et
  oppdrag.
- Datamigrasjon: eksisterende oppdrag med status='oppdrag' normaliseres til
  status='ny' ved oppstart.
- Detaljvisning: statusknapper for oppdrag viser «Aktiv» og «Avsluttet» (ikke
  «Oppdrag»).
- Kortvisning: oppdrag viser «Aktiv» eller «Avsluttet» basert på faktisk status.

### Removed
- 'oppdrag' som statusverdi (erstattet av type-feltet).

## [4.10.4]
### Added
- Alle modaler har nå tilgjengelig navn (aria-labelledby koblet til
  modaltittelen; veiviseren bruker aria-label), så skjermlesere annonserer
  hvilken dialog som åpnes.
- Klikkbare statskort på hjemskjermen (Nye saker, Oppdrag, Fristarkiv) kan nå
  nås og aktiveres med tastatur (role="button", tabindex, Enter/mellomrom) og
  har synlig fokusmarkering.
- aria-label på ikon-knapper (⋯-menyer, ✕-slett, ✏-rediger).

### Changed
- Etiketter på sakssiden (Antall krav, Stikkord, Notater, Interne notater) er nå
  koblet til feltene sine med for-attributt.
- «Tilbakestill sjekkliste» bruker nå appens egen bekreftelses-modal i stedet
  for nettleserens window.confirm.

### Fixed
- closeAllBackdrops lukker nå også sikkerhetskopi-modalen, som manglet i listen.

## [4.10.3]
### Changed
- CPC-autofullfør: nøklene normaliseres (whitespace/store bokstaver) én gang ved
  lasting i stedet for per nøkkel per tastetrykk — merkbart raskere søk i
  databasen med 253 000+ symboler.
- Navigasjonsfanene grupperer nå sakene per side i én gjennomgang i stedet for å
  filtrere hele saklisten én gang per fane.
- Hjemskjermens statskort teller alle kategorier i én gjennomgang i stedet for
  fem separate filter-pass over saklisten.
- Desc-migreringen av pt_sak_* kjøres nå bare én gang (flagg pt_desc_stripped) i
  stedet for å iterere alle nøkler ved hver oppstart.

## [4.10.2]
### Fixed
- Sletting av en sak fjerner nå også sakens detaljdata (pt_sak_*) fra
  localStorage; tidligere ble de liggende igjen for alltid og spiste
  lagringsplass. Angre-knappen gjenoppretter både saken og detaljdataene.
- Ved oppstart ryddes foreldreløse pt_sak_*-nøkler fra tidligere slettinger bort
  (kun når saklisten finnes og kan leses trygt).
- Korrupte saksdetaljer overskrives ikke lenger stille av tomme standarddata:
  råteksten bevares under pt_korrupt_<id> og brukeren varsles med toast.

### Changed
- Feilet datamigrering varsles nå med toast, og schema-versjonen settes ikke før
  migreringen lykkes (prøves på nytt neste oppstart).
- Alle lagringsfunksjoner (sjekkliste, ferier, mål, belegg, dokumentrot,
  brukernavn m.fl.) varsler nå brukeren ved lagringsfeil, med egen melding når
  lagringsplassen er full (felles hjelper lsSetSafe).
- Feilet automatisk sikkerhetskopi (IndexedDB) varsles nå med toast én gang per
  feilperiode, med oppfordring om manuell eksport.
- Lint-oppsettet sjekker nå faktisk JavaScript-koden i fila (eslint-plugin-html),
  ikke bare HTML-strukturen.

### Removed
- Død kode avdekket av linteren (gammel bulk-implementasjon, ubrukte
  hjelpefunksjoner og variabler).

## [4.10.1]
### Fixed
- Klikk på en søknad-bjelke på hjemskjermens tidslinje åpner nå sakssiden
  (navigering skjer ved museopp før evt. re-render, så bjelken ikke forsvinner
  fra DOM før klikk-eventet rekker å fyres).

### Changed
- Hover-info i tidslinjen viser nå saksfristen i tillegg til saksnummer, tittel
  og dager til frist.

### Removed
- Dødt tidslinje-materiale: ubrukte config-nøkler ('home-tl-30', 'bulk-timeline'),
  tilhørende grener i renderTimeline og drag-handler, ubrukt funksjon
  _activeBulkRows() og ubrukt CSS-variabel --tl-track-bg.

## [4.10.0]
### Added
- Saker som er over frist forsvinner ikke lenger fra tidslinjen. Forfalte saker
  (innenfor 14-dagersvinduet) vises nå med rød farge på bar/prikk; saker som er
  mer enn 14 dager over frist festes som en rød «‹N forfalt»-markør ved venstre
  kant, med saksnummer og antall dager forfalt ved hover. Ny «Forfalt»-oppføring
  i tegnforklaringen.
- Nytt statskort på hjemskjermen: «Dager til fridag», som viser antall dager til
  neste ferie eller offentlige fridag, med navn og dato.

### Changed
- Julaften (24. des) og nyttårsaften (31. des) er lagt til som fridager, i
  tillegg til de 12 offisielle røde dagene (inkl. påske og jul).
- Statskortene er nå i rekkefølgen Nye saker, Oppdrag, Fristarkiv, Forfalt,
  Dager til fridag.

## [4.9.5]
### Fixed
- Hover-popupen som følger musen lå over sak-bjelken og fanget opp klikket, så
  navigasjon til sakssiden aldri ble utløst. Popupen er nå satt til
  pointer-events: none, så klikk går gjennom til bjelken.

## [4.9.4]
### Fixed
- Klikk på en sak-bjelke i tidslinjen åpner nå sakssiden, men kun hvis man ikke
  har dratt bjelken (drag for å justere bufferdager fungerer som før).
- Bjelken hoppet ett hakk til venstre når man slapp museknappen etter en drag.
  Forhåndsvisningen under drag brukte en annen (midnatt-basert) regnemåte enn
  selve tidslinje-rendringen (kl. 16:00 som fristtidspunkt); nå er de samkjørt.

## [4.9.3]
### Fixed
- Hover-popup på tidslinjebjelker og klikk-navigasjon til saksside virket ikke
  lenger fordi handlerne ble bundet til tidslinje-elementer før disse ble bygget
  i DOM. Nå brukes event-delegering på document, slik at hover og klikk fungerer
  igjen på alle tidslinjer.

## [4.9.2]
### Changed
- Dagens sikkerhetskopifil i valgt mappe overskrives nå ved hver auto-backup
  (tidligere ble den kun skrevet ved dagens første endring og var deretter
  frosset). Fortsatt én datert fil per dag.
- «Sist skrevet»-statusen i Innstillinger viser nå dato og klokkeslett.

## [4.9.1]
### Fixed
- Ikonene for opp-/nedlasting i Innstillinger var usynlige — manglende
  SVG-symboler #ti-upload og #ti-download lagt til i spriten.

### Changed
- Domeneregel håndheves nå også ved lagring: saveSakData normaliserer krav uten
  nyhet til oppfinnelseshøyde = nei, så ugyldig tilstand aldri kan persisteres
  (uansett om den kommer via import e.l.).
- CLAUDE.md: konkret versjonstall fjernet — versjon grep'es alltid fra
  APP_VERSION i filen.

## [4.9.0]
### Added
- Automatisk sikkerhetskopi: øyeblikksbilde av alle data tas noen sekunder etter
  hver endring (debounced); de 20 siste beholdes i IndexedDB og kan gjenopprettes
  via Innstillinger → Sikkerhetskopiering → «Vis kopier» (gjenbruker
  import-bekreftelsen).
- Mappe-sikkerhetskopi (Chrome/Edge): velg en mappe, så skrives én datert fil
  (patentdesk-backup-ÅÅÅÅ-MM-DD.json) per dag automatisk. Skjules i nettlesere
  uten File System Access API.
- Av/på-bryter for automatisk kopi; «Siste kopi»-status i innstillinger.
- Ventende kopi tas umiddelbart når fanen skjules/lukkes.

### Security
- Chart.js v4.4.1 er nå innebygd i filen (tidligere lastet fra cdnjs-CDN uten
  SRI) — fjerner MITM-risiko og gjør appen 100 % frakoblet.
- XSS-hull tettet i stikkord-autofullfør (3 steder) — lagrede stikkord og søkeord
  escapes nå før innsetting i HTML (highlightMatch).

## [4.8.5]
### Added
- Fristarkiv og kommende viderebehandlinger vises nå som prikker øverst i
  tidslinjen (top:2px, ingen overlapp med barer); hover-popup og klikk-navigasjon
  støttes.

### Changed
- Seksjonen under sakslisten heter nå «Viderebehandlinger over frist» og viser
  kun forfalte viderebehandlinger.
- Lavpri-seksjonen vises alltid med maks 3 plasser, uavhengig av antall
  høypri-saker.

### Fixed
- Prikker posisjonert inni track (top:2px) for å unngå clipping fra
  scroll-wrapper.

## [4.8.4]
### Changed
- Hjemsidens saksliste er delt i to seksjoner — førstesøknader (ny) og oppdrag
  øverst, forfalte viderebehandlinger i egen seksjon under (maks 8 i øvre, maks 3
  i nedre).

## [4.8.3]
### Changed
- Forfallsdato og per-sak-buffer er nå skrivebeskyttet på sakssiden og redigeres
  utelukkende via ⋯ → Rediger sak-modalen.
- Antall krav er tilbake som redigerbart inputfelt på sakssiden.

### Added
- Buffer-felt lagt til i modalen (vises kun for søknadstypen). CASE_EDIT-handleren
  lagrer nå caseBuffer fra modalen.

### Fixed
- Lagring fra modal mens man er på sakssiden navigerer nå ikke bort fra
  sakssiden.

## [4.8.2]
### Changed
- Sakssiden: bibliografiske felt (saksnummer, tittel, innleveringsdato, antall
  krav, varighet) vises nå som skrivebeskyttet tekst — endres via «Rediger sak» i
  ny ⋯-meny øverst til høyre.

### Added
- Sakssiden: ny ⋯-knapp i topbaren med Rediger sak, Kopier mappe-sti og Slett sak
  (med bekreftelse).
- Hjemmesiden: ny ⋯-knapp på hver rad i «Kommende frister»-listen med Rediger sak
  og Slett sak.

## [4.8.1]
### Changed
- Slo sammen duplisert CSS for knappevarianter (.btn-primary/.btn-secondary/
  .btn-danger) og stikkord-elementer (.tag-chip/.tag-cloud-item) til delte
  basisregler — ingen visuell endring.
- Utvidet seksjonsoversikten øverst i <style> til å dekke hele filen (CSS,
  HTML-markup og alle JS-seksjonene), ikke bare CSS-delen.

### Fixed
- Bug der den udefinerte variabelen --bg2 gjorde at modal-type-knapper,
  oppdrag-varighetsmerker, bulk-fane og modus-piller fikk gjennomsiktig bakgrunn
  i stedet for den tiltenkte lyse gråfargen (--bg2 er nå et alias for
  --surface2).

### Removed
- Foreldreløs box-shadow-deklarasjon utenfor .card-regelen og en duplisert/
  motstridende .sak-tri-locked-regel (begge ugyldig/dødt CSS).
- Duplisert oppføring i closeAllBackdrops()-listen.

## [4.8.0]
### Added
- «Dokumenter»-menyen på sakssiden er ikke lenger en fast liste. Du kan nå legge
  til, slette og endre navn på filer per sak.

### Changed
- Søknadssaker beholder de fem standardfilene (Claims.pdf, Description.pdf,
  Abstract.pdf, Figures.pdf, Application.pdf) som utgangspunkt, mens
  oppdragssaker starter med en tom liste.
- Nye filer følger samme stimønster som de øvrige
  (<dokumentrot>\<saksnummer>\<filnavn>) og ligger dermed i saksmappen.
- Filnavn uten filtype antas å være PDF når lenken åpnes/kopieres, og
  «.pdf»-endelsen vises ikke i listen.

### Removed
- Det strenge formatkravet til oppdragsnummer (tidligere 8 siffer + «P»). Du kan
  nå kalle oppdrag hva du vil.

## [4.7.2]
### Fixed
- «Slett alt»-funksjonen manglet flere lagrede nøkler (pt_drawer_collapsed,
  pt_cpc_welcomed) og slettet ikke selve CPC-databasen i IndexedDB. Alt dette
  fjernes nå, og CPC-tilstanden (minne, banner, status) nullstilles fullstendig
  via ny _cpcResetState().

## [4.7.1]
### Added
- Feltet for saksmappe-rot (i Innstillinger og i onboarding-veiviseren) viser nå
  en live forhåndsvisning av den fullstendige filbanen («Eksempel:
  C:\...\NO20240001\Claims.pdf»), samt en oversikt over hvilke filer hver
  sak-mappe bør inneholde (Claims.pdf, Application.pdf, Figures.pdf,
  Description.pdf, Abstract.pdf).

### Changed
- Banen normaliseres ved lagring (fjerner etterslengende skråstreker og
  konverterer «/» til «\»).

## [4.7.0]
### Added
- Ny 3-stegs onboarding-veiviser vises ved første gangs bruk: navn, mappe for
  saksdokumenter og innlasting av CPC-database. Erstatter den tidligere
  frittstående CPC-velkomstmodalen (samme innlastingslogikk gjenbrukes i siste
  steg). Fremgangen lagres som «pt_onboarding_completed» / «pt_user_name», og
  nullstilles av «Slett all data».

## [4.6.0]
### Added
- CPC-database-raden i Innstillinger godtar nå dra-og-slipp av cpc_v2.json som et
  raskere alternativ til «Velg fil»-dialogen. Samme last/lagre-logikk som før —
  kun innlastingsveien er ny.

## [4.5.0]
### Added
- Dokument-dropdown på sakssiden har nå en egen «åpne»-knapp per fil (klikk på
  filnavnet) som åpner filen direkte via file:///, i tillegg til den eksisterende
  kopier-sti-knappen (📋-ikon).

## [4.4.4]
### Fixed
- renderSak nullstiller sak-num-claims og sak-filing-date eksplisitt ved lasting
  av oppdrag.
- renderSak nullstiller sak-duration ved lasting av søknad.
- Type-guards i change-lyttere for sak-num-claims, sak-filing-date og sak-duration
  hindrer kryss-sak-skriving.

## [4.4.3]
### Added
- «Om appen»-knapp i ny Om-seksjon åpner modal direkte.

### Changed
- Ny CSS: .s-btn, .s-inp, .s-sel med felles 32px høyde erstatter
  .btn-setting-action i innstillingene.
- Seksjoner omdøpt: Arbeidsoppsett → Produksjon, Data → Sikkerhetskopiering; ny
  Om-seksjon.
- Fristbuffer-label oppdatert til «global» med «Kan overstyres per sak» i
  subtekst.
- Eksporter: slått sammen til én rad med to knapper.
- Ferieliste: kollapsbar med statusfarger (ferdig / pågår / kommende) og «Legg
  til»-knapp inline.

### Removed
- pt_theme fjernet fra deleteAllData().
- Konami-kode (23 linjer JS + CSS + div).

## [4.4.2]
### Changed
- Tittel får min-width: 60px — forsvinner aldri helt.
- Notater krymper med flex-shrink, skjules under 800px.
- Status-pill skjules under 700px.
- Handlingsknapp skjules under 600px; meny-knappen (⋯) alltid synlig som
  erstatning.
- Meny-knapp synlig ved :focus-within (touch-støtte).

## [4.4.1]
### Added
- Ny kompakt 30-dagers tidslinje ved siden av 120-dagers.
- Prognoselinje lagt til eksisterende Chart.js-graf basert på effektive
  forfallsdatoer.
- ti-flag-ikon for Oppdrag-siden.

### Changed
- Ny lys farge-palett (#f5f6f8 base).
- SVG Tabler-ikoner erstatter emoji i navigasjonen.
- Nav-stil A: subtilt aktiv-tilstand med lys grå bakgrunn.
- Hjemside: statistikkort viser kun Nye saker, Oppdrag, Fristarkiv og Forfalt.

### Removed
- Mørk modus (ingen dark/light-referanser i koden).
- Viderebehandling-statistikkort.

## [4.3.0]
### Added
- Drag-interaksjon på hjemtidslinjen for å sette per-sak fristbuffer (kun fra
  hjemskjermen).

### Changed
- Belegg endret fra union-modell til summeringsmodell (tillater >100 % og viser
  reell overbelastning).
- effDueFor() prioriterer c.caseBuffer over global fristBuffer når det er satt.
- hasBuffer-sjekker bruker effDue !== c.dueDate i stedet for fristBuffer > 0.
- renderHjem() kalles etter drag (oppdaterer alle kort).
- at-limit rød kant vises kun under aktiv dragging.

### Fixed
- _dragJustEnded-flagg hindrer utilsiktet saksnavigasjon etter drag.

## [4.2.8]
### Changed
- renderTimeline() endret fra targetId-signatur til opts-basert API.
- _tlConfig-tabell erstatter seks løse variabler.
- buildTimelineWidget() factory-funksjon eliminerer ~200 linjer duplisert HTML og
  JS.
- renderCardList og renderOversiktCards slått sammen til renderCaseList(sorted,
  opts, listEl, emptyEl).

### Removed
- Mørk modus og kompakt modus.

### Fixed
- Tidslinje-feil: widget-initialisering, cases-timeline manglende fra _tlConfig,
  modal zoom gjenoppbygger track, _applyTimelineScroll hardkodet FULL=365,
  clientWidth=0 ved oppstart via requestAnimationFrame.

## [4.2.0] – [4.2.7]
### Changed
- Chart.js-farger fra CSS-tokens.
- Responsiv kortliste med shrink/skjul per breakpoint.
- Sakskort-meny alltid synlig på touch via :hover-fix.

## [4.1.8]
### Changed
- periodOverlapsVacation(c) sjekker om noen del av arbeidsperioden overlapper
  ferie (ikke bare fristen).
- Bruker effDueFor(c) konsekvent for begge sakstyper.

### Fixed
- UTC-offset-feil (toISOString → setDate/getDate).

## [4.1.5]
### Added
- Inline SVG favicon via data-URI i <head>.
- Dobbel-offset sekskant i gull (#b08040) og blå (#2563eb).
- .logo-mark i navigasjonsdrawer bruker samme SVG.

## [4.1.3]
### Changed
- Bulk-modal slått inn i hoved-modal som andre fane.
- Arbeidsplan-tidslinje øverst i modalen (begge faner).
- Split-knapp erstattet med enkelt «Legg til sak»-knapp.
- Status-valg via radioknapper med fargede pill-etiketter.
- Notater og stikkord bak «Avansert»-veksler.
- Bulk-fane: kun Excel lim-inn (manuell rad fjernet), auto-deteksjon av kolonner
  som standard.

### Added
- Oppdrag-saksnummerformat valideres (8 siffer + P).

### Removed
- «Avsluttet» fjernet fra registreringsmodalen.

## [4.1.1]
### Changed
- «I dag»-linjen plasseres ut fra new Date() (nøyaktig klokkeslett), ikke midnatt
  — beveger seg gjennom dagen.
- Forfallsdatoer tolkes som kl. 16:00.
- Uketicks forankret til faktiske mandager.

### Added
- pctDay() innført for grid-elementer.
- Ukenummer vises også når månedsskifte faller på mandag.

## [4.0.0]
### Added
- Historikk-modal med statusbytter og fristendringer.
- Oppdrag-sakstype med egen flyt og tidslinje-visning.
- Konfigurerbar sjekkliste-mal i Innstillinger.
- Cascade-regel for kravsvurdering (nyhet + OH arves transitivt nedover
  avhengighetskjeden).
- Focus trap i alle 14 modaler (WCAG 2.1.2).
- aria-live toast-annonsering for skjermlesere.
- Dyp import-validering med per-case-filtrering.
- Duplikat saksnummer-advarsel (case-insensitivt).

### Changed
- Seksjonsstruktur S1–S7 med klare laggrenser.
- Alle tilstandsendringer via dispatch() / reducer.
- AppState-objekt — ingen løse globaler.
- Komplett CSS-token-system (ingen hardkodede hex).
- Chart-farger fra CSS-tokens.

## [3.16.3]
### Fixed
- migrateCases bevarer type og duration (oppdrag mister ikke sakstype ved
  reload).
- updateCaseField bruker riktig label for oppdrag.
- buildByMonth dobbelteller ikke oppdrag i statistikk.
- Tidslinje-popup bruker ikke buffer-justert dato for oppdrag.
- sortedForPage sorterer oppdrag uten buffer.

### Added
- P-suffix-validering.

## [3.16.0]
### Added
- Oppdrag-sakstype med totrinnflyt (Ny → Avsluttet).
- Saksnummer-format: 8 siffer + «P».
- Forenklet saksside uten kravtre og sjekkliste.
- Oppdrag vises i kortlisten med særegen fargesetting.
- Tidslinje-integrering med lilla felt-farge.
- Statistikk-tabell med to nye kolonner for oppdrag.

### Changed
- effDueFor(c) hjelper erstatter gjentatte ternary.
- Eksport statusMap inkluderer oppdrag.
- Sticky progress-bar skjules for oppdrag-sakssider.

## [3.12.4]
### Fixed
- Horisontale skillelinjer mellom uselvstendige krav fjernet (border-top på
  .kt-group-children fjernet).

### Changed
- Navigasjonsikoner oppdatert: Nye saker 📄 → 📥, Viderebehandling 🔄 → ↩️,
  Fristarkiv 📁 → ⏳.

## [3.12.3]
### Changed
- Ytre wrapper-boks rundt hele treet.
- Rekursiv rendering med stigende innrykk for >2 nivåer.
- Krav-nummer vises i stedet for «Krav X»-etiketter.

## [3.12.2]
### Added
- Boks per selvstendig krav-gruppe (kt- CSS-prefix).
- Fargekodet venstrekant basert på kravstatus (grønn/rød/gul/grå).
- Kollapsbare grupper med persistent kollapstilstand.

## [3.12.1]
### Added
- cpc_v2.json-format: {t, l} per kode (253 422 symboler), med format-validering
  ved innlasting.
- «Last inn på nytt»-knapp i CPC-banner og CPC-database-seksjon i Innstillinger.
- Hierarki-tooltip med foreldrekoder og dybdepunkter (●), 600ms
  hover-forsinkelse.

### Changed
- Kun {code, inUse} lagres — desc slås opp live fra _cpcDb. Eksisterende desc-felt
  migreres ut av localStorage.
- Sjekkliste-redigerer flyttet til modal.
- Tema-veksler-knapp viser hva den bytter til (ikke gjeldende).

## [3.11.5]
### Added
- Ny standard sjekkliste: Forberedelse (8), Gransking (17), Rapport (9).
- Sjekkliste-redigerer i Innstillinger med pt_checklist_tpl.

### Changed
- getChecklistTemplate() erstatter direkte CHECKLIST_TEMPLATE-referanser.

## [3.11.4]
### Fixed
- Krav uten nyhet telles korrekt som ferdigvurderte for OH.
- inventiveTotal tilsvarer alltid fullt antall krav.

## [3.11.3]
### Added
- Selvstendig krav med nyhet=ja og OH=ja sender verdiene transitivt til alle
  avhengige krav.

### Changed
- Cascade-verdier kan overstyres manuelt per krav.

## [3.11.2]
### Added
- Tidslinje («Arbeidsplan») lagt til Nye saker-siden.
- Bulk-modal manuell-fane: «Legg til rad» og fane-bytte kaller renderTimeline.

### Changed
- _renderBulkTimeline() slått inn i renderTimeline(targetId).
- Tidslinje-SVG bruker width="100%".
- Bulk-modal-tidslinje horisontal scrollbar.

## [3.11.0] – [3.11.1]
### Fixed
- Modaler flyttet fra etter </html> til korrekt i <body>.
- var-omfangskonflikt i klikkhåndterer.
- workDaysUntil logikkfeil for helgefrister.
- Inkonsekvent regex i _normDate.
- tagFilter-tilstandslekkasje mellom sidenavigasjon.

### Security
- Manglende sanitering på interne notater.
- Stinormalisering i buildCasePath.

### Changed
- 67 inline CSS-stiler erstattet med 40+ navngitte klasser.
- getNorwegianHolidays memoized.

### Removed
- Duplikat CHANGELOG-innslag.
- Dead code i initCpcLoadButton.

## [3.10.7]
### Added
- Kollapsbar navigasjonsdrawer (‹/›, pt_drawer_collapsed).
- Tidslinje kopiert til Nye saker-siden.
- Split «Legg til sak»-knapp med dropdown for bulk-import.
- Bulk-modal med to faner: lim inn fra Excel / manuell, med live
  tidslinjeforhåndsvisning.

### Fixed
- Kritisk: addEventListener på bulk-modal-elementer som ikke fantes i DOM ennå
  (TypeError stoppet all JS).
- sanitizeText() hindrer JSON.parse-krasj fra uescapede linjeskift i notes-felt.

## [3.10.3]
### Added
- CPC-autofullfør via lokal cpc.json, migrert til IndexedDB.
- Stikkord-pill-redigerer med hover-slett og autofullfør.
- CPC-database-onboarding-modal for nye brukere.
- Kopieringsknapper for CPC-klasser (grovklasser / alle).

### Changed
- Statistikkside redesignet: årsvelger i header, Chart.js med fylt areal, mållinje
  og trendlinje.
- Hendelseslogg på statistikksiden bruker kortlistestil.
- «Alle saker»-siden bruker kortlistestil med søk.
- Kravs avhengighets-dropdown erstattet med tallinndata med auto-kopi.

## [3.9.0]
### Added
- Drawer kollapser til ikon-bredde (48px) via ‹/›.
- Tooltips ved hover i kollapset tilstand.
- Tilstand lagret i pt_drawer_collapsed.

## [3.8.0]
### Changed
- JSON-eksport inkluderer pt_sak_*, ferier, produksjonsmål, belegg-horisont og
  doc-rot.
- «Slett alt»-håndterer rydder disse nøklene.

## [3.7.0]
### Added
- Visuelt kravtre til høyre for vurderingstabellen.
- Innrykk-basert hierarki (ingen grenlinjer).
- Valgfrie fritekst-etiketter per krav (synlige som chips).
- «Avh. av»-kolonne i tabellen definerer hierarki.
- Selvstendig krav utledes fra dep === null; Krav 1 er alltid selvstendig som
  standard.

## [3.6.0]
### Changed
- Nye saker, Fristarkiv og Viderebehandling bruker kortlistestil i stedet for
  tabeller.
- Primærhandlingsknapp alltid synlig på kort.
- Rediger/slett/historikk i hover-avslørt ⋯-meny.

## [3.5.0]
### Added
- Saker klikkbare fra alle steder inkl. hjemside.
- Alle saksdetaljer redigerbare fra sakssiden.
- Status-valg via pill-knapper.

### Changed
- To-store-arkitektur formalisert: cases[] for liste; pt_sak_{id} for detaljer.

## [3.4.0] – [3.4.3]
### Added
- Sirkulær belegg-måler (56px) på hjemside.
- Konfigurerbar horisont (30/60/90 dager) i Innstillinger.
- Fargekodet grønn/gul/rød (<60% / 60–80% / >80%).
- Trendpil for neste periode.
- «Nybehandlinger i år»-kort med viderebehandlinger i subtekst.

### Fixed
- «Behandlet i år» dobbeltelling (bruker stats.log).

## [3.3.10]
### Added
- «Patenterbar»-raden viser union av patenterbare og
  patenterbare-med-formelle-feil krav.

## [3.3.9]
### Changed
- Full-bredde topplinje på selvstendige krav.
- Krav 1 alltid selvstendig (toggle deaktivert).

## [3.3.8]
### Changed
- Gull venstrelinje på selvstendige krav (toggle via klikk).

## [3.3.0] – [3.3.7]
### Added
- «Neste forfall»: kalender- og arbeidsdager side om side.
- Norske helligdager (getNorwegianHolidays, easterSunday).
- Årlig produksjonsmål med stipplet mållinje i graf.
- Prognoselabel «Anslag: XX» med fargestatus (grønn/gul/rød).

### Changed
- workDaysUntil() ekskluderer helger, helligdager og ferier.
- CHANGELOG konvertert fra .md til .txt.

### Removed
- Viderebehandling-kort/-kolonne på statistikksiden.

## [3.2.13] – [3.2.19]
### Added
- Sticky-bar med tokolonne-grid: Nyhet | OH | Resultat.
- updateStickySummary() via IntersectionObserver.
- Kravtabell-kolonneoverskrifter viser per-kolonne fremdrift.
- Grønt «✓ Ferdig»-merke når kolonne er ferdigvurdert.

## [3.2.0] – [3.2.12]
### Added
- Hash-ruting #sak/{saksnummer}.
- Sjekkliste i tre faser (Forberedelse / Gransking / Uttalelse) i
  trekolonne-grid.
- CPC-klasse-behandler med autofullfør.
- Kravvurderingstabell: ✓/✗/— for nyhet, OH, formelle feil.
- Resultatsummeringsgrid med kravområder.
- Alle data lagres i pt_sak_{id} per sak.
- Domeneregler: ingen nyhet ⟹ ingen OH; krav patenterbar bare med nyhet + OH
  bekreftet.

## [3.1.3]
### Changed
- appendHistory(c, status) hjelper erstatter duplisert mønster.
- normaliseTags() konsekvent i btn-tag-confirm.
- nextDue omdøpt fra upcoming (variabeloverskygning).

## [3.1.0] – [3.1.2]
### Added
- _dp singleton datepicker med norske dag-/månedsnavn.

### Fixed
- IIFE flyttet til linje 27 for å unngå «kalt før definert».
- CSS-bugfixer: --bg2 → --surface2, --vacation-color lagt til i light-blokk,
  .dp-wrap flex-fix.

## [3.0.0]
### Added
- Ferieperioder lagret i pt_vacations.
- Grønne ferie-blokker i tidslinje med hover-popup.
- ⛱-badge på frister som faller i ferie.

## [2.9.0]
### Added
- «Neste forfall»-kort klikkbart: kopierer mappesti.
- «Forfalt»-kort: rød kant, 🔴-ikon, rød bakgrunn når det finnes forfalte saker.

### Changed
- Inter-font gjennomgående.
- Fristarkiv vises etter Viderebehandling i alle visninger.
- «Neste forfall» viser kun kommende (ikke forfalt).

## [2.5.0] – [2.8.1]
### Added
- Sticky-bar første implementasjon (IntersectionObserver).
- ss-patent / ss-patent-formal / ss-group-sep CSS-klasser.

### Changed
- Diverse justering av kortlayout, farger og typografi.

## [2.3.0]
### Added
- Dashboard med statuskort og nøkkeltall.
- SVG-tidslinje (enkelt-rad Gantt over 365 dager).
- Statistikk med kumulativ linjegraf og trendprojeksjon.
- Stikkord-filtrering og autofullfør.
- JSON/CSV eksport/import.
- Angre for flytt og sletting.
- Hash-ruting.
- Lys/mørk modus.
- Konami-kode-påskeegg.

## [1.0.0] – [1.4.0]
### Added
- Grunnleggende saksflyt: Ny → Fristarkiv ↔ Viderebehandling → Avsluttet.
- Statistikkside med månedstabell og aktivitetsgraf.
- Navigasjonsdrawer erstatter horisontal toppmeny.
- Eksport til CSV (UTF-8 BOM) og JSON.
- Auto-lagring til localStorage.
- Stikkord-autocomplete.
- Stikkord-oversikt i statistikk.
- Versjonsnummer i drawer-logo.
