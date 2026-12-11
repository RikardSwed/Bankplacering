/* 📊 Resultat – provresultat från Trelson till elevfilernas metadata i Obsidian.
   Allt sker här på datorn. Flöde: klistra in → appen hittar elever och poäng → välj fältnamn →
   förhandsgranska → appen tar en kopia av varje elevfil och skriver ETT fält i metadatan. */
(function () {
  'use strict';
  const B = () => window.BP;
  const O = () => window.Obsidian;
  const V = () => (window.Obsidian && window.Obsidian.vault) || null;
  const nk = s => (window.Import ? window.Import.nameKey(s) : String(s || '').toLowerCase().trim());
  const keyNorm = k => String(k || '').toLowerCase().replace(/\s+/g, ' ').trim();

  function store() {
    const S = B().S;
    if (!S.res) S.res = { history: [] };
    S.res.history = S.res.history || [];
    return S.res;
  }
  // Sessionen (sparas inte – bara så länge sidan är öppen)
  const sess = { text: '', rows: null, classId: null, key: '', keyTouched: false, choice: {}, files: {}, loading: false, closedOk: false, done: null, series: [], typesKeys: [] };

  // ---------- Läsa texten från Trelson ----------
  // Varje elev = tre rader: "Förnamn Efternamn 7B Skola 7-9", e-post, "poäng/max". Allt annat hoppas över.
  const SCORE = /^(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)$/;
  const CLASS_TOK = /^\d{1,2}[A-Za-zÅÄÖåäö]{1,3}$/;
  function parseNameLine(line) {
    const toks = line.trim().split(/\s+/);
    let ci = toks.findIndex((t, i) => i > 0 && CLASS_TOK.test(t));
    if (ci < 0) ci = toks.findIndex((t, i) => i > 0 && /^\d{1,2}$/.test(t));
    if (ci < 0) return { name: line.trim(), klass: '' };
    return { name: toks.slice(0, ci).join(' '), klass: toks[ci] };
  }
  function parse(text) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const rows = [];
    lines.forEach((l, i) => {
      const m = SCORE.exec(l);
      if (!m) return;
      let j = i - 1, email = '';
      if (j >= 0 && lines[j].includes('@') && !/\s/.test(lines[j])) { email = lines[j].toLowerCase(); j--; }
      if (j < 0 || SCORE.test(lines[j])) return;
      const { name, klass } = parseNameLine(lines[j]);
      const num = x => Number(String(x).replace(',', '.'));
      rows.push({ i: rows.length, name, klass, email, score: num(m[1]), max: num(m[2]) });
    });
    return rows;
  }

  // ---------- Hitta rätt elev ----------
  function namesOf(s, k) {
    const out = [s.name, s.fullName];
    const link = V() && V().linkOf(s.id);
    if (link) out.push(V().baseName(link));
    Object.entries(k.aliases || {}).forEach(([a, id]) => { if (id === s.id) out.push(a); });
    return [...new Set(out.filter(Boolean).map(nk))];
  }
  const classOf = sid => B().S.classes.find(k => k.students.some(s => s.id === sid)) || null;
  const studentOf = sid => { for (const k of B().S.classes) { const s = k.students.find(x => x.id === sid); if (s) return s; } return null; };
  // Eleven finns inte i klassen – kanske har hen bytt klass? Sök i övriga klasser på e-post och hela namnet.
  function otherClassMatch(r, k) {
    const others = B().S.classes.filter(x => x.id !== k.id);
    for (const kk of others) { const s = r.email && kk.students.find(x => x.email && x.email.toLowerCase() === r.email); if (s) return s.id; }
    const rk = nk(r.name);
    if (rk.split(' ').length < 2) return '';
    const hits = [];
    others.forEach(kk => kk.students.forEach(s => { if (namesOf(s, kk).includes(rk)) hits.push(s.id); }));
    return hits.length === 1 ? hits[0] : '';
  }
  // Returnerar { sid, how } där how = 'epost' | 'namn' | 'gissat' | 'annan' | ''
  function autoMatch(rows, k) {
    const res = rows.map(r => {
      const byMail = r.email && k.students.find(s => s.email && s.email.toLowerCase() === r.email);
      if (byMail) return { sid: byMail.id, how: 'epost' };
      const rk = nk(r.name);
      const exact = k.students.filter(s => namesOf(s, k).includes(rk));
      if (exact.length === 1) return { sid: exact[0].id, how: 'namn' };
      const toks = rk.split(' '), first = toks[0], last = toks[toks.length - 1];
      const fl = k.students.filter(s => namesOf(s, k).some(n => { const t = n.split(' '); return t.length > 1 && t[0] === first && t[t.length - 1] === last; }));
      if (fl.length === 1) return { sid: fl[0].id, how: 'namn' };
      // Bara förnamnet (med initial som "Alva S") – en gissning som visas gul
      const fn = k.students.filter(s => { const t = nk(s.name).split(' '); return t[0] === first && (t.length === 1 || (t[1].length <= 2 && last.startsWith(t[1].replace(/\W/g, '')))); });
      if (fn.length === 1) return { sid: fn[0].id, how: 'gissat' };
      const oc = otherClassMatch(r, k);
      if (oc) return { sid: oc, how: 'annan' };
      return { sid: '', how: '' };
    });
    // Samma elev får inte matchas två gånger
    const seen = new Map();
    res.forEach((m, i) => { if (m.sid) { if (seen.has(m.sid)) { res[i] = { sid: '', how: '' }; const j = seen.get(m.sid); res[j] = { sid: '', how: '' }; } else seen.set(m.sid, i); } });
    return res;
  }
  function pickClass(rows) {
    const S = B().S;
    const toks = {};
    rows.forEach(r => { if (r.klass) toks[r.klass.toLowerCase()] = (toks[r.klass.toLowerCase()] || 0) + 1; });
    const tok = Object.entries(toks).sort((a, b) => b[1] - a[1])[0];
    if (!tok) return null;
    const re = new RegExp('(^|[^\\p{L}\\p{N}])' + tok[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}\\p{N}])', 'iu');
    const hits = S.classes.filter(k => re.test(k.name));
    if (hits.length === 1) return hits[0].id;
    // Annars: den klass där flest namn känns igen
    let best = null, bestN = 0;
    S.classes.forEach(k => { const n = autoMatch(rows, k).filter(m => m.sid).length; if (n > bestN) { best = k.id; bestN = n; } });
    return best;
  }

  // ---------- Fältnamn och serier ----------
  // "Läxa 4 max 14" → { prefix: 'läxa', label: 'Läxa', n: 4, max: 14, maxWord: 'max' }; "glosor 1" → utan max
  function seriesOf(key) {
    let m = /^(.*?\S)\s+(\d+)\s+(max)\s+(\d+)\s*$/i.exec(String(key).trim());
    if (m) return { prefix: keyNorm(m[1]), label: m[1], n: +m[2], maxWord: m[3], max: +m[4] };
    m = /^(.*?\S)\s+(\d+)\s*$/.exec(String(key).trim());
    if (m && !/\d$/.test(m[1])) return { prefix: keyNorm(m[1]), label: m[1], n: +m[2], maxWord: '', max: null };
    return null;
  }
  function collectSeries(classKeys, typeKeys) {
    const map = new Map();
    const add = (key, inClass) => {
      const s = seriesOf(key); if (!s) return;
      const e = map.get(s.prefix) || { prefix: s.prefix, label: s.label, maxWord: s.maxWord, hasMax: false, nums: new Set(), classNums: new Set(), latest: -1, latestClass: -1, inClass: 0 };
      if (s.maxWord) e.hasMax = true;
      e.nums.add(s.n); if (inClass) { e.classNums.add(s.n); e.inClass++; }
      e.latest = Math.max(e.latest, s.n);
      // Stilen (stor/liten bokstav) tas från det senaste fältet – i klassens egna filer om det finns där
      const rank = (inClass ? 1000000 : 0) + s.n;
      if (rank >= (e.styleRank || -1)) { e.styleRank = rank; e.label = s.label; if (s.maxWord) e.maxWord = s.maxWord; }
      map.set(s.prefix, e);
    };
    typeKeys.forEach(k => add(k, false));
    classKeys.forEach(k => add(k, true));
    return [...map.values()].sort((a, b) => (b.inClass > 0) - (a.inClass > 0) || (b.hasMax - a.hasMax) || b.latest - a.latest);
  }
  function nextKey(ser, max) {
    const nums = ser.classNums.size ? ser.classNums : ser.nums;
    const n = (nums.size ? Math.max(...nums) : 0) + 1;
    return ser.hasMax && max ? `${ser.label} ${n} ${ser.maxWord || 'max'} ${max}` : `${ser.label} ${n}`;
  }

  // ---------- Skriva ett fält i frontmatter ----------
  // Rör bara raden för fältet. Finns det inte läggs det efter det sista fältet i samma serie, annars sist.
  const keyOf = l => { const m = /^([^\s#\-][^:]*):(\s|$)/.exec(l); return m ? m[1].trim() : null; };
  function setProp(text, key, value) {
    const bom = text.startsWith('﻿') ? '﻿' : '';
    const t = bom ? text.slice(1) : text;
    const eol = t.includes('\r\n') ? '\r\n' : '\n';
    const lines = t.split(/\r?\n/);
    const line = `${key}: ${value}`;
    if (!/^---\s*$/.test(lines[0] || '')) return { text: bom + ['---', line, '---'].join(eol) + eol + t, old: undefined, key, created: true };
    const end = lines.findIndex((l, i) => i > 0 && /^---\s*$/.test(l));
    if (end < 0) throw new Error('Metadatan saknar avslutande ---');
    const cont = i => { let j = i + 1; while (j < end && /^\s+\S/.test(lines[j])) j++; return j; };
    const kn = keyNorm(key);
    for (let i = 1; i < end; i++) {
      const k = keyOf(lines[i]);
      if (k && keyNorm(k) === kn) {
        const j = cont(i);
        const old = lines[i].slice(lines[i].indexOf(':') + 1).trim();
        lines.splice(i, j - i, `${k}: ${value}`);
        return { text: bom + lines.join(eol), old, key: k, created: false };
      }
    }
    const ser = seriesOf(key);
    let at = end;
    if (ser) for (let i = 1; i < end; i++) { const k = keyOf(lines[i]); const s2 = k && seriesOf(k); if (s2 && s2.prefix === ser.prefix) at = cont(i); }
    lines.splice(at, 0, line);
    return { text: bom + lines.join(eol), old: undefined, key, created: true };
  }
  // Ta bort en egenskap (med eventuella fortsättningsrader). Ger { text, old } – old är undefined om den inte fanns.
  function removeProp(text, key) {
    const bom = text.startsWith('\ufeff') ? '\ufeff' : '';
    const t = bom ? text.slice(1) : text;
    const eol = t.includes('\r\n') ? '\r\n' : '\n';
    const lines = t.split(/\r?\n/);
    if (!/^---\s*$/.test(lines[0] || '')) return { text, old: undefined };
    const end = lines.findIndex((l, i) => i > 0 && /^---\s*$/.test(l));
    if (end < 0) return { text, old: undefined };
    const kn = keyNorm(key);
    for (let i = 1; i < end; i++) {
      const k = keyOf(lines[i]);
      if (k && keyNorm(k) === kn) {
        let j = i + 1; while (j < end && /^\s+\S/.test(lines[j])) j++;
        const old = lines[i].slice(lines[i].indexOf(':') + 1).trim();
        lines.splice(i, j - i);
        return { text: bom + lines.join(eol), old };
      }
    }
    return { text, old: undefined };
  }
  function getProp(text, key) {
    const fm = O() ? O().parseFrontmatter(text) : null;
    if (!fm) return undefined;
    const k = Object.keys(fm).find(x => keyNorm(x) === keyNorm(key));
    return k === undefined ? undefined : fm[k];
  }
  // types.json: lägg till fältet som "number" om det inte redan finns
  function addNumberType(json, key) {
    let obj;
    try { obj = JSON.parse(json); } catch (e) { return null; }
    obj.types = obj.types || {};
    if (Object.keys(obj.types).some(k => keyNorm(k) === keyNorm(key))) return { changed: false };
    obj.types[key] = 'number';
    return { changed: true, text: JSON.stringify(obj, null, 2) };
  }

  // ---------- Läsa elevfilerna för klassen ----------
  const curClass = () => B().S.classes.find(k => k.id === sess.classId) || null;
  async function loadFiles() {
    const k = curClass(), v = V();
    sess.files = {}; sess.series = []; sess.typesKeys = [];
    if (!k || !v || !v.ok()) return;
    sess.loading = true; B().render();
    const keys = new Set();
    for (const s of k.students) {
      const path = v.linkOf(s.id);
      if (!path) continue;
      try {
        const text = await v.readText(path);
        sess.files[s.id] = { path, text };
        const fm = O().parseFrontmatter(text) || {};
        Object.keys(fm).forEach(x => keys.add(x));
      } catch (e) { sess.files[s.id] = { path, error: 'Hittar inte filen – den kan ha flyttats eller bytt namn.' }; }
    }
    const tj = await v.readTypes();
    if (tj) { try { sess.typesKeys = Object.keys(JSON.parse(tj).types || {}); } catch (e) { /* ignore */ } }
    sess.hasTypes = !!tj;
    // Elever från andra klasser (t.ex. efter ett klassbyte) som finns i listan
    const p0 = plan();
    if (p0) for (const r of p0.rows) if (r.sid && !sess.files[r.sid]) await loadOne(r.sid);
    sess.series = collectSeries([...keys], sess.typesKeys);
    if (!sess.keyTouched) suggestKey();
    sess.loading = false; B().render();
  }
  async function loadOne(sid) {
    const v = V(), path = v && v.linkOf(sid);
    if (!path) { delete sess.files[sid]; return; }
    try { sess.files[sid] = { path, text: await v.readText(path) }; }
    catch (e) { sess.files[sid] = { path, error: 'Hittar inte filen – den kan ha flyttats eller bytt namn.' }; }
  }
  // Förslag på elevfil för en elev som inte är kopplad: en fil i valvet med samma namn som i Trelson
  function fileSuggestion(r) {
    const v = V();
    if (!v || !r.sid) return null;
    const s = studentOf(r.sid), kk = classOf(r.sid);
    const want = new Set([nk(r.name), ...(s ? namesOf(s, kk).filter(n => n.includes(' ')) : [])]);
    const hits = v.files().filter(f => want.has(nk(f.name)));
    return hits.length === 1 ? { path: hits[0].path, name: hits[0].name, klass: hits[0].klass } : hits.length > 1 ? { many: hits.length } : null;
  }
  async function linkRows(idxs) {
    const p = plan(), v = V();
    if (!p || !v) return;
    let n = 0;
    for (const i of idxs) {
      const r = p.rows[i]; const f = r && fileSuggestion(r);
      if (!f || !f.path) continue;
      v.link(classOf(r.sid), studentOf(r.sid), f.path); n++;
    }
    await loadFiles();   // läs filerna igen – nu vet appen vilka fält klassen har
    if (n) B().toast(`${n} ${n === 1 ? 'elev är kopplad' : 'elever är kopplade'} till sin elevfil.`);
  }
  function suggestKey() {
    const max = sess.rows && sess.rows[0] ? sess.rows[0].max : null;
    const r = store();
    const ser = sess.series.find(x => x.prefix === r.lastSeries) || sess.series.find(x => x.hasMax && x.inClass) || sess.series.find(x => x.hasMax) || sess.series[0];
    sess.key = ser ? nextKey(ser, max) : (max ? `Läxa 1 max ${max}` : 'Läxa 1');
  }

  // ---------- Rader i förhandsgranskningen ----------
  function plan() {
    const k = curClass();
    if (!k || !sess.rows) return null;
    const auto = autoMatch(sess.rows, k);
    const rows = sess.rows.map((r, i) => {
      const ch = sess.choice[i];
      const sid = ch === undefined ? auto[i].sid : ch === 'skip' ? '' : ch;
      const how = ch === undefined ? auto[i].how : ch === 'skip' ? 'skip' : 'vald';
      const f = sid ? sess.files[sid] : null;
      const old = f && f.text ? getProp(f.text, sess.key) : undefined;
      const oldTxt = old === undefined ? null : Array.isArray(old) ? old.join(', ') : String(old);
      let status;
      if (!sid) status = how === 'skip' ? 'skip' : 'unmatched';
      else if (!V() || !V().linkOf(sid)) status = 'nolink';
      else if (f && f.error) status = 'error';
      else if (oldTxt === null || oldTxt === '') status = 'new';
      else if (Number(oldTxt) === r.score) status = 'same';
      else status = 'change';
      return Object.assign({}, r, { sid, how, oldTxt, status });
    });
    const used = new Set(rows.map(r => r.sid).filter(Boolean));
    const dup = rows.filter(r => r.sid && rows.filter(x => x.sid === r.sid).length > 1).map(r => r.sid);
    const missing = k.students.filter(s => !used.has(s.id));
    const toWrite = rows.filter(r => ['new', 'change'].includes(r.status) && !dup.includes(r.sid));
    return { k, rows, missing, toWrite, dup: new Set(dup) };
  }

  // ---------- Skriv ----------
  const pad = n => String(n).padStart(2, '0');
  async function write() {
    const p = plan(), v = V(), { toast, save } = B();
    if (!p || !v || !v.ok() || !sess.key.trim()) return;
    const key = sess.key.trim();
    if (!p.toWrite.length) { toast('Inget att skriva – alla värden finns redan.'); return; }
    const d = new Date(), stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}`;
    const out = { written: [], failed: [], backup: '', types: '' };
    sess.loading = true; B().render();
    for (const r of p.toWrite) {
      const path = v.linkOf(r.sid);
      try {
        const text = await v.readText(path);               // läs igen – filen kan ha ändrats
        out.backup = await v.backupStudentFile(stamp, path, text);
        const res = setProp(text, key, r.score);
        if (res.text !== text) await v.writeText(path, res.text);
        sess.files[r.sid] = { path, text: res.text };
        out.written.push(r);
      } catch (e) { out.failed.push({ r, err: String(e.message || e) }); }
    }
    // Fälttypen "Number" i Obsidian
    try {
      const tj = await v.readTypes();
      if (tj === null) out.types = 'missing';
      else {
        const t = addNumberType(tj, key);
        if (!t) out.types = 'bad';
        else if (t.changed) { await v.backupStudentFile(stamp, '.obsidian/types.json', tj); await v.writeTypes(t.text); out.types = 'added'; }
        else out.types = 'exists';
      }
    } catch (e) { out.types = 'error'; }
    // Kom ihåg e-post och smeknamn, så att nästa import går av sig själv
    const k = p.k;
    out.written.forEach(r => {
      const kk = classOf(r.sid) || k;
      const s = kk.students.find(x => x.id === r.sid);
      if (!s) return;
      if (r.email && !s.email) s.email = r.email;
      if (r.how === 'vald' && !namesOf(s, kk).includes(nk(r.name))) { kk.aliases = kk.aliases || {}; kk.aliases[nk(r.name)] = s.id; }
    });
    const ser = seriesOf(key);
    const R = store();
    if (ser) R.lastSeries = ser.prefix;
    R.history.unshift({ id: B().uid(), at: d.toISOString(), classId: k.id, key, n: out.written.length, missing: p.missing.map(s => s.id) });
    R.history = R.history.slice(0, 30);
    save();
    sess.done = { key, out, missing: p.missing.map(s => s.name) };
    sess.loading = false; sess.closedOk = false;
    B().render();
    toast(`${out.written.length} elevfiler uppdaterade med ${key}.`);
  }

  // ---------- Vy ----------
  const STATUS = {
    new: ['Nytt fält', 'ok'], change: ['Ändras', 'warn'], same: ['Finns redan', 'muted'], nolink: ['Ingen elevfil kopplad', 'bad'],
    error: ['Hittar inte filen', 'bad'], unmatched: ['Välj elev', 'bad'], skip: ['Hoppas över', 'muted']
  };
  function render(v) {
    const { esc, S } = B();
    const vv = V();
    const ok = vv && vv.ok();
    let html = `<div class="wrap res">
      <section class="card"><h2 class="h">📊 Resultat från Trelson</h2>
        <p class="small muted">Klistra in resultatlistan från Trelson. Appen hittar eleverna och poängen, och skriver poängen som ett fält i varje elevs fil i Obsidian – t.ex. <code>Läxa 5 max 14: 9</code>. Du ser allt innan något skrivs. Allt stannar här på datorn.</p>
        ${!ok ? `<p class="warn-box">📓 ${vv && vv.connected() ? 'Chrome behöver din tillåtelse till valvet igen.' : 'Koppla först ditt Obsidian-valv (Elevlogg → 📓 Obsidian) och klassen till elevfilerna.'} <button class="btn small-btn ${vv && vv.connected() ? 'primary' : ''}" data-res="${vv && vv.connected() ? 'allow' : 'connect'}">${vv && vv.connected() ? 'Tillåt igen' : 'Gå till Obsidian'}</button></p>` : ''}
        <textarea class="res-paste" data-res-text rows="${sess.rows ? 4 : 9}" placeholder="Markera listan i Trelson, kopiera (Ctrl+C) och klistra in här (Ctrl+V).">${esc(sess.text)}</textarea>
        <div class="row gap wrap"><button class="btn primary" data-res="parse">Läs in</button>${sess.text ? '<button class="btn ghost" data-res="clear">Töm</button>' : ''}</div>
      </section>`;
    if (sess.done) html += doneCard();
    if (sess.rows && !sess.rows.length) html += `<section class="card"><p class="warn-text">Hittade inga resultat i texten. Appen letar efter rader med poäng som <code>5/14</code>, med namn och e-post på raderna ovanför.</p></section>`;
    if (sess.rows && sess.rows.length) {
      const max = sess.rows[0].max;
      const klassTok = [...new Set(sess.rows.map(r => r.klass).filter(Boolean))].join(', ');
      html += `<section class="card"><h3 class="h3">1. Klass och fält</h3>
        <p class="small">Hittade <b>${sess.rows.length}</b> elever${klassTok ? ` i <b>${esc(klassTok)}</b>` : ''} · max <b>${max}</b> poäng.</p>
        <div class="row gap wrap">
          <label class="field">Klass i appen <select data-res-class><option value="">– välj klass –</option>${S.classes.map(k => `<option value="${k.id}" ${k.id === sess.classId ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>
          ${sess.series.length ? `<label class="field">Serie <select data-res-series><option value="">– eget namn –</option>${sess.series.map(x => `<option value="${esc(x.prefix)}" ${seriesOf(sess.key) && seriesOf(sess.key).prefix === x.prefix ? 'selected' : ''}>${esc(x.label)} (${[...(x.classNums.size ? x.classNums : x.nums)].sort((a, b) => a - b).join(', ')})</option>`).join('')}</select></label>` : ''}
          <label class="field grow">Fältnamn i Obsidian <input class="grow" data-res-key value="${esc(sess.key)}" placeholder="t.ex. Läxa 5 max 14"></label>
        </div>
        <p class="small muted">Appen föreslår nästa nummer i serien, i samma stil som det senaste fältet. Max-poängen hämtas från Trelson. Du kan skriva ett eget namn.</p>
        ${sess.loading ? '<p class="small muted">Läser elevfilerna …</p>' : ''}
      </section>`;
      html += previewCard();
    }
    html += historyCard();
    html += '</div>';
    v.innerHTML = html;
  }
  function previewCard() {
    const { esc } = B();
    const p = plan();
    if (!p) return '';
    const byName = (a, b) => (a.fullName || a.name).localeCompare(b.fullName || b.name, 'sv');
    const optList = (k, sel) => k.students.slice().sort(byName).map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.fullName || s.name)}</option>`).join('');
    const others = B().S.classes.filter(k => k.id !== p.k.id && k.students.length);
    const opts = (sel) => `<option value="">– välj elev –</option><optgroup label="${esc(p.k.name)}">${optList(p.k, sel)}</optgroup>${others.map(k => `<optgroup label="Annan klass: ${esc(k.name)}">${optList(k, sel)}</optgroup>`).join('')}<option value="skip">Hoppa över</option>`;
    const rows = p.rows.map(r => {
      const [lbl, cls] = p.dup.has(r.sid) ? ['Samma elev två gånger', 'bad'] : STATUS[r.status];
      const oc = r.sid && classOf(r.sid);
      const howTag = (r.how === 'gissat' ? ' <span class="tag warn-tag" title="Bara förnamnet stämde – kontrollera">gissad</span>' : r.how === 'epost' ? ' <span class="tag" title="Känd sedan förra gången">e-post</span>' : '')
        + (oc && oc.id !== p.k.id ? ` <span class="tag other-tag" title="Eleven går i en annan klass i appen – poängen skrivs i samma elevfil som vanligt">${esc(oc.name)}</span>` : '');
      const sug = r.status === 'nolink' ? fileSuggestion(r) : null;
      const linkCell = r.status !== 'nolink' ? '' : sug && sug.path
        ? `<div class="small"><button class="btn small-btn" data-res-link="${r.i}">🔗 Koppla till ${esc(sug.name)}</button></div>`
        : `<div class="small muted">${sug && sug.many ? `${sug.many} elevfiler heter så – koppla under 📓 Obsidian.` : 'Hittar ingen elevfil med det namnet – koppla under 📓 Obsidian.'}</div>`;
      return `<tr class="st-${r.status}">
        <td><b>${esc(r.name)}</b><div class="small muted">${esc(r.email)}</div></td>
        <td><select data-res-pick="${r.i}" class="${r.sid ? '' : 'need'}">${opts(r.how === 'skip' ? 'skip' : r.sid)}</select>${howTag}</td>
        <td class="num"><b>${r.score}</b> <span class="muted small">/ ${r.max}</span></td>
        <td class="num">${r.oldTxt === null || r.oldTxt === '' ? '<span class="muted">–</span>' : esc(r.oldTxt)}</td>
        <td><span class="res-st ${cls}">${lbl}</span>${linkCell}</td></tr>`;
    }).join('');
    const unresolved = p.rows.filter(r => r.status === 'unmatched').length;
    const nolink = p.rows.filter(r => r.status === 'nolink').length;
    const v = V();
    return `<section class="card"><h3 class="h3">2. Kontrollera</h3>
      <table class="tbl res-table"><thead><tr><th>I Trelson</th><th>Elev i appen</th><th class="num">Poäng</th><th class="num">Nu i filen</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      ${unresolved ? `<p class="small warn-text">${unresolved} ${unresolved === 1 ? 'elev' : 'elever'} känns inte igen – välj rätt elev i listan, eller <i>Hoppa över</i>.</p>` : ''}
      ${nolink ? (() => { const can = p.rows.filter(r => r.status === 'nolink' && (fileSuggestion(r) || {}).path); return `<div class="res-nolink"><p class="small"><b>Ingen elevfil kopplad</b> betyder att appen vet vem eleven är, men inte vilken fil i Obsidian som hör till eleven. ${can.length ? 'Appen har hittat elevfiler med samma namn som i Trelson – kontrollera och koppla dem:' : 'Koppla eleverna under Elevlogg → 📓 Obsidian.'}</p>
        ${can.length > 1 ? `<button class="btn small-btn primary" data-res="linkall">🔗 Koppla alla ${can.length} förslag</button>` : ''}</div>`; })() : ''}
      ${p.missing.length ? `<div class="res-missing"><b>Saknar resultat (${p.missing.length})</b> <span class="small muted">– finns i klassen men inte i listan från Trelson:</span>
        <div class="chips">${p.missing.map(s => `<span class="chip">${esc(s.name)}</span>`).join('')}</div>
        <button class="btn small-btn ghost" data-res="copymissing">📋 Kopiera namnen</button></div>` : '<p class="small good-text">Alla i klassen har ett resultat.</p>'}
      </section>
      <section class="card res-write"><h3 class="h3">3. Skriv till Obsidian</h3>
        <div class="warn-box">
          <p><b>Stäng Obsidian helt innan du skriver.</b> Annars kan Obsidian skriva över ändringarna med det som redan finns öppet.</p>
          <p class="small">Appen sparar först en kopia av varje elevfil i <code>${esc((B().S.log && B().S.log.obs && B().S.log.obs.folder) || 'Elevloggar')}/Säkerhetskopior/elevfiler/</code>. Kopiorna slutar på <code>.md.bak</code>, så att Obsidian inte läser in dem som elever. Bara fältet <b>${esc(sess.key || '…')}</b> ändras – allt annat i filerna lämnas som det är.${sess.hasTypes === false ? ' (Hittade ingen <code>.obsidian/types.json</code> – Obsidian sätter då själv typen när fältet dyker upp.)' : ' Fältet får typen <i>Number</i> i Obsidian.'}</p>
          <label class="check"><input type="checkbox" data-res-closed ${sess.closedOk ? 'checked' : ''}> Obsidian är stängt</label>
        </div>
        <div class="row gap wrap"><button class="btn primary" data-res="write" ${p.toWrite.length && sess.closedOk && sess.key.trim() && v && v.ok() && !sess.loading ? '' : 'disabled'}>Skriv till ${p.toWrite.length} ${p.toWrite.length === 1 ? 'elevfil' : 'elevfiler'}</button>
          ${p.rows.some(r => r.status === 'same') ? `<span class="small muted">${p.rows.filter(r => r.status === 'same').length} har redan samma värde och hoppas över.</span>` : ''}</div>
      </section>`;
  }
  function doneCard() {
    const { esc } = B();
    const d = sess.done, o = d.out;
    const types = { added: 'Fältet har fått typen Number i Obsidian.', exists: 'Fältet hade redan en typ i Obsidian.', missing: 'Hittade ingen .obsidian/types.json – Obsidian sätter själv typen.', bad: 'Kunde inte läsa .obsidian/types.json – typen ändrades inte.', error: 'Kunde inte skriva .obsidian/types.json.' }[o.types] || '';
    return `<section class="card res-done"><h3 class="h3">✅ Klart – ${esc(d.key)}</h3>
      <p><b>${o.written.length}</b> elevfiler uppdaterade.${o.failed.length ? ` <span class="bad-text">${o.failed.length} misslyckades:</span>` : ''}</p>
      ${o.failed.length ? `<ul class="small">${o.failed.map(f => `<li>${esc(f.r.name)}: ${esc(f.err)}</li>`).join('')}</ul>` : ''}
      <p class="small muted">${esc(types)}${o.backup ? ` Kopior av filerna: <code>${esc(o.backup)}</code>.` : ''}</p>
      ${d.missing.length ? `<p class="small">Saknar resultat: ${d.missing.map(esc).join(', ')}</p>` : ''}
      <button class="btn small-btn ghost" data-res="newimport">Ny import</button></section>`;
  }
  function historyCard() {
    const { esc, S } = B();
    const h = store().history;
    if (!h.length) return '';
    const kn = id => (S.classes.find(k => k.id === id) || {}).name || '?';
    return `<section class="card"><h3 class="h3">Senaste importer</h3><table class="tbl small"><tbody>${h.slice(0, 10).map(x => `<tr><td>${esc(new Date(x.at).toLocaleString('sv-SE').slice(0, 16))}</td><td>${esc(kn(x.classId))}</td><td><b>${esc(x.key)}</b></td><td>${x.n} elever</td><td class="muted">${x.missing && x.missing.length ? `${x.missing.length} saknade` : ''}</td></tr>`).join('')}</tbody></table></section>`;
  }

  // ---------- Händelser ----------
  function readText() { const ta = document.querySelector('[data-res-text]'); if (ta) sess.text = ta.value; }
  function doParse() {
    readText();
    sess.rows = parse(sess.text); sess.choice = {}; sess.done = null; sess.keyTouched = false; sess.closedOk = false;
    if (sess.rows.length) { sess.classId = pickClass(sess.rows) || sess.classId; loadFiles(); }
    B().render();
  }
  function onClick(e) {
    const lk = e.target.closest('[data-res-link]');
    if (lk) { readKey(); linkRows([+lk.dataset.resLink]); return true; }
    const t = e.target.closest('[data-res]');
    if (!t) return false;
    const a = t.dataset.res;
    if (a === 'parse') doParse();
    if (a === 'clear') { Object.assign(sess, { text: '', rows: null, choice: {}, done: null, key: '', keyTouched: false, closedOk: false }); B().render(); }
    if (a === 'newimport') { Object.assign(sess, { text: '', rows: null, choice: {}, done: null, key: '', keyTouched: false, closedOk: false }); B().render(); }
    if (a === 'write') { readKey(); write(); }
    if (a === 'connect') { if (window.Elevlogg && window.Elevlogg.setView) window.Elevlogg.setView('obsidian'); B().ui.tab = 'elevlogg'; B().render(); }
    if (a === 'allow') O().reconnect().then(() => { if (sess.rows) loadFiles(); else B().render(); });
    if (a === 'linkall') { readKey(); const p = plan(); linkRows(p.rows.filter(r => r.status === 'nolink').map(r => r.i)); }
    if (a === 'copymissing') { const p = plan(); const txt = p ? p.missing.map(s => s.fullName || s.name).join('\n') : ''; navigator.clipboard && navigator.clipboard.writeText(txt).then(() => B().toast('Namnen är kopierade.'), () => B().toast('Kunde inte kopiera.')); }
    return true;
  }
  function readKey() { const i = document.querySelector('[data-res-key]'); if (i) sess.key = i.value; }
  function onChange(e) {
    const t = e.target;
    if (t.matches('[data-res-text]')) { sess.text = t.value; return true; }
    if (t.matches('[data-res-class]')) { readKey(); sess.classId = t.value || null; sess.choice = {}; sess.keyTouched = false; loadFiles(); B().render(); return true; }
    if (t.matches('[data-res-series]')) {
      const ser = sess.series.find(x => x.prefix === t.value);
      if (ser) { sess.key = nextKey(ser, sess.rows && sess.rows[0] && sess.rows[0].max); sess.keyTouched = true; }
      B().render(); return true;
    }
    if (t.matches('[data-res-key]')) { sess.key = t.value; sess.keyTouched = true; B().render(); return true; }
    if (t.matches('[data-res-pick]')) {
      readKey(); const i = +t.dataset.resPick; sess.choice[i] = t.value === '' ? undefined : t.value; if (t.value === '') delete sess.choice[i];
      if (t.value && t.value !== 'skip' && !sess.files[t.value]) loadOne(t.value).then(() => B().render());
      B().render(); return true;
    }
    if (t.matches('[data-res-closed]')) { readKey(); sess.closedOk = t.checked; B().render(); return true; }
    return false;
  }
  // Klistrar man in läses texten direkt
  document.addEventListener('paste', e => {
    if (!e.target.matches || !e.target.matches('[data-res-text]')) return;
    setTimeout(() => { if (!sess.rows || !sess.rows.length) doParse(); }, 30);
  });

  window.Resultat = { render, onClick, onChange, parse, match: autoMatch, namesOf, setProp, getProp, removeProp, seriesOf, collectSeries, nextKey, addNumberType, _sess: sess };
})();
