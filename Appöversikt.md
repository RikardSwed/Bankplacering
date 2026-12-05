# Bänkplacering – så fungerar appen

Teknisk och funktionell översikt. Skriven för Rikard och för Claude i kommande trådar. Uppdateras när appen ändras. Innehåller inga elevuppgifter.

**Version:** 2.9.0 (2026-12-05)
**Var:** webbappen ligger på GitHub Pages. Arbetskopian finns i `Claude Access/Bankplacering/`.

## Arbetsflöde vid ändringar
- Claude skriver de ändrade filerna direkt i `Bankplacering/` på datorn. Efter varje ändring meddelar Claude vilka filer som ska upp på GitHub, det nya versionsnumret och ett commit-meddelande.
- Versionen höjs på fyra ställen samtidigt:
  - `APP_VERSION` och `CHANGELOG` i `js/app.js`
  - `version.json`
  - `?v=` i `index.html` (på alla filer, så att webbläsarens cache töms)
- Bara det appen behöver ska upp på GitHub. Dokumentationsfilerna (`Appöversikt.md`, `Plan – Elevlogg.md`) ska inte dit.
- Guidebilderna (`img/guide/*.jpg`) tas automatiskt med exempeldata. Bildstorlekarna står i `SIZES` i `js/guide.js` och måste stämma med bilderna.

## Filer
| Fil | Innehåll |
|---|---|
| `index.html` | Skal: menyrad (Hem, Elevlogg, Resultat, Lottning, Grupprum, Klasser, Klassrum, Sparade, Data, Guider), `<dialog id="modal">` och toast. Laddar skripten i ordning. |
| `css/style.css` | All stil. Nyare delar ligger sist, märkta med version (t.ex. `/* v2.1 … */`). |
| `js/lottning.js` | Lottningsmotorn: geometri (bänkar, platser, bänkkompis, sidogrannar, "nära"), poängsättning, simulated annealing, analys och flytt av placering till annat rum. Global `Lottning`. |
| `js/import.js` | Tolkning av import: text, tabeller (TSV med citattecken), kolumngissning, fritext → vill/inte/plats, namnmatchning (smeknamn, stavfel, alias). `window.Import`. |
| `js/app.js` | Huvudappen: lagring, hemskärm, lottning, klasser, klassrum, sparade, data, versionsmeny. Exponerar `window.BP` (S, ui, save, render, toast, esc, uid, klass, room, roomGrid, openPicker …). |
| `js/importvy.js` | Importfönstret: förhandsgranskning, Att reda ut, gula namn, rätta namn, kolumner, granska senare. `window.ImportUI`. |
| `js/grupprum.js` | Grupprum: grupper, lediga rum, rumslottning, grupprumsplan (veckodagar, sal och lediga rum per lektionsdag), skjut fram, registrera tidigare, skriv ut och kopiera, cirkulationsschema. `window.Grupprum`. |
| `js/elevlogg.js` | Elevlogg (se nedan). `window.Elevlogg`. |
| `js/obsidian.js` | Koppling till Obsidian-valvet (se nedan). `window.Obsidian`. |
| `js/resultat.js` | Resultat från Trelson till elevfilernas metadata (se nedan). `window.Resultat`. |
| `js/guide.js` | Guidesidan med avsnitt, bilder och vanliga frågor. `window.Guide`. |
| `js/vendor/xlsx.core.min.js` | SheetJS för Excel. Laddas först när den behövs. |

## Lagring – allt stannar i webbläsaren
- **`localStorage['bankplacering-v1']`**, objektet `S`:
  - `rooms[]`: klassrum med bänkar och `groupRooms`
  - `classes[]`: klasser med `students[]` (id, `name` = visningsnamn, `fullName` = hela namnet från Obsidian, `autoName` = appen sköter kortnamnet (förnamn, med efternamnets första bokstav vid krock), kön, önskemål, inte med, plats, svar, granska), `aliases` (smeknamn → elev-id), `unresolved`, `maxWishes`, `grDays`/`grLessons` (grupprumsplanering)
  - `results[]`: sparade placeringar
  - `current`: aktuell lottning
  - `gr`: grupprumsläget (`cur`), `perClass` (grupper, placering och rum per klass, som återställs när man byter tillbaka), `groupSets[]` (namngivna sparade grupper: `classId`, `name`, `groups`) och `history[]` med tillfällen (genomförda och `planned`)
  - `log`: elevloggens inställningar (`subjects`, `behaviors`, `contexts` + `ctxV`, `actions`, `classSubject`, `classSource`, `obs`)
  - `log.obs`: Obsidian (`links`: elev-id → sökväg till elevfilen, `logFiles`: elev-id → loggfilens namn (fast, så att inbäddningar inte går sönder), `fields`: vilka fält som visas, `classMap`: Obsidian-klassnyckel → klass-id i appen, `'new'` eller `'skip'`, `folder`, `writeLogs`, `vaultName`)
- **`localStorage['bankplacering-v1-ui']`**: vyläge (flik, sortering, sparade kolumnordningar för import m.m.).
- **IndexedDB `bankplacering-obsidian`** (store `kv`): valvets mapphandtag (`vault`), så att kopplingen finns kvar mellan besöken.
- **IndexedDB `bankplacering-elevlogg`**, store `entries`: själva elevloggen.
- **`localStorage['bankplacering-backup-meta']`**: `changedAt`, `lastAt`, `lastFile`, `error` för den automatiska säkerhetskopian. Ligger utanför `S`, så att skrivningen inte räknas som en ändring.

### Säkerhetskopior
- **Format** (både automatiskt och under Data): `{ app: 'bankplacering-backup', version: 1, appVersion, created, state: S, entries: [elevloggen] }`. Data-fliken kan också läsa äldre filer, som bara är `S`.
- **Automatiskt** (`obsidian.js`):
  - `BP.save()` och `markDirty` anropar `Obsidian.changed()`. Efter ungefär 60 s skrivs `<folder>/Säkerhetskopior/bankplacering-ÅÅÅÅ-MM-DD.json` (en fil per dag, som skrivs över under dagen).
  - Skrivning sker också direkt vid `visibilitychange` → hidden, och när valvet kopplas eller tillåts igen om något väntar.
  - `prune` sparar de 14 senaste dagfilerna och de 3 senaste `fore-aterstallning-*.json`.
  - `restoreBackup` sparar först en kopia av det som finns (*före återställning*) och kör sedan `BP.replaceState` och `Elevlogg.replaceAll`.
  - Mappnamnet kan ändras med `S.log.obs.bkDir` (används i testerna, eftersom OPFS inte klarar å/ä/ö).
- **Hemskärmen** (`homeBackup`) visar status: inte kopplad / Tillåt igen / senast sparad.
- Elevloggens egen nedladdning (bara loggen) finns kvar under ⚙️ Inställningar.
- Allt pekar på **elev-id**, inte namn. Därför följer önskemål, placeringar, grupprum och logg med när ett namn rättas.

## Grupprumsplanen – skjut fram (`js/grupprum.js`)
- **Hela lektionen föll bort** (`postpone`): tillfället får nästa datum i planen, och varje senare tillfälle får datumet efter sig. Det sista får ett nytt datum (`planStep`).
- **Bara vissa grupper** (`postponeGroups`, dialogen `openPostponeDialog`):
  - Planen ses som en kö av *grupprumsturer*, där varje grupp i ett grupprum är en tur och varje tillfälle har ett antal platser.
  - De valda grupperna flyttas till klassrummet i tillfället och ställs först i kön.
  - Varje senare tillfälle fylls sedan med sina egna platser (samma rum som förut), i köordning (`fillSlots`). Samma elev kan aldrig hamna i två rum samtidigt.
  - Övriga sitter i klassrummet med sina grupper (`withMain`).
  - Det som blir över läggs i nya tillfällen sist i planen. Datumet tas från nästa lektionsdag (`nextLessonDate`, med `grDays`), och sal och lediga rum från `grLessons`.
  - Nya tillfällen får `extraSlots`, så att deras lediga platser fylls på först nästa gång.
  - Satt ingen kvar i grupprum tas tillfället bort. Annars kan det markeras som genomfört.
  - ↷ finns också på genomförda tillfällen; då gäller kön hela planen.

## Elevlogg (`js/elevlogg.js`)
Posterna i `entries` har ett fält `kind` som anger typen:
- `neg` och `pos` är händelser. De har fälten `studentId`, `others[]` (inblandade), `classId`, `subject`, `date`, `ts`, `created`, `behaviorId`/`behaviorLabel`, `context[]` (situation precis innan), `response` (`''`/`direct`/`again` (slutade en stund men gjorde om det)/`after`/`not`), `action`, `note`, `followUp`/`followDone`, `neighbors[]` (bänkgrannar enligt placeringen) och `placement`.
- `rel` är en relationsinsats (`note`).
- `relrate` är en relationsbedömning (`level` 1–4) och bildar historiken.
- `profile` (id `profile:<elev-id>`) innehåller `level`, `levelDate`, `interests`, `plans` (beteende-id → text), `planDates` (beteende-id → tidpunkt), `ladderDone` (regelnyckel → tidpunkt) och `ladderLog[]` (`key`, `ts`, `text`).

Flikar:
- **Lektion:** klass och ämne, bänkkartan (aktuell lottning eller senast sparad placering) och dagens poster.
- **Händelser:** utgår från beteendet. Visar antal, jämförelse med perioden innan, situation, veckodag, tid, ämne, klass, tillsägelse, använda åtgärder och åtgärdsbanken.
- **Elev:** utan val visas en lista att fälla ut (`studentSummary` och `studentDetail`), med alla elever som har anteckningar eller alla elever i en vald klass. Väljs en elev visas `studentDetail` direkt: statistik, relationskort, trappa, planer, effekt och tidslinje (inklusive *inblandad*).
- **Klass:** utan val visas en lista med klasser att fälla ut. Väljs en klass visas `classDetail`: vanligast, tabell med elever och beteenden, par som ofta är inblandade tillsammans, elever utan anteckningar, vecka för vecka.
- **Tid:** 1, 2 eller 4 veckor (`st.nWeeks`) och dagvy.
- **Att uppmärksamma** (`attention(k)`, `attentionHTML`):
  - Gäller bara klasser med händelser de senaste `cfg().attnDays` dagarna (förval 21, 0 = av).
  - `onlyNeg` = negativa men inga positiva. `quiet` = inget alls, varken som huvudperson, inblandad eller relationsinsats.
  - Visas i lektionsläget (kan döljas för sessionen) och sist i `classDetail`. Antalet `onlyNeg` syns på hemskärmen (`summary().attn`).
  - Klick öppnar `openEntry(sid, null, 'pos')`.
- **Inför möte** (`openMeeting`, `meetingDoc`):
  - Utskriftsfönster med valbara delar (`MEET_PARTS`) och period.
  - Andra elevers namn ersätts från början med "en klasskamrat". Lärarens fritext ändras inte.
  - `effectData` delas med `effectCard`.
- **Relation:** bedömning per elev och förslag om att bygga relation.
- **Trappa:** förslag från trappan, per klass, med ✓ Gjort.
- **Inställningar:** beteenden (per ämne), situationer, allmänna åtgärder, ämnen, ämne per klass och säkerhetskopia.

Regel för relationsförslag: förslag ges om något av följande gäller:
- bedömningen är *svag* eller *osäker*,
- eleven har ≥ 3 negativa på 30 dagar och ingen relationsinsats på 21 dagar,
- relationen är obedömd och eleven har ≥ 2 negativa på 30 dagar.

**Trappan** (`S.log.ladder[]`) har regler med fälten `type`, `count`, `days`, `suggestion` och `off`. Det finns tre typer:
- `same`: samma beteende. Regelnyckeln är `regel-id:beteende-id`.
- `any`: alla negativa.
- `notcorrected`: rättade sig inte vid tillsägelse.

`ladderFor(elev)` räknar negativa händelser inom `days` dagar som skett efter senaste ✓ Gjort (`ladderDone`). **Effekt** jämför antalet före och efter planens datum eller ✓ Gjort, under lika många dagar. Paret "ofta inblandade tillsammans" räknas från `others` i negativa händelser, och knappen lägger eleverna i varandras `avoid`.

Åtgärdsbanken har typerna `stund` (i stunden), `forebygg` (förebygga) och `relation`. `behaviorId: ''` betyder att åtgärden är allmän.

## Obsidian (`js/obsidian.js`)
- Mappen väljs med `showDirectoryPicker` (fungerar bara i Chrome och Edge). Handtaget sparas i IndexedDB. Vid nästa besök kan `requestPermission` behövas, och då visas knappen *Tillåt igen*.
- **Läsning:** appen går igenom valvet (utom dolda mappar och loggmappen), läser frontmatter (de första 16 kB) och plockar ut filer med `typ: elev`. Av dem sparas bara sökväg, namn, `klass` och `grupp` i minnet, för matchningen.
- **Förhandsgranskning (`planClass`/`applyClass`):** varje fil får ett förslag: en befintlig elev (via matcher), en ny elev, eller "osäker" när flera filer passar samma elev. Läraren ändrar i rullistan (`pending`, sparas bara under sessionen) och kan bocka ur filer (`S.log.obs.excluded`). Inget ändras förrän läraren trycker *Importera*. Därefter sätter `setFullName` hela namnet och lägger till hela namnet som alias, och `shortNames` räknar om kortnamnen.
- **Klassvis import:** filerna grupperas efter `klass` (`Import.classKey`). Läraren väljer appklass, *ny klass* eller *hoppa över* för varje Obsidian-klass (`classMap`). Förslaget är en appklass vars namn slutar på samma nyckel. *Importera klassen* (`importClass`) gör följande:
  - entydiga träffar från `Import.matcher` kopplas,
  - osäkra träffar lämnas för manuellt val,
  - filer utan träff blir nya elever.
  
  Under *Elever* kan läraren välja själv, med alternativen *+ Lägg till som ny elev*, *Använd Obsidian-namnet* och *… för alla*. Det gamla namnet blir alias.
- **Visning:** `fieldsFor(id)` läser elevens fil direkt varje gång och returnerar bara tillåtna fält. Känsliga fält (`SENSITIVE`) är av från början. Fälten visas i kortet *Från Obsidian* på elevens sida, och anpassningar/åtgärder/behov visas i anteckningsrutan.
- **Skrivning:** `Elevloggar/<namn> – logg.md` med egenskaperna `typ: elevlogg`, `elev` (länk), `klass`, `app-id`, `antal_positiva`, `antal_negativa`, `negativa_30_dagar`, `senaste_händelse`, `vanligaste_beteende`, `att_följa_upp`, `relation` och `uppdaterad`. Innehållet består av relation, planer och logg per månad (`Elevlogg.studentExport`). Filen skrivs om ungefär 0,8 s efter varje ändring som berör eleven (`markDirty`), och knappen *Skriv alla loggfiler nu* skriver alla.
- **Elevfilerna** ändras bara från Resultat-delen, och då bara ett fält, efter förhandsgranskning och med en kopia först (se nedan). `vault` exponerar `ok`, `linkOf`, `readText`, `writeText`, `backupStudentFile`, `readTypes` och `writeTypes`.
- Testmiljön (Playwrights Chromium med det privata filsystemet OPFS) klarar inte å/ä/ö eller tankstreck i filnamn, och kraschar när ett sparat handtag läses tillbaka. Riktiga mappar i Chrome klarar båda.

## Resultat (`js/resultat.js`)
- **Inklistring från Trelson (`parse`):** för varje rad som ser ut som `poäng/max` letar appen uppåt efter e-post (en rad med `@`) och namnraden. Namnraden `Förnamn Efternamn 7B Skola 7-9` delas vid klasstoken (`/^\d{1,2}[A-Za-zÅÄÖåäö]{1,3}$/`). Allt annat ignoreras. Texten läses in direkt vid inklistring.
- **Klass (`pickClass`):** en appklass vars namn innehåller klasstoken (t.ex. "Engelska 7B"). Annars väljs klassen där flest namn känns igen.
- **Matchning (`autoMatch`), i den här ordningen:**
  1. sparad `s.email`
  2. exakt namn mot `name`, `fullName`, den länkade filens namn och klassens alias
  3. för- och efternamn
  4. bara förnamnet ("gissad", visas gult)
  
  En elev som matchas två gånger blir omatchad. Manuella val (`sess.choice`) sparas som alias när de skrivs. E-posten sparas på eleven (`s.email`).
- **Serier (`seriesOf`, `collectSeries`, `nextKey`):** `<namn> <n> max <m>` eller `<namn> <n>`. Fälten samlas från klassens elevfiler och `.obsidian/types.json`, och jämförs utan hänsyn till stor eller liten bokstav. Nästa nummer räknas på klassens egna filer. Stilen (t.ex. `Läxa` eller `läxa`, `max` eller `Max`) tas från det senaste fältet i klassens filer.
- **Skrivning (`setProp`):** bara raden för fältet ändras. Ett befintligt fält jämförs utan hänsyn till stor eller liten bokstav, och fältets egen stavning behålls. Ett nytt fält läggs efter det sista fältet i samma serie, annars sist i frontmattern. BOM och CRLF bevaras, och saknas frontmatter skapas en. Poängen skrivs som ett tal utan citattecken.
- **Före skrivning:** filen läses igen och en kopia sparas i `<loggmapp>/<Säkerhetskopior>/elevfiler/<ÅÅÅÅ-MM-DD HHMM>/<sökväg med ' - '>.md.bak`. Ändelsen `.bak` gör att Obsidian inte indexerar kopian, eftersom den annars skulle dyka upp som en extra elev i Bases.
- **types.json (`addNumberType`):** fältet läggs till som `number` om det saknas (oavsett stor eller liten bokstav). Filen skrivs med `JSON.stringify(obj, null, 2)`, vilket ger exakt samma format som Obsidians. En kopia tas först.
- **Varning:** läraren måste bocka i *Obsidian är stängt*. Obsidian kan annars spara över både elevfilerna och `types.json` från minnet.
- **Lagring:** `S.res = { history: [{ at, classId, key, n, missing }], lastSeries }`.

## Kommande
Se [[Plan – Elevlogg]] och [[Plan – Resultat och bedömning]].
