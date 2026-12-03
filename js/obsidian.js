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
      const sug = suggestions();
      const all = S.classes.flatMap(k => k.students.map(s => ({ s, k })));
      const name = id => { const x = all.find(a => a.s.id === id); return x ? `${x.s.name} (${x.k.name})` : '?'; };
      const open = sug.filter(x => !x.linkedId), done = sug.filter(x => x.linkedId);
      const linkedIds = new Set(Object.keys(o.links));
      const noFile = all.filter(a => !linkedIds.has(a.s.id));
      const optList = (sel, classIds) => {
        const first = all.filter(a => classIds && classIds.includes(a.k.id)), rest = all.filter(a => !(classIds && classIds.includes(a.k.id)));
        const opt = a => `<option value="${a.s.id}" ${a.s.id === sel ? 'selected' : ''}>${esc(a.s.name)} (${esc(a.k.name)})</option>`;
        return `<option value="">– ingen –</option>${first.map(opt).join('')}${rest.length ? `<optgroup label="Andra klasser">${rest.map(opt).join('')}</optgroup>` : ''}`;
      };
      html += `<section class="card"><h2 class="h">Koppla elevfiler till eleverna i appen</h2>
        <p class="small muted">${scan.files.length} elevfiler hittades. Appen föreslår vilken elev varje fil hör till (namn och klass). Kontrollera och tryck <b>Spara kopplingarna</b>.</p>
        ${scan.error ? `<p class="bad-text small">${esc(scan.error)}</p>` : ''}
        ${open.length ? `<div class="table-wrap"><table class="list-table obs-table"><thead><tr><th>Fil i Obsidian</th><th>Klass</th><th>Elev i appen</th><th></th></tr></thead><tbody>
          ${open.map(x => `<tr><td>${esc(x.f.name)}<div class="small muted">${esc(x.f.path)}</div></td><td>${esc(x.f.klass || '–')}${x.f.grupp ? ` <span class="small muted">${esc(x.f.grupp)}</span>` : ''}</td>
            <td><select data-obspick="${esc(x.f.path)}">${optList(x.suggestId, x.classIds)}</select>${x.suggestId ? ` <span class="small good-text">förslag (${esc(x.how || '')})</span>` : x.cands.length ? ' <span class="small warn-text">flera möjliga</span>' : ''}</td>
            <td>${!x.suggestId && x.classIds.length ? `<button class="btn small-btn" data-obsadd="${esc(x.f.path)}" title="Lägg till eleven i ${esc(S.classes.find(k => k.id === x.classIds[0]).name)}">+ Lägg till i appen</button>` : ''}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="row gap"><button class="btn primary" data-obs="savelinks">Spara kopplingarna</button></div>` : '<p class="good-text small">✓ Alla elevfiler är kopplade.</p>'}
        ${done.length ? `<details class="add-box"><summary>Kopplade (${done.length})</summary>
          ${done.map(x => { const st = all.find(a => a.s.id === x.linkedId); const diff = st && window.Import.nameKey(st.s.name) !== window.Import.nameKey(x.f.name);
            return `<div class="obs-done small"><span>${esc(x.f.name)} → <b>${esc(name(x.linkedId))}</b></span>${diff ? ` <button class="btn small-btn" data-obsrename="${x.linkedId}" data-to="${esc(x.f.name)}" title="Byt namn i appen till ${esc(x.f.name)} – det gamla sparas som smeknamn">Använd Obsidian-namnet</button>` : ''} <button class="xbtn" data-obsunlink="${x.linkedId}" title="Ta bort kopplingen">×</button></div>`; }).join('')}
        </details>` : ''}
        ${noFile.length && scan.files.length ? `<details class="add-box"><summary>Elever i appen utan elevfil (${noFile.length})</summary><p class="small">${noFile.map(a => esc(a.s.name) + ' <span class="muted">(' + esc(a.k.name) + ')</span>').join(', ')}</p><p class="small muted">Skapa filen i Obsidian och tryck ↻ Läs valvet igen.</p></details>` : ''}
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
          document.querySelectorAll('[data-obspick]').forEach(sel => { if (sel.value) { Object.keys(o.links).forEach(k => { if (o.links[k] === sel.dataset.obspick) delete o.links[k]; }); o.links[sel.value] = sel.dataset.obspick; n++; } });
          save(); toast(`${n} kopplingar sparade.`); rerender(); flush(true);
        }
      } catch (err) { if (err && err.name !== 'AbortError') toast('Kunde inte öppna valvet: ' + (err.message || err)); }
      return true;
    }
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
    return false;
  }

  window.Obsidian = {
    init, renderTab, onClick, onChange, fieldsFor, openLink, markDirty, parseFrontmatter,
    linked: id => !!cfg().links[id], status: () => ({ root: !!root, perm, name: root && root.name }),
    _useHandle: useHandle
  };
  if (window.indexedDB) init();
})();
