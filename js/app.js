/* Bänkplacering – gränssnitt och lagring */
(() => {
  'use strict';

  const KEY = 'bankplacering-v1';

  // ---------- Version och uppdateringar ----------
  // Höj APP_VERSION och version.json tillsammans vid varje ny version.
  const APP_VERSION = '3.17.0';
  const CHANGELOG = [
    { v: '3.17.0', date: '2026-12-15', items: [
      'Grupprum: Samma grupper som … – välj en tidigare lottning (genomförd eller planerad) och hämta dess grupper med samma namn. Sedan väljer du grupprum, dagar och datum och lottar som vanligt.'
    ] },
    { v: '3.16.0', date: '2026-12-15', items: [
      'Grupprum, ⇄ Flytta elev: markera flera elever och flytta dem på en gång. Grupperna visas med sina elever, och flytten sker direkt när du klickar på gruppen.',
      'Från och med är förvalt till nästa tillfälle som inte har passerat. Passerade tillfällen är märkta.',
      'Planen visar också vilka grupper som är kvar i klassrummet.'
    ] },
    { v: '3.15.0', date: '2026-12-11', items: [
      'Skriv till Obsidian: bara bedömnings-, feedback- och klassanalysfiler vars innehåll har ändrats skrivs om. Elevfilerna skrivs och kopieras bara när ett fält faktiskt ändras. Det du har ändrat i Obsidian, till exempel ikryssad uppföljning, och datumet ligger kvar.'
    ] },
    { v: '3.14.0', date: '2026-12-11', items: [
      'Bedömning: Hämta från tidigare uppgift fyller i namn, texttyp, uppgiftsbeskrivning, fokusområden och beställning. Skriver du namnet på en tidigare uppgift fylls resten i av sig självt. Allt går att ändra efteråt.'
    ] },
    { v: '3.13.1', date: '2026-12-11', items: [
      'Väljer du eleven själv för en ny text och eleven redan har en bedömd text, tar den nya texten över den gamla kodens plats. Den gamla texten tas bort och svaret märks som gammalt.'
    ] },
    { v: '3.13.0', date: '2026-12-11', items: [
      'Bedömning: en ny text från en elev som redan finns behåller sin kod, så att svaret aldrig hamnar hos fel elev. Ändrade texter märks ⚠ ny text, gammalt svar.',
      'Nya texter får aldrig en kod som redan har ett svar.',
      'Valet Bara texter som saknar svar eller har ändrats: paketet innehåller bara dem och beställer ingen ny klassanalys.'
    ] },
    { v: '3.12.0', date: '2026-12-11', items: [
      'Bedömning med betyg: valet Texterna kan vara ofärdiga. Claude avgör färdig/ofärdig. Ofärdiga texter får prognos och språknivå, och elevfeedbacken påverkas inte.',
      'Prognosen skrivs i elevfilen som Text – prognos – uppgift. Ett gammalt Text – uppgift för samma text tas bort, och bara profilfälten sentences och words uppdateras.',
      'Bedömningsfilen får textprognos, Prognos nivå, språkbetyg och Språknivå. Klassanalysen listar prognoserna för sig.'
    ] },
    { v: '3.11.0', date: '2026-12-11', items: [
      'Veckoschema under Elevlogg → 🗓 Schema: veckodag, tid, klass, ämne, jämna/udda veckor och placering per lektion.',
      'Under en pågående lektion väljs klassen, ämnet och placeringen automatiskt i ✏️ Lektion.',
      'Händelser kopplas till rätt lektion även när de skrivs in senare samma dag. Datum, tid och lektion går att ändra i formuläret.',
      'Rådande placering per klass kan ställas in under Schema.'
    ] },
    { v: '3.10.0', date: '2026-12-07', items: [
      'Elevlogg: sammanhanget Arbete i grupprum, förvalt när eleven sitter i grupprum enligt dagens plan, och en ny flik 🏠 Grupprum med alla händelser i grupprum per elev.',
      'Grupprum: ⛔ Inte i grupprum just nu – eleven stannar i klassrummet medan gruppen går, och flyttas ut ur kommande tillfällen.',
      'Grupprum: ⇄ Flytta elev – flytta enstaka elever mellan grupper i en befintlig plan utan att lotta om.',
      'Bedömning: feedbackstil 1 Enkel, 2 Mellan eller 3 Formaterad för 📋-knappen, med förhandsvisning. Alla tre skrivs till Obsidian.'
    ] },
    { v: '3.9.0', date: '2026-12-07', items: [
      'Fokusområden: ett gemensamt bibliotek för bedömning och formativ feedback – Writing checklist, Paragraphs och nya Linking words (åk 7–8) med din genomgång inlagd.',
      'Välj flera fokusområden i samma uppgift. Delarna bedöms 0–2 och blir egenskaper, uppföljningslista och klasstabell.',
      'Med betyg: motiveringen beskriver nivån inom varje område, och eleven får specifik feedback inom områdena – eller bara inom områdena, så att betyget är till dig och eleven får formativ feedback.',
      'Egna fokusområden: klistra in genomgången för något ni precis har gjort, och välj det i alla uppgifter.'
    ] },
    { v: '3.8.0', date: '2026-12-07', items: [
      'Elevlogg: en negativ händelse kan markeras som avvisning från lektionen – hur länge, vart, hur det gick (kan fyllas i senare) och vem som fått veta.',
      'Ny flik 🚪 Avvisningar med statistik per elev, klass, orsak, situation, resultat, längd, veckodag, tid på dagen och vecka.',
      'Antal avvisningar syns i elev- och klassvyn, i sammanställningen inför möte och i elevens loggfil i Obsidian.'
    ] },
    { v: '3.7.0', date: '2026-12-07', items: [
      'Paketet tar med elevens tidigare betyg och prognosbetyg från elevfilen i Obsidian (bara bokstaven) som jämförelse, bredvid tidigare bedömda texter.'
    ] },
    { v: '3.6.0', date: '2026-12-07', items: [
      'Misstänkt AI-text: Claude flaggar (nej, delvis, hela) med säkerhet, citat och motivering – vid delvis även en bedömning utan den misstänkta delen.',
      'Elevens tidigare nivå följer med i paketet (bara siffror) som jämförelse.',
      'I granskningen väljer du Räkna hela texten (förval), Räkna utan misstänkt del eller Avvakta.',
      'Bedömnings- och feedbackfilen får AI-misstanke, AI-säkerhet och AI-beslut samt ett avsnitt i lärardelen. Elevfeedbacken nämner aldrig AI.'
    ] },
    { v: '3.5.0', date: '2026-12-07', items: [
      'Formativ feedback kan nu ha fokus Paragraphs (åk 7–8): topic sentence, supporting sentences, on topic, concluding sentence, linking words och nytt stycke – med samma begrepp som i genomgången.',
      'Varje del får 0–2 (saknas, delvis, fungerar), som kan ändras i granskningen och skrivs som egenskaper (Par topic …) i feedbackfilen.',
      'Klassanalysen visar hur många elever som klarar varje del.'
    ] },
    { v: '3.4.0', date: '2026-12-07', items: [
      'Formativ feedback med Writing checklist: Claude citerar meningen med felet i fetstil och skriver koden under, utan att ge svaret.',
      'Välj koder, högsta antal markeringar, korta tips och positiv mening per uppgift.',
      'Kopiera feedbacken med formatering direkt till elevens Google-dokument.',
      'Feedbackfil per elev i Obsidian med uppföljningslista och antal markeringar per kod, och klassanalys med de vanligaste koderna.'
    ] },
    { v: '3.3.0', date: '2026-12-07', items: [
      'Startsidan visar hur mycket lagring appen använder, och varnar när den lilla lagringen börjar bli full.',
      'Knappen Skydda mot rensning ber webbläsaren att aldrig rensa appens data.'
    ] },
    { v: '3.2.0', date: '2026-12-07', items: [
      'Hela namnet går att rätta i klasslistan: klicka på det grå namnet under förnamnet.',
      'Under 📓 Obsidian visas Använd filens namn när namnet i appen skiljer sig från elevfilens namn.',
      'Byter en elevfil namn i Obsidian kan eleven kopplas om till den nya filen.'
    ] },
    { v: '3.1.3', date: '2026-12-07', items: [
      'Varje klass får en egen mapp per uppgift, t.ex. Bedömningar/A letter to my teacher – 7A/, så att två klasser med samma uppgift inte hamnar i samma mapp.'
    ] },
    { v: '3.1.2', date: '2026-12-07', items: [
      'Klassanalysen heter nu 00 Klassanalys – …, så att den ligger först i mappen.'
    ] },
    { v: '3.1.1', date: '2026-12-07', items: [
      'Bedömningsfilerna heter nu <Elev> – <uppgift>.md, så att de aldrig får samma namn som elevfilen.',
      'Länken till eleven skrivs med hela sökvägen.',
      'Filer med det gamla namnet byts ut automatiskt när du skriver igen, och en kopia sparas först.',
      'Klassanalysen får klassens namn i filnamnet, så att två klasser med samma uppgift inte skriver över varandra.'
    ] },
    { v: '3.1.0', date: '2026-12-05', items: [
      'Bedömning omgång 2: <b>klistra in Claudes svar</b>, granska och ändra betyg, nivå, delpoäng och feedback, och <b>skriv till Obsidian</b> – en bedömningsfil per elev (länkad till eleven), fältet <i>Text – uppgiften</i> och profilfälten <i>Skriv content/structure/sentences/words</i> i elevfilen, och klassanalysen som egen fil.',
      'Bedömning: en lista med ord som alltid byts ut i alla uppgifter (skola, kommun, byar). Skolans namn från Trelson läggs till automatiskt.',
      'Bedömning: känsliga meningar känns igen även när orden är felstavade. 30 texter per paket som standard. Ensamma sidnummer och halva frågor från PDF:en städas bort.',
      'Bedömning: paketet ber nu också om <i>Färdighet åk 9</i>, för att kunna följa utvecklingen över åren.'
    ] },
    { v: '3.0.0', date: '2026-12-05', items: [
      'Ny del: <b>📝 Bedömning</b> (omgång 1). Skapa en uppgift, läs in elevtexter från Trelson (kopiera ur PDF:en), enstaka texter eller Word- och zip-filer från Google Drive. Appen anonymiserar texterna – namn, smeknamn och känsliga meningar – och gör ett paket att klistra in hos Claude. Nyckeln mellan kod och elev stannar på datorn.',
      'Bedömning: dina frågor i elevernas dokument känns igen och skickas som markeringar, och radbrytningar från PDF:en lagas.',
      'Säkerhetskopian innehåller nu också bedömningsuppgifterna.'
    ] },
    { v: '2.9.1', date: '2026-12-05', items: [
      'Resultat: <b>🔗 Koppla till …</b> när en elev inte är kopplad till sin elevfil – appen hittar filen med samma namn som i Trelson.',
      'Resultat: elever som har bytt klass hittas ändå, på e-post eller hela namnet, och poängen skrivs i deras vanliga elevfil. Listan att välja elev i visar också andra klasser.'
    ] },
    { v: '2.9.0', date: '2026-12-05', items: [
      'Ny del: <b>📊 Resultat</b>. Klistra in resultatlistan från Trelson – appen hittar eleverna och poängen, föreslår nästa fält i serien (t.ex. <i>Läxa 5 max 14</i>) och skriver poängen i elevernas filer i Obsidian, efter förhandsgranskning och med en kopia av varje fil först.',
      'Resultat: visar vilka i klassen som saknar resultat, och kommer ihåg elevernas e-post från Trelson så att de känns igen direkt nästa gång.'
    ] },
    { v: '2.8.0', date: '2026-12-03', items: [
      '<b>Automatisk säkerhetskopia</b> av allt – också elevloggen – i <i>Elevloggar/Säkerhetskopior</i> i ditt Obsidian-valv. En fil per dag, de senaste 14 dagarna sparas. Hemskärmen visar när den senaste sparades, och under 📓 Obsidian kan du återställa.',
      'Data: säkerhetskopian du laddar ner innehåller nu också elevloggen.',
      'Elevlogg: <b>☀️ Att uppmärksamma</b> – elever med bara negativt, eller inget alls antecknat, de senaste 21 dagarna. Klicka på ett namn för att skriva upp något positivt.',
      'Elevlogg: <b>🖨 Inför möte</b> – en sammanställning per elev att skriva ut eller spara som PDF. Andra elevers namn döljs från början.'
    ] },
    { v: '2.7.0', date: '2026-12-03', items: [
      'Grupprum: <b>↷ Skjut fram</b> kan nu skjuta fram bara de grupper som inte fick sitta i grupprum vid ett tillfälle. De får nästa lediga grupprumsplats i planen – oavsett rum – och resten flyttas fram ett steg.',
      'Grupprum: ↷ finns också för tillfällen som redan markerats som genomförda.'
    ] },
    { v: '2.6.0', date: '2026-12-03', items: [
      'Elevlogg: nytt val vid tillsägelse – <b>Slutade en stund – men gjorde om det</b>.',
      '<b>👤 Elev</b> visar en lista utan att du behöver välja: alla elever med anteckningar (eller alla i en vald klass). Fäll ut en elev för att se allt. Välj klass och elev för att bara se en.',
      '<b>👥 Klass</b> visar på samma sätt alla klasser med anteckningar – fäll ut en klass, eller välj en.',
      '<b>📅 Tid</b>: välj att se 1, 2 eller 4 veckor åt gången.'
    ] },
    { v: '2.5.0', date: '2026-12-03', items: [
      'Elevlogg: <b>📶 Trappan</b> – regler som ger förslag när något upprepas, t.ex. "samma beteende 3 gånger på 14 dagar → enskilt samtal". Du ställer in reglerna själv under Inställningar. Förslagen syns i lektionsläget, på elevens sida och på hemskärmen.',
      '<b>✓ Gjort</b> på ett förslag – trappan börjar räkna om, och <b>📈 Effekt</b> på elevens sida visar om det blev färre händelser efteråt. Effekten visas även för planer per elev.',
      'Klassvyn visar elever som <b>ofta är inblandade tillsammans</b> – med en knapp som gör att bänkplaceringen håller isär dem.',
      'Händelser: visar i vilka <b>situationer</b> negativa händelser oftast sker, med förebyggande tips.'
    ] },
    { v: '2.4.0', date: '2026-12-03', items: [
      'Obsidian: <b>förhandsgranska</b> varje klass innan import – se vilken elev i appen varje fil kopplas till (förslag utifrån namn, även när Obsidian har för- och efternamn), vilka som blir nya, och ändra.',
      'Obsidian: <b>bocka ur filer</b> som inte är elever (t.ex. anteckningsfiler för klassen) eller elever som inte ska med. Inget ändras förrän du trycker Importera.',
      '<b>För- och efternamn</b>: hela namnet från Obsidian sparas på eleven, men appen visar bara förnamnet – med efternamnets första bokstav om två i klassen har samma förnamn (t.ex. "Alva B" och "Alva E"). Hela namnet syns i klasslistan.'
    ] },
    { v: '2.3.0', date: '2026-12-03', items: [
      'Obsidian: elevfilerna visas nu <b>klass för klass</b>. Välj vilken klass i appen varje Obsidian-klass hör till, skapa en ny klass, eller <b>hoppa över</b> gamla klasser. <b>Importera klassen</b> kopplar alla elever på en gång och lägger till de som saknas.',
      'Obsidian: "+ Lägg till som ny elev" och "Använd Obsidian-namnen för alla".',
      'Grupprum: grupperna <b>finns kvar för varje klass</b> när du byter klass och kommer tillbaka.',
      'Grupprum: <b>💾 Spara grupperna</b> med ett namn och hämta dem igen senare.'
    ] },
    { v: '2.2.0', date: '2026-12-03', items: [
      'Elevlogg: koppling till ditt <b>Obsidian-valv</b> (Chrome/Edge). Appen hittar elevfilerna (<code>typ: elev</code>), föreslår vilken elev varje fil hör till och visar valda fält – t.ex. anpassningar – på elevens sida och när du antecknar. Appen skriver aldrig i dina filer.',
      'Appen skriver en egen <b>loggfil per elev</b> i mappen Elevloggar i valvet, med egenskaper för Bases och loggen månad för månad.',
      'Känsliga fält (personnummer, diagnoser, kontaktuppgifter, betyg) visas inte om du inte själv kryssar i dem.',
      'Nya situationer att välja: <b>Läxförhör</b> och <b>Prov</b>.',
      'Planer per elev kan kopieras (📋) för att klistras in i Obsidian.'
    ] },
    { v: '2.1.0', date: '2026-12-02', items: [
      'Elevlogg: ny flik <b>⚡ Händelser</b> – utgå från vad som hänt i stället för vem. Se hur ofta, jämfört med perioden innan, vilka situationer, veckodagar och tider – och vilka elever om du vill.',
      '<b>Vad hände precis innan?</b> – kryssa i situationen när du antecknar (genomgång, otydlig instruktion, svår uppgift …). Det visar vad som kan förebyggas.',
      '<b>Åtgärdsbank</b> per beteende i tre sorter: <i>i stunden</i>, <i>förebygga</i> och <i>relation</i>. Ett startpaket finns, och du fyller på. Förslag i stunden visas när du antecknar.',
      '<b>🤝 Relation</b>: bedöm relationen med varje elev, skriv intressen och spara relationsinsatser. Appen föreslår vilka du behöver bygga relation med.',
      '<b>Planer per elev</b>: "när eleven gör X, gör jag …" – planen visas när du antecknar just det beteendet för eleven.'
    ] },
    { v: '2.0.0', date: '2026-12-02', items: [
      'Ny <b>hemskärm</b> med ingångar till alla delar av appen. Allt som fanns tidigare finns kvar som förut.',
      'Ny del: <b>Elevlogg</b>. Skriv upp vad som händer under lektionen – positivt och negativt – genom att klicka på eleven på bänkkartan. Tid, lektion och vem eleven satt bredvid sparas automatiskt.',
      'Välj beteende bland knappar (egna kan läggas till direkt), vem eleven var med, hur eleven reagerade på tillsägelse, åtgärd, anteckning och om det ska följas upp.',
      'Se loggen <b>per elev</b> (tidslinje, vanligaste beteenden, reaktion vid tillsägelse, oftast tillsammans med), <b>per klass</b> (vad som utmärker sig, elever × beteenden, vecka för vecka) och <b>per tid</b> (veckovy och dagvy).',
      'Beteenden kan gälla alla ämnen eller ett visst ämne, t.ex. idrott.',
      'Elevloggen sparas lokalt i webbläsaren och har en egen säkerhetskopia.'
    ] },
    { v: '1.14.0', date: '2026-11-29', items: [
      '<b>Sal och lediga grupprum per lektionsdag</b> när du planerar per vecka: t.ex. tisdag i en sal där bara ett grupprum är ledigt, torsdag i en annan sal. Inställningarna sparas för klassen.',
      'Rättvisan räknas över alla salar, så turerna blir jämna även när klassen har olika salar.',
      'Har lektionerna olika salar visas salen under datumet i planen, utskriften och kopian.'
    ] },
    { v: '1.13.1', date: '2026-11-29', items: [
      'Utskriften och kopian av grupprumsplanen visar inte längre "nästa" – planen kan ligga ute utan att bli fel när tiden går.',
      'I appen är <i>Nästa</i> nu den första lektionen från och med idag. Planerade lektioner vars datum passerat märks <i>Passerat</i>.',
      'Rättar du ett namn i klasslistan visas en bekräftelse, och det gamla namnet sparas som smeknamn så att importer känner igen det.'
    ] },
    { v: '1.13.0', date: '2026-11-29', items: [
      '<b>Planera per vecka</b>: välj klassens lektionsdagar (t.ex. tisdag och torsdag) och från vilken vecka till vilken – appen visar datumen och lottar alla lektionerna i ett svep. Dagarna sparas för klassen.',
      'Planen, utskriften och kopian visas <b>vecka för vecka</b> med veckodag och datum, t.ex. <i>Vecka 49 – Tisdag 1 december</i>.',
      'Datum som redan har ett tillfälle hoppas över när du planerar.'
    ] },
    { v: '1.12.0', date: '2026-11-29', items: [
      '<b>Grupprumsplan</b>: planera flera lektioner framåt. Appen lottar rum för grupperna i följd så att alla får sin tur, och lägger in tillfällena i en plan med datum (eller Tillfälle 1, 2, 3 …).',
      '<b>↷ Skjut fram</b> när en lektion faller bort – resten av planen flyttas fram ett steg. Datum kan ändras direkt, och ordningen ändras med ↑ ↓.',
      '<b>+ Registrera tidigare tillfälle</b>: lägg enkelt in grupprumstillfällen som redan varit – välj rum och klicka på eleverna.',
      '<b>🖨 Skriv ut</b> och <b>📋 Kopiera</b> planen – kopian blir en tabell när du klistrar in den i ett Google-dokument, så att eleverna kan se när de är på tur.',
      'Lottningen väger nu in hur många grupprumsturer varje elev haft totalt, så att turerna blir jämnare.',
      'Datum kan lämnas tomt, och sparade tillfällen kan ändras i efterhand (✎).'
    ] },
    { v: '1.11.3', date: '2026-11-19', items: [
      'Rättat: svar med <b>radbrytning</b> i cellen (eller citattecken) delades upp på flera rader när de klistrades in från Google Kalkylark/Excel, så att önskemål föll bort eller blev konstiga extra elever.',
      'Appen varnar om en kolumn som inte används har text som ser ut som svar – t.ex. när en fråga i formuläret ändrats och svaren hamnat i en ny kolumn.',
      'Två önskemålskolumner utan rubrikrad räknas inte längre som prioritetsordning.'
    ] },
    { v: '1.11.2', date: '2026-11-19', items: [
      '<b>Gula namn</b> (namn appen inte kunde koppla) visas nu också i väljaren när du klickar på önskemålen eller "inte med". Där kan du koppla dem till rätt elev med ett klick (<i>= Mikael</i>) eller ta bort dem (<i>× Ta bort</i>).',
      'Gula namn försvinner inte längre av sig själva när du ändrar önskemålen – de ligger kvar tills du kopplat eller tagit bort dem. Samma sak går att göra i klasslistan efter importen.'
    ] },
    { v: '1.11.1', date: '2026-11-19', items: [
      'Många namn utan kommatecken ("maja ella hugo alva", "maja lind ella hugo") delas nu upp ord för ord. Förut kunde ett enda okänt ord göra att inget alls kopplades.',
      'Importlistan har ingen egen rullning längre – hela listan syns i importfönstret.',
      'En kort förklaring av skillnaden mellan <i>Att reda ut</i> och <i>Granska senare</i>, och rader som appen kryssat i själv är märkta.'
    ] },
    { v: '1.11.0', date: '2026-11-19', items: [
      '<b>Rätta namn direkt i importen</b>: klicka på namnet i listan och skriv rätt, t.ex. om eleven skrivit sitt smeknamn ("Micke" → "Mikael Ek"). Finns eleven redan uppdateras hen, och andras önskemål med smeknamnet kopplas rätt.',
      'Det rättade namnet sparas som smeknamn i klassen (om <i>Kom ihåg mina val</i> är ikryssat), så nästa import känner igen det.',
      '<b>Antal önskemål per elev</b> kan ändras direkt i importfönstret. Appen visar hur många som önskat fler än det tillåtna.'
    ] },
    { v: '1.10.1', date: '2026-11-19', items: [
      'Eleverna i <b>Att reda ut</b> ligger kvar när du ändrar något, så att du ser resultatet. Lösta namn får en grön bock och visar ditt val. Tryck <b>✓ Klar</b> för att fälla ihop eleven (<i>Visa igen</i> öppnar den).',
      'Väljarna för önskemål, "inte med" och plats visar <b>det eleven skrev</b> högst upp – både vid importen och i klasslistan.'
    ] },
    { v: '1.10.0', date: '2026-11-19', items: [
      '<b>Ändra direkt i förhandsgranskningen</b> vid import: klicka på kön, önskemål, "inte med" eller plats – samma väljare som i klasslistan. Ändrade rutor får en blå kant.',
      '<b>Att reda ut</b> visar en ruta per elev med det eleven skrev, rullistan för varje namn och knappar för önskemål, "inte med" och plats. Det du väljer syns direkt i listan nedanför.',
      'Kön kan sättas direkt vid importen, även när det inte finns med i det du klistrar in.'
    ] },
    { v: '1.9.0', date: '2026-11-19', items: [
      'Klistra in <b>bara några celler</b> från Google Kalkylark eller Excel – även utan rubrikrad. Appen gissar vad kolumnerna innehåller utifrån cellerna (namn, klass, önskemål …).',
      'Du kan ändra vad varje kolumn är, och appen <b>kommer ihåg kolumnordningen</b> till nästa gång du klistrar in en likadan tabell.',
      'En kolumn med <b>önskemål i fritext</b> delas upp: vem eleven vill sitta med, vem eleven <i>inte</i> vill sitta med ("inte Hugo") och var i rummet ("längst bak").',
      'Förhandsgranskningen visar <b>det eleven skrev</b> bredvid appens tolkning, så att det är lätt att kontrollera.',
      'Elevens text <b>sparas</b> och syns i klasslistan (kan döljas).',
      '<b>Granska senare</b>: markera elever vid importen eller i klasslistan (🏷). De samlas i listan <i>Att granska</i> med elevens text och knappar för att rätta.'
    ] },
    { v: '1.8.0', date: '2026-11-16', items: [
      'Ny inställning vid lottningen: <b>Spridning av killar och tjejer i rummet</b> – ingen hänsyn, lite, mycket eller strikt blandat. Motverkar att alla tjejer hamnar i en del av rummet och alla killar i en annan.',
      '<b>Rangordnade önskemål</b>: för elever där förstahandsvalet är viktigast kan du rangordna önskemålen (1, 2, 3). Frivilligt per elev.',
      'Klasslistan kan <b>sorteras</b>: som de lades in, A–Ö, efter kön, eller efter hur lätta de är att placera. Namnväljaren visar namnen A–Ö eller som i klasslistan, och har en sökruta.',
      '<b>Import från Google Formulär</b> (via Excel eller kopiera–klistra in): appen gissar vad kolumnerna innehåller och du kan ändra. Önskemål i fritext ("Maja och Ella") förstås.',
      'En klasskolumn i importen: "7c" och "7C" räknas som samma klass. Importera en klass – eller alla klasser på en gång.',
      'Namn matchas oavsett stora och små bokstäver. Stavfel och smeknamn hamnar i listan <b>Att reda ut</b>, där du väljer vem som menas. Appen kan komma ihåg dina val till nästa import.'
    ] },
    { v: '1.7.0', date: '2026-11-12', items: [
      'Önskemålen har fått <b>allmänna val</b>: <i>sitta själv</i>, <i>sitta med en tjej</i> och <i>sitta med en kille</i> (vem som helst).',
      'De allmänna valen kan kombineras fritt med namngivna kamrater – t.ex. "med Maja eller Ella, annars själv". Eleven räknas som nöjd om <b>minst ett</b> av valen uppfylls.',
      '<b>Strikt</b> gäller nu alla önskemål: minst ett av elevens val måste uppfyllas.',
      'Importen förstår <code>med: Maja; en tjej; själv</code> och <code>med!:</code> för strikt.'
    ] },
    { v: '1.6.0', date: '2026-11-10', items: [
      'Importera elever <b>med alla uppgifter</b>: kön, vem de vill sitta med, vem de inte ska sitta med, plats i rummet och om de vill sitta själva – en elev per rad, t.ex. <code>Alva, t, med: Maja; Ella, plats: bak</code>.',
      'Det gamla sättet fungerar som förut: bara namn, eller namn och k/t.',
      '<b>Excel</b>: importera en .xlsx-, .xls- eller .csv-fil, eller ladda ner klassen som Excel-fil (fungerar också som mall). Det går även att klistra in direkt från Excel.',
      'Förhandsgranskning före import: se vad som läggs till och uppdateras, och få varningar om namn som inte hittas eller ord som inte går att förstå.',
      'Finns eleven redan uppdateras bara de uppgifter som står på raden.',
      'Visa klassen som text – samma format, att kopiera eller spara.'
    ] },
    { v: '1.5.0', date: '2026-11-10', items: [
      'Ny funktion: <b>Flytta till annat klassrum</b> på fliken Lottning. Placeringen som visas – även med ändringar du gjort för hand – flyttas till ett annat klassrum.',
      'Bänkkompisar hålls ihop, och varje bänk hamnar så nära samma ställe i det nya rummet som möjligt (fram/bak, vänster/höger). Låsta elever är fortfarande låsta.',
      'Har det nya rummet färre bänkar slås ensamsittande ihop först. Elever som inte får plats visas under "Saknar plats".',
      'Sparade placeringar kan flyttas direkt från fliken Sparade.',
      'Exempeldatan har fått ett andra klassrum att prova med.'
    ] },
    { v: '1.4.0', date: '2026-11-10', items: [
      'Nytt önskemål: <b>Vill sitta själv</b> – eleven får ingen bänkkompis och ingen granne precis bredvid sig. Väljs i samma ruta som önskemålen om vem man vill sitta med.',
      'Även "sitta själv" kan vara <b>strikt</b> (måste följas) eller ett vanligt önskemål.',
      'Lottningen visar hur många av dem som vill sitta själva som fick det, och varnar om det finns för få tomma platser.'
    ] },
    { v: '1.3.0', date: '2026-11-10', items: [
      'Platsönskemål: välj var i klassrummet en elev vill sitta, i ett rutnät med 3 × 3 rutor (fram/mitten/bak och vänster/mitten/höger).',
      'Varje platsönskemål kan vara <b>strikt</b> (måste följas) eller ett vanligt önskemål som appen försöker uppfylla.',
      'Knappen <i>Visa zoner</i> under Klassrum visar hur rutnätet läggs ut i just det klassrummet.',
      'Ny meny <i>Uppdateringar</i> (klicka på versionsnumret uppe till höger) som visar vilken version som körs och vad som är nytt. Appen säger till om en nyare version finns.'
    ] },
    { v: '1.2.0', date: '2026-11-05', items: ['Ny flik <i>Guider</i> med steg-för-steg-guider och skärmbilder.'] },
    { v: '1.1.0', date: '2026-11-05', items: [
      'Ny flik <i>Grupprum</i>: grupper, lediga rum, rumslottning och cirkulationsschema.',
      'Grupprum kopplas till klassrum under fliken Klassrum.',
      'Tavelvy (lärarvy/elevvy) även när man ritar klassrum.'
    ] },
    { v: '1.0.0', date: '2026-11-05', items: ['Första versionen: klassrum, klasser med önskemål och kön, bänklottning och sparade placeringar.'] }
  ];

  // ---------- Platsönskemål (3 × 3) ----------
  const POS_ROWS = ['Fram', 'Mitten', 'Bak'];
  const POS_COLS = ['vänster', 'mitten', 'höger'];
  const posLabel = i => (i === 4 ? 'Mitten' : `${POS_ROWS[Math.floor(i / 3)]} ${POS_COLS[i % 3]}`);
  const posCells = s => (s && s.pos && s.pos.cells) || [];
  function miniGrid(s) {
    const cells = posCells(s);
    return `<span class="mini" aria-hidden="true">${[...Array(9).keys()].map(i => `<i class="${cells.includes(i) ? 'on' : ''}"></i>`).join('')}</span>`;
  }
  // Allmänna önskemål som chips och som text
  function generalChips(s) {
    return (s.alone ? '<span class="chip sm alone">Sitta själv</span>' : '') +
      (s.wishGirl ? '<span class="chip sm gen-t">En tjej</span>' : '') +
      (s.wishBoy ? '<span class="chip sm gen-k">En kille</span>' : '');
  }
  function wishList(s, nm) {
    return (s.wishes || []).map(nm).concat(s.wishGirl ? ['en tjej'] : [], s.wishBoy ? ['en kille'] : [], s.alone ? ['sitta själv'] : []);
  }
  function posText(s) {
    const cells = posCells(s);
    if (!cells.length) return '';
    const rows = [0, 1, 2].filter(r => [0, 1, 2].every(c => cells.includes(r * 3 + c)));
    const cols = [0, 1, 2].filter(c => [0, 1, 2].every(r => cells.includes(r * 3 + c)));
    let t;
    if (cells.length === 3 && rows.length === 1) t = ['Längst fram', 'Mittenraderna', 'Längst bak'][rows[0]];
    else if (cells.length === 3 && cols.length === 1) t = ['Vänster sida', 'I mitten', 'Höger sida'][cols[0]];
    else t = cells.map(posLabel).join(', ');
    return t + (s.pos.strict ? ' (strikt)' : '');
  }
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const LOCK = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1zm2 0h6V7a3 3 0 0 0-6 0v3z"/></svg>';
  const UNLOCK = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M9 10h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1V7a5 5 0 0 1 9.6-2l-1.8.9A3 3 0 0 0 9 7v3z"/></svg>';

  // ---------- Lagring ----------
  const blank = () => ({ version: 1, rooms: [], classes: [], results: [], current: null, gr: { cur: null, history: [] } });
  function normalize(d) {
    const out = Object.assign(blank(), d);
    out.gr = Object.assign({ cur: null, history: [] }, d.gr || {});
    return out;
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return blank();
      return normalize(JSON.parse(raw));
    } catch (e) { return blank(); }
  }
  let S = load();
  const saveState = () => save(); // för pickers där 'save' kan bytas ut
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast('Kunde inte spara – webbläsarens minne för appen kan vara fullt. Se Lagring på startsidan.'); }
    if (window.Obsidian && window.Obsidian.changed) window.Obsidian.changed();
  }
  // Ersätter all data (återställning från säkerhetskopia)
  function replaceState(d) { S = normalize(JSON.parse(JSON.stringify(d))); save(); }

  const ui = { tab: 'hem', roomId: null, classId: null, tool: 'h', flipped: false, sel: null, moving: null, absOpen: false, resFilter: '' };
  try { Object.assign(ui, JSON.parse(localStorage.getItem(KEY + '-ui') || '{}')); } catch (e) { /* ignore */ }
  function saveUi() {
    try {
      localStorage.setItem(KEY + '-ui', JSON.stringify({ tab: ui.tab, roomId: ui.roomId, classId: ui.classId, flipped: ui.flipped, tool: ui.tool, pickSort: ui.pickSort, studentSort: ui.studentSort, rememberAlias: ui.rememberAlias, showAnswers: ui.showAnswers, importMaps: ui.importMaps }));
    } catch (e) { /* ignore */ }
  }

  const room = id => S.rooms.find(r => r.id === id);
  const klass = id => S.classes.find(c => c.id === id);

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  const fmtDate = iso => { try { return new Date(iso).toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return iso; } };
  function isoWeek(d = new Date()) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y) / 86400000 + 1) / 7);
  }

  // ---------- Klassrumsgeometri ----------
  const deskCells = d => (d.orient === 'v' ? [[d.x, d.y], [d.x, d.y + 1]] : [[d.x, d.y], [d.x + 1, d.y]]);
  function occupancy(r, ignore) {
    const m = new Map();
    r.desks.forEach(d => { if (d.id !== ignore) deskCells(d).forEach(([a, b]) => m.set(a + ',' + b, d)); });
    return m;
  }
  function fits(r, x, y, o, ignore) {
    const cells = o === 'h' ? [[x, y], [x + 1, y]] : [[x, y], [x, y + 1]];
    if (cells.some(([a, b]) => a < 0 || b < 0 || a >= r.cols || b >= r.rows)) return false;
    const occ = occupancy(r, ignore);
    return cells.every(([a, b]) => !occ.has(a + ',' + b));
  }
  function joins(r) {
    const occ = occupancy(r);
    const res = {};
    r.desks.forEach(d => {
      const j = { a: false, b: false };
      if (d.orient === 'v') {
        const T = occ.get(d.x + ',' + (d.y - 1)), B = occ.get(d.x + ',' + (d.y + 2));
        j.a = !!(T && T.orient === 'v'); j.b = !!(B && B.orient === 'v');
      } else {
        const L = occ.get((d.x - 1) + ',' + d.y), R = occ.get((d.x + 2) + ',' + d.y);
        j.a = !!(L && L.orient !== 'v'); j.b = !!(R && R.orient !== 'v');
      }
      res[d.id] = j;
    });
    return res;
  }
  function applyTemplate(r, perRow, nRows, join) {
    join = clamp(join, 1, perRow);
    const groups = Math.ceil(perRow / join);
    r.cols = perRow * 2 + (groups - 1);
    r.rows = nRows * 2 - 1;
    r.desks = [];
    for (let y = 0; y < nRows; y++) {
      let x = 0;
      for (let k = 0; k < perRow; k++) {
        if (k > 0 && k % join === 0) x++;
        r.desks.push({ id: uid(), x, y: y * 2, orient: 'h' });
        x += 2;
      }
    }
    r.cols = Math.max(r.cols, 2); r.rows = Math.max(r.rows, 2);
  }

  // Ritar klassrummet. edit = redigeringsläge med rutnät.
  function roomGrid(r, opt) {
    const flip = ui.flipped;
    const J = joins(r);
    const zones = opt.edit && ui.zones && r.desks.length ? new Map(Lottning.geometry(r).seats.map(s => [s.id, s])) : null;
    let h = `<div class="grid ${opt.edit ? 'edit' : ''}" style="--cols:${r.cols};--rows:${r.rows}">`;
    if (opt.edit) {
      for (let y = 0; y < r.rows; y++) for (let x = 0; x < r.cols; x++) {
        const dx = flip ? r.cols - 1 - x : x, dy = flip ? r.rows - 1 - y : y;
        h += `<div class="cell" data-x="${x}" data-y="${y}" style="grid-column:${dx + 1};grid-row:${dy + 1}"></div>`;
      }
    }
    r.desks.forEach(d => {
      const v = d.orient === 'v';
      let x = d.x, y = d.y;
      if (flip) { x = r.cols - 1 - x - (v ? 0 : 1); y = r.rows - 1 - y - (v ? 1 : 0); }
      let { a, b } = J[d.id];
      if (flip) [a, b] = [b, a];
      const cls = ['desk', v ? 'v' : 'h', a ? (v ? 'jt' : 'jl') : '', b ? (v ? 'jb' : 'jr') : '', ui.moving === d.id ? 'moving' : ''].join(' ');
      const seats = [0, 1].map(i => {
        if (!opt.edit) return opt.seatHTML(d.id + ':' + i);
        const z = zones && zones.get(d.id + ':' + i);
        return z ? `<div class="seat ghost zone z${z.zr}${z.zc}"><span class="zl">${z.zr === 1 && z.zc === 1 ? 'Mitten' : `${POS_ROWS[z.zr]}<br>${POS_COLS[z.zc]}`}</span></div>` : '<div class="seat ghost"></div>';
      });
      if (flip) seats.reverse();
      h += `<div class="${cls}" data-desk="${d.id}" style="grid-column:${x + 1}/span ${v ? 1 : 2};grid-row:${y + 1}/span ${v ? 2 : 1}">${seats.join('')}</div>`;
    });
    h += '</div>';
    const board = `<div class="board">Tavla</div>`;
    return `<div class="room-scroll"><div class="room-inner">${flip ? '' : board}${h}${flip ? board : ''}</div></div>`;
  }

  // ---------- Hemskärm ----------
  // Raden om säkerhetskopian på hemskärmen
  function homeBackup() {
    const O = window.Obsidian;
    if (!O || !O.backupStatus) return '';
    const b = O.backupStatus();
    if (!b.supported && !b.connected) return '';
    if (!b.connected) return `<p class="home-bk warn"><span>💾 <b>Ingen automatisk säkerhetskopia ännu.</b> Allt finns bara i den här webbläsaren. Koppla ditt Obsidian-valv så sparas en kopia där varje dag du ändrar något.</span> <button class="btn small-btn" data-homebk="connect">Koppla valvet</button></p>`;
    if (b.perm !== 'granted') return `<p class="home-bk warn"><span>💾 Säkerhetskopian väntar – webbläsaren behöver din tillåtelse till valvet igen${b.lastAt ? ` (senaste kopian: ${esc(b.lastText)})` : ''}.</span> <button class="btn small-btn primary" data-homebk="allow">Tillåt igen</button></p>`;
    if (b.error && b.pending) return `<p class="home-bk warn"><span>💾 Säkerhetskopian kunde inte sparas: ${esc(b.error)}</span> <button class="btn small-btn" data-homebk="now">Försök igen</button></p>`;
    return `<p class="home-bk ok">💾 Säkerhetskopia ${b.lastAt ? `sparad ${esc(b.lastText)}` : 'sparas strax'}${b.pending && b.lastAt ? ' – nya ändringar sparas strax' : ''} <span class="muted">(${esc(b.folder)} i valvet)</span></p>`;
  }
  // ---------- Lagring: hur mycket plats appen använder ----------
  // localStorage har en fast gräns (ca 5 miljoner tecken per webbplats – och alla appar på samma
  // github.io-adress delar på den). Elevloggen och bedömningarna ligger i IndexedDB, som får mycket mer.
  const LS_LIMIT = 5e6;
  const fmtMB = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} kB` : n < 1e9 ? `${(n / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.round(n / 1e9)} GB`;
  async function storageInfo() {
    let ours = 0, all = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i), len = key.length + (localStorage.getItem(key) || '').length;
      all += len; if (key.startsWith('bankplacering')) ours += len;
    }
    const o = { ours, all, pct: Math.round(all / LS_LIMIT * 100) };
    try { const e = await navigator.storage.estimate(); o.usage = e.usage; o.quota = e.quota; } catch (e) { /* ignore */ }
    try { o.persisted = await navigator.storage.persisted(); } catch (e) { o.persisted = null; }
    return o;
  }
  async function fillStorage() {
    const el = document.getElementById('home-storage');
    if (!el) return;
    const o = await storageInfo();
    const warn = o.pct >= 60;
    el.className = 'home-bk ' + (warn ? 'warn' : 'ok');
    el.innerHTML = `<span>🗄️ <b>Lagring:</b> inställningar och klasser ${fmtMB(o.ours)}${o.all - o.ours > 1e4 ? ` (${fmtMB(o.all)} med andra appar på samma adress)` : ''} – <b>${o.pct} %</b> av gränsen på ca 5 MB.
      ${o.usage != null ? ` Den stora lagringen (elevlogg, bedömningar): ${fmtMB(o.usage)} av ${fmtMB(o.quota)}.` : ''}
      ${warn ? ' <b>Det börjar bli fullt</b> – spara en kopia och fråga Claude om att flytta mer till den större lagringen.' : ''}
      ${o.persisted ? ' <span class="good-text">✓ Skyddad mot automatisk rensning.</span>' : ''}</span>
      ${o.persisted === false ? '<button class="btn small-btn" data-homebk="persist" title="Ber webbläsaren att aldrig rensa appens data när datorn får ont om plats">Skydda mot rensning</button>' : ''}`;
  }
  function renderHome(v) {
    const sum = window.Elevlogg ? window.Elevlogg.summary() : null;
    const nStud = S.classes.reduce((a, k) => a + k.students.length, 0);
    const tile = (tab, icon, title, text, extra = '') => `<button class="home-tile" data-go="${tab}"><span class="ht-icon">${icon}</span><b>${title}</b><span class="small muted">${text}</span>${extra}</button>`;
    v.innerHTML = `<div class="wrap home">
      <section class="card home-hero"><h2 class="h">Välkommen</h2>
        <p class="muted">${S.classes.length} ${S.classes.length === 1 ? 'klass' : 'klasser'} · ${nStud} elever · ${S.rooms.length} ${S.rooms.length === 1 ? 'klassrum' : 'klassrum'}. Allt sparas bara här i webbläsaren.</p>
        ${S.classes.length ? '' : '<p>Ny här? Börja med att lägga in ett klassrum och en klass – eller <button class="btn" data-action="sample">prova med exempeldata</button></p>'}
        ${S.classes.length ? homeBackup() : ''}
        <p class="home-bk ok" id="home-storage"><span class="muted">🗄️ Lagring …</span></p></section>
      <div class="home-grid">
        ${tile('elevlogg', '📝', 'Elevlogg', 'Skriv upp vad som händer under lektionen – positivt och negativt – och se mönster per elev, klass och vecka.',
          sum && sum.loaded ? `<span class="ht-stats">${sum.today ? `<i>${sum.today} idag</i>` : ''}${sum.follow ? `<i class="warn">⚑ ${sum.follow} att följa upp</i>` : ''}${sum.rel ? `<i class="rel">🤝 ${sum.rel} att bygga relation med</i>` : ''}${sum.ladder ? `<i class="warn">📶 ${sum.ladder} förslag från trappan</i>` : ''}${sum.attn ? `<i class="sun">☀️ ${sum.attn} med bara negativt</i>` : ''}</span>` : '')}
        ${tile('resultat', '📊', 'Resultat', 'Klistra in provresultat från Trelson – appen skriver poängen i elevernas filer i Obsidian.', S.res && S.res.history && S.res.history[0] ? `<span class="ht-stats"><i>Senast: ${esc(S.res.history[0].key)}</i></span>` : '')}
        ${tile('bedomning', '📝', 'Bedömning', 'Elevtexter anonymiseras här och bedöms av Claude – svaret tillbaka till Obsidian.', '')}
        ${tile('lottning', '🎲', 'Bänkplacering', 'Lotta placeringar med önskemål, kön och platser i rummet.')}
        ${tile('grupprum', '🚪', 'Grupprum', 'Grupper, rumslottning och grupprumsplan för kommande veckor.')}
        ${tile('klasser', '👥', 'Klasser', 'Elever, önskemål och import från formulär.')}
        ${tile('klassrum', '🏫', 'Klassrum', 'Rita klassrummen och lägg till grupprum.')}
        ${tile('sparade', '💾', 'Sparade', 'Sparade placeringar.')}
        ${tile('data', '🗂', 'Data', 'Säkerhetskopia, export och import.')}
        ${tile('guider', '📖', 'Guider', 'Steg-för-steg-hjälp för allt i appen.')}
      </div>
    </div>`;
    setTimeout(fillStorage, 0);
  }

  // ---------- Rendering ----------
  function render() {
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
    const v = $('#view');
    const grupprum = el => (window.Grupprum ? window.Grupprum.render(el) : renderLottning(el));
    const guider = el => (window.Guide ? window.Guide.render(el) : renderLottning(el));
    const elevlogg = el => (window.Elevlogg ? window.Elevlogg.render(el) : renderHome(el));
    const resultat = el => (window.Resultat ? window.Resultat.render(el) : renderHome(el));
    const bedomning = el => (window.Bedomning ? window.Bedomning.render(el) : renderHome(el));
    ({ hem: renderHome, elevlogg, resultat, bedomning, lottning: renderLottning, grupprum, guider, klasser: renderKlasser, klassrum: renderKlassrum, sparade: renderSparade, data: renderData }[ui.tab] || renderLottning)(v);
    v.querySelectorAll('details[data-keep]').forEach(d => d.addEventListener('toggle', () => {
      if (d.dataset.keep === 'add') ui.addOpen = d.open;
      if (d.dataset.keep === 'syntax') ui.syntaxOpen = d.open;
    }));
    saveUi();
  }

  // ----- Lottning -----
  function ensureCurrent() {
    if (!S.current) S.current = {};
    const c = S.current;
    if (!klass(c.classId)) { c.classId = S.classes[0]?.id || null; c.assignment = {}; c.locks = []; c.absent = []; }
    if (!room(c.roomId)) { c.roomId = S.rooms[0]?.id || null; c.assignment = {}; c.locks = []; }
    c.opts = Object.assign({ wishes: true, avoid: true, pos: true, gender: 'none', mix: 0 }, c.opts || {});
    c.assignment = c.assignment || {};
    c.locks = c.locks || [];
    c.absent = c.absent || [];
    // städa bort platser/elever som inte längre finns
    const k = klass(c.classId), r = room(c.roomId);
    if (k && r) {
      const ids = new Set(k.students.map(s => s.id));
      c.absent = c.absent.filter(id => ids.has(id));
      const seatIds = new Set(r.desks.flatMap(d => [d.id + ':0', d.id + ':1']));
      const seen = new Set();
      Object.keys(c.assignment).forEach(sid => {
        const st = c.assignment[sid];
        if (!seatIds.has(sid) || !ids.has(st) || c.absent.includes(st) || seen.has(st)) delete c.assignment[sid];
        else seen.add(st);
      });
      c.locks = c.locks.filter(sid => c.assignment[sid]);
    }
    return c;
  }

  function seatHTML(seatId, ctx) {
    const sid = ctx.c.assignment[seatId];
    const st = sid && ctx.byId.get(sid);
    const sel = ui.sel && ui.sel.seat === seatId;
    if (!st) return `<div class="seat empty ${sel ? 'sel' : ''}" data-seat="${seatId}" title="Tom plats"></div>`;
    const locked = ctx.locks.has(seatId);
    const inf = ctx.an.info[sid] || {};
    const nm = id => ctx.all.get(id)?.name || '?';
    let mark = '';
    if (inf.avoidHit && inf.avoidHit.length) mark = '<span class="mk bad">!</span>';
    else if (inf.hasWish) mark = inf.wishOk ? '<span class="mk ok">✓</span>' : `<span class="mk ${inf.wishStrict ? 'bad' : 'no'}">–</span>`;
    if (inf.posOk === true) mark += '<span class="pm ok"></span>';
    else if (inf.posOk === false) mark += `<span class="pm ${inf.posStrict ? 'bad' : 'no'}"></span>`;
    const tip = [st.name];
    if (inf.hasWish) tip.push(`Önskar: ${wishList(st, nm).join(st.wishRanked ? ' > ' : ' / ')}${inf.wishStrict ? ' (strikt)' : ''} – ${inf.wishOk ? (inf.bestRank ? `fick ${inf.bestRank}:a hands­valet` : 'uppfyllt') : 'inte uppfyllt'}`);
    if (inf.partner) tip.push('Bänkkompis: ' + nm(inf.partner));
    if (inf.neigh && inf.neigh.length) tip.push('Granne: ' + inf.neigh.map(nm).join(', '));
    if (inf.avoidHit && inf.avoidHit.length) tip.push('Ska inte sitta med: ' + inf.avoidHit.map(nm).join(', '));
    if (inf.posOk !== null && inf.posOk !== undefined) tip.push(`Plats: ${posText(st)} – ${inf.posOk ? 'uppfyllt' : 'inte uppfyllt'}`);
    if (locked) tip.push('Låst plats');
    return `<div class="seat filled g-${st.gender || 'x'} ${sel ? 'sel' : ''} ${locked ? 'locked' : ''}" data-seat="${seatId}" title="${esc(tip.join('\n'))}">` +
      `<span class="nm">${esc(st.name)}</span>${mark}` +
      `<button class="lock" data-lock="${seatId}" aria-label="${locked ? 'Lås upp' : 'Lås plats'}">${locked ? LOCK : UNLOCK}</button></div>`;
  }

  function renderLottning(v) {
    if (!S.classes.length || !S.rooms.length) {
      v.innerHTML = `<section class="card empty">
        <h2>Kom igång</h2>
        <p>Du behöver minst ett <b>klassrum</b> och en <b>klass</b> innan du kan lotta.</p>
        <ol>
          <li>Rita upp hur bänkarna står under <b>Klassrum</b>.</li>
          <li>Skapa en klass och lägg till elever (kön, önskemål) under <b>Klasser</b>.</li>
          <li>Kom tillbaka hit och lotta.</li>
        </ol>
        <div class="row wrap gap">
          <button class="btn primary" data-go="klassrum">Skapa klassrum</button>
          <button class="btn" data-go="klasser">Skapa klass</button>
          <button class="btn ghost" data-action="sample">Ladda exempeldata</button>
        </div></section>`;
      return;
    }
    const c = ensureCurrent();
    const k = klass(c.classId), r = room(c.roomId);
    const present = k.students.filter(s => !c.absent.includes(s.id));
    const all = new Map(k.students.map(s => [s.id, s]));
    const byId = new Map(present.map(s => [s.id, s]));
    const seats = r.desks.length * 2;
    const an = Lottning.analyze(r, present, c.assignment, c.opts);
    const hasAsg = Object.keys(c.assignment).length > 0;
    const locks = new Set(c.locks);
    const saved = c.savedId && S.results.find(x => x.id === c.savedId);
    const ctx = { c, byId, all, an, locks };
    const nm = id => all.get(id)?.name || '?';
    const opt = (val, cur, label) => `<option value="${esc(val)}" ${val === cur ? 'selected' : ''}>${esc(label)}</option>`;

    let rep = '';
    if (hasAsg) {
      const sm = an.sum;
      rep = '<section class="card report no-print"><div class="stats">';
      if (c.opts.wishes) {
        rep += sm.withWish
          ? `<div class="stat ${sm.wishStrictFail.length ? 'bad' : sm.met === sm.withWish ? 'good' : ''}"><b>${sm.met} / ${sm.withWish}</b><span>fick något av sina önskemål</span></div>`
          : '<div class="stat"><b>–</b><span>inga önskemål ifyllda</span></div>';
      }
      if (c.opts.avoid) rep += `<div class="stat ${sm.avoid.length ? 'bad' : 'good'}"><b>${sm.avoid.length}</b><span>${sm.avoid.length === 1 ? 'krock' : 'krockar'} med "ska inte sitta med"</span></div>`;
      if (c.opts.pos && sm.posWith) rep += `<div class="stat ${sm.posStrictFail.length ? 'bad' : sm.posMet === sm.posWith ? 'good' : ''}"><b>${sm.posMet} / ${sm.posWith}</b><span>sitter där de önskat i rummet</span></div>`;
      if (sm.same + sm.mixed) rep += `<div class="stat"><b>${sm.same} / ${sm.mixed}</b><span>bänkpar samma kön / blandade</span></div>`;
      if (c.opts.wishes && sm.rankedWith) rep += `<div class="stat ${sm.rankedFirst === sm.rankedWith ? 'good' : ''}"><b>${sm.rankedFirst} / ${sm.rankedWith}</b><span>fick sitt förstahandsval (rangordnade)</span></div>`;
      if (sm.nearAll && sm.mixExpected != null) {
        const share = sm.nearSame / sm.nearAll, exp = sm.mixExpected;
        const lbl = share <= exp - 0.08 ? 'Jämnt blandat' : share >= exp + 0.06 ? 'Klumpvis' : 'Som slumpen';
        rep += `<div class="stat ${lbl === 'Jämnt blandat' ? 'good' : lbl === 'Klumpvis' ? 'warnstat' : ''}" title="Av alla som sitter nära varandra (bänken framför, bakom, snett och bredvid – utom bänkkompisen) har ${Math.round(share * 100)} % samma kön. Om placeringen vore helt slumpad skulle det vara ungefär ${Math.round(exp * 100)} %. Lägre = mer blandat."><b>${lbl}</b><span>killar/tjejer i rummet · ${Math.round(share * 100)} % samma kön runt omkring (slump ${Math.round(exp * 100)} %)</span></div>`;
      }
      rep += `<div class="stat"><b>${present.length - sm.unplaced.length} / ${seats}</b><span>platser används</span></div>`;
      rep += '</div>';
      if (c.opts.wishes && sm.unmet.length) rep += `<p class="small"><b>Önskemål ej uppfyllt:</b> ${sm.unmet.map(id => esc(nm(id))).join(', ')}</p>`;
      if (c.opts.wishes && sm.rankedNotFirst.length) rep += `<p class="small"><b>Fick inte sitt förstahandsval:</b> ${sm.rankedNotFirst.map(id => { const inf = an.info[id]; return esc(nm(id)) + (inf && inf.bestRank ? ` (fick ${inf.bestRank}:a)` : ''); }).join(', ')}</p>`;
      if (c.opts.wishes && sm.wishStrictFail.length) {
        const freeSeats = seats - (present.length - sm.unplaced.length);
        const why = sm.aloneWanted && freeSeats < sm.aloneWanted ? ` Det finns bara ${freeSeats} tomma ${freeSeats === 1 ? 'plats' : 'platser'} – den som sitter själv behöver en tom plats bredvid sig.` : '';
        rep += `<p class="small bad-text"><b>Strikt önskemål gick inte att uppfylla:</b> ${sm.wishStrictFail.map(id => esc(nm(id))).join(', ')}.${why}</p>`;
      }
      if (c.opts.pos && sm.posStrictFail.length) rep += `<p class="small bad-text"><b>Strikt platskrav gick inte att uppfylla:</b> ${sm.posStrictFail.map(id => esc(nm(id) + ' (' + posText(all.get(id)) + ')')).join(', ')} – finns det tillräckligt många platser i de valda rutorna?</p>`;
      if (c.opts.pos && sm.posFail.length) rep += `<p class="small"><b>Platsönskemål ej uppfyllt:</b> ${sm.posFail.map(id => esc(nm(id))).join(', ')}</p>`;
      if (sm.avoid.length) rep += `<p class="small bad-text"><b>Sitter bredvid någon de inte ska:</b> ${sm.avoid.map(([a, b]) => esc(nm(a) + ' & ' + nm(b))).join(', ')}</p>`;
      if (sm.unplaced.length) {
        rep += `<div class="unplaced"><b class="small">Saknar plats:</b> <span class="chips">${sm.unplaced.map(id =>
          `<button class="chip ${ui.sel && ui.sel.student === id ? 'sel' : ''}" data-place="${id}">${esc(nm(id))}</button>`).join('')}</span>
          <span class="muted small">Klicka på ett namn och sedan på en tom plats – eller lotta igen.</span></div>`;
      }
      rep += '</section>';
    }

    v.innerHTML = `
      <h2 class="print-only">${esc(k.name)} · ${esc(r.name)}${saved ? ' · ' + esc(saved.name) : ''}</h2>
      <section class="card controls no-print">
        <div class="row wrap gap">
          <label class="field">Klass <select data-field="classId">${S.classes.map(x => opt(x.id, c.classId, `${x.name} (${x.students.length})`)).join('')}</select></label>
          <label class="field">Klassrum <select data-field="roomId">${S.rooms.map(x => opt(x.id, c.roomId, `${x.name} (${x.desks.length * 2} platser)`)).join('')}</select></label>
          <label class="field">Kön <select data-field="gender">
            ${opt('none', c.opts.gender, 'Ingen hänsyn')}
            ${opt('same', c.opts.gender, 'Killar med killar, tjejer med tjejer')}
            ${opt('mixed', c.opts.gender, 'Blandat – kille och tjej')}
          </select></label>
          <label class="field" title="Hur jämnt killar och tjejer ska fördelas i rummet – bänkarna framför, bakom och bredvid">Spridning kille/tjej i rummet <select data-field="mix">
            ${opt('0', String(c.opts.mix || 0), 'Ingen hänsyn')}
            ${opt('1', String(c.opts.mix || 0), 'Lite')}
            ${opt('2', String(c.opts.mix || 0), 'Mycket')}
            ${opt('3', String(c.opts.mix || 0), 'Strikt blandat')}
          </select></label>
          <div class="checks">
            <label class="check"><input type="checkbox" data-field="wishes" ${c.opts.wishes ? 'checked' : ''}> Ta hänsyn till önskemål</label>
            <label class="check"><input type="checkbox" data-field="avoid" ${c.opts.avoid ? 'checked' : ''}> Undvik "ska inte sitta med"</label>
            <label class="check"><input type="checkbox" data-field="pos" ${c.opts.pos ? 'checked' : ''}> Ta hänsyn till platsönskemål</label>
          </div>
        </div>
        <details class="absent" ${ui.absOpen ? 'open' : ''}>
          <summary>Frånvarande idag${c.absent.length ? ` (${c.absent.length})` : ''} <span class="muted small">· ${present.length} elever lottas på ${seats} platser</span></summary>
          <p class="muted small">Klicka på de elever som inte är här – de lottas inte in.</p>
          <div class="chips">${k.students.map(s => `<button class="chip ${c.absent.includes(s.id) ? 'off' : ''}" data-absent="${s.id}">${esc(s.name)}</button>`).join('') || '<span class="muted">Klassen har inga elever.</span>'}</div>
        </details>
        <div class="row wrap gap actions">
          <button class="btn primary" data-action="lotta-full">🎲 Lotta ny placering</button>
          <button class="btn" data-action="lotta-desks" ${hasAsg ? '' : 'disabled'} title="Samma bänkkompisar, nya bänkar">🔀 Lotta om platserna – behåll bänkkompisar</button>
          <button class="btn" data-action="transfer" ${hasAsg && S.rooms.length > 1 ? '' : 'disabled'} title="${S.rooms.length > 1 ? 'Flytta den här placeringen till ett annat klassrum' : 'Skapa ett klassrum till för att kunna flytta placeringen'}">➡️ Flytta till annat klassrum</button>
          ${c.locks.length ? `<button class="btn ghost" data-action="clear-locks">Lås upp alla (${c.locks.length})</button>` : ''}
          <span class="spacer"></span>
          <button class="btn ghost" data-action="flip">${ui.flipped ? 'Elevvy (tavlan uppe)' : 'Lärarvy (tavlan nere)'}</button>
          <button class="btn ghost" data-action="print" ${hasAsg ? '' : 'disabled'}>Skriv ut</button>
        </div>
      </section>
      ${ui.transferInfo && ui.transferInfo.roomId === c.roomId ? `<section class="card transfer-info no-print">
        <b>Placeringen är flyttad</b> från ${esc(ui.transferInfo.from)} till ${esc(r.name)}.
        ${ui.transferInfo.totalPairs ? `${ui.transferInfo.keptPairs} av ${ui.transferInfo.totalPairs} bänkpar sitter kvar ihop.` : ''}
        ${ui.transferInfo.unplaced ? `<span class="bad-text">${ui.transferInfo.unplaced} ${ui.transferInfo.unplaced === 1 ? 'elev fick' : 'elever fick'} inte plats.</span>` : ''}
        <span class="muted">Kontrollera sammanställningen nedan – önskemål om plats eller att sitta själv kan ha påverkats av det nya rummet. Spara som ny placering om du vill behålla den.</span>
        <button class="icon" data-action="close-transfer" title="Stäng">×</button>
      </section>` : ''}
      ${rep}
      <section class="card room-card">
        ${hasAsg ? '' : '<p class="hint no-print center">Tryck på <b>Lotta ny placering</b> för att lotta.</p>'}
        ${roomGrid(r, { edit: false, seatHTML: id => seatHTML(id, ctx) })}
        <div class="legend no-print">
          <span><i class="sw g-k"></i>Kille</span><span><i class="sw g-t"></i>Tjej</span>
          <span><b class="mk ok">✓</b> önskemål uppfyllt (en önskad kamrat, en tjej/kille – eller själv)</span>
          <span><b class="mk no">–</b> önskemål ej uppfyllt</span>
          <span><b class="mk bad">!</b> bredvid någon hen inte ska sitta med</span>
          <span><i class="pm ok"></i> plats enligt önskemål</span>
          <span><i class="pm no"></i> platsönskemål ej uppfyllt</span>
          <span>${LOCK} låst plats</span>
        </div>
        <p class="hint no-print center">Klicka på två platser för att byta. Klicka på hänglåset för att låsa en elev på sin plats inför nästa lottning.</p>
      </section>
      <section class="card save-box no-print">
        <div class="row wrap gap">
          <input id="resname" value="${esc(saved ? saved.name : `${k.name} – vecka ${isoWeek()}`)}" aria-label="Namn på placeringen">
          <button class="btn primary" data-action="save-result" ${hasAsg ? '' : 'disabled'}>Spara som ny placering</button>
          ${saved ? `<button class="btn" data-action="update-result">Uppdatera "${esc(saved.name)}"</button>` : ''}
        </div>
      </section>`;
    const d = $('details.absent', v);
    if (d) d.addEventListener('toggle', () => { ui.absOpen = d.open; });
  }

  function lotta(mode) {
    const c = ensureCurrent();
    const k = klass(c.classId), r = room(c.roomId);
    const present = k.students.filter(s => !c.absent.includes(s.id));
    if (!present.length) return toast('Klassen har inga närvarande elever.');
    if (present.length > r.desks.length * 2) return toast(`För få platser: ${present.length} elever men ${r.desks.length * 2} platser.`);
    if (mode === 'desks' && !Object.keys(c.assignment).length) return toast('Lotta en hel placering först.');
    document.body.classList.add('busy');
    setTimeout(() => {
      try {
        const res = Lottning.run({ room: r, students: present, assignment: c.assignment, locks: c.locks, mode, opts: c.opts });
        c.assignment = res.assignment;
        c.locks = c.locks.filter(s => c.assignment[s]);
        ui.sel = null; ui.transferInfo = null;
        save();
        render();
        toast(mode === 'desks' ? 'Nya platser – bänkkompisarna är kvar.' : 'Ny placering lottad!');
      } catch (err) {
        toast(err.message);
      } finally {
        document.body.classList.remove('busy');
      }
    }, 30);
  }

  function seatClick(seatId) {
    const c = S.current;
    const a = c.assignment;
    if (ui.sel && ui.sel.student) {
      a[seatId] = ui.sel.student; // ev. tidigare elev blir utan plats
      c.locks = c.locks.filter(s => s !== seatId);
      ui.sel = null; save(); render(); return;
    }
    if (ui.sel && ui.sel.seat) {
      const s1 = ui.sel.seat;
      ui.sel = null;
      if (s1 !== seatId) {
        const x = a[s1], y = a[seatId];
        if (y) a[s1] = y; else delete a[s1];
        if (x) a[seatId] = x; else delete a[seatId];
        const l1 = c.locks.includes(s1), l2 = c.locks.includes(seatId);
        c.locks = c.locks.filter(s => s !== s1 && s !== seatId);
        if (l1 && a[seatId]) c.locks.push(seatId);
        if (l2 && a[s1]) c.locks.push(s1);
        save();
      }
      render(); return;
    }
    ui.sel = { seat: seatId };
    render();
  }

  // ----- Klasser -----
  // Hur lätt en elev är att placera: ömsesidiga önskemål och allmänna val gör det lätt;
  // önskemål som ingen besvarar, strikta krav och många att undvika gör det svårare.
  function easeOf(s, k) {
    const byId = new Map(k.students.map(x => [x.id, x]));
    const w = (s.wishes || []).filter(id => byId.has(id));
    const mutual = w.filter(id => (byId.get(id).wishes || []).includes(s.id)).length;
    let e = 0;
    if (!w.length && !s.alone && !s.wishGirl && !s.wishBoy) e += 2; // inga önskemål – går att sätta var som helst
    e += mutual * 3 + (s.wishGirl || s.wishBoy ? 2 : 0) + (s.alone ? 1 : 0);
    if (w.length && !mutual) e -= 2;
    if (Lottning.wishStrictOf(s)) e -= 2;
    if (s.pos && s.pos.strict) e -= 2;
    e -= (s.avoid || []).length;
    return e;
  }
  function sortStudents(k, mode) {
    const list = k.students.slice();
    const az = (a, b) => a.name.localeCompare(b.name, 'sv');
    if (mode === 'az') return list.sort(az);
    if (mode === 'review') return list.sort((a, b) => (b.review ? 1 : 0) - (a.review ? 1 : 0));
    if (mode === 'gender') { const o = { t: 0, k: 1, '': 2 }; return list.sort((a, b) => (o[a.gender || ''] - o[b.gender || '']) || az(a, b)); }
    if (mode === 'easy' || mode === 'hard') {
      const sc = new Map(list.map(s => [s.id, easeOf(s, k)]));
      return list.sort((a, b) => (mode === 'easy' ? sc.get(b.id) - sc.get(a.id) : sc.get(a.id) - sc.get(b.id)) || az(a, b));
    }
    return list;
  }

  // "Att granska": elever läraren markerat, med elevens egen text och appens tolkning
  function reviewCard(k) {
    const list = k.students.filter(s => s.review);
    if (!list.length) return '';
    const byId = new Map(k.students.map(s => [s.id, s]));
    const nm = id => byId.get(id)?.name || '?';
    return `<div class="review-card">
      <div class="row between"><b>Att granska (${list.length})</b><button class="btn ghost small-btn" data-review-all>Markera alla som klara</button></div>
      <p class="small muted">Elever du har markerat. Jämför det eleven skrev med hur det är ifyllt, och ändra med knapparna.</p>
      ${list.map(s => `<div class="rv-item">
        <div class="rv-head"><b>${esc(s.name)}</b>
          <span class="rv-btns"><button class="btn small-btn" data-edit-wishes="${s.id}">Önskemål</button><button class="btn small-btn" data-edit-avoid="${s.id}">Inte med</button><button class="btn small-btn" data-edit-pos="${s.id}">Plats</button><button class="btn small-btn primary" data-review-done="${s.id}">✓ Klar</button></span></div>
        ${s.answer ? `<div class="rv-ans">Eleven skrev: <q>${esc(s.answer.text)}</q></div>` : '<div class="rv-ans muted small">Inget sparat svar från eleven.</div>'}
        <div class="rv-int small">
          <span><span class="muted">Vill sitta med:</span> ${((s.wishes || []).map((id, i) => `<span class="chip sm">${s.wishRanked ? `<span class="rk sm">${i + 1}</span>` : ''}${esc(nm(id))}</span>`).join(' ') + generalChips(s)) || '–'}</span>
          <span><span class="muted">Inte med:</span> ${(s.avoid || []).map(id => `<span class="chip sm bad">${esc(nm(id))}</span>`).join(' ') || '–'}</span>
          <span><span class="muted">Plats:</span> ${posCells(s).length ? `${miniGrid(s)} ${esc(posText(s))}` : '–'}</span>
        </div></div>`).join('')}
    </div>`;
  }

  function renderKlasser(v) {
    if (!klass(ui.classId)) ui.classId = S.classes[0]?.id || null;
    const k = klass(ui.classId);
    const list = `<aside class="side card"><h3>Klasser</h3><div class="items">${S.classes.map(c =>
      `<button class="item ${c.id === ui.classId ? 'active' : ''}" data-pick-class="${c.id}"><span>${esc(c.name)}</span><small>${c.students.length} elever</small></button>`).join('') ||
      '<p class="muted small">Inga klasser ännu.</p>'}</div><button class="btn full" data-action="new-class">+ Ny klass</button></aside>`;
    if (!k) { v.innerHTML = `<div class="split">${list}<section class="card main"><p class="muted">Skapa en klass för att börja.</p></section></div>`; return; }

    const sById = new Map(k.students.map(s => [s.id, s]));
    const nameOf = id => sById.get(id)?.name;
    const boys = k.students.filter(s => s.gender === 'k').length, girls = k.students.filter(s => s.gender === 't').length;
    const withW = k.students.filter(s => (s.wishes || []).length || s.alone || s.wishGirl || s.wishBoy).length;
    const withP = k.students.filter(s => posCells(s).length).length;
    const max = k.maxWishes ?? 3;
    const sortMode = ui.studentSort || 'added';
    const ordered = sortStudents(k, sortMode);
    const rows = ordered.map(s => {
      const wch = (s.wishes || []).filter(nameOf).map((id, i) => {
        const mutual = (sById.get(id).wishes || []).includes(s.id);
        return `<span class="chip sm ${mutual ? 'mutual' : ''}" ${mutual ? 'title="Önskar varandra"' : ''}>${s.wishRanked ? `<span class="rk sm">${i + 1}</span>` : ''}${esc(nameOf(id))}${mutual ? ' ♥' : ''}</span>`;
      }).join('');
      const ach = (s.avoid || []).filter(nameOf).map(id => `<span class="chip sm bad">${esc(nameOf(id))}</span>`).join('');
      const ans = s.answer && ui.showAnswers !== false
        ? `<div class="ans" title="Eleven skrev (${esc(s.answer.date || '')}): ${esc(s.answer.text)}">💬 ${esc(s.answer.text.length > 70 ? s.answer.text.slice(0, 68) + '…' : s.answer.text)}</div>` : '';
      return `<tr class="${s.review ? 'review' : ''}">
        <td><input class="sname" value="${esc(s.name)}" data-sname="${s.id}" aria-label="Namn">${s.fullName ? `<input class="fullname sfull" value="${esc(s.fullName)}" data-sfull="${s.id}" title="Hela namnet – klicka för att rätta stavningen" aria-label="Hela namnet">` : ''}${ans}</td>
        <td><div class="seg">${[['', '–'], ['k', 'Kille'], ['t', 'Tjej']].map(([g, l]) =>
          `<button class="${(s.gender || '') === g ? 'on' : ''} ${g ? 'g-' + g : ''}" data-gender="${g}" data-sid="${s.id}">${l}</button>`).join('')}</div></td>
        <td><button class="chipbox" data-edit-wishes="${s.id}">${(wch + generalChips(s)) ? `${wch}${generalChips(s)}${Lottning.wishStrictOf(s) ? '<span class="tag strict">strikt</span>' : ''}` : '<span class="add">+ Önska</span>'}</button></td>
        <td><button class="chipbox" data-edit-avoid="${s.id}">${ach || '<span class="add">+ Lägg till</span>'}</button></td>
        <td><button class="chipbox posbox" data-edit-pos="${s.id}" title="${esc(posText(s) || 'Inget platsönskemål')}">${posCells(s).length ? `${miniGrid(s)}${s.pos.strict ? '<span class="tag strict">strikt</span>' : ''}` : '<span class="add">+ Plats</span>'}</button></td>
        <td class="row-acts"><button class="icon flag ${s.review ? 'on' : ''}" data-review="${s.id}" title="${s.review ? 'Markerad att granska – klicka för att ta bort markeringen' : 'Markera att granska senare'}">${s.review ? '🔖' : '🏷'}</button><button class="icon danger" data-del-student="${s.id}" title="Ta bort ${esc(s.name)}">×</button></td></tr>`;
    }).join('');

    v.innerHTML = `<div class="split">${list}<section class="card main">
      <div class="row between">
        <input class="title-input" data-class-name value="${esc(k.name)}" aria-label="Klassens namn">
        <div class="row"><button class="btn ghost danger" data-action="del-class">Ta bort klass</button></div>
      </div>
      <div class="row wrap gap">
        <label class="field">Max antal önskemål per elev <input type="number" min="0" max="10" value="${max}" data-max-wishes></label>
        <span class="muted small">${k.students.length} elever · ${boys} killar · ${girls} tjejer · ${withW} har önskemål · ${withP} har platsönskemål</span>
      </div>
      <details class="add-box import-box" data-keep="add" ${k.students.length && !ui.addOpen ? '' : 'open'}>
        <summary>Lägg till eller importera elever</summary>
        <textarea id="bulk" rows="7" placeholder="Ett namn per rad, t.ex.&#10;Alva, t, med: Maja; Ella, plats: bak&#10;Elias, k, inte: Hugo&#10;Maja">${esc(ui.bulkDraft || '')}</textarea>
        <div class="row wrap gap">
          <button class="btn primary" data-action="bulk-add">Förhandsgranska och lägg till</button>
          <span class="spacer"></span>
          <label class="btn">📄 Importera Excel-fil<input type="file" accept=".xlsx,.xls,.csv,.ods" data-xlsx-import hidden></label>
          <button class="btn ghost" data-action="export-xlsx" title="${k.students.length ? 'Ladda ner klassen som Excel-fil' : 'Ladda ner en Excel-mall med exempel'}">⬇ ${k.students.length ? 'Ladda ner som Excel' : 'Ladda ner Excel-mall'}</button>
          ${k.students.length ? '<button class="btn ghost" data-action="export-text">Visa som text</button>' : ''}
        </div>
        <details class="syntax" data-keep="syntax" ${ui.syntaxOpen ? 'open' : ''}>
          <summary>Så skriver du – alla uppgifter på en rad</summary>
          <p class="small">En elev per rad. Först namnet, sedan – åtskilt med komma – de uppgifter du vill, i valfri ordning. Allt utom namnet får utelämnas.</p>
          <table class="syntax-table small">
            <tr><td><code>k</code> eller <code>t</code></td><td>kille eller tjej (även <i>kille</i>, <i>tjej</i>)</td></tr>
            <tr><td><code>med: Maja; Ella</code></td><td>vill sitta med – flera namn åtskilda med semikolon</td></tr>
            <tr><td><code>med: Maja; en tjej; själv</code></td><td>allmänna val i samma lista: <i>en tjej</i>, <i>en kille</i> (vem som helst) och <i>själv</i>. Eleven är nöjd om <b>minst ett</b> uppfylls</td></tr>
            <tr><td><code>med!: …</code></td><td>utropstecken = <b>strikt</b>: minst ett av önskemålen måste uppfyllas</td></tr>
            <tr><td><code>med: Maja &gt; Ella &gt; Hugo</code></td><td><b>rangordnat</b>: Maja är förstahandsvalet, sedan Ella, sedan Hugo</td></tr>
            <tr><td><code>inte: Hugo; Liam</code></td><td>ska inte sitta med</td></tr>
            <tr><td><code>plats: bak</code></td><td>var i rummet: <i>fram</i>, <i>mittenraden</i>, <i>bak</i>, <i>vänster</i>, <i>höger</i>, <i>mitten</i> – eller kombinerat, t.ex. <i>bak vänster</i>, <i>fram mitten</i>. Flera med semikolon: <code>plats: bak vänster; bak mitten</code></td></tr>
            <tr><td><code>plats!: fram vänster</code></td><td>utropstecken = <b>strikt</b>, måste följas (det går också att skriva <i>strikt</i> sist)</td></tr>
            <tr><td><code>själv</code> / <code>själv!</code></td><td>vill sitta själv / måste sitta själv (strikt) – kortform när det är elevens enda önskemål</td></tr>
          </table>
          <p class="small"><b>Exempel</b></p>
          <pre class="syntax-ex">Alva, t, med: Maja; Ella, plats: bak
Elias, k, inte: Hugo
Maja
Hugo, k, plats!: fram vänster
Ella, t, själv
Saga, t, med: Alva; en tjej</pre>
          <p class="small muted">Finns eleven redan i klassen uppdateras bara de uppgifter som står på raden – annat behålls. Namnen i <i>med</i> och <i>inte</i> måste stämma med elevernas namn (stora och små bokstäver spelar ingen roll). Rader som börjar med # hoppas över.</p>
          <p class="small"><b>Google Formulär:</b> öppna svaren i Google Kalkylark (eller ladda ner som Excel), markera kolumnerna och klistra in här – eller importera filen. Appen gissar vad kolumnerna innehåller (namn, klass, önskemål …) och du kan ändra i förhandsgranskningen. Önskemål i fritext som "Maja och Ella" eller "1. Maja 2. Ella" förstås. Namn som inte går att koppla till en elev – stavfel och smeknamn – hamnar i listan <i>Att reda ut</i>.</p>
          <p class="small"><b>Excel:</b> en elev per rad med rubrikerna <i>Namn, Kön, Vill sitta med, Sitta själv, Strikt önskemål, Ska inte sitta med, Plats i rummet, Strikt plats</i>. Kolumnerna får stå i valfri ordning och tomma celler är okej. I <i>Vill sitta med</i> kan du också skriva <i>en tjej</i> eller <i>en kille</i>. I <i>Sitta själv</i>, <i>Strikt önskemål</i> och <i>Strikt plats</i> skriver du <i>ja</i>. Ladda ner mallen ovan för att se hur det ser ut. Du kan också markera cellerna i Excel, kopiera och klistra in i rutan.</p>
        </details>
      </details>
      ${ImportUI.classExtras(k)}
      ${reviewCard(k)}
      ${k.students.length ? `<div class="row wrap gap sortrow"><label class="field">Visa eleverna <select data-ssort>
          ${[['added', 'Som de lades in'], ['az', 'A–Ö'], ['gender', 'Efter kön'], ['easy', 'Lättast att placera först'], ['hard', 'Svårast att placera först'], ['review', 'Att granska först']].map(([v, l]) => `<option value="${v}" ${sortMode === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select></label>
        ${k.students.some(s => s.answer) ? `<label class="check small"><input type="checkbox" data-show-answers ${ui.showAnswers !== false ? 'checked' : ''}> Visa elevernas svar</label>` : ''}
        ${sortMode === 'easy' || sortMode === 'hard' ? '<span class="small muted">Lätt = önskar någon som önskar tillbaka, eller har allmänna val. Svårt = önskar bara sådana som inte önskar tillbaka, har strikta krav eller många att undvika.</span>' : sortMode === 'added' ? '<span class="small muted">Samma ordning som i importen eller formuläret.</span>' : ''}
      </div>
      <div class="table-wrap"><table class="list-table students"><thead><tr><th>Namn</th><th>Kön</th><th>Önskar sitta med</th><th>Ska inte sitta med</th><th>Plats i rummet</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="muted small">✎ <b>Rätta ett namn</b> (t.ex. ett smeknamn) genom att klicka på namnet och skriva om det. Önskemål, placeringar och grupprumsplanen följer med, eftersom de hör till eleven och inte till namnet.</p>
      <p class="muted small">Klicka i rutorna för att välja önskemål. ♥ betyder att två elever har önskat varandra. Under <i>Plats i rummet</i> väljer du var i klassrummet eleven vill eller måste sitta.</p>` : ''}
    </section></div>`;
  }

  // ctx (valfritt): används från importfönstret, där eleverna inte är sparade än.
  // { klass: {students, maxWishes}, student, save(), onClose() }
  function openPicker(sid, kind, ctx) {
    const k = ctx ? ctx.klass : klass(ui.classId);
    const s = ctx ? ctx.student : k.students.find(x => x.id === sid);
    if (!s) return;
    const save = ctx ? ctx.save : saveState;
    const note = ctx ? ctx.answer : s.answer && s.answer.text;
    const isW = kind === 'wishes';
    // Gula namn: det eleven skrev som appen inte kunde koppla till en elev
    const pending = ctx ? ctx.pending : () => (k.unresolved || []).filter(u => u.from === sid && u.kind === (isW ? 'wish' : 'avoid'))
      .map(u => ({ key: u.id, token: u.token, cands: u.candidates || [] }));
    const resolvePending = ctx ? ctx.resolvePending : (key, id) => {
      const u = (k.unresolved || []).find(x => x.id === key);
      k.unresolved = (k.unresolved || []).filter(x => x.id !== key);
      if (u && id) {
        const st = k.students.find(x => x.id === id);
        if (ui.rememberAlias !== false && st && window.Import.nameKey(st.name) !== window.Import.nameKey(u.token)) { k.aliases = k.aliases || {}; k.aliases[window.Import.nameKey(u.token)] = id; }
      }
      save();
    };
    const max = isW ? (k.maxWishes ?? 3) : Infinity;
    const m = $('#modal');
    m.onclick = null; m.onchange = null; m.oninput = null;
    let query = '';
    const others = () => {
      const list = k.students.filter(x => x.id !== sid);
      return (ui.pickSort || 'az') === 'az' ? list.slice().sort((a, b) => a.name.localeCompare(b.name, 'sv')) : list;
    };
    // Skalet byggs en gång (så att sökrutan behåller fokus); delarna ritas om var för sig.
    m.innerHTML = `<form method="dialog" class="modal picker">
      <h3>${isW ? `Vem vill ${esc(s.name)} sitta med?` : `Vem ska ${esc(s.name)} inte sitta med?`}</h3>
      ${note ? `<div class="pk-note">💬 ${esc(s.name)} skrev: <q>${esc(note)}</q></div>` : ''}
      <div id="pk-pending"></div>
      <div id="pk-general"></div>
      <div class="pk-tools">
        <input type="search" id="pk-search" placeholder="Sök namn…" autocomplete="off">
        <div class="seg" id="pk-sort"></div>
      </div>
      <p class="muted small" id="pk-desc"></p>
      <div id="pk-ranked"></div>
      <div class="pick" id="pk-list"></div>
      <div id="pk-strict"></div>
      <div class="row end"><button class="btn primary">Klar</button></div></form>`;
    const filter = () => {
      const q = query.trim().toLowerCase();
      m.querySelectorAll('#pk-list .pk').forEach(el => { el.hidden = q && !el.dataset.name.toLowerCase().includes(q); });
    };
    const draw = () => {
      const sel = (s[kind] || []).filter(id => k.students.some(x => x.id === id));
      const full = sel.length >= max;
      const anyWish = isW && (sel.length || s.alone || s.wishGirl || s.wishBoy);
      const strict = isW && Lottning.wishStrictOf(s);
      const ranked = isW && !!s.wishRanked;
      const nm = id => k.students.find(x => x.id === id)?.name || '?';
      const pl = pending();
      $('#pk-pending', m).innerHTML = !pl.length ? '' : `<div class="pk-pending">
        <b class="small">Att reda ut</b> <span class="small muted">– namn appen inte kunde koppla till en elev. Klicka på rätt elev (= …), eller välj i listan nedan och ta bort det gula namnet med ×. Är det inget namn, ta bort det.</span>
        ${pl.map(u => `<div class="pk-pend-row"><span class="chip sm unk">${esc(u.token)} ?</span>
          ${u.cands.filter(id => id !== sid && k.students.some(x => x.id === id)).slice(0, 3).map(id => `<button type="button" class="btn small-btn" data-pend-use="${esc(u.key)}" data-pend-id="${id}">= ${esc(nm(id))}</button>`).join('')}
          <button type="button" class="btn small-btn ghost" data-pend-del="${esc(u.key)}" title="Ta bort det gula namnet">× Ta bort</button></div>`).join('')}
      </div>`;
      $('#pk-general', m).innerHTML = !isW ? '' : `
        <div class="genbox">
          <b class="small">Allmänna val</b>
          <div class="genopts">
            <label class="gen ${s.alone ? 'on' : ''}"><input type="checkbox" data-gen="alone" ${s.alone ? 'checked' : ''}> <span><b>Sitta själv</b><small>ingen bänkkompis eller granne precis bredvid</small></span></label>
            <label class="gen ${s.wishGirl ? 'on' : ''}"><input type="checkbox" data-gen="girl" ${s.wishGirl ? 'checked' : ''}> <span><b>Med en tjej</b><small>vilken som helst</small></span></label>
            <label class="gen ${s.wishBoy ? 'on' : ''}"><input type="checkbox" data-gen="boy" ${s.wishBoy ? 'checked' : ''}> <span><b>Med en kille</b><small>vilken som helst</small></span></label>
          </div>
        </div>`;
      $('#pk-sort', m).innerHTML = [['az', 'A–Ö'], ['list', 'Som i klasslistan']].map(([v, l]) =>
        `<button type="button" class="${(ui.pickSort || 'az') === v ? 'on' : ''}" data-pksort="${v}">${l}</button>`).join('');
      $('#pk-desc', m).innerHTML = isW
        ? (max === 0 ? 'Det går inte att önska namngivna kamrater i den här klassen (max 0).' : `Namngivna kamrater: välj upp till ${max}. Valda: ${sel.length} av ${max}.`)
        : 'Lottningen undviker att placera dem bredvid varandra – åt båda hållen.';
      $('#pk-ranked', m).innerHTML = !isW ? '' : `
        <div class="rankbox ${ranked ? 'on' : ''}">
          <label class="check"><input type="checkbox" data-wranked ${ranked ? 'checked' : ''}> <span><b>Rangordna</b> – förstahandsvalet är viktigast</span></label>
          ${ranked ? (sel.length ? `<ol class="ranklist">${sel.map((id, i) => `<li><span class="rk">${i + 1}</span><span class="rn">${esc(nm(id))}</span>
              <button type="button" class="icon" data-rank-up="${id}" ${i === 0 ? 'disabled' : ''} title="Flytta upp">↑</button>
              <button type="button" class="icon" data-rank-down="${id}" ${i === sel.length - 1 ? 'disabled' : ''} title="Flytta ner">↓</button></li>`).join('')}</ol>
              <p class="small muted">Ordningen följer i vilken ordning du klickar i namnen. Flytta med pilarna. Allmänna val räknas efter namnen.</p>`
            : '<p class="small muted">Välj namnen i den ordning de är viktigast.</p>') : ''}
        </div>`;
      $('#pk-list', m).innerHTML = others().map(x => {
        const on = sel.includes(x.id);
        const dis = !on && full;
        const rk = ranked && on ? `<span class="rk sm">${sel.indexOf(x.id) + 1}</span>` : '';
        return `<label class="pk ${on ? 'on' : ''} ${dis ? 'dis' : ''}" data-name="${esc(x.name)}"><input type="checkbox" value="${x.id}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}> ${esc(x.name)} ${rk}</label>`;
      }).join('');
      $('#pk-strict', m).innerHTML = !isW ? '' : `
        <div class="strictrow ${strict ? 'on' : ''}">
          <label class="check"><input type="checkbox" data-wstrict ${strict ? 'checked' : ''} ${anyWish ? '' : 'disabled'}> <span><b>Strikt</b> – minst ett av valen måste uppfyllas</span></label>
          <p class="small muted">Eleven räknas som nöjd om <b>minst ett</b> av de valda önskemålen uppfylls. ${strict ? 'Strikt: appen ger inte upp förrän något av dem är uppfyllt, så länge det går.' : 'Utan strikt försöker appen, men det kan vika för andra önskemål.'}</p>
        </div>`;
      filter();
    };
    draw();
    const tidy = () => {
      // Strikt och rangordning utan några önskemål betyder inget – ta bort dem.
      if (!((s.wishes || []).length || s.alone || s.wishGirl || s.wishBoy)) delete s.wishStrict;
    };
    m.oninput = e => { if (e.target.id === 'pk-search') { query = e.target.value; filter(); } };
    m.onclick = e => {
      const pu = e.target.closest('[data-pend-use]'), pdl = e.target.closest('[data-pend-del]');
      if (pu) {
        const id = pu.dataset.pendId;
        const sel = (s[kind] || []).slice();
        if (!sel.includes(id)) { if (sel.length >= max) { toast(`Max ${max} önskemål – ta bort någon först.`); return; } sel.push(id); s[kind] = sel; }
        resolvePending(pu.dataset.pendUse, id); save(); draw(); return;
      }
      if (pdl) { resolvePending(pdl.dataset.pendDel, null); draw(); return; }
      const so = e.target.closest('[data-pksort]');
      if (so) { ui.pickSort = so.dataset.pksort; saveUi(); draw(); return; }
      const up = e.target.closest('[data-rank-up]'), dn = e.target.closest('[data-rank-down]');
      if (up || dn) {
        const id = (up || dn).dataset[up ? 'rankUp' : 'rankDown'];
        const arr = s.wishes.slice(), i = arr.indexOf(id), j = up ? i - 1 : i + 1;
        if (i < 0 || j < 0 || j >= arr.length) return;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        s.wishes = arr; save(); draw();
      }
    };
    m.onchange = e => {
      const cb = e.target;
      if (cb.type !== 'checkbox') return;
      if (cb.matches('[data-gen]')) {
        const key = { alone: 'alone', girl: 'wishGirl', boy: 'wishBoy' }[cb.dataset.gen];
        if (cb.checked) s[key] = key === 'alone' ? {} : true; else delete s[key];
        tidy(); save(); draw(); return;
      }
      if (cb.matches('[data-wstrict]')) {
        if (cb.checked) s.wishStrict = true; else delete s.wishStrict;
        if (s.alone) s.alone = {}; // gammalt strikt-fält på "sitta själv" ersätts av det gemensamma
        save(); draw(); return;
      }
      if (cb.matches('[data-wranked]')) {
        if (cb.checked) s.wishRanked = true; else delete s.wishRanked;
        save(); draw(); return;
      }
      let sel = (s[kind] || []).slice();
      if (cb.checked) { if (sel.length < max) sel.push(cb.value); }
      else sel = sel.filter(i => i !== cb.value);
      s[kind] = sel;
      tidy();
      save();
      draw();
    };
    m.onclose = () => { m.oninput = null; if (ctx) ctx.onClose(); else render(); };
    if (!m.open) m.showModal();
    setTimeout(() => { const sr = $('#pk-search', m); if (sr && window.matchMedia('(hover: hover)').matches) sr.focus(); }, 30);
  }

  function openPosPicker(sid, ctx) {
    const k = ctx ? ctx.klass : klass(ui.classId);
    const s = ctx ? ctx.student : k.students.find(x => x.id === sid);
    if (!s) return;
    const save = ctx ? ctx.save : saveState;
    const note = ctx ? ctx.answer : s.answer && s.answer.text;
    const m = $('#modal');
    const setCells = cells => {
      if (!cells.length) { delete s.pos; return; }
      s.pos = { cells: [...cells].sort((a, b) => a - b), strict: !!(s.pos && s.pos.strict) };
    };
    const draw = () => {
      const cells = posCells(s), strict = !!(s.pos && s.pos.strict);
      m.innerHTML = `<form method="dialog" class="modal">
        <h3>Var i klassrummet ska ${esc(s.name)} sitta?</h3>
        ${note ? `<div class="pk-note">💬 ${esc(s.name)} skrev: <q>${esc(note)}</q></div>` : ''}
        <p class="muted small">Klicka i en eller flera rutor. Klicka på en rubrik för att välja en hel rad eller sida. Vänster och höger räknas som eleverna ser det, med ansiktet mot tavlan.</p>
        <div class="posgrid">
          <span></span><div class="board pboard">Tavla</div>
          <span></span>${POS_COLS.map((c, i) => `<button type="button" class="phead" data-pcol="${i}">${c[0].toUpperCase() + c.slice(1)}</button>`).join('')}
          ${[0, 1, 2].map(r => `<button type="button" class="phead row" data-prow="${r}">${POS_ROWS[r]}</button>` +
            [0, 1, 2].map(c => { const i = r * 3 + c; return `<button type="button" class="posc ${cells.includes(i) ? 'on' : ''} ${strict ? 'strict' : ''}" data-pcell="${i}">${posLabel(i)}</button>`; }).join('')).join('')}
        </div>
        <label class="check strictbox"><input type="checkbox" data-pstrict ${strict ? 'checked' : ''}> <span><b>Strikt</b> – måste följas</span></label>
        <p class="small ${strict ? 'bad-text' : 'muted'}">${strict
          ? 'Eleven placeras alltid i någon av de valda rutorna, så länge det finns plats där. Strikta krav går före alla andra önskemål.'
          : 'Ett önskemål: appen försöker uppfylla det, men det kan vika för t.ex. "ska inte sitta med" eller andra elevers strikta krav.'}</p>
        <div class="row between"><button type="button" class="btn ghost" data-pclear ${cells.length ? '' : 'disabled'}>Ta bort platsönskemålet</button><button class="btn primary">Klar</button></div>
      </form>`;
    };
    m.onclick = e => {
      const t = e.target;
      const c = t.closest('[data-pcell]'), r = t.closest('[data-prow]'), co = t.closest('[data-pcol]'), cl = t.closest('[data-pclear]');
      if (!(c || r || co || cl)) return;
      const cells = new Set(posCells(s));
      const toggleAll = list => { const full = list.every(i => cells.has(i)); list.forEach(i => (full ? cells.delete(i) : cells.add(i))); };
      if (c) { const i = +c.dataset.pcell; if (cells.has(i)) cells.delete(i); else cells.add(i); }
      if (r) toggleAll([0, 1, 2].map(j => +r.dataset.prow * 3 + j));
      if (co) toggleAll([0, 1, 2].map(j => j * 3 + +co.dataset.pcol));
      if (cl) cells.clear();
      setCells([...cells]);
      save(); draw();
    };
    m.onchange = e => {
      if (!e.target.matches('[data-pstrict]')) return;
      s.pos = { cells: posCells(s), strict: e.target.checked };
      save(); draw();
    };
    m.onclose = () => { m.onclick = null; if (ctx) ctx.onClose(); else render(); };
    draw();
    if (!m.open) m.showModal();
  }

  function openTransfer() {
    const c = ensureCurrent();
    const k = klass(c.classId), from = room(c.roomId);
    const others = S.rooms.filter(x => x.id !== c.roomId);
    if (!others.length) return toast('Det finns inget annat klassrum att flytta till.');
    if (!Object.keys(c.assignment).length) return toast('Det finns ingen placering att flytta.');
    const placed = Object.keys(c.assignment).length;
    const m = $('#modal');
    m.onchange = null; m.onclick = null; m.onclose = null;
    m.innerHTML = `<form method="dialog" class="modal">
      <h3>Flytta placeringen till ett annat klassrum</h3>
      <p class="small muted">${esc(k.name)} sitter just nu i <b>${esc(from.name)}</b> (${placed} elever placerade). Bänkkompisarna hålls ihop och varje bänk hamnar så nära samma ställe i det nya rummet som möjligt – fram blir fram, vänster blir vänster. Låsta elever förblir låsta.</p>
      <label class="field">Flytta till <select id="tr-room">${others.map(x => `<option value="${x.id}">${esc(x.name)} – ${x.desks.length} bänkar, ${x.desks.length * 2} platser</option>`).join('')}</select></label>
      <p class="small" id="tr-warn"></p>
      <p class="small muted">Den ursprungliga placeringen påverkas inte om den är sparad. Spara den flyttade placeringen som en ny när du är nöjd.</p>
      <div class="row end"><button class="btn ghost" value="cancel">Avbryt</button><button type="button" class="btn primary" data-do-transfer>Flytta</button></div>
    </form>`;
    const warn = () => {
      const t = room($('#tr-room', m).value);
      const free = t.desks.length * 2;
      $('#tr-warn', m).innerHTML = free < placed
        ? `<span class="bad-text">${esc(t.name)} har bara ${free} platser – ${placed - free} ${placed - free === 1 ? 'elev' : 'elever'} kommer att sakna plats.</span>`
        : t.desks.length < Object.keys(groupByDesk(c.assignment)).length
          ? `<span class="muted">${esc(t.name)} har färre bänkar än det sitter par/ensamma nu – några som sitter ensamma kan behöva dela bänk.</span>` : '';
    };
    m.onchange = e => { if (e.target.id === 'tr-room') warn(); };
    m.onclick = e => {
      if (!e.target.closest('[data-do-transfer]')) return;
      const to = room($('#tr-room', m).value);
      const res = Lottning.transfer(from, to, c.assignment, c.locks);
      c.roomId = to.id;
      c.assignment = res.assignment;
      c.locks = res.locks;
      c.savedId = null;
      ui.sel = null;
      ui.transferInfo = { roomId: to.id, from: from.name, keptPairs: res.keptPairs, totalPairs: res.totalPairs, unplaced: res.unplaced.length };
      ui.tab = 'lottning';
      save();
      m.close();
      render();
      toast(`Placeringen är flyttad till ${to.name}.`);
    };
    warn();
    m.showModal();
  }
  function groupByDesk(asg) {
    const g = {};
    Object.keys(asg).forEach(sid => { g[sid.split(':')[0]] = true; });
    return g;
  }

  function openChangelog() {
    const m = $('#modal');
    m.onchange = null; m.onclick = null; m.onclose = null;
    m.innerHTML = `<form method="dialog" class="modal changelog">
      <h3>Uppdateringar</h3>
      <p class="small">Du kör version <b>${APP_VERSION}</b>.${latestVersion
        ? latestVersion === APP_VERSION ? ' <span class="good-text">✓ Det är den senaste versionen.</span>' : ` <span class="bad-text">En nyare version (${esc(latestVersion)}) finns – ladda om sidan.</span>`
        : ' <span class="muted">(Kunde inte kontrollera om det finns en nyare version just nu.)</span>'}</p>
      ${CHANGELOG.map(c => `<div class="cl-item ${c.v === APP_VERSION ? 'current' : ''}"><div class="cl-head"><b>v${c.v}</b><span class="muted small">${c.date}</span>${c.v === APP_VERSION ? '<span class="tag">igång nu</span>' : ''}</div><ul>${c.items.map(i => `<li>${i}</li>`).join('')}</ul></div>`).join('')}
      <div class="row between"><button type="button" class="btn ghost" data-reload>Ladda om sidan</button><button class="btn primary">Stäng</button></div>
    </form>`;
    m.onclick = e => { if (e.target.closest('[data-reload]')) location.reload(); };
    m.showModal();
  }

  // Kollar om det finns en nyare version publicerad (version.json hämtas förbi cachen).
  let latestVersion = null;
  function checkVersion() {
    if (location.protocol === 'file:') return;
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d || !d.version) return;
        latestVersion = d.version;
        const bar = $('#updbar');
        if (latestVersion !== APP_VERSION && bar) {
          bar.innerHTML = `En nyare version (${esc(latestVersion)}) finns. Du kör ${APP_VERSION}. <button class="btn" data-reload-bar>Ladda om</button>`;
          bar.hidden = false;
        }
        const vb = $('#verbtn');
        if (vb) vb.classList.toggle('stale', latestVersion !== APP_VERSION);
      })
      .catch(() => {});
  }

  // ---------- Import: förhandsgranskning ----------
  let xlsxPromise = null;
  function loadXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlsxPromise) {
      xlsxPromise = new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.src = 'js/vendor/xlsx.core.min.js?v=' + APP_VERSION;
        sc.onload = () => (window.XLSX ? resolve(window.XLSX) : reject(new Error('XLSX saknas')));
        sc.onerror = () => { xlsxPromise = null; reject(new Error('Kunde inte ladda Excel-stödet')); };
        document.head.appendChild(sc);
      });
    }
    return xlsxPromise;
  }

  function importFile(file) {
    loadXLSX().then(X => file.arrayBuffer().then(buf => {
      const wb = X.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = X.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
      if (!rows.some(r => r.some(c => String(c).trim()))) return toast('Filen verkar vara tom.');
      ImportUI.open({ rows, source: file.name });
    })).catch(() => toast('Filen kunde inte läsas. Är det en Excel- eller CSV-fil?'));
  }



  // ----- Klassrum -----
  function renderKlassrum(v) {
    if (!room(ui.roomId)) ui.roomId = S.rooms[0]?.id || null;
    const r = room(ui.roomId);
    const list = `<aside class="side card"><h3>Klassrum</h3><div class="items">${S.rooms.map(x =>
      `<button class="item ${x.id === ui.roomId ? 'active' : ''}" data-pick-room="${x.id}"><span>${esc(x.name)}</span><small>${x.desks.length * 2} platser</small></button>`).join('') ||
      '<p class="muted small">Inga klassrum ännu.</p>'}</div><button class="btn full" data-action="new-room">+ Nytt klassrum</button></aside>`;
    if (!r) { v.innerHTML = `<div class="split">${list}<section class="card main"><p class="muted">Skapa ett klassrum för att börja.</p></section></div>`; return; }

    const J = joins(r);
    const joined = r.desks.filter(d => J[d.id].a || J[d.id].b).length;
    const tools = [['h', 'Bänk vågrät'], ['v', 'Bänk lodrät'], ['move', 'Flytta'], ['del', 'Ta bort']];
    const hints = {
      h: 'Klicka på en tom ruta för att ställa ut en bänk. Klicka på en befintlig bänk för att vrida den.',
      v: 'Klicka på en tom ruta för att ställa ut en lodrät bänk. Klicka på en befintlig bänk för att vrida den.',
      move: ui.moving ? 'Klicka på rutan där bänken ska stå (klicka på bänken igen för att avbryta).' : 'Klicka på bänken du vill flytta.',
      del: 'Klicka på en bänk för att ta bort den.'
    };
    v.innerHTML = `<div class="split">${list}<section class="card main">
      <div class="row between">
        <input class="title-input" data-room-name value="${esc(r.name)}" aria-label="Klassrummets namn">
        <div class="row"><button class="btn ghost" data-action="dup-room">Duplicera</button><button class="btn ghost danger" data-action="del-room">Ta bort</button></div>
      </div>
      <div class="row wrap gap">
        <label class="field">Kolumner <input type="number" min="2" max="24" value="${r.cols}" data-room-cols></label>
        <label class="field">Rader <input type="number" min="2" max="20" value="${r.rows}" data-room-rows></label>
        <span class="muted small">${r.desks.length} bänkar · ${r.desks.length * 2} platser${joined ? ` · ${joined} bänkar står kant i kant` : ''}</span>
      </div>
      <div class="row wrap gap">
        <div class="seg tools">${tools.map(([t, l]) => `<button class="${ui.tool === t ? 'on' : ''}" data-tool="${t}">${l}</button>`).join('')}</div>
        <button class="btn ghost" data-action="clear-desks" ${r.desks.length ? '' : 'disabled'}>Rensa alla bänkar</button>
        <span class="spacer"></span>
        <button class="btn ${ui.zones ? 'primary' : 'ghost'}" data-action="zones" title="Visa hur platsönskemålens 3 × 3 rutor läggs ut i det här klassrummet">${ui.zones ? 'Dölj zoner' : 'Visa zoner'}</button>
        <button class="btn ghost" data-action="flip">${ui.flipped ? 'Elevvy (tavlan uppe)' : 'Lärarvy (tavlan nere)'}</button>
      </div>
      <p class="hint">${hints[ui.tool] || ''}</p>
      ${ui.zones ? '<p class="hint">Zonerna visar hur platsönskemålen (fram/mitten/bak, vänster/mitten/höger) översätts till platser i just det här klassrummet. Vänster och höger räknas från eleverna, med ansiktet mot tavlan.</p>' : ''}
      ${roomGrid(r, { edit: true })}
      <div class="add-box gr-config">
        <div class="row between"><b>Grupprum till ${esc(r.name)}</b><button class="btn" data-action="add-gr">+ Lägg till grupprum</button></div>
        ${(r.groupRooms || []).length ? `<div class="gr-rows">${r.groupRooms.map(g => `
          <div class="row wrap gap gr-row">
            <input value="${esc(g.name)}" data-gr-name="${g.id}" aria-label="Grupprummets namn">
            <label class="row small muted">Max grupper <input type="number" min="1" max="10" value="${g.maxGroups || 1}" data-gr-max="${g.id}"></label>
            <button class="icon danger" data-gr-del="${g.id}" title="Ta bort grupprummet">×</button>
          </div>`).join('')}</div>` : '<p class="muted small">Inga grupprum ännu. Lägg till de grupprum som hör till det här klassrummet – de används under fliken Grupprum.</p>'}
        <label class="row small muted">Max grupper som stannar i klassrummet <input type="number" min="1" max="20" value="${r.mainMaxGroups || ''}" placeholder="alla" data-main-max></label>
      </div>
      <details class="add-box">
        <summary>Snabbmall – skapa bänkrader automatiskt</summary>
        <div class="row wrap gap">
          <label class="field">Bänkar per rad <input type="number" id="t-per" min="1" max="10" value="4"></label>
          <label class="field">Antal rader <input type="number" id="t-rows" min="1" max="10" value="4"></label>
          <label class="field">Bänkar som står ihop <select id="t-join">
            <option value="1">1 (fristående)</option><option value="2" selected>2</option><option value="3">3</option><option value="99">Hela raden</option>
          </select></label>
          <button class="btn primary" data-action="template">Skapa</button>
        </div>
        <p class="muted small">Ersätter bänkarna som finns i klassrummet nu. Du kan sedan justera för hand.</p>
      </details>
      <p class="muted small">Bänkar som står kant i kant i samma riktning räknas som grannar. Eleven på kanten har då någon på båda sidor, vilket ger lottningen fler sätt att uppfylla önskemål.</p>
    </section></div>`;
  }

  function editGridClick(x, y, deskId) {
    const r = room(ui.roomId);
    if (!r) return;
    if (ui.tool === 'del') {
      if (deskId) r.desks = r.desks.filter(d => d.id !== deskId);
    } else if (ui.tool === 'move') {
      if (deskId) ui.moving = ui.moving === deskId ? null : deskId;
      else if (ui.moving) {
        const d = r.desks.find(dd => dd.id === ui.moving);
        if (d) {
          const spot = findSpot(r, x, y, d.orient === 'v' ? 'v' : 'h', d.id);
          if (spot) { d.x = spot[0]; d.y = spot[1]; }
          else { toast('Bänken får inte plats där.'); return; }
        }
        ui.moving = null;
      }
    } else {
      if (deskId) {
        const d = r.desks.find(dd => dd.id === deskId);
        const no = d.orient === 'v' ? 'h' : 'v';
        if (fits(r, d.x, d.y, no, d.id)) d.orient = no;
        else toast('Bänken kan inte vridas här – det är fullt.');
      } else {
        const o = ui.tool === 'v' ? 'v' : 'h';
        const spot = findSpot(r, x, y, o);
        if (spot) r.desks.push({ id: uid(), x: spot[0], y: spot[1], orient: o });
        else { toast('Bänken får inte plats där.'); return; }
      }
    }
    save();
    render();
  }

  // Hittar var en bänk ska stå när man klickar på en ruta. I tavelvyn växer
  // bänken åt andra hållet i modellen, så att den ser ut att växa åt höger/nedåt.
  function findSpot(r, x, y, o, ignore) {
    const alt = o === 'h' ? [x - 1, y] : [x, y - 1];
    const tries = ui.flipped ? [alt, [x, y]] : [[x, y], alt];
    return tries.find(([px, py]) => fits(r, px, py, o, ignore)) || null;
  }

  function resizeRoom(r, cols, rows) {
    const out = r.desks.filter(d => deskCells(d).some(([a, b]) => a >= cols || b >= rows));
    if (out.length && !confirm(`${out.length} bänk(ar) hamnar utanför och tas bort. Fortsätta?`)) { render(); return; }
    r.cols = cols; r.rows = rows;
    r.desks = r.desks.filter(d => !out.includes(d));
    save(); render();
  }

  // ----- Sparade -----
  function renderSparade(v) {
    const list = S.results
      .filter(x => !ui.resFilter || x.classId === ui.resFilter)
      .sort((a, b) => (b.updated || b.created).localeCompare(a.updated || a.created));
    v.innerHTML = `<section class="card">
      <div class="row between"><h2 class="h">Sparade placeringar</h2>
        <label class="field">Visa <select data-res-filter><option value="">Alla klasser</option>${S.classes.map(c =>
          `<option value="${c.id}" ${ui.resFilter === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></div>
      ${list.length ? `<div class="table-wrap"><table class="list-table"><thead><tr><th>Namn</th><th>Klass</th><th>Klassrum</th><th>Sparad</th><th></th></tr></thead><tbody>${list.map(x => `
        <tr><td><b>${esc(x.name)}</b></td>
        <td>${esc(klass(x.classId)?.name || (x.className || '?') + ' (borttagen)')}</td>
        <td>${esc(room(x.roomId)?.name || (x.roomName || '?') + ' (borttaget)')}</td>
        <td class="muted small">${fmtDate(x.updated || x.created)}</td>
        <td><div class="row end"><button class="btn" data-open-result="${x.id}">Öppna</button><button class="btn ghost" data-transfer-result="${x.id}" ${S.rooms.length > 1 ? '' : 'disabled'} title="Öppna och flytta till ett annat klassrum">Flytta…</button><button class="btn ghost" data-rename-result="${x.id}">Byt namn</button><button class="icon danger" data-del-result="${x.id}" title="Ta bort">×</button></div></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Inga sparade placeringar ännu. Lotta under fliken Lottning och tryck på <b>Spara som ny placering</b>.</p>'}
    </section>`;
  }

  // ----- Data -----
  function renderData(v) {
    v.innerHTML = `
      <section class="card">
        <h2 class="h">Säkerhetskopia</h2>
        <p>Allt sparas automatiskt i den här webbläsaren. Det betyder att det finns kvar när du stänger sidan – men <b>bara på den här datorn, i den här webbläsaren</b>.</p>
        ${(() => { const b = window.Obsidian && window.Obsidian.backupStatus ? window.Obsidian.backupStatus() : null; return b && b.connected ? `<p class="small">💾 Appen säkerhetskopierar automatiskt till <code>${esc(b.folder)}</code> i ditt Obsidian-valv${b.lastAt ? ` – senast ${esc(b.lastText)}` : ''}. Där kan du också återställa (Elevlogg → 📓 Obsidian).</p>` : `<p class="small">💾 Kopplar du ditt Obsidian-valv (Elevlogg → 📓 Obsidian) säkerhetskopierar appen automatiskt dit varje dag du ändrar något.</p>`; })()}
        <p class="small">Filen du laddar ner här innehåller allt – också elevloggen. Använd den för att flytta allt till en annan dator, och förvara den på ett säkert ställe eftersom den innehåller anteckningar om eleverna.</p>
        <div class="row wrap gap">
          <button class="btn primary" data-action="export">Ladda ner säkerhetskopia</button>
          <label class="btn">Återställ från fil (ersätter allt)<input type="file" accept=".json,application/json" data-import="replace" hidden></label>
          <label class="btn">Importera och lägg till<input type="file" accept=".json,application/json" data-import="merge" hidden></label>
        </div>
        <p class="muted small">Just nu: ${S.rooms.length} klassrum · ${S.classes.length} klasser · ${S.classes.reduce((n, c) => n + c.students.length, 0)} elever · ${S.results.length} sparade placeringar · ${S.gr.history.length} grupprumstillfällen.</p>
      </section>
      <section class="card">
        <h2 class="h">Så fungerar lottningen</h2>
        <ul class="small">
          <li><b>Lotta ny placering</b> slumpar fram många placeringar och förbättrar dem steg för steg. Den försöker i första hand se till att <b>så många som möjligt</b> sitter bredvid minst en person de önskat – helst som bänkkompis, annars som granne vid en bänk som står kant i kant.</li>
          <li>Krockar med <b>"ska inte sitta med"</b> undviks mycket starkt.</li>
          <li>Regeln för <b>kön</b> följs om det går, men önskemål väger tyngre.</li>
          <li>Blir det tomma platser hamnar de helst i samma bänk, så att ingen sitter ensam i onödan.</li>
          <li><b>Lotta om platserna</b> behåller bänkkompisarna men flyttar paren till nya bänkar.</li>
          <li><b>Låsta</b> elever sitter kvar på sin plats vid nästa lottning.</li>
          <li>Varje lottning blir olika – lotta igen om du vill se ett annat förslag.</li>
        </ul>
      </section>
      <section class="card">
        <h2 class="h">Testa appen</h2>
        <p>Lägger till ett exempelklassrum och en exempelklass med kön och önskemål.</p>
        <button class="btn" data-action="sample">Ladda exempeldata</button>
      </section>
      <section class="card">
        <h2 class="h">Radera allt</h2>
        <p class="muted small">Tar bort alla klassrum, klasser och sparade placeringar från den här webbläsaren.</p>
        <button class="btn danger" data-action="wipe">Radera all data</button>
      </section>`;
  }

  function loadSample() {
    const r = {
      id: uid(), name: 'Exempelsal', cols: 0, rows: 0, desks: [],
      groupRooms: [{ id: uid(), name: 'Grupprum 1', maxGroups: 1 }, { id: uid(), name: 'Grupprum 2', maxGroups: 1 }, { id: uid(), name: 'Biblioteket', maxGroups: 2 }]
    };
    applyTemplate(r, 4, 4, 2);
    const names = [['Alva', 't'], ['Elias', 'k'], ['Maja', 't'], ['Hugo', 'k'], ['Ella', 't'], ['Liam', 'k'], ['Wilma', 't'], ['Noah', 'k'],
      ['Alice', 't'], ['William', 'k'], ['Saga', 't'], ['Oscar', 'k'], ['Ebba', 't'], ['Lucas', 'k'], ['Astrid', 't'], ['Adam', 'k'],
      ['Freja', 't'], ['Ludvig', 'k'], ['Selma', 't'], ['Charlie', 'k'], ['Agnes', 't'], ['Vincent', 'k'], ['Olivia', 't'], ['Theo', 'k'],
      ['Leah', 't'], ['Melvin', 'k']];
    const st = names.map(([n, g]) => ({ id: uid(), name: n, gender: g, wishes: [], avoid: [] }));
    st.forEach(s => {
      const same = st.filter(x => x !== s && x.gender === s.gender);
      const other = st.filter(x => x !== s && x.gender !== s.gender);
      const cnt = 1 + Math.floor(Math.random() * 3);
      while (s.wishes.length < cnt) {
        const poolArr = Math.random() < 0.8 ? same : other;
        const pick = poolArr[Math.floor(Math.random() * poolArr.length)];
        if (!s.wishes.includes(pick.id)) s.wishes.push(pick.id);
      }
    });
    st[1].avoid.push(st[3].id);
    st[0].avoid.push(st[6].id);
    st[4].pos = { cells: [6, 7, 8], strict: false };   // vill sitta längst bak
    st[9].pos = { cells: [0, 1, 2], strict: true };    // måste sitta längst fram
    st[15].pos = { cells: [6], strict: true };         // måste sitta längst bak till vänster
    st[20].alone = {}; st[20].wishes = [];               // vill sitta själv
    st[22].wishGirl = true;                              // vill sitta med en tjej, vilken som helst
    st[11].alone = {};                                   // vill sitta med sina kompisar – eller själv
    const k = { id: uid(), name: 'Exempelklass 7B', maxWishes: 3, students: st };
    S.rooms.push(r);
    const r2 = { id: uid(), name: 'Sal 12', cols: 0, rows: 0, desks: [], groupRooms: [{ id: uid(), name: 'Grupprum 12A', maxGroups: 1 }] };
    applyTemplate(r2, 3, 5, 1);
    S.rooms.push(r2);
    S.classes.push(k);
    S.current = { classId: k.id, roomId: r.id, assignment: {}, locks: [], absent: [], opts: { wishes: true, avoid: true, pos: true, gender: 'same', mix: 1 } };
    ui.roomId = r.id; ui.classId = k.id; ui.tab = 'lottning';
    save(); render();
    toast('Exempeldata inlagd – tryck på Lotta!');
  }

  // ---------- Händelser ----------
  const actions = {
    'lotta-full': () => lotta('full'),
    'lotta-desks': () => lotta('desks'),
    'transfer': () => openTransfer(),
    'close-transfer': () => { ui.transferInfo = null; render(); },
    'clear-locks': () => { S.current.locks = []; save(); render(); },
    'flip': () => { ui.flipped = !ui.flipped; render(); },
    'zones': () => { ui.zones = !ui.zones; render(); },
    'print': () => window.print(),
    'save-result': () => {
      const c = ensureCurrent(), k = klass(c.classId), r = room(c.roomId);
      if (!Object.keys(c.assignment).length) return toast('Det finns ingen placering att spara.');
      const name = ($('#resname').value || '').trim() || `${k.name} – vecka ${isoWeek()}`;
      const res = {
        id: uid(), name, classId: c.classId, roomId: c.roomId, created: new Date().toISOString(),
        assignment: { ...c.assignment }, locks: [...c.locks], absent: [...c.absent], opts: { ...c.opts },
        names: Object.fromEntries(k.students.map(s => [s.id, s.name])), className: k.name, roomName: r.name
      };
      S.results.push(res);
      c.savedId = res.id;
      save(); render(); toast('Placeringen är sparad.');
    },
    'update-result': () => {
      const c = ensureCurrent(), k = klass(c.classId), r = room(c.roomId);
      const res = S.results.find(x => x.id === c.savedId);
      if (!res) return;
      Object.assign(res, {
        name: ($('#resname').value || '').trim() || res.name, classId: c.classId, roomId: c.roomId, updated: new Date().toISOString(),
        assignment: { ...c.assignment }, locks: [...c.locks], absent: [...c.absent], opts: { ...c.opts },
        names: Object.fromEntries(k.students.map(s => [s.id, s.name])), className: k.name, roomName: r.name
      });
      save(); render(); toast('Den sparade placeringen är uppdaterad.');
    },
    'sample': loadSample,
    'new-class': () => {
      const name = prompt('Vad heter klassen?', '');
      if (name === null) return;
      const k = { id: uid(), name: name.trim() || 'Ny klass', maxWishes: 3, students: [] };
      S.classes.push(k); ui.classId = k.id; save(); render();
      setTimeout(() => $('#bulk')?.focus(), 0);
    },
    'del-class': () => {
      const k = klass(ui.classId);
      if (!k || !confirm(`Ta bort klassen "${k.name}" med alla elever och önskemål?`)) return;
      S.classes = S.classes.filter(c => c !== k); ui.classId = null; save(); render();
    },
    'bulk-add': () => {
      const text = $('#bulk').value;
      ui.bulkDraft = text;
      const parsed = Import.parseText(text);
      if (parsed.table) return ImportUI.open({ rows: parsed.table, source: 'inklistrad tabell' });
      if (!parsed.entries.length) return toast('Skriv minst ett namn.');
      ImportUI.open({ text, source: 'text' });
    },
    'export-xlsx': () => {
      const k = klass(ui.classId);
      loadXLSX().then(X => {
        const nameOf = id => k.students.find(s => s.id === id)?.name;
        const rows = k.students.length ? Import.toRows(k.students, nameOf) : Import.EXAMPLE_ROWS;
        const ws = X.utils.aoa_to_sheet(rows);
        ws['!cols'] = [{ wch: 18 }, { wch: 6 }, { wch: 28 }, { wch: 24 }, { wch: 26 }, { wch: 12 }, { wch: 12 }];
        const wb = X.utils.book_new();
        X.utils.book_append_sheet(wb, ws, 'Elever');
        const safe = k.name.replace(/[^\wåäöÅÄÖ -]/g, '').trim() || 'klass';
        X.writeFile(wb, k.students.length ? `${safe}.xlsx` : 'elevmall.xlsx');
      }).catch(() => toast('Excel-stödet kunde inte laddas.'));
    },
    'export-text': () => {
      const k = klass(ui.classId);
      const nameOf = id => k.students.find(s => s.id === id)?.name;
      const text = k.students.map(s => Import.toLine(s, nameOf)).join('\n');
      const m = $('#modal');
      m.onchange = null; m.onclose = null;
      m.innerHTML = `<form method="dialog" class="modal">
        <h3>${esc(k.name)} som text</h3>
        <p class="small muted">Samma format som när du lägger till elever. Kopiera och spara, eller klistra in i en annan klass.</p>
        <textarea rows="14" readonly class="mono">${esc(text)}</textarea>
        <div class="row between"><button type="button" class="btn" data-copy-text>Kopiera</button><button class="btn primary">Stäng</button></div></form>`;
      m.onclick = e => {
        if (!e.target.closest('[data-copy-text]')) return;
        const ta = $('textarea', m); ta.select();
        (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Kopierat!')).catch(() => { document.execCommand('copy'); toast('Kopierat!'); });
      };
      m.showModal();
    },
    'new-room': () => {
      const name = prompt('Vad heter klassrummet?', '');
      if (name === null) return;
      const r = { id: uid(), name: name.trim() || 'Nytt klassrum', cols: 12, rows: 8, desks: [] };
      S.rooms.push(r); ui.roomId = r.id; save(); render();
    },
    'dup-room': () => {
      const r = room(ui.roomId);
      const copy = {
        id: uid(), name: r.name + ' (kopia)', cols: r.cols, rows: r.rows, desks: r.desks.map(d => ({ ...d, id: uid() })),
        groupRooms: (r.groupRooms || []).map(g => ({ ...g, id: uid() })), mainMaxGroups: r.mainMaxGroups
      };
      S.rooms.push(copy); ui.roomId = copy.id; save(); render();
    },
    'del-room': () => {
      const r = room(ui.roomId);
      if (!r || !confirm(`Ta bort klassrummet "${r.name}"?`)) return;
      S.rooms = S.rooms.filter(x => x !== r); ui.roomId = null; save(); render();
    },
    'add-gr': () => {
      const r = room(ui.roomId);
      r.groupRooms = r.groupRooms || [];
      r.groupRooms.push({ id: uid(), name: 'Grupprum ' + (r.groupRooms.length + 1), maxGroups: 1 });
      save(); render();
    },
    'clear-desks': () => {
      const r = room(ui.roomId);
      if (!confirm('Ta bort alla bänkar i klassrummet?')) return;
      r.desks = []; save(); render();
    },
    'template': () => {
      const r = room(ui.roomId);
      const per = clamp(parseInt($('#t-per').value, 10) || 4, 1, 10);
      const rows = clamp(parseInt($('#t-rows').value, 10) || 4, 1, 10);
      const join = parseInt($('#t-join').value, 10) || 1;
      if (r.desks.length && !confirm('Ersätta bänkarna som finns nu?')) return;
      applyTemplate(r, per, rows, join); save(); render();
    },
    'export': () => {
      const E = window.Elevlogg;
      const data = { app: 'bankplacering-backup', version: 1, appVersion: APP_VERSION, created: new Date().toISOString(), state: S, entries: E ? E._entries() : [], bedomning: window.Bedomning ? window.Bedomning._all() : [] };
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `bankplacering-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    'wipe': () => {
      if (!confirm('Radera ALLA klassrum, klasser och sparade placeringar? Det går inte att ångra.')) return;
      S = blank(); save(); render(); toast('All data är raderad.');
    }
  };

  function onClick(e) {
    const t = e.target;
    const hb = t.closest('[data-homebk]');
    if (hb) {
      const O = window.Obsidian, a = hb.dataset.homebk;
      if (a === 'connect') { if (window.Elevlogg && window.Elevlogg.setView) window.Elevlogg.setView('obsidian'); ui.tab = 'elevlogg'; render(); window.scrollTo(0, 0); }
      if (a === 'allow') O.reconnect().then(render);
      if (a === 'now') O.writeBackup().then(render);
      if (a === 'persist') navigator.storage.persist().then(ok => { toast(ok ? 'Appens data är skyddad mot automatisk rensning.' : 'Webbläsaren sa nej just nu. Det brukar gå när du har använt appen ett tag, eller om du installerar den som app (ikonen i adressfältet).'); fillStorage(); });
      return;
    }
    const go = t.closest('[data-go]');
    if (go) { ui.tab = go.dataset.go; render(); window.scrollTo(0, 0); return; }
    if (ui.tab === 'elevlogg' && window.Elevlogg && window.Elevlogg.onClick(e)) return;
    if (ui.tab === 'resultat' && window.Resultat && window.Resultat.onClick(e)) return;
    if (ui.tab === 'bedomning' && window.Bedomning && window.Bedomning.onClick(e)) return;
    if (ui.tab === 'grupprum' && window.Grupprum && window.Grupprum.onClick(e)) return;
    if (ui.tab === 'guider' && window.Guide && window.Guide.onClick(e)) return;
    const act = t.closest('[data-action]');
    if (act) { if (!act.disabled) actions[act.dataset.action]?.(act); return; }

    // Lottning
    const lk = t.closest('[data-lock]');
    if (lk) {
      const c = S.current, id = lk.dataset.lock;
      if (!c.assignment[id]) return;
      c.locks = c.locks.includes(id) ? c.locks.filter(s => s !== id) : [...c.locks, id];
      save(); render(); return;
    }
    const seat = t.closest('[data-seat]');
    if (seat) { seatClick(seat.dataset.seat); return; }
    const ab = t.closest('[data-absent]');
    if (ab) {
      const c = S.current, id = ab.dataset.absent;
      if (c.absent.includes(id)) c.absent = c.absent.filter(x => x !== id);
      else {
        c.absent.push(id);
        Object.keys(c.assignment).forEach(s => { if (c.assignment[s] === id) { delete c.assignment[s]; c.locks = c.locks.filter(l => l !== s); } });
      }
      save(); render(); return;
    }
    const pl = t.closest('[data-place]');
    if (pl) { ui.sel = ui.sel && ui.sel.student === pl.dataset.place ? null : { student: pl.dataset.place }; render(); return; }

    // Klasser
    const pc = t.closest('[data-pick-class]');
    if (pc) { ui.classId = pc.dataset.pickClass; render(); return; }
    const gb = t.closest('[data-gender]');
    if (gb) {
      const s = klass(ui.classId).students.find(x => x.id === gb.dataset.sid);
      s.gender = gb.dataset.gender; save(); render(); return;
    }
    const ew = t.closest('[data-edit-wishes]');
    if (ew) { openPicker(ew.dataset.editWishes, 'wishes'); return; }
    const ep = t.closest('[data-edit-pos]');
    if (ep) { openPosPicker(ep.dataset.editPos); return; }
    const ea = t.closest('[data-edit-avoid]');
    if (ea) { openPicker(ea.dataset.editAvoid, 'avoid'); return; }
    if (ui.tab === 'klasser' && klass(ui.classId) && ImportUI.onClassClick(e, klass(ui.classId))) return;
    const rvt = t.closest('[data-review]');
    if (rvt) { const s = klass(ui.classId).students.find(x => x.id === rvt.dataset.review); if (s.review) delete s.review; else s.review = true; save(); render(); return; }
    const rvd = t.closest('[data-review-done]');
    if (rvd) { const s = klass(ui.classId).students.find(x => x.id === rvd.dataset.reviewDone); delete s.review; save(); render(); toast(`${s.name} är granskad.`); return; }
    if (t.closest('[data-review-all]')) { klass(ui.classId).students.forEach(s => { delete s.review; }); save(); render(); return; }
    const ds = t.closest('[data-del-student]');
    if (ds) {
      const k = klass(ui.classId), id = ds.dataset.delStudent;
      const s = k.students.find(x => x.id === id);
      if (!confirm(`Ta bort ${s.name}?`)) return;
      k.students = k.students.filter(x => x.id !== id);
      k.students.forEach(x => { x.wishes = (x.wishes || []).filter(w => w !== id); x.avoid = (x.avoid || []).filter(w => w !== id); });
      save(); render(); return;
    }

    // Klassrum
    const pr = t.closest('[data-pick-room]');
    if (pr) { ui.roomId = pr.dataset.pickRoom; ui.moving = null; render(); return; }
    const grDel = t.closest('[data-gr-del]');
    if (grDel) {
      const r = room(ui.roomId), g = r.groupRooms.find(x => x.id === grDel.dataset.grDel);
      if (!confirm(`Ta bort ${g.name}? Historiken i cirkulationsschemat finns kvar.`)) return;
      r.groupRooms = r.groupRooms.filter(x => x !== g); save(); render(); return;
    }
    const tool = t.closest('[data-tool]');
    if (tool) { ui.tool = tool.dataset.tool; ui.moving = null; render(); return; }
    const desk = t.closest('.grid.edit .desk');
    if (desk) { editGridClick(null, null, desk.dataset.desk); return; }
    const cell = t.closest('.grid.edit .cell');
    if (cell) { editGridClick(+cell.dataset.x, +cell.dataset.y, null); return; }

    // Sparade
    const or = t.closest('[data-open-result], [data-transfer-result]');
    if (or) {
      if (or.disabled) return;
      const id = or.dataset.openResult || or.dataset.transferResult;
      const res = S.results.find(x => x.id === id);
      if (!klass(res.classId) || !room(res.roomId)) return toast('Klassen eller klassrummet finns inte längre.');
      S.current = { classId: res.classId, roomId: res.roomId, assignment: { ...res.assignment }, locks: [...(res.locks || [])], absent: [...(res.absent || [])], opts: { ...res.opts }, savedId: res.id };
      ui.tab = 'lottning'; ui.sel = null; ui.transferInfo = null; save(); render();
      if (or.dataset.transferResult) openTransfer();
      return;
    }
    const rr = t.closest('[data-rename-result]');
    if (rr) {
      const res = S.results.find(x => x.id === rr.dataset.renameResult);
      const name = prompt('Nytt namn:', res.name);
      if (name && name.trim()) { res.name = name.trim(); save(); render(); }
      return;
    }
    const dr = t.closest('[data-del-result]');
    if (dr) {
      const res = S.results.find(x => x.id === dr.dataset.delResult);
      if (!confirm(`Ta bort "${res.name}"?`)) return;
      S.results = S.results.filter(x => x !== res);
      if (S.current && S.current.savedId === res.id) S.current.savedId = null;
      save(); render();
    }
  }

  function onChange(e) {
    const t = e.target;
    if (ui.tab === 'elevlogg' && window.Elevlogg && window.Elevlogg.onChange(e)) return;
    if (ui.tab === 'resultat' && window.Resultat && window.Resultat.onChange(e)) return;
    if (ui.tab === 'bedomning' && window.Bedomning && window.Bedomning.onChange(e)) return;
    if (ui.tab === 'grupprum' && window.Grupprum && window.Grupprum.onChange(e)) return;
    if (t.matches('[data-field]')) {
      const c = ensureCurrent(), f = t.dataset.field;
      ui.transferInfo = null;
      if (f === 'classId') { c.classId = t.value; c.assignment = {}; c.locks = []; c.absent = []; c.savedId = null; }
      else if (f === 'roomId') { c.roomId = t.value; c.assignment = {}; c.locks = []; c.savedId = null; }
      else if (f === 'gender') c.opts.gender = t.value;
      else if (f === 'mix') c.opts.mix = +t.value || 0;
      else c.opts[f] = t.checked;
      ui.sel = null; save(); render(); return;
    }
    if (ui.tab === 'klasser' && klass(ui.classId) && ImportUI.onClassChange(e, klass(ui.classId))) return;
    if (t.matches('[data-ssort]')) { ui.studentSort = t.value; saveUi(); render(); return; }
    if (t.matches('[data-show-answers]')) { ui.showAnswers = t.checked; saveUi(); render(); return; }
    if (t.matches('[data-sfull]')) {
      const k = klass(ui.classId);
      const s = k.students.find(x => x.id === t.dataset.sfull);
      const nv = t.value.trim().replace(/\s+/g, ' ');
      if (s && nv && nv !== s.fullName) {
        const old = s.fullName;
        window.Obsidian.setFullName(k, s, nv);
        toast(`Hela namnet är ändrat till ${nv}. "${old}" sparas som smeknamn, så att importer fortfarande känner igen det. Elevfilen i Obsidian byter inte namn.`);
      }
      save(); render(); return;
    }
    if (t.matches('[data-sname]')) {
      const k = klass(ui.classId);
      const s = k.students.find(x => x.id === t.dataset.sname);
      const nv = t.value.trim().replace(/\s+/g, ' ');
      if (nv && nv !== s.name) {
        const old = s.name;
        s.name = nv;
        s.autoName = false; // namnet är satt för hand
        // Allt annat (önskemål, placeringar, grupprum) pekar på eleven, inte namnet – så det följer med.
        S.results.forEach(r => { if (r.classId === k.id && r.names && r.names[s.id]) r.names[s.id] = nv; });
        const ok = window.Import.nameKey(old), nk = window.Import.nameKey(nv);
        let note = '';
        if (ok !== nk && ui.rememberAlias !== false) { k.aliases = k.aliases || {}; k.aliases[ok] = s.id; note = ` "${old}" sparas som smeknamn, så att importer känner igen det.`; }
        toast(`Namnet är ändrat överallt.${note}`);
      }
      save(); render(); return;
    }
    if (t.matches('[data-class-name]')) { const k = klass(ui.classId); k.name = t.value.trim() || k.name; save(); render(); return; }
    if (t.matches('[data-max-wishes]')) { klass(ui.classId).maxWishes = clamp(parseInt(t.value, 10) || 0, 0, 10); save(); render(); return; }
    if (t.matches('[data-room-name]')) { const r = room(ui.roomId); r.name = t.value.trim() || r.name; save(); render(); return; }
    if (t.matches('[data-room-cols]')) { const r = room(ui.roomId); resizeRoom(r, clamp(parseInt(t.value, 10) || r.cols, 2, 24), r.rows); return; }
    if (t.matches('[data-room-rows]')) { const r = room(ui.roomId); resizeRoom(r, r.cols, clamp(parseInt(t.value, 10) || r.rows, 2, 20)); return; }
    if (t.matches('[data-gr-name]')) {
      const g = room(ui.roomId).groupRooms.find(x => x.id === t.dataset.grName);
      g.name = t.value.trim() || g.name; save(); render(); return;
    }
    if (t.matches('[data-gr-max]')) {
      const g = room(ui.roomId).groupRooms.find(x => x.id === t.dataset.grMax);
      g.maxGroups = clamp(parseInt(t.value, 10) || 1, 1, 10); save(); render(); return;
    }
    if (t.matches('[data-main-max]')) {
      const r = room(ui.roomId), n = parseInt(t.value, 10);
      r.mainMaxGroups = n > 0 ? clamp(n, 1, 20) : null; save(); render(); return;
    }
    if (t.matches('[data-res-filter]')) { ui.resFilter = t.value; render(); return; }
    if (t.matches('[data-xlsx-import]')) {
      const f = t.files[0];
      if (f) importFile(f);
      t.value = '';
      return;
    }
    if (t.matches('#bulk')) { ui.bulkDraft = t.value; return; }
    if (t.matches('[data-import]')) {
      const file = t.files[0];
      const mode = t.dataset.import;
      if (!file) return;
      file.text().then(async txt => {
        const raw = JSON.parse(txt);
        // Nya säkerhetskopior innehåller både appens data (state) och elevloggen (entries)
        const full = raw && raw.app === 'bankplacering-backup';
        const d = full ? raw.state : raw;
        const E = window.Elevlogg;
        if (!d || !Array.isArray(d.rooms) || !Array.isArray(d.classes)) throw new Error('bad');
        if (mode === 'replace') {
          if (!confirm(full ? 'Ersätta all data i appen – också elevloggen – med innehållet i filen?' : 'Ersätta all data i appen med innehållet i filen?')) return;
          S = normalize(d);
          if (full && E) await E.replaceAll(raw.entries || []);
          if (full && window.Bedomning && Array.isArray(raw.bedomning)) await window.Bedomning.replaceAll(raw.bedomning);
        } else {
          if (full && E) { const have = new Set(E._entries().map(x => x.id)); const add = (raw.entries || []).filter(x => x && x.id && !have.has(x.id)); if (add.length) await E.replaceAll(E._entries().concat(add)); }
          ['rooms', 'classes', 'results'].forEach(key => {
            const have = new Set(S[key].map(x => x.id));
            (d[key] || []).forEach(x => { if (!have.has(x.id)) S[key].push(x); });
          });
          const haveH = new Set(S.gr.history.map(x => x.id));
          ((d.gr && d.gr.history) || []).forEach(x => { if (!haveH.has(x.id)) S.gr.history.push(x); });
        }
        save(); render(); toast('Importen är klar.');
      }).catch(() => toast('Filen kunde inte läsas – är det en säkerhetskopia från appen?'));
      t.value = '';
    }
  }

  // Delas med grupprum.js
  window.BP = {
    get S() { return S; }, APP_VERSION, ui, save, replaceState, render, toast, esc, uid, clamp, room, klass, roomGrid, fmtDate, ensureCurrent, miniGrid, generalChips, saveUi, openPicker, openPosPicker
  };

  document.addEventListener('DOMContentLoaded', () => {
    const view = $('#view');
    view.addEventListener('click', onClick);
    view.addEventListener('change', onChange);
    $('.tabs').addEventListener('click', e => {
      const b = e.target.closest('[data-tab]');
      if (b) { ui.tab = b.dataset.tab; ui.sel = null; ui.moving = null; render(); window.scrollTo(0, 0); }
    });
    const vb = $('#verbtn');
    if (vb) { vb.textContent = 'v' + APP_VERSION; vb.addEventListener('click', openChangelog); }
    document.addEventListener('click', e => { if (e.target.closest('[data-reload-bar]')) location.reload(); });
    checkVersion();
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && (ui.sel || ui.moving)) { ui.sel = null; ui.moving = null; render(); }
    });
    render();
  });
})();
