/* 📝 Bedömning – elevtexter ut till Claude (anonymiserade) och tillbaka.
   Omgång 1: uppgift → texter in (Trelson, inklistring, zip/Word) → anonymisering → paket att kopiera.
   Texterna sparas bara här i webbläsaren (IndexedDB). Nyckeln kod ↔ elev lämnar aldrig datorn. */
(function () {
  'use strict';
  const B = () => window.BP;
  const DB = 'bankplacering-bedomning', STORE = 'tasks';
  let db = null, tasks = [], loaded = false;
  const st = { taskId: null, open: {}, pasteSid: '', pkgOpen: false };

  // ---------- Lagring ----------
  function openDb() {
    return new Promise(res => {
      if (!window.indexedDB) return res(null);
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    });
  }
  async function init() {
    db = await openDb();
    if (db) tasks = await new Promise(res => { const out = []; const c = db.transaction(STORE).objectStore(STORE).openCursor(); c.onsuccess = e => { const cur = e.target.result; if (cur) { out.push(cur.value); cur.continue(); } else res(out); }; c.onerror = () => res(out); });
    loaded = true;
    const ui = B().ui; if (ui && ui.tab === 'bedomning') B().render();
  }
  const saveTimers = {};
  function persist(t) {
    t.updated = new Date().toISOString();
    clearTimeout(saveTimers[t.id]);
    saveTimers[t.id] = setTimeout(() => { if (db) db.transaction(STORE, 'readwrite').objectStore(STORE).put(t); if (window.Obsidian && window.Obsidian.changed) window.Obsidian.changed(); }, 300);
  }
  function removeTask(t) { tasks = tasks.filter(x => x !== t); if (db) db.transaction(STORE, 'readwrite').objectStore(STORE).delete(t.id); if (window.Obsidian && window.Obsidian.changed) window.Obsidian.changed(); }
  async function replaceAll(list) {
    tasks = (list || []).filter(t => t && t.id);
    if (!db) return;
    await new Promise(res => { const tx = db.transaction(STORE, 'readwrite'); const os = tx.objectStore(STORE); os.clear(); tasks.forEach(t => os.put(t)); tx.oncomplete = res; tx.onerror = res; });
  }
  const cur = () => tasks.find(t => t.id === st.taskId) || null;
  // Inställningar som gäller alla uppgifter (sparas med appens data)
  function cfgB() {
    const S = B().S;
    if (!S.bed) S.bed = { folder: 'Bedömningar', always: {} };
    S.bed.always = S.bed.always || {};
    S.bed.folder = S.bed.folder || 'Bedömningar';
    return S.bed;
  }
  const PROFILE = [['content', 'Skriv content', 'Content & task'], ['structure', 'Skriv structure', 'Structure & flow'], ['sentences', 'Skriv sentences', 'Sentences & grammar'], ['words', 'Skriv words', 'Words & spelling']];
  const GRADES = ['F', 'E', 'D', 'C', 'B', 'A'];
  const klassOf = t => B().S.classes.find(k => k.id === t.classId) || null;
  const studentOf = sid => { for (const k of B().S.classes) { const s = k.students.find(x => x.id === sid); if (s) return s; } return null; };

  // ---------- Årskurs, termin och glidande skala ----------
  const POS = { '6': 0, '7ht': 0.15, '7vt': 0.3, '8ht': 0.5, '8vt': 0.65, '9ht': 0.85, '9vt': 1 };
  const STAGES = [['7ht', 'Åk 7, hösttermin'], ['7vt', 'Åk 7, vårtermin'], ['8ht', 'Åk 8, hösttermin'], ['8vt', 'Åk 8, vårtermin'], ['9ht', 'Åk 9, hösttermin'], ['9vt', 'Åk 9, vårtermin (slutet av åk 9)'], ['6', 'Åk 6 (slutet av åk 6)']];
  function guessStage(k, d = new Date()) {
    const m = k && /(?:^|\D)([6-9])\s*[A-Za-zÅÄÖåäö]?(?:\D|$)/.exec(k.name);
    const g = m ? m[1] : '7';
    if (g === '6') return '6';
    return g + (d.getMonth() >= 7 ? 'ht' : 'vt');
  }

  // ---------- Feedbackmallar ----------
  const TEMPLATES = {
    kort: { label: 'Kort', desc: '2 styrkor + 1 att utveckla + nästa steg', strengths: 2, improve: 1, byArea: false },
    utokad: { label: 'Utökad', desc: '4 styrkor + 2 att utveckla + nästa steg', strengths: 4, improve: 2, byArea: false },
    omrade: { label: 'Per område', desc: '1 styrka + 1 att utveckla inom vart och ett av de fyra områdena', strengths: 1, improve: 1, byArea: true },
    fokus: { label: 'Fokus', desc: 'Bara det ni har arbetat med (skriv fokus nedan)', strengths: 2, improve: 1, byArea: false, focusOnly: true },
    egen: { label: 'Eget antal', desc: 'Välj antal styrkor och utvecklingsområden', strengths: 3, improve: 2, byArea: false },
    ingen: { label: 'Ingen elevfeedback', desc: 'Bara betyg och lärarkommentar' }
  };
  const AREAS = ['Content & task', 'Structure & flow', 'Sentences & grammar', 'Words & spelling'];
  // Writing checklist – Rikards kodsystem för formativ feedback (samma koder som eleverna känner till)
  const CHECKLIST = [
    ['V', 'verb', 'Verb: tense and form. Present tense for things that happen regularly; base form except third person singular (he, she, it: she works, he says); progressive form when something is going on (What are you doing? I\'m washing my car).'],
    ['CL', 'capital letter', 'Capital letter: I, names, places, months, weekdays, nationalities and languages.'],
    ['AP', 'apostrophe', 'Apostrophe: possessive (singular: the girl\'s pants; plural: the girls\' pants) and contractions (don\'t, haven\'t, shouldn\'t).'],
    ['SP', 'spelling', 'Spelling, including easily confused words: to/too, were/where, then/than, which/witch.'],
    ['S', 'sentence', 'Sentence: incomplete sentences, and whole clauses joined with only a comma (I am happy, I\'m sad) instead of a conjunction or a full stop. Do not start with a subordinate conjunction (while, as, because) without a full main clause.'],
    ['F', 'form', 'Form: another form of the word is needed, e.g. a/an (it is the sound, not the letter: a union, an X-ray), singular/plural, adjective/adverb.'],
    ['Prep', 'preposition', 'Preposition: another preposition is needed (in, of, to, on, by, at).'],
    ['WO', 'word order', 'Word order: change the order of the words – read aloud and listen (Later on, Shaun takes his bag – not "Later on takes Shaun his bag").']
  ];
  const fbDefaults = () => ({ area: 'checklist', level: 'y78', codes: Object.fromEntries(CHECKLIST.map(c => [c[0], true])), max: 8, hints: true, praise: false, teacher: true, klass: true });
  // Fokusområden för formativ feedback. Varje område kan ha flera nivåer (just nu åk 7–8).
  const FOCUS = { checklist: 'Writing checklist (grammatik, koder)', paragraphs: 'Paragraphs (stycken)' };
  const LEVELS = { y78: 'Åk 7–8' };
  // Paragraphs – samma begrepp som i genomgången "Writing Strong Paragraphs" (åk 7–8)
  const PARTS = [
    ['topic', 'Topic', 'Topic sentence', 'Par topic'],
    ['support', 'Support', 'Supporting sentences', 'Par support'],
    ['ontopic', 'On topic', 'All sentences stay on topic', 'Par on topic'],
    ['ending', 'Ending', 'Concluding sentence', 'Par ending'],
    ['linking', 'Linking', 'Linking words', 'Par linking'],
    ['newpar', 'Paragraphs', 'New paragraph for a new main idea', 'Par paragraphs']
  ];
  const PAR_THEORY = {
    y78: `A paragraph is a group of sentences about one main idea. Start a new paragraph when you move to a new main idea. A clear paragraph helps your reader follow your thoughts.
Three parts of a paragraph:
1. TOPIC SENTENCE – introduce your main idea. What is the paragraph about? (Reading is a great way to relax.)
2. SUPPORTING SENTENCES – explain your idea. Give reasons, details or examples. (A good book can help you forget about a stressful day. For example, you can read an adventure story before going to bed.)
3. CONCLUDING SENTENCE – finish the idea or remind the reader why it matters. (That is why reading can be a good way to end the day.)
Useful sentence starters – Topic: One important thing is … / I think … / A good friend … · Support: This is because … / For example, … / Another reason is … · Ending: Overall, … / That is why …
Remember: one paragraph, one main idea. In the exercises the students always ended with a concluding sentence; in other texts a separate concluding sentence is not always needed.
The students' own checklist: One clear main idea · Details or examples · A clear ending · All sentences stay on topic · Capital letters and full stops. Extra challenge: a second paragraph about a different aspect of the same topic, with a new topic sentence.`
  };
  const isPar = t => partsOf(t).length > 0;
  const PAR_LBL = ['saknas', 'delvis', 'fungerar'];
  // ---------- Fokusområden: ett gemensamt bibliotek för bedömning och formativ feedback ----------
  // Inbyggda områden har Rikards genomgång inlagd. Egna områden skapas i appen (S.bed.areas).
  const LINK_PARTS = [
    ['lwuse', 'LW Use', 'Uses linking words to connect ideas', 'LW use'],
    ['lwvar', 'LW Variety', 'Variety – not only and, but, because', 'LW variety'],
    ['lwrange', 'LW Range', 'Range of types (contrast, examples, sequence, summary …)', 'LW range'],
    ['lwmean', 'LW Meaning', 'The linking word matches the meaning', 'LW meaning'],
    ['lwpunct', 'LW Punctuation', 'Punctuation with However, / Therefore,', 'LW punctuation']
  ];
  const LINK_THEORY = `Linking words connect ideas, sentences and paragraphs. They help the reader understand how your ideas fit together. Choose a word that matches your meaning:
+ Addition – add information: and, also, in addition (I like football. I also enjoy swimming.)
↔ Contrast – show a difference: but, however, although (It was cold, but we went outside.)
→ Reason / result – explain why or what happens as a result: because, so, therefore (I was hungry, so I made a sandwich.)
1–2–3 Sequence – show the order of events: first, next, then, finally (First, we ate. Then, we played games.)
★ Examples – make an idea clearer: for example, such as, for instance (I like sports such as tennis and football.)
✓ Summary – sum up your main idea: to sum up, in conclusion (To sum up, exercise is good for us.)
Quick rules: Use because to give a reason and so to show a result. Use a full stop before However or Therefore when joining two complete sentences (It was raining. However, we went out.). Choose linking words for their meaning – do not add them just to use more words.
After the exercises the students were told to: (1) look at which linking words they have used in their own text and vary them by swapping some for synonyms (e.g. but → however); (2) use more linking words in general so that the text holds together.`;
  const STYLE = {
    paragraphs: `- Gå igenom delarna i ordning. Börja med det som **fungerar** (✓) och citera elevens egen mening i kursiv. Det som kan bli bättre markeras med →, med citat och vad som saknas eller spretar – men **skriv inte om elevens stycke åt hen**. Föreslå högst en *sentence starter* från genomgången.
- Spretar en supporting sentence från ämnet: citera den och fråga om den hör till huvudidén.
- Har texten flera stycken: säg om en ny huvudidé får ett nytt stycke. Är texten ett enda långt stycke: visa var en ny huvudidé börjar.`,
    linking: `- Lista först vilka linking words eleven har använt, sorterade efter kategori (t.ex. *Addition: and, also · Contrast: but*). Säg vilka kategorier som saknas.
- **Variera:** citera 1–2 ställen där samma linking word upprepas, med ordet i **fetstil**, och föreslå 2–3 synonymer ur samma kategori i guiden (t.ex. but → however, although). Påminn om punkt före *However* och *Therefore*.
- **Fler linking words:** citera 1–2 ställen där två meningar skulle hänga ihop bättre, och säg vilken kategori som passar (t.ex. *a reason word* eller *an example word*) – men skriv inte om meningarna åt eleven.
- Kontrollera reglerna: because (orsak) och so (följd), punkt före However./Therefore., och ord som inte passar betydelsen.`,
    custom: `- Använd samma begrepp som i genomgången. Visa vad som fungerar (✓ med citat ur elevens text) och vad som kan bli bättre (→ med citat och ett konkret tips) – men skriv inte om elevens text åt hen.`
  };
  const BUILTIN = {
    checklist: { name: 'Writing checklist', level: '', codes: true, parts: [], theory: '', desc: 'Grammatik och stavning med koderna V, CL, AP, SP, S, F, Prep, WO. Citat med felet i fetstil och koden under – eleven rättar själv.' },
    paragraphs: { name: 'Paragraphs', level: 'Åk 7–8', parts: PARTS, theory: PAR_THEORY.y78, style: STYLE.paragraphs, source: 'genomgången Writing Strong Paragraphs', desc: 'Topic sentence, supporting sentences, on topic, concluding sentence, linking words, nytt stycke.' },
    linking: { name: 'Linking words', level: 'Åk 7–8', parts: LINK_PARTS, theory: LINK_THEORY, style: STYLE.linking, source: 'guiden Linking Words (Quick guide)', desc: 'Vilka linking words som används, variation med synonymer, fler kategorier, rätt betydelse och skiljetecken.' }
  };
  const customAreas = () => { const c = cfgB(); if (!Array.isArray(c.areas)) c.areas = []; return c.areas; };
  function areaOf(id) {
    if (BUILTIN[id]) return Object.assign({ id, builtin: true }, BUILTIN[id]);
    const c = customAreas().find(x => x.id === id);
    if (!c) return null;
    const short = (c.short || c.name.split(/\s+/)[0] || 'Fokus').slice(0, 16);
    return {
      id, custom: true, name: c.name, level: c.level || '', desc: (c.theory || '').slice(0, 120),
      theory: [c.theory, c.todo ? 'Eleverna fick i uppgift att: ' + c.todo : ''].filter(Boolean).join('\n'),
      parts: (c.parts || []).filter(Boolean).map((lab, i) => { const nm = `${short} ${lab.replace(/[;:=0-9]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30)}`; return [id + ':' + i, nm, lab, nm]; }),
      style: STYLE.custom
    };
  }
  const allAreaIds = () => [...Object.keys(BUILTIN), ...customAreas().map(c => c.id)];
  // Valda områden för en uppgift. Äldre formativa uppgifter hade ett enda område i t.fb.area.
  function areaIdsOf(t) {
    if (!Array.isArray(t.areas)) t.areas = isForm(t) ? [fbOf(t).area || 'checklist'] : [];
    return t.areas.filter(id => areaOf(id));
  }
  const areasOf = t => areaIdsOf(t).map(areaOf);
  const hasCodes = t => areaIdsOf(t).includes('checklist');
  const partsOf = t => areasOf(t).flatMap(a => a.parts.map(([key, short, label, prop]) => ({ key, short, label, prop, area: a.name })));
  const reRx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function parseStatus(stat, parts) {
    const out = {};
    parts.forEach(p => { const m = new RegExp('(?:^|[;,])\\s*' + reRx(p.short).replace(/ /g, '\\s*') + '\\s*[:=]?\\s*([0-2])\\b', 'i').exec(stat); if (m) out[p.key] = +m[1]; });
    return out;
  }
  // Textblocket för ett område i paketet
  function areaBlock(t, a) {
    const f = fbOf(t);
    if (a.codes) {
      const codes = CHECKLIST.filter(c => f.codes[c[0]]);
      return `### ${a.name}
Koderna eleverna känner till${codes.length < CHECKLIST.length ? ' (använd bara dessa)' : ''}:
${codes.map(c => `- **${c[0]}** – ${c[2]}`).join('\n')}
- Välj ut **högst ${f.max} markeringar**: det som är vanligast i texten eller stör läsaren mest. Upprepas samma fel: markera det en eller två gånger och skriv *(more in your text)* efter koden.
- Citera **hela meningen** (eller en tydlig del av en lång mening) **ordagrant som eleven skrev**, med stavfel, i kursiv, på en egen rad. Sätt det som ska rättas i **fetstil** inuti citatet: *My sister **like** horses.* Saknas ett ord: fetstila orden på var sida om luckan. Komma mellan två huvudsatser (S): fetstila kommat och orden närmast. Ordföljd (WO): fetstila orden i fel ordning.
- Citatet måste gå att söka fram i elevens dokument. Välj hellre meningar utan [Name] eller [Place].
- På raden under: **koden**${f.hints ? ', och efter ett tankstreck ett **kort tips** på enkel engelska (högst ca 8 ord) som pekar mot regeln – t.ex. *V – he/she/it* – men aldrig den rättade formen' : ' – inget mer'}. Bara fel som hör till koderna ovan.
`;
    }
    return `### ${a.name}${a.level ? ` (${a.level})` : ''}
**Genomgången eleverna har fått${a.source ? ` (${a.source})` : ''} – använd de här begreppen:**
${a.theory || '(ingen genomgång inlagd – utgå från områdets namn)'}
${a.parts.length ? `\n**Delar att bedöma** (0 = saknas eller fungerar inte, 1 = delvis, 2 = fungerar) – skrivs på raden *Status* med de korta namnen:\n${a.parts.map(p => `- **${p[1]}**: ${p[2]}`).join('\n')}\n` : ''}
**Så ska feedbacken inom ${a.name} se ut:**
${a.style || STYLE.custom}
`;
  }
  const statusExample = t => partsOf(t).map((p, i) => `${p.short} ${[2, 1, 2, 0, 1][i % 5]}`).join('; ');
  const feedbackExample = t => areasOf(t).map(a => a.codes
    ? `**${a.name}**\n1. *I **dont** like books.*\nAP${fbOf(t).hints ? ' – short form of do not' : ''}`
    : `**${a.name}**\n…`).join('\n\n');

  const isForm = t => t && t.mode === 'formativ';
  const fbOf = t => { t.fb = Object.assign(fbDefaults(), t.fb || {}); return t.fb; };
  function newTask(mode) {
    const S = B().S;
    const k = S.classes.find(x => x.id === (B().ui.lastClass || '')) || S.classes[0] || null;
    const t = {
      id: B().uid(), created: new Date().toISOString(), name: '', classId: k ? k.id : null, stage: guessStage(k), textType: '', instruction: '', focus: '',
      order: { grade: true, level: true, studentFb: 'kort', strengths: 2, improve: 1, quotes: true, example: true, studentLang: 'engelska', teacher: true, klass: true },
      subs: [], questions: [], anon: { replace: {}, keep: {}, sentKeep: {}, sentDrop: {} }, perPackage: 30, sent: {}, fieldName: ''
    };
    if (mode === 'formativ') { t.mode = 'formativ'; t.fb = fbDefaults(); }
    tasks.unshift(t); st.taskId = t.id; persist(t);
    return t;
  }

  // ---------- Hämta uppgiften från en tidigare uppgift (samma uppgift i en annan klass) ----------
  const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
  function prevTasks(t) {
    const seen = new Set();
    return tasks.filter(x => x !== t && (x.name || x.instruction))
      .slice().sort((a, b) => (b.created || '').localeCompare(a.created || ''))
      .filter(x => { const key = (x.name || '').trim().toLowerCase() + '|' + (x.instruction || '').trim() + '|' + (x.classId || ''); if (seen.has(key)) return false; seen.add(key); return true; });
  }
  function copyFrom(t, src) {
    if (!src) return false;
    t.name = src.name || t.name;
    t.textType = src.textType || '';
    t.instruction = src.instruction || '';
    t.focus = src.focus || '';
    t.areas = clone(areaIdsOf(src));
    t.order = Object.assign(clone(t.order) || {}, clone(src.order) || {});
    if (src.mode) t.mode = src.mode; else delete t.mode;
    if (src.fb) t.fb = clone(src.fb); else if (t.mode === 'formativ') t.fb = fbDefaults();
    if (src.fieldName) t.fieldName = src.fieldName;
    if (src.perPackage) t.perPackage = src.perPackage;
    t.copiedFrom = src.id;
    if (t.subs.length) cleanAll(t);
    persist(t);
    return true;
  }
  const taskLabel = x => { const k = B().S.classes.find(c => c.id === x.classId); return `${x.name || 'Namnlös'}${k ? ' – ' + k.name : ''} (${(x.created || '').slice(0, 10)})`; };

  // ---------- Läsa in texter ----------
  const HEADER = /^(Uppgift|Lärare|Elev|Klient|Inlämningsdatum|Ord)\s*:/;
  const PAGE_NO = /^\d{1,3}(\s*\/\s*\d{1,3})?$/;
  const CLASS_TOK = /^\d{1,2}[A-Za-zÅÄÖåäö]{1,3}$/;
  function parseElevLine(l) {
    let s = l.replace(/^Elev\s*:\s*/, '');
    const em = /<([^>]+@[^>]+)>/.exec(s); const email = em ? em[1].toLowerCase() : '';
    s = s.replace(/<[^>]*>/, '').trim();
    const toks = s.split(/\s+/);
    const ci = toks.findIndex((t, i) => i > 0 && CLASS_TOK.test(t));
    const school = ci > 0 && toks[ci + 1] && !/^\d/.test(toks[ci + 1]) ? toks[ci + 1] : '';
    return { name: ci > 0 ? toks.slice(0, ci).join(' ') : s, klass: ci > 0 ? toks[ci] : '', email, school };
  }
  // Trelson-PDF: varje sida börjar med ett huvud (Uppgift/Lärare/Elev/…). Sidor med samma elev slås ihop.
  function parseTrelson(raw) {
    const lines = String(raw).replace(/\r/g, '').split('\n');
    const subs = []; let taskName = '';
    let curSub = null, page = null;
    const endPage = () => { if (!page) return; while (page.length && !page[page.length - 1].trim()) page.pop(); if (page.length && PAGE_NO.test(page[page.length - 1].trim())) page.pop(); curSub.lines.push(...page); page = null; };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (/^Uppgift\s*:/.test(l) && (i === 0 || !HEADER.test(lines[i - 1] || ''))) {
        // nytt sidhuvud – läs hela huvudet
        let j = i; const head = {};
        while (j < lines.length && HEADER.test(lines[j])) { const m = /^(\w+)\s*:\s*(.*)$/.exec(lines[j]); if (m) { if (m[1] === 'Uppgift' && !head.task) head.task = m[2].replace(/\s+-\s+Skrivyta\s*$/, ''); else if (m[1] !== 'Uppgift') head[m[1]] = m[2]; } j++; }
        if (curSub) endPage();
        const ev = parseElevLine('Elev: ' + (head.Elev || ''));
        if (!taskName && head.task) taskName = head.task;
        if (head['Lärare'] && !parseTrelson.teacher) parseTrelson.teacher = head['Lärare'].split(/\s+/)[0];
        const key = { name: ev.name.toLowerCase(), date: head['Inlämningsdatum'] || '', email: ev.email };
        const same = curSub && (curSub.key.name === key.name || (key.date && curSub.key.date === key.date) || (key.email && curSub.key.email === key.email));
        if (ev.school) (parseTrelson.schools = parseTrelson.schools || new Set()).add(ev.school);
        if (!same) { curSub = { source: 'trelson', name: ev.name, klass: ev.klass, email: ev.email, key, words: +(((head.Ord || '').match(/\d+/) || [])[0] || 0), lines: [] }; subs.push(curSub); }
        page = [];
        i = j - 1; continue;
      }
      if (page) page.push(l);
    }
    if (curSub) endPage();
    return { taskName, subs };
  }
  // Flera texter med elevens namn på en egen rad före varje text
  function parseNamed(raw, k) {
    const lines = String(raw).replace(/\r/g, '').split('\n');
    const names = new Map();
    (k ? k.students : []).forEach(s => [s.name, s.fullName].filter(Boolean).forEach(n => names.set(n.toLowerCase().trim(), s)));
    const hits = lines.filter(l => names.has(l.trim().toLowerCase().replace(/[:.]$/, '')));
    if (hits.length < 2) return null;
    const subs = []; let cs = null;
    lines.forEach(l => {
      const s = names.get(l.trim().toLowerCase().replace(/[:.]$/, ''));
      if (s) { cs = { source: 'inklistrat', name: s.fullName || s.name, sid: s.id, lines: [] }; subs.push(cs); }
      else if (cs) cs.lines.push(l);
    });
    return subs;
  }
  // ---------- Zip och Word utan bibliotek (DecompressionStream) ----------
  async function inflate(data) { const ds = new DecompressionStream('deflate-raw'); const s = new Blob([data]).stream().pipeThrough(ds); return new Uint8Array(await new Response(s).arrayBuffer()); }
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Inte en zip-fil');
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
    const out = [];
    for (let e = 0; e < n; e++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const flags = dv.getUint16(p + 8, true);
      const nameBytes = u8.subarray(p + 46, p + 46 + nlen);
      const name = new TextDecoder(flags & 0x800 ? 'utf-8' : 'utf-8').decode(nameBytes);
      const lnlen = dv.getUint16(off + 26, true), lxlen = dv.getUint16(off + 28, true);
      const start = off + 30 + lnlen + lxlen;
      const raw = u8.subarray(start, start + csize);
      out.push({ name, get: async () => method === 0 ? raw : method === 8 ? inflate(raw) : null });
      p += 46 + nlen + xlen + clen;
    }
    return out;
  }
  async function docxText(buf) {
    const files = await unzip(buf);
    const f = files.find(x => x.name === 'word/document.xml');
    if (!f) throw new Error('Hittar ingen text i Word-filen');
    const xml = new TextDecoder().decode(await f.get());
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const paras = [...doc.getElementsByTagNameNS(W, 'p')].map(p => {
      let s = '';
      p.querySelectorAll('*').forEach(n => { if (n.namespaceURI !== W) return; if (n.localName === 't') s += n.textContent; else if (n.localName === 'tab') s += ' '; else if (n.localName === 'br') s += '\n'; });
      return s;
    });
    return paras.join('\n');
  }
  async function readFiles(fileList) {
    const out = [];
    for (const f of fileList) {
      const name = f.name, low = name.toLowerCase();
      try {
        if (low.endsWith('.zip')) {
          for (const e of await unzip(await f.arrayBuffer())) {
            const el = e.name.toLowerCase(); const base = e.name.split('/').pop();
            if (!base || el.startsWith('__macosx')) continue;
            if (el.endsWith('.docx')) out.push({ file: base, text: await docxText((await e.get()).slice().buffer) });
            else if (el.endsWith('.txt') || el.endsWith('.md')) out.push({ file: base, text: new TextDecoder().decode(await e.get()) });
            else out.push({ file: base, skipped: true });
          }
        } else if (low.endsWith('.docx')) out.push({ file: name, text: await docxText(await f.arrayBuffer()) });
        else if (low.endsWith('.txt') || low.endsWith('.md')) out.push({ file: name, text: await f.text() });
        else out.push({ file: name, skipped: true });
      } catch (e) { out.push({ file: name, error: String(e.message || e) }); }
    }
    return out;
  }

  // ---------- Matchning mot eleverna ----------
  function matchSubs(subs, k) {
    if (!k) return;
    const need = subs.filter(s => !s.sid && s.name);
    if (window.Resultat && window.Resultat.match && need.length) {
      const m = window.Resultat.match(need.map(s => ({ name: s.name, email: s.email || '' })), k);
      need.forEach((s, i) => { if (m[i].sid) { s.sid = m[i].sid; s.how = m[i].how; } });
    }
  }
  // Word-filer: elevens namn i filnamnet, eller "my name is …" i texten
  function guessFromFile(sub, k) {
    if (!k) return;
    const fn = sub.file.replace(/\.(docx|txt|md)$/i, '').toLowerCase();
    const hits = k.students.filter(s => [s.fullName, s.name].filter(Boolean).some(n => n.length > 2 && fn.includes(n.toLowerCase())));
    const full = hits.filter(s => s.fullName && fn.includes(s.fullName.toLowerCase()));
    const pick = full.length === 1 ? full[0] : hits.length === 1 ? hits[0] : null;
    if (pick) { sub.sid = pick.id; sub.how = 'filnamn'; sub.name = pick.fullName || pick.name; return; }
    const m = /my name is\s+([A-Za-zÅÄÖåäö]+)(?:\s+([A-Za-zÅÄÖåäö]+))?/i.exec(sub.raw || '');
    if (m) { sub.name = m[1] + (m[2] && /^[A-ZÅÄÖ]/.test(m[2]) ? ' ' + m[2] : ''); matchSubs([sub], k); if (sub.sid) sub.how = 'texten'; }
  }

  // ---------- Städning: uppgiftens frågor och radbrytningar ----------
  // Jämförelsenyckel för en rad: små bokstäver, utan inledande frågenummer ("10. " = "1. ")
  const norm = l => l.toLowerCase().replace(/[…]/g, '...').replace(/\.{3,}/g, '...').replace(/\s+/g, ' ').trim().replace(/^\d{1,2}\.\s*/, '');
  // Hur många tecken av originalraden som motsvarar en normaliserad början
  const cutAt = (line, pre) => { for (let i = 1; i <= line.length; i++) if (norm(line.slice(0, i)) === pre) return i; return -1; };
  function cleanAll(t) {
    const subs = t.subs;
    const instrText = norm(String(t.instruction || '').replace(/\n/g, ' '));
    const instrLines = new Set(String(t.instruction || '').split(/\n/).map(norm).filter(x => x.length > 2));
    // Rader som finns i flera elevers inlämningar från samma inläsning (eller i uppgiftsbeskrivningen) är uppgiftens text
    const batches = new Map();
    subs.forEach(s => { const b = s.batch || 'x'; if (!batches.has(b)) batches.set(b, { n: 0, cnt: new Map() }); const bb = batches.get(b); bb.n++; new Set((s.rawLines || []).map(norm).filter(Boolean)).forEach(l => bb.cnt.set(l, (bb.cnt.get(l) || 0) + 1)); });
    const tplSet = new Set();
    batches.forEach(bb => { const minN = Math.max(2, Math.ceil(bb.n * 0.3)); bb.cnt.forEach((c, l) => { if (c >= minN && l.length >= 8) tplSet.add(l); }); });
    const isTpl = l => l.length > 2 && (tplSet.has(l) || instrLines.has(l) || (l.length >= 15 && instrText.includes(l)));
    const tplList = [...new Set([...tplSet, ...instrLines])].filter(l => l.length >= 8).sort((a, b) => b.length - a.length);
    const maxLen = Math.max(40, ...subs.flatMap(s => (s.rawLines || []).map(l => l.length)));
    // Frågor numreras i den ordning de först dyker upp
    const qByKey = new Map((t.questions || []).map(q => [q.key, q]));
    // Frågor ur uppgiftsbeskrivningen (numrerade rader), så att halva frågor kan kännas igen
    const instrQs = [];
    String(t.instruction || '').split(/\n/).filter(l => l.trim()).forEach(l => { if (/^\s*\d{1,2}\.\s/.test(l) || !instrQs.length) instrQs.push({ first: l.trim(), text: l.trim() }); else instrQs[instrQs.length - 1].text += ' ' + l.trim(); });
    const full = q => norm(q.text).replace(/\.{3,}$/, '');
    const qList = [];
    // En fråga känns igen på sin första rad (svaret kan ha skrivits in mitt i frågan)
    const qFor = (text, first) => {
      let key = norm(first || text);
      if (!qByKey.has(key) && key.length >= 20) { const k2 = [...qByKey.keys()].find(k => k.length >= 20 && (k.startsWith(key) || key.startsWith(k))); if (k2) key = k2; }
      if (!qByKey.has(key)) {
        // en bit av en fråga vi redan känner till (t.ex. fortsättningen på en fråga som eleven ändrat i)
        const nt = norm(text).replace(/\.{3,}$/, '');
        const hit = [...qByKey.values()].find(q => nt.length >= 15 && full(q).includes(nt));
        if (hit) key = hit.key;
        else { const iq = nt.length >= 15 && instrQs.find(x => norm(x.text).includes(nt)); if (iq) { key = norm(iq.first); if (!qByKey.has(key)) { qByKey.set(key, { key, text: iq.text }); } } }
      }
      let q = qByKey.get(key);
      if (!q) { q = { key, text: text.trim() }; qByKey.set(key, q); }
      else if (text.trim().length > q.text.length) q.text = text.trim();
      if (!qList.includes(q)) qList.push(q);
      return q;
    };
    subs.forEach(s => {
      const out = []; let qbuf = null, qfirst = ''; let para = '';
      const flushPara = () => { if (para.trim()) out.push({ type: 'text', text: para.trim() }); para = ''; };
      const flushQ = () => { if (qbuf) { out.push({ type: 'q', q: qFor(qbuf, qfirst) }); qbuf = null; } };
      (s.rawLines || []).forEach(rawL => {
        const line = rawL.replace(/\s+$/, '');
        if (/^\s*\d{1,3}\s*$/.test(line)) return;   // ensamt sidnummer från PDF:en
        const n = norm(line);
        if (!n) { flushQ(); flushPara(); return; }
        let tplPart = null, rest = null;
        if (isTpl(n)) tplPart = line;
        else { const pre = tplList.find(tl => n.startsWith(tl) && n.length > tl.length + 1); if (pre) { const c = cutAt(line, pre); if (c > 0) { tplPart = line.slice(0, c); rest = line.slice(c).trim(); } } }
        if (tplPart !== null) {
          flushPara();
          const startsQ = /^\s*\d+\.\s/.test(tplPart);
          if (qbuf && startsQ) flushQ();
          if (!qbuf) qfirst = tplPart.trim();
          qbuf = qbuf ? qbuf + ' ' + tplPart.trim() : tplPart.trim();
          if (rest) { flushQ(); para = rest; if (line.length < maxLen * 0.75) flushPara(); }
          return;
        }
        flushQ();
        para = para ? (para.endsWith('-') ? para.slice(0, -1) + line.trim() : para + ' ' + line.trim()) : line.trim();
        if (line.length < maxLen * 0.75) flushPara();   // kort rad = slut på stycket (PDF-radbrytning)
      });
      flushQ(); flushPara();
      s.blocks = out;
      s.studentWords = out.filter(b => b.type === 'text').reduce((n, b) => n + (b.text.match(/[A-Za-zÅÄÖåäö']+/g) || []).length, 0);
    });
    // Frågor som bara är rubriker (t.ex. uppgiftens titel) blir också "frågor" – det är bara uppgiftens text
    t.questions = qList.map((q, i) => ({ id: 'Q' + (i + 1), key: q.key, text: q.text }));
    const idOf = new Map(t.questions.map(q => [q.key, q.id]));
    subs.forEach(s => s.blocks.forEach(b => { if (b.type === 'q') { b.qid = idOf.get(b.q.key); delete b.q; } }));
  }
  function assignCodes(t) {
    // Koder som redan har ett svar får aldrig gå till en ny text – då skulle svaret hamna hos fel elev
    const used = new Set([...t.subs.map(s => s.code).filter(Boolean), ...Object.keys((t.reply && t.reply.items) || {})]);
    let n = 1;
    t.subs.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', 'sv')).forEach(s => {
      if (s.code) return;
      while (used.has('T' + String(n).padStart(2, '0'))) n++;
      s.code = 'T' + String(n).padStart(2, '0'); used.add(s.code);
    });
  }
  function addSubs(t, subs) {
    const k = klassOf(t);
    const batch = B().uid();
    subs.forEach(s => { s.batch = s.batch || batch; s.id = s.id || B().uid(); s.rawLines = s.lines || String(s.raw || '').replace(/\r/g, '').split('\n'); delete s.lines; s.raw = s.raw || s.rawLines.join('\n'); });
    const named = subs.filter(s => !s.file); matchSubs(named, k);
    subs.filter(s => s.file).forEach(s => guessFromFile(s, k));
    // Samma elev igen → ersätt den gamla texten, men behåll koden (svaret hör till koden) och id:t (anonymiseringsvalen)
    subs.forEach(s => {
      if (!s.sid) return;
      const old = t.subs.find(o => o.sid === s.sid);
      if (!old) return;
      s.code = old.code; s.id = old.id;
      const it = t.reply && t.reply.items && t.reply.items[old.code];
      if (it && String(old.raw || '').trim() !== String(s.raw || '').trim()) it.stale = true;
      t.subs = t.subs.filter(o => o.sid !== s.sid);
    });
    t.subs.push(...subs);
    cleanAll(t); assignCodes(t); persist(t);
  }

  // ---------- Anonymisering ----------
  const AMBIG = new Set(['will', 'may', 'max', 'mark', 'rose', 'bill', 'art', 'ben', 'joy', 'faith', 'hope', 'grace', 'summer', 'august', 'june', 'april', 'sky', 'storm', 'river', 'jack', 'pat', 'sue', 'dawn', 'eve', 'ray', 'rob', 'tom', 'nick', 'bob', 'jo', 'al', 'ed', 'en', 'ella', 'sam', 'love', 'liv', 'nova', 'elle', 'are', 'stig', 'bo', 'ali', 'man', 'per', 'tor', 'ida', 'ina', 'sol', 'isa']);
  const SV_NAMES = ('alice olivia astrid maja vera ebba wilma alma saga elsa ella freja signe agnes selma lilly klara stella ellen alva elvira tyra nora ines leah ester ebba juni lea iris hedda sofia emma molly linnea ida julia elin moa tilda matilda felicia hanna nellie edith livia minna ronja svea sanna saga emilia isabelle amanda thea tove elvira lova majken greta lykke märta sigrid stina tuva ylva vilda filippa frida ella josefin jenny malin anna maria sara lisa karin eva lena kristina emelie amelia ' +
    'noah william hugo lucas liam oliver elias adam alexander leo vincent nils isak arvid theo ludvig charlie olle frans edvin viggo axel filip harry malte loke sixten melvin elton alfred gustav otto melker wilhelm jack love albin emil oscar anton mohammed ali omar ibrahim viktor sebastian jacob jakob gabriel erik johan karl anders lars per mikael daniel fredrik simon samuel david isac kevin hampus linus rasmus jonathan jonte jesper casper melvin noel colin wille elliot milo benjamin hannes valter kian dante sigge tage bruno harald henry ivar jon kasper leon max mio neo nicolas sam svante tim tobias vidar atle dogge zlatan kalle pelle olle nisse lasse janne micke stefan peter thomas martin andreas robert patrik niklas jens mattias magnus jonas petra linda helena sofie josefine louise elina celine alicia nathalie nelly tindra wilmer ture lowe cleo').split(/\s+/);
  const SV_SET = new Set(SV_NAMES);
  const CAP_OK = new Set(['i', 'english', 'swedish', 'sweden', 'swede', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'christmas', 'easter', 'hello', 'hi', 'dear', 'mr', 'mrs', 'ms', 'ok', 'okay', 'tv', 'youtube', 'instagram', 'snapchat', 'tiktok', 'netflix', 'google', 'minecraft', 'fortnite', 'roblox', 'america', 'usa', 'uk', 'england', 'europe', 'god', 'internet']);
  const CUE = /(?:\bmy name is|\bmy name's|\bi am called|\bi'm called|\bcalled|\bnamed|\bhis name is|\bher name is|\bname is)\s+$/i;
  // Känsliga ämnen – tål vanliga felstavningar (divoreced, dislexia, diagnoz …)
  const SENS = /\b(d[iy]s+l[ae]?[xk]\w*|dyslex\w*|adhd|add|autis\w*|asperg\w*|diagno\w*|depres\w*|anx\w*|ångest|panic attacks?|medicin\w*|medicat\w*|therap\w*|terap\w*|psych\w*|psyk\w*|bup|cancer|diabet\w*|epile\w*|died|dead|death|passed away|funeral|begravning|di[vw][oa]r\w*|devorc\w*|skilda|skilsmässa|separated|social services|socialtj\w*|abus\w*|bullied|bullying|mobba\w*|self[- ]?harm|hospital|sjukhus)\b/i;
  const TOKEN = /\[[^\]]+\]|[A-Za-zÅÄÖåäöÉéÜüØøÆæ][A-Za-zÅÄÖåäöÉéÜüØøÆæ'’-]*/g;
  function nameIndex(t) {
    const k = klassOf(t); const roster = new Map();
    const add = (n, sid) => { const l = String(n || '').toLowerCase().trim(); if (l.length >= 2) roster.set(l, sid); };
    B().S.classes.forEach(kk => {
      kk.students.forEach(s => { [s.name, s.fullName].filter(Boolean).forEach(n => n.split(/\s+/).forEach(w => add(w.replace(/\W+$/, ''), s.id))); });
      if (kk === k || !k) Object.keys(kk.aliases || {}).forEach(a => a.split(/\s+/).forEach(w => add(w, kk.aliases[a])));
    });
    t.subs.forEach(s => (s.name || '').split(/\s+/).forEach(w => add(w, s.sid)));
    return roster;
  }
  // Delar texten i bitar: vanlig text, ersatta namn (auto), flaggade ord, e-post/länkar
  function analyze(t, text, roster) {
    const A = t.anon;
    text = text.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').replace(/\bhttps?:\/\/\S+/g, '[link]').replace(/\b\d[\d -]{7,}\d\b/g, '[number]');
    const segs = []; let last = 0, m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(text))) {
      const w = m[0];
      if (w.startsWith('[')) continue;
      const base = w.replace(/['’]s$/i, '').replace(/['’-]+$/, '');
      const low = base.toLowerCase();
      const before = text.slice(Math.max(0, m.index - 30), m.index);
      const sentStart = /(^|[.!?]\s+|\n\s*)$/.test(text.slice(0, m.index));
      const cap = /^[A-ZÅÄÖÉÜØÆ]/.test(base);
      let kind = null, repl = null;
      if (A.keep[low]) kind = 'kept';
      else if (A.replace[low]) { kind = 'rep'; repl = A.replace[low]; }
      else if (cfgB().always[low]) { kind = 'rep'; repl = cfgB().always[low]; }
      else if (roster.has(low) && (!AMBIG.has(low) || cap)) { kind = 'auto'; repl = '[Name]'; }
      else if (CUE.test(before) && low.length > 1 && !['a', 'an', 'the', 'not', 'is'].includes(low)) { kind = 'auto'; repl = '[Name]'; }
      else if (cap && /\b(brother|sister|cousin|friend|friends|mom|mum|dad|uncle|aunt|grandpa|grandma|boyfriend|girlfriend|named|called)\s+$/i.test(before) && !CAP_OK.has(low)) { kind = 'auto'; repl = '[Name]'; }
      else if (SV_SET.has(low) && (cap || /\b(i am|i'm|and|brother|sister|friend|friends|with|mom|dad|named)\s+$/i.test(before)) && (!AMBIG.has(low) || cap)) { kind = 'auto'; repl = '[Name]'; }
      else if (cap && !sentStart && !CAP_OK.has(low) && base.length > 1 && base !== base.toUpperCase()) kind = 'flag';
      if (!kind) continue;
      if (m.index > last) segs.push({ t: text.slice(last, m.index) });
      segs.push({ t: w, low, kind, repl, poss: w.length > base.length ? w.slice(base.length) : '' });
      last = m.index + w.length;
    }
    if (last < text.length) segs.push({ t: text.slice(last) });
    return segs;
  }
  const outOf = segs => segs.map(s => s.kind === 'auto' || s.kind === 'rep' ? s.repl + (s.poss || '') : s.t).join('').replace(/\[Name\](\s+\[Name\])+/g, '[Name]');
  function sentences(text) { return text.split(/(?<=[.!?])\s+/); }
  const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  // Elevens text, färdig för paketet, plus underlag för förhandsvisningen
  function anonSub(t, s, roster) {
    const parts = [];
    let nFlag = 0, nAuto = 0, nSens = 0;
    (s.blocks || []).forEach(b => {
      if (b.type === 'q') { parts.push({ q: b.qid }); return; }
      const sents = sentences(b.text).map(se => {
        const h = s.id + ':' + hash(se);
        const sens = SENS.test(se);
        const drop = sens ? !t.anon.sentKeep[h] : !!t.anon.sentDrop[h];
        if (sens) nSens++;
        const segs = analyze(t, se, roster);
        segs.forEach(g => { if (g.kind === 'flag') nFlag++; if (g.kind === 'auto' || g.kind === 'rep') nAuto++; });
        return { h, sens, drop, segs };
      });
      parts.push({ sents });
    });
    const text = parts.map(p => p.q ? `⟦${p.q}⟧` : p.sents.map(x => x.drop ? '[removed by teacher]' : outOf(x.segs)).join(' ')).join('\n').replace(/(⟦Q\d+⟧)\n(?=⟦)/g, '$1 ');
    return { parts, text, nFlag, nAuto, nSens };
  }

  // ---------- Paket ----------
  function stageText(t) { const s = STAGES.find(x => x[0] === t.stage); return s ? s[1] : t.stage; }
  function orderLines(t) {
    const o = t.order, L = [];
    if (o.grade) L.push('- **Betyg** F–A och **nivå** 1–10 (F nedre = 1 … A övre = 10), bedömt för årskursen och terminen ovan, med en kort motivering: varför inte högre, varför inte lägre.');
    if (o.studentFb && o.studentFb !== 'ingen' && !(o.areasOnly && areaIdsOf(t).length)) {
      const tp = TEMPLATES[o.studentFb] || TEMPLATES.kort;
      const ns = o.studentFb === 'egen' ? o.strengths : tp.strengths, ni = o.studentFb === 'egen' ? o.improve : tp.improve;
      let d = tp.byArea ? `för vart och ett av områdena ${AREAS.join(', ')}: ${ns} styrka och ${ni} att utveckla` : `${ns} styrkor och ${ni} ${ni === 1 ? 'sak' : 'saker'} att utveckla`;
      if (tp.focusOnly) d += ` – bara inom fokus: ${t.focus || '(se fokus)'}`;
      L.push(`- **Elevfeedback** på ${o.studentLang || 'engelska'}, riktad direkt till eleven ("you"), enkel och personlig (inte AI-ton): ${d}.${o.quotes ? ' Citera kort ur elevens text.' : ''}${o.example ? ' Avsluta med *Next step*: en mening ur elevens text och en förbättrad version.' : ''}`);
    }
    if (o.grade) L.push('- **Färdighet åk 9:** samma text placerad på åk 9-skalan (1–10, utan glidande skala) – för att kunna följa utvecklingen över åren.');
    L.push('- **Områden:** 0–3 per område (0 = under E, 1 = E, 2 = C, 3 = A), bara på raden *Områden*.');
    if (o.teacher) L.push('- **Lärarkommentar** på svenska, löptext utan siffror: vad eleven behöver, var bedömningen är osäker, och om något i texten bör lyftas med eleven.');
    if (o.grade) L.push(unfOn(t) ? UNF_ORDER : '- **Texterna ska ses som färdiga:** det som saknas (delar som uppgiften kräver, ett slut) räknas in i bedömningen.');
    if (o.klass) L.push('- **Klassanalys** efter sista paketet: fördelning av betyg, vanligaste utvecklingsområden och styrkor per område, 3–5 anonymiserade exempelmeningar att använda i genomgångar, och förslag på nästa lektionsfokus.' + (unfOn(t) ? ' Räkna prognoserna för de ofärdiga texterna för sig – blanda inte in dem i betygsfördelningen.' : ''));
    return L.join('\n');
  }
  // ---------- Misstänkt AI-text ----------
  // Claude flaggar bara och motiverar – läraren avgör. Förval i granskningen: räkna hela texten (eleven har skrivit den).
  const AI_DEC = [['hela', 'Räkna hela texten'], ['utan', 'Räkna utan misstänkt del'], ['avvakta', 'Avvakta – skriv inget till elevfilen']];
  const aiFlag = it => it && it.ai && /^(delvis|hela)/.test(it.ai.flag || '') ? it.ai.flag : '';
  const aiDec = it => (aiFlag(it) && it.aiDec) || 'hela';
  function eff(it) {
    const o = { grade: it.grade, level: it.level, skill: it.skill, hold: false };
    if (!aiFlag(it)) return o;
    const d = aiDec(it), a = it.ai.alt;
    if (d === 'utan' && a && !a.none) { if (a.grade) o.grade = a.grade; if (a.level != null) o.level = a.level; if (a.skill != null) o.skill = a.skill; }
    if (d === 'utan' && a && a.none) o.hold = true;
    if (d === 'avvakta') o.hold = true;
    return o;
  }
  function aiBlock(summ) {
    return `**Om AI-skrivna texter:** Eleverna får inte använda AI för att skriva. Flagga om du misstänker att hela eller delar av en text är skriven med AI – men bara utifrån tecken i texten: en nivå som inte stämmer med årskursen eller med elevens tidigare betyg och tidigare texter (står vid texten när de finns), ett plötsligt stilbyte eller en felfri del mitt i en text med många fel, allmänt och opersonligt innehåll, typiska AI-formuleringar. En duktig elev är inte misstänkt bara för att texten är bra. Det är läraren som avgör.
- Skriv \`AI: nej\`, \`AI: delvis\` eller \`AI: hela\` i huvudet på varje text, och vid delvis eller hela även \`AI-säkerhet: låg | medel | hög\`.${summ ? `
- Vid **delvis**: bedöm som vanligt som om eleven har skrivit allt, och lägg till raden \`Utan misstänkt del: Betyg D; Nivå 5; Färdighet åk 9: 3\` – bedömningen av resten av texten. Är det för lite kvar: \`Utan misstänkt del: för lite text\`.
- Vid **hela**: bedöm som om eleven har skrivit texten.` : ''}
- Vid delvis eller hela: skriv sektionen \`--- AI-misstanke ---\` på svenska – citera de misstänkta delarna och motivera kort.
- Nämn aldrig AI i feedbacken till eleven.
`;
  }
  const AI_FMT = `AI: nej | delvis | hela
AI-säkerhet: låg | medel | hög   (bara vid delvis eller hela)`;
  // Betygsfälten i elevfilerna (bara bokstaven följer med i paketet). Läses in i bakgrunden när paketet visas.
  const GRADE_PROPS = [['tidigare betyg', 'Tidigare betyg'], ['prognosbetyg', 'Prognosbetyg']];
  const gradeCache = {};   // sid -> { 'tidigare betyg': 'B', … }
  let gradeLoading = false;
  async function loadGrades(t) {
    const v = V(), R = window.Resultat;
    if (!v || !v.ok() || !R || !R.getProp || gradeLoading) return false;
    const todo = t.subs.filter(s => s.sid && !s.skip && !gradeCache[s.sid] && v.linkOf(s.sid));
    if (!todo.length) return false;
    gradeLoading = true;
    for (const s of todo) {
      const o = {};
      try {
        const txt = await v.readText(v.linkOf(s.sid));
        GRADE_PROPS.forEach(([key]) => { const x = String(R.getProp(txt, key) ?? '').trim().toUpperCase(); const m = /^([A-F])([+-])?$/.exec(x); if (m) o[key] = m[0]; });
      } catch (e) { /* filen gick inte att läsa – hoppa över */ }
      gradeCache[s.sid] = o;
    }
    gradeLoading = false;
    return true;
  }
  const gradesOf = sid => { const o = gradeCache[sid]; return o ? GRADE_PROPS.filter(([k2]) => o[k2]).map(([k2, l]) => `${l}: ${o[k2]}`) : []; };
  // Elevens tidigare bedömda texter (bara siffror, uppgift och termin – inga namn)
  function priorOf(t, sid) {
    if (!sid) return '';
    const out = tasks.filter(x => x !== t && !isForm(x) && x.reply && x.reply.items).map(x => {
      const sub = x.subs.find(y => y.sid === sid && !y.skip), it = sub && x.reply.items[sub.code];
      if (!it || it.level == null) return null;
      const e = eff(it), lbl = (STAGES.find(z => z[0] === x.stage) || [, x.stage || ''])[1];
      return { at: (x.reply && x.reply.at) || x.created || '', txt: `${isProg(x, it) ? 'Prognos (ofärdig text): nivå' : 'Nivå'} ${e.level}${e.skill != null ? `, Färdighet åk 9: ${e.skill}` : ''} (${x.name || 'uppgift'}${lbl ? ', ' + lbl : ''}${aiFlag(it) ? ', flaggad för misstänkt AI' : ''})` };
    }).filter(Boolean).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 2);
    const g = gradesOf(sid);
    return (g.length ? ` · ${g.join(', ')}` : '') + (out.length ? ` · Tidigare texter: ${out.map(o => o.txt).join('; ')}` : '');
  }
  // ---------- Ofärdiga texter: prognos + språknivå ----------
  // Bara när läraren har valt det. Annars ses alla texter som färdiga.
  const unfOn = t => !isForm(t) && !!(t.order && t.order.grade && t.order.unfinished);
  const isProg = (t, it) => unfOn(t) && it && it.done === 'nej';
  const UNF_ORDER = `- **Texterna kan vara ofärdiga.** Avgör för varje text om den är färdig och skriv \`Färdig: ja\` eller \`Färdig: nej\`. Ofärdig = delar som uppgiften kräver saknas, texten har inget slut eller tar slut mitt i.
  - **Färdig text:** bedöm som vanligt.
  - **Ofärdig text:** *Betyg*, *Nivå* och *Färdighet åk 9* blir en **prognos** – vad arbetet pekar mot om eleven gör klart texten på samma sätt. Sänk inte för det som saknas. Skriv också raden \`Språknivå: Betyg C; Nivå 6\` – bara språket i det som finns: meningsbyggnad, ordförråd, variation och korrekthet, utan hänsyn till uppgiftens krav.
  - *Säkerhet* ska spegla hur mycket text det finns. På raden *Områden* bedömer du *Sentences & grammar* och *Words & spelling*; skriv \`-\` för *Content & task* och *Structure & flow* om de inte går att bedöma.
  - Är texten för kort för att säga något (ungefär under 40 ord): skriv \`Prognos: för lite text\` och inget betyg.
  - Börja *Motiveringen* med vad som finns och vad som saknas, och vad prognosen bygger på.
  - **Elevfeedbacken påverkas inte:** styrkor och förbättringar som vanligt, utifrån det som finns. Prognosen är bara till läraren.`;
  const FORMAT_UNF = `Färdig: ja | nej
Språknivå: Betyg C; Nivå 6   (bara vid Färdig: nej)
Prognos: för lite text   (bara om texten är för kort)`;
  const fieldProg = t => { const f = fieldOf(t); return /^Text\s*[–-]\s*/.test(f) ? f.replace(/^Text\s*[–-]\s*/, 'Text – prognos – ') : 'Prognos – ' + f; };
  const PROG_PROFILE = ['sentences', 'words'];   // bara språket går att bedöma i en ofärdig text
  const FORMAT = `=== T01 ===
Betyg: C
Nivå: 6
Färdighet åk 9: 4
Säkerhet: hög | medel | låg
${AI_FMT}
Utan misstänkt del: Betyg D; Nivå 5; Färdighet åk 9: 3   (bara vid AI: delvis)
Områden: Content & task 2; Structure & flow 2; Sentences & grammar 1; Words & spelling 2
Elevtext: (bara om något är oklart – t.ex. var eleven skrivit mellan frågorna)
--- Motivering ---
…
--- Elevfeedback ---
…
--- Lärarkommentar ---
…
--- AI-misstanke ---   (bara vid delvis eller hela)
…
(=== KLASS === sist, om klassanalys är beställd)`;
  // Paket för formativ feedback – ett eller flera fokusområden
  function formPkgHead(t, i, n, qs) {
    const f = fbOf(t), A = areasOf(t), parts = partsOf(t);
    const pdf = t.subs.some(s => s.source === 'trelson' && !s.skip);
    return `### UPPDRAG – formativ feedback: ${A.map(a => a.name).join(' + ')}${n > 1 ? ` (paket ${i + 1} av ${n})` : ''}
Det här är **formativ feedback under pågående arbete – inget betyg**. Klassen har arbetat med fokusområdena nedan. Feedbacken ska visa vad eleven gör bra och vad hen kan göra bättre – med **samma begrepp och samma enkla språk som i genomgången**, så att det blir enhetligt och eleven känner igen det.

**Årskurs:** ${stageText(t)}
**Uppgift:** ${t.name || '–'}${t.textType ? `\n**Texttyp:** ${t.textType}` : ''}
**Uppgiftsbeskrivning:**
${t.instruction ? t.instruction.trim() : '(ingen angiven)'}
${t.focus ? `\n**Extra fokus:** ${t.focus}\n` : ''}${qs.length ? `\n**Uppgiftens frågor/rubriker** (står kvar i elevernas dokument och är markerade som ⟦Q1⟧ osv. – det är inte elevens text):\n${qs.map(q => `${q.id}: ${q.text}`).join('\n')}\n` : ''}
## Fokusområden
${A.map(a => areaBlock(t, a)).join('\n')}
**Gör så här för varje text:**
- Skriv till eleven på **enkel engelska** ("you"), kort och personligt – inte AI-ton.
- En del per fokusområde, med områdets namn i **fetstil** som rubrik, i den här ordningen: ${A.map(a => a.name).join(', ')}.
- Avsluta med **Next step:** en eller två konkreta saker eleven ska göra när hen förbättrar texten.${f.praise ? '\n- Börja med **en kort positiv mening** om något i texten som fungerar.' : ''}
${parts.length ? '- Skriv raden **Status** med delarna 0–2.\n' : ''}${f.teacher ? '- **Lärarkommentar** på svenska, 1–3 meningar: vilka mönster eleven har och vad hen behöver träna.\n' : ''}${f.klass ? '- **Klassanalys** efter sista paketet: vad klassen klarar och behöver öva mer på inom varje fokusområde, 2–5 anonymiserade exempel att visa på tavlan, och förslag på nästa lektionsfokus.\n' : ''}
**Om texterna:** namn är ersatta med [Name], och läraren kan ha ersatt eller tagit bort annat ([Place], [removed by teacher]). ${pdf ? '**Obs: några texter kommer från en PDF, och där kan radbrytningar och stycken vara rekonstruerade** – var försiktig med att kommentera styckeindelning i dem.' : 'Styckeindelningen kommer från elevernas egna dokument.'}${n > 1 && i < n - 1 ? ' Fler paket kommer – vänta med klassanalysen till sista paketet.' : ''}

${aiBlock(false)}
**Svara exakt i det här formatet, ett block per text:**
=== T01 ===
${parts.length ? `Status: ${statusExample(t)}\n` : ''}${AI_FMT}${f.praise ? '\n--- Positivt ---\nYou …' : ''}
--- Feedback ---
${feedbackExample(t)}

**Next step:** …${f.teacher ? '\n--- Lärarkommentar ---\n…' : ''}
--- AI-misstanke ---   (bara vid delvis eller hela)
${f.klass ? '(=== KLASS === sist)' : ''}

### TEXTER
`;
  }
  // Tillägg i det summativa paketet när fokusområden är valda
  function sumAreaSection(t) {
    const A = areasOf(t);
    if (!A.length) return '';
    return `\n## Fokusområden – det klassen har arbetat med
Använd samma begrepp som i genomgången, både i motiveringen och i feedbacken till eleven.

${A.map(a => areaBlock(t, a)).join('\n')}`;
  }
  function sumAreaOrder(t) {
    const A = areasOf(t), o = t.order;
    if (!A.length) return [];
    const L = [];
    if (partsOf(t).length) L.push('- **Status:** delarna i fokusområdena 0–2 (0 = saknas eller fungerar inte, 1 = delvis, 2 = fungerar) på raden *Status*.');
    L.push(`- I **motiveringen**: avsluta med en kort beskrivning per fokusområde (${A.map(a => a.name).join(', ')}) av vilken nivå eleven visar där och varför – beskrivande, inte tips.`);
    if (o.studentFb !== 'ingen') L.push(o.areasOnly
      ? `- **Elevfeedbacken handlar bara om fokusområdena** (ersätter den allmänna feedbacken ovan): en del per område med områdets namn i **fetstil** som rubrik, enligt anvisningarna under varje område, och sist **Next step:** en eller två konkreta saker att göra.`
      : `- **Efter den allmänna feedbacken**: en del per fokusområde med områdets namn i **fetstil** som rubrik, enligt anvisningarna under varje område – så att eleven alltid får något specifikt att förbättra.`);
    return L;
  }
  // Välj fokusområden (samma i båda lägena) + skapa egna
  function areaPicker(t) {
    const { esc } = B();
    const sel = areaIdsOf(t), f = fbOf(t), na = st.newArea;
    const row = id => { const a = areaOf(id); return `<label class="check area-pick" title="${esc(a.desc || '')}"><input type="checkbox" data-bedarea="${id}" ${sel.includes(id) ? 'checked' : ''}> <b>${esc(a.name)}</b>${a.level ? ` <span class="small muted">${esc(a.level)}</span>` : ''}${a.custom ? ` <span class="tag">eget</span> <button type="button" class="linkbtn small" data-bed-areaedit="${id}">ändra</button> <button type="button" class="linkbtn small bad-text" data-bed-areadel="${id}">ta bort</button>` : ''}</label>`; };
    return `<div class="area-box">
        <h4>Fokusområden</h4>
        <p class="small muted">Det ni har arbetat med. Claude får genomgången och använder samma begrepp, så att eleven känner igen det.${isForm(t) ? '' : ' Med betyg: nivån inom varje område beskrivs i motiveringen, och eleven får specifik feedback inom områdena.'}</p>
        <div class="bed-order area-list">${allAreaIds().map(row).join('')}</div>
        ${na ? `<div class="area-new">
          <h4>${na.id ? 'Ändra fokusområde' : 'Nytt fokusområde'}</h4>
          <div class="row gap wrap"><label class="field grow">Namn <input id="bed-na-name" value="${esc(na.name || '')}" placeholder="t.ex. Argumentation – för och emot"></label>
            <label class="field">Nivå <input id="bed-na-level" value="${esc(na.level || '')}" placeholder="t.ex. Åk 8"></label>
            <label class="field">Kortnamn <input id="bed-na-short" value="${esc(na.short || '')}" placeholder="t.ex. Arg" title="Används i egenskaperna i Obsidian, t.ex. Arg reasons"></label></div>
          <label class="field">Genomgången – vad ni gick igenom, begrepp, exempel och regler <textarea id="bed-na-theory" rows="7" placeholder="Klistra in genomgången eller materialet …">${esc(na.theory || '')}</textarea></label>
          <label class="field">Vad eleverna skulle göra eller tänka på (valfritt) <textarea id="bed-na-todo" rows="2">${esc(na.todo || '')}</textarea></label>
          <label class="field">Delar att bedöma 0–2, en per rad (valfritt) <textarea id="bed-na-parts" rows="4" placeholder="t.ex.&#10;Clear opinion&#10;Reasons with examples&#10;Counterargument">${esc((na.parts || []).join('\n'))}</textarea></label>
          <div class="row gap"><button type="button" class="btn primary" data-bed="areasave">Spara området</button><button type="button" class="btn ghost" data-bed="areacancel">Avbryt</button></div>
        </div>` : '<button type="button" class="btn small-btn" data-bed="areanew">+ Nytt fokusområde</button>'}
        ${sel.includes('checklist') ? `<div class="area-sub"><b class="small">Writing checklist</b>
          <div class="bed-order bed-codes">${CHECKLIST.map(([c, name, desc]) => `<label class="check" title="${esc(desc)}"><input type="checkbox" data-bedfb="code:${c}" ${f.codes[c] ? 'checked' : ''}> <b>${c}</b> ${name}</label>`).join('')}</div>
          <div class="row gap wrap"><label class="field">Högst antal markeringar per text <input type="number" class="numin" min="1" max="20" data-bedfb="max" value="${f.max}"></label>
            <label class="check"><input type="checkbox" data-bedfb="hints" ${f.hints ? 'checked' : ''}> Kort tips efter koden</label></div></div>` : ''}
        ${sel.includes('paragraphs') && t.subs.some(x => x.source === 'trelson' && !x.skip) ? '<p class="small warn-text">Några texter kommer från en Trelson-PDF. Där kan styckeindelningen vara gissad – läs hellre in Word-filer när Paragraphs är valt.</p>' : ''}
      </div>`;
  }
  function saveArea() {
    const $v = id => (document.getElementById(id) || {}).value || '';
    const name = $v('bed-na-name').trim();
    if (!name) { B().toast('Ge området ett namn.'); return false; }
    const list = customAreas(), na = st.newArea || {};
    const o = { id: na.id || 'c' + B().uid(), name, level: $v('bed-na-level').trim(), short: $v('bed-na-short').trim(), theory: $v('bed-na-theory').trim(), todo: $v('bed-na-todo').trim(), parts: $v('bed-na-parts').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8) };
    const i = list.findIndex(x => x.id === o.id);
    if (i >= 0) list[i] = o; else list.push(o);
    B().save();
    st.newArea = null;
    return o.id;
  }
  function formHead(t, i, n, qs) {
    const f = fbOf(t);
    const codes = CHECKLIST.filter(c => f.codes[c[0]]);
    return `### UPPDRAG – formativ feedback med Writing checklist${n > 1 ? ` (paket ${i + 1} av ${n})` : ''}
Det här är **formativ feedback under pågående arbete – inget betyg**. Eleverna ska själva hitta och rätta felen. Ge aldrig det rätta svaret.

**Årskurs:** ${stageText(t)}
**Uppgift:** ${t.name || '–'}${t.textType ? `\n**Texttyp:** ${t.textType}` : ''}
**Uppgiftsbeskrivning:**
${t.instruction ? t.instruction.trim() : '(ingen angiven)'}
${t.focus ? `\n**Fokus just nu:** ${t.focus} – prioritera fel som hör till fokus.\n` : ''}${qs.length ? `\n**Uppgiftens frågor/rubriker** (står kvar i elevernas dokument och är markerade som ⟦Q1⟧ osv. – det är inte elevens text):\n${qs.map(q => `${q.id}: ${q.text}`).join('\n')}\n` : ''}
**Writing checklist – koderna eleverna känner till${codes.length < CHECKLIST.length ? ' (använd bara dessa)' : ''}:**
${codes.map(c => `- **${c[0]}** – ${c[2]}`).join('\n')}

**Gör så här för varje text:**
- Välj ut **högst ${f.max} markeringar**: det som är vanligast i texten eller stör läsaren mest. Upprepas samma fel: markera det en eller två gånger och skriv *(more in your text)* efter koden.
- Citera **hela meningen** (eller en tydlig del av en lång mening) **ordagrant som eleven skrev**, med stavfel, i kursiv. Sätt det som ska rättas i **fetstil** inuti citatet: *My sister **like** horses.* Saknas ett ord: fetstila orden på var sida om luckan. Komma mellan två huvudsatser (S): fetstila kommat och orden närmast. Ordföljd (WO): fetstila de ord som står i fel ordning.
- Citatet måste gå att söka fram i elevens dokument. Välj hellre meningar utan [Name] eller [Place].
- På raden under: **koden**${f.hints ? ', och efter ett tankstreck ett **kort tips** på enkel engelska (högst ca 8 ord) som pekar mot regeln – t.ex. *V – he/she/it* eller *SP – check: too or to?* – men aldrig den rättade formen' : ' – inget mer'}.
- Bara fel som hör till koderna ovan. Inga betyg, inga omdömen om innehållet.${f.praise ? '\n- Börja med **en kort positiv mening** till eleven (engelska, "you") om något i texten som fungerar.' : ''}
${f.teacher ? '- **Lärarkommentar** på svenska, 1–3 meningar: vilka mönster eleven har och vad hen behöver träna.\n' : ''}${f.klass ? '- **Klassanalys** efter sista paketet: vilka koder som är vanligast i klassen, 3–5 anonymiserade exempelmeningar att använda i en genomgång, och förslag på nästa lektionsfokus.\n' : ''}
**Om texterna:** namn är ersatta med [Name], och läraren kan ha ersatt eller tagit bort annat ([Place], [removed by teacher]). Radbrytningar kan vara rekonstruerade från PDF – kommentera inte styckeindelning.${n > 1 && i < n - 1 ? ' Fler paket kommer – vänta med klassanalysen till sista paketet.' : ''}

${aiBlock(false)}
**Svara exakt i det här formatet, ett block per text:**
=== T01 ===
${AI_FMT}${f.praise ? '\n--- Positivt ---\nYou …' : ''}
--- Feedback ---
1. *I **dont** like books.*
AP${f.hints ? ' – short form of do not' : ''}

2. *My sister **like** horses.*
V${f.hints ? ' – he/she/it' : ''}${f.teacher ? '\n--- Lärarkommentar ---\n…' : ''}
--- AI-misstanke ---   (bara vid delvis eller hela)
${f.klass ? '(=== KLASS === sist)' : ''}

### TEXTER
`;
  }
  function parHead(t, i, n, qs) {
    const f = fbOf(t);
    const pdf = t.subs.some(s => s.source === 'trelson' && !s.skip);
    return `### UPPDRAG – formativ feedback: Paragraphs (${LEVELS[f.level] || f.level})${n > 1 ? ` (paket ${i + 1} av ${n})` : ''}
Det här är **formativ feedback under pågående arbete – inget betyg**. Klassen har haft en genomgång om hur man skriver bra stycken och gjort övningar. Nu ska eleverna förbättra sina egna texter. Feedbacken ska visa vad som fungerar och vad eleven kan göra bättre – med **samma begrepp och samma enkla språk som i genomgången**, så att det blir enhetligt.

**Årskurs:** ${stageText(t)}
**Uppgift:** ${t.name || '–'}${t.textType ? `\n**Texttyp:** ${t.textType}` : ''}
**Uppgiftsbeskrivning:**
${t.instruction ? t.instruction.trim() : '(ingen angiven)'}
${t.focus ? `\n**Extra fokus:** ${t.focus}\n` : ''}${qs.length ? `\n**Uppgiftens frågor/rubriker** (står kvar i elevernas dokument och är markerade som ⟦Q1⟧ osv. – det är inte elevens text):\n${qs.map(q => `${q.id}: ${q.text}`).join('\n')}\n` : ''}
**Genomgången eleverna har fått (använd de här begreppen):**
${PAR_THEORY[f.level] || PAR_THEORY.y78}

**Bedöm de här delarna** (0 = saknas eller fungerar inte, 1 = delvis, 2 = fungerar):
${PARTS.map(p => `- **${p[2]}**`).join('\n')}

**Gör så här för varje text:**
- Skriv till eleven på **enkel engelska** ("you"), kort och personligt – inte AI-ton.
- Gå igenom delarna i ordning. Börja med det som **fungerar** (✓) och citera elevens egen mening i kursiv. Det som kan bli bättre markeras med →, och då citerar du meningen och säger vad som saknas eller spretar – men **skriv inte om elevens stycke åt hen**. Föreslå högst en *sentence starter* från genomgången.
- Spretar en supporting sentence från ämnet: citera den och fråga om den hör till huvudidén.
- Har texten flera stycken: säg om en ny huvudidé får ett nytt stycke. Är texten ett enda långt stycke: visa var en ny huvudidé börjar.
- Avsluta med **Next step:** en konkret sak att göra när eleven förbättrar texten.${f.praise ? '' : ''}
${f.teacher ? '- **Lärarkommentar** på svenska, 1–3 meningar: vad eleven behöver träna.\n' : ''}${f.klass ? '- **Klassanalys** efter sista paketet: vilka delar klassen klarar och vilka de behöver öva mer på, 2–4 anonymiserade exempel att visa på tavlan (ett bra topic sentence, en mening som spretar …), och förslag på nästa lektionsfokus.\n' : ''}
**Om texterna:** namn är ersatta med [Name], och läraren kan ha ersatt eller tagit bort annat ([Place], [removed by teacher]). ${pdf ? '**Obs: några texter kommer från en PDF, och där kan styckeindelningen vara rekonstruerad.** Var försiktig med att kommentera var stycken börjar i dem.' : 'Styckeindelningen kommer från elevernas egna dokument.'}${n > 1 && i < n - 1 ? ' Fler paket kommer – vänta med klassanalysen till sista paketet.' : ''}

${aiBlock(false)}
**Svara exakt i det här formatet, ett block per text:**
=== T01 ===
Status: Topic 2; Support 1; On topic 2; Ending 0; Linking 1; Paragraphs 2
${AI_FMT}
--- Feedback ---
**Topic sentence** ✓
*Playing football is my favourite hobby.* Clear – I know what the paragraph is about.

**Supporting sentences** →
You give one reason. Can you add an example? Try *For example, …*

**All sentences stay on topic** ✓
…

**Concluding sentence** →
Your paragraph stops suddenly. Finish the idea – try *That is why …*

**Next step:** …${f.teacher ? '\n--- Lärarkommentar ---\n…' : ''}
--- AI-misstanke ---   (bara vid delvis eller hela)
${f.klass ? '(=== KLASS === sist)' : ''}

### TEXTER
`;
  }
  // Texter som behöver ett (nytt) svar: inget svar ännu, eller texten har ändrats efter svaret
  const needsReply = (t, s) => { const it = t.reply && t.reply.items && t.reply.items[s.code]; return !it || !!it.stale; };
  const subOn = t => !!(t.pkgOnlyNew && t.reply && t.subs.some(s => !s.skip && !needsReply(t, s)));
  function packages(t) {
    const roster = nameIndex(t);
    const sub = subOn(t);
    const subs = t.subs.filter(s => s.sid !== 'skip' && !s.skip && (!sub || needsReply(t, s))).slice().sort((a, b) => a.code.localeCompare(b.code));
    // Kompletterande paket: ingen ny klassanalys (den gamla gäller hela klassen)
    const ht = sub ? Object.assign({}, t, { order: Object.assign({}, t.order, { klass: false }), fb: t.fb ? Object.assign({}, t.fb, { klass: false }) : t.fb }) : t;
    const SUBNOTE = sub ? '\n**Kompletterande texter:** resten av klassen är redan bedömd. Bedöm bara texterna nedan och skriv ingen klassanalys.\n' : '';
    const per = Math.max(1, t.perPackage || 10);
    const chunks = []; for (let i = 0; i < subs.length; i += per) chunks.push(subs.slice(i, i + per));
    const pos = POS[t.stage];
    const usedQ = new Set();
    const bodies = chunks.map(ch => ch.map(s => { const a = anonSub(t, s, roster); (a.text.match(/⟦Q\d+⟧/g) || []).forEach(x => usedQ.add(x.slice(1, -1))); return `=== ${s.code} === (ca ${s.studentWords || 0} ord elevtext${priorOf(t, s.sid)})\n${a.text}`; }).join('\n\n'));
    const qs = t.questions.filter(q => usedQ.has(q.id));
    if (isForm(t)) return chunks.map((ch, i) => formPkgHead(ht, i, chunks.length, qs).replace('\n### TEXTER', SUBNOTE + '\n### TEXTER') + bodies[i]);
    return chunks.map((ch, i) => {
      const head = `### UPPDRAG – bedömning av elevtexter${chunks.length > 1 ? ` (paket ${i + 1} av ${chunks.length})` : ''}
Bedöm texterna enligt Skolverkets principer för engelska (skriftlig produktion och interaktion), som vi har kommit fram till i analysen av åk 6 och åk 9:
- Helhetsbedömning: hur väl texten kommunicerar. Fel vägs efter verkan (stör flödet / påverkar tydligheten / hindrar begripligheten), inte antal.
- Begriplighet för en läsare som inte känner till uppgiften, innehållets utveckling (exempel, förklaringar, jämförelser, reflektion), sammanhang, språklig bredd och anpassning till mottagare och syfte.
- Glidande skala: årskurs och termin nedan ligger på ${String(pos).replace('.', ',')} mellan slutet av åk 6 (0) och slutet av åk 9 (1). Bedöm färdigheten på åk 9-skalan och räkna om till betyg för tidpunkten.

**Årskurs:** ${stageText(t)}
**Uppgift:** ${t.name || '–'}${t.textType ? `\n**Texttyp:** ${t.textType}` : ''}
**Uppgiftsbeskrivning:**
${t.instruction ? t.instruction.trim() : '(ingen angiven – utgå från texterna)'}
${t.focus ? `\n**Fokus i undervisningen:** ${t.focus}\n` : ''}${qs.length ? `\n**Uppgiftens frågor/rubriker** (står kvar i elevernas dokument och är markerade som ⟦Q1⟧ osv. – det är inte elevens text):\n${qs.map(q => `${q.id}: ${q.text}`).join('\n')}\n` : ''}
**Beställning:**
${[orderLines(ht), ...sumAreaOrder(t)].join('\n')}${SUBNOTE}
${sumAreaSection(t)}
**Om texterna:** namn är ersatta med [Name], och läraren kan ha ersatt eller tagit bort annat ([Place], [removed by teacher]). Radbrytningar och stycken kan vara rekonstruerade från PDF – var försiktig med att bedöma styckeindelning.${chunks.length > 1 && i < chunks.length - 1 ? ' Fler paket kommer – vänta med klassanalysen till sista paketet.' : ''}

${aiBlock(true)}
**Svara exakt i det här formatet, ett block per text:**
${(() => { let F = partsOf(t).length ? FORMAT.replace('Områden:', 'Status: ' + statusExample(t) + '\nOmråden:') : FORMAT; if (unfOn(t)) F = F.replace('Säkerhet:', FORMAT_UNF + '\nSäkerhet:'); return F; })()}

### TEXTER
`;
      return head + bodies[i];
    });
  }

  // ---------- Omgång 2: Claudes svar ----------
  const V = () => (window.Obsidian && window.Obsidian.vault) || null;
  function parseReply(text, statusParts) {
    const items = {}; let klass = '';
    const parts = String(text || '').replace(/\r/g, '').split(/^===\s*(T\d{1,3}|KLASS)\b[^\n]*$/mi);
    for (let i = 1; i < parts.length; i += 2) {
      const id = parts[i].toUpperCase(), body = parts[i + 1] || '';
      if (id === 'KLASS') { klass = body.trim(); continue; }
      const sec = body.split(/^---\s*([^\n]+?)\s*---\s*$/m);
      const head = sec[0];
      const field = re => { const m = re.exec(head); return m ? m[1].trim() : ''; };
      const num = re => { const x = field(re); return x ? +x.replace(',', '.') : null; };
      const it = { code: id, grade: field(/^\s*Betyg:\s*([A-F])\b/mi).toUpperCase(), level: num(/^\s*Nivå:\s*(\d+(?:[.,]\d+)?)/mi), skill: num(/^\s*Färdighet(?:\s*åk\s*9)?:\s*(\d+(?:[.,]\d+)?)/mi),
        conf: field(/^\s*Säkerhet:\s*([^\n|]+)/mi).toLowerCase(), note: field(/^\s*Elevtext:\s*(.+)$/mi), areas: {} };
      const omr = field(/^\s*Områden:\s*(.+)$/mi);
      const done = field(/^\s*Färdig:\s*(ja|nej)\b/mi).toLowerCase();
      if (done) it.done = done;
      const sp = field(/^\s*Språknivå:\s*(.+)$/mi);
      if (sp) { const g = /Betyg:?\s*([A-F])\b/i.exec(sp), l = /Nivå:?\s*(\d+(?:[.,]\d+)?)/i.exec(sp); it.lang = { grade: g ? g[1].toUpperCase() : '', level: l ? +l[1].replace(',', '.') : null }; }
      if (/^\s*Prognos:\s*för lite/mi.test(head)) { it.thin = true; if (!it.done) it.done = 'nej'; }
      const stat = field(/^\s*Status:\s*(.+)$/mi);
      const aiF = field(/^\s*AI:\s*(nej|delvis|hela)\b/mi).toLowerCase();
      if (aiF) {
        it.ai = { flag: aiF, conf: field(/^\s*AI-säkerhet:\s*([^\n|(]+)/mi).toLowerCase().trim() };
        const u = field(/^\s*Utan misstänkt del:\s*(.+)$/mi);
        if (u) {
          const g = /Betyg:?\s*([A-F])\b/i.exec(u), l = /Nivå:?\s*(\d+)/i.exec(u), k2 = /Färdighet(?:\s*åk\s*9)?:?\s*(\d+)/i.exec(u);
          it.ai.alt = (g || l) ? { grade: g ? g[1].toUpperCase() : '', level: l ? +l[1] : null, skill: k2 ? +k2[1] : null } : { none: true, text: u };
        }
      }
      if (stat) it.parts = parseStatus(stat, statusParts || PARTS.map(([key, short, label, prop]) => ({ key, short, label, prop })));
      PROFILE.forEach(([key, , label]) => { const m = new RegExp(label.replace(/\s*&\s*/, '\\s*&\\s*') + '\\s*[:=]?\\s*(\\d)', 'i').exec(omr); if (m) it.areas[key] = +m[1]; });
      for (let j = 1; j < sec.length; j += 2) {
        const name = sec[j].toLowerCase(), txt = (sec[j + 1] || '').trim();
        if (name.startsWith('motiv')) it.motivation = txt; else if (name.startsWith('elevfeed') || name === 'feedback') it.feedback = txt; else if (name.startsWith('lärar')) it.teacher = txt; else if (name.startsWith('positiv')) it.praise = txt; else if (name.startsWith('ai')) { it.ai = it.ai || { flag: 'delvis' }; it.ai.text = txt; }
      }
      items[id] = it;
    }
    return { items, klass };
  }
  // Formativ feedback: markeringarna ur feedbacken – citat, det fetstilade och koden
  const CODE_RE = new RegExp('^\\s*\\(?\\s*(' + CHECKLIST.map(c => c[0]).join('|') + ')\\b', 'i');
  function marks(fb) {
    const out = [];
    const lines = String(fb || '').replace(/\r/g, '').split('\n');
    let q = null;
    for (const raw of lines) {
      const l = raw.trim();
      if (!l) continue;
      const m = /^(?:\d+[.)]\s*)?(\*.+\*)\s*$/.exec(l);
      if (m && /\*\*[^*]+\*\*/.test(m[1])) { q = m[1]; continue; }
      const c = CODE_RE.exec(l);
      if (c && q) {
        const code = CHECKLIST.find(x => x[0].toLowerCase() === c[1].toLowerCase())[0];
        const bold = (q.match(/\*\*([^*]+)\*\*/g) || []).map(x => x.slice(2, -2).trim()).join(' … ');
        out.push({ quote: q, code, bold, hint: l.replace(CODE_RE, '').replace(/^\s*\)?\s*[–—:-]?\s*/, '') });
        q = null;
      }
    }
    return out;
  }
  const countCodes = list => { const n = {}; list.forEach(m => { n[m.code] = (n[m.code] || 0) + 1; }); return n; };
  // Markdown (kursiv/fetstil) → HTML, så att formateringen följer med när man klistrar in i Google Docs
  function mdHtml(txt) {
    const { esc } = B();
    return String(txt || '').replace(/\r/g, '').split('\n').map(l => esc(l).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>')).join('<br>');
  }
  function copyRich(md, okMsg) {
    const plain = String(md || '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1');
    const done = () => B().toast(okMsg), fail = () => B().toast('Kunde inte kopiera.');
    try {
      if (window.ClipboardItem && navigator.clipboard.write) {
        navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([mdHtml(md)], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })]).then(done, () => navigator.clipboard.writeText(plain).then(done, fail));
      } else navigator.clipboard.writeText(plain).then(done, fail);
    } catch (e) { fail(); }
  }
  const fbText = it => [it.praise, it.feedback].filter(Boolean).join('\n\n');
  // ---------- Feedbackstil: 3 = formaterad (som Claude skriver), 2 = mellan, 1 = enkel löptext ----------
  // Samma innehåll – bara utseendet ändras, så att feedbacken inte sticker ut som AI-text.
  const FB_STYLES = [[1, 'Enkel', 'Vanlig löptext utan rubriker, fetstil eller symboler'], [2, 'Mellan', 'Rader och numrering, men ingen fetstil eller kursiv'], [3, 'Formaterad', 'Som Claude skriver: rubriker, citat i kursiv och fetstil']];
  const fbStyle = () => +(cfgB().fbStyle || 3);
  const CODE_ONLY = new RegExp('^\\(?\\s*(' + CHECKLIST.map(c => c[0]).join('|') + ')\\b\\s*\\)?\\s*(?:[–—:-]\\s*(.*))?$');
  function fbPlain(md, level) {
    if (level >= 3) return md;
    const strip = x => x.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '"$1"').replace(/""/g, '"').replace(/(\S)\s+→\s+/g, '$1 could be: ').replace(/[✓→★]\s*/g, '').replace(/\s{2,}/g, ' ').trim();
    const areaNames = new Set(allAreaIds().map(id => (areaOf(id) || {}).name).filter(Boolean));
    const out = [];
    const lines = String(md || '').replace(/\r/g, '').split('\n');
    let pendingHead = '';
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i].trim();
      if (!raw) { out.push(''); continue; }
      // Citat med felet i fetstil (Writing checklist) – följs av en rad med koden
      const q = /^(\d+[.)]\s*)?\*(.+)\*\s*$/.exec(raw);
      if (q && /\*\*[^*]+\*\*/.test(q[2])) {
        const bold = (q[2].match(/\*\*([^*]+)\*\*/g) || []).map(x => x.slice(2, -2).trim());
        const sent = q[2].replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*/g, '').trim();
        let code = '', j = i + 1;
        while (j < lines.length && !lines[j].trim()) j++;
        const cm = j < lines.length ? CODE_ONLY.exec(lines[j].trim()) : null;
        if (cm) { code = cm[1] + (cm[2] ? ': ' + strip(cm[2]) : ''); i = j; }
        const look = bold.map(b => `"${b}"`).join(' and ');
        out.push(level === 2 ? `${q[1] || '- '}"${sent}" – look at ${look}${code ? ` (${code})` : ''}` : `In "${sent}", look at ${look}${code ? ` (${code})` : ''}.`);
        continue;
      }
      // Rubrik på egen rad, t.ex. **Topic sentence** ✓ eller **Linking words**
      const h = /^\*\*([^*]+)\*\*\s*([✓→])?\s*$/.exec(raw);
      if (h) {
        if (level === 2) { out.push(`${h[1].replace(/:$/, '')}${h[2] === '✓' ? ' – good' : ''}:`); }
        else if (!areaNames.has(h[1].trim())) pendingHead = h[1].replace(/:$/, '') + (h[2] === '✓' ? ' works well' : '');
        continue;
      }
      let line = strip(raw);
      if (level === 1) {
        line = line.replace(/^[-•]\s+/, '').replace(/^\d+[.)]\s+/, '').replace(/\s·\s/g, '; ');
        if (pendingHead) { line = `${pendingHead}: ${line}`; pendingHead = ''; }
      }
      out.push(line);
    }
    if (level === 1) {
      // Rader i samma stycke blir löptext
      const paras = [];
      let curP = [];
      out.forEach(l => { if (!l) { if (curP.length) paras.push(curP); curP = []; } else curP.push(l); });
      if (curP.length) paras.push(curP);
      return paras.map(p => p.map(l => (/[.!?:)"]$/.test(l) ? l : l + '.')).join(' ')).join('\n\n');
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  const fbVariant = (it, level) => fbPlain(fbText(it), level || fbStyle());
  function fbSection(heading, it, dec) {
    const md = fbText(it);
    if (!md) return [];
    const chosen = fbStyle();
    return [heading, '*Tre versioner med samma innehåll – välj den som passar. Kopiera i läsläget.*', '',
      ...[3, 2, 1].flatMap(l => [`### ${l}. ${FB_STYLES[l - 1][1]}${l === chosen ? ' (vald i appen)' : ''}`, dec(fbPlain(md, l)), ''])];
  }
  function styleBar() {
    const cur = fbStyle();
    return `<div class="row wrap gap fbstyle-bar"><b class="small">Feedbackstil för 📋-knappen:</b><div class="seg sm">${FB_STYLES.map(([l, n, d]) => `<button type="button" class="${cur === l ? 'on' : ''}" data-bedstyle="${l}" title="${d}">${l} ${n}</button>`).join('')}</div><span class="small muted">${FB_STYLES[cur - 1][2]}. Alla tre skrivs till Obsidian.</span></div>`;
  }
  const fbPreview = it => { const l = fbStyle(); return l >= 3 ? mdHtml(fbText(it)) : `<div style="white-space:pre-wrap">${B().esc(fbVariant(it, l))}</div>`; };
  function readReply(t, text) {
    const r = parseReply(text, partsOf(t));
    const n = Object.keys(r.items).length;
    if (!n && !r.klass) return 0;
    t.reply = t.reply || { items: {}, klass: '' };
    Object.assign(t.reply.items, r.items);
    if (r.klass) t.reply.klass = r.klass;
    t.reply.at = new Date().toISOString();
    persist(t);
    return n;
  }
  const safeName = s => String(s || '').replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim() || 'Namnlös';
  const yq = v => (v === null || v === undefined || v === '') ? '' : (typeof v === 'number' ? String(v) : (/^[\wåäöÅÄÖéÉ .–-]+$/.test(v) && !/^\d/.test(v) ? v : JSON.stringify(v)));
  // Mappen per uppgift och klass: "A letter to my teacher – 7A"
  const dirOf = t => { const k = klassOf(t); return safeName(t.name) + (k ? ' – ' + safeName(k.name) : ''); };
  const fieldOf = t => (t.fieldName || ('Text – ' + (t.name || 'uppgift'))).trim();
  function nameOfSid(sid) { const s = studentOf(sid); const v = V(); const link = v && v.linkOf(sid); return s ? (s.fullName || (link ? v.baseName(link) : s.name)) : '?'; }
  function decoder(t) { const map = new Map(t.subs.filter(s => s.sid).map(s => [s.code, nameOfSid(s.sid)])); return txt => String(txt || '').replace(/\bT\d{2,3}\b/g, c => map.get(c) || c); }
  function studentTextMd(s) {
    return (s.blocks || []).map(b => b.type === 'q' ? `*[${b.qid}]*` : b.text).join('\n\n');
  }
  function assessmentMd(t, s, it, full, link) {
    const k = klassOf(t), dec = decoder(t);
    const stageLbl = (STAGES.find(x => x[0] === t.stage) || [, t.stage])[1];
    const L = ['---', 'typ: bedömning', `elev: ${JSON.stringify(link ? V().wikiLink(link) : '[[' + full + ']]')}`, `klass: ${yq(k ? k.name : '')}`, `uppgift: ${yq(t.name || '')}`];
    if (t.textType) L.push(`texttyp: ${yq(t.textType)}`);
    L.push(`datum: ${new Date().toISOString().slice(0, 10)}`, `årskurs: ${yq(stageLbl)}`);
    const e = eff(it), prog = isProg(t, it);
    if (prog) {
      L.push('ofärdig: true');
      if (it.thin) L.push('prognos: för lite text');
      if (e.grade && !it.thin) L.push(`textprognos: ${e.grade}`);
      if (e.level != null && !it.thin) L.push(`Prognos nivå: ${e.level}`);
      if (it.lang && it.lang.grade) L.push(`språkbetyg: ${it.lang.grade}`);
      if (it.lang && it.lang.level != null) L.push(`Språknivå: ${it.lang.level}`);
    } else {
      if (e.grade) L.push(`betyg: ${e.grade}`);
      if (e.level != null) L.push(`Text nivå: ${e.level}`);
    }
    if (e.skill != null && !(prog && it.thin)) L.push(`Färdighet åk 9: ${e.skill}`);
    if (it.conf) L.push(`säkerhet: ${yq(it.conf)}`);
    aiProps(it).forEach(x => L.push(x));
    PROFILE.forEach(([key, prop]) => { if (it.areas && it.areas[key] != null && (!prog || PROG_PROFILE.includes(key))) L.push(`${prop}: ${it.areas[key]}`); });
    if (areaIdsOf(t).length) L.push(`fokus: [${areasOf(t).map(a => JSON.stringify(a.name)).join(', ')}]`);
    partProps(t, it).forEach(x => L.push(x));
    L.push('---', `# ${t.name || 'Uppgift'} – ${full}`, '');
    if (prog) L.push(`> [!info] Ofärdig text – prognos\n> ${it.thin ? 'För lite text för en prognos.' : `Om eleven gör klart texten på samma sätt pekar den mot **${e.grade || '–'}** (nivå ${e.level ?? '–'}).`}${it.lang && (it.lang.grade || it.lang.level != null) ? ` Språket i det som finns: **${it.lang.grade || '–'}** (nivå ${it.lang.level ?? '–'}).` : ''}${it.conf ? ` Säkerhet: ${it.conf}.` : ''}\n> I elevfilen: *${fieldProg(t)}*.`, '');
    fbSection('## Feedback till eleven', it, dec).forEach(x => L.push(x));
    followUp(t, it).forEach(x => L.push(x));
    if (it.motivation) L.push('## Motivering', dec(it.motivation), '');
    if (it.teacher) L.push('## Lärarkommentar', dec(it.teacher), '');
    aiSection(it, dec, true).forEach(x => L.push(x));
    if (it.note) L.push(`*Om texten:* ${dec(it.note)}`, '');
    L.push('## Elevens text', studentTextMd(s), '');
    return L.join('\n');
  }
  function aiProps(it) {
    const f = aiFlag(it);
    if (!f) return [];
    const d = AI_DEC.find(x => x[0] === aiDec(it))[1];
    return [`AI-misstanke: ${f}`, ...(it.ai.conf ? [`AI-säkerhet: ${yq(it.ai.conf)}`] : []), `AI-beslut: ${yq(d)}`];
  }
  function aiSection(it, dec, summ) {
    const f = aiFlag(it);
    if (!f) return [];
    const L = ['## AI-misstanke', `**${f === 'hela' ? 'Hela texten' : 'Delar av texten'}** misstänks vara skriven med AI${it.ai.conf ? ` (säkerhet: ${it.ai.conf})` : ''}. Det är du som avgör.`, ''];
    if (it.ai.text) L.push(dec(it.ai.text), '');
    if (summ && f === 'delvis') {
      const a = it.ai.alt;
      L.push(`- **Om eleven har skrivit allt:** ${it.grade || '–'}, nivå ${it.level ?? '–'}${it.skill != null ? `, färdighet åk 9: ${it.skill}` : ''}`);
      L.push(`- **Utan den misstänkta delen:** ${a ? (a.none ? (a.text || 'för lite text') : `${a.grade || '–'}, nivå ${a.level ?? '–'}${a.skill != null ? `, färdighet åk 9: ${a.skill}` : ''}`) : 'ingen separat bedömning'}`);
    }
    L.push(`- **Beslut:** ${AI_DEC.find(x => x[0] === aiDec(it))[1]}${summ ? ' – ändra i appen och skriv igen om du kommer fram till något annat.' : ''}`, '');
    return L;
  }
  function partProps(t, it) {
    const pp = it.parts || {};
    return partsOf(t).filter(p => pp[p.key] != null).map(p => `${p.prop}: ${pp[p.key]}`);
  }
  function followUp(t, it) {
    const pp = it.parts || {}, L = [];
    partsOf(t).filter(p => pp[p.key] != null && pp[p.key] < 2).forEach(p => L.push(`- [ ] **${p.label}** (${p.area}: ${PAR_LBL[pp[p.key]]})`));
    if (hasCodes(t)) marks(it.feedback).forEach(m => L.push(`- [ ] **${m.code}** – ${m.bold || m.quote.replace(/\*/g, '')}`));
    return L.length ? ['## Uppföljning', '*Bocka av när eleven har förbättrat.*', ...L, ''] : [];
  }
  function partsTable(t, rows, items) {
    const P = partsOf(t);
    if (!P.length) return [];
    return ['## Fokusområden i klassen', `*${rows.length} texter. Antal elever per nivå.*`, '', '| Område | Del | Fungerar | Delvis | Saknas |', '|---|---|---|---|---|',
      ...P.map(p => { const c = [0, 0, 0]; rows.forEach(s => { const v2 = ((items[s.code] || {}).parts || {})[p.key]; if (v2 != null) c[v2]++; }); return `| ${p.area} | ${p.label} | ${c[2]} | ${c[1]} | ${c[0]} |`; }), ''];
  }
  const WC = code => 'WC ' + code;   // egenskapen med antal markeringar per kod
  function feedbackMd(t, s, it, full, link) {
    const k = klassOf(t), dec = decoder(t);
    const stageLbl = (STAGES.find(x => x[0] === t.stage) || [, t.stage])[1];
    const ms = marks(it.feedback), n = countCodes(ms);
    const L = ['---', 'typ: feedback', `elev: ${JSON.stringify(link ? V().wikiLink(link) : '[[' + full + ']]')}`, `klass: ${yq(k ? k.name : '')}`, `uppgift: ${yq(t.name || '')}`];
    if (t.textType) L.push(`texttyp: ${yq(t.textType)}`);
    const par = isPar(t), pp = it.parts || {};
    L.push(`datum: ${new Date().toISOString().slice(0, 10)}`, `årskurs: ${yq(stageLbl)}`);
    L.push(`feedback: [${areasOf(t).map(a => JSON.stringify(a.name)).join(', ')}]`);
    partProps(t, it).forEach(x => L.push(x));
    if (hasCodes(t)) { L.push(`markeringar: ${ms.length}`); CHECKLIST.forEach(([c]) => { if (n[c]) L.push(`${WC(c)}: ${n[c]}`); }); }
    aiProps(it).forEach(x => L.push(x));
    L.push('---', `# ${t.name || 'Uppgift'} – ${full}`, '');
    fbSection('## Till eleven', it, dec).forEach(x => L.push(x));
    followUp(t, it).forEach(x => L.push(x));
    if (it.teacher) L.push('## Lärarkommentar', dec(it.teacher), '');
    aiSection(it, dec, false).forEach(x => L.push(x));
    if (it.note) L.push(`*Om texten:* ${dec(it.note)}`, '');
    L.push('## Elevens text', studentTextMd(s), '');
    return L.join('\n');
  }
  // Skriv bara om innehållet har ändrats sedan appen skrev filen sist (datumraden räknas inte).
  // Då ligger dina ändringar i Obsidian (t.ex. ikryssad uppföljning) kvar när du lägger till en sen elev.
  const noDate = md => String(md || '').replace(/\r/g, '').replace(/^datum:.*$/m, '');
  async function writeIfChanged(v, path, md, stamp, res, holder) {
    const h = hash(noDate(md));
    const old = await v.readIfExists(path);
    if (old !== null && (holder.wHash === h || (!holder.wHash && noDate(old).trim() === noDate(md).trim()))) { holder.wHash = h; res.same = (res.same || 0) + 1; return false; }
    if (old !== null) res.backup = await v.backupStudentFile(stamp, path, old);
    await v.writeNew(path, md);
    holder.wHash = h; res.files++;
    return true;
  }
  async function writeForm(t) {
    const v = V(), R = window.Resultat;
    const items = t.reply.items || {};
    const rows = t.subs.filter(s => s.sid && !s.skip && items[s.code]);
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}`;
    const folder = (cfgB().folder || 'Bedömningar').replace(/\/+$/, ''), sub = safeName(t.name), dir = dirOf(t);
    const res = { files: 0, students: 0, nolink: [], failed: [], klass: false, backup: '', form: true };
    const tot = {};
    st.writing = true; B().render();
    for (const s of rows) {
      const it = items[s.code], link = v.linkOf(s.sid), full = nameOfSid(s.sid);
      const path = `${folder}/${dir}/${safeName(full)} – ${sub}.md`;
      try {
        await writeIfChanged(v, path, feedbackMd(t, s, it, full, link), stamp, res, it);
        if (!link) res.nolink.push(full);
        const n = countCodes(marks(it.feedback)); Object.keys(n).forEach(c => { tot[c] = (tot[c] || 0) + n[c]; });
      } catch (e) { res.failed.push(`${full}: ${e.message || e}`); }
    }
    if (t.wKlass !== false && (t.reply.klass || rows.length)) {
      try {
        const k = klassOf(t);
        const sorted = CHECKLIST.map(c => c[0]).filter(c => tot[c]).sort((a, b) => tot[b] - tot[a]);
        const codeTable = hasCodes(t) && sorted.length ? ['## Koder i klassen', `*${rows.length} texter.*`, '', '| Kod | Antal | Elever |', '|---|---|---|',
          ...sorted.map(c => { const who = rows.filter(s => marks(items[s.code].feedback).some(m => m.code === c)).length; return `| ${c} – ${CHECKLIST.find(x => x[0] === c)[1]} | ${tot[c]} | ${who} |`; }), ''] : [];
        const md = ['---', 'typ: klassanalys', `feedback: [${areasOf(t).map(a2 => JSON.stringify(a2.name)).join(', ')}]`, `klass: ${yq(k ? k.name : '')}`, `uppgift: ${yq(t.name || '')}`, `datum: ${d.toISOString().slice(0, 10)}`, ...sorted.map(c => `${WC(c)}: ${tot[c]}`), '---',
          `# Klassanalys – ${t.name || ''}${k ? ' – ' + k.name : ''}`, '', ...partsTable(t, rows, items), ...codeTable,
          t.reply.klass ? decoder(t)(t.reply.klass) : '', ''].join('\n');
        const p = `${folder}/${dir}/00 Klassanalys – ${dir}.md`;
        const kres = { files: 0 };
        await writeIfChanged(v, p, md, stamp, kres, t.reply.kw = t.reply.kw || {});
        res.klass = kres.files ? true : 'same';
      } catch (e) { res.failed.push('Klassanalys: ' + (e.message || e)); }
    }
    try {
      let tj = await v.readTypes();
      if (tj !== null) {
        const orig = tj;
        ['markeringar', ...CHECKLIST.map(c => WC(c[0])), ...partsOf(t).map(p => p.prop)].forEach(key => { const x = R.addNumberType(tj, key); if (x && x.changed) tj = x.text; });
        if (tj !== orig) { await v.backupStudentFile(stamp, '.obsidian/types.json', orig); await v.writeTypes(tj); }
      }
    } catch (e) { /* typerna är inte nödvändiga */ }
    t.written = { at: d.toISOString(), files: res.files, students: 0 };
    persist(t);
    st.writing = false; st.done = res; st.closedOk = false;
    B().render();
    B().toast(`${res.files} feedbackfiler skrivna.`);
  }
  async function writeAll(t) {
    const v = V(), R = window.Resultat;
    if (!v || !v.ok() || !t.reply) return;
    if (isForm(t)) return writeForm(t);
    const items = t.reply.items || {};
    const rows = t.subs.filter(s => s.sid && !s.skip && items[s.code]);
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}`;
    const folder = (cfgB().folder || 'Bedömningar').replace(/\/+$/, ''), sub = safeName(t.name), dir = dirOf(t);
    const field = fieldOf(t);
    const res = { files: 0, students: 0, nolink: [], failed: [], klass: false, backup: '' };
    st.writing = true; B().render();
    for (const s of rows) {
      const it = items[s.code], link = v.linkOf(s.sid), full = nameOfSid(s.sid);
      // Filnamnet får uppgiften i sig, så att det aldrig heter samma sak som elevfilen
      const path = `${folder}/${dir}/${safeName(full)} – ${sub}.md`;
      const oldPath = `${folder}/${sub}/${safeName(full)}.md`;
      try {
        // Äldre namn (v3.1.0): samma namn som elevfilen – kopiera och ta bort
        const legacy = await v.readIfExists(oldPath);
        if (legacy !== null && /^typ:\s*bedömning\s*$/m.test(legacy)) {
          res.backup = await v.backupStudentFile(stamp, oldPath, legacy);
          await v.removeFile(oldPath); res.renamed = (res.renamed || 0) + 1;
        }
        await writeIfChanged(v, path, assessmentMd(t, s, it, full, link), stamp, res, it);
        const e = eff(it);
        if (e.hold) { res.held = (res.held || []).concat(full); if (!link) res.nolink.push(full); continue; }
        const prog = isProg(t, it);
        if (prog) res.prog = (res.prog || 0) + 1;
        if (prog && it.thin) {
          res.thin = (res.thin || []).concat(full);
          if (!link) { res.nolink.push(full); continue; }
          // Inget nytt i elevfilen – men ett vanligt fält från en tidigare bedömning av samma text tas bort
          const txt0 = await v.readText(link), x0 = R.removeProp ? R.removeProp(txt0, field) : { old: undefined };
          if (x0.old !== undefined) { res.backup = await v.backupStudentFile(stamp, link, txt0); await v.writeText(link, x0.text); res.removed = (res.removed || []).concat(full); }
          continue;
        }
        if (link) {
          const txt = await v.readText(link);
          let r = txt;
          if (prog) {
            // Prognos: eget fält. Ett vanligt fält från en tidigare bedömning av samma text tas bort – den bedömningen gällde texten som färdig.
            if (e.level != null) r = R.setProp(r, fieldProg(t), e.level).text;
            if (R.removeProp) { const x = R.removeProp(r, field); if (x.old !== undefined) { r = x.text; res.removed = (res.removed || []).concat(full); } }
          } else if (e.level != null) r = R.setProp(r, field, e.level).text;
          if (t.wProfile !== false) PROFILE.forEach(([key, prop]) => { if (it.areas && it.areas[key] != null && (!prog || PROG_PROFILE.includes(key))) r = R.setProp(r, prop, it.areas[key]).text; });
          if (r !== txt) { res.backup = await v.backupStudentFile(stamp, link, txt); await v.writeText(link, r); res.students++; }
        } else res.nolink.push(full);
      } catch (e) { res.failed.push(`${full}: ${e.message || e}`); }
    }
    if (t.wKlass !== false && (t.reply.klass || partsOf(t).length || rows.some(s => isProg(t, items[s.code])))) {
      try {
        const k = klassOf(t);
        const progRows = rows.filter(s => isProg(t, items[s.code]));
        const progLines = progRows.length ? ['## Ofärdiga texter – prognos', `*${progRows.length} av ${rows.length} texter är bedömda som ofärdiga. De räknas inte in i betygsfördelningen.*`, '', '| Elev | Prognos | Språket |', '|---|---|---|', ...progRows.map(s => { const it2 = items[s.code], e2 = eff(it2); return `| ${nameOfSid(s.sid)} | ${it2.thin ? 'för lite text' : `${e2.grade || '–'} (nivå ${e2.level ?? '–'})`} | ${it2.lang ? `${it2.lang.grade || '–'} (nivå ${it2.lang.level ?? '–'})` : '–'} |`; }), ''] : [];
        const md = ['---', 'typ: klassanalys', `klass: ${yq(k ? k.name : '')}`, `uppgift: ${yq(t.name || '')}`, `datum: ${d.toISOString().slice(0, 10)}`, ...(areaIdsOf(t).length ? [`fokus: [${areasOf(t).map(a2 => JSON.stringify(a2.name)).join(', ')}]`] : []), ...(progRows.length ? [`prognoser: ${progRows.length}`] : []), '---', `# Klassanalys – ${t.name || ''}${k ? ' – ' + k.name : ''}`, '', ...partsTable(t, rows, items), ...progLines, t.reply.klass ? decoder(t)(t.reply.klass) : '', ''].join('\n');
        const p = `${folder}/${dir}/00 Klassanalys – ${dir}.md`;
        const kres = { files: 0 };
        await writeIfChanged(v, p, md, stamp, kres, t.reply.kw = t.reply.kw || {});
        res.klass = kres.files ? true : 'same';
      } catch (e) { res.failed.push('Klassanalys: ' + (e.message || e)); }
    }
    try {
      let tj = await v.readTypes();
      if (tj !== null) {
        const orig = tj;
        [field, 'Text nivå', 'Färdighet åk 9', ...(unfOn(t) ? [fieldProg(t), 'Prognos nivå', 'Språknivå'] : []), ...PROFILE.map(p => p[1]), ...partsOf(t).map(p => p.prop)].forEach(key => { const x = R.addNumberType(tj, key); if (x && x.changed) tj = x.text; });
        if (tj !== orig) { await v.backupStudentFile(stamp, '.obsidian/types.json', orig); await v.writeTypes(tj); }
      }
    } catch (e) { /* typerna är inte nödvändiga */ }
    t.written = { at: d.toISOString(), files: res.files, students: res.students };
    persist(t);
    st.writing = false; st.done = res; st.closedOk = false;
    B().render();
    B().toast(`${res.files} bedömningsfiler skrivna${res.students ? `, ${res.students} elevfiler uppdaterade` : ''}.`);
  }
  function replyCard(t) {
    const { esc } = B();
    const items = (t.reply && t.reply.items) || {};
    const codes = t.subs.filter(s => !s.skip).map(s => s.code);
    const got = codes.filter(c => items[c]);
    const extra = Object.keys(items).filter(c => !codes.includes(c));
    const open = !got.length || st.replyPaste;
    return `<section class="card"><h3 class="h3">5. Claudes svar</h3>
      ${got.length ? `<p class="small">Svar finns för <b>${got.length}</b> av ${codes.length} texter${t.reply.klass ? ' och klassanalysen' : ''}.${codes.length > got.length ? ` <span class="warn-text">Saknas: ${codes.filter(c => !items[c]).join(', ')}</span>` : ''}${extra.length ? ` <span class="warn-text">Okända koder i svaret: ${extra.join(', ')}</span>` : ''}</p>` : '<p class="small muted">Kopiera hela svaret från Claude – från <code>=== T01 ===</code> till slutet – och klistra in här. Har du flera paket klistrar du in svaren efter varandra.</p>'}
      ${open ? `<textarea class="res-paste" data-bed-reply rows="6" placeholder="Klistra in Claudes svar här …"></textarea><div class="row gap"><button class="btn primary" data-bed="reply">Läs in svaret</button>${got.length ? '<button class="btn ghost" data-bed="replyclose">Avbryt</button>' : ''}</div>` : `<button class="btn ghost small-btn" data-bed="replyopen">Klistra in mer (fler paket eller ett nytt svar)</button>`}
      ${(() => { const fl = got.filter(c => aiFlag(items[c])); return fl.length ? `<p class="small ai-box">⚠ <b>${fl.length} ${fl.length === 1 ? 'text är flaggad' : 'texter är flaggade'}</b> för misstänkt AI: ${fl.join(', ')}. Öppna dem nedan och välj vad som ska gälla – förvalt är att eleven har skrivit texten.</p>` : ''; })()}
      ${(() => { const sl = got.filter(c => items[c].stale); return sl.length ? `<p class="small warn-text">⚠ <b>${sl.length} ${sl.length === 1 ? 'text har' : 'texter har'} lästs in på nytt</b> efter svaret: ${sl.join(', ')}. Svaret gäller den gamla texten – skicka ett nytt paket (kryssa i <i>Bara texter som saknar svar …</i> under 4).</p>` : ''; })()}
      ${(() => { const pr = got.filter(c => isProg(t, items[c])); return pr.length ? `<p class="small prog-box">📈 <b>${pr.length} ${pr.length === 1 ? 'text är bedömd' : 'texter är bedömda'} som ofärdiga</b> och får en prognos: ${pr.join(', ')}. Ändra under <i>Färdig/Ofärdig</i> om du inte håller med.</p>` : (unfOn(t) && got.length && !got.some(c => items[c].done) ? '<p class="small warn-text">Svaret saknar raden <i>Färdig:</i> – var paketet kopierat innan du valde ofärdiga texter? Alla räknas som färdiga.</p>' : ''); })()}
      ${got.length ? reviewList(t) : ''}
    </section>
    ${got.length ? writeCard(t) : ''}`;
  }
  function partInputs(t, s, it) {
    const { esc } = B();
    const pp = it.parts || {};
    return `<span class="rev-areas">${partsOf(t).map(p => `<label class="small" title="${esc(p.area + ' – ' + p.label)}: 0 = saknas, 1 = delvis, 2 = fungerar">${esc(p.short)} <input type="number" min="0" max="2" class="numin tiny par-${pp[p.key] ?? 'x'}" data-bedr="${s.code}|part:${p.key}" value="${pp[p.key] ?? ''}"></label>`).join('')}</span>`;
  }
  function aiTag(it) {
    const f = aiFlag(it);
    return f ? `<span class="tag ai-tag" title="Misstänkt AI-text – se nedan">⚠ AI ${f}${it.ai.conf ? ' · ' + B().esc(it.ai.conf) : ''}</span>` : '';
  }
  function aiBox(t, s, it) {
    const { esc } = B();
    const f = aiFlag(it);
    if (!f) return '';
    const a = it.ai.alt, summ = !isForm(t);
    return `<div class="ai-box">
      <p><b>⚠ ${f === 'hela' ? 'Hela texten' : 'Delar av texten'} misstänks vara skriven med AI</b>${it.ai.conf ? ` (säkerhet: ${esc(it.ai.conf)})` : ''}. Det är du som avgör – jämför gärna med elevens andra texter.</p>
      ${it.ai.text ? `<div class="bed-fbprev">${mdHtml(it.ai.text)}</div>` : ''}
      ${summ && f === 'delvis' ? `<p class="small">Om eleven har skrivit allt: <b>${esc(it.grade || '–')}</b>, nivå ${it.level ?? '–'} · Utan den misstänkta delen: <b>${a ? (a.none ? esc(a.text || 'för lite text') : `${esc(a.grade || '–')}</b>, nivå ${a.level ?? '–'}<b>`) : 'ingen separat bedömning'}</b></p>` : ''}
      ${summ ? `<label class="field">Vad ska gälla? <select data-bedr="${s.code}|aidec">${AI_DEC.filter(([k2]) => k2 !== 'utan' || f === 'delvis').map(([k2, l]) => `<option value="${k2}" ${aiDec(it) === k2 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
    </div>`;
  }
  function reviewForm(t) {
    const { esc } = B();
    const items = t.reply.items;
    const rows = t.subs.filter(s => !s.skip && items[s.code]).sort((a, b) => a.code.localeCompare(b.code));
    st.revOpen = st.revOpen || {};
    return `${styleBar()}<p class="small muted" style="margin-top:12px">Granska och ändra om du vill.${isPar(t) ? ' Siffrorna: 0 = saknas, 1 = delvis, 2 = fungerar.' : ''} <b>📋 Kopiera</b> kopierar feedbacken med kursiv och fetstil, färdig att klistra in i elevens Google-dokument.</p>
      <div class="bed-rev">${rows.map(s => {
        const it = items[s.code], ms = marks(it.feedback), n = countCodes(ms), par = isPar(t), pp = it.parts || {};
        const who = s.sid ? esc(nameOfSid(s.sid)) : '<span class="warn-text">ingen elev vald</span>';
        return `<details class="bed-revrow" data-bed-rev="${s.code}" ${st.revOpen[s.code] ? 'open' : ''}>
          <summary><span class="code">${s.code}</span><span class="rev-name">${who}</span>
            ${par ? partInputs(t, s, it) : ''}
            ${hasCodes(t) ? `<span class="small">${ms.length} ${ms.length === 1 ? 'markering' : 'markeringar'}</span>
            <span class="rev-areas">${CHECKLIST.filter(c => n[c[0]]).map(c => `<span class="tag" title="${esc(c[1])}">${c[0]} ${n[c[0]]}</span>`).join('')}</span>
            ${it.feedback && !ms.length ? '<span class="tag warn-tag">inga koder hittades</span>' : ''}` : ''}
${aiTag(it)}${it.stale ? '<span class="tag warn-tag" title="Texten har lästs in på nytt efter svaret – skicka ett nytt paket">⚠ ny text, gammalt svar</span>' : ''}
            <button class="btn small-btn" data-bed-copyfb="${s.code}" title="Kopiera feedbacken med formatering">📋 Kopiera</button>
          </summary>
          <div class="bed-revbody">
            ${aiBox(t, s, it)}
            ${it.note ? `<p class="small"><i>Om texten:</i> ${esc(it.note)}</p>` : ''}
            <div class="bed-fbprev">${fbPreview(it)}</div>
            ${it.praise !== undefined ? `<label class="field">Positivt<textarea rows="2" data-bedr="${s.code}|praise">${esc(it.praise || '')}</textarea></label>` : ''}
            <label class="field">Feedback till eleven <span class="small muted">(*kursiv*, **fetstil**)</span><textarea rows="8" data-bedr="${s.code}|feedback">${esc(it.feedback || '')}</textarea></label>
            <label class="field">Lärarkommentar<textarea rows="3" data-bedr="${s.code}|teacher">${esc(it.teacher || '')}</textarea></label>
          </div></details>`;
      }).join('')}</div>
      ${t.reply.klass ? `<details class="bed-revrow"><summary><b>Klassanalys</b></summary><div class="bed-revbody"><textarea rows="12" data-bedr="KLASS|klass" class="res-paste">${esc(t.reply.klass)}</textarea></div></details>` : ''}`;
  }
  function reviewList(t) {
    const { esc } = B();
    if (isForm(t)) return reviewForm(t);
    const items = t.reply.items;
    const rows = t.subs.filter(s => !s.skip && items[s.code]).sort((a, b) => a.code.localeCompare(b.code));
    st.revOpen = st.revOpen || {};
    return `${styleBar()}<p class="small muted" style="margin-top:12px">Granska och ändra om du vill – ändringarna följer med när du skriver till Obsidian. Delpoängen: 0 = under E, 1 = E, 2 = C, 3 = A.</p>
      <div class="bed-rev">${rows.map(s => {
        const it = items[s.code];
        const who = s.sid ? esc(nameOfSid(s.sid)) : '<span class="warn-text">ingen elev vald</span>';
        return `<details class="bed-revrow" data-bed-rev="${s.code}" ${st.revOpen[s.code] ? 'open' : ''}>
          <summary><span class="code">${s.code}</span><span class="rev-name">${who}</span>
            ${unfOn(t) ? `<select data-bedr="${s.code}|done" class="${isProg(t, it) ? 'prog-sel' : ''}" title="Claude har avgjort – ändra om du inte håller med"><option value="ja" ${isProg(t, it) ? '' : 'selected'}>Färdig</option><option value="nej" ${isProg(t, it) ? 'selected' : ''}>Ofärdig – prognos</option></select>` : ''}
            <select data-bedr="${s.code}|grade" title="${isProg(t, it) ? 'Prognos' : 'Betyg'}">${GRADES.map(g => `<option ${g === it.grade ? 'selected' : ''}>${g}</option>`).join('')}</select>
            <label class="small">nivå <input type="number" min="1" max="10" class="numin" data-bedr="${s.code}|level" value="${it.level ?? ''}"></label>
            <span class="rev-areas">${PROFILE.map(([key, , label]) => `<label class="small" title="${label}">${label.split(' ')[0]} <input type="number" min="0" max="3" class="numin tiny" data-bedr="${s.code}|area:${key}" value="${it.areas && it.areas[key] != null ? it.areas[key] : ''}"></label>`).join('')}</span>
            ${it.conf ? `<span class="tag ${it.conf.startsWith('låg') ? 'warn-tag' : ''}">${esc(it.conf)}</span>` : ''}${aiTag(it)}${it.stale ? '<span class="tag warn-tag" title="Texten har lästs in på nytt efter svaret – skicka ett nytt paket">⚠ ny text, gammalt svar</span>' : ''}
            <button class="btn small-btn ghost" data-bed-copyfb="${s.code}" title="Kopiera feedbacken till eleven">📋 Feedback</button>
          </summary>
          <div class="bed-revbody">
            ${aiBox(t, s, it)}
            ${isProg(t, it) ? `<div class="prog-box small"><b>Ofärdig text – prognos.</b> ${it.thin ? '<span class="warn-text">Claude: för lite text för en prognos – inget skrivs i elevfilen.</span>' : `Betyget och nivån ovan är vad arbetet pekar mot om eleven gör klart texten. I elevfilen: <i>${B().esc(fieldProg(t))}</i>.`}
              <span class="row gap wrap" style="margin-top:4px">Språket i det som finns: <select data-bedr="${s.code}|langgrade">${GRADES.map(g => `<option ${it.lang && g === it.lang.grade ? 'selected' : ''}>${g}</option>`).join('')}</select> <label>nivå <input type="number" min="1" max="10" class="numin" data-bedr="${s.code}|langlevel" value="${it.lang && it.lang.level != null ? it.lang.level : ''}"></label></span></div>` : ''}
            ${partsOf(t).length ? `<p class="small"><b>Fokusområden</b> <span class="muted">(0 = saknas, 1 = delvis, 2 = fungerar)</span> ${partInputs(t, s, it)}</p>` : ''}
            ${it.note ? `<p class="small"><i>Om texten:</i> ${esc(it.note)}</p>` : ''}
            <details class="fb-prevbox"><summary class="small">Förhandsvisa feedbacken i stil ${fbStyle()}</summary><div class="bed-fbprev">${fbPreview(it)}</div></details>
            <label class="field">Feedback till eleven<textarea rows="${areaIdsOf(t).length ? 10 : 5}" data-bedr="${s.code}|feedback">${esc(it.feedback || '')}</textarea></label>
            <label class="field">Motivering<textarea rows="4" data-bedr="${s.code}|motivation">${esc(it.motivation || '')}</textarea></label>
            <label class="field">Lärarkommentar<textarea rows="3" data-bedr="${s.code}|teacher">${esc(it.teacher || '')}</textarea></label>
          </div></details>`;
      }).join('')}</div>
      ${t.reply.klass ? `<details class="bed-revrow"><summary><b>Klassanalys</b></summary><div class="bed-revbody"><textarea rows="12" data-bedr="KLASS|klass" class="res-paste">${esc(t.reply.klass)}</textarea></div></details>` : ''}`;
  }
  function writeCard(t) {
    const { esc } = B();
    const v = V(), ok = v && v.ok();
    const items = t.reply.items;
    const form = isForm(t);
    const rows = t.subs.filter(s => s.sid && !s.skip && items[s.code]);
    const noStudent = t.subs.filter(s => !s.sid && !s.skip && items[s.code]).length;
    const unlinked = rows.filter(s => !(v && v.linkOf(s.sid)));
    const folder = cfgB().folder, dir = dirOf(t);
    const d = st.done;
    return `<section class="card res-write"><h3 class="h3">6. Skriv till Obsidian</h3>
      ${!ok ? `<p class="warn-box">📓 ${v && v.connected() ? 'Chrome behöver din tillåtelse till valvet igen.' : 'Koppla först ditt Obsidian-valv (Elevlogg → 📓 Obsidian).'} <button class="btn small-btn" data-bed="${v && v.connected() ? 'allow' : 'connect'}">${v && v.connected() ? 'Tillåt igen' : 'Gå till Obsidian'}</button></p>` : ''}
      ${form ? `<p class="small">För varje elev skrivs en <b>feedbackfil</b> i <code>${esc(folder)}/${esc(dir)}/</code> med:</p>
      <ul class="small">
        <li>feedbacken till eleven, färdig att kopiera till elevens dokument (kopiera i läsläget så följer formateringen med)</li>
        <li>en <b>uppföljningslista</b> med kryssrutor, så att du kan bocka av när eleven har förbättrat</li>
        <li>${[isPar(t) ? 'hur varje del fungerade (0–2)' : '', hasCodes(t) ? 'antalet markeringar per kod (<i>WC V</i>, <i>WC SP</i> …)' : ''].filter(Boolean).join(' och ')} som egenskaper, för Bases</li>
        <li>lärarkommentaren, elevens text och en länk till eleven. <b>Elevfilen ändras inte.</b></li>
        ${t.wKlass !== false ? `<li>en <b>klassanalys</b> med ${[isPar(t) ? 'hur många som klarar varje del' : '', hasCodes(t) ? 'vilka koder som är vanligast' : ''].filter(Boolean).join(' och ')}</li>` : ''}
      </ul>
      <div class="row gap wrap"><label class="field">Mapp i valvet <input data-bedset="folder" value="${esc(folder)}"></label></div>
      <div class="bed-order"><label class="check"><input type="checkbox" data-bedw="wKlass" ${t.wKlass !== false ? 'checked' : ''}> Klassanalys som egen fil</label></div>` : `<p class="small">För varje elev skrivs:</p>
      <ul class="small">
        <li>en <b>bedömningsfil</b> i <code>${esc(folder)}/${esc(dir)}/</code> med betyg, nivå, delpoäng, feedback, motivering, lärarkommentar och elevens text, och en länk till eleven</li>
        <li>i <b>elevfilen</b>: fältet <b>${esc(fieldOf(t))}</b> med nivån (1–10)${t.wProfile !== false ? ', och profilfälten <i>Skriv content / structure / sentences / words</i> med delpoängen från den här texten' : ''}</li>
        ${unfOn(t) ? `<li><b>ofärdiga texter</b>: i stället fältet <b>${esc(fieldProg(t))}</b> med prognosnivån, och bara profilfälten för <i>sentences</i> och <i>words</i>. Finns <i>${esc(fieldOf(t))}</i> redan hos eleven (från en tidigare bedömning av samma text) tas det bort. I bedömningsfilen: <i>textprognos</i> och <i>språkbetyg</i> i stället för <i>betyg</i>.</li>` : ''}
        ${t.reply.klass && t.wKlass !== false ? `<li>en fil med <b>klassanalysen</b> i samma mapp</li>` : ''}
      </ul>
      <div class="row gap wrap">
        <label class="field">Mapp i valvet <input data-bedset="folder" value="${esc(folder)}"></label>
        <label class="field grow">Fältnamn i elevfilen <input data-bedf="fieldName" value="${esc(fieldOf(t))}"></label>
      </div>
      <div class="bed-order"><label class="check"><input type="checkbox" data-bedw="wProfile" ${t.wProfile !== false ? 'checked' : ''}> Profilfält i elevfilen (senaste delpoäng)</label>${t.reply.klass ? `<label class="check"><input type="checkbox" data-bedw="wKlass" ${t.wKlass !== false ? 'checked' : ''}> Klassanalys som egen fil</label>` : ''}</div>`}
      ${noStudent ? `<p class="small warn-text">${noStudent} ${noStudent === 1 ? 'svar hör' : 'svar hör'} till en text utan vald elev och skrivs inte. Välj elev under 2. Texter.</p>` : ''}
      ${unlinked.length ? `<p class="small warn-text">Inte kopplade till någon elevfil (${form ? 'länken till eleven blir bara namnet' : 'bara bedömningsfilen skrivs'}): ${unlinked.map(s => esc(nameOfSid(s.sid))).join(', ')}. Koppla dem under Elevlogg → 📓 Obsidian eller i 📊 Resultat.</p>` : ''}
      <div class="warn-box">
        <p class="small">Bara det som har ändrats skrivs om. Filer med samma innehåll som förra gången lämnas orörda, så det du har bockat av eller ändrat i Obsidian ligger kvar.</p>
        <p><b>Stäng Obsidian helt innan du skriver.</b> Appen sparar först en kopia av varje fil den ändrar (<code>.md.bak</code> i säkerhetskopiemappen).${form ? '' : ' Bara fälten ovan ändras i elevfilerna – allt annat lämnas som det är.'}</p>
        <label class="check"><input type="checkbox" data-bed-closed ${st.closedOk ? 'checked' : ''}> Obsidian är stängt</label>
      </div>
      <button class="btn primary" data-bed="write" ${rows.length && st.closedOk && ok && !st.writing ? '' : 'disabled'}>${st.writing ? 'Skriver …' : `Skriv ${rows.length} ${form ? (rows.length === 1 ? 'feedbackfil' : 'feedbackfiler') : (rows.length === 1 ? 'bedömning' : 'bedömningar')} till Obsidian`}</button>
      ${t.written ? `<p class="small muted">Senast skrivet ${esc(new Date(t.written.at).toLocaleString('sv-SE').slice(0, 16))}: ${t.written.files} bedömningsfiler, ${t.written.students} elevfiler.</p>` : ''}
      ${d ? `<div class="res-done small" style="margin-top:8px"><b>✅ Klart:</b> ${d.files} ${d.form ? 'feedbackfiler' : `bedömningsfiler, ${d.students} elevfiler`}${d.klass === true ? ', klassanalys' : ''}.${d.same ? ` ${d.same} ${d.same === 1 ? 'fil var' : 'filer var'} oförändrade och skrevs inte om.` : ''}${d.renamed ? ` ${d.renamed} filer med gammalt namn (samma som elevfilen) är ersatta.` : ''}${d.held && d.held.length ? ` Avvaktar (AI-misstanke, inget skrivet i elevfilen): ${d.held.map(esc).join(', ')}.` : ''}${d.prog ? ` ${d.prog} ${d.prog === 1 ? 'ofärdig text' : 'ofärdiga texter'} skrevs som prognos.` : ''}${d.thin && d.thin.length ? ` För lite text (inget i elevfilen): ${d.thin.map(esc).join(', ')}.` : ''}${d.removed && d.removed.length ? ` Det gamla fältet <i>${esc(fieldOf(t))}</i> togs bort hos: ${d.removed.map(esc).join(', ')}.` : ''}${d.nolink.length ? ` Utan elevfil: ${d.nolink.map(esc).join(', ')}.` : ''}${d.failed.length ? `<br><span class="bad-text">Misslyckades: ${d.failed.map(esc).join('; ')}</span>` : ''}${d.backup ? `<br>Kopior: <code>${esc(d.backup)}</code>` : ''}</div>` : ''}
    </section>`;
  }

  // ---------- Vy ----------
  function sumOrder(t) {
    const { esc } = B();
    const o = t.order, tp = TEMPLATES[o.studentFb] || TEMPLATES.kort;
    return `
        <h4>Vad vill du ha tillbaka?</h4>
        <div class="bed-order">
          <label class="check"><input type="checkbox" data-bedo="grade" ${o.grade ? 'checked' : ''}> Betyg och nivå (1–10) med motivering</label>
          ${o.grade ? `<label class="check" title="Annars ses alla texter som färdiga, och det som saknas räknas in i betyget"><input type="checkbox" data-bedo="unfinished" ${o.unfinished ? 'checked' : ''}> Texterna kan vara ofärdiga – bedöm ofärdiga texter som <b>prognos</b> <span class="small muted">(påverkar bara betyget till dig, inte elevfeedbacken)</span></label>` : ''}
          <label class="check"><input type="checkbox" data-bedo="teacher" ${o.teacher ? 'checked' : ''}> Lärarkommentar (svenska)</label>
          <label class="check"><input type="checkbox" data-bedo="klass" ${o.klass ? 'checked' : ''}> Klassanalys</label>
        </div>
        <div class="row gap wrap">
          <label class="field">Elevfeedback <select data-bedo="studentFb">${Object.entries(TEMPLATES).map(([k2, x]) => `<option value="${k2}" ${k2 === o.studentFb ? 'selected' : ''}>${x.label}${x.desc ? ' – ' + x.desc : ''}</option>`).join('')}</select></label>
          ${o.studentFb === 'egen' ? `<label class="field">Styrkor <input type="number" class="numin" min="0" max="8" data-bedo="strengths" value="${o.strengths}"></label><label class="field">Att utveckla <input type="number" class="numin" min="0" max="6" data-bedo="improve" value="${o.improve}"></label>` : ''}
          ${o.studentFb !== 'ingen' ? `<label class="field">Språk <select data-bedo="studentLang">${['engelska', 'svenska'].map(x => `<option ${x === o.studentLang ? 'selected' : ''}>${x}</option>`).join('')}</select></label>` : ''}
        </div>
        ${o.studentFb !== 'ingen' ? `<div class="bed-order"><label class="check"><input type="checkbox" data-bedo="quotes" ${o.quotes ? 'checked' : ''}> Citat ur elevens text</label><label class="check"><input type="checkbox" data-bedo="example" ${o.example ? 'checked' : ''}> Nästa steg med en omskriven mening</label></div>` : ''}
        ${tp.byArea ? `<p class="small muted">Områden: ${AREAS.join(' · ')}</p>` : ''}
        ${areaPicker(t)}
        ${areaIdsOf(t).length && o.studentFb !== 'ingen' ? `<div class="bed-order"><label class="check"><input type="checkbox" data-bedo="areasOnly" ${o.areasOnly ? 'checked' : ''}> Elevfeedbacken bara inom fokusområdena <span class="small muted">(betyget är bara till dig – eleven får formativ feedback)</span></label></div>` : ''}
`;
  }
  function formOrder(t) {
    const f = fbOf(t);
    return `<h4>Formativ feedback (utan betyg)</h4>
        <p class="small muted">Eleven får specifik feedback inom de valda fokusområdena, med samma begrepp som i genomgången, och sist <i>Next step</i>. Inget betyg.</p>
        ${areaPicker(t)}
        ${areaIdsOf(t).length ? '' : '<p class="warn-text small">Välj minst ett fokusområde.</p>'}
        <div class="bed-order">
          <label class="check"><input type="checkbox" data-bedfb="praise" ${f.praise ? 'checked' : ''}> Börja med en positiv mening</label>
          <label class="check"><input type="checkbox" data-bedfb="teacher" ${f.teacher ? 'checked' : ''}> Lärarkommentar (svenska)</label>
          <label class="check"><input type="checkbox" data-bedfb="klass" ${f.klass ? 'checked' : ''}> Klassanalys</label>
        </div>`;
  }
  function render(v) {
    const { esc, S } = B();
    if (!loaded) { v.innerHTML = '<div class="wrap"><p class="muted">Läser in …</p></div>'; return; }
    const t = cur();
    if (!t) { v.innerHTML = listView(); return; }
    const k = klassOf(t);
    const roster = nameIndex(t);
    const anon = t.subs.map(s => ({ s, a: anonSub(t, s, roster) }));
    const tot = anon.reduce((o, x) => ({ flag: o.flag + x.a.nFlag, auto: o.auto + x.a.nAuto, sens: o.sens + x.a.nSens }), { flag: 0, auto: 0, sens: 0 });
    const unmatched = t.subs.filter(s => !s.sid && !s.skip).length;
    const o = t.order;
    const tp = TEMPLATES[o.studentFb] || TEMPLATES.kort;
    v.innerHTML = `<div class="wrap bed">
      <div class="row between wrap"><button class="btn ghost" data-bed="back">← Alla uppgifter</button><button class="btn ghost small-btn" data-bed="delete">🗑 Ta bort uppgiften</button></div>
      <section class="card"><h2 class="h">${isForm(t) ? '🖊️' : '📝'} ${esc(t.name || 'Ny uppgift')}</h2>
        <div class="row gap wrap"><label class="field">Typ <select data-bedmode><option value="" ${isForm(t) ? '' : 'selected'}>Med betyg till mig (+ feedback till eleven)</option><option value="formativ" ${isForm(t) ? 'selected' : ''}>Utan betyg – bara formativ feedback</option></select></label></div>
        <h3 class="h3">1. Uppgift</h3>
        <div class="row gap wrap">
          <label class="field grow">Namn <input data-bedf="name" value="${esc(t.name)}" placeholder="t.ex. A letter to my teacher" list="bed-prevnames"></label>
          <datalist id="bed-prevnames">${[...new Set(prevTasks(t).map(x => x.name).filter(Boolean))].map(n => `<option value="${esc(n)}">`).join('')}</datalist>
          ${prevTasks(t).length ? `<label class="field">Hämta från tidigare uppgift <select data-bedcopyfrom title="Fyller i namn, texttyp, uppgiftsbeskrivning, fokusområden och beställning – allt går att ändra efteråt"><option value="">– välj –</option>${prevTasks(t).map(x => `<option value="${x.id}">${esc(taskLabel(x))}</option>`).join('')}</select></label>` : ''}
          <label class="field">Klass <select data-bedf="classId">${S.classes.map(x => `<option value="${x.id}" ${x.id === t.classId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
          <label class="field">Årskurs och termin <select data-bedf="stage">${STAGES.map(([v2, l]) => `<option value="${v2}" ${v2 === t.stage ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field">Texttyp <input data-bedf="textType" value="${esc(t.textType)}" placeholder="t.ex. brev, berättelse, argumenterande"></label>
        </div>
        <label class="field">Uppgiftsbeskrivning <span class="small muted">– klistra in det eleverna fick. Följer med i paketet. Frågor som står i elevernas dokument känns då igen ännu bättre.</span><textarea data-bedf="instruction" rows="5">${esc(t.instruction)}</textarea></label>
        <label class="field">Övrigt fokus <span class="small muted">(valfri fritext – för det som inte finns som fokusområde nedan)</span><input data-bedf="focus" value="${esc(t.focus)}"></label>
        ${isForm(t) ? formOrder(t) : sumOrder(t)}
      </section>
      <section class="card"><h3 class="h3">2. Texter <span class="muted small">(${t.subs.length})</span></h3>
        <p class="small muted">Klistra in från <b>Trelson</b> (kopiera allt ur PDF:en), <b>en enstaka text</b> (välj eleven först), eller <b>flera texter</b> med elevens namn på en egen rad före varje text. Du kan också välja <b>Word-filer</b> eller en <b>zip-fil</b> från Google Drive.</p>
        <textarea class="res-paste" data-bed-paste rows="5" placeholder="Klistra in här …"></textarea>
        <div class="row gap wrap">
          <label class="field">En enstaka text är från <select data-bed-pastesid><option value="">– välj elev (behövs bara för en enstaka text) –</option>${k ? k.students.slice().sort((a, b) => a.name.localeCompare(b.name, 'sv')).map(s => `<option value="${s.id}" ${s.id === st.pasteSid ? 'selected' : ''}>${esc(s.fullName || s.name)}</option>`).join('') : ''}</select></label>
          <button class="btn primary" data-bed="paste">Läs in texten</button>
          <label class="btn ghost file-btn">📂 Word- eller zip-filer <input type="file" data-bed-files multiple accept=".zip,.docx,.txt,.md" hidden></label>
        </div>
        ${t.subs.length ? subList(t, k, anon) : ''}
        ${unmatched ? `<p class="small warn-text">${unmatched} ${unmatched === 1 ? 'text saknar' : 'texter saknar'} elev – välj i listan, eller <i>Hoppa över</i>.</p>` : ''}
        ${k && t.subs.length ? (() => { const has = new Set(t.subs.map(s => s.sid)); const miss = k.students.filter(s => !has.has(s.id)); return miss.length ? `<p class="small muted">Saknar text (${miss.length}): ${miss.map(s => esc(s.name)).join(', ')}</p>` : ''; })() : ''}
      </section>
      ${t.subs.length ? `<section class="card"><h3 class="h3">3. Anonymisering</h3>
        <p class="small">Appen har bytt ut <b>${tot.auto}</b> namn${tot.flag ? `, och <b class="flag-text">${tot.flag}</b> ord med stor bokstav är markerade gula – kontrollera dem` : ''}${tot.sens ? `. <b class="bad-text">${tot.sens}</b> ${tot.sens === 1 ? 'mening innehåller' : 'meningar innehåller'} något som kan vara känsligt och tas bort om du inte väljer att behålla ${tot.sens === 1 ? 'den' : 'dem'}` : ''}.</p>
        <p class="small muted">Klicka på ett ord för att byta: <span class="an-flag">gult</span> = skickas som det står · <span class="an-rep">[Name]</span> → <span class="an-rep">[Place]</span> → <span class="an-rep">[Other]</span> → behåll. Valet gäller ordet i alla texter i uppgiften. Grå rutor ⟦Q⟧ är uppgiftens frågor och skickas som en markering.</p>
        <div class="row gap wrap"><input class="grow" data-bed-addword placeholder="Ord som alltid ska bytas ut, t.ex. en ort eller ett lag"><select data-bed-addrepl><option>[Name]</option><option>[Place]</option><option>[Other]</option></select><button class="btn small-btn" data-bed="addword">Lägg till</button></div>
        <div class="row gap wrap"><input class="grow" data-bed-addalways placeholder="Ord som ALLTID ska bytas ut, i alla uppgifter – t.ex. skolan, kommunen, byar"><select data-bed-addalwaysrepl><option>[Place]</option><option>[School]</option><option>[Name]</option><option>[Other]</option></select><button class="btn small-btn" data-bed="addalways">Lägg till i alla uppgifter</button></div>
        ${Object.keys(cfgB().always).length ? `<p class="small">Alla uppgifter: ${Object.entries(cfgB().always).map(([w, r]) => `<span class="chip">${esc(w)} → ${esc(r)} <button class="xbtn" data-bed-unalways="${esc(w)}">×</button></span>`).join(' ')}</p>` : ''}
        ${Object.keys(t.anon.replace).length || Object.keys(t.anon.keep).length ? `<p class="small">${Object.entries(t.anon.replace).map(([w, r]) => `<span class="chip">${esc(w)} → ${esc(r)} <button class="xbtn" data-bed-unword="${esc(w)}">×</button></span>`).join(' ')} ${Object.keys(t.anon.keep).map(w => `<span class="chip">${esc(w)} (behålls) <button class="xbtn" data-bed-unword="${esc(w)}">×</button></span>`).join(' ')}</p>` : ''}
      </section>` : ''}
      ${t.subs.length ? pkgCard(t) : ''}
      ${t.subs.length ? replyCard(t) : ''}
    </div>`;
  }
  function listView() {
    const { esc, S } = B();
    const kn = id => (S.classes.find(k => k.id === id) || {}).name || '?';
    return `<div class="wrap bed">
      <section class="card"><h2 class="h">📝 Bedömning</h2>
        <p class="small muted">Elevtexter anonymiseras här på datorn och skickas som ett paket till Claude för bedömning. Nyckeln mellan kod och elev stannar här. Svaret klistras in igen och kan skrivas till Obsidian.</p>
        <div class="row gap wrap"><button class="btn primary" data-bed="new" ${S.classes.length ? '' : 'disabled'}>+ Ny bedömning</button><button class="btn" data-bed="newform" ${S.classes.length ? '' : 'disabled'} title="Feedback under pågående arbete, utan betyg">+ Ny formativ feedback</button></div>
        <p class="small muted"><b>Bedömning</b> ger betyg, nivå och feedback. <b>Formativ feedback</b> markerar fel med koderna i Writing checklist, så att eleven själv får rätta – inget betyg.</p>
      </section>
      ${tasks.length ? `<section class="card"><h3 class="h3">Uppgifter</h3><div class="bed-list">${tasks.slice().sort((a, b) => (b.updated || b.created).localeCompare(a.updated || a.created)).map(t => `<button class="bed-item" data-bed-open="${t.id}"><b>${isForm(t) ? '🖊️ ' : ''}${esc(t.name || 'Namnlös uppgift')}${isForm(t) ? ` <span class="tag">formativ · ${isPar(t) ? 'Paragraphs' : 'Writing checklist'}</span>` : ''}</b><span class="small muted">${esc(kn(t.classId))} · ${t.subs.length} texter · ${esc(new Date(t.created).toLocaleDateString('sv-SE'))}</span></button>`).join('')}</div></section>` : ''}
    </div>`;
  }
  function subList(t, k, anon) {
    const { esc } = B();
    const opts = sel => `<option value="">– välj elev –</option>${k ? k.students.slice().sort((a, b) => (a.fullName || a.name).localeCompare(b.fullName || b.name, 'sv')).map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.fullName || s.name)}</option>`).join('') : ''}<option value="skip" ${sel === 'skip' ? 'selected' : ''}>Hoppa över</option>`;
    return `<div class="bed-subs">${anon.slice().sort((a, b) => a.s.code.localeCompare(b.s.code)).map(({ s, a }) => `
      <details class="bed-sub ${s.skip ? 'skipped' : ''}" data-bed-sub="${s.id}" ${st.open[s.id] ? 'open' : ''}>
        <summary><span class="code">${s.code}</span>
          <select data-bed-sid="${s.id}" class="${s.sid || s.skip ? '' : 'need'}">${opts(s.skip ? 'skip' : s.sid)}</select>
          <span class="small muted">${esc(s.file || s.name || '')}${s.how === 'gissat' ? ' <span class="tag warn-tag">gissad</span>' : ''}</span>
          <span class="small">${s.studentWords || 0} ord</span>
          ${a.nFlag ? `<span class="tag warn-tag">${a.nFlag} att kolla</span>` : ''}${a.nSens ? `<span class="tag bad-tag">${a.nSens} känslig</span>` : ''}
          <button class="xbtn" data-bed-rmsub="${s.id}" title="Ta bort texten">×</button></summary>
        <div class="bed-preview">${previewHTML(t, a)}</div>
      </details>`).join('')}</div>`;
  }
  function previewHTML(t, a) {
    const { esc } = B();
    // Flera frågor i rad visas som en enda grå ruta
    const parts = [];
    a.parts.forEach(p => { const last = parts[parts.length - 1]; if (p.q && last && last.qs) last.qs.push(p.q); else parts.push(p.q ? { qs: [p.q] } : p); });
    return parts.map(p => {
      if (p.qs) {
        const qs = p.qs.map(id => t.questions.find(x => x.id === id)).filter(Boolean);
        const tip = qs.map(q => `${q.id}: ${q.text}`).join('\n');
        const label = qs.length === 1 ? `⟦${qs[0].id}⟧ ${esc(qs[0].text.slice(0, 80))}${qs[0].text.length > 80 ? '…' : ''}` : `⟦${qs[0].id}⟧ … ⟦${qs[qs.length - 1].id}⟧ <span class="small">${qs.length} frågor ur uppgiften</span>`;
        return `<div class="an-q" title="${esc(tip)}">${label}</div>`;
      }
      return `<p>${p.sents.map(x => {
        const inner = x.segs.map(g => {
          if (!g.kind) return esc(g.t);
          if (g.kind === 'flag' || g.kind === 'kept') return `<span class="${g.kind === 'flag' ? 'an-flag' : 'an-kept'}" data-bed-word="${esc(g.low)}" title="Skickas som det står – klicka för att byta mot [Name]">${esc(g.t)}</span>`;
          return `<span class="an-rep" data-bed-word="${esc(g.low)}" title="${esc(g.t)} – klicka för att byta">${esc(g.repl + (g.poss || ''))}</span>`;
        }).join('');
        if (x.sens || x.drop) return `<span class="an-sens ${x.drop ? 'dropped' : ''}">${inner} <button class="an-sbtn" data-bed-sent="${x.h}" data-sens="${x.sens ? 1 : 0}">${x.drop ? '↺ Behåll' : '✕ Ta bort'}</button></span>`;
        return inner;
      }).join(' ')}</p>`;
    }).join('');
  }
  function pkgCard(t) {
    const { esc } = B();
    const ready = t.subs.filter(s => !s.skip);
    const missing = ready.filter(s => !s.sid).length;
    const pk = packages(t);
    const hasReply = !!(t.reply && ready.some(s => !needsReply(t, s)));
    const nNew = ready.filter(s => needsReply(t, s)).length;
    loadGrades(t).then(changed => { if (changed) B().render(); });
    const withG = ready.filter(s => gradesOf(s.sid).length).length;
    return `<section class="card"><h3 class="h3">4. Paket till Claude</h3>
      <p class="small muted">${withG ? `Betyg från elevfilerna (<i>tidigare betyg</i>, <i>prognosbetyg</i>) följer med för ${withG} av ${ready.length} elever – bara bokstaven, som jämförelse.` : `Finns fälten <i>tidigare betyg</i> eller <i>prognosbetyg</i> i elevfilerna följer betyget med som jämförelse (bara bokstaven).`} Elevens tidigare bedömda texter följer också med (bara nivåerna).</p>
      ${missing ? `<p class="warn-text small">${missing} ${missing === 1 ? 'text saknar' : 'texter saknar'} elev. De följer ändå med i paketet, men svaret kan inte kopplas till någon elev förrän du har valt.</p>` : ''}
      <div class="row gap wrap"><label class="field">Texter per paket <input type="number" class="numin" min="1" max="40" data-bedf="perPackage" value="${t.perPackage || 10}"></label>
        <span class="small muted">${subOn(t) ? nNew : ready.length} texter → ${pk.length} ${pk.length === 1 ? 'paket' : 'paket'}. Klistra in paketen i samma chatt, i ordning.</span></div>
      ${hasReply ? `<div class="bed-order"><label class="check"><input type="checkbox" data-bedpkgnew ${t.pkgOnlyNew ? 'checked' : ''}> Bara texter som saknar svar eller har ändrats efter svaret <b>(${nNew} st)</b> <span class="small muted">– de andra behåller sina svar, och ingen ny klassanalys beställs</span></label></div>${t.pkgOnlyNew && !nNew ? '<p class="small muted">Alla texter har svar – inget att skicka.</p>' : ''}` : ''}
      <div class="bed-pkgs">${pk.map((p, i) => `<div class="bed-pkg"><div class="row between wrap"><b>Paket ${i + 1}${pk.length > 1 ? ` av ${pk.length}` : ''}</b> <span class="small muted">${p.length.toLocaleString('sv-SE')} tecken</span>
        <span class="row gap"><button class="btn small-btn" data-bed-showpkg="${i}">${st.pkgOpen === i ? 'Dölj' : 'Visa'}</button><button class="btn primary small-btn" data-bed-copy="${i}">📋 Kopiera</button>${t.sent && t.sent[i] ? '<span class="tag">kopierat</span>' : ''}</span></div>
        ${st.pkgOpen === i ? `<textarea class="res-paste" rows="16" readonly>${esc(p)}</textarea>` : ''}</div>`).join('')}</div>
      <p class="small muted">Paketet innehåller inga namn, ingen klass och ingen e-post – bara koder (T01 …). Kontrollera de gula orden ovan innan du kopierar.</p>
    </section>`;
  }

  // ---------- Händelser ----------
  function cycle(t, w) {
    const A = t.anon, order = ['[Name]', '[Place]', '[Other]'];
    if (A.replace[w]) { const i = order.indexOf(A.replace[w]); if (i < order.length - 1) A.replace[w] = order[i + 1]; else { delete A.replace[w]; A.keep[w] = true; } }
    else if (A.keep[w]) { delete A.keep[w]; A.replace[w] = '[Name]'; }
    else {
      // automatiskt ersatt eller flaggat: ta reda på vilket
      const roster = nameIndex(t);
      const auto = roster.has(w) || SV_SET.has(w);
      if (auto) A.replace[w] = '[Place]'; else A.replace[w] = '[Name]';
    }
    persist(t);
  }
  function onClick(e) {
    const tg = e.target;
    const t = cur();
    const ae = tg.closest('[data-bed-areaedit]');
    if (ae) { e.preventDefault(); const c = customAreas().find(x => x.id === ae.dataset.bedAreaedit); if (c) { st.newArea = JSON.parse(JSON.stringify(c)); B().render(); } return true; }
    const ad = tg.closest('[data-bed-areadel]');
    if (ad) {
      e.preventDefault();
      const c = customAreas().find(x => x.id === ad.dataset.bedAreadel);
      if (c && confirm(`Ta bort fokusområdet "${c.name}"? Uppgifter som redan använt det behåller sina svar.`)) { cfgB().areas = customAreas().filter(x => x.id !== c.id); B().save(); B().render(); }
      return true;
    }
    const a = tg.closest('[data-bed]');
    if (a) {
      const act = a.dataset.bed;
      if (act === 'new') { newTask(); B().render(); }
      if (act === 'newform') { newTask('formativ'); B().render(); }
      if (act === 'areanew') { st.newArea = {}; B().render(); }
      if (act === 'areacancel') { st.newArea = null; B().render(); }
      if (act === 'areasave') { const t2 = cur(); const id = saveArea(); if (id && t2 && !areaIdsOf(t2).includes(id)) { t2.areas = [...areaIdsOf(t2), id]; persist(t2); } if (id) B().toast('Fokusområdet är sparat och kan väljas i alla uppgifter.'); B().render(); }
      if (act === 'back') { st.taskId = null; B().render(); }
      if (act === 'delete' && t && confirm(`Ta bort uppgiften "${t.name || 'Namnlös'}" med alla texter? Det går inte att ångra.`)) { removeTask(t); st.taskId = null; B().render(); }
      if (act === 'paste' && t) doPaste(t);
      if (act === 'reply' && t) { const ta = document.querySelector('[data-bed-reply]'); const n = readReply(t, ta ? ta.value : ''); st.replyPaste = false; st.done = null; B().render(); B().toast(n ? `Svar inlästa för ${n} texter.` : 'Hittade inga block som börjar med === T01 === i texten.'); }
      if (act === 'replyopen') { st.replyPaste = true; B().render(); }
      if (act === 'replyclose') { st.replyPaste = false; B().render(); }
      if (act === 'write' && t) { readOpenRev(); writeAll(t); }
      if (act === 'connect') { if (window.Elevlogg && window.Elevlogg.setView) window.Elevlogg.setView('obsidian'); B().ui.tab = 'elevlogg'; B().render(); }
      if (act === 'allow') window.Obsidian.reconnect().then(() => B().render());
      if (act === 'addalways') { const i = document.querySelector('[data-bed-addalways]'), r = document.querySelector('[data-bed-addalwaysrepl]'); const w = (i.value || '').trim().toLowerCase(); if (w) { cfgB().always[w] = r.value; B().save(); B().render(); } }
      if (act === 'addword' && t) { const i = document.querySelector('[data-bed-addword]'), r = document.querySelector('[data-bed-addrepl]'); const w = (i.value || '').trim().toLowerCase(); if (w) { t.anon.replace[w] = r.value; delete t.anon.keep[w]; persist(t); B().render(); } }
      return true;
    }
    const op = tg.closest('[data-bed-open]'); if (op) { st.taskId = op.dataset.bedOpen; B().render(); return true; }
    if (!t) return false;
    const w = tg.closest('[data-bed-word]'); if (w) { e.preventDefault(); keepOpen(); cycle(t, w.dataset.bedWord); B().render(); return true; }
    const sb = tg.closest('[data-bed-sent]');
    if (sb) { e.preventDefault(); keepOpen(); const h = sb.dataset.bedSent; if (sb.dataset.sens === '1') { if (t.anon.sentKeep[h]) delete t.anon.sentKeep[h]; else t.anon.sentKeep[h] = true; } else { if (t.anon.sentDrop[h]) delete t.anon.sentDrop[h]; else t.anon.sentDrop[h] = true; } persist(t); B().render(); return true; }
    const rm = tg.closest('[data-bed-rmsub]'); if (rm) { e.preventDefault(); t.subs = t.subs.filter(s => s.id !== rm.dataset.bedRmsub); cleanAll(t); persist(t); B().render(); return true; }
    const ua = tg.closest('[data-bed-unalways]'); if (ua) { delete cfgB().always[ua.dataset.bedUnalways]; B().save(); B().render(); return true; }
    const sb2 = tg.closest('[data-bedstyle]'); if (sb2) { e.preventDefault(); cfgB().fbStyle = +sb2.dataset.bedstyle; B().save(); B().render(); return true; }
    const cf = tg.closest('[data-bed-copyfb]');
    if (cf) { e.preventDefault(); const it = t.reply && t.reply.items[cf.dataset.bedCopyfb]; if (it && navigator.clipboard) { const l = fbStyle(); if (l >= 3) copyRich(fbText(it), 'Feedbacken är kopierad (formaterad) – klistra in i elevens dokument.'); else navigator.clipboard.writeText(fbVariant(it, l)).then(() => B().toast(`Feedbacken är kopierad (stil ${l}: ${FB_STYLES[l - 1][1].toLowerCase()}).`), () => B().toast('Kunde inte kopiera.')); } return true; }
    if (tg.closest('summary') && tg.closest('details[data-bed-rev]') && !tg.closest('select,input,button')) { const dd = tg.closest('details[data-bed-rev]'); setTimeout(() => { st.revOpen = st.revOpen || {}; st.revOpen[dd.dataset.bedRev] = dd.open; }, 0); }
    const uw = tg.closest('[data-bed-unword]'); if (uw) { delete t.anon.replace[uw.dataset.bedUnword]; delete t.anon.keep[uw.dataset.bedUnword]; persist(t); B().render(); return true; }
    const sp = tg.closest('[data-bed-showpkg]'); if (sp) { const i = +sp.dataset.bedShowpkg; st.pkgOpen = st.pkgOpen === i ? false : i; B().render(); return true; }
    const cp = tg.closest('[data-bed-copy]');
    if (cp) {
      const i = +cp.dataset.bedCopy; const p = packages(t)[i];
      const fail = () => { st.pkgOpen = i; B().render(); B().toast('Kunde inte kopiera automatiskt – markera texten i rutan och kopiera.'); };
      if (!navigator.clipboard) fail();
      else navigator.clipboard.writeText(p).then(() => { t.sent = t.sent || {}; t.sent[i] = new Date().toISOString(); persist(t); B().toast(`Paket ${i + 1} är kopierat – klistra in det hos Claude.`); B().render(); }, fail);
      return true;
    }
    if (tg.closest('summary') && !tg.closest('select')) { const d = tg.closest('details[data-bed-sub]'); if (d) setTimeout(() => { st.open[d.dataset.bedSub] = d.open; }, 0); }
    return false;
  }
  // Textrutor i granskningen sparas vid 'change' – se till att det senast skrivna också följer med
  function readOpenRev() { document.querySelectorAll('[data-bedr]').forEach(el => { if (el === document.activeElement) el.dispatchEvent(new Event('change', { bubbles: true })); }); }
  function keepOpen() { document.querySelectorAll('details[data-bed-sub]').forEach(d => { st.open[d.dataset.bedSub] = d.open; }); }
  function doPaste(t) {
    const ta = document.querySelector('[data-bed-paste]');
    const raw = ta ? ta.value : '';
    if (!raw.trim()) { B().toast('Klistra in en text först.'); return; }
    const k = klassOf(t);
    let subs, how;
    if (/^\s*Uppgift\s*:/m.test(raw) && /^\s*Elev\s*:/m.test(raw)) {
      parseTrelson.teacher = null; parseTrelson.schools = null;
      const r = parseTrelson(raw); subs = r.subs; how = 'Trelson';
      if (parseTrelson.teacher) t.anon.keep[parseTrelson.teacher.toLowerCase()] = true;   // lärarens förnamn behöver inte bytas ut
      // Skolans namn (t.ex. Ölyckeskolan → även "ölycke") byts alltid ut, i alla uppgifter
      if (parseTrelson.schools) parseTrelson.schools.forEach(sc => { const l = sc.toLowerCase(); const A = cfgB().always; A[l] = '[School]'; const stem = l.replace(/skolan$|skola$/, ''); if (stem.length >= 3 && stem !== l) A[stem] = '[School]'; B().save(); });
      if (!t.name && r.taskName) t.name = r.taskName.replace(/\s+\S*\d[A-Za-zÅÄÖåäö]?\s+\S+$/, '').trim() || r.taskName;
    } else {
      subs = parseNamed(raw, k); how = 'namn';
      if (!subs) {
        const sid = st.pasteSid;
        if (!sid) { B().toast('Välj vilken elev texten är från – eller klistra in med elevens namn på en egen rad före varje text.'); return; }
        const s = studentOf(sid);
        subs = [{ source: 'inklistrat', name: s ? (s.fullName || s.name) : '', sid, raw }]; how = 'en text';
        st.pasteSid = '';
      }
    }
    if (!subs.length) { B().toast('Hittade inga texter.'); return; }
    addSubs(t, subs);
    B().render();
    B().toast(`${subs.length} ${subs.length === 1 ? 'text' : 'texter'} inlästa (${how}).`);
  }
  async function onFiles(t, files) {
    const res = await readFiles(files);
    const ok = res.filter(r => r.text && r.text.trim());
    const subs = ok.map(r => ({ source: 'fil', file: r.file, raw: r.text, name: '' }));
    if (subs.length) addSubs(t, subs);
    B().render();
    const bad = res.filter(r => r.error || r.skipped);
    B().toast(`${subs.length} ${subs.length === 1 ? 'text' : 'texter'} inlästa${bad.length ? ` – ${bad.length} filer hoppades över (bara Word, txt och zip går att läsa)` : ''}.`);
  }
  function onChange(e) {
    const tg = e.target, t = cur();
    if (!t) return false;
    if (tg.matches('[data-bed-files]')) { onFiles(t, [...tg.files]); return true; }
    if (tg.matches('[data-bed-pastesid]')) { st.pasteSid = tg.value; return true; }
    if (tg.matches('[data-bedpkgnew]')) { t.pkgOnlyNew = tg.checked; persist(t); B().render(); return true; }
    if (tg.matches('[data-bedcopyfrom]')) {
      const src = tasks.find(x => x.id === tg.value);
      if (copyFrom(t, src)) B().toast(`Hämtat från ${taskLabel(src)}. Ändra det som skiljer för den här klassen.`);
      B().render(); return true;
    }
    if (tg.matches('[data-bedf]')) {
      const f = tg.dataset.bedf;
      // Namnet på en tidigare uppgift – fyll i resten om fälten är tomma
      if (f === 'name' && !t.instruction && !t.textType) {
        const src = prevTasks(t).find(x => (x.name || '').trim().toLowerCase() === tg.value.trim().toLowerCase());
        if (src) { copyFrom(t, src); B().toast(`Uppgiftsbeskrivningen hämtades från ${taskLabel(src)}.`); B().render(); return true; }
      }
      t[f] = f === 'perPackage' ? Math.max(1, +tg.value || 10) : tg.value;
      if (f === 'classId') { t.stage = guessStage(klassOf(t)); t.subs.forEach(s => { if (s.how !== 'vald') { delete s.sid; delete s.how; } }); matchSubs(t.subs.filter(s => !s.file), klassOf(t)); t.subs.filter(s => s.file).forEach(s => guessFromFile(s, klassOf(t))); }
      if (f === 'instruction') cleanAll(t);
      persist(t); B().render(); return true;
    }
    if (tg.matches('[data-bedr]')) {
      const [code, f] = tg.dataset.bedr.split('|');
      if (code === 'KLASS') { t.reply.klass = tg.value; persist(t); return true; }
      const it = t.reply && t.reply.items[code]; if (!it) return true;
      if (f === 'aidec') { it.aiDec = tg.value; persist(t); B().render(); return true; }
      if (f === 'done') { it.done = tg.value; if (tg.value === 'ja') delete it.thin; it.edited = true; persist(t); B().render(); return true; }
      if (f === 'langgrade' || f === 'langlevel') { it.lang = it.lang || { grade: '', level: null }; if (f === 'langgrade') it.lang.grade = tg.value; else it.lang.level = tg.value === '' ? null : Math.max(1, Math.min(10, +tg.value)); it.edited = true; persist(t); return true; }
      if (f.startsWith('part:')) { it.parts = it.parts || {}; it.parts[f.slice(5)] = tg.value === '' ? null : Math.max(0, Math.min(2, +tg.value)); }
      else if (f.startsWith('area:')) { it.areas = it.areas || {}; const n = tg.value === '' ? null : Math.max(0, Math.min(3, +tg.value)); it.areas[f.slice(5)] = n; }
      else if (f === 'level') it.level = tg.value === '' ? null : Math.max(1, Math.min(10, +tg.value));
      else it[f] = tg.value;
      it.edited = true; persist(t); if (isForm(t) && (f === 'feedback' || f === 'praise')) B().render(); return true;
    }
    if (tg.matches('[data-bedset]')) { cfgB()[tg.dataset.bedset] = tg.value.trim() || 'Bedömningar'; B().save(); B().render(); return true; }
    if (tg.matches('[data-bedw]')) { t[tg.dataset.bedw] = tg.checked; persist(t); B().render(); return true; }
    if (tg.matches('[data-bed-closed]')) { readOpenRev(); st.closedOk = tg.checked; B().render(); return true; }
    if (tg.matches('[data-bedmode]')) { t.mode = tg.value || undefined; if (isForm(t)) fbOf(t); persist(t); B().render(); return true; }
    if (tg.matches('[data-bedarea]')) {
      const id = tg.dataset.bedarea, cur = areaIdsOf(t);
      t.areas = tg.checked ? [...cur.filter(x => x !== id), id].sort((a2, b2) => allAreaIds().indexOf(a2) - allAreaIds().indexOf(b2)) : cur.filter(x => x !== id);
      persist(t); B().render(); return true;
    }
    if (tg.matches('[data-bedfbs]')) { fbOf(t)[tg.dataset.bedfbs] = tg.value; persist(t); B().render(); return true; }
    if (tg.matches('[data-bedfb]')) {
      const f = fbOf(t), key = tg.dataset.bedfb;
      if (key.startsWith('code:')) f.codes[key.slice(5)] = tg.checked;
      else if (key === 'max') f.max = Math.max(1, Math.min(20, +tg.value || 8));
      else f[key] = tg.checked;
      persist(t); B().render(); return true;
    }
    if (tg.matches('[data-bedo]')) { const f = tg.dataset.bedo; t.order[f] = tg.type === 'checkbox' ? tg.checked : tg.type === 'number' ? Math.max(0, +tg.value || 0) : tg.value; persist(t); B().render(); return true; }
    if (tg.matches('[data-bed-sid]')) {
      keepOpen();
      const s = t.subs.find(x => x.id === tg.dataset.bedSid); if (!s) return true;
      if (tg.value === 'skip') { s.skip = true; delete s.sid; }
      else { s.skip = false; s.sid = tg.value || undefined; s.how = 'vald'; const p = studentOf(s.sid); if (p && !s.file) s.name = p.fullName || p.name; }
      // Samma elev på två texter. Har den andra texten redan ett svar, och den här inget, är den här en ny version:
      // den tar över den gamla kodens plats (svaret märks som gammalt) och den gamla texten tas bort.
      // Annars blir den andra texten utan elev (en rättad koppling).
      if (s.sid) {
        const items = (t.reply && t.reply.items) || {};
        t.subs.filter(o => o !== s && o.sid === s.sid).forEach(o => {
          if (items[o.code] && !items[s.code]) {
            if (String(o.raw || '').trim() !== String(s.raw || '').trim()) items[o.code].stale = true;
            s.code = o.code; s.id = o.id;
            t.subs = t.subs.filter(x => x !== o);
          } else { delete o.sid; o.how = ''; }
        });
      }
      persist(t); B().render(); return true;
    }
    return false;
  }

  window.Bedomning = { marks, feedbackMd, init, render, onClick, onChange, parseTrelson, cleanAll, anonSub, nameIndex, packages, parseReply, readReply, assessmentMd, _all: () => tasks, replaceAll, _st: st, _addSubs: addSubs, _new: newTask, readFiles, unzip };
  init();
})();
