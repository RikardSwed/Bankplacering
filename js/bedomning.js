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
  function newTask() {
    const S = B().S;
    const k = S.classes.find(x => x.id === (B().ui.lastClass || '')) || S.classes[0] || null;
    const t = {
      id: B().uid(), created: new Date().toISOString(), name: '', classId: k ? k.id : null, stage: guessStage(k), textType: '', instruction: '', focus: '',
      order: { grade: true, level: true, studentFb: 'kort', strengths: 2, improve: 1, quotes: true, example: true, studentLang: 'engelska', teacher: true, klass: true },
      subs: [], questions: [], anon: { replace: {}, keep: {}, sentKeep: {}, sentDrop: {} }, perPackage: 10, sent: {}
    };
    tasks.unshift(t); st.taskId = t.id; persist(t);
    return t;
  }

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
    return { name: ci > 0 ? toks.slice(0, ci).join(' ') : s, klass: ci > 0 ? toks[ci] : '', email };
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
    const qList = [];
    // En fråga känns igen på sin första rad (svaret kan ha skrivits in mitt i frågan)
    const qFor = (text, first) => {
      let key = norm(first || text);
      if (!qByKey.has(key) && key.length >= 20) { const k2 = [...qByKey.keys()].find(k => k.length >= 20 && (k.startsWith(key) || key.startsWith(k))); if (k2) key = k2; }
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
    const used = new Set(t.subs.map(s => s.code).filter(Boolean));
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
    // Samma elev igen → ersätt den gamla texten
    subs.forEach(s => { if (s.sid) t.subs = t.subs.filter(o => o.sid !== s.sid); });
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
  const SENS = /\b(dyslexi\w*|dyslex\w*|adhd|add|autis\w*|asperger\w*|diagnos\w*|depress\w*|anxiety|ångest|panic attacks?|medicin\w*|medication|therap\w*|psycholog\w*|psykolog\w*|bup|cancer|diabet\w*|epileps\w*|died|dead|passed away|funeral|divorc\w*|skilda|separated|social services|socialtjänst\w*|abuse\w*|bullied|bullying|mobbad|self[- ]harm)\b/i;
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
    if (o.studentFb && o.studentFb !== 'ingen') {
      const tp = TEMPLATES[o.studentFb] || TEMPLATES.kort;
      const ns = o.studentFb === 'egen' ? o.strengths : tp.strengths, ni = o.studentFb === 'egen' ? o.improve : tp.improve;
      let d = tp.byArea ? `för vart och ett av områdena ${AREAS.join(', ')}: ${ns} styrka och ${ni} att utveckla` : `${ns} styrkor och ${ni} ${ni === 1 ? 'sak' : 'saker'} att utveckla`;
      if (tp.focusOnly) d += ` – bara inom fokus: ${t.focus || '(se fokus)'}`;
      L.push(`- **Elevfeedback** på ${o.studentLang || 'engelska'}, riktad direkt till eleven ("you"), enkel och personlig (inte AI-ton): ${d}.${o.quotes ? ' Citera kort ur elevens text.' : ''}${o.example ? ' Avsluta med *Next step*: en mening ur elevens text och en förbättrad version.' : ''}`);
    }
    if (o.teacher) L.push('- **Lärarkommentar** på svenska: diagnos per område (0–3), vad eleven behöver, var bedömningen är osäker, och om något i texten bör lyftas med eleven.');
    if (o.klass) L.push('- **Klassanalys** efter sista paketet: fördelning av betyg, vanligaste utvecklingsområden och styrkor per område, 3–5 anonymiserade exempelmeningar att använda i genomgångar, och förslag på nästa lektionsfokus.');
    return L.join('\n');
  }
  const FORMAT = `=== T01 ===
Betyg: C
Nivå: 6
Säkerhet: hög | medel | låg
Områden: Content & task 2; Structure & flow 2; Sentences & grammar 1; Words & spelling 2
Elevtext: (bara om något är oklart – t.ex. var eleven skrivit mellan frågorna)
--- Motivering ---
…
--- Elevfeedback ---
…
--- Lärarkommentar ---
…
(=== KLASS === sist, om klassanalys är beställd)`;
  function packages(t) {
    const roster = nameIndex(t);
    const subs = t.subs.filter(s => s.sid !== 'skip' && !s.skip).slice().sort((a, b) => a.code.localeCompare(b.code));
    const per = Math.max(1, t.perPackage || 10);
    const chunks = []; for (let i = 0; i < subs.length; i += per) chunks.push(subs.slice(i, i + per));
    const pos = POS[t.stage];
    const usedQ = new Set();
    const bodies = chunks.map(ch => ch.map(s => { const a = anonSub(t, s, roster); (a.text.match(/⟦Q\d+⟧/g) || []).forEach(x => usedQ.add(x.slice(1, -1))); return `=== ${s.code} === (ca ${s.studentWords || 0} ord elevtext)\n${a.text}`; }).join('\n\n'));
    const qs = t.questions.filter(q => usedQ.has(q.id));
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
${orderLines(t)}

**Om texterna:** namn är ersatta med [Name], och läraren kan ha ersatt eller tagit bort annat ([Place], [removed by teacher]). Radbrytningar och stycken kan vara rekonstruerade från PDF – var försiktig med att bedöma styckeindelning.${chunks.length > 1 && i < chunks.length - 1 ? ' Fler paket kommer – vänta med klassanalysen till sista paketet.' : ''}

**Svara exakt i det här formatet, ett block per text:**
${FORMAT}

### TEXTER
`;
      return head + bodies[i];
    });
  }

  // ---------- Vy ----------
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
      <section class="card"><h2 class="h">📝 ${esc(t.name || 'Ny uppgift')}</h2>
        <h3 class="h3">1. Uppgift</h3>
        <div class="row gap wrap">
          <label class="field grow">Namn <input data-bedf="name" value="${esc(t.name)}" placeholder="t.ex. A letter to my teacher"></label>
          <label class="field">Klass <select data-bedf="classId">${S.classes.map(x => `<option value="${x.id}" ${x.id === t.classId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
          <label class="field">Årskurs och termin <select data-bedf="stage">${STAGES.map(([v2, l]) => `<option value="${v2}" ${v2 === t.stage ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field">Texttyp <input data-bedf="textType" value="${esc(t.textType)}" placeholder="t.ex. brev, berättelse, argumenterande"></label>
        </div>
        <label class="field">Uppgiftsbeskrivning <span class="small muted">– klistra in det eleverna fick. Följer med i paketet. Frågor som står i elevernas dokument känns då igen ännu bättre.</span><textarea data-bedf="instruction" rows="5">${esc(t.instruction)}</textarea></label>
        <label class="field">Fokus i undervisningen <span class="small muted">(valfritt, t.ex. "linking words, paragraphs")</span><input data-bedf="focus" value="${esc(t.focus)}"></label>
        <h4>Vad vill du ha tillbaka?</h4>
        <div class="bed-order">
          <label class="check"><input type="checkbox" data-bedo="grade" ${o.grade ? 'checked' : ''}> Betyg och nivå (1–10) med motivering</label>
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
        ${Object.keys(t.anon.replace).length || Object.keys(t.anon.keep).length ? `<p class="small">${Object.entries(t.anon.replace).map(([w, r]) => `<span class="chip">${esc(w)} → ${esc(r)} <button class="xbtn" data-bed-unword="${esc(w)}">×</button></span>`).join(' ')} ${Object.keys(t.anon.keep).map(w => `<span class="chip">${esc(w)} (behålls) <button class="xbtn" data-bed-unword="${esc(w)}">×</button></span>`).join(' ')}</p>` : ''}
      </section>` : ''}
      ${t.subs.length ? pkgCard(t) : ''}
      <section class="card muted-card"><h3 class="h3">5. Klistra in Claudes svar</h3><p class="small muted">Kommer i nästa version: svaret kopplas till eleverna med nyckeln, du granskar, och appen skriver en bedömningsfil per elev och en nivåsiffra i elevfilen i Obsidian.</p></section>
    </div>`;
  }
  function listView() {
    const { esc, S } = B();
    const kn = id => (S.classes.find(k => k.id === id) || {}).name || '?';
    return `<div class="wrap bed">
      <section class="card"><h2 class="h">📝 Bedömning</h2>
        <p class="small muted">Elevtexter anonymiseras här på datorn och skickas som ett paket till Claude för bedömning. Nyckeln mellan kod och elev stannar här. Svaret klistras in igen och kan skrivas till Obsidian.</p>
        <button class="btn primary" data-bed="new" ${S.classes.length ? '' : 'disabled'}>+ Ny uppgift</button>
      </section>
      ${tasks.length ? `<section class="card"><h3 class="h3">Uppgifter</h3><div class="bed-list">${tasks.slice().sort((a, b) => (b.updated || b.created).localeCompare(a.updated || a.created)).map(t => `<button class="bed-item" data-bed-open="${t.id}"><b>${esc(t.name || 'Namnlös uppgift')}</b><span class="small muted">${esc(kn(t.classId))} · ${t.subs.length} texter · ${esc(new Date(t.created).toLocaleDateString('sv-SE'))}</span></button>`).join('')}</div></section>` : ''}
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
    return `<section class="card"><h3 class="h3">4. Paket till Claude</h3>
      ${missing ? `<p class="warn-text small">${missing} ${missing === 1 ? 'text saknar' : 'texter saknar'} elev. De följer ändå med i paketet, men svaret kan inte kopplas till någon elev förrän du har valt.</p>` : ''}
      <div class="row gap wrap"><label class="field">Texter per paket <input type="number" class="numin" min="1" max="40" data-bedf="perPackage" value="${t.perPackage || 10}"></label>
        <span class="small muted">${ready.length} texter → ${pk.length} ${pk.length === 1 ? 'paket' : 'paket'}. Klistra in paketen i samma chatt, i ordning.</span></div>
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
    const a = tg.closest('[data-bed]');
    if (a) {
      const act = a.dataset.bed;
      if (act === 'new') { newTask(); B().render(); }
      if (act === 'back') { st.taskId = null; B().render(); }
      if (act === 'delete' && t && confirm(`Ta bort uppgiften "${t.name || 'Namnlös'}" med alla texter? Det går inte att ångra.`)) { removeTask(t); st.taskId = null; B().render(); }
      if (act === 'paste' && t) doPaste(t);
      if (act === 'addword' && t) { const i = document.querySelector('[data-bed-addword]'), r = document.querySelector('[data-bed-addrepl]'); const w = (i.value || '').trim().toLowerCase(); if (w) { t.anon.replace[w] = r.value; delete t.anon.keep[w]; persist(t); B().render(); } }
      return true;
    }
    const op = tg.closest('[data-bed-open]'); if (op) { st.taskId = op.dataset.bedOpen; B().render(); return true; }
    if (!t) return false;
    const w = tg.closest('[data-bed-word]'); if (w) { e.preventDefault(); keepOpen(); cycle(t, w.dataset.bedWord); B().render(); return true; }
    const sb = tg.closest('[data-bed-sent]');
    if (sb) { e.preventDefault(); keepOpen(); const h = sb.dataset.bedSent; if (sb.dataset.sens === '1') { if (t.anon.sentKeep[h]) delete t.anon.sentKeep[h]; else t.anon.sentKeep[h] = true; } else { if (t.anon.sentDrop[h]) delete t.anon.sentDrop[h]; else t.anon.sentDrop[h] = true; } persist(t); B().render(); return true; }
    const rm = tg.closest('[data-bed-rmsub]'); if (rm) { e.preventDefault(); t.subs = t.subs.filter(s => s.id !== rm.dataset.bedRmsub); cleanAll(t); persist(t); B().render(); return true; }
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
  function keepOpen() { document.querySelectorAll('details[data-bed-sub]').forEach(d => { st.open[d.dataset.bedSub] = d.open; }); }
  function doPaste(t) {
    const ta = document.querySelector('[data-bed-paste]');
    const raw = ta ? ta.value : '';
    if (!raw.trim()) { B().toast('Klistra in en text först.'); return; }
    const k = klassOf(t);
    let subs, how;
    if (/^\s*Uppgift\s*:/m.test(raw) && /^\s*Elev\s*:/m.test(raw)) {
      parseTrelson.teacher = null;
      const r = parseTrelson(raw); subs = r.subs; how = 'Trelson';
      if (parseTrelson.teacher) t.anon.keep[parseTrelson.teacher.toLowerCase()] = true;   // lärarens förnamn behöver inte bytas ut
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
    if (tg.matches('[data-bedf]')) {
      const f = tg.dataset.bedf;
      t[f] = f === 'perPackage' ? Math.max(1, +tg.value || 10) : tg.value;
      if (f === 'classId') { t.stage = guessStage(klassOf(t)); t.subs.forEach(s => { if (s.how !== 'vald') { delete s.sid; delete s.how; } }); matchSubs(t.subs.filter(s => !s.file), klassOf(t)); t.subs.filter(s => s.file).forEach(s => guessFromFile(s, klassOf(t))); }
      if (f === 'instruction') cleanAll(t);
      persist(t); B().render(); return true;
    }
    if (tg.matches('[data-bedo]')) { const f = tg.dataset.bedo; t.order[f] = tg.type === 'checkbox' ? tg.checked : tg.type === 'number' ? Math.max(0, +tg.value || 0) : tg.value; persist(t); B().render(); return true; }
    if (tg.matches('[data-bed-sid]')) {
      keepOpen();
      const s = t.subs.find(x => x.id === tg.dataset.bedSid); if (!s) return true;
      if (tg.value === 'skip') { s.skip = true; delete s.sid; }
      else { s.skip = false; s.sid = tg.value || undefined; s.how = 'vald'; const p = studentOf(s.sid); if (p && !s.file) s.name = p.fullName || p.name; }
      // samma elev på två texter: den andra blir utan elev
      if (s.sid) t.subs.forEach(o => { if (o !== s && o.sid === s.sid) { delete o.sid; o.how = ''; } });
      persist(t); B().render(); return true;
    }
    return false;
  }

  window.Bedomning = { init, render, onClick, onChange, parseTrelson, cleanAll, anonSub, nameIndex, packages, _all: () => tasks, replaceAll, _st: st, _addSubs: addSubs, _new: newTask, readFiles, unzip };
  init();
})();
