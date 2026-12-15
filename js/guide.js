/* Bänkplacering – fliken Guider
 * En lång sida med innehållsförteckning högst upp. Klick i förteckningen
 * hoppar ner till rätt avsnitt; man kan också skrolla igenom allt.
 */
window.Guide = (() => {
  'use strict';

  // Bildernas mått, så att sidan inte hoppar när bilderna laddas
  const SIZES = {"import-elevsvar":[2320,644],"import-kolumner-gissade":[2320,424],"klass-att-granska":[1856,568],"data":[2440,516],"flytta-dialog":[1128,616],"flytta-info":[2448,186],"flytta-karta":[2448,1530],"gr-flaggor":[2380,782],"gr-grupper":[2388,790],"gr-historik":[2380,714],"gr-karta":[2380,1034],"gr-platser":[2448,402],"gr-resultat":[2448,900],"gr-schema":[2388,796],"gr-verktyg":[2388,188],"import-formular":[2408,2886],"klass-att-reda-ut":[1896,596],"klasser-import-forhand":[2408,1996],"klasser-import":[1888,1970],"klasser-lagg-till":[1888,632],"klasser-lista":[1896,1496],"klasser-onskemal":[1128,1758],"klasser-plats-rad":[1872,124],"klasser-plats-strikt":[1128,1030],"klasser-plats":[1128,1030],"klasser-rangordna":[1128,2052],"klasser-sitta-sjalv":[1128,1758],"klassrum-grupprum":[1888,512],"klassrum-mall":[1888,308],"klassrum-rita":[1896,1444],"klassrum-zoner":[1896,1130],"lottning-karta":[2448,1274],"lottning-kontroller":[2448,606],"lottning-rapport":[2448,438],"lottning-spara":[2448,176],"sparade":[2448,478],"uppdateringar":[1128,1538],"import-reda-ut-direkt":[2320,684],"import-ratta-namn":[2320,542],"import-gula-namn":[1120,560],"gr-plan":[2388,1356],"gr-registrera":[1120,1156],"gr-veckor":[2380,1032],"gr-lektioner":[2380,1032],"hem":[2448,726],"logg-handelse":[1600,1800],"logg-klass":[2448,1610],"logg-lektion":[2448,1264],"logg-vecka":[2440,1470],"logg-handelser":[2448,1116],"logg-handelse-detalj":[2448,2034],"logg-relationer":[2380,2088],"logg-relation":[2448,790],"logg-obsidian":[2372,1026],"logg-obsidian-elev":[2448,460],"logg-trappa":[2440,498],"logg-trappa-regler":[2440,632],"logg-elevlista":[2440,2600],"gr-skjut-fram":[1120,1260],"logg-uppmarksamma":[2440,562],"logg-mote-utskrift":[1800,2500],"hem-kopia":[2440,320],"logg-sakerhetskopia":[2440,966],"logg-mote":[1144,1192],"resultat-falt":[2440,983],"resultat-kontroll":[2440,1298],"resultat-koppla":[2440,1065],"bed-uppgift":[2440,1129],"bed-texter":[2440,2315],"bed-paket":[2440,1031],"bed-svar":[2440,1800],"bed-skriv":[2440,950]};
  const fig = (file, caption) =>
    `<figure class="gfig ${(SIZES[file] || [9999])[0] < 1300 ? 'narrow' : ''}"><img src="img/guide/${file}.jpg" width="${(SIZES[file] || [0])[0]}" height="${(SIZES[file] || [0, 0])[1]}" alt="${caption.replace(/<[^>]+>/g, '').replace(/"/g, '&quot;')}" loading="lazy" data-zoom><figcaption>${caption}</figcaption></figure>`;
  const steps = items => `<ol class="gsteps">${items.map(i => `<li>${i}</li>`).join('')}</ol>`;
  const tip = (t, kind = 'tip') => `<div class="gbox ${kind}"><b>${kind === 'ex' ? 'Exempel' : kind === 'warn' ? 'Bra att veta' : 'Tips'}</b>${t}</div>`;
  const top = '<button class="gtop" data-gjump="guide-top">↑ Till innehållet</button>';

  const SECTIONS = [
    {
      id: 'g-start', icon: '🧭', title: 'Kom igång', lead: 'Hur appen hänger ihop och i vilken ordning du gör saker.',
      body: () => `
        <p>Appen har två delar som bygger på samma klasser och klassrum:</p>
        <ul>
          <li><b>Lottning</b> – lottar vem som sitter var i klassrummet, med hänsyn till önskemål, kön och vilka som inte ska sitta ihop.</li>
          <li><b>Grupprum</b> – delar in klassen i grupper och lottar vilken grupp som får sitta i vilket grupprum, rättvist över tid.</li>
        </ul>
        <p>Första gången gör du så här:</p>
        ${steps([
          '<b>Klassrum</b> – rita upp hur bänkarna står och lägg till de grupprum som hör till salen.',
          '<b>Klasser</b> – skapa klassen, klistra in elevnamnen och fyll i kön och önskemål.',
          '<b>Lottning</b> – välj klass och klassrum och tryck på <i>Lotta ny placering</i>. Spara placeringen.',
          '<b>Grupprum</b> – utgå från placeringen, skapa grupper och lotta rum.'
        ])}
        ${tip('Vill du prova först? Gå till fliken <b>Data</b> och tryck på <i>Ladda exempeldata</i>. Då får du en färdig exempelsal med grupprum och en exempelklass med önskemål. Du kan ta bort den sedan.')}
        ${tip('Allt sparas automatiskt i webbläsaren på den dator du använder. Läs avsnittet <a href="#" data-gjump="g-data">Säkerhetskopia</a> om du vill använda appen på flera datorer.', 'warn')}`
    },
    {
      id: 'g-klassrum', icon: '🪑', title: 'Rita klassrummet', lead: 'Bänkar, tavelvy, bänkar som står ihop och snabbmallen.',
      body: () => `
        <p>Klassrummet är ett rutnät. <b>Varje ruta är en plats för en elev.</b> En bänk tar två rutor – det är alltid en dubbelbänk med två platser.</p>
        ${steps([
          'Gå till <b>Klassrum</b> och tryck på <i>+ Nytt klassrum</i>. Ge det ett namn, t.ex. salens nummer.',
          'Ställ in <b>Kolumner</b> (platser på bredden) och <b>Rader</b> (platser på djupet).',
          'Välj verktyget <b>Bänk vågrät</b> eller <b>Bänk lodrät</b> och klicka på en tom ruta för att ställa ut en bänk.',
          'Klicka på en bänk du redan ställt ut för att <b>vrida</b> den. Med <b>Flytta</b> klickar du först på bänken och sedan där den ska stå. Med <b>Ta bort</b> klickar du på bänken som ska bort.'
        ])}
        ${fig('klassrum-rita', 'Verktygen (markerade) väljer vad ett klick gör. Bänkar som står kant i kant får en mörk skarv emellan.')}
        <h3>Tavelvy – rita som du ser salen</h3>
        <p>Knappen <b>Lärarvy (tavlan nere)</b> vänder på ritningen så att tavlan hamnar längst ner, som när du står vid tavlan och tittar ut i klassen. Det är ofta lättare att rita salen så. Knappen <b>Elevvy (tavlan uppe)</b> vänder tillbaka. Vyn gäller både när du ritar och när du tittar på lottningen.</p>
        <h3>Bänkar som står ihop</h3>
        <p>Står två bänkar <b>kant i kant</b> (utan tom ruta emellan och åt samma håll) räknas eleverna på kanterna som <b>grannar</b>. En elev kan då ha en bänkkompis på ena sidan och en granne på andra sidan – och lottningen får fler sätt att uppfylla önskemål. Lämna en tom ruta mellan bänkarna om de ska stå isär.</p>
        <h3>Snabbmall</h3>
        <p>Har salen vanliga bänkrader går det fortare med <b>Snabbmall</b> längst ner. Ange hur många <b>dubbelbänkar per rad</b>, hur många <b>rader</b> och hur många bänkar som <b>står ihop</b>. Mallen ersätter bänkarna som finns, och du kan sedan justera för hand.</p>
        ${fig('klassrum-mall', 'Snabbmallen: 4 dubbelbänkar per rad, 4 rader, två och två ihop – som exempelsalen ovan.')}
        <h3>Grupprum till klassrummet</h3>
        <p>Under ritningen lägger du till de grupprum som hör till salen. För varje rum anger du <b>Max grupper</b> – hur många grupper rummet brukar kunna ta. Du kan också begränsa hur många grupper som får stanna kvar i klassrummet (tomt = alla). Mer om det i <a href="#" data-gjump="g-gr">guiden för grupprum</a>.</p>
        ${fig('klassrum-grupprum', 'Grupprummen som hör till salen. Här tar Biblioteket två grupper, de andra en var.')}
        ${tip('Har du flera salar som ser likadana ut? Rita en och tryck på <b>Duplicera</b>.')}`
    },
    {
      id: 'g-klasser', icon: '👥', title: 'Skapa klass och elever', lead: 'Klistra in namn, ange kön och fyll i önskemål.',
      body: () => `
        ${steps([
          'Gå till <b>Klasser</b> och tryck på <i>+ Ny klass</i>.',
          'Öppna <b>Lägg till eller importera elever</b> och skriv eller klistra in ett namn per rad. Skriv <code>, k</code> efter namnet för kille eller <code>, t</code> för tjej om du vill ange det direkt. Vill du fylla i allt på en gång – önskemål, plats och mer – se <a href="#" data-gjump="g-import">Importera elever</a>.',
          'Tryck på <b>Förhandsgranska och lägg till</b>, kontrollera listan och tryck på <b>Importera</b>.'
        ])}
        ${fig('klasser-lagg-till', 'Ett namn per rad. "k" och "t" efter kommat anger kön – det går också bra att låta bli och fylla i det sedan.')}
        <p>I tabellen kan du sedan ändra namn (klicka i namnet), välja <b>Kille/Tjej</b> och fylla i önskemål.</p>
        ${fig('klasser-lista', 'Elevtabellen. ♥ betyder att två elever har önskat varandra. Röda namn i sista kolumnen ska inte sitta med eleven.')}
        <h3 id="g-onskemal">Önskemål</h3>
        <p>Klicka i rutan <b>Önskar sitta med</b> på en elev. Där finns två sorters val, och du kan kombinera dem fritt:</p>
        <ul>
          <li><b>Allmänna val</b> överst: <b>Sitta själv</b>, <b>Med en tjej</b> och <b>Med en kille</b>. "En tjej" och "en kille" betyder vem som helst – det viktiga är att det är en tjej eller kille, inte vem.</li>
          <li><b>Namngivna kamrater</b> under: bocka i de klasskamrater eleven vill sitta med. Hur många man får välja ställer du in med <b>Max antal önskemål per elev</b> (3 från början). De allmänna valen räknas inte in i maxantalet.</li>
        </ul>
        <p>Eleven räknas som nöjd om <b>minst ett</b> av valen uppfylls. Har en elev valt <i>Maja</i>, <i>Ella</i> och <i>Sitta själv</i> blir det lika bra om hen hamnar bredvid Maja, bredvid Ella eller får sitta själv. "Sitta med" betyder bänkkompis – eller granne vid en bänk som står kant i kant.</p>
        ${fig('klasser-onskemal', 'Rutan för önskemål: allmänna val överst, namngivna kamrater under och "Strikt" längst ner.')}
        <h3 id="g-strikt-onskemal">Strikt önskemål</h3>
        <p>Längst ner i rutan finns <b>Strikt</b>. Är det ikryssat <b>måste</b> minst ett av elevens önskemål uppfyllas – appen går då före andra hänsyn för att klara det, så länge det är möjligt. Utan strikt försöker appen, men önskemålet kan vika för t.ex. andra elevers önskemål eller regeln om kön.</p>
        ${tip('Elias vill sitta med en kille, vilken som helst, och det är viktigt: välj <b>Med en kille</b> och <b>Strikt</b>. Saga vill sitta med Alva – annars hellre själv: välj <b>Alva</b> och <b>Sitta själv</b>. Noah vill sitta med en tjej eller med Hugo: välj <b>Med en tjej</b> och <b>Hugo</b>.', 'ex')}
        <h3 id="g-sjalv">Sitta själv</h3>
        <p>Med <b>Sitta själv</b> får eleven varken någon bänkkompis eller någon granne precis bredvid sig – i praktiken en egen bänk, eller en kant där ingen sitter intill. Det kan vara elevens enda önskemål, eller ett av flera.</p>
        ${fig('klasser-sitta-sjalv', 'En elev som vill sitta med sina kompisar – eller annars själv. Valen syns sedan som etiketter i elevtabellen.')}
        ${tip('Att sitta själv kräver <b>tomma platser</b>. Har klassrummet 32 platser och klassen 26 elever finns 6 tomma platser. Varje elev som sitter själv behöver minst en tom plats bredvid sig – oftast den andra platsen i bänken. Är ett strikt önskemål om att sitta själv omöjligt säger appen till efter lottningen och berättar hur många tomma platser det finns.', 'warn')}
        <p>I elevtabellen visas valen som etiketter: namn, <span class="chip sm alone">Sitta själv</span>, <span class="chip sm gen-t">En tjej</span>, <span class="chip sm gen-k">En kille</span> och <span class="tag strict">strikt</span>. Efter lottningen får eleven ✓ på kartan om något av önskemålen uppfylldes.</p>
        ${tip('Att sitta själv kräver <b>tomma platser</b>. Har klassrummet 32 platser och klassen 26 elever finns 6 tomma platser. Varje elev som sitter själv behöver minst en tom plats bredvid sig – oftast den andra platsen i bänken. Är det fler som vill sitta själva än det finns tomma platser säger appen till efter lottningen. Är det fullt i rummet går det inte alls.', 'warn')}
        <h3 id="g-rang">Rangordnade önskemål</h3>
        <p>För vissa elever är förstahandsvalet mycket viktigare än de andra. Kryssa då i <b>Rangordna</b> i önskemålsrutan. Namnen numreras i den ordning du klickar i dem, och du flyttar dem med pilarna ↑ ↓.</p>
        ${fig('klasser-rangordna', 'Rangordnade önskemål: 1 är förstahandsvalet. Numren syns också vid namnen i listan.')}
        <ul>
          <li>Lottningen försöker då särskilt att ge eleven <b>förstahandsvalet</b>. Går det inte duger andrahandsvalet, och så vidare.</li>
          <li>Rangordning är <b>frivillig</b> och görs per elev. Elever utan rangordning har alla sina önskemål lika mycket värda.</li>
          <li>Allmänna val (en tjej, en kille, sitta själv) räknas efter de namngivna.</li>
          <li>Efter lottningen visar sammanställningen hur många av de rangordnade som fick sitt förstahandsval, och vem som fick sitt andra- eller tredjehandsval.</li>
        </ul>
        ${tip('Rangordna bara de elever där det verkligen spelar roll. Ju fler som har ett förstahandsval som måste prioriteras, desto svårare blir det att få till det för alla.')}
        <h3 id="g-namnvaljare">Hitta namn snabbt</h3>
        <p>I önskemålsrutan finns en <b>sökruta</b> – skriv några bokstäver så visas bara de namn som matchar. Med knapparna <b>A–Ö</b> och <b>Som i klasslistan</b> väljer du om namnen ska stå i bokstavsordning eller i samma ordning som i klassen. Appen kommer ihåg ditt val.</p>
        <h3 id="g-sortera">Sortera klasslistan</h3>
        <p>Ovanför elevtabellen väljer du hur eleverna ska visas:</p>
        <ul>
          <li><b>Som de lades in</b> – samma ordning som i importen eller formuläret. Bra när du vill jämföra med svaren.</li>
          <li><b>A–Ö</b> – bokstavsordning.</li>
          <li><b>Efter kön</b> – tjejer först, sedan killar, sedan de utan kön ifyllt.</li>
          <li><b>Lättast att placera först</b> / <b>Svårast att placera först</b> – lätt är den som önskar någon som önskar tillbaka (♥), har allmänna val eller inga önskemål alls. Svårt är den som bara önskar sådana som inte önskar tillbaka, har strikta krav eller många som den inte ska sitta med. Bra för att hitta elever du kanske behöver titta extra på.</li>
        </ul>
        <p class="small muted">Sorteringen ändrar bara hur listan visas – inte ordningen i klassen.</p>
        <h3>Ska inte sitta med</h3>
        <p>I kolumnen <b>Ska inte sitta med</b> väljer du elever som inte bör hamna bredvid varandra. Det gäller åt båda hållen, och lottningen undviker det mycket starkt.</p>
        ${tip('Lottningen försöker i första hand se till att så många som möjligt får sitta med minst en av dem de önskat. Fler önskemål per elev ger fler möjligheter att lyckas.')}`
    },
    {
      id: 'g-import', icon: '📥', title: 'Importera elever – text och Excel', lead: 'Lägg in hela klassen med kön, önskemål och platser på en gång.',
      body: () => `
        <p>I rutan <b>Lägg till eller importera elever</b> under <b>Klasser</b> kan du skriva in allt om eleverna direkt, en elev per rad. Det gamla sättet fungerar fortfarande: bara namn, eller namn och <code>k</code>/<code>t</code>.</p>
        <h3>Så skriver du en rad</h3>
        <p>Först namnet. Sedan, åtskilt med <b>komma</b>, de uppgifter du vill ha med – i <b>valfri ordning</b>. Allt utom namnet får utelämnas.</p>
        <table class="syntax-table gtable">
          <tr><th>Skriv</th><th>Betyder</th></tr>
          <tr><td><code>k</code> eller <code>t</code></td><td>kille eller tjej (även <i>kille</i>, <i>tjej</i>)</td></tr>
          <tr><td><code>med: Maja; Ella</code></td><td>vill sitta med – flera namn åtskilda med <b>semikolon</b></td></tr>
          <tr><td><code>med: Maja; en tjej; själv</code></td><td>de allmänna valen skrivs i samma lista: <code>en tjej</code>, <code>en kille</code> och <code>själv</code></td></tr>
          <tr><td><code>med!: Alva; själv</code></td><td>utropstecken efter <i>med</i> = <b>strikt</b>, minst ett måste uppfyllas</td></tr>
          <tr><td><code>med: Maja &gt; Ella &gt; Hugo</code></td><td><b>rangordnat</b>: Maja först, sedan Ella, sedan Hugo (även <code>1. Maja 2. Ella</code> fungerar)</td></tr>
          <tr><td><code>klass: 7C</code></td><td>vilken klass eleven går i (används vid import av flera klasser)</td></tr>
          <tr><td><code>inte: Hugo; Liam</code></td><td>ska inte sitta med</td></tr>
          <tr><td><code>plats: bak</code></td><td>var i rummet (se nedan)</td></tr>
          <tr><td><code>plats!: fram vänster</code></td><td>utropstecken efter <i>plats</i> = <b>strikt</b>, måste följas</td></tr>
          <tr><td><code>själv</code></td><td>vill sitta själv (kortform när det är enda önskemålet)</td></tr>
          <tr><td><code>själv!</code></td><td>måste sitta själv (strikt)</td></tr>
          <tr><td><code>en tjej</code> / <code>en kille</code></td><td>kortform: vill sitta med en tjej / kille, vem som helst</td></tr>
        </table>
        ${tip(`<pre class="syntax-ex">Alva, t, med: Maja; Ella, plats: bak
Elias, k, inte: Hugo
Maja
Hugo, k, plats!: fram vänster
Ella, t, själv
Saga, t, med: Alva; själv
Noah, k, med!: en kille</pre>
          <p>Alva är tjej, vill sitta med Maja eller Ella och helst längst bak. Elias ska inte sitta med Hugo. För Maja står bara namnet. Hugo måste sitta längst fram till vänster. Ella vill sitta själv. Saga vill sitta med Alva – eller själv. Noah måste sitta med en kille, vilken som helst.</p>`, 'ex')}
        ${tip('Skriv <code>en tjej</code> och <code>en kille</code> (med "en") när du menar ett önskemål. Ett ensamt <code>t</code>, <code>tjej</code>, <code>k</code> eller <code>kille</code> direkt efter namnet betyder elevens eget kön.', 'warn')}
        <h3>Ord för plats</h3>
        <ul>
          <li>En hel rad: <code>fram</code>, <code>mittenraden</code>, <code>bak</code></li>
          <li>En hel sida: <code>vänster</code>, <code>höger</code> (och <code>mittenkolumnen</code>)</li>
          <li>En ruta: rad + sida, t.ex. <code>bak vänster</code>, <code>fram mitten</code>, <code>mitten höger</code> – och <code>mitten</code> ensamt för rutan i mitten</li>
          <li>Flera delar med semikolon: <code>plats: bak vänster; bak mitten</code></li>
          <li>Strikt: <code>plats!: …</code> eller ordet <code>strikt</code> sist, t.ex. <code>plats: fram strikt</code></li>
        </ul>
        ${fig('klasser-import', 'Rutan med exempel. Under "Så skriver du" finns hela förklaringen i appen.')}
        <h3>Förhandsgranska</h3>
        <p>När du trycker på <b>Förhandsgranska och lägg till</b> visas först en lista över vad som kommer att hända. Ingenting sparas förrän du trycker på <b>Importera</b>.</p>
        ${fig('klasser-import-forhand', 'Förhandsgranskningen: nya elever märks "ny", elever som redan finns märks "uppdateras". Överst står det som behöver kontrolleras – här ett felstavat namn.')}
        <ul>
          <li><b>Finns eleven redan</b> uppdateras bara det som står på raden. Står det t.ex. bara <code>Elias, inte: Hugo</code> behåller Elias sitt kön, sina önskemål och sin plats.</li>
          <li>Namnen i <code>med</code> och <code>inte</code> kopplas till elever i klassen. Stora och små bokstäver spelar ingen roll, och bara förnamnet räcker om det är entydigt. Namn som inte går att koppla – stavfel och smeknamn – hamnar i <a href="#" data-gjump="g-reda-ut">Att reda ut</a>.</li>
          <li>Önskar någon fler än klassens <i>Max antal önskemål</i> tas de första med och du får en varning.</li>
          <li>Rader som börjar med <code>#</code> hoppas över – bra för egna anteckningar.</li>
        </ul>
        <h3 id="g-excel">Excel</h3>
        <p>Har du klassen i Excel kan du importera filen direkt med <b>📄 Importera Excel-fil</b> (.xlsx, .xls, .csv eller .ods). Första bladet läses, med en elev per rad och dessa rubriker på första raden:</p>
        <div class="table-wrap"><table class="list-table gtable xl">
          <tr><th>Namn</th><th>Kön</th><th>Vill sitta med</th><th>Sitta själv</th><th>Strikt önskemål</th><th>Ska inte sitta med</th><th>Plats i rummet</th><th>Strikt plats</th></tr>
          <tr><td>Alva</td><td>t</td><td>Maja; Ella</td><td></td><td></td><td></td><td>bak</td><td></td></tr>
          <tr><td>Elias</td><td>k</td><td>Hugo</td><td></td><td></td><td>Liam</td><td></td><td></td></tr>
          <tr><td>Maja</td><td>t</td><td>Alva; en tjej</td><td></td><td></td><td></td><td></td><td></td></tr>
          <tr><td>Hugo</td><td>k</td><td></td><td></td><td></td><td></td><td>fram vänster</td><td>ja</td></tr>
          <tr><td>Ella</td><td>t</td><td></td><td>ja</td><td></td><td></td><td></td><td></td></tr>
          <tr><td>Liam</td><td>k</td><td>Elias</td><td>ja</td><td>ja</td><td></td><td></td><td></td></tr>
        </table></div>
        <ul>
          <li>Kolumnerna får stå i <b>valfri ordning</b>, och de du inte behöver kan du ta bort. Bara <i>Namn</i> krävs.</li>
          <li>Tomma celler är okej.</li>
          <li>Flera namn i en cell skiljer du med semikolon eller komma.</li>
          <li>I <i>Vill sitta med</i> kan du också skriva <i>en tjej</i> eller <i>en kille</i>. I <i>Sitta själv</i>, <i>Strikt önskemål</i> och <i>Strikt plats</i> skriver du <i>ja</i>.</li>
        </ul>
        ${tip('Enklast är att trycka på <b>⬇ Ladda ner Excel-mall</b> i en tom klass. Då får du en färdig fil med rätt rubriker och några exempelrader att skriva över. I en klass med elever heter knappen <b>Ladda ner som Excel</b> och ger hela klassen – ändra i filen och importera den igen, så uppdateras eleverna.')}
        ${tip('Du behöver inte spara en fil: markera cellerna i Excel (med rubrikraden), kopiera och klistra in i textrutan. Appen känner igen att det kommer från Excel.')}
        <h3>Visa klassen som text</h3>
        <p><b>Visa som text</b> visar hela klassen i radformatet ovan. Kopiera den för att spara en lista, ändra i den eller klistra in den i en annan klass.</p>`
    },
    {
      id: 'g-formular', icon: '📝', title: 'Från Google Formulär – och namn att reda ut', lead: 'Låt eleverna svara i ett formulär och läs in svaren. Stavfel och smeknamn reder du ut i en lista.',
      body: () => `
        <p>Ett smidigt sätt att samla in önskemål är ett <b>Google Formulär</b> där eleverna skriver sitt namn, sin klass och vem de vill sitta med. Svaren kan du sedan läsa in i appen – även om eleverna skriver på olika sätt.</p>
        <h3>Steg för steg</h3>
        ${steps([
          'Gör ett formulär med till exempel frågorna <i>Vad heter du?</i>, <i>Vilken klass går du i?</i> och <i>Vem vill du sitta med?</i> (gärna också <i>Vem vill du inte sitta med?</i>). Vill du ha prioritetsordning kan du ha tre frågor: <i>Önskemål 1</i>, <i>Önskemål 2</i>, <i>Önskemål 3</i>.',
          'När eleverna svarat: öppna svaren i <b>Google Kalkylark</b> (knappen "Länka till Kalkylark" under Svar).',
          'Antingen: markera cellerna, kopiera och klistra in i rutan <b>Lägg till eller importera elever</b> under Klasser. Rubrikraden behöver inte vara med – det går bra att bara markera några rader. Eller: ladda ner kalkylarket som Excel (Arkiv → Ladda ned → Microsoft Excel) och använd <b>📄 Importera Excel-fil</b>.',
          'Kontrollera förhandsgranskningen: kolumnerna, klasserna och listan <i>Att reda ut</i>.',
          'Tryck på <b>Importera</b>. Lägg sedan till kön och annat som formuläret inte frågade efter.'
        ])}
        ${fig('import-formular', 'Förhandsgranskning av formulärsvar: kolumnerna är gissade utifrån rubrikerna, klasserna känns igen och två namn behöver redas ut.')}
        <h3>Kolumner</h3>
        <p>Appen gissar vad varje kolumn innehåller utifrån rubriken – <i>Tidstämpel</i> och <i>E-postadress</i> hoppas över, <i>Vad heter du?</i> blir namn och så vidare. Under <b>Kolumner</b> kan du ändra om något blev fel.</p>
        <ul>
          <li>Står förnamn och efternamn i olika kolumner – välj <i>Namn</i> för båda, så slås de ihop.</li>
          <li>Flera kolumner kan vara <i>Önskemål (fritext)</i>, t.ex. "Önskemål 1", "Önskemål 2", "Önskemål 3". Har de siffror i rubriken räknas de som <b>prioritetsordning</b> (rutan går att kryssa ur).</li>
          <li>Eleverna kan skriva fritt: <i>"Maja och Ella"</i>, <i>"maja, ella"</i>, <i>"jag vill sitta med Maja eller Ella"</i>, <i>"1. Maja 2. Ella"</i>. Svar som <i>"vet inte"</i>, <i>"ingen"</i> och <i>"spelar ingen roll"</i> hoppas över, och <i>"någon tjej"</i> eller <i>"själv"</i> blir allmänna val.</li>
          <li>Namn som skrivits med små bokstäver får stor bokstav: <i>maja lind</i> blir <i>Maja Lind</i>.</li>
        </ul>
        <h3 id="g-klistra-celler">Klistra in bara några celler</h3>
        <p>Ofta har du redan lagt in de flesta eleverna och vill bara hämta svaren för en klass. Markera då raderna i kalkylarket – utan rubrikrad – och klistra in. Appen tittar på vad som står i cellerna: korta namn blir <i>Namn</i>, värden som <i>7c</i> eller <i>8A</i> blir <i>Klass</i>, <i>k</i>/<i>t</i> blir <i>Kön</i>, tidsstämplar och e-postadresser hoppas över och längre text blir <i>Önskemål (fritext)</i>.</p>
        <p>Står kolumnerna i en annan ordning, t.ex. <i>namn, klass, önskemål</i>, fungerar det lika bra. Blev någon kolumn fel ändrar du den under <b>Kolumner</b> – appen <b>kommer ihåg ordningen</b> och använder den nästa gång du klistrar in en tabell med lika många kolumner (eller samma rubriker).</p>
        ${fig('import-kolumner-gissade', 'Inklistrade celler utan rubrikrad i ordningen namn, klass, önskemål – appen har gissat kolumnerna utifrån innehållet.')}
        <h3 id="g-fritext">Önskemål i fritext – vill, vill inte och plats</h3>
        <p>Eleverna skriver ofta allt i samma ruta. Appen delar upp texten:</p>
        <ul>
          <li><b>Vill sitta med</b>: <i>"Maja och Hugo"</i>, <i>"med Ella eller Maja"</i>.</li>
          <li><b>Ska inte sitta med</b>: allt efter <i>inte</i>, <i>ej</i> eller <i>undvik</i> i samma mening – <i>"Maja, inte Hugo"</i>, <i>"Maja men inte bredvid Liam"</i>.</li>
          <li><b>Plats</b>: <i>längst fram</i>, <i>nära tavlan</i>, <i>längst bak</i>, <i>i mitten</i>, <i>till vänster/höger</i> blir ett mjukt platsönskemål.</li>
          <li>Sådant som inte går att översätta till rutnätet, t.ex. <i>"vid fönstret"</i> eller <i>"nära dörren"</i>, markeras med ⚠ och eleven kryssas i för <b>Granska senare</b>.</li>
        </ul>
        <p>I förhandsgranskningen ser du för varje elev: namnet, vem hen vill och inte vill sitta med, platsen – och sist <b>det eleven faktiskt skrev</b>, så att du kan jämföra.</p>
        ${fig('import-elevsvar', 'Appens tolkning bredvid det eleven skrev. Ella är redan ikryssad för Granska senare, eftersom "vid fönstret" inte går att översätta till en plats.')}
        <h3 id="g-andra-direkt">Rätta direkt innan du importerar</h3>
        <p>I rutan <b>Att reda ut</b> får varje elev en egen rad: till vänster namnet och det eleven skrev, till höger en rullista för varje namn som inte gick att koppla – och knappar för <i>Vill sitta med</i>, <i>Ska inte sitta med</i> och <i>Plats</i>. Klicka på en knapp så öppnas samma väljare som i klasslistan. Högst upp i väljaren står det eleven skrev, så du slipper komma ihåg det. När du trycker <b>Klar</b> kommer du tillbaka till förhandsgranskningen, och ändringen syns direkt – både i rutan och i listan längre ner.</p>
        <p>Eleven ligger kvar i rutan så att du kan kontrollera att allt blev rätt och fylla i mer om du vill. Namn som är lösta får en grön bock. Tryck <b>✓ Klar</b> när du är nöjd – då fälls eleven ihop (<i>Visa igen</i> öppnar den igen).</p>
        ${fig('import-reda-ut-direkt', 'Att reda ut: det eleven skrev till vänster, och alla val till höger.')}
        <p>Samma sak går att göra i listan med alla elever: klicka på kön, önskemålen, "inte med" eller platsen för att ändra. Rutor du har ändrat får en blå kant. </p>
        <h3 id="g-gula-namn">Gula namn</h3>
        <p>Ett <b>gult namn</b> med frågetecken (t.ex. <span class="chip sm unk">micke ?</span>) är något eleven skrev som appen inte kunde koppla till en elev. Det räknas inte i lottningen förrän det är kopplat. Klickar du på önskemålen eller "inte med" visas de gula namnen högst upp i väljaren:</p>
        <ul>
          <li><b>= Mikael</b> – kopplar namnet till förslaget. Eleven läggs till bland valen och appen kommer ihåg att "micke" betyder Mikael.</li>
          <li><b>× Ta bort</b> – om det inte är ett namn, eller om du redan valt rätt elev i listan.</li>
        </ul>
        <p>Gula namn ligger kvar tills du kopplat eller tagit bort dem. De du inte tar hand om vid importen hamnar i klassens lista <i>Att reda ut</i> – och syns i väljaren även där.</p>
        ${fig('import-gula-namn', 'Gula namn i väljaren: koppla till rätt elev med ett klick, eller ta bort.')}
        <h3 id="g-ratta-namn">Rätta namn och antal önskemål</h3>
        <p>Har en elev skrivit sitt <b>smeknamn</b> eller stavat sitt namn fel? Klicka på namnet i listan och skriv rätt. Under namnet står det eleven skrev, och <i>ångra</i> tar tillbaka det. Finns eleven redan i klassen uppdateras hen i stället för att läggas till som ny – och andra elever som önskat smeknamnet kopplas till rätt person. Med <i>Kom ihåg mina val</i> ikryssat sparas smeknamnet i klassen, så nästa import känner igen det direkt.</p>
        ${fig('import-ratta-namn', 'Eleven skrev "Micke" – rättat till Mikael Ek. Maja och Ella som önskat Micke kopplas nu till Mikael Ek.')}
        <p>Högst upp i förhandsgranskningen kan du ändra <b>Antal namngivna önskemål per elev</b>. Har någon önskat fler än det tillåtna visas det, och bara de första tas med tills du höjer siffran. Värdet sparas på klassen när du importerar.</p>
        <h3 id="g-granska">Elevens text och Granska senare</h3>
        <p>Det eleven skrev <b>sparas på eleven</b> och syns under namnet i klasslistan (💬). Bocka ur <i>Visa elevernas svar</i> om du vill dölja texterna.</p>
        <div class="gbox"><b>Att reda ut eller Granska senare – vad är skillnaden?</b>
          <ul>
            <li><b>Att reda ut</b> är namn appen <i>inte kunde koppla</i> till en elev (stavfel, smeknamn). De måste bestämmas – direkt i importen eller senare i klassens lista.</li>
            <li><b>Granska senare</b> är bara ett bokmärke för dig. Eleven importeras som vanligt, men hamnar också i listan <i>Att granska</i> så att du kan titta en gång till. Appen kryssar i den själv när den inte förstod allt eleven skrev (⚠).</li>
          </ul></div>
        <p>Kryssa i <b>Granska senare</b> i förhandsgranskningen – eller klicka på 🏷 på en rad i klasslistan – för elever du vill titta närmare på. De samlas i rutan <b>Att granska</b> högst upp i klassen, med elevens text, appens tolkning och knappar för att ändra önskemål, "inte med" och plats. Tryck <b>✓ Klar</b> när du är nöjd.</p>
        ${fig('klass-att-granska', 'Att granska: elevens egen text, appens tolkning och knappar för att rätta.')}
        <h3 id="g-klasskolumn">Klasser – "7c" är samma som "7C"</h3>
        <p>Finns det en klasskolumn grupperar appen raderna efter klass. Stora och små bokstäver, mellanslag och ordet "klass" spelar ingen roll: <i>7c</i>, <i>7C</i>, <i>7 C</i> och <i>Klass 7C</i> räknas som samma klass. Du väljer sedan:</p>
        <ul>
          <li><b>Importera klass 7C till den här klassen</b> – bara raderna för den klassen läses in, resten hoppas över.</li>
          <li><b>Importera alla klasser</b> – varje klass för sig. Klasser som redan finns i appen (med samma namn, t.ex. "7C") fylls på, och de som saknas skapas.</li>
        </ul>
        <h3 id="g-reda-ut">Att reda ut – stavfel och smeknamn</h3>
        <p>Appen kopplar namnen i önskemålen till elever i klassen. Det här fungerar automatiskt:</p>
        <ul>
          <li><b>Stora och små bokstäver</b>: <i>mikael</i> = <i>Mikael</i>.</li>
          <li><b>Bara förnamn</b> när det är entydigt: <i>Maja</i> = <i>Maja Lind</i> om det bara finns en Maja.</li>
          <li><b>Hela namnet</b> när eleven bara heter förnamn i klassen: <i>Maja Lind</i> = <i>Maja</i>.</li>
          <li>Namn som du tidigare har rett ut och bett appen komma ihåg.</li>
        </ul>
        <p>Allt annat – <b>stavfel</b> (<i>Majja</i>), <b>smeknamn</b> (<i>micke</i>), två elever med samma förnamn eller sådant som inte är ett namn – hamnar i listan <b>Att reda ut</b>. Appen gissar aldrig själv. Den visar förslag (t.ex. <i>Mikael (smeknamn?)</i>) och du väljer i rullistan:</p>
        <ul>
          <li><b>En elev</b> – förslag står överst, sedan alla elever A–Ö.</li>
          <li><b>Ny elev</b> – om namnet tillhör någon som inte svarat på formuläret själv.</li>
          <li><b>Hoppa över</b> – om det inte är ett namn.</li>
          <li><b>Bestäm senare</b> – då sparas det i klassens lista <i>Att reda ut</i>, högst upp under Klasser, så tar du det när du har tid.</li>
        </ul>
        ${fig('klass-att-reda-ut', 'Listan "Att reda ut" i klassen. När du väljer en elev läggs önskemålet till direkt.')}
        <p>Med <b>Kom ihåg mina val</b> sparar appen att t.ex. <i>micke</i> betyder <i>Mikael</i> i den klassen. Nästa gång någon skriver <i>micke</i> kopplas det automatiskt. Det appen kommer ihåg ser du under <b>Smeknamn och stavningar som appen känner igen</b>, där du också kan ta bort sådant som blev fel.</p>
        <h3>Finns eleven redan?</h3>
        <p>Om en elev i formuläret har skrivit sitt eget namn lite annorlunda än det som redan finns i klassen (t.ex. <i>Mickael</i> när <i>Mikael</i> finns) frågar appen under <b>Finns de redan?</b> om det är samma elev eller en ny. Väljer du samma elev uppdateras den befintliga eleven.</p>
        ${tip('Be eleverna skriva både för- och efternamn i formuläret. Det gör det lättare att skilja två elever med samma förnamn åt.')}`
    },
    {
      id: 'g-plats', icon: '📍', title: 'Platsönskemål – var i rummet', lead: 'Fram, mitten eller bak – till vänster, i mitten eller till höger. Strikt eller önskemål.',
      body: () => `
        <p>Utöver vem eleven vill sitta med kan du ange <b>var i klassrummet</b> eleven vill – eller måste – sitta. Du väljer bland nio ungefärliga positioner: tre rader (fram, mitten, bak) gånger tre delar (vänster, mitten, höger).</p>
        ${steps([
          'Gå till <b>Klasser</b> och klicka i kolumnen <b>Plats i rummet</b> på eleven.',
          'Klicka i en eller flera rutor. Klicka på en <b>rubrik</b> – t.ex. <i>Bak</i> eller <i>Vänster</i> – för att välja en hel rad eller sida på en gång.',
          'Bocka i <b>Strikt</b> om det måste följas. Annars är det ett önskemål som appen försöker uppfylla.',
          'Tryck på <b>Klar</b>. I tabellen visas en liten karta över de valda rutorna, och en röd etikett om det är strikt.'
        ])}
        ${fig('klasser-plats', 'Ett vanligt önskemål: eleven vill sitta längst bak, och alla tre bakre rutor är valda (genom ett klick på rubriken "Bak").')}
        ${fig('klasser-plats-strikt', 'Ett strikt krav: eleven måste sitta längst bak till vänster. Strikta val visas i rött.')}
        ${fig('klasser-plats-rad', 'Så syns det i elevtabellen: den lilla kartan visar vald ruta, och etiketten visar att det är strikt.')}
        <h3>Vänster och höger</h3>
        <p>Vänster och höger räknas <b>som eleverna ser det</b>, när de sitter med ansiktet mot tavlan – precis som klassrummet ritas i elevvyn (tavlan uppe). Byter du till lärarvyn spegelvänds ritningen, men önskemålen följer med rätt.</p>
        <h3>Strikt eller önskemål?</h3>
        <ul>
          <li><b>Önskemål</b> – appen försöker, och lyckas oftast, men ett önskemål kan vika om det krockar med annat: att någon inte ska sitta med någon, att kompisönskemål går ihop, eller andra elevers strikta krav.</li>
          <li><b>Strikt</b> – eleven placeras alltid i någon av de valda rutorna, så länge det finns lediga platser där. Strikta krav går före allt annat.</li>
        </ul>
        ${tip('En elev vill sitta långt bak: välj alla tre bakre rutor och låt det vara ett önskemål. En annan elev måste sitta längst bak till vänster, t.ex. för att se tavlan eller kunna gå ut: välj bara <i>Bak vänster</i> och bocka i <b>Strikt</b>.', 'ex')}
        <h3>Så översätts rutorna till ditt klassrum</h3>
        <p>De nio rutorna är ungefärliga. Appen delar in bänkraderna i ett främre, ett mittersta och ett bakre band, och platserna från vänster till höger i tre delar. Vill du se exakt hur det blir i en viss sal: gå till <b>Klassrum</b> och tryck på <b>Visa zoner</b>.</p>
        ${fig('klassrum-zoner', 'Zonerna i exempelsalen. Med fyra bänkrader blir första raden "fram", de två mittersta "mitten" och sista raden "bak".')}
        ${tip('Strikta krav behöver plats. Har tre elever ett strikt krav på <i>Bak vänster</i> men där bara finns tre platser, får de plats – men har fem elever samma krav går det inte. Då står det i rött under lottningen vilka som inte kunde placeras enligt kravet. Välj fler rutor eller gör några till vanliga önskemål.', 'warn')}
        <h3>Vid lottningen</h3>
        <p>På fliken Lottning finns rutan <b>Ta hänsyn till platsönskemål</b> (på från början). Efter lottningen visar sammanställningen hur många som sitter där de önskat, och på kartan har varje elev med platsönskemål en liten prick uppe till vänster: <b style="color:#2f8f4e">grön</b> = uppfyllt, <b style="color:#a39e95">grå</b> = inte uppfyllt, <b style="color:#c4402f">röd</b> = strikt krav som inte gick att uppfylla.</p>`
    },
    {
      id: 'g-lottning', icon: '🎲', title: 'Lotta bänkplacering', lead: 'Lotta, läs resultatet, byt för hand och lås platser.',
      body: () => `
        ${steps([
          'Gå till <b>Lottning</b> och välj <b>Klass</b> och <b>Klassrum</b>.',
          'Välj regel för <b>Kön</b>: ingen hänsyn, killar med killar och tjejer med tjejer, eller blandat. Regeln följs om det går, men önskemål väger tyngre.',
          'Bocka i om lottningen ska ta hänsyn till <b>önskemål</b>, <b>"ska inte sitta med"</b> och <b>platsönskemål</b>.',
          'Är någon borta? Öppna <b>Frånvarande idag</b> och klicka på deras namn – de lottas inte in.',
          'Tryck på <b>🎲 Lotta ny placering</b>.'
        ])}
        ${fig('lottning-kontroller', 'Inställningarna. De två lottningsknapparna är markerade. En elev är struken som frånvarande.')}
        <h3>Två sätt att lotta</h3>
        <ul>
          <li><b>Lotta ny placering</b> – lottar om allt: både vem man sitter med och var.</li>
          <li><b>Lotta om platserna – behåll bänkkompisar</b> – samma par sitter kvar ihop men flyttas till nya bänkar. Bra när du vill ha variation i salen utan att dela på paren.</li>
        </ul>
        <h3 id="g-spridning">Spridning av killar och tjejer i rummet</h3>
        <p>Har många tjejer önskat varandra och många killar önskat varandra blir det lätt en lång rad med tjejer på ett ställe och en med killar på ett annat. Varje elev får sitt önskemål – men rummet blir uppdelat. Med <b>Spridning kille/tjej i rummet</b> bestämmer du hur mycket appen ska jämna ut det:</p>
        <ul>
          <li><b>Ingen hänsyn</b> – som tidigare. Bara önskemålen och regeln för kön bestämmer.</li>
          <li><b>Lite</b> – appen blandar där det inte kostar några önskemål.</li>
          <li><b>Mycket</b> – appen blandar ordentligt, och kan ge upp enstaka önskemål för det.</li>
          <li><b>Strikt blandat</b> – så jämnt som möjligt. Fler önskemål kan bli ouppfyllda.</li>
        </ul>
        <p>Spridningen gäller <b>omgivningen</b>: bänkarna framför, bakom, snett och bredvid. Vem man delar bänk med styrs fortfarande av regeln för <b>Kön</b> och av önskemålen – så alla kan fortfarande sitta bredvid någon de önskat, men med fler av det andra könet runt omkring sig.</p>
        <p>I sammanställningen står hur blandat det blev: <i>Jämnt blandat</i>, <i>Som slumpen</i> eller <i>Klumpvis</i>, och hur stor andel av dem som sitter runt omkring som har samma kön – jämfört med vad en helt slumpad placering skulle ge.</p>
        ${tip('Börja med <b>Lite</b>. I exempelklassen gav det tydligt jämnare spridning utan att några önskemål gick förlorade. Höj bara om det behövs.')}
        <h3>Läsa resultatet</h3>
        ${fig('lottning-rapport', 'Sammanställningen visar hur det gick och vilka som inte fick något önskemål uppfyllt.')}
        ${fig('lottning-karta', 'Placeringen. Färgad kant = kille/tjej. ✓ = sitter med någon hen önskat, – = önskemål ej uppfyllt, ! = bredvid någon hen inte ska sitta med. Hänglåset visar en låst plats, och den inramade platsen är vald för byte.')}
        <h3>Byta för hand och låsa</h3>
        <ul>
          <li><b>Byta plats:</b> klicka på en elev och sedan på en annan plats – de byter. Det går också att flytta till en tom plats.</li>
          <li><b>Låsa:</b> för musen över en elev och klicka på hänglåset. Eleven sitter kvar på sin plats när du lottar igen. <i>Lås upp alla</i> tar bort alla lås.</li>
          <li>Tryck <b>Esc</b> om du vill avbryta ett påbörjat byte.</li>
        </ul>
        ${tip('Varje lottning blir olika. Är du inte nöjd – lotta igen, eller lås de platser du gillar och lotta om resten.')}
        ${tip('<b>Skriv ut</b> ger en ren utskrift av placeringen. Välj lärar- eller elevvy innan du skriver ut.')}`
    },
    {
      id: 'g-spara', icon: '💾', title: 'Spara och öppna placeringar', lead: 'Spara en placering med namn och öppna den igen senare.',
      body: () => `
        <p>Längst ner på fliken Lottning sparar du placeringen. Namnet föreslås automatiskt med klass och vecka, men du kan skriva vad du vill.</p>
        ${fig('lottning-spara', 'Spara som ny placering. Har du öppnat en sparad placering finns också en knapp för att uppdatera den.')}
        <p>Under <b>Sparade</b> ser du alla sparade placeringar. <b>Öppna</b> tar dig tillbaka till Lottning med placeringen, där du kan ändra, skriva ut eller uppdatera den.</p>
        ${fig('sparade', 'Sparade placeringar, nyast först. Filtrera på klass uppe till höger.')}
        ${tip('Sparade placeringar är också startpunkten för grupprummen – se nästa avsnitt.')}`
    },
    {
      id: 'g-flytta', icon: '➡️', title: 'Flytta en placering till ett annat klassrum', lead: 'Samma klass, samma bänkkompisar – i en annan sal.',
      body: () => `
        <p>Ska klassen byta sal kan du ta med placeringen dit. Det som flyttas är <b>placeringen som visas på fliken Lottning just nu</b> – alltså även de ändringar du gjort för hand efter lottningen.</p>
        ${steps([
          'Se till att placeringen du vill flytta visas på <b>Lottning</b>. Vill du flytta en sparad placering: tryck på <b>Flytta…</b> vid den under <b>Sparade</b> – då öppnas den och flyttrutan visas direkt.',
          'Tryck på <b>➡️ Flytta till annat klassrum</b>.',
          'Välj klassrummet placeringen ska flyttas till och tryck på <b>Flytta</b>.',
          'Titta på resultatet och sammanställningen. Är du nöjd – <b>spara som ny placering</b>.'
        ])}
        ${fig('flytta-dialog', 'Välj vilket klassrum placeringen ska flyttas till. Rutan varnar om det nya rummet har för få platser.')}
        <h3>Hur appen matchar</h3>
        <ul>
          <li><b>Bänkkompisar hålls ihop.</b> De som delar bänk gör det även i det nya rummet, och vem som sitter till vänster och höger i bänken behålls.</li>
          <li><b>Varje bänk hamnar så nära samma ställe som möjligt.</b> Appen jämför var bänkarna står i förhållande till hela rummet: en bänk längst fram till vänster hamnar längst fram till vänster även i den nya salen, så långt det går. Den räknar på hela klassen samtidigt så att det blir så bra som möjligt totalt.</li>
          <li><b>Låsta elever</b> är fortfarande låsta efter flytten, på sin nya plats.</li>
          <li>Har det nya rummet <b>färre bänkar</b> slås elever som sitter ensamma ihop två och två, med dem som satt närmast varandra först.</li>
          <li>Har det nya rummet <b>färre platser</b> än det finns elever hamnar de som inte får plats under <i>Saknar plats</i>. Klicka på ett namn och sedan på en tom plats, eller lotta om.</li>
        </ul>
        ${fig('flytta-info', 'Efter flytten berättar appen varifrån placeringen kom och hur många bänkpar som fick sitta kvar ihop.')}
        ${fig('flytta-karta', 'Samma placering i Sal 12, där bänkarna står fristående i tre kolumner.')}
        ${tip('Bänkpar följer med, men <b>grannar vid bänkar som stod ihop</b> kanske inte gör det – det beror på hur det nya rummet ser ut. Därför kan fler önskemål vara ouppfyllda efteråt, och platsönskemål kan hamna lite annorlunda. Titta på sammanställningen. Vill du hellre att appen tar full hänsyn till önskemålen i det nya rummet: tryck på <b>Lotta om platserna – behåll bänkkompisar</b> eller lotta en helt ny placering.', 'warn')}
        ${tip('Den ursprungliga sparade placeringen påverkas inte. Det du flyttar blir en ny placering i det nya rummet, som du sparar för sig.')}`
    },
    {
      id: 'g-gr', icon: '🚪', title: 'Grupprum – steg för steg', lead: 'Grupper, lediga rum, rumslottning, plan framåt och cirkulationsschema. Det stora avsnittet.',
      body: () => `
        <p>Fliken <b>Grupprum</b> är till för när eleverna går iväg och arbetar i grupper. Den svarar på tre frågor:</p>
        <ul>
          <li><b>Vilka</b> är i samma grupp?</li>
          <li><b>Var</b> ska varje grupp sitta – i klassrummet eller i något av grupprummen?</li>
          <li><b>Är det rättvist</b> över tid – får alla som vill sitta i grupprum lika ofta, och på olika ställen?</li>
        </ul>
        <p>Den här delen är helt fristående från bänklottningen – inget du gör här ändrar placeringarna. Den använder bara klassens elever och, om du vill, en sparad placering som utgångspunkt.</p>

        <h3 id="g-gr-1"><span class="gnum">1</span>Lägg till grupprummen (en gång)</h3>
        <p>Grupprummen hör till ett klassrum. Gå till <b>Klassrum</b>, välj salen och lägg till rummen under <b>Grupprum till …</b> längst ner. Ange hur många grupper varje rum brukar ta.</p>
        ${fig('klassrum-grupprum', 'Exempelsalen har tre grupprum. Biblioteket rymmer två grupper.')}

        <h3 id="g-gr-2"><span class="gnum">2</span>Välj klass och placering</h3>
        <p>Gå till <b>Grupprum</b>. Välj <b>Klass</b> och under <b>Utgå från placering</b> den placering eleverna sitter i just nu – antingen <i>Aktuell lottning</i> eller en sparad placering. Klassrummet och vilka som var frånvarande följer med automatiskt.</p>
        <p>Vill du inte utgå från någon placering väljer du <i>Ingen</i> och väljer klassrum själv. Då skapar du grupperna från namnlistan i stället.</p>

        <h3 id="g-gr-3"><span class="gnum">3</span>Markera vilka rum som är lediga idag</h3>
        <p>Under <b>Platser idag</b> syns klassrummet och alla grupprum. <b>Klicka på ett grupprum</b> för att markera det som upptaget – det blir överstruket och används inte i lottningen. Klicka igen så blir det ledigt.</p>
        <p>Rutan <b>max</b> styr hur många grupper som får vara i rummet <i>just idag</i>. Vill du bara ha en grupp i biblioteket fast det rymmer två – skriv 1. Det ändrar inte inställningen för klassrummet, bara dagens lottning.</p>
        ${fig('gr-platser', 'Grupprum 2 är upptaget idag, och biblioteket får bara ta en grupp. Klassrummet räknas alltid som en plats – två lediga grupprum ger alltså tre platser.')}
        ${tip('Klassrummet är alltid med. Grupper som inte får något grupprum stannar där. Vill du att bara en grupp ska stanna i klassrummet skriver du 1 i dess max-ruta.', 'warn')}

        <h3 id="g-gr-4"><span class="gnum">4</span>Skapa grupperna</h3>
        <p>Det finns fyra snabba sätt, och du kan alltid justera efteråt:</p>
        ${fig('gr-verktyg', 'Verktygen för att skapa grupper.')}
        <ul>
          <li><b>Från placeringen</b> – grupperna bildas av hur eleverna sitter, rad för rad. Välj ungefärlig storlek: <i>2 – bänkkompisar</i>, <i>ca 3</i>, <i>ca 4</i>, <i>ca 6</i> eller <i>bänkar som står ihop</i> (alla som sitter vid sammanställda bänkar blir en grupp). Appen fördelar så jämnt det går och låter ingen bli ensam i en grupp.</li>
          <li><b>Slumpa grupper om …</b> – blandar alla närvarande elever i grupper av ungefär den storleken.</li>
          <li><b>Samma grupper som …</b> – välj en tidigare lottning i listan och tryck <i>Hämta</i>. Grupperna kopieras med samma namn och elever, både från genomförda och planerade tillfällen. Den översta är den senaste. Sedan väljer du grupprum, dagar och datum och lottar som vanligt – bra när en plan håller på att ta slut och du vill lotta vidare med samma grupper.</li>
          <li><b>+ Ny grupp</b> – en tom grupp som du fyller själv.</li>
        </ul>
        ${tip('Klassen sitter i par, och du vill ha fyragrupper som liknar hur de sitter. Välj <i>ca 4</i> och tryck <i>Skapa</i>. Två bänkar bredvid varandra i samma rad blir en grupp. Sitter sju elever i en rad blir det en fyra och en trea; sitter fem blir de en grupp på fem.', 'ex')}
        <p>Grupperna syns i färg direkt på kartan över klassrummet, med gruppens bokstav i hörnet:</p>
        ${fig('gr-karta', 'Grupper skapade från placeringen med "ca 4". Grupp B är vald (inramad).')}

        <h3 id="g-gr-5"><span class="gnum">5</span>Justera grupperna</h3>
        <p>Under kartan finns en ruta per grupp. Så här flyttar du elever:</p>
        ${steps([
          '<b>Klicka på en grupp</b> så att den blir vald (den får en färgad ram).',
          '<b>Klicka på en elev</b> – på kartan, i en annan grupp eller i listan <i>Inte i någon grupp</i> – så flyttas eleven till den valda gruppen.',
          'Klickar du på en elev som redan är i den valda gruppen tas eleven bort ur gruppen.',
          'Klickar du på en elev utan att någon grupp är vald skapas en ny grupp med eleven i.'
        ])}
        ${fig('gr-grupper', 'Grupprutorna. Varje ruta visar eleverna och har ett val för rum. × tar bort gruppen (eleverna hamnar i "Inte i någon grupp").')}
        ${tip('Grupperna kan vara olika stora – två, tre, sex – det spelar ingen roll för lottningen. Rättvisan räknas per elev.')}

        <h4>Spara grupperna</h4>
        <p>Grupperna finns kvar för varje klass – byter du klass och kommer tillbaka ligger de kvar. Vill du kunna hämta en viss gruppindelning senare (t.ex. "Grupper vecka 49–51") trycker du <b>💾 Spara grupperna</b> och ger dem ett namn. Under <b>Hämta sparade</b> väljer du en sparad uppsättning och trycker <b>Hämta</b>; × tar bort den.</p>
        <h3 id="g-gr-6"><span class="gnum">6</span>Frånvarande, vill stanna kvar och löften</h3>
        <p>Under rutan <b>Frånvarande, vill stanna kvar och löften</b> finns tre listor. Klicka på ett namn för att slå på eller av:</p>
        <ul>
          <li><b>Frånvarande idag</b> – eleven tas bort ur grupperna och räknas inte.</li>
          <li><b>⌂ Stannar hellre i klassrummet</b> – för elever som inte vill gå till grupprum. De lottas helst inte dit och räknas inte in i rättvisan. Inställningen ligger kvar tills du tar bort den.</li>
          <li><b>★ Lovad grupprum nästa gång</b> – har du lovat någon grupprum går eleven (och därmed elevens grupp) före. Stjärnan försvinner av sig själv när eleven fått ett grupprum och tillfället sparats.</li>
        </ul>
        ${fig('gr-flaggor', 'Här vill en elev hellre stanna i klassrummet (⌂) och en annan är lovad grupprum (★).')}

        <h3 id="g-gr-7"><span class="gnum">7</span>Lotta rum</h3>
        <p>Tryck på <b>🎲 Lotta rum</b>. Appen provar tusentals fördelningar och väljer den rättvisaste. Den tänker så här:</p>
        <ul>
          <li>Ingen ska om möjligt hamna i <b>samma grupprum som förra gången</b>.</li>
          <li>Den som suttit <b>färre gånger</b> på ett ställe går före den som varit där ofta – det gäller både grupprummen och klassrummet. Den som suttit i klassrummet många gånger får alltså gärna ett grupprum.</li>
          <li>Lediga grupprum ska <b>användas</b> om det finns grupper att fylla dem med.</li>
          <li>Rummens <b>max antal grupper</b> följs.</li>
          <li>Är två alternativ lika bra avgör slumpen.</li>
        </ul>
        ${fig('gr-resultat', 'Resultatet: vilka grupper som sitter var. Den gröna raden bekräftar att ingen hamnade i samma grupprum som förra gången.')}
        <p>Har någon ändå hamnat där hen satt förra gången (det kan vara omöjligt att undvika när det är få rum) visas det i en gul lista under resultatet. Du kan alltid <b>ändra rum för hand</b> med valet <i>Rum</i> i varje grupps ruta, eller lotta igen.</p>
        ${tip('Klassen har 7 grupper och idag är Grupprum 1 och Biblioteket lediga (Biblioteket tar två). Då får tre grupper sitta i grupprum och fyra stannar i klassrummet. Nästa lektion lottar appen i första hand ut grupprummen till elever som satt i klassrummet förra gången.', 'ex')}

        <h3 id="g-gr-8"><span class="gnum">8</span>Spara – genomfört eller i planen</h3>
        <p>När du är nöjd fyller du i <b>datum</b> (kan lämnas tomt) och gärna en <b>anteckning</b>. Sedan väljer du:</p>
        <ul>
          <li><b>✓ Spara som genomfört</b> – tillfället har varit (eller är nu). Det räknas in i rättvisan och i cirkulationsschemat.</li>
          <li><b>📅 Lägg till i planen</b> – tillfället läggs sist i <b>planen</b> för kommande lektioner.</li>
        </ul>
        ${tip('En lottning du inte sparar påverkar inget. Lottade du men ändrade dig under lektionen kan du ändra rummen för hand innan du sparar.', 'warn')}

        <h3 id="g-gr-plan"><span class="gnum">9</span>Planera flera lektioner framåt</h3>
        <p>Vill du att eleverna redan i förväg ska veta när de får sitta i grupprum? Skapa grupperna (t.ex. från veckans placering) och öppna <b>📅 Planera flera lektioner framåt</b> under Lotta rum. Där väljer du:</p>
        <ul>
          <li><b>Lektionsdagar</b> – vilka veckodagar klassen har lektion, t.ex. <i>Tis</i> och <i>Tor</i>. Appen kommer ihåg dagarna för klassen.</li>
          <li><b>Från vecka</b> och <b>till vecka</b> – t.ex. 49 till 51.</li>
        </ul>
        <p>Under fälten ser du direkt vilka datum det blir, vecka för vecka. Tryck <b>Lotta 6 lektioner</b> så lottas alla på en gång och läggs in i planen. Datum som redan har ett tillfälle hoppas över (de visas överstrukna).</p>
        ${fig('gr-veckor', 'Två lektioner i veckan, tisdag och torsdag, vecka 49–51.')}
        <p><b>Olika förutsättningar olika dagar?</b> När du valt lektionsdagarna visas en rad per dag under <i>Sal och lediga grupprum per lektion</i>:</p>
        <ul>
          <li><b>Sal</b> – om klassen har en lektion i en sal och en annan lektion i en annan, väljer du salen för varje dag.</li>
          <li><b>Lediga grupprum</b> – klicka på ett grupprum som <i>inte</i> brukar vara ledigt den dagen (det blir rött med ✕). Till exempel: på tisdagar är bara Grupprum 1 ledigt, på torsdagar både Grupprum 1 och 2.</li>
        </ul>
        <p>Appen kommer ihåg inställningarna för klassen. När du lottar använder varje lektion sin egen sal och sina lediga grupprum – och rättvisan räknas över alla salar, så den som fått grupprum i ena salen hamnar längre bak i kön i den andra. Har lektionerna olika salar står salen under datumet i planen och i utskriften.</p>
        ${fig('gr-lektioner', 'Tisdag: Exempelsal där bara Grupprum 1 är ledigt. Torsdag: Sal 12 med Grupprum 12A.')}
        <p>Vill du hellre ange ett <b>antal tillfällen</b> (med eller utan datum) väljer du <i>Antal tillfällen</i> i stället.</p>
        <p>Appen lottar rum för alla lektionerna i följd – varje gång med hänsyn till de tidigare – så att grupperna <b>turas om</b>: den som haft färre grupprumsturer går före, och ingen får samma rum två gånger i rad om det går att undvika.</p>
        ${fig('gr-plan', 'Grupprumsplanen, vecka för vecka. Den översta lektionen är märkt Nästa.')}
        <p>I planen kan du för varje tillfälle:</p>
        <ul>
          <li><b>✓ Genomfört</b> – när lektionen har varit. Tillfället flyttas till <i>Genomförda</i>.</li>
          <li><b>↷ Skjut fram</b> – när en lektion faller bort, eller när bara <b>några</b> av grupperna fick sitta i grupprum (se nedan).</li>
          <li><b>Ändra datum</b> direkt i datumrutan, <b>↑ ↓</b> för att byta ordning (datumen står kvar), <b>✎</b> för att ändra vilka som sitter var och <b>×</b> för att ta bort.</li>
        </ul>

        <h4>Flytta en elev till en annan grupp – planen ligger kvar</h4>
        <p>Tryck <b>⇄ Flytta elev</b> ovanför planen. Välj först <i>Från och med</i> – förvalt är nästa tillfälle som inte har passerat. Markera sedan en eller flera elever och klicka på gruppen de ska till. Grupperna visas med sina elever, som de ser ut vid det valda tillfället, och flytten sker direkt när du klickar. Grupperna behåller sina rum och datum – bara eleverna byter grupp. Ändringen gäller också grupperna som används vid nästa lottning. I planen står de grupper som är kvar i klassrummet på raden <i>Klassrummet:</i> (håll muspekaren över raden för att se eleverna). Kopiera eller skriv ut planen igen efteråt.</p>
        <h4>⛔ Inte i grupprum just nu</h4>
        <p>Under <i>Frånvarande, vill stanna kvar, inte i grupprum och löften</i> kan du markera elever som inte får sitta i grupprum tills vidare. De stannar i klassrummet medan gruppen går, flyttas ut ur grupprummen i de kommande tillfällena och lottas inte till grupprum. Siffran ⚠ vid namnet är antalet negativa händelser i grupprum i elevloggen.</p>
        <h4>Skjut fram – hela lektionen eller bara vissa grupper</h4>
        <p>När du trycker <b>↷ Skjut fram</b> väljer du vad som hände:</p>
        <ul>
          <li><b>Några grupper kunde inte sitta i grupprum</b> – t.ex. för att ett av rummen var upptaget. Markera de grupper som <i>inte</i> fick sitta där. De ställs först i kön och får <b>nästa lediga grupprumsplats</b> i planen, och alla som kommer efter flyttas fram ett steg. Det spelar ingen roll vilket rum gruppen skulle ha haft – det är tillfällena som räknas. Får någon inte plats längre läggs ett nytt tillfälle till sist i planen. Har lektionen varit bockar du i att tillfället ska markeras som genomfört för grupperna som faktiskt satt i grupprum.</li>
          <li><b>Hela lektionen föll bort</b> – tillfället flyttas till nästa datum och resten av planen skjuts fram ett steg. Alla grupper behåller sina platser.</li>
        </ul>
        ${fig('gr-skjut-fram', 'En grupp kunde inte sitta i grupprum – den får nästa lediga plats i planen.')}
        <p>Har du redan markerat tillfället som genomfört finns <b>↷</b> också under <i>Genomförda tillfällen</i>.</p>

        <h3 id="g-gr-reg"><span class="gnum">10</span>Lägg in tillfällen som redan varit</h3>
        <p>Har grupprummen använts innan du började med appen? Tryck <b>+ Registrera tidigare tillfälle</b> i Grupprumsplanen. Fyll i datum om du vet det, välj ett grupprum och klicka på eleverna som satt där – sedan nästa rum. Alla andra räknas som att de satt i klassrummet. Då vet appen vilka som redan haft sin tur.</p>
        ${fig('gr-registrera', 'Registrera ett tidigare tillfälle: välj rum, klicka på eleverna.')}

        <h3 id="g-gr-dela"><span class="gnum">11</span>Skriv ut eller dela planen med eleverna</h3>
        <ul>
          <li><b>🖨 Skriv ut planen</b> öppnar en ren tabell – vecka för vecka, med veckodag och datum och vilka grupper som sitter i vilket grupprum – som du kan skriva ut och sätta upp.</li>
          <li><b>📋 Kopiera planen</b> kopierar samma tabell. Klistra in den i ett <b>Google-dokument</b> (eller Classroom) så blir det en riktig tabell som du kan dela med eleverna.</li>
          <li>Kryssa i <i>Ta med genomförda tillfällen</i> om även de som varit ska stå med.</li>
        </ul>
        ${tip('Skjuter du fram planen eller ändrar något – kopiera eller skriv ut igen, så är den uppdaterad.', 'ok')}

        <h3 id="g-gr-9"><span class="gnum">12</span>Läs cirkulationsschemat</h3>
        <p>Längst ner på fliken finns <b>Cirkulationsschemat</b> för klassen. Det visar för varje elev hur många gånger hen suttit på varje plats.</p>
        ${fig('gr-schema', 'Siffrorna är antal gånger. Den markerade rutan visar var eleven satt senast. ⌂ = vill hellre stanna i klassrummet.')}
        <ul>
          <li><b>Grupprum totalt</b> – hur många gånger eleven suttit i något grupprum. Ju jämnare den kolumnen är, desto rättvisare.</li>
          <li><b>Senast</b> – var och när eleven satt senast.</li>
          <li>Grå nollor visar ställen eleven aldrig fått sitta på – de prioriteras i kommande lottningar.</li>
          <li>En blå siffra som <span class="planned-n">+1</span> betyder planerat men inte genomfört än.</li>
        </ul>
        <p>Under <b>Genomförda tillfällen</b> i Grupprumsplanen ser du alla sparade tillfällen. Sparade du fel ändrar du med ✎ eller tar bort tillfället med × – då räknas det inte längre.</p>
        ${fig('gr-historik', 'Genomförda tillfällen, nyast först, med vilka som satt i vilket grupprum.')}

        <h3 id="g-gr-ex">Exempel: en vecka med grupprum</h3>
        ${tip(`
          <p><b>Måndag.</b> Du utgår från veckans placering, skapar grupper med <i>ca 4</i> och har två lediga rum. Grupperna A och C hamnar i grupprum, resten i klassrummet. Du sparar.</p>
          <p><b>Onsdag.</b> Grupprum 2 är upptaget. Du klickar på det så att det blir överstruket, väljer den senaste lottningen under <i>Samma grupper som …</i>, trycker <i>Hämta</i> och lottar. Nu får en grupp som satt i klassrummet i måndags grupprummet – inte A eller C. Du sparar.</p>
          <p><b>Fredag.</b> Ny gruppindelning med <i>Slumpa grupper om 3</i>. Även om grupperna är nya kommer appen ihåg varje elev: de som suttit i grupprum två gånger den här veckan hamnar hellre i klassrummet, och de som inte varit iväg alls går före.</p>
          <p>Efter några veckor ska kolumnen <i>Grupprum totalt</i> i schemat vara ungefär lika för alla som vill.</p>`, 'ex')}`
    },
    {
      id: 'g-logg', icon: '📝', title: 'Elevlogg', lead: 'Skriv upp vad som händer under lektionen och se mönster per elev, klass och vecka.',
      toc: [['g-logg-lektion', 'Under lektionen'], ['g-logg-handelse', 'En händelse'], ['g-logg-handelser', 'Utgå från händelsen'], ['g-logg-bank', 'Åtgärdsbanken'], ['g-logg-relation', 'Relation'], ['g-logg-planer', 'Planer per elev'], ['g-logg-trappa', 'Trappan och effekt'], ['g-logg-schema', 'Veckoschema'], ['g-logg-grupprum', 'Händelser i grupprum'], ['g-logg-avvisning', 'Avvisning från lektionen'], ['g-logg-uppm', 'Att uppmärksamma'], ['g-logg-elev', 'Per elev'], ['g-logg-mote', 'Inför möte'], ['g-logg-klass', 'Per klass'], ['g-logg-tid', 'Per vecka och dag'], ['g-logg-inst', 'Beteenden och ämnen'], ['g-logg-obsidian', 'Obsidian'], ['g-logg-kopia', 'Automatisk säkerhetskopia'], ['g-logg-data', 'Var sparas loggen?']],
      body: () => `
        <p>Elevloggen är för dina egna anteckningar om vad som händer på lektionerna – <b>både positivt och negativt</b>. Den använder samma elever och samma bänkplaceringar som resten av appen, så du behöver inte lägga in något två gånger.</p>
        <h3 id="g-logg-lektion">Under lektionen</h3>
        <p>Öppna <b>Elevlogg</b> (från hemskärmen eller i menyn). Under <b>✏️ Lektion</b> väljer du klass och ämne. Klassens bänkplacering visas – den aktuella lottningen eller den senast sparade placeringen (du kan byta under <i>Placering</i>). Klicka på eleven där hen sitter.</p>
        ${fig('logg-lektion', 'Lektionsläget. Små märken visar vad som antecknats idag (+1 / −1).')}
        <h3 id="g-logg-handelse">En händelse</h3>
        ${fig('logg-handelse', 'Skriv upp en händelse: negativt eller positivt, vad, med vem och hur eleven reagerade.')}
        <ul>
          <li><b>Negativt / Positivt</b> och sedan <b>vad som hände</b> – tryck på en knapp. Finns det inte? Tryck <b>+ Nytt</b>, skriv det och välj om det gäller alla ämnen eller bara ett. Då finns det som knapp nästa gång.</li>
          <li><b>Med vem?</b> – t.ex. vem eleven pratade med. Bänkgrannarna står först. Den andra eleven får händelsen i sin tidslinje märkt <i>inblandad</i>.</li>
          <li><b>Vad hände precis innan?</b> – t.ex. genomgång, läxförhör, prov, otydlig instruktion, svår uppgift, väntade på hjälp. Valfritt, men det är det som visar <i>varför</i> saker händer och vad som kan förebyggas.</li>
          <li><b>Tillsägelse</b> – rättade sig direkt, <i>slutade en stund men gjorde om det</i>, rättade sig efter flera tillsägelser, eller inte alls.</li>
          <li><b>Förslag i stunden</b> – när du valt ett negativt beteende visas åtgärder ur åtgärdsbanken. Klicka på ett förslag så fylls det i som åtgärd. Har eleven en egen plan för beteendet visas den också.</li>
          <li><b>Åtgärd</b> och <b>anteckning</b> om du vill. Åtgärder du skrivit förut föreslås.</li>
          <li><b>⚑ Följ upp</b> – för sådant du behöver ta vidare. Det syns överst i elevloggen och på hemskärmen tills du markerat det som uppföljt.</li>
        </ul>
        <p>Datum, klockslag, klass, ämne och <b>vem eleven satt bredvid</b> sparas automatiskt. Ändra eller ta bort en händelse med ✎ och ×.</p>
        <h3 id="g-logg-handelser">Utgå från händelsen</h3>
        <p>Ibland är frågan inte <i>vem</i> utan <i>vad</i> – vad händer ofta, och varför? Under <b>⚡ Händelser</b> ser du alla beteenden under perioden, hur ofta de hänt jämfört med perioden innan, och i vilken situation de oftast uppstår. Välj en klass eller alla.</p>
        ${fig('logg-handelser', 'Händelser den här månaden, med jämförelse mot månaden innan.')}
        <p>Klicka på en händelse för att se <b>vad som hände precis innan</b>, veckodag, tid på dagen, ämne, hur eleverna reagerade på tillsägelse och vilka åtgärder du använt. Vilka elever det gällde finns under <i>Vilka elever</i> – det syns inte förrän du öppnar det.</p>
        ${fig('logg-handelse-detalj', 'En händelse i detalj – med åtgärdsbanken längst ner.')}
        <h3 id="g-logg-bank">Åtgärdsbanken</h3>
        <p>För varje beteende finns åtgärder i tre sorter:</p>
        <ul>
          <li><b>⚡ I stunden</b> – hur du hanterar det när det händer.</li>
          <li><b>🧭 Förebygga</b> – vad du kan göra <i>innan</i>, t.ex. tydligare instruktion, kortare genomgång eller annan placering.</li>
          <li><b>🤝 Relation</b> – att bygga relation med eleven, även utanför undervisningen.</li>
        </ul>
        <p>Appen har ett startpaket. Lägg till egna under händelsen (för just det beteendet) eller under ⚙️ Inställningar › <i>Allmänna åtgärder</i> (för alla beteenden). Ta bort med ×.</p>
        <h3 id="g-logg-relation">Relation</h3>
        <p>Under <b>🤝 Relation</b> bedömer du relationen med varje elev i klassen: <i>svag, osäker, bra</i> eller <i>mycket bra</i>. Appen föreslår <b>🤝 Bygg relation</b> för elever där relationen är svag eller osäker, eller där det hänt flera negativa saker utan att du gjort någon relationsinsats på tre veckor. Förslagen syns också på hemskärmen och som en liten 🤝 på bänkkartan.</p>
        ${fig('logg-relationer', 'Relationer i en klass – de som föreslås står först.')}
        <p>På elevens sida skriver du <b>intressen och sånt att prata om</b> och sparar <b>relationsinsatser</b> (t.ex. "pratade om matchen på rasten"). Varje gång du ändrar bedömningen sparas den med datum, så du ser hur relationen utvecklas.</p>
        ${fig('logg-relation', 'Relationen med en elev: bedömning, förslag, intressen och insatser.')}
        <h3 id="g-logg-planer">Planer per elev</h3>
        <p>På elevens sida kan du lägga upp en <b>plan</b> för ett visst beteende: "När Saga pratar under genomgång gör jag: 1. Blick och namn, 2. Flytta fram". Planen visas direkt i rutan när du antecknar just det beteendet för just den eleven.</p>
        <h3 id="g-logg-trappa">Trappan och effekt</h3>
        <p><b>📶 Trappan</b> ger förslag när något upprepas. Från början finns fyra regler, t.ex. <i>samma beteende 3 gånger på 14 dagar → enskilt samtal</i> och <i>8 negativa på 30 dagar → kontakt med hemmet</i>. Under ⚙️ Inställningar › <b>📶 Trappan</b> ändrar du antal, dagar och förslag, stänger av regler och lägger till egna – t.ex. skolans rutiner.</p>
        ${fig('logg-trappa', 'Trappans förslag för en elev.')}
        <p>Förslagen syns under fliken <b>📶 Trappa</b>, i lektionsläget, på elevens sida och på hemskärmen. Har du gjort det som föreslås trycker du <b>✓ Gjort</b> – då räknar trappan bara händelser efter det.</p>
        ${fig('logg-trappa-regler', 'Reglerna i trappan – ändra fritt.')}
        <p><b>📈 Effekt</b> på elevens sida visar, för varje plan och varje ✓ Gjort, hur många gånger beteendet hände före och efter – så att du ser om det hjälpte.</p>
        <p><b>Ofta inblandade tillsammans:</b> klassvyn visar elever som ofta är med i samma negativa händelser. Tryck <b>Ska inte sitta med varandra</b> så håller bänkplaceringen isär dem nästa gång du lottar.</p>
        <p>Under ⚡ Händelser står också i vilka <b>situationer</b> negativa händelser oftast sker, med förslag på hur de kan förebyggas.</p>
        <h3 id="g-logg-schema">Veckoschema</h3>
        <p>Under <b>🗓 Schema</b> lägger du in dina lektioner: veckodag, tid, klass, ämne, om lektionen är varje vecka eller bara jämna/udda veckor, och vilken placering som ska visas (klassens rådande placering, en sparad placering eller ingen karta).</p>
        <ul>
          <li>Öppnar du <b>✏️ Lektion</b> under en pågående lektion väljs klassen, ämnet och placeringen automatiskt. Byter du klass själv står ditt val kvar resten av lektionen.</li>
          <li>När du antecknar något kopplas händelsen till dagens lektion med klassen – den pågående, eller den senaste som har varit. Skriver du in något två timmar efter lektionen hamnar det ändå på rätt lektion, med lektionens starttid.</li>
          <li>Datum, tid och lektion står överst i formuläret och går att ändra, till exempel om du skriver in något dagen efter.</li>
          <li><b>Rådande placering per klass</b> (längst ner under Schema, eller <i>Placering</i> under Lektion) är den placering som gäller just nu, när lektionen inte har en egen.</li>
        </ul>
        <h3 id="g-logg-grupprum">Händelser i grupprum</h3>
        <p>Under <i>Vad hände precis innan</i> finns <b>Arbete i grupprum</b>. Sitter eleven i ett grupprum enligt dagens tillfälle i grupprumsplanen är det förvalt, och vilket grupprum och vilken grupp sparas med händelsen. Fliken <b>🏠 Grupprum</b> visar alla händelser i grupprum per elev – och där kan du direkt markera <b>⛔ Inte i grupprum</b>.</p>
        <h3 id="g-logg-avvisning">Avvisning från lektionen</h3>
        <p>När du antecknar en negativ händelse kan du bocka i <b>🚪 Eleven avvisades från lektionen</b>. Varför framgår av det du valt (till exempel <i>Pratar under genomgång</i>) och av anteckningen. Fyll i:</p>
        <ul>
          <li><b>Hur länge</b> – resten av lektionen, eller en stund (antal minuter).</li>
          <li><b>Vart</b> – utanför klassrummet, annat rum eller annan lärare, expeditionen eller rektor, elevhälsan.</li>
          <li><b>Hur gick det</b> – kom tillbaka och det fungerade, kom tillbaka men fortsatte, kom inte tillbaka, gick inte ut. Det kan du fylla i efteråt genom att ändra händelsen (✎).</li>
          <li><b>Vem har fått veta</b> – mentor, vårdnadshavare, rektor, elevhälsan.</li>
        </ul>
        <p>En avvisning markeras automatiskt för uppföljning (⚑). Fliken <b>🚪 Avvisningar</b> visar statistiken: hur många, vilka elever och klasser, varför, i vilka situationer, hur det gick, hur länge, vart, veckodag, tid på dagen och vecka för vecka. Filtrera på klass, elev, period och ämne. I elevvyn och klassvyn finns en ruta med antalet avvisningar som tar dig direkt dit. Avvisningar kommer också med i sammanställningen inför möte och i elevens loggfil i Obsidian.</p>
        <h3 id="g-logg-uppm">Att uppmärksamma</h3>
        <p>Det är lätt att anteckningarna mest blir negativa – och att de tysta eleverna inte syns alls. Rutan <b>☀️ Att uppmärksamma</b> visar två grupper:</p>
        <ul>
          <li><b>Bara negativt</b> – elever som fått negativa anteckningar men inget positivt de senaste 21 dagarna. Försök fånga något bra.</li>
          <li><b>Inget alls antecknat</b> – elever du inte skrivit något om alls. De behöver också bli sedda.</li>
        </ul>
        <p>Klicka på ett namn så öppnas en ny anteckning med <b>＋ Positivt</b> redan valt. Rutan visas i lektionsläget (stäng den med × för stunden), längst ner i klassvyn, och antalet med bara negativt syns på hemskärmen. Den gäller bara klasser där du antecknat något under tiden. Antal dagar ändrar du under ⚙️ Inställningar (0 stänger av).</p>
        ${fig('logg-uppmarksamma', 'Att uppmärksamma i lektionsläget.')}
        <h3 id="g-logg-elev">Per elev</h3>
        <p>Under <b>👤 Elev</b> ser du direkt en lista över alla elever som har anteckningar under perioden – de med förslag från trappan och flest negativa först. Varje rad visar antal negativa och positiva, det vanligaste och när det senast hände. <b>Fäll ut</b> en elev för att se allt: antal, vad som hänt oftast, hur eleven brukar reagera på tillsägelse, vilka elever som oftast är inblandade, vilka veckodagar det händer, relation, planer, effekt och hela tidslinjen.</p>
        ${fig('logg-elevlista', 'Elever med anteckningar – en utfälld.')}
        <p>Väljer du en <b>klass</b> visas alla elever i klassen. Väljer du också en <b>elev</b> visas bara den eleven, direkt utfälld. Välj period (vecka, månad, termin …) och filtrera på negativt/positivt, ämne eller <i>bara att följa upp</i>.</p>
        <h3 id="g-logg-mote">Inför möte</h3>
        <p>Inför mentorssamtal, utvecklingssamtal eller elevhälsomöte trycker du <b>🖨 Inför möte</b> på elevens sida. Välj period och vad som ska vara med:</p>
        <ul>
          <li><b>Översikt</b> – antal, det vanligaste negativa och positiva, hur eleven reagerar på tillsägelse, vad som hände precis innan, veckodagar och månad för månad.</li>
          <li><b>Det som fungerar</b> – alla positiva anteckningar. Bra att börja med.</li>
          <li><b>Relation</b>, <b>Vad som har prövats</b> (planer, steg i trappan, åtgärder och effekt), <b>Att följa upp</b> och <b>alla händelser</b>.</li>
        </ul>
        <p>Andra elevers namn döljs från början och ersätts med <i>en klasskamrat</i> – bra när vårdnadshavare är med. Namn som du själv skrivit i anteckningarna ändras inte, så bocka ur <i>Dina anteckningar</i> om det behövs. Tryck <b>Skriv ut / spara som PDF</b>. Sammanställningen skapas på datorn – inget skickas någonstans.</p>
        ${fig('logg-mote', 'Välj vad som ska vara med.')}
        ${fig('logg-mote-utskrift', 'Början av utskriften.')}
        <h3 id="g-logg-klass">Per klass</h3>
        <p>Under <b>👥 Klass</b> ser du på samma sätt alla klasser med anteckningar. Fäll ut en klass – eller välj den överst – för att se vad som utmärker sig: det vanligaste, en tabell med elever och beteenden, elever som ofta är inblandade tillsammans, vilka som inte har några anteckningar och utvecklingen vecka för vecka. Klicka på ett namn för att gå till eleven.</p>
        ${fig('logg-klass', 'En klass.')}
        <h3 id="g-logg-tid">Per vecka och dag</h3>
        <p>Under <b>📅 Tid</b> ser du lektionerna dag för dag – <b>1, 2 eller 4 veckor</b> åt gången. Bläddra med pilarna och klicka på en dag för att se allt som hände då – med klass, ämne och vem som satt bredvid vem.</p>
        ${fig('logg-vecka', 'Fyra veckor åt gången.')}
        <h3 id="g-logg-inst">Beteenden och ämnen</h3>
        <p>Under <b>⚙️ Inställningar</b> ändrar du namn på beteenden, väljer om de gäller alla ämnen eller ett (t.ex. <i>Sparkar på bollen</i> bara på idrott), döljer sådana du inte använder och lägger till ämnen. Där väljer du också vilket ämne en klass brukar ha, så att det redan är valt i lektionsläget.</p>
        <h3 id="g-logg-obsidian">Koppla till Obsidian</h3>
        <p>Har du en fil per elev i Obsidian kan appen visa det du skrivit där – t.ex. anpassningar – och skriva elevloggen som egna filer i valvet. Det kräver <b>Chrome</b> eller <b>Edge</b>.</p>
        <ol>
          <li>Under <b>📓 Obsidian</b> trycker du <b>Välj Obsidian-valvet …</b> och väljer valvets översta mapp. Chrome frågar om appen får se och ändra filer där – svara <i>Tillåt</i> (välj gärna "vid varje besök" om det finns).</li>
          <li>Appen hittar alla filer med <code>typ: elev</code> och visar dem <b>klass för klass</b> (utifrån <code>klass</code> i filerna). För varje klass väljer du vilken klass i appen den hör till, <b>+ Ny klass i appen</b>, eller <b>Hoppa över</b> – t.ex. klasser från tidigare år. Överhoppade klasser visas inte mer (du kan ta fram dem igen längst ner).</li>
          <li>Öppna <b>Förhandsgranska och importera</b> under klassen. Där ser du för varje fil vad som händer: vilken elev i appen den kopplas till (förslaget bygger på namnet – "Maja Lind" i Obsidian passar "Maja" i appen), eller att den blir en <i>ny elev</i>. Ändra i rullistan om det är fel. Passar samma elev för flera filer (t.ex. Alva Berg och Alva Ek) är raden gul och du väljer själv.</li>
          <li><b>Bocka ur</b> filer som inte är elever – t.ex. en anteckningsfil för klassen – eller elever som slutat. De hamnar under <i>Bortvalda filer</i> och kan tas med igen.</li>
          <li>Tryck <b>Importera</b>. Inget ändras i appen förrän du gör det. För en ny klass heter knappen <b>Skapa klassen och importera</b>.</li>
        </ol>
        ${fig('logg-obsidian', 'Förhandsgranskning av en klass innan import. En anteckningsfil är bortvald, och för de två Alva har läraren valt själv.')}
        <p><b>För- och efternamn:</b> hela namnet från Obsidian sparas på eleven och syns i klasslistan, men appen visar bara förnamnet – på bänkkartan, i grupprummen och i utskrifter. Har två elever i klassen samma förnamn visas efternamnets första bokstav: <i>Alva B</i> och <i>Alva E</i>.</p>
        <p><b>Rätta stavningen av hela namnet:</b> klicka på det grå namnet under förnamnet i klasslistan (<i>Klasser</i>), skriv rätt och tryck Enter. Det gamla namnet sparas som smeknamn så att importer fortfarande känner igen det. Under <i>📓 Obsidian</i> visas också <i>Använd filens namn</i> om namnet i appen skiljer sig från elevfilens namn. Är det elevfilen i Obsidian som är felstavad: byt namn på filen i Obsidian, läs om valvet under 📓 Obsidian och koppla eleven till den omdöpta filen.</p>
        <p><b>Det appen visar:</b> på elevens sida finns en ruta <i>📓 Från Obsidian</i> med de fält du valt, och en knapp som öppnar filen i Obsidian. När du antecknar något visas elevens anpassningar och åtgärder överst i rutan. Fälten läses direkt från filen varje gång – ändrar du i Obsidian syns det direkt, och inget sparas i appen.</p>
        ${fig('logg-obsidian-elev', 'Fält från elevens Obsidian-fil på elevens sida.')}
        ${tip('Känsliga fält – personnummer, diagnoser, telefon, e-post, vårdnadshavare och betyg – är avkryssade från början och visas inte i appen om du inte själv kryssar i dem.', 'warn')}
        <p><b>Det appen skriver:</b> appen skriver <i>aldrig</i> i dina elevfiler. Den skriver en egen fil per elev i mappen <code>Elevloggar</code>, t.ex. <code>Anna Andersson – logg.md</code>, med egenskaper för Bases (<code>typ: elevlogg</code>, antal positiva och negativa, senaste händelse, vanligaste beteende, att följa upp, relation) och loggen månad för månad. Filen skrivs om varje gång något ändras, så skriv inte i den. Vill du se loggen i elevens egen fil lägger du till <code>![[Anna Andersson – logg]]</code> där.</p>
        <p>Nästa gång du öppnar appen kan Chrome behöva din tillåtelse igen – tryck då <b>Tillåt igen</b> under 📓 Obsidian. Ändringar som gjorts under tiden skrivs då till filerna.</p>
        <p>Planer per elev har en knapp <b>📋 Kopiera</b>, så att du kan klistra in en plan som fungerar i fältet <code>åtgärder</code> i din egen elevfil.</p>
        <h3 id="g-logg-kopia">Automatisk säkerhetskopia</h3>
        <p>När valvet är kopplat sparar appen en säkerhetskopia av <b>allt</b> – klasser, klassrum, placeringar, grupprum, inställningar och elevloggen – i mappen <code>Elevloggar/Säkerhetskopior</code> i valvet. Det sker ungefär en minut efter att du ändrat något, och när du stänger fliken. Det blir en fil per dag, och de senaste 14 dagarna sparas. Filerna är JSON-filer och syns inte bland anteckningarna i Obsidian. De ligger kvar på datorn, precis som resten av valvet.</p>
        <p>På hemskärmen ser du när den senaste kopian sparades. Behöver Chrome din tillåtelse igen visas knappen <b>Tillåt igen</b> direkt där.</p>
        ${fig('hem-kopia', 'Hemskärmen visar när den senaste säkerhetskopian sparades.')}
        <p>Under 📓 Obsidian finns <b>Säkerhetskopiera nu</b> och <b>Återställ från en säkerhetskopia</b>. Väljer du en kopia att återställa sparas det som finns nu först som en egen kopia (<i>före återställning</i>), så att du kan ångra.</p>
        ${fig('logg-sakerhetskopia', 'Säkerhetskopiorna i valvet.')}
        <h3 id="g-logg-data">Var sparas loggen?</h3>
        <p>Elevloggen sparas <b>bara i webbläsaren på din dator</b>, som resten av appen – inget skickas någonstans. Den ingår i den automatiska säkerhetskopian i valvet och i säkerhetskopian under <b>Data</b>. Under ⚙️ Inställningar kan du också ladda ner bara elevloggen. Spara kopior på ett säkert ställe: de innehåller anteckningar om eleverna.</p>
        <p><b>Hur mycket plats finns?</b> Startsidan visar <i>🗄️ Lagring</i>. Klasser, placeringar och inställningar ligger i en liten lagring med en gräns på ca 5 MB – och den delas med andra appar på samma github.io-adress. Elevloggen och bedömningarna ligger i en mycket större lagring. Raden blir gul om den lilla lagringen är mer än 60 % full. Klicka på <i>Skydda mot rensning</i> så rensar webbläsaren aldrig appens data när datorn får ont om plats.</p>
        ${tip('Elevloggen är för dina egna minnesanteckningar. Följ skolans rutiner för sådant som ska dokumenteras eller rapporteras vidare.', 'warn')}`
    },
    {
      id: 'g-resultat', icon: '📊', title: 'Resultat från Trelson', lead: 'Klistra in provresultat – appen skriver poängen i elevernas filer i Obsidian.',
      body: () => `
        <p>Under <b>📊 Resultat</b> klistrar du in resultatlistan från Trelson. Appen hittar eleverna och poängen och skriver poängen som ett fält i varje elevs fil i Obsidian, till exempel <code>Läxa 5 max 14: 9</code>. Sedan syns resultaten i dina Bases som vanligt. Allt sker här på datorn.</p>
        ${tip('Det här kräver att ditt Obsidian-valv är kopplat och att klassen är kopplad till elevfilerna – se <a href="#" data-gjump="g-logg-obsidian">Koppla till Obsidian</a>.')}
        <h3>1. Klistra in</h3>
        <p>Markera listan i Trelson, kopiera och klistra in i rutan. Det gör inget om det följer med extra text som "Feedback publicerad", "Sök" eller "Öppnad …". Appen letar bara efter elevernas tre rader: namn med klass, e-post och poäng som <code>5/14</code>. Texten läses in direkt när du klistrar in, annars trycker du <b>Läs in</b>.</p>
        <h3>2. Klass och fält</h3>
        <p>Appen väljer klassen utifrån klassen i Trelson (t.ex. 7B). Den läser vilka fält som redan finns i elevfilerna och föreslår <b>nästa nummer i serien</b> – finns <code>Läxa 1</code>–<code>Läxa 4</code> blir förslaget <code>Läxa 5 max 14</code>, där max hämtas från Trelson. Stor eller liten bokstav följer det senaste fältet. Byt serie i listan eller skriv ett eget namn.</p>
        ${fig('resultat-falt', 'Appen har hittat klassen och föreslår nästa fält.')}
        <h3>3. Kontrollera</h3>
        <p>Tabellen visar varje elev från Trelson, vem det är i appen, poängen och vad som står i filen nu:</p>
        <ul>
          <li><b>Nytt fält</b> – fältet finns inte i filen och läggs till direkt efter det sista fältet i samma serie.</li>
          <li><b>Ändras</b> – fältet finns redan med ett annat värde, som skrivs över.</li>
          <li><b>Finns redan</b> – samma värde finns redan, inget skrivs.</li>
          <li><b>gissad</b> – bara förnamnet stämde. Kontrollera att det är rätt elev.</li>
          <li><b>Välj elev</b> – appen känner inte igen namnet. Välj rätt elev, eller <i>Hoppa över</i>.</li>
        </ul>
        <h4>Ingen elevfil kopplad</h4>
        <p>Då vet appen vem eleven är, men inte vilken fil i Obsidian som hör till eleven. Hittar appen en elevfil med samma namn som i Trelson visas knappen <b>🔗 Koppla till …</b> på raden, och <b>Koppla alla förslag</b> om det är flera. Kontrollera namnet och tryck. Kopplingen sparas, så nästa gång är den klar. Hittar appen ingen fil kopplar du eleven under Elevlogg → 📓 Obsidian.</p>
        ${fig('resultat-koppla', 'Två elever saknar koppling – appen har hittat deras filer. Elsa går i en annan klass i appen.')}
        <h4>Elev som har bytt klass</h4>
        <p>Står en elev i en annan klass i Trelson än i appen hittar appen eleven ändå, på e-posten eller hela namnet, och visar elevens klass i appen med en blå etikett. Poängen skrivs i elevens vanliga elevfil. Du kan också välja elever från andra klasser i listan, under <i>Annan klass</i>.</p>
        <p>Första gången kopplas eleverna ihop på namnet. Sedan kommer appen ihåg elevernas e-post från Trelson, så att de känns igen direkt nästa gång – även om du kallar dem något annat i appen.</p>
        <p>Under <b>Saknar resultat</b> ser du vilka i klassen som inte finns i listan från Trelson, alltså inte har gjort provet. Tryck <b>📋 Kopiera namnen</b> om du vill klistra in dem någon annanstans.</p>
        ${fig('resultat-kontroll', 'Kontrollera och skriv.')}
        <h3>4. Skriv till Obsidian</h3>
        <p><b>Stäng Obsidian helt</b>, bocka i <i>Obsidian är stängt</i> och tryck <b>Skriv</b>. Så här gör appen:</p>
        <ul>
          <li>Den sparar först en kopia av varje elevfil i <code>Elevloggar/Säkerhetskopior/elevfiler/&lt;datum tid&gt;/</code>. Kopiorna slutar på <code>.md.bak</code>, så att Obsidian inte läser in dem som elever. Behöver du en kopia: döp om den så att den slutar på <code>.md</code> igen.</li>
          <li>Den ändrar <b>bara</b> raden för fältet. Allt annat i filen lämnas som det är.</li>
          <li>Poängen skrivs som ett tal, och fältet får typen <i>Number</i> i Obsidian (i <code>.obsidian/types.json</code>) om det inte redan har en typ.</li>
        </ul>
        ${tip('Varför stänga Obsidian? Obsidian håller öppna filer och listan med fälttyper i minnet och kan spara över det appen just har skrivit.', 'warn')}`
    },
    {
      id: 'g-bedomning', icon: '📝', title: 'Bedömning av elevtexter', lead: 'Anonymisera elevtexter och få dem bedömda av Claude – nyckeln stannar på datorn.',
      body: () => `
        <p>Under <b>📝 Bedömning</b> samlar du elevtexter för en uppgift, anonymiserar dem och gör ett <b>paket</b> som du klistrar in hos Claude. Paketet innehåller inga namn, ingen klass och ingen e-post, bara koder (T01, T02 …). Vilken elev som har vilken kod vet bara appen, och texterna sparas bara i den här webbläsaren. De ingår i säkerhetskopian.</p>

        <h3>1. Uppgift</h3>
        <p>Tryck <b>+ Ny uppgift</b>. Ge den ett namn, välj klass och kontrollera årskurs och termin. Appen gissar utifrån klassens namn och datumet, och terminen styr den glidande bedömningsskalan från åk 6 till åk 9. Klistra in <b>uppgiftsbeskrivningen</b>, alltså det eleverna fick. Den följer med till Claude och hjälper appen att känna igen dina frågor i elevernas dokument. Välj sedan vad du vill ha tillbaka: betyg och nivå (1–10), elevfeedback (<i>Kort</i>, <i>Utökad</i>, <i>Per område</i>, <i>Fokus</i> eller eget antal), lärarkommentar och klassanalys.</p>
        ${fig('bed-uppgift', 'Uppgiften och vad du vill ha tillbaka.')}
        <h3>2. Texter</h3>
        <ul>
          <li><b>Trelson:</b> öppna PDF:en, markera allt (Ctrl+A), kopiera och klistra in. Appen tar bort sidhuvudena och sidnumren, slår ihop sidor som hör till samma elev och känner igen eleven.</li>
          <li><b>En enstaka text:</b> välj eleven i listan, klistra in och tryck <b>Läs in texten</b>.</li>
          <li><b>Flera texter:</b> klistra in med elevens namn på en egen rad före varje text.</li>
          <li><b>Word- eller zip-filer:</b> markera elevernas dokument i Google Drive, eller öppna uppgiftens mapp från Classroom, och välj <i>Ladda ned</i>. Drive gör då en zip-fil med Word-dokument. Välj zip-filen här. Appen hittar eleven i filnamnet eller i texten (<i>my name is …</i>). Annars väljer du själv.</li>
        </ul>
        <p><b>Dina frågor i elevernas dokument:</b> text som finns i flera elevers inlämningar, eller i uppgiftsbeskrivningen, räknas som uppgiftens text. Den skickas som en markering, ⟦Q1⟧, och frågorna står en gång överst i paketet. Då ser Claude var eleven har skrivit mellan frågorna. Radbrytningar från PDF:en lagas.</p>
        ${fig('bed-texter', 'Texterna med kod och elev. Uppgiftens frågor visas som en grå ruta.')}
        <h3>3. Anonymisering</h3>
        <p>Appen byter ut alla namn den känner till – elever i alla klasser, hela namn, smeknamn och vanliga svenska förnamn – mot <span class="an-rep">[Name]</span>, även när de är skrivna med liten bokstav. Ord efter <i>my name is</i>, <i>called</i>, <i>my brother</i> med flera byts också ut. Ord med stor bokstav som appen inte känner igen markeras <span class="an-flag">gula</span>, till exempel orter, lag och märken. De skickas som de står, om du inte klickar på dem.</p>
        <ul>
          <li><b>Klicka på ett ord</b> för att byta: [Name] → [Place] → [Other] → behåll. Valet gäller ordet i alla texter i uppgiften.</li>
          <li><b>Ord som alltid ska bytas:</b> skriv dem i rutan, till exempel en ort.</li>
          <li><b>Ord som alltid ska bytas, i alla uppgifter:</b> skolan, kommunen och byarna runt omkring. Lägg till dem i den andra rutan, så byts de ut med stor eller liten bokstav i alla uppgifter framöver. Skolans namn från Trelson (t.ex. <i>Ölyckeskolan</i> och <i>ölycke</i>) läggs till automatiskt.</li>
          <li><b>Känsliga meningar</b> (diagnoser, sjukdom, dödsfall, skilsmässa och liknande, även felstavade) markeras röda och tas bort ur paketet. Tryck <b>Behåll</b> om meningen ska följa med.</li>
        </ul>
        <h3>4. Paket till Claude</h3>
        <p>Tryck <b>📋 Kopiera</b> och klistra in i en chatt med Claude. Paketet innehåller bedömningsprinciperna, årskursen, uppgiften, din beställning, svarsformatet och texterna. Har du många texter delas de upp i flera paket, som du klistrar in i samma chatt, i ordning.</p>
        ${fig('bed-paket', 'Paketet – visa det gärna innan du kopierar.')}
        <h3>5. Claudes svar</h3>
        <p>Kopiera Claudes svar, från <code>=== T01 ===</code> till slutet, och klistra in under <b>5. Claudes svar</b>. Appen kopplar varje kod till rätt elev med nyckeln och sparar svaret i uppgiften. Har du flera paket klistrar du in svaren efter varandra.</p>
        <p>Varje elev får en rad med betyg, <b>nivå</b> (1–10, betyget med skikt för årskursen) och de fyra <b>delpoängen</b> (0 = under E, 1 = E, 2 = C, 3 = A):</p>
        <ul>
          <li><b>Content</b> – innehåll och uppgift: svarar eleven på uppgiften och utvecklas innehållet?</li>
          <li><b>Structure</b> – struktur och sammanhang: textform, stycken och bindeord.</li>
          <li><b>Sentences</b> – meningsbyggnad och grammatik.</li>
          <li><b>Words</b> – ordförråd och stavning.</li>
        </ul>
        <p>Fäll ut en rad för att läsa och <b>ändra</b> feedbacken, motiveringen och lärarkommentaren. Ändra betyg eller poäng direkt på raden. Det du ändrar är det som skrivs till Obsidian. <b>📋 Feedback</b> kopierar feedbacken till eleven, så att du kan klistra in den i t.ex. Classroom.</p>
        ${fig('bed-svar', 'Granska och ändra innan du skriver till Obsidian.')}
        <h3>6. Skriv till Obsidian</h3>
        <ul>
          <li><b>En bedömningsfil per elev</b>, <code>Bedömningar/&lt;uppgiften&gt; – &lt;klassen&gt;/&lt;Elevens namn&gt; – &lt;uppgiften&gt;.md</code> (klassanalysen ligger först i samma mapp), med betyg, nivå, delpoäng och <i>Färdighet åk 9</i> som fält, en länk till eleven, och feedback, motivering, lärarkommentar och elevens text. Där finns historiken: i Bases kan du filtrera på en elev och se alla texter, eller på en uppgift och se hela klassen.</li>
          <li><b>I elevfilen:</b> fältet <i>Text – &lt;uppgiften&gt;</i> med nivån, så att alla texter syns som kolumner bredvid läxorna. Och profilfälten <i>Skriv content / structure / sentences / words</i>, som alltid visar delpoängen från den senaste texten.</li>
          <li><b>Klassanalysen</b> som en egen fil i samma mapp, med koderna utbytta mot elevernas namn.</li>
        </ul>
        ${fig('bed-skriv', 'Inställningar för skrivningen.')}
        ${tip('Precis som för resultaten: stäng Obsidian helt innan du skriver. Appen tar en kopia av varje fil den ändrar, och ändrar bara de fält som står ovan i elevfilerna. Elever som inte är kopplade till en elevfil får bara bedömningsfilen.', 'warn')}
        <p><b>Färdighet åk 9</b> är samma text placerad på åk 9-skalan, utan glidande skala. Ett C i åk 7 och ett C i åk 8 ser lika ut som betyg, men färdigheten visar om eleven faktiskt har blivit bättre.</p>
        <h3 id="g-bed-fokus">Fokusområden</h3>
        <p>Fokusområden är det ni har arbetat med i undervisningen. Varje område har din genomgång inlagd – begrepp, exempel och regler – så att Claude använder samma språk och eleven känner igen det. Inbyggda områden: <b>Writing checklist</b> (koderna V, CL, AP …), <b>Paragraphs</b> och <b>Linking words</b> (åk 7–8). Välj ett eller flera i steg 1.</p>
        <ul>
          <li><b>Med betyg till mig:</b> du får betyg, nivå och motivering som vanligt. Motiveringen beskriver också nivån inom varje fokusområde, och eleven får specifik feedback inom områdena efter den allmänna. Bocka i <i>Elevfeedbacken bara inom fokusområdena</i> om betyget bara är till dig och eleven bara ska få formativ feedback.</li>
          <li><b>Utan betyg:</b> eleven får bara formativ feedback inom områdena.</li>
          <li>Delarna i varje område bedöms 0–2 (saknas, delvis, fungerar). De går att ändra i granskningen, skrivs som egenskaper (<i>Par topic</i>, <i>LW variety</i> …) i Obsidian, hamnar i uppföljningslistan när de inte fungerar än och räknas i klassanalysen.</li>
          <li><b>+ Nytt fokusområde:</b> klistra in genomgången eller materialet från något ni precis har gjort, vad eleverna skulle tänka på och – om du vill – vilka delar som ska bedömas. Området sparas och kan väljas i alla uppgifter. Kortnamnet används i egenskaperna i Obsidian.</li>
        </ul>
        <h3 id="g-bed-stil">Feedbackstil 1–3</h3>
        <p>Ovanför granskningen väljer du <b>feedbackstil</b> för 📋-knappen: <b>3 Formaterad</b> (som Claude skriver – rubriker, citat i kursiv och fel i fetstil), <b>2 Mellan</b> (rader och numrering men ingen fetstil eller kursiv) eller <b>1 Enkel</b> (vanlig löptext). Innehållet är detsamma – bara utseendet skiljer, så att feedbacken inte behöver se AI-gjord ut. Förhandsvisa stilen under varje elev. Alla tre versionerna skrivs till Obsidian, så att du kan välja där också.</p>
        <h3 id="g-bed-tidigare">Samma uppgift i flera klasser</h3>
        <p>När du skapar en ny uppgift kan du välja <b>Hämta från tidigare uppgift</b> bredvid namnet. Då fylls namn, texttyp, uppgiftsbeskrivning, övrigt fokus, fokusområden och beställning i, inklusive valet om ofärdiga texter. Du kan också börja skriva namnet och välja ett tidigare namn i listan, så hämtas resten om fälten är tomma. Välj sedan klass. Allt går att ändra för just den klassen, och den gamla uppgiften påverkas inte.</p>
        <h3 id="g-bed-ofardig">Ofärdiga texter – prognos</h3>
        <p>Med betyg kan du kryssa i <b>Texterna kan vara ofärdiga</b>. Då avgör Claude för varje text om den är färdig. Valet påverkar bara bedömningen till dig, inte feedbacken till eleven.</p>
        <ul>
          <li><b>Färdig text</b> bedöms som vanligt.</li>
          <li><b>Ofärdig text</b> får en <b>prognos</b>: vart arbetet pekar om eleven gör klart texten på samma sätt. Den får också en <b>språknivå</b>: bara språket i det som finns (meningar, ordförråd, korrekthet).</li>
          <li>Är det för lite text säger Claude det, och då skrivs inget i elevfilen.</li>
          <li>I elevfilen skrivs prognosen i fältet <i>Text – prognos – uppgift</i>, och bara profilfälten <i>sentences</i> och <i>words</i> uppdateras. Finns ett vanligt <i>Text – uppgift</i> från en tidigare bedömning av samma text tas det bort.</li>
          <li>I bedömningsfilen står <i>textprognos</i> och <i>språkbetyg</i> i stället för <i>betyg</i>.</li>
          <li>Du kan ändra Färdig/Ofärdig i granskningen.</li>
          <li>Utan krysset ses alla texter som färdiga, och det som saknas räknas in i betyget.</li>
        </ul>
        <h3 id="g-bed-komplettera">Sena och omgjorda texter</h3>
        <ul>
          <li><b>Läs in nya texter</b> i samma uppgift, en eller flera. En text från en elev som redan finns <b>ersätter</b> den gamla, men behåller sin kod (T03 osv.), så att svaren aldrig hamnar hos fel elev. Har texten ändrats efter svaret märks den <i>⚠ ny text, gammalt svar</i>.</li>
          <li>Känns texten inte igen automatiskt kan du välja eleven själv i listan. Har eleven redan en bedömd text tar den nya texten över den gamla textens kod på samma sätt, och den gamla texten tas bort.</li>
          <li>Kryssa i <b>Bara texter som saknar svar eller har ändrats efter svaret</b> under 4. Då innehåller paketet bara de texterna, och ingen ny klassanalys beställs.</li>
          <li>Klistra in svaret under <b>Klistra in mer</b>. Svaren läggs till, eller ersätter svaret för samma kod. Övriga elevers svar och klassanalysen ligger kvar.</li>
          <li>Skriv till Obsidian som vanligt. Bara det som har ändrats skrivs om, och kopior sparas först. Filer med samma innehåll som förra gången lämnas orörda, så det du har bockat av eller ändrat i Obsidian ligger kvar, och datumet ändras inte.</li>
        </ul>
        <h3 id="g-bed-ai">Misstänkt AI-text</h3>
        <p>Claude flaggar texter där något tyder på att hela eller delar av texten är skriven med AI, till exempel en nivå som inte stämmer med elevens tidigare texter eller ett plötsligt stilbyte. Som jämförelse följer elevens tidigare bedömda texter (bara nivåerna) och betygen i elevfilens fält <i>tidigare betyg</i> och <i>prognosbetyg</i> (bara bokstaven) med i paketet – inga namn. Fälten läses automatiskt om elevfilen är kopplad; finns de inte hoppas de över. Flaggade texter får en röd markering i steg 5 med citat och motivering. Vid <i>delvis</i> får du två bedömningar: om eleven har skrivit allt, och utan den misstänkta delen.</p>
        <ul>
          <li><b>Räkna hela texten</b> är förvalt – det som gäller om du inte väljer något.</li>
          <li><b>Räkna utan misstänkt del</b> använder bedömningen av resten av texten.</li>
          <li><b>Avvakta</b> skriver bedömningsfilen men inget i elevfilen, tills du har bestämt dig.</li>
        </ul>
        <p>Bedömningsfilen får <i>AI-misstanke</i>, <i>AI-säkerhet</i> och <i>AI-beslut</i> som egenskaper och ett eget avsnitt i lärardelen. Feedbacken till eleven nämner aldrig AI. Det är alltid du som avgör.</p>
        <h3 id="g-bed-formativ">Formativ feedback – Writing checklist</h3>
        <p>Välj <b>+ Ny formativ feedback</b> (eller byt <i>Typ</i> överst i en uppgift). Texterna läses in och anonymiseras som vanligt, men Claude sätter <b>inget betyg</b>. I stället citeras meningar ur elevens text i kursiv, med felet i <b>fetstil</b>, och under står koden ur Writing checklist – <i>V, CL, AP, SP, S, F, Prep, WO</i> – ibland med ett kort tips. Eleven får själv lista ut vad som ska rättas.</p>
        <ul>
          <li>Under <i>Writing checklist</i> väljer du vilka koder som ska användas och hur många markeringar en text högst får.</li>
          <li>I steg 5 kopierar <b>📋 Kopiera</b> feedbacken med kursiv och fetstil – klistra in den direkt i elevens Google-dokument.</li>
          <li>I steg 6 skrivs en <b>feedbackfil</b> per elev: feedbacken, en <b>uppföljningslista</b> med kryssrutor där du bockar av när eleven har rättat, och antal markeringar per kod (<i>WC V</i>, <i>WC SP</i> …) för Bases. Elevfilen ändras inte.</li>
          <li>Klassanalysen räknar vilka koder som är vanligast i klassen – bra underlag för nästa genomgång.</li>
        </ul>
        <h3 id="g-bed-paragraphs">Formativ feedback – Paragraphs</h3>
        <p>Välj <i>Fokus: Paragraphs</i> och nivå (just nu <i>Åk 7–8</i>). Claude går igenom styckets delar med samma begrepp som i genomgången <i>Writing Strong Paragraphs</i>: topic sentence, supporting sentences, att alla meningar håller sig till ämnet, concluding sentence, linking words och nytt stycke för ny huvudidé. Det som fungerar får ✓ och ett citat, det som kan bli bättre får → och ett tips, och sist kommer <i>Next step</i>. Varje del får 0–2 (saknas, delvis, fungerar), som du kan ändra i granskningen. Feedbackfilen får egenskaperna <i>Par topic</i>, <i>Par support</i> …, uppföljningslistan tar med delarna som inte fungerar än, och klassanalysen visar hur många som klarar varje del.</p>
        ${tip('Läs in texterna som Word-filer (zip från Drive) när fokus är stycken. I en Trelson-PDF kan styckeindelningen vara gissad.', 'warn')}
        ${tip('Kopiera ur Obsidian i läsläget (inte redigeringsläget) – då följer kursiv och fetstil med när du klistrar in i Google Docs.')}`
    },
    {
      id: 'g-data', icon: '🗂️', title: 'Säkerhetskopia och flera datorer', lead: 'Var allt sparas och hur du flyttar det.',
      body: () => `
        <p>Appen sparar allt automatiskt i <b>webbläsaren</b> på den dator du använder: klassrum, klasser, önskemål, placeringar och grupprumsschemat och elevloggen. Det finns kvar när du stänger sidan – men bara på den datorn och i den webbläsaren.</p>
        ${fig('data', 'Fliken Data.')}
        <ul>
          <li><b>Automatiskt</b> – har du kopplat ditt Obsidian-valv sparas en säkerhetskopia där varje dag du ändrar något. Se <a href="#" data-gjump="g-logg-kopia">Automatisk säkerhetskopia</a>.</li>
          <li><b>Ladda ner säkerhetskopia</b> – sparar allt i en fil, också elevloggen. Använd den för att flytta allt till en annan dator.</li>
          <li><b>Återställ från fil (ersätter allt)</b> – läser in en säkerhetskopia och ersätter det som finns. Använd det för att flytta allt till en annan dator.</li>
          <li><b>Importera och lägg till</b> – lägger till det som finns i filen utan att ta bort något. Bra om en kollega har skickat sitt klassrum.</li>
        </ul>
        ${tip('Rensar du webbläsarens historik och webbplatsdata kan det som sparats i appen försvinna. En säkerhetskopia skyddar mot det.', 'warn')}`
    },
    {
      id: 'g-version', icon: '🔄', title: 'Uppdateringar och version', lead: 'Se vilken version du kör, vad som är nytt och om den senaste är inladdad.',
      body: () => `
        <p>Uppe till höger i menyraden står versionsnumret som körs just nu, t.ex. <b>v${window.BP ? window.BP.APP_VERSION : ''}</b>. Klicka på det för att öppna <b>Uppdateringar</b>.</p>
        ${fig('uppdateringar', 'Uppdateringar: versionen som är igång är markerad, och under varje version står vad som är nytt.')}
        <ul>
          <li>Högst upp står om du kör den <b>senaste versionen</b>. Appen frågar webbplatsen när sidan laddas.</li>
          <li>Finns det en nyare version visas en <b>gul rad</b> överst på sidan och versionsnumret blir gult. Tryck på <b>Ladda om</b>.</li>
          <li>Under varje version står vad som ändrats, nyast först.</li>
        </ul>
        ${tip('Har du just laddat upp en ny version på GitHub kan det ta någon minut innan GitHub Pages visar den. Ladda om sidan efter en stund – när versionsnumret uppe till höger stämmer är den nya versionen igång.', 'warn')}`
    },
    {
      id: 'g-faq', icon: '💡', title: 'Vanliga frågor', lead: 'Korta svar på sådant som brukar dyka upp.',
      body: () => `
        <dl class="gfaq">
          <dt>En elev skrev många namn utan kommatecken – fungerar det?</dt>
          <dd>Ja. "maja ella hugo alva" eller "maja lind ella hugo" delas upp ord för ord. Ord som inte är ett namn i klassen (t.ex. ett smeknamn) hamnar i <i>Att reda ut</i>, resten kopplas direkt. Har eleven önskat fler än klassen tillåter tas bara de första med – höj <i>Antal önskemål per elev</i> högst upp i importen.</dd>
          <dt>Några elevers önskemål kom inte med – varför?</dt>
          <dd>Vanligast är att svaren står i en annan kolumn: ändrar man en fråga i formuläret efter att några svarat lägger Google Kalkylark de nya svaren i en ny kolumn. Ta med alla svarskolumner när du kopierar och välj <i>Önskemål (fritext)</i> för dem under <b>Kolumner</b> – appen varnar med ⚠ om en kolumn som inte används har text. Svar med radbrytningar i cellen fungerar också.</dd>
          <dt>En elev står med smeknamn – hur rättar jag utan att tappa något?</dt>
          <dd>Klicka på namnet i klasslistan under <b>Klasser</b> och skriv det riktiga namnet. Önskemål, "inte med", sparade placeringar och grupprumsplanen hör till eleven och inte till namnet, så allt följer med. Det gamla namnet sparas som smeknamn så att nästa import känner igen det.</dd>
          <dt>Måste formuläret fråga om kön?</dt>
          <dd>Nej. Saknas kön sätter du det med knapparna <i>Kille</i>/<i>Tjej</i> direkt i förhandsgranskningen eller i klasslistan efteråt. Finns en könskolumn (k/t, kille/tjej) läses den in.</dd>
          <dt>Jag klistrade in celler och klass och önskemål hamnade fel – vad gör jag?</dt>
          <dd>Öppna <b>Kolumner</b> i förhandsgranskningen och välj rätt för varje kolumn. Appen kommer ihåg ordningen till nästa gång. Se <a href="#" data-gjump="g-klistra-celler">Klistra in bara några celler</a>.</dd>
          <dt>Är en ruta i klassrummet en bänk eller en plats?</dt>
          <dd>En ruta är en plats för en elev. En bänk tar alltid två rutor.</dd>
          <dt>Varför fick inte alla sina önskemål uppfyllda?</dt>
          <dd>Ibland går det inte – t.ex. när flera önskar samma person. Lotta igen för ett annat förslag, låt eleverna önska fler personer, eller byt för hand.</dd>
          <dt>Kan jag ändra en klass efter att jag lottat?</dt>
          <dd>Ja. Nya elever saknar plats tills du lottar igen eller placerar dem för hand (klicka på namnet under "Saknar plats" och sedan på en tom plats).</dd>
          <dt>Påverkar grupprummen bänkplaceringen?</dt>
          <dd>Nej. Grupprumsdelen läser bara placeringen för att skapa grupper. Den ändrar den aldrig.</dd>
          <dt>Måste grupperna vara lika stora?</dt>
          <dd>Nej. En grupp kan vara 2, 3, 4 eller 6 elever. Rättvisan räknas per elev.</dd>
          <dt>Kan jag lägga in önskemål för hela klassen på en gång?</dt>
          <dd>Ja, skriv dem i textrutan med en elev per rad, t.ex. <code>Alva, t, med: Maja; Ella, plats: bak</code>, eller importera en Excel-fil. Se <a href="#" data-gjump="g-import">Importera elever</a>.</dd>
          <dt>Alla tjejer hamnar på ena sidan och alla killar på den andra – kan jag ändra det?</dt>
          <dd>Ja, välj <i>Spridning kille/tjej i rummet</i> (t.ex. <i>Lite</i> eller <i>Mycket</i>) på fliken Lottning. Se <a href="#" data-gjump="g-spridning">Spridning av killar och tjejer</a>.</dd>
          <dt>Kan jag läsa in svar från ett Google Formulär?</dt>
          <dd>Ja. Kopiera svaren från Google Kalkylark och klistra in, eller ladda ner som Excel och importera filen. Se <a href="#" data-gjump="g-formular">Från Google Formulär</a>.</dd>
          <dt>En elev skrev "micke" – hur får jag appen att förstå att det är Mikael?</dt>
          <dd>Välj Mikael i listan <i>Att reda ut</i> och låt <i>Kom ihåg mina val</i> vara ikryssad. Nästa gång kopplas "micke" automatiskt.</dd>
          <dt>Kan jag ta med en placering när klassen byter sal?</dt>
          <dd>Ja. Tryck på <i>Flytta till annat klassrum</i> på fliken Lottning. Bänkkompisarna hålls ihop och bänkarna hamnar så nära samma ställe som möjligt. Se avsnittet <a href="#" data-gjump="g-flytta">Flytta en placering</a>.</dd>
          <dt>Kan en elev önska att sitta med någon – eller annars själv?</dt>
          <dd>Ja. Välj kamraterna och kryssa också i <i>Sitta själv</i>. Eleven är nöjd om något av dem uppfylls. Samma sak med <i>Med en tjej</i> och <i>Med en kille</i>.</dd>
          <dt>En elev som vill sitta själv fick ändå sällskap – varför?</dt>
          <dd>Det finns för få tomma platser. Varje elev som sitter själv behöver en tom plats bredvid sig. Sammanställningen efter lottningen säger hur många tomma platser det finns. Gör önskemålet strikt för de elever där det är viktigast, så går de före.</dd>
          <dt>En elev med strikt platskrav hamnade fel – varför?</dt>
          <dd>Antingen finns det inte tillräckligt många platser i de valda rutorna (fler strikta krav än platser), eller så är eleven låst på en annan plats. Sammanställningen efter lottningen säger vilka det gäller. Kontrollera också med <i>Visa zoner</i> under Klassrum att rutorna ligger där du tänkt.</dd>
          <dt>Gäller platsönskemålen när jag lottar om platserna men behåller bänkkompisar?</dt>
          <dd>Ja, så långt det går. Men eftersom paren hålls ihop flyttas båda eleverna tillsammans, så det kan vara svårare att uppfylla allt. Lotta en ny placering om ett strikt krav inte går att uppfylla.</dd>
          <dt>Hur vet jag att den senaste versionen är igång?</dt>
          <dd>Klicka på versionsnumret uppe till höger. Där står om du kör den senaste versionen.</dd>
          <dt>Vad händer om jag tar bort ett grupprum från klassrummet?</dt>
          <dd>Historiken finns kvar i schemat, men rummet går inte att lotta till längre.</dd>
          <dt>Jag sparade ett grupprumstillfälle av misstag.</dt>
          <dd>Öppna <i>Tidigare tillfällen</i> under cirkulationsschemat och ta bort det med ×.</dd>
        </dl>`
    }
  ];

  function render(v) {
    v.innerHTML = `
      <div class="guide" id="guide-top">
        <section class="card ghero">
          <h1>Guider</h1>
          <p>Allt om hur appen fungerar, steg för steg. Klicka på ett avsnitt för att hoppa dit – eller skrolla igenom hela sidan. Klicka på en bild för att se den större.</p>
          <div class="gtoc">${SECTIONS.map(s => `
            <button class="gtoc-item ${s.id === 'g-gr' ? 'feat' : ''}" data-gjump="${s.id}">
              <span class="gi">${s.icon}</span><span><b>${s.title}</b><small>${s.lead}</small></span>
            </button>`).join('')}</div>
          <div class="gsub"><span class="small muted">Direkt till grupprumsstegen:</span>
            ${[['g-gr-1', '1. Lägg till grupprum'], ['g-gr-2', '2. Välj placering'], ['g-gr-3', '3. Lediga rum idag'], ['g-gr-4', '4. Skapa grupper'], ['g-gr-5', '5. Justera grupper'], ['g-gr-6', '6. Stanna kvar & löften'], ['g-gr-7', '7. Lotta rum'], ['g-gr-8', '8. Spara'], ['g-gr-plan', '9. Planera framåt'], ['g-gr-reg', '10. Tidigare tillfällen'], ['g-gr-dela', '11. Skriv ut & dela'], ['g-gr-9', '12. Schemat'], ['g-gr-ex', 'Exempel']]
              .map(([id, t]) => `<button class="chip" data-gjump="${id}">${t}</button>`).join('')}
          </div>
        </section>
        ${SECTIONS.map(s => `
          <section class="card gsec" id="${s.id}">
            <div class="gsec-head"><span class="gi big">${s.icon}</span><div><h2>${s.title}</h2><p class="muted">${s.lead}</p></div></div>
            ${s.toc ? `<div class="gsub">${s.toc.map(([id, t]) => `<button class="chip" data-gjump="${id}">${t}</button>`).join('')}</div>` : ''}
            ${s.body()}
            ${top}
          </section>`).join('')}
      </div>`;
  }

  function onClick(e) {
    const j = e.target.closest('[data-gjump]');
    if (j) {
      e.preventDefault();
      const el = document.getElementById(j.dataset.gjump);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return true;
    }
    const img = e.target.closest('img[data-zoom]');
    if (img) {
      const m = document.getElementById('modal');
      m.innerHTML = `<form method="dialog" class="zoom"><img src="${img.getAttribute('src')}" alt=""><div class="row between"><span class="small muted">${img.alt}</span><button class="btn primary">Stäng</button></div></form>`;
      m.onchange = null; m.onclose = null;
      m.classList.add('wide');
      m.addEventListener('close', () => m.classList.remove('wide'), { once: true });
      m.showModal();
      return true;
    }
    return false;
  }

  return { render, onClick };
})();
