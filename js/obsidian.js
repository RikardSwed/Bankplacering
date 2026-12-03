/* Koppling till ett Obsidian-valv på datorn (Chrome/Edge: File System Access).
   - Läser elevfiler (typ: elev) – skriver ALDRIG i dem.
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
      if (perm === 'granted') { await doScan(); flush(); }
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
    if (perm === 'granted') { await doScan(); flush(true); }
    rerender();
  }
  async function reconnect() {
    perm = await checkPerm(root, true);
    if (perm === 'granted') { await doScan(); flush(); }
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
    const all = S.classes.flatMap(k => k.students.map(s => ({ s, k })));
    return (scan ? scan.files : []).map(f => {
      const linked = Object.entries(o.links).find(([, p]) => p === f.path);
      if (linked) return { f, linkedId: linked[0] };
      const ks = S.classes.filter(k => f.klass && (I.classKey(k.name) === I.classKey(f.klass) || I.classKey(k.name).endsWith(I.classKey(f.klass))));
      const pool = (ks.length ? ks : S.classes);
      const studs = pool.flatMap(k => k.students).filter(s => !o.links[s.id]);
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
  // Importera/synka en hel klass: koppla de som finns, lägg till de som saknas
  function importClass(key) {
    const { S, uid, save } = B();
    const o = cfg(); o.classMap = o.classMap || {};
    const oc = obsClasses().find(x => x.key === key);
    if (!oc) return null;
    let tid = targetOf(key);
    if (!tid || tid === 'skip') return null;
    let k;
    if (tid === 'new') {
      k = { id: uid(), name: oc.label, maxWishes: 3, students: [] };
      S.classes.push(k); tid = k.id;
    } else k = B().klass(tid);
    if (!k) return null;
    o.classMap[key] = k.id;
    const linkedPaths = new Set(Object.values(o.links));
    let linked = 0, added = 0, unsure = 0;
    oc.files.forEach(f => {
      if (linkedPaths.has(f.path)) return;
      const free = k.students.filter(st => !o.links[st.id]);
      const m = window.Import.matcher(free, k.aliases || {}).match(f.name);
      if (m && m.ids && m.ids.length === 1) { o.links[m.ids[0]] = f.path; linked++; }
      else if (m && m.candidates && m.candidates.length) unsure++;
      else { const id = uid(); k.students.push({ id, name: f.name, gender: '', wishes: [] }); o.links[id] = f.path; added++; }
    });
    save();
    flush(true);
    return { k, linked, added, unsure };
  }

  // ---------- Loggfiler ----------
  function markDirty(ids) { [].concat(ids).filter(Boolean).forEach(id => dirty.add(id)); clearTimeout(markDirty.t); markDirty.t = setTimeout(() => flush(), 800); }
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

  // ---------- UI: fliken 📓 Obsidian i elevloggen ----------
  function rerender() { const ui = B() && B().ui; if (ui && ui.tab === 'elevlogg' && window.Elevlogg && window.Elevlogg.view() === 'obsidian') B().render(); }
  function renderTab(body) {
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
        const nLinked = oc.files.filter(f => Object.values(o.links).includes(f.path)).length;
        const k = tgt && tgt !== 'new' && tgt !== 'skip' ? B().klass(tgt) : null;
        const sel = `<select data-obsclass="${esc(oc.key)}">
          <option value="" ${!tgt ? 'selected' : ''}>Välj …</option>
          ${S.classes.map(x => `<option value="${x.id}" ${tgt === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
          <option value="new" ${tgt === 'new' ? 'selected' : ''}>+ Ny klass i appen: ${esc(oc.label)}</option>
          <option value="skip">Hoppa över (visa inte)</option></select>`;
        const students = k ? (() => {
          const rows = oc.files.map(f => {
            const lid = Object.keys(o.links).find(id => o.links[id] === f.path);
            const stu = lid && all.find(a2 => a2.s.id === lid);
            const diff = stu && window.Import.nameKey(stu.s.name) !== window.Import.nameKey(f.name);
            return `<tr><td>${esc(f.name)}</td><td>${lid ? `<b>${esc(stu ? stu.s.name : '?')}</b>${diff ? ` <button class="btn small-btn" data-obsrename="${lid}" data-to="${esc(f.name)}" title="Det gamla namnet sparas som smeknamn">Använd Obsidian-namnet</button>` : ''} <button class="xbtn" data-obsunlink="${lid}" title="Ta bort kopplingen">×</button>`
              : `<select data-obspick="${esc(f.path)}" data-obsk="${k.id}" data-name="${esc(f.name)}"><option value="">– inte kopplad –</option>${k.students.filter(st => !o.links[st.id]).map(st => `<option value="${st.id}">${esc(st.name)}</option>`).join('')}<option value="new">+ Lägg till som ny elev</option></select>`}</td></tr>`;
          }).join('');
          const diffs = oc.files.map(f => { const lid = Object.keys(o.links).find(id => o.links[id] === f.path); const stu = lid && all.find(a2 => a2.s.id === lid); return stu && window.Import.nameKey(stu.s.name) !== window.Import.nameKey(f.name) ? lid : null; }).filter(Boolean);
          return `<details class="add-box obs-studs"><summary>Elever (${nLinked} av ${oc.files.length} kopplade)</summary>
            <table class="list-table obs-table"><thead><tr><th>Fil i Obsidian</th><th>Elev i ${esc(k.name)}</th></tr></thead><tbody>${rows}</tbody></table>
            <div class="row gap">${oc.files.length > nLinked ? '<button class="btn small-btn" data-obs="savelinks">Spara valen</button>' : ''}
            ${diffs.length > 1 ? `<button class="btn small-btn" data-obsrenameall="${esc(oc.key)}" title="Byt till namnen från Obsidian för alla ${diffs.length} – de gamla sparas som smeknamn">Använd Obsidian-namnen för alla (${diffs.length})</button>` : ''}</div></details>`;
        })() : '';
        return `<div class="obs-class ${nLinked === oc.files.length && k ? 'ok' : ''}">
          <div class="oc-head"><b class="oc-name">${esc(oc.label)}</b><span class="small muted">${oc.files.length} elevfiler</span>
            <span class="oc-arrow">→</span>${sel}
            ${tgt ? `<span class="small ${nLinked === oc.files.length ? 'good-text' : ''}">${nLinked} av ${oc.files.length} kopplade</span>` : ''}
            ${tgt && nLinked < oc.files.length ? `<button class="btn small-btn primary" data-obsimport="${esc(oc.key)}">${tgt === 'new' ? 'Skapa klassen och importera' : 'Importera klassen'}</button>` : ''}</div>
          ${students}</div>`;
      };
      html += `<section class="card"><h2 class="h">Klasser i valvet</h2>
        <p class="small muted">${scan.files.length} elevfiler i ${ocs.length} klasser hittades. Välj för varje klass vilken klass i appen den hör till – eller <b>Hoppa över</b> gamla klasser, så visas de inte mer. Tryck sedan <b>Importera klassen</b>: elever som redan finns i appen kopplas till sin fil (namn och smeknamn matchas), och de som saknas läggs till.</p>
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
    body.innerHTML = html;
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
      const r = importClass(im.dataset.obsimport);
      if (r) toast(`${r.k.name}: ${r.linked} kopplade, ${r.added} nya elever${r.unsure ? `, ${r.unsure} att välja själv under Elever` : ''}.`);
      rerender(); return true;
    }
    const us = t.closest('[data-obsunskip]'); if (us) { delete o.classMap[us.dataset.obsunskip]; save(); rerender(); return true; }
    const ul = t.closest('[data-obsunlink]'); if (ul) { delete o.links[ul.dataset.obsunlink]; save(); rerender(); return true; }
    const rn = t.closest('[data-obsrename]');
    if (rn) {
      const info = findStudent(rn.dataset.obsrename);
      if (info) {
        const old = info.s.name; info.s.name = rn.dataset.to;
        const I = window.Import;
        info.k.aliases = info.k.aliases || {}; info.k.aliases[I.nameKey(old)] = info.s.id;
        save(); toast(`${old} heter nu ${info.s.name} i appen. "${old}" sparas som smeknamn.`); rerender();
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
    if (t.matches('[data-obsclass]')) { o.classMap = o.classMap || {}; o.classMap[t.dataset.obsclass] = t.value; B().save(); rerender(); return true; }
    return false;
  }

  window.Obsidian = {
    init, renderTab, onClick, onChange, fieldsFor, openLink, markDirty, parseFrontmatter,
    linked: id => !!cfg().links[id], status: () => ({ root: !!root, perm, name: root && root.name }),
    _useHandle: useHandle
  };
  if (window.indexedDB) init();
})();
