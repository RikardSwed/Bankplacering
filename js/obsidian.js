/* Koppling till ett Obsidian-valv på datorn (Chrome/Edge: File System Access).
   - Läser elevfiler (typ: elev). Skriver bara i dem från Resultat-delen – ett fält i taget, efter förhandsgranskning,
     och med en kopia av filen först (vault.backupStudentFile).
   - Skriver egna loggfiler (typ: elevlogg) i en egen mapp i valvet.
   - Känsliga fält (personnummer, diagnoser, kontaktuppgifter, betyg) läses inte in om de inte valts. */
(function () {
  'use strict';
  const B = () => window.BP;

  // ---------- Valvets "handtag" sparas i IndexedDB så att kopplingen finns kvar ----------
  const DB_NAME = 'bankplacering-obsidian', STORE = 'kv';
  let root = null;          // FileSystemDirectoryHandle
  let perm = 'none';        // 'none' | 'prompt' | 'granted'
  let scan = null;          // { files: [{path, name, klass, grupp, keys}], at }
  let scanning = false;
  const cache = new Map();  // path -> { at, props } (bara tillåtna fält)
  const dirty = new Set();  // elev-id vars loggfil behöver skrivas
  const sessionOpen = new Set(); // vilka klasser som är utfällda

  function idb() {
    return new Promise((res, rej) => {
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    });
  }
  async function kvGet(key) { const db = await idb(); return new Promise(res => { const r = db.transaction(STORE).objectStore(STORE).get(key); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); }
  async function kvSet(key, val) { const db = await idb(); return new Promise(res => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(val, key); tx.oncomplete = () => res(); tx.onerror = () => res(); }); }
  async function kvDel(key) { const db = await idb(); return new Promise(res => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key); tx.oncomplete = () => res(); }); }

  const supported = () => typeof window.showDirectoryPicker === 'function';
  async function checkPerm(h, ask) {
    if (!h) return 'none';
    if (typeof h.queryPermission !== 'function') return 'granted';
    let p = await h.queryPermission({ mode: 'readwrite' });
    if (p !== 'granted' && ask) p = await h.requestPermission({ mode: 'readwrite' });
    return p === 'granted' ? 'granted' : 'prompt';
  }
  async function init() {
    try {
      root = await kvGet('vault');
      perm = await checkPerm(root, false);
      if (perm === 'granted') { await doScan(); flush(); backupIfPending(); }
    } catch (e) { root = null; perm = 'none'; }
    rerender();
  }
  async function connect() {
    const h = await window.showDirectoryPicker({ id: 'obsidian-vault', mode: 'readwrite' });
    await useHandle(h);
  }
  async function useHandle(h) {
    root = h; await kvSet('vault', h);
    perm = await checkPerm(h, true);
    cfg().vaultName = h.name;
    B().save();
    if (perm === 'granted') { await doScan(); flush(true); backupIfPending(true); }
    rerender();
  }
  async function reconnect() {
    perm = await checkPerm(root, true);
    if (perm === 'granted') { await doScan(); flush(); backupIfPending(); }
    rerender();
  }
  async function disconnect() { root = null; perm = 'none'; scan = null; cache.clear(); await kvDel('vault'); rerender(); }

  // ---------- Inställningar (i appens vanliga data) ----------
  // Fält som aldrig visas om du inte själv kryssar i dem
  const SENSITIVE = ['personnummer', 'diagnoser', 'telefon', 'e-post', 'epost', 'vårdnadshavare', 'tidigare betyg', 'siffra betyg då', 'prognosbetyg', 'siffra betyg nu', 'betyg', 'foto', 'adress'];
  const isSensitive = k => SENSITIVE.includes(String(k).toLowerCase().trim());
  const SKIP_KEYS = ['typ', 'klass', 'grupp', 'tags', 'aliases', 'cssclasses'];
  function cfg() {
    const S = B().S;
    if (!S.log) S.log = {};
    if (!S.log.obs) S.log.obs = { folder: 'Elevloggar', links: {}, logFiles: {}, fields: {}, writeLogs: true };
    const o = S.log.obs;
    o.links = o.links || {}; o.logFiles = o.logFiles || {}; o.fields = o.fields || {};
    return o;
  }
  // Ska fältet visas? Förvalt: ja – utom känsliga fält.
  const fieldOn = k => { const f = cfg().fields[k]; return f === undefined ? !isSensitive(k) : !!f; };

  // ---------- Läs frontmatter (YAML) ----------
  function parseFrontmatter(text) {
    const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\s*(\r?\n|$)/.exec(text);
    if (!m) return null;
    const lines = m[1].split(/\r?\n/);
    const out = {};
    const unq = v => { v = v.trim(); if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1); return v; };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const km = /^([^\s#][^:]*):\s*(.*)$/.exec(line);
      if (!km) continue;
      const key = km[1].trim();
      let val = km[2];
      if (/^[|>][-+]?\s*$/.test(val)) {               // block: | eller >
        const buf = [];
        while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || lines[i + 1] === '')) { buf.push(lines[++i].replace(/^\s{2}/, '')); }
        out[key] = buf.join(val.startsWith('>') ? ' ' : '\n').trim();
      } else if (val.trim() === '') {                  // lista på följande rader
        const items = [];
        while (i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) items.push(unq(lines[++i].replace(/^\s*-\s+/, '')));
        out[key] = items.length ? items : '';
      } else if (/^\[.*\]$/.test(val.trim())) {        // [a, b]
        out[key] = val.trim().slice(1, -1).split(',').map(unq).filter(Boolean);
      } else out[key] = unq(val);
    }
    return out;
  }
  const asText = v => (Array.isArray(v) ? v.join(', ') : String(v ?? '')).replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a).trim();
  const baseName = path => path.split('/').pop().replace(/\.md$/i, '');

  // ---------- Gå igenom valvet ----------
  async function* walk(dir, prefix) {
    for await (const [name, h] of dir.entries()) {
      if (name.startsWith('.') || name === cfg().folder) continue;
      const path = prefix ? prefix + '/' + name : name;
      if (h.kind === 'directory') yield* walk(h, path);
      else if (/\.md$/i.test(name)) yield { path, h };
    }
  }
  async function fileAt(path) {
    const parts = path.split('/');
    let d = root;
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
    return d.getFileHandle(parts[parts.length - 1]);
  }
  async function readProps(path, fileHandle) {
    const f = await (fileHandle || await fileAt(path)).getFile();
    const head = await f.slice(0, 16384).text();
    return parseFrontmatter(head);
  }
  async function doScan() {
    if (!root || scanning) return;
    scanning = true; rerender();
    const files = [], keys = new Set();
    try {
      for await (const { path, h } of walk(root, '')) {
        let fm = null;
        try { fm = await readProps(path, h); } catch (e) { continue; }
        if (!fm || String(fm.typ || '').toLowerCase().trim() !== 'elev') continue;
        Object.keys(fm).forEach(k => { if (!SKIP_KEYS.includes(k)) keys.add(k); });
        // Bara det som behövs för att matcha sparas – inga övriga fält
        files.push({ path, name: baseName(path), klass: asText(fm.klass), grupp: asText(fm.grupp) });
      }
      scan = { files, keys: [...keys], at: new Date().toISOString() };
    } catch (e) { scan = { files: [], keys: [], at: new Date().toISOString(), error: String(e.message || e) }; }
    scanning = false;
    rerender();
  }

  // Tillåtna fält för en elev, läses direkt från filen (sparas inte)
  async function fieldsFor(studentId) {
    const path = cfg().links[studentId];
    if (!path || perm !== 'granted' || !root) return null;
    try {
      const fm = await readProps(path);
      if (!fm) return { path, props: [] };
      const props = Object.entries(fm).filter(([k, v]) => !SKIP_KEYS.includes(k) && fieldOn(k) && asText(v)).map(([k, v]) => [k, asText(v)]);
      return { path, props };
    } catch (e) { return { path, error: 'Hittar inte filen – den kan ha flyttats eller bytt namn. Gör om kopplingen.' }; }
  }
  function openLink(path) {
    const vault = cfg().vaultName || (root && root.name) || '';
    return `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(path.replace(/\.md$/i, ''))}`;
  }

  // ---------- Matchning: Obsidian-fil ↔ elev i appen ----------
  function suggestions() {
    const { S } = B();
    const I = window.Import;
    const o = cfg();
    const linkedPaths = new Set(Object.values(o.links));
    const live = id => o.links[id] && (!scan || scan.files.some(f => f.path === o.links[id]));
    const all = S.classes.flatMap(k => k.students.map(s => ({ s, k })));
    return (scan ? scan.files : []).map(f => {
      const linked = Object.entries(o.links).find(([, p]) => p === f.path);
      if (linked) return { f, linkedId: linked[0] };
      const ks = S.classes.filter(k => f.klass && (I.classKey(k.name) === I.classKey(f.klass) || I.classKey(k.name).endsWith(I.classKey(f.klass))));
      const pool = (ks.length ? ks : S.classes);
      const studs = pool.flatMap(k => k.students).filter(s => !live(s.id));
      const aliases = Object.assign({}, ...pool.map(k => k.aliases || {}));
      const m = I.matcher(studs, aliases).match(f.name);
      const id = m && m.ids && m.ids.length === 1 ? m.ids[0] : null;
      return { f, suggestId: id, how: m && m.how, cands: (m && m.candidates || []).map(c => c.id), classIds: ks.map(k => k.id) };
    }).sort((a, b) => (a.linkedId ? 1 : 0) - (b.linkedId ? 1 : 0) || a.f.klass.localeCompare(b.f.klass, 'sv') || a.f.name.localeCompare(b.f.name, 'sv'));
  }

  // ---------- Klassvis: Obsidian-klass → klass i appen ----------
  const obsKey = f => (f.klass ? window.Import.classKey(f.klass) : '');
  function obsClasses() {
    const m = new Map();
    (scan ? scan.files : []).forEach(f => { const k = obsKey(f); if (!m.has(k)) m.set(k, { key: k, label: f.klass || '(utan klass)', files: [] }); m.get(k).files.push(f); });
    return [...m.values()].sort((a, b) => a.label.localeCompare(b.label, 'sv', { numeric: true }));
  }
  // Vilken klass i appen en Obsidian-klass hör till: ditt val, annars en klass med samma namn
  function targetOf(key) {
    const o = cfg(); o.classMap = o.classMap || {};
    if (o.classMap[key] !== undefined) return o.classMap[key];
    const I = window.Import;
    const k = key && B().S.classes.find(x => I.classKey(x.name) === key || I.classKey(x.name).endsWith(key));
    return k ? k.id : '';
  }
  // ---------- Namn: fullständigt namn sparas, men appen visar förnamnet ----------
  // Finns två med samma förnamn i klassen får de efternamnets första bokstav: "Alva B", "Alva E".
  const firstOf = n => String(n || '').trim().split(/\s+/)[0] || '';
  const initialOf = n => { const w = String(n || '').trim().split(/\s+/); return w.length > 1 ? w[w.length - 1][0].toUpperCase() : ''; };
  function shortNames(k) {
    const I = window.Import;
    const firstKey = st => I.nameKey(firstOf(st.fullName || st.name));
    const count = new Map();
    k.students.forEach(st => count.set(firstKey(st), (count.get(firstKey(st)) || 0) + 1));
    k.students.forEach(st => {
      if (!st.fullName || !st.autoName) return;
      const dup = count.get(firstKey(st)) > 1 && initialOf(st.fullName);
      st.name = firstOf(st.fullName) + (dup ? ' ' + initialOf(st.fullName) : '');
    });
  }
  function setFullName(k, st, full) {
    const I = window.Import;
    st.fullName = full;
    k.aliases = k.aliases || {};
    k.aliases[I.nameKey(full)] = st.id;      // importer känner igen hela namnet
    // Står det bara förnamnet (eller förnamn + initial) i appen sköter appen kortnamnet framöver
    const nk = I.nameKey(st.name);
    if (nk === I.nameKey(firstOf(full)) || nk === I.nameKey(firstOf(full) + ' ' + initialOf(full))) st.autoName = true;
  }

  // ---------- Förhandsgranskning av en klass: vad händer med varje fil? ----------
  const pending = {};   // sökväg -> vald elev-id | 'new' | '' (bara under sessionen, tills du importerar)
  function excluded(path) { return !!(cfg().excluded || {})[path]; }
  function planClass(oc) {
    const o = cfg();
    const tgt = targetOf(oc.key);
    const k = tgt && tgt !== 'new' && tgt !== 'skip' ? B().klass(tgt) : null;
    // En koppling till en fil som inte finns längre (filen har bytt namn i Obsidian) räknas inte – eleven kan kopplas om
    const used = new Set(Object.keys(o.links).filter(id => !scan || scan.files.some(f => f.path === o.links[id])));
    const rows = oc.files.filter(f => !excluded(f.path)).map(f => {
      const lid = Object.keys(o.links).find(id => o.links[id] === f.path);
      if (lid) return { f, linked: lid };
      if (!k) return { f, choice: f.path in pending ? pending[f.path] : 'new', how: 'ny elev' };
      const free = k.students.filter(st => !used.has(st.id));
      const m = window.Import.matcher(free, k.aliases || {}).match(f.name);
      let sug = '', how = 'ny elev', unsure = false;
      if (m && m.ids && m.ids.length === 1) { sug = m.ids[0]; how = m.how === 'förnamn' ? 'förnamnet stämmer' : m.how === 'alias' ? 'smeknamn/sparat namn' : 'namnet stämmer'; }
      else if (m && m.candidates && m.candidates.length) { unsure = true; how = 'osäker – flera möjliga'; }
      return { f, sug, how, unsure, cands: (m && m.candidates || []).map(c => c.id), choice: f.path in pending ? pending[f.path] : (sug || (unsure ? '' : 'new')) };
    });
    // Passar samma elev för flera filer (t.ex. Alva Berg och Alva Ek → Alva) får du välja själv
    const sugCount = new Map();
    rows.forEach(r => { if (r.sug) sugCount.set(r.sug, (sugCount.get(r.sug) || 0) + 1); });
    rows.forEach(r => { if (r.sug && sugCount.get(r.sug) > 1) { r.unsure = true; r.how = 'osäker – flera filer passar samma elev'; if (!(r.f.path in pending)) r.choice = ''; } });
    // samma elev får inte väljas för två filer
    const taken = new Map();
    rows.forEach(r => { if (r.choice && r.choice !== 'new') taken.set(r.choice, (taken.get(r.choice) || 0) + 1); });
    rows.forEach(r => { r.dup = r.choice && r.choice !== 'new' && taken.get(r.choice) > 1; });
    return { k, tgt, rows };
  }
  function applyClass(key) {
    const { S, uid, save } = B();
    const o = cfg(); o.classMap = o.classMap || {};
    const oc = obsClasses().find(x => x.key === key);
    if (!oc) return null;
    const pl = planClass(oc);
    if (!pl.tgt || pl.tgt === 'skip') return null;
    if (pl.rows.some(r => r.dup)) return { error: 'Samma elev är vald för två filer – rätta det först.' };
    let k = pl.k;
    if (pl.tgt === 'new') { k = { id: uid(), name: oc.label, maxWishes: 3, students: [] }; S.classes.push(k); }
    o.classMap[key] = k.id;
    let linked = 0, added = 0, left = 0;
    pl.rows.forEach(r => {
      if (r.linked) { const info = findStudent(r.linked); if (info && !info.s.fullName) setFullName(info.k, info.s, r.f.name); return; }
      const ch = r.choice;
      if (!ch) { left++; return; }
      if (ch === 'new') {
        const st = { id: uid(), name: firstOf(r.f.name), gender: '', wishes: [], autoName: true };
        k.students.push(st); setFullName(k, st, r.f.name); st.autoName = true;
        o.links[st.id] = r.f.path; added++;
      } else {
        const st = k.students.find(x => x.id === ch);
        if (!st) return;
        setFullName(k, st, r.f.name);
        o.links[st.id] = r.f.path; linked++;
      }
      delete pending[r.f.path];
    });
    shortNames(k);
    save(); flush(true);
    return { k, linked, added, left };
  }

  // ---------- Loggfiler ----------
  function markDirty(ids) { [].concat(ids).filter(Boolean).forEach(id => dirty.add(id)); clearTimeout(markDirty.t); markDirty.t = setTimeout(() => flush(), 800); changed(); }
  async function flush(all) {
    const o = cfg();
    if (!o.writeLogs || perm !== 'granted' || !root) return;
    const ids = all ? Object.keys(o.links) : [...dirty];
    dirty.clear();
    let n = 0;
    for (const id of ids) { try { if (await writeLog(id)) n++; } catch (e) { /* skrivs nästa gång */ dirty.add(id); } }
    return n;
  }
  function logFileName(studentId) {
    const o = cfg();
    if (o.logFiles[studentId]) return o.logFiles[studentId];
    const info = findStudent(studentId);
    const base = o.links[studentId] ? baseName(o.links[studentId]) : info ? info.s.name : studentId;
    const name = (base + ' – logg.md').replace(/[\\/:*?"<>|]/g, '-');
    o.logFiles[studentId] = name; B().save();
    return name;
  }
  function findStudent(id) {
    for (const k of B().S.classes) { const s = k.students.find(x => x.id === id); if (s) return { s, k }; }
    return null;
  }
  async function writeLog(studentId) {
    const E = window.Elevlogg;
    const info = findStudent(studentId);
    if (!info || !E) return false;
    const o = cfg();
    const data = E.studentExport(studentId);
    // Bara elever som är kopplade till en fil, eller som har något i loggen
    if (!o.links[studentId] && !data.count) return false;
    const yq = v => `"${String(v).replace(/"/g, '\\"')}"`;
    const link = o.links[studentId] ? baseName(o.links[studentId]) : info.s.name;
    const fm = [
      '---', 'typ: elevlogg', `elev: ${yq('[[' + link + ']]')}`, `klass: ${yq(info.k.name)}`,
      ...(data.grupp ? [`grupp: ${yq(data.grupp)}`] : []),
      `app-id: ${studentId}`,
      `antal_positiva: ${data.pos}`, `antal_negativa: ${data.neg}`, `negativa_30_dagar: ${data.neg30}`,
      `senaste_händelse: ${data.last || ''}`, `vanligaste_beteende: ${data.top ? yq(data.top) : ''}`,
      `att_följa_upp: ${data.follow}`, `relation: ${data.relation || ''}`,
      `uppdaterad: ${yq(new Date().toLocaleString('sv-SE').slice(0, 16))}`, '---', ''
    ].join('\n');
    const body = `> [!info] Skapas av Bänkplaceringsappen och skrivs över vid varje ändring – skriv inte här. Dina egna anteckningar hör hemma i [[${link}]].\n\n` + data.markdown;
    const dir = await root.getDirectoryHandle(o.folder || 'Elevloggar', { create: true });
    const fh = await dir.getFileHandle(logFileName(studentId), { create: true });
    const w = await fh.createWritable();
    await w.write(fm + body);
    await w.close();
    return true;
  }

  // ---------- Automatisk säkerhetskopia ----------
  // All data (klasser, klassrum, placeringar, grupprum, inställningar OCH elevloggen) sparas som en
  // JSON-fil i <loggmappen>/Säkerhetskopior i valvet – en fil per dag, de senaste 14 dagarna sparas.
  // Filen skrivs ungefär en minut efter en ändring, och direkt när fliken stängs eller döljs.
  const META_KEY = 'bankplacering-backup-meta', KEEP_DAYS = 14, KEEP_PRE = 3;
  const bkName = () => cfg().bkDir || 'Säkerhetskopior';
  const DAILY = /^bankplacering-\d{4}-\d{2}-\d{2}\.json$/, PRE = /^fore-aterstallning-.*\.json$/;
  const meta = () => { try { return JSON.parse(localStorage.getItem(META_KEY) || '{}'); } catch (e) { return {}; } };
  const setMeta = m => { try { localStorage.setItem(META_KEY, JSON.stringify(Object.assign(meta(), m))); } catch (e) { /* ignore */ } };
  const pad2 = n => String(n).padStart(2, '0');
  const isoDay = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const pendingBk = () => { const m = meta(); return (m.changedAt || 0) > (m.lastAt || 0); };
  let bkTimer = null, bkBusy = false;
  function schedule(ms) { clearTimeout(bkTimer); bkTimer = setTimeout(() => writeBackup(), ms); }
  // Anropas vid varje ändring i appen
  function changed() { setMeta({ changedAt: Date.now() }); if (root && perm === 'granted') schedule(60000); }
  function backupIfPending(force) { if (force || pendingBk() || !meta().lastAt) schedule(1500); }
  function backupData() {
    const E = window.Elevlogg;
    return { app: 'bankplacering-backup', version: 1, appVersion: B().APP_VERSION, created: new Date().toISOString(), state: B().S, entries: E ? E._entries() : [], bedomning: window.Bedomning ? window.Bedomning._all() : [] };
  }
  async function backupDir() {
    const d = await root.getDirectoryHandle(cfg().folder || 'Elevloggar', { create: true });
    return d.getDirectoryHandle(bkName(), { create: true });
  }
  async function writeBackup(name) {
    if (perm !== 'granted' || !root) return null;
    const E = window.Elevlogg;
    if (E && !E.summary().loaded) { schedule(2000); return null; } // vänta tills elevloggen är inläst
    if (bkBusy) { schedule(3000); return null; }
    bkBusy = true;
    const start = Date.now();
    try {
      const dir = await backupDir();
      const fname = name || `bankplacering-${isoDay(new Date())}.json`;
      const fh = await dir.getFileHandle(fname, { create: true });
      const w = await fh.createWritable();
      await w.write(JSON.stringify(backupData()));
      await w.close();
      setMeta({ lastAt: start, lastFile: fname, error: '' });
      await prune(dir);
      homeRerender();
      return fname;
    } catch (e) { setMeta({ error: String(e && e.message || e) }); return null; }
    finally { bkBusy = false; }
  }
  async function listFiles(dir) {
    const out = [];
    for await (const [n, h] of dir.entries()) if (h.kind === 'file' && (DAILY.test(n) || PRE.test(n))) out.push({ name: n, h });
    return out;
  }
  async function prune(dir) {
    const files = await listFiles(dir);
    const drop = list => list.sort((a, b) => b.name.localeCompare(a.name));
    const daily = drop(files.filter(f => DAILY.test(f.name))), pre = drop(files.filter(f => PRE.test(f.name)));
    for (const f of daily.slice(KEEP_DAYS).concat(pre.slice(KEEP_PRE))) { try { await dir.removeEntry(f.name); } catch (e) { /* ignore */ } }
  }
  async function listBackups() {
    if (perm !== 'granted' || !root) return [];
    const files = await listFiles(await backupDir());
    const out = [];
    for (const f of files) { try { const file = await f.h.getFile(); out.push({ name: f.name, size: file.size, modified: file.lastModified, pre: PRE.test(f.name) }); } catch (e) { /* ignore */ } }
    return out.sort((a, b) => b.modified - a.modified);
  }
  function parseBackup(txt) {
    const d = JSON.parse(txt);
    if (d && d.app === 'bankplacering-backup' && d.state && Array.isArray(d.state.classes)) return d;
    throw new Error('Filen är ingen säkerhetskopia från appen.');
  }
  async function restoreBackup(name) {
    const { toast, render } = B();
    const dir = await backupDir();
    const file = await (await dir.getFileHandle(name)).getFile();
    const d = parseBackup(await file.text());
    const when = new Date(d.created).toLocaleString('sv-SE').slice(0, 16);
    if (!confirm(`Återställa allt till säkerhetskopian från ${when}?\n\nKlasser, klassrum, placeringar, grupprum och elevloggen ersätts. Det som finns nu sparas först som en egen säkerhetskopia, så att du kan ångra.`)) return false;
    const now = new Date();
    await writeBackup(`fore-aterstallning-${isoDay(now)}-${pad2(now.getHours())}${pad2(now.getMinutes())}.json`);
    B().replaceState(d.state);
    if (window.Elevlogg && Array.isArray(d.entries)) await window.Elevlogg.replaceAll(d.entries);
    if (window.Bedomning && Array.isArray(d.bedomning)) await window.Bedomning.replaceAll(d.bedomning);
    render(); flush(true);
    toast(`Återställt till ${when}.`);
    return true;
  }
  const fmtWhen = ms => {
    if (!ms) return '';
    const d = new Date(ms), t = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    const days = Math.round((new Date(isoDay(new Date()) + 'T12:00') - new Date(isoDay(d) + 'T12:00')) / 864e5);
    return days === 0 ? `idag ${t}` : days === 1 ? `igår ${t}` : `${d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })} ${t}`;
  };
  // Dagsfilens datum står i namnet – tiden är när den senast skrevs
  function whenOf(f) {
    const m = f.name.match(/(\d{4}-\d{2}-\d{2})/);
    if (m && !f.pre && isoDay(new Date(f.modified)) !== m[1]) return new Date(m[1] + 'T12:00').toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' });
    return fmtWhen(f.modified);
  }
  function backupStatus() {
    const m = meta();
    return { supported: supported(), connected: !!root, perm, lastAt: m.lastAt || 0, lastText: fmtWhen(m.lastAt), pending: pendingBk(), error: m.error || '', folder: `${cfg().folder || 'Elevloggar'}/${bkName()}`,
      daysSince: m.lastAt ? Math.floor((Date.now() - m.lastAt) / 864e5) : null };
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pendingBk() && root && perm === 'granted') writeBackup(); });
  function homeRerender() { const ui = B() && B().ui; if (ui && ui.tab === 'hem') B().render(); else rerender(); }

  function backupCard() {
    const { esc } = B();
    const b = backupStatus();
    const ok = root && perm === 'granted';
    return `<section class="card bk-card"><h2 class="h">💾 Automatisk säkerhetskopia</h2>
      <p class="small muted">All data i appen – klasser, klassrum, placeringar, grupprum, inställningar <b>och elevloggen</b> – sparas som en fil i <code>${esc(b.folder)}</code> i valvet. Det sker ungefär en minut efter att du ändrat något, och när du stänger fliken. En fil per dag; de senaste ${KEEP_DAYS} dagarna sparas. Filerna ligger kvar på datorn och syns inte bland anteckningarna i Obsidian.</p>
      ${ok ? `<p>${b.lastAt ? `Senaste: <b>${esc(b.lastText)}</b>` : 'Ingen säkerhetskopia ännu.'}${b.pending ? ' <span class="muted small">(nya ändringar sparas strax)</span>' : ''}${b.error ? ` <span class="warn-text small">Senaste försöket misslyckades: ${esc(b.error)}</span>` : ''}</p>
        <div class="row wrap gap"><button class="btn primary" data-obs="backupnow">Säkerhetskopiera nu</button></div>
        <details class="add-box"><summary>Återställ från en säkerhetskopia</summary><div id="obs-bk-list" class="small muted">Läser …</div></details>`
        : `<p class="warn-text small">Koppla valvet ovan (eller tryck <b>Tillåt igen</b>) så börjar appen säkerhetskopiera.</p>`}
    </section>`;
  }
  async function fillBackupList(body) {
    const el = body.querySelector('#obs-bk-list');
    if (!el) return;
    const { esc } = B();
    try {
      const list = await listBackups();
      el.innerHTML = list.length ? `<p>Välj en kopia. Det som finns nu sparas först som en egen kopia, så att du kan ångra.</p><table class="tbl bk-table"><tbody>${list.map(f => `<tr><td>${esc(whenOf(f))}${f.pre ? ' <span class="tag">före återställning</span>' : ''}</td><td class="muted">${esc(f.name)}</td><td class="muted">${Math.max(1, Math.round(f.size / 1024))} kB</td><td><button class="btn small-btn" data-obsrestore="${esc(f.name)}">Återställ</button></td></tr>`).join('')}</tbody></table>`
        : '<p>Inga säkerhetskopior ännu.</p>';
    } catch (e) { el.textContent = 'Kunde inte läsa mappen: ' + (e.message || e); }
  }

  // ---------- UI: fliken 📓 Obsidian i elevloggen ----------
  function rerender() { const ui = B() && B().ui; if (ui && ui.tab === 'elevlogg' && window.Elevlogg && window.Elevlogg.view() === 'obsidian') B().render(); }
  function renderTab(body) {
    setTimeout(() => body.querySelectorAll('[data-obsopen]').forEach(d => d.addEventListener('toggle', () => { if (d.open) sessionOpen.add(d.dataset.obsopen); else sessionOpen.delete(d.dataset.obsopen); })), 0);
    const { S, esc } = B();
    const o = cfg();
    if (!supported() && !root) {
      body.innerHTML = `<section class="card"><h2 class="h">Obsidian</h2><p>Kopplingen till Obsidian kräver <b>Chrome</b> eller <b>Edge</b> på datorn. Den här webbläsaren kan inte öppna mappar.</p></section>`;
      return;
    }
    const status = !root ? '<span class="muted">Inte kopplad</span>'
      : perm === 'granted' ? `<span class="good-text">✓ Kopplad till <b>${esc(root.name)}</b></span>`
        : `<span class="warn-text">Kopplad till <b>${esc(root.name)}</b> – webbläsaren behöver din tillåtelse igen</span>`;
    let html = `<section class="card"><div class="row between wrap"><h2 class="h">📓 Obsidian</h2><div>${status}</div></div>
      <p class="small muted">Appen <b>läser</b> dina elevfiler (de med <code>typ: elev</code>) men skriver <b>aldrig</b> i dem. Den skriver bara egna loggfiler i mappen <code>${esc(o.folder)}</code> i valvet. Inget lämnar datorn.</p>
      <div class="row wrap gap">
        ${!root ? '<button class="btn primary" data-obs="connect">Välj Obsidian-valvet …</button>' : ''}
        ${root && perm !== 'granted' ? '<button class="btn primary" data-obs="reconnect">Tillåt igen</button>' : ''}
        ${root && perm === 'granted' ? `<button class="btn" data-obs="scan">${scanning ? 'Läser valvet …' : '↻ Läs valvet igen'}</button><button class="btn" data-obs="writeall">Skriv alla loggfiler nu</button>` : ''}
        ${root ? '<button class="btn ghost" data-obs="disconnect">Koppla från</button>' : ''}
      </div>
      ${root ? '' : '<p class="small muted">Välj <b>valvets översta mapp</b>. Chrome frågar om appen får se och ändra filer i mappen – svara Tillåt. Välj gärna "Tillåt vid varje besök" om det finns, så slipper du frågan nästa gång.</p>'}
    </section>`;
    if (root && perm === 'granted' && scan) {
      const all = S.classes.flatMap(k => k.students.map(st => ({ s: st, k })));
      const ocs = obsClasses();
      const shown = ocs.filter(x => targetOf(x.key) !== 'skip'), skipped = ocs.filter(x => targetOf(x.key) === 'skip');
      const chosen = shown.filter(x => targetOf(x.key)), open = shown.filter(x => !targetOf(x.key));
      const classRow = oc => {
        const tgt = targetOf(oc.key);
        const pl = planClass(oc);
        const nLinked = pl.rows.filter(r => r.linked).length;
        const nEx = oc.files.filter(f => excluded(f.path)).length;
        const todo = pl.rows.filter(r => !r.linked);
        const willLink = todo.filter(r => r.choice && r.choice !== 'new').length, willNew = todo.filter(r => r.choice === 'new').length, willSkip = todo.filter(r => !r.choice).length;
        const k = pl.k;
        const sel = `<select data-obsclass="${esc(oc.key)}">
          <option value="" ${!tgt ? 'selected' : ''}>Välj …</option>
          ${S.classes.map(x => `<option value="${x.id}" ${tgt === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
          <option value="new" ${tgt === 'new' ? 'selected' : ''}>+ Ny klass i appen: ${esc(oc.label)}</option>
          <option value="skip">Hoppa över (visa inte)</option></select>`;
        const nameOf = id => { const a2 = all.find(x => x.s.id === id); return a2 ? a2.s.name : '?'; };
        const rowHtml = r => {
          if (r.linked) {
            const st = all.find(x => x.s.id === r.linked);
            return `<tr class="ok"><td><input type="checkbox" checked disabled></td><td>${esc(r.f.name)}</td><td><b>${esc(st ? st.s.name : '?')}</b> <span class="small good-text">✓ kopplad</span>${st && !st.s.fullName ? ` <button class="btn small-btn" data-obsrename="${r.linked}" data-to="${esc(r.f.name)}">Spara hela namnet</button>` : st && st.s.fullName !== r.f.name ? ` <span class="small muted">i appen: ${esc(st.s.fullName)}</span> <button class="btn small-btn" data-obsrename="${r.linked}" data-to="${esc(r.f.name)}" title="Rätta hela namnet i appen så att det stämmer med filnamnet">Använd filens namn</button>` : ''} <button class="xbtn" data-obsunlink="${r.linked}" title="Ta bort kopplingen">×</button></td></tr>`;
          }
          const opts = k ? `<option value="" ${!r.choice ? 'selected' : ''}>– importera inte –</option>
              ${r.sug ? `<option value="${r.sug}" ${r.choice === r.sug ? 'selected' : ''}>${esc(nameOf(r.sug))} (förslag)</option>` : ''}
              ${k.students.filter(st => st.id !== r.sug && !Object.keys(cfg().links).includes(st.id)).map(st => `<option value="${st.id}" ${r.choice === st.id ? 'selected' : ''}>${esc(st.name)}${r.cands.includes(st.id) ? ' (möjlig)' : ''}</option>`).join('')}
              <option value="new" ${r.choice === 'new' ? 'selected' : ''}>+ Ny elev: ${esc(firstOf(r.f.name))}</option>`
            : `<option value="new" ${r.choice === 'new' ? 'selected' : ''}>Ny elev: ${esc(firstOf(r.f.name))}</option><option value="" ${!r.choice ? 'selected' : ''}>– importera inte –</option>`;
          return `<tr class="${r.dup ? 'warn' : r.unsure && !r.choice ? 'unsure' : ''}"><td><input type="checkbox" checked data-obsexcl="${esc(r.f.path)}" title="Bocka ur om filen inte är en elev (t.ex. en anteckningsfil) eller om eleven inte ska importeras"></td>
            <td>${esc(r.f.name)}</td><td><select data-obspend="${esc(r.f.path)}">${opts}</select> <span class="small ${r.dup ? 'bad-text' : r.unsure ? 'warn-text' : 'muted'}">${r.dup ? 'samma elev vald två gånger' : esc(r.how || '')}</span></td></tr>`;
        };
        const open2 = sessionOpen.has(oc.key);
        return `<div class="obs-class ${pl.rows.length && nLinked === pl.rows.length && k ? 'ok' : ''}">
          <div class="oc-head"><b class="oc-name">${esc(oc.label)}</b><span class="small muted">${oc.files.length - nEx} elevfiler${nEx ? ` (+${nEx} bortvalda)` : ''}</span>
            <span class="oc-arrow">→</span>${sel}
            ${tgt ? `<span class="small ${nLinked === pl.rows.length ? 'good-text' : ''}">${nLinked} av ${pl.rows.length} kopplade</span>` : ''}</div>
          ${tgt ? `<details class="add-box obs-studs" data-obsopen="${esc(oc.key)}" ${open2 ? 'open' : ''}><summary>${todo.length ? `Förhandsgranska och importera (${todo.length})` : `Elever (${nLinked})`}</summary>
            ${todo.length ? `<p class="small">Så här blir det om du importerar: <b>${willLink}</b> kopplas till elever som finns, <b>${willNew}</b> blir nya elever${willSkip ? `, <b>${willSkip}</b> importeras inte` : ''}. Ändra i listan, och bocka ur filer som inte är elever.</p>` : ''}
            <table class="list-table obs-table"><thead><tr><th title="Ta med">Med</th><th>Fil i Obsidian</th><th>Blir i appen</th></tr></thead><tbody>${todo.map(rowHtml).join('')}${pl.rows.filter(r => r.linked).map(rowHtml).join('')}</tbody></table>
            ${todo.length ? `<div class="row gap"><button class="btn primary" data-obsimport="${esc(oc.key)}">${tgt === 'new' ? 'Skapa klassen och importera' : 'Importera'} (${willLink + willNew})</button></div>` : ''}
            ${nEx ? `<details class="small"><summary class="muted">Bortvalda filer (${nEx})</summary>${oc.files.filter(f => excluded(f.path)).map(f => `<div>${esc(f.name)} <button class="linkbtn" data-obsincl="${esc(f.path)}">ta med igen</button></div>`).join('')}</details>` : ''}
          </details>` : ''}</div>`;
      };
      html += `<section class="card"><h2 class="h">Klasser i valvet</h2>
        <p class="small muted">${scan.files.length} elevfiler i ${ocs.length} klasser hittades. Välj för varje klass vilken klass i appen den hör till – eller <b>Hoppa över</b> gamla klasser, så visas de inte mer. Öppna sedan <b>Förhandsgranska</b>: där ser du vilken elev i appen varje fil kopplas till, vilka som blir nya och kan bocka ur filer som inte är elever. Inget ändras förrän du trycker <b>Importera</b>.</p>
        <p class="small muted">Hela namnet från Obsidian sparas på eleven, men appen visar bara förnamnet (med efternamnets första bokstav om två har samma förnamn).</p>
        ${scan.error ? `<p class="bad-text small">${esc(scan.error)}</p>` : ''}
        ${chosen.length ? `<div class="obs-classes">${chosen.map(classRow).join('')}</div>` : ''}
        ${open.length ? `<h3 class="h3">Inte valda än (${open.length})</h3><div class="obs-classes">${open.map(classRow).join('')}</div>` : ''}
        ${skipped.length ? `<details class="add-box"><summary>Överhoppade klasser (${skipped.length})</summary>${skipped.map(oc => `<div class="obs-done small"><span>${esc(oc.label)} <span class="muted">(${oc.files.length})</span></span><button class="btn small-btn" data-obsunskip="${esc(oc.key)}">Visa igen</button></div>`).join('')}</details>` : ''}
      </section>
      <section class="card"><h2 class="h">Fält som visas i appen</h2>
        <p class="small muted">Egenskaper från elevfilerna som visas på elevens sida i elevloggen. De läses direkt från filen och sparas inte i appen. Känsliga fält är avkryssade från början.</p>
        <div class="obs-fields">${scan.keys.sort((a, b) => a.localeCompare(b, 'sv')).map(k => `<label class="check small ${isSensitive(k) ? 'sens' : ''}"><input type="checkbox" data-obsfield="${esc(k)}" ${fieldOn(k) ? 'checked' : ''}> ${esc(k)}${isSensitive(k) ? ' 🔒' : ''}</label>`).join('') || '<span class="muted small">Inga fält hittades.</span>'}</div>
      </section>
      <section class="card"><h2 class="h">Loggfiler</h2>
        <label class="check"><input type="checkbox" data-obswrite ${o.writeLogs ? 'checked' : ''}> Skriv loggfiler i valvet automatiskt</label>
        <div class="row gap"><label class="field">Mapp i valvet <input data-obsfolder value="${esc(o.folder)}"></label></div>
        <p class="small muted">En fil per elev, t.ex. <code>${esc(o.folder)}/Anna Andersson – logg.md</code>, med egenskaper för Bases (<code>typ: elevlogg</code>, antal, senaste händelse, relation …) och loggen månad för månad. Lägg <code>![[Anna Andersson – logg]]</code> i elevens egen fil för att se loggen där.</p>
      </section>`;
    }
    body.innerHTML = html + backupCard();
    fillBackupList(body);
  }
  async function onClick(e) {
    const t = e.target;
    const { toast, save } = B();
    const o = cfg();
    const a = t.closest('[data-obs]');
    if (a) {
      const act = a.dataset.obs;
      try {
        if (act === 'connect') await connect();
        if (act === 'reconnect') await reconnect();
        if (act === 'disconnect') { if (confirm('Koppla från valvet? Kopplingarna mellan filer och elever finns kvar.')) await disconnect(); }
        if (act === 'scan') await doScan();
        if (act === 'writeall') { const n = await flush(true); toast(`${n || 0} loggfiler skrivna.`); }
        if (act === 'backupnow') { const f = await writeBackup(); toast(f ? `Säkerhetskopian är sparad i ${backupStatus().folder}.` : 'Kunde inte spara säkerhetskopian.'); rerender(); }
        if (act === 'savelinks') {
          let n = 0;
          document.querySelectorAll('[data-obspick]').forEach(sel => {
            if (!sel.value) return;
            let id = sel.value;
            if (id === 'new') { const k = B().klass(sel.dataset.obsk); if (!k) return; id = B().uid(); k.students.push({ id, name: sel.dataset.name, gender: '', wishes: [] }); }
            Object.keys(o.links).forEach(k => { if (o.links[k] === sel.dataset.obspick) delete o.links[k]; });
            o.links[id] = sel.dataset.obspick; n++;
          });
          save(); toast(`${n} kopplingar sparade.`); rerender(); flush(true);
        }
      } catch (err) { if (err && err.name !== 'AbortError') toast('Kunde inte öppna valvet: ' + (err.message || err)); }
      return true;
    }
    const im = t.closest('[data-obsimport]');
    if (im) {
      const r = applyClass(im.dataset.obsimport);
      if (r && r.error) toast(r.error);
      else if (r) toast(`${r.k.name}: ${r.linked} kopplade till befintliga elever, ${r.added} nya elever${r.left ? `, ${r.left} importerades inte` : ''}.`);
      rerender(); return true;
    }
    const rs = t.closest('[data-obsrestore]');
    if (rs) { try { await restoreBackup(rs.dataset.obsrestore); } catch (err) { toast('Kunde inte återställa: ' + (err.message || err)); } return true; }
    const inc = t.closest('[data-obsincl]'); if (inc) { delete (o.excluded || {})[inc.dataset.obsincl]; save(); rerender(); return true; }
    const us = t.closest('[data-obsunskip]'); if (us) { delete o.classMap[us.dataset.obsunskip]; save(); rerender(); return true; }
    const ul = t.closest('[data-obsunlink]'); if (ul) { delete o.links[ul.dataset.obsunlink]; save(); rerender(); return true; }
    const rn = t.closest('[data-obsrename]');
    if (rn) {
      const info = findStudent(rn.dataset.obsrename);
      if (info) {
        window.Obsidian.setFullName(info.k, info.s, rn.dataset.to);
        save(); toast(`Hela namnet sparat: ${rn.dataset.to}. Appen visar ${info.s.name}.`); rerender();
      }
      return true;
    }
    const ra = t.closest('[data-obsrenameall]');
    if (ra) {
      const oc = obsClasses().find(x => x.key === ra.dataset.obsrenameall);
      const I = window.Import; let n = 0;
      (oc ? oc.files : []).forEach(f => {
        const lid = Object.keys(o.links).find(id => o.links[id] === f.path);
        const info = lid && findStudent(lid);
        if (info && I.nameKey(info.s.name) !== I.nameKey(f.name)) { const old = info.s.name; info.s.name = f.name; info.k.aliases = info.k.aliases || {}; info.k.aliases[I.nameKey(old)] = info.s.id; n++; }
      });
      save(); toast(`${n} namn är ändrade. De gamla sparas som smeknamn.`); rerender(); return true;
    }
    const ad = t.closest('[data-obsadd]');
    if (ad) {
      const x = suggestions().find(y => y.f.path === ad.dataset.obsadd);
      const k = x && B().klass(x.classIds[0]);
      if (k) { const id = B().uid(); k.students.push({ id, name: x.f.name, gender: '', wishes: [] }); o.links[id] = x.f.path; save(); toast(`${x.f.name} är tillagd i ${k.name}.`); rerender(); }
      return true;
    }
    return false;
  }
  function onChange(e) {
    const t = e.target, o = cfg();
    if (t.matches('[data-obsfield]')) { o.fields[t.dataset.obsfield] = t.checked; B().save(); return true; }
    if (t.matches('[data-obswrite]')) { o.writeLogs = t.checked; B().save(); if (t.checked) flush(true); return true; }
    if (t.matches('[data-obsfolder]')) { o.folder = (t.value || 'Elevloggar').replace(/[\\:*?"<>|]/g, '').trim() || 'Elevloggar'; B().save(); return true; }
    if (t.matches('[data-obspick]')) return true;
    if (t.matches('[data-obspend]')) { pending[t.dataset.obspend] = t.value; rerender(); return true; }
    if (t.matches('[data-obsexcl]')) { if (!t.checked) { o.excluded = o.excluded || {}; o.excluded[t.dataset.obsexcl] = true; B().save(); } rerender(); return true; }
    if (t.matches('[data-obsclass]')) { o.classMap = o.classMap || {}; o.classMap[t.dataset.obsclass] = t.value; B().save(); rerender(); return true; }
    return false;
  }

  // ---------- Skriva i elevfiler (Resultat) ----------
  // Används bara av Resultat-delen, som först tar en kopia av filen. Kopiorna får ändelsen .md.bak
  // så att Obsidian inte läser in dem som elevfiler.
  async function writeText(path, text) {
    const fh = await fileAt(path);
    const w = await fh.createWritable();
    await w.write(text); await w.close();
  }
  async function backupStudentFile(stamp, path, text) {
    const d = await (await backupDir()).getDirectoryHandle('elevfiler', { create: true });
    const d2 = await d.getDirectoryHandle(stamp, { create: true });
    const name = path.replace(/\.md$/i, '').replace(/[\\/:*?"<>|]/g, ' - ') + '.md.bak';
    const fh = await d2.getFileHandle(name, { create: true });
    const w = await fh.createWritable(); await w.write(text); await w.close();
    return `${cfg().folder || 'Elevloggar'}/${bkName()}/elevfiler/${stamp}`;
  }
  async function readTypes() {
    try { const d = await root.getDirectoryHandle('.obsidian'); return await (await (await d.getFileHandle('types.json')).getFile()).text(); }
    catch (e) { return null; }
  }
  async function writeTypes(text) {
    const d = await root.getDirectoryHandle('.obsidian');
    const fh = await d.getFileHandle('types.json', { create: true });
    const w = await fh.createWritable(); await w.write(text); await w.close();
  }
  // Skriver en fil som appen själv äger (t.ex. en bedömningsfil) – skapar mappar vid behov
  async function writeNew(path, text) {
    const parts = path.split('/');
    let d = root;
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
    const fh = await d.getFileHandle(parts[parts.length - 1], { create: true });
    const w = await fh.createWritable(); await w.write(text); await w.close();
  }
  async function readIfExists(path) { try { return await (await (await fileAt(path)).getFile()).text(); } catch (e) { return null; } }
  // Tar bort en fil som appen själv har skrivit (säkerhetskopian tas innan, av den som anropar)
  async function removeFile(path) {
    const parts = path.split('/');
    let d = root;
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
    await d.removeEntry(parts[parts.length - 1]);
  }
  // Länk med hela sökvägen, så att den pekar rätt även om två filer heter likadant
  const wikiLink = (path, alias) => '[[' + path.replace(/\.md$/i, '') + '|' + (alias || baseName(path)) + ']]';
  const vault = {
    ok: () => !!root && perm === 'granted', connected: () => !!root, writeNew, readIfExists, removeFile, wikiLink,
    linkOf: sid => cfg().links[sid] || null, baseName,
    readText: async path => (await (await fileAt(path)).getFile()).text(),
    writeText, backupStudentFile, readTypes, writeTypes,
    // Elevfilerna i valvet (typ: elev) – bara sökväg, namn, klass och grupp
    files: () => (scan && scan.files) || [],
    // Koppla en elev i appen till en elevfil (samma som vid importen under 📓 Obsidian)
    link(k, st, path) {
      cfg().links[st.id] = path;
      if (!st.fullName) setFullName(k, st, baseName(path));
      B().save(); markDirty(st.id);
    }
  };

  window.Obsidian = {
    init, renderTab, onClick, onChange, fieldsFor, openLink, markDirty, parseFrontmatter, vault,
    linked: id => !!cfg().links[id], status: () => ({ root: !!root, perm, name: root && root.name }),
    changed, backupStatus, writeBackup, reconnect, listBackups,
    // Rättar hela namnet (t.ex. stavfel). Det gamla namnet finns kvar som smeknamn.
    setFullName(k, st, full) {
      const I = window.Import, old = st.fullName;
      k.aliases = k.aliases || {};
      if (old) k.aliases[I.nameKey(old)] = st.id;
      setFullName(k, st, full); shortNames(k); markDirty(st.id);
    },
    _useHandle: useHandle
  };
  if (window.indexedDB) init();
})();
