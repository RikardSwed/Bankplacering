# Plan – Elevlogg i Bänkplaceringsappen

Planen för den nya delen *Elevlogg*. Filen innehåller inga elevuppgifter. Läggs inte på GitHub.

## Grundbeslut
- **En app**, med hemskärm. Bänkplacering, Grupprum, Klasser, Klassrum, Sparade, Data och Guider finns kvar precis som förut.
- **Eleverna finns i appen.** Elevloggen använder samma elever, så inget matas in två gånger. Namn rättas i klasslistan, och allt följer med.
- **Lagring:** elevloggen sparas lokalt i webbläsaren (IndexedDB). Den har en egen säkerhetskopia (JSON) under Elevlogg › Inställningar. Inget kodlås behövs, eftersom datorn har lås.
- **Obsidian (det lokala, konfidentiella valvet):** appen *läser* elevfilerna men skriver aldrig i dem. Den skriver bara egna filer, en per elev, i en egen mapp. Två filer per elev, och loggen bäddas in med `![[Namn – logg]]`.

## Loggpost
Den här informationen sparas i varje post:
- vem
- med vem (den andra eleven får posten i sin tidslinje märkt *inblandad*)
- datum och tid
- klass och ämne
- vem eleven satt bredvid
- positiv eller negativ
- beteende (förval eller nytt)
- tillsägelse: ingen, direkt, efter flera eller inte
- åtgärd
- anteckning
- följ upp (bockas av när det är gjort)

Beteenden kan gälla alla ämnen eller ett visst ämne, till exempel "Sparkar på bollen" bara på idrott.

## Vyer
- **Lektion:** snabbregistrering via bänkkartan.
- **Elev:** tidslinje, vanligaste beteenden, reaktion vid tillsägelse, vem eleven oftast är tillsammans med, veckodagar.
- **Klass:** vad som utmärker sig, tabell med elever och beteenden, elever utan anteckningar, vecka för vecka.
- **Tid:** veckovy med lektioner och dagvy.
- **Filter i alla vyer:** period, negativt/positivt, ämne, bara att följa upp.

## Etapper
1. **KLAR (v2.0.0, 2026-12-02):** hemskärm, elevlogg med snabbregistrering, egna beteenden, med vem, tillsägelse, åtgärd, följ upp, vyerna Elev, Klass och Tid, inställningar (beteenden, ämnen, ämne per klass), säkerhetskopia och guide.
2. **Obsidian:** välj valvmapp (Chrome File System Access).
   - Hitta elevfiler med `typ: elev`.
   - Matcha mot appens elever på namn och `klass`/`grupp`. Du bekräftar varje par.
   - Visa valda egenskaper bara för läsning. Standard: `anpassningar`, `behov`, `styrkor`, `svårigheter`, `mål`, `åtgärder` och egna tillagda fält.
   - Visa ALDRIG personnummer, diagnoser, telefon, e-post, vårdnadshavare eller betyg (kan väljas, men är avkryssade från början).
   - Läs fälten direkt från filen utan att spara dem.
   - Skriv loggfiler (`typ: elevlogg`) med egenskaperna `elev` (länk), `klass`, `grupp`, `antal_positiva`, `antal_negativa`, `negativa_30_dagar`, `senaste_händelse`, `vanligaste_beteende` och `att_följa_upp`.
3. **Åtgärder:**
   - Åtgärdsbank per beteende: ett startpaket som du fyller på.
   - Situationsplaner per elev ("när X, gör 1, 2, 3"), som visas när du loggar just det.
   - En trappa med regler du själv ställer in (t.ex. 3 gånger på 2 veckor ger förslag om samtal). Skolans rutiner läggs in när de är kända.
   - En kopieringsknapp till Obsidian-fältet `åtgärder`.
4. **Mönster:**
   - Effekt efter en åtgärd.
   - Förslag till bänkplaceringen: "Ska inte sitta med" när två elever ofta är inblandade tillsammans. Du bekräftar själv.
