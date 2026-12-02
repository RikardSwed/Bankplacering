/* Elevlogg – anteckningar om händelser (positiva och negativa) per elev.
   Loggposterna sparas lokalt i webbläsarens IndexedDB. Inställningar (beteenden, ämnen)
   ligger i appens vanliga data (S.log). Inget skickas någonstans. */
(function () {
  'use strict';
  const B = () => window.BP;
  const $ = (s, r = document) => r.querySelector(s);

  // ---------- Lagring (IndexedDB) ----------
  const DB_NAME = 'bankplacering-elevlogg', STORE = 'entries';
  let db = null, entries = [], loaded = false, loadErr = null;
  function openDB() {
    return new Promise((res, rej) => {
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains(STORE)) rq.result.createObjectStore(STORE, { keyPath: 'id' }); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
  }
  async function load() {
    try {
      db = await openDB();
      entries = await new Promise((res, rej) => {
        const t = db.transaction(STORE).objectStore(STORE).getAll();
        t.onsuccess = () => res(t.result || []);
        t.onerror = () => rej(t.error);
      });
    } catch (e) { loadErr = e; entries = []; }
    loaded = true;
    const tab = B() && B().ui.tab;
    if (tab === 'elevlogg' || tab === 'hem') B().render();
  }
  function put(e) {
    const i = entries.findIndex(x => x.id === e.id);
    if (i >= 0) entries[i] = e; else entries.push(e);
    if (db) db.transaction(STORE, 'readwrite').objectStore(STORE).put(e);
  }
  function remove(id) {
    entries = entries.filter(x => x.id !== id);
    if (db) db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id);
  }

  // ---------- Inställningar: ämnen och beteenden ----------
  const DEFAULT_BEHAVIORS = [
    ['neg', 'Pratar under genomgång'], ['neg', 'Stör andra'], ['neg', 'Gungar på stolen'], ['neg', 'Mobilen'],
    ['neg', 'Datorn – gör annat än uppgiften'], ['neg', 'Kommer sent'], ['neg', 'Saknar material'], ['neg', 'Lämnar platsen'],
    ['neg', 'Olämpligt språk'], ['neg', 'Arbetar inte'],
    ['neg', 'Sparkar på bollen när man inte ska', 'Idrott'], ['neg', 'Saknar idrottskläder', 'Idrott'],
    ['pos', 'Arbetar fokuserat'], ['pos', 'Hjälper en klasskamrat'], ['pos', 'Aktiv i diskussionen'], ['pos', 'Visar förbättring'],
    ['pos', 'Tar ansvar'], ['pos', 'Bra samarbete']
  ];
  function cfg() {
    const { S, uid } = B();
    if (!S.log) S.log = {};
    const L = S.log;
    if (!Array.isArray(L.subjects)) L.subjects = ['Engelska', 'Idrott'];
    if (!Array.isArray(L.behaviors)) L.behaviors = DEFAULT_BEHAVIORS.map(([kind, label, subject]) => ({ id: uid(), kind, label, subject: subject || '' }));
    if (!L.classSubject) L.classSubject = {};
    if (!L.classSource) L.classSource = {};
    return L;
  }
  const RESPONSES = [['', 'Ingen tillsägelse'], ['direct', 'Rättade sig direkt'], ['after', 'Rättade sig efter flera'], ['not', 'Rättade sig inte']];
  const RESP_LABEL = Object.fromEntries(RESPONSES);

  // ---------- Hjälpfunktioner ----------
  const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = () => isoOf(new Date());
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() + n); return isoOf(d); };
  const WD = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag'];
  const wdIdx = iso => (new Date(iso + 'T12:00').getDay() + 6) % 7;
  const longDay = iso => { const d = new Date(iso + 'T12:00'); return `${WD[wdIdx(iso)]} ${d.getDate()} ${d.toLocaleDateString('sv-SE', { month: 'long' })}`; };
  const shortDay = iso => { const d = new Date(iso + 'T12:00'); return `${WD[wdIdx(iso)].slice(0, 3)} ${d.getDate()}/${d.getMonth() + 1}`; };
  const mondayOf = iso => addDays(iso, -wdIdx(iso));
  function isoWeek(iso) {
    const d = new Date(iso + 'T12:00');
    d.setDate(d.getDate() - wdIdx(iso) + 3);
    const jan4 = new Date(d.getFullYear(), 0, 4, 12);
    return 1 + Math.round(((d - jan4) / 864e5 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
  }
  const hm = ts => ts.slice(11, 16);
  function studentIndex() {
    const m = new Map();
    B().S.classes.forEach(k => k.students.forEach(s => m.set(s.id, { s, k })));
    return m;
  }
  const behaviorOf = id => cfg().behaviors.find(b => b.id === id);
  const labelOf = e => (behaviorOf(e.behaviorId) || {}).label || e.behaviorLabel || 'Anteckning';

  // Var eleven sitter: aktuell lottning för klassen, eller den senast sparade placeringen
  function placementFor(classId) {
    const { S, room } = B();
    const L = cfg();
    const want = L.classSource[classId];
    const opts = [];
    if (S.current && S.current.classId === classId && room(S.current.roomId) && Object.keys(S.current.assignment || {}).length) {
      opts.push({ id: 'current', name: 'Aktuell lottning', roomId: S.current.roomId, assignment: S.current.assignment });
    }
    S.results.filter(r => r.classId === classId && room(r.roomId)).slice().reverse()
      .forEach(r => opts.push({ id: r.id, name: r.name, roomId: r.roomId, assignment: r.assignment }));
    let p = null;
    if (want === 'none') p = null;
    else p = opts.find(o => o.id === want) || opts[0] || null;
    return { p, opts };
  }
  // Bänkgranne och elever som sitter nära, enligt placeringen
  function neighborsOf(p, sid) {
    if (!p) return { close: [], near: [] };
    const r = B().room(p.roomId);
    const G = Lottning.geometry(r); // global från lottning.js
    const seatOf = Object.entries(p.assignment).find(([, st]) => st === sid);
    if (!seatOf) return { close: [], near: [] };
    const s = G.seats.find(x => x.id === seatOf[0]);
    if (!s) return { close: [], near: [] };
    const at = idx => p.assignment[G.seats[idx].id];
    const close = [at(G.partner[s.idx]), ...(G.neigh[s.idx] || []).map(at)].filter(Boolean);
    const near = (G.near[s.idx] || []).map(at).filter(x => x && !close.includes(x));
    return { close, near };
  }

  // ---------- Vyläge ----------
  const st = {
    view: 'lektion', classId: null, subject: null, studentId: null,
    period: 'month', weekOff: 0, day: null, kind: 'all', subj: 'all', onlyFollow: false
  };
  function ensureClass() {
    const { S } = B();
    if (!S.classes.some(k => k.id === st.classId)) st.classId = (B().ui.classId && S.classes.some(k => k.id === B().ui.classId)) ? B().ui.classId : (S.classes[0] || {}).id || null;
    const L = cfg();
    if (!st.subject || !L.subjects.includes(st.subject)) st.subject = L.classSubject[st.classId] || L.subjects[0] || '';
  }
  function filtered(list) {
    return list.filter(e => (st.kind === 'all' || e.kind === st.kind) && (st.subj === 'all' || e.subject === st.subj) && (!st.onlyFollow || (e.followUp && !e.followDone)));
  }
  function periodStart() {
    const t = today();
    if (st.period === 'week') return mondayOf(t);
    if (st.period === 'month') return t.slice(0, 8) + '01';
    if (st.period === '30') return addDays(t, -29);
    if (st.period === 'term') { const m = +t.slice(5, 7); return m >= 8 ? t.slice(0, 4) + '-08-01' : t.slice(0, 4) + '-01-01'; }
    return '0000';
  }
  const PERIODS = [['week', 'Den här veckan'], ['month', 'Den här månaden'], ['30', 'Senaste 30 dagarna'], ['term', 'Terminen'], ['all', 'Allt']];

  // ---------- Rendering ----------
  function render(v) {
    const { esc } = B();
    ensureClass();
    if (!loaded) { v.innerHTML = '<section class="card"><p class="muted">Läser in elevloggen …</p></section>'; return; }
    const tabs = [['lektion', '✏️ Lektion'], ['elev', '👤 Elev'], ['klass', '👥 Klass'], ['tid', '📅 Tid'], ['inst', '⚙️ Inställningar']];
    const follow = entries.filter(e => e.followUp && !e.followDone).length;
    v.innerHTML = `<div class="wrap elog">
      <section class="card elog-head">
        <div class="row between wrap"><h2 class="h">Elevlogg</h2>
          <div class="seg elog-tabs">${tabs.map(([id, l]) => `<button class="${st.view === id ? 'on' : ''}" data-elview="${id}">${l}</button>`).join('')}</div></div>
        ${loadErr ? '<p class="bad-text small">Webbläsaren tillåter inte lokal lagring (IndexedDB) här – anteckningar sparas inte.</p>' : ''}
        ${follow ? `<p class="small"><button class="linkbtn" data-elfollow>⚑ ${follow} ${follow === 1 ? 'händelse' : 'händelser'} att följa upp</button></p>` : ''}
      </section>
      <div id="elog-body"></div>
    </div>`;
    const body = $('#elog-body', v);
    ({ lektion: renderLesson, elev: renderStudent, klass: renderClass, tid: renderTime, inst: renderSettings }[st.view] || renderLesson)(body);
  }

  function classSelect() {
    const { S, esc } = B();
    return `<label class="field">Klass <select data-elclass>${S.classes.map(k => `<option value="${k.id}" ${k.id === st.classId ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>`;
  }
  function filterBar(withPeriod) {
    const { esc } = B();
    const L = cfg();
    return `<div class="row wrap gap elog-filter">
      ${withPeriod ? `<label class="field">Period <select data-elperiod>${PERIODS.map(([v2, l]) => `<option value="${v2}" ${st.period === v2 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      <label class="field">Visa <select data-elkind><option value="all">Alla</option><option value="neg" ${st.kind === 'neg' ? 'selected' : ''}>Bara negativa</option><option value="pos" ${st.kind === 'pos' ? 'selected' : ''}>Bara positiva</option></select></label>
      <label class="field">Ämne <select data-elsubj><option value="all">Alla ämnen</option>${L.subjects.map(s => `<option ${st.subj === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      <label class="check small"><input type="checkbox" data-elonlyfollow ${st.onlyFollow ? 'checked' : ''}> Bara att följa upp</label>
    </div>`;
  }

  // En loggpost som rad
  function entryHTML(e, ctx = {}) {
    const { esc } = B();
    const idx = ctx.idx || studentIndex();
    const nm = id => (idx.get(id) ? idx.get(id).s.name : '(borttagen elev)');
    const involved = ctx.forStudent && e.studentId !== ctx.forStudent;
    return `<div class="elog-entry ${e.kind} ${involved ? 'involved' : ''}">
      <div class="ee-when"><b>${ctx.noDate ? '' : esc(shortDay(e.date)) + ' '}${esc(hm(e.ts))}</b><span class="small muted">${esc(e.subject || '')}${ctx.showClass && idx.get(e.studentId) ? ' · ' + esc(idx.get(e.studentId).k.name) : ''}</span></div>
      <div class="ee-what">
        <div><span class="ee-kind">${e.kind === 'pos' ? '＋' : '－'}</span> ${ctx.hideName && !involved ? '' : `<b>${esc(nm(e.studentId))}</b> – `}${esc(labelOf(e))}${involved ? ' <span class="tag inv-tag">inblandad</span>' : ''}</div>
        ${(e.others || []).length ? `<div class="small">med ${e.others.map(id => esc(nm(id))).join(', ')}</div>` : ''}
        ${e.response ? `<div class="small resp ${e.response}">${esc(RESP_LABEL[e.response])}</div>` : ''}
        ${e.action ? `<div class="small"><span class="muted">Åtgärd:</span> ${esc(e.action)}</div>` : ''}
        ${e.note ? `<div class="small ee-note">${esc(e.note)}</div>` : ''}
        ${(e.neighbors || []).length ? `<div class="small muted">Satt bredvid ${e.neighbors.map(id => esc(nm(id))).join(', ')}</div>` : ''}
      </div>
      <div class="ee-acts">
        ${e.followUp ? `<button class="btn small-btn ${e.followDone ? '' : 'warnbtn'}" data-elfdone="${e.id}" title="${e.followDone ? 'Uppföljd – klicka för att ångra' : 'Markera som uppföljd'}">${e.followDone ? '✓ Uppföljd' : '⚑ Följ upp'}</button>` : ''}
        <button class="icon" data-eledit="${e.id}" title="Ändra">✎</button><button class="icon danger" data-eldel="${e.id}" title="Ta bort">×</button>
      </div></div>`;
  }

  // ----- Lektion: snabbregistrering -----
  function renderLesson(body) {
    const { S, esc, klass, room, roomGrid } = B();
    const L = cfg();
    const k = klass(st.classId);
    if (!k) { body.innerHTML = '<section class="card"><p>Lägg till en klass under <b>Klasser</b> först.</p></section>'; return; }
    const { p, opts } = placementFor(k.id);
    const t = today();
    const todays = entries.filter(e => e.date === t && e.classId === k.id).sort((a, b) => (b.ts + (b.created || '')).localeCompare(a.ts + (a.created || '')));
    const cnt = new Map();
    todays.forEach(e => { const c = cnt.get(e.studentId) || { pos: 0, neg: 0 }; c[e.kind]++; cnt.set(e.studentId, c); });
    const badge = sid => { const c = cnt.get(sid); return c ? `<span class="elb">${c.pos ? `<i class="p">+${c.pos}</i>` : ''}${c.neg ? `<i class="n">−${c.neg}</i>` : ''}</span>` : ''; };
    const sById = new Map(k.students.map(s => [s.id, s]));
    let map = '';
    if (p) {
      const r = room(p.roomId);
      const seatHTML = seatId => {
        const sid = p.assignment[seatId];
        if (!sid || !sById.has(sid)) return '<div class="seat empty"></div>';
        return `<div class="seat filled elseat" data-ellog="${sid}"><span class="nm">${esc(sById.get(sid).name)}</span>${badge(sid)}</div>`;
      };
      map = `<div class="gmap elmap">${roomGrid(r, { edit: false, seatHTML })}</div>`;
    }
    const seated = new Set(p ? Object.values(p.assignment) : []);
    const rest = k.students.filter(s => !seated.has(s.id)).sort((a, b) => a.name.localeCompare(b.name, 'sv'));
    body.innerHTML = `<section class="card">
      <div class="row wrap gap">
        ${classSelect()}
        <label class="field">Ämne <select data-elsubject>${L.subjects.map(s => `<option ${s === st.subject ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
        <label class="field">Placering <select data-elsource>${opts.map(o => `<option value="${o.id}" ${p && p.id === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}<option value="none" ${!p ? 'selected' : ''}>Ingen karta – bara lista</option></select></label>
      </div>
      <p class="hint">Klicka på en elev för att skriva upp något som hänt – positivt eller negativt. Tid och lektion fylls i automatiskt.</p>
      ${map}
      ${rest.length ? `<div class="el-list">${p ? '<span class="small muted">Inte på kartan:</span>' : ''}${rest.map(s => `<button class="chip el-chip" data-ellog="${s.id}">${esc(s.name)} ${badge(s.id)}</button>`).join('')}</div>` : ''}
    </section>
    <section class="card"><h3 class="h3">Idag i ${esc(k.name)} (${todays.length})</h3>
      ${todays.length ? `<div class="elog-list">${todays.map(e => entryHTML(e, { noDate: true })).join('')}</div>` : '<p class="muted small">Inget antecknat idag.</p>'}
    </section>`;
  }

  // ----- Elev -----
  function renderStudent(body) {
    const { esc, klass } = B();
    const k = klass(st.classId);
    if (!k) { body.innerHTML = '<section class="card"><p>Ingen klass.</p></section>'; return; }
    const students = k.students.slice().sort((a, b) => a.name.localeCompare(b.name, 'sv'));
    if (!students.some(s => s.id === st.studentId)) st.studentId = (students[0] || {}).id;
    const s = students.find(x => x.id === st.studentId);
    const idx = studentIndex();
    const all = s ? entries.filter(e => e.studentId === s.id || (e.others || []).includes(s.id)) : [];
    const list = filtered(all).filter(e => e.date >= periodStart()).sort((a, b) => (b.ts + (b.created || '')).localeCompare(a.ts + (a.created || '')));
    const own = list.filter(e => e.studentId === s.id);
    const nNeg = own.filter(e => e.kind === 'neg').length, nPos = own.filter(e => e.kind === 'pos').length;
    const byBeh = new Map();
    own.forEach(e => { const key = labelOf(e) + '|' + e.kind; byBeh.set(key, (byBeh.get(key) || 0) + 1); });
    const behRows = [...byBeh.entries()].sort((a, b) => b[1] - a[1]);
    const maxB = Math.max(1, ...behRows.map(x => x[1]));
    const resp = { direct: 0, after: 0, not: 0 };
    own.forEach(e => { if (resp[e.response] != null) resp[e.response]++; });
    const respTot = resp.direct + resp.after + resp.not;
    const withWho = new Map();
    list.forEach(e => [e.studentId, ...(e.others || [])].forEach(id => { if (id !== s.id) withWho.set(id, (withWho.get(id) || 0) + 1); }));
    const who = [...withWho.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const wd = [0, 0, 0, 0, 0];
    own.filter(e => e.kind === 'neg').forEach(e => { const i = wdIdx(e.date); if (i < 5) wd[i]++; });
    body.innerHTML = `<section class="card">
      <div class="row wrap gap">${classSelect()}
        <label class="field">Elev <select data-elstudent>${students.map(x => `<option value="${x.id}" ${x.id === st.studentId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        ${s ? `<button class="btn primary" data-ellog="${s.id}">+ Ny händelse</button>` : ''}</div>
      ${filterBar(true)}
    </section>
    ${s ? `<section class="card">
      <h2 class="h">${esc(s.name)} <span class="muted small">${esc(k.name)}</span></h2>
      <div class="el-stats">
        <div class="el-stat neg"><b>${nNeg}</b><span>negativa</span></div>
        <div class="el-stat pos"><b>${nPos}</b><span>positiva</span></div>
        <div class="el-stat"><b>${respTot ? Math.round(100 * resp.direct / respTot) + ' %' : '–'}</b><span>rättade sig direkt vid tillsägelse</span></div>
        <div class="el-stat"><b>${list.length - own.length}</b><span>gånger inblandad hos andra</span></div>
      </div>
      <div class="el-cols">
        <div><h3 class="h3">Vad har hänt</h3>${behRows.length ? behRows.map(([key, n]) => { const [lab, kind] = key.split('|'); return `<div class="bar-row"><span>${esc(lab)}</span><span class="bar ${kind}" style="--w:${Math.round(100 * n / maxB)}%"></span><b>${n}</b></div>`; }).join('') : '<p class="muted small">Inget under perioden.</p>'}</div>
        <div><h3 class="h3">Vid tillsägelse</h3>${respTot ? ['direct', 'after', 'not'].map(r => `<div class="bar-row"><span>${RESP_LABEL[r]}</span><span class="bar resp-${r}" style="--w:${Math.round(100 * resp[r] / respTot)}%"></span><b>${resp[r]}</b></div>`).join('') : '<p class="muted small">Inga tillsägelser antecknade.</p>'}
          <h3 class="h3">Oftast tillsammans med</h3>${who.length ? who.map(([id, n]) => `<div class="small">${esc(idx.get(id) ? idx.get(id).s.name : '?')} <span class="muted">(${n})</span></div>`).join('') : '<p class="muted small">–</p>'}
          <h3 class="h3">Negativa per veckodag</h3><div class="wd-row">${wd.map((n, i) => `<span class="wd ${n ? 'has' : ''}" title="${WD[i]}">${WD[i].slice(0, 2)}<b>${n}</b></span>`).join('')}</div></div>
      </div>
    </section>
    <section class="card"><h3 class="h3">Tidslinje (${list.length})</h3>
      ${list.length ? `<div class="elog-list">${list.map(e => entryHTML(e, { idx, forStudent: s.id, hideName: true })).join('')}</div>` : '<p class="muted small">Inga händelser under perioden.</p>'}
    </section>` : ''}`;
  }

  // ----- Klass -----
  function renderClass(body) {
    const { esc, klass } = B();
    const k = klass(st.classId);
    if (!k) { body.innerHTML = '<section class="card"><p>Ingen klass.</p></section>'; return; }
    const ids = new Set(k.students.map(s => s.id));
    const from = periodStart();
    const list = filtered(entries.filter(e => (e.classId === k.id || ids.has(e.studentId)) && e.date >= from));
    const neg = list.filter(e => e.kind === 'neg'), pos = list.filter(e => e.kind === 'pos');
    const behCount = new Map();
    list.forEach(e => { const key = labelOf(e); const c = behCount.get(key) || { n: 0, kind: e.kind }; c.n++; behCount.set(key, c); });
    const behs = [...behCount.entries()].sort((a, b) => b[1].n - a[1].n);
    const cols = behs.slice(0, 8);
    const per = new Map();
    k.students.forEach(s => per.set(s.id, { neg: 0, pos: 0, beh: {} }));
    list.forEach(e => { const c = per.get(e.studentId); if (!c) return; c[e.kind]++; const b = labelOf(e); c.beh[b] = (c.beh[b] || 0) + 1; });
    const rows = k.students.slice().sort((a, b) => (per.get(b.id).neg - per.get(a.id).neg) || (per.get(b.id).pos - per.get(a.id).pos) || a.name.localeCompare(b.name, 'sv'));
    const none = rows.filter(s => !per.get(s.id).neg && !per.get(s.id).pos);
    // Vecka för vecka (senaste 8 veckorna)
    const weeks = [];
    for (let i = 7; i >= 0; i--) { const mon = addDays(mondayOf(today()), -7 * i); weeks.push({ mon, w: isoWeek(mon), neg: 0, pos: 0 }); }
    filtered(entries.filter(e => e.classId === k.id || ids.has(e.studentId))).forEach(e => { const w = weeks.find(x => e.date >= x.mon && e.date < addDays(x.mon, 7)); if (w) w[e.kind]++; });
    const maxW = Math.max(1, ...weeks.map(w => w.neg + w.pos));
    body.innerHTML = `<section class="card"><div class="row wrap gap">${classSelect()}</div>${filterBar(true)}</section>
    <section class="card">
      <h2 class="h">${esc(k.name)} <span class="muted small">${PERIODS.find(x => x[0] === st.period)[1].toLowerCase()}</span></h2>
      <div class="el-stats"><div class="el-stat neg"><b>${neg.length}</b><span>negativa</span></div><div class="el-stat pos"><b>${pos.length}</b><span>positiva</span></div>
        <div class="el-stat"><b>${k.students.length - none.length}</b><span>elever med anteckningar</span></div></div>
      <h3 class="h3">Vanligast</h3>
      <div class="chips">${behs.slice(0, 10).map(([lab, c]) => `<span class="chip sm ${c.kind === 'pos' ? 'okc' : 'bad'}">${esc(lab)} <b>${c.n}</b></span>`).join('') || '<span class="muted small">Inget under perioden.</span>'}</div>
      ${cols.length ? `<h3 class="h3">Elever och beteenden</h3>
      <div class="table-wrap"><table class="list-table el-matrix"><thead><tr><th>Elev</th><th class="c">−</th><th class="c">+</th>${cols.map(([lab, c]) => `<th class="c ${c.kind}" title="${esc(lab)}"><span>${esc(lab)}</span></th>`).join('')}</tr></thead>
        <tbody>${rows.filter(s => per.get(s.id).neg || per.get(s.id).pos).map(s => { const c = per.get(s.id); return `<tr><td><button class="linkbtn" data-elgo="${s.id}">${esc(s.name)}</button></td><td class="c neg">${c.neg || ''}</td><td class="c pos">${c.pos || ''}</td>${cols.map(([lab, cc]) => `<td class="c ${c.beh[lab] ? 'hit ' + cc.kind : ''}">${c.beh[lab] || ''}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>` : ''}
      ${none.length && none.length < k.students.length ? `<p class="small"><span class="muted">Inga anteckningar under perioden:</span> ${none.map(s => esc(s.name)).join(', ')}</p>` : ''}
      <h3 class="h3">Vecka för vecka</h3>
      <div class="week-bars">${weeks.map(w => `<div class="wb"><div class="wb-col" title="v. ${w.w}: ${w.neg} negativa, ${w.pos} positiva"><span class="wb-pos" style="height:${Math.round(70 * w.pos / maxW)}px"></span><span class="wb-neg" style="height:${Math.round(70 * w.neg / maxW)}px"></span></div><span class="small">v.${w.w}</span></div>`).join('')}</div>
      <p class="small muted">Grönt = positiva, rött = negativa.</p>
    </section>`;
  }

  // ----- Tid -----
  function renderTime(body) {
    const { esc } = B();
    const idx = studentIndex();
    const mon = addDays(mondayOf(today()), 7 * st.weekOff);
    const days = [0, 1, 2, 3, 4].map(i => addDays(mon, i));
    const list = filtered(entries.filter(e => e.date >= mon && e.date < addDays(mon, 7)));
    const kName = id => (B().klass(id) || {}).name || '?';
    if (!st.day || st.day < mon || st.day >= addDays(mon, 7)) st.day = null;
    const lessonsOf = d => {
      const m = new Map();
      list.filter(e => e.date === d).forEach(e => { const key = e.classId + '|' + (e.subject || ''); if (!m.has(key)) m.set(key, { classId: e.classId, subject: e.subject, items: [] }); m.get(key).items.push(e); });
      return [...m.values()].map(x => ({ ...x, from: x.items.map(e => hm(e.ts)).sort()[0] })).sort((a, b) => a.from.localeCompare(b.from));
    };
    const dayList = st.day ? list.filter(e => e.date === st.day).sort((a, b) => (a.ts + (a.created || '')).localeCompare(b.ts + (b.created || ''))) : [];
    body.innerHTML = `<section class="card">
      <div class="row between wrap"><div class="row gap"><button class="btn" data-elweek="-1">◀</button><h2 class="h">Vecka ${isoWeek(mon)}</h2><button class="btn" data-elweek="1">▶</button>${st.weekOff ? '<button class="btn ghost" data-elweek="0">Den här veckan</button>' : ''}</div>
        <span class="muted small">${esc(shortDay(mon))} – ${esc(shortDay(addDays(mon, 4)))}</span></div>
      ${filterBar(false)}
      <div class="week-grid">${days.map(d => {
        const ls = lessonsOf(d);
        return `<div class="wg-day ${d === today() ? 'today' : ''} ${d === st.day ? 'sel' : ''}"><button class="wg-head" data-elday="${d}">${esc(WD[wdIdx(d)])} <span class="muted">${new Date(d + 'T12:00').getDate()}/${new Date(d + 'T12:00').getMonth() + 1}</span></button>
          ${ls.map(l => { const n = l.items.filter(e => e.kind === 'neg').length, p = l.items.filter(e => e.kind === 'pos').length; return `<button class="wg-lesson" data-elday="${d}"><b>${esc(kName(l.classId))}</b> <span class="small muted">${esc(l.subject || '')} ${l.from}</span><span class="elb">${p ? `<i class="p">+${p}</i>` : ''}${n ? `<i class="n">−${n}</i>` : ''}</span></button>`; }).join('') || '<span class="small muted">–</span>'}
        </div>`;
      }).join('')}</div>
      <p class="small muted">Klicka på en dag för att se allt som hände då.</p>
    </section>
    ${st.day ? `<section class="card"><h3 class="h3">${esc(longDay(st.day))} (${dayList.length})</h3>
      ${dayList.length ? `<div class="elog-list">${dayList.map(e => entryHTML(e, { idx, noDate: true, showClass: true })).join('')}</div>` : '<p class="muted small">Inget antecknat.</p>'}</section>` : ''}`;
  }

  // ----- Inställningar -----
  function renderSettings(body) {
    const { S, esc } = B();
    const L = cfg();
    const subjOpt = cur => `<option value="">Alla ämnen</option>${L.subjects.map(s => `<option ${cur === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}`;
    const behList = kind => L.behaviors.filter(b => b.kind === kind).map(b => `<div class="beh-row ${b.hidden ? 'hidden-beh' : ''}">
        <input value="${esc(b.label)}" data-elbehlabel="${b.id}">
        <select data-elbehsubj="${b.id}">${subjOpt(b.subject)}</select>
        <button class="btn small-btn ghost" data-elbehhide="${b.id}" title="${b.hidden ? 'Visa igen bland knapparna' : 'Dölj från knapparna (gamla anteckningar finns kvar)'}">${b.hidden ? 'Visa' : 'Dölj'}</button>
      </div>`).join('');
    body.innerHTML = `<section class="card"><h2 class="h">Beteenden</h2>
      <p class="small muted">Knapparna du väljer bland när du skriver upp något. Ett beteende kan gälla alla ämnen eller bara ett. Nya beteenden kan du också lägga till direkt när du antecknar.</p>
      <div class="beh-cols"><div><h3 class="h3">Negativa</h3>${behList('neg')}<button class="btn small-btn" data-elbehadd="neg">+ Lägg till</button></div>
        <div><h3 class="h3">Positiva</h3>${behList('pos')}<button class="btn small-btn" data-elbehadd="pos">+ Lägg till</button></div></div>
    </section>
    <section class="card"><h2 class="h">Ämnen</h2>
      <div class="chips">${L.subjects.map(s => `<span class="chip">${esc(s)} <button class="xbtn" data-elsubjdel="${esc(s)}" title="Ta bort ämnet">×</button></span>`).join('')}</div>
      <div class="row gap"><input id="el-newsubj" placeholder="Nytt ämne"><button class="btn" data-elsubjadd>Lägg till</button></div>
      <h3 class="h3">Förvalt ämne per klass</h3>
      <div class="row wrap gap">${S.classes.map(k => `<label class="field">${esc(k.name)} <select data-elclasssubj="${k.id}">${L.subjects.map(s => `<option ${(L.classSubject[k.id] || L.subjects[0]) === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>`).join('')}</div>
    </section>
    <section class="card"><h2 class="h">Säkerhetskopia av elevloggen</h2>
      <p class="small muted">Elevloggen sparas lokalt i den här webbläsaren (${entries.length} anteckningar) och ingår <b>inte</b> i den vanliga säkerhetskopian under Data. Spara kopian på ett säkert ställe – den innehåller anteckningar om eleverna.</p>
      <div class="row gap"><button class="btn primary" data-elexport>Ladda ner säkerhetskopia</button><label class="btn">Läs in säkerhetskopia<input type="file" accept=".json,application/json" data-elimport hidden></label></div>
    </section>`;
  }

  // ---------- Dialog: ny eller ändrad händelse ----------
  function openEntry(studentId, entryId) {
    const { esc, klass, toast, uid } = B();
    const L = cfg();
    const old = entryId ? entries.find(x => x.id === entryId) : null;
    const idx = studentIndex();
    const sid = old ? old.studentId : studentId;
    const info = idx.get(sid);
    if (!info) return;
    const k = info.k;
    const now = new Date();
    const { p } = placementFor(k.id);
    const nb = neighborsOf(p, sid);
    const d = old ? JSON.parse(JSON.stringify(old)) : {
      id: uid(), studentId: sid, classId: k.id, subject: st.view === 'lektion' ? st.subject : (L.classSubject[k.id] || L.subjects[0] || ''),
      date: isoOf(now), ts: isoOf(now) + 'T' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'),
      created: now.toISOString(), kind: 'neg', behaviorId: null, others: [], response: '', action: '', note: '', followUp: false,
      neighbors: nb.close, placement: p ? p.name : ''
    };
    let showAll = false, adding = false;
    const m = $('#modal');
    const prevActions = [...new Set(entries.map(e => e.action).filter(Boolean))].slice(-40);
    const draw = () => {
      const behs = L.behaviors.filter(b => b.kind === d.kind && !b.hidden && (!b.subject || b.subject === d.subject));
      const nm = id => (idx.get(id) ? idx.get(id).s.name : '?');
      const near = [...nb.close, ...nb.near.slice(0, 6)];
      const others = k.students.filter(x => x.id !== sid && !near.includes(x.id)).sort((a, b) => a.name.localeCompare(b.name, 'sv'));
      m.innerHTML = `<form method="dialog" class="modal elog-form">
        <div class="row between"><h3>${esc(info.s.name)}</h3><span class="small muted">${esc(k.name)} · ${esc(d.subject || '')} · ${esc(shortDay(d.date))} ${esc(hm(d.ts))}</span></div>
        <div class="seg kindseg">${[['neg', '－ Negativt'], ['pos', '＋ Positivt']].map(([v2, l]) => `<button type="button" class="${d.kind === v2 ? 'on ' + v2 : ''}" data-fkind="${v2}">${l}</button>`).join('')}</div>
        <div class="beh-btns">${behs.map(b => `<button type="button" class="behbtn ${d.behaviorId === b.id ? 'on ' + d.kind : ''}" data-fbeh="${b.id}">${esc(b.label)}</button>`).join('')}
          ${adding ? `<span class="newbeh"><input id="f-newbeh" placeholder="Nytt beteende" autofocus><select id="f-newbehsubj"><option value="">Alla ämnen</option>${L.subjects.map(s => `<option ${s === d.subject ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select><button type="button" class="btn small-btn primary" data-fnewbeh>Lägg till</button></span>` : '<button type="button" class="behbtn add" data-faddbeh>+ Nytt</button>'}</div>
        <div class="fsec"><b class="small">Med vem?</b> <span class="small muted">${nb.close.length ? 'bänkgrannar först' : ''}</span>
          <div class="chips">${near.map(id => `<button type="button" class="chip ${d.others.includes(id) ? 'on' : ''} ${nb.close.includes(id) ? 'nb' : ''}" data-fother="${id}">${esc(nm(id))}</button>`).join('')}
            ${showAll ? others.map(x => `<button type="button" class="chip ${d.others.includes(x.id) ? 'on' : ''}" data-fother="${x.id}">${esc(x.name)}</button>`).join('') : `<button type="button" class="chip ghostchip" data-fshowall>Alla i klassen …</button>`}</div></div>
        ${d.kind === 'neg' ? `<div class="fsec"><b class="small">Tillsägelse</b><div class="seg sm respseg">${RESPONSES.map(([v2, l]) => `<button type="button" class="${d.response === v2 ? 'on' : ''}" data-fresp="${v2}">${l}</button>`).join('')}</div></div>` : ''}
        <div class="row wrap gap">
          <label class="field grow">Åtgärd <span class="muted small">(valfritt)</span><input data-ffield="action" value="${esc(d.action)}" list="f-actions" placeholder="t.ex. flyttade eleven, samtal efter lektionen"><datalist id="f-actions">${prevActions.map(a => `<option value="${esc(a)}">`).join('')}</datalist></label>
        </div>
        <label class="field">Anteckning <span class="muted small">(valfritt)</span><textarea data-ffield="note" rows="2">${esc(d.note)}</textarea></label>
        <div class="row between wrap">
          <label class="check small"><input type="checkbox" data-ffollow ${d.followUp ? 'checked' : ''}> ⚑ Följ upp (t.ex. kontakt med mentor eller hem)</label>
          <span class="row gap"><button class="btn ghost" value="cancel">Avbryt</button><button type="button" class="btn primary" data-fsave>${old ? 'Spara ändringen' : 'Spara'}</button></span>
        </div>
      </form>`;
      if (adding) setTimeout(() => { const i = $('#f-newbeh'); if (i) i.focus(); }, 0);
    };
    m.oninput = e => { const f = e.target.dataset.ffield; if (f) d[f] = e.target.value; };
    m.onchange = e => { if (e.target.matches('[data-ffollow]')) d.followUp = e.target.checked; };
    m.onclick = e => {
      const t = e.target;
      const kb = t.closest('[data-fkind]'); if (kb) { if (d.kind !== kb.dataset.fkind) { d.kind = kb.dataset.fkind; d.behaviorId = null; if (d.kind === 'pos') d.response = ''; } draw(); return; }
      const bb = t.closest('[data-fbeh]'); if (bb) { d.behaviorId = d.behaviorId === bb.dataset.fbeh ? null : bb.dataset.fbeh; draw(); return; }
      if (t.closest('[data-faddbeh]')) { adding = true; draw(); return; }
      if (t.closest('[data-fnewbeh]')) {
        const label = ($('#f-newbeh').value || '').trim();
        if (!label) return;
        const nbh = { id: uid(), kind: d.kind, label, subject: $('#f-newbehsubj').value || '' };
        L.behaviors.push(nbh); B().save();
        d.behaviorId = nbh.id; adding = false; draw(); return;
      }
      const ob = t.closest('[data-fother]'); if (ob) { const id = ob.dataset.fother; d.others = d.others.includes(id) ? d.others.filter(x => x !== id) : [...d.others, id]; draw(); return; }
      if (t.closest('[data-fshowall]')) { showAll = true; draw(); return; }
      const rb = t.closest('[data-fresp]'); if (rb) { d.response = rb.dataset.fresp; draw(); return; }
      if (t.closest('[data-fsave]')) {
        if (!d.behaviorId && !d.note.trim()) { toast('Välj vad som hände – eller skriv en anteckning.'); return; }
        const b = behaviorOf(d.behaviorId);
        if (b) d.behaviorLabel = b.label;
        d.note = d.note.trim(); d.action = d.action.trim();
        put(d);
        m.close();
        toast(old ? 'Ändringen är sparad.' : `Antecknat: ${info.s.name} – ${labelOf(d)}`);
      }
    };
    m.onclose = () => { m.onclick = null; m.oninput = null; m.onchange = null; m.classList.remove('mid'); B().render(); };
    m.classList.add('mid');
    draw();
    if (!m.open) m.showModal();
  }

  // ---------- Händelser ----------
  function onClick(e) {
    const t = e.target;
    const { toast } = B();
    const vb = t.closest('[data-elview]'); if (vb) { st.view = vb.dataset.elview; B().render(); return true; }
    if (t.closest('[data-elfollow]')) { st.view = 'klass'; st.onlyFollow = true; st.period = 'all'; B().render(); return true; }
    const lg = t.closest('[data-ellog]'); if (lg) { openEntry(lg.dataset.ellog); return true; }
    const ed = t.closest('[data-eledit]'); if (ed) { openEntry(null, ed.dataset.eledit); return true; }
    const dl = t.closest('[data-eldel]');
    if (dl) { if (confirm('Ta bort anteckningen?')) { remove(dl.dataset.eldel); B().render(); toast('Anteckningen är borttagen.'); } return true; }
    const fd = t.closest('[data-elfdone]');
    if (fd) { const x = entries.find(y => y.id === fd.dataset.elfdone); x.followDone = !x.followDone; put(x); B().render(); return true; }
    const go = t.closest('[data-elgo]'); if (go) { st.studentId = go.dataset.elgo; st.view = 'elev'; B().render(); return true; }
    const wk = t.closest('[data-elweek]'); if (wk) { const n = +wk.dataset.elweek; st.weekOff = n === 0 ? 0 : st.weekOff + n; st.day = null; B().render(); return true; }
    const dy = t.closest('[data-elday]'); if (dy) { st.day = st.day === dy.dataset.elday ? null : dy.dataset.elday; B().render(); return true; }
    const ba = t.closest('[data-elbehadd]'); if (ba) { cfg().behaviors.push({ id: B().uid(), kind: ba.dataset.elbehadd, label: 'Nytt beteende', subject: '' }); B().save(); B().render(); return true; }
    const bh = t.closest('[data-elbehhide]'); if (bh) { const b = behaviorOf(bh.dataset.elbehhide); b.hidden = !b.hidden; B().save(); B().render(); return true; }
    if (t.closest('[data-elsubjadd]')) { const v = ($('#el-newsubj').value || '').trim(); const L = cfg(); if (v && !L.subjects.includes(v)) { L.subjects.push(v); B().save(); B().render(); } return true; }
    const sd = t.closest('[data-elsubjdel]');
    if (sd) { const L = cfg(); if (L.subjects.length > 1 && confirm(`Ta bort ämnet ${sd.dataset.elsubjdel}? Gamla anteckningar behåller sitt ämne.`)) { L.subjects = L.subjects.filter(s => s !== sd.dataset.elsubjdel); L.behaviors.forEach(b => { if (b.subject === sd.dataset.elsubjdel) b.subject = ''; }); B().save(); B().render(); } return true; }
    if (t.closest('[data-elexport]')) { exportBackup(); return true; }
    return false;
  }
  function onChange(e) {
    const t = e.target;
    const L = cfg();
    if (t.matches('[data-elclass]')) { st.classId = t.value; st.subject = L.classSubject[t.value] || st.subject; st.studentId = null; B().render(); return true; }
    if (t.matches('[data-elsubject]')) { st.subject = t.value; L.classSubject[st.classId] = t.value; B().save(); B().render(); return true; }
    if (t.matches('[data-elsource]')) { L.classSource[st.classId] = t.value; B().save(); B().render(); return true; }
    if (t.matches('[data-elstudent]')) { st.studentId = t.value; B().render(); return true; }
    if (t.matches('[data-elperiod]')) { st.period = t.value; B().render(); return true; }
    if (t.matches('[data-elkind]')) { st.kind = t.value; B().render(); return true; }
    if (t.matches('[data-elsubj]')) { st.subj = t.value; B().render(); return true; }
    if (t.matches('[data-elonlyfollow]')) { st.onlyFollow = t.checked; B().render(); return true; }
    if (t.matches('[data-elbehlabel]')) { const b = behaviorOf(t.dataset.elbehlabel); if (t.value.trim()) b.label = t.value.trim(); B().save(); return true; }
    if (t.matches('[data-elbehsubj]')) { behaviorOf(t.dataset.elbehsubj).subject = t.value; B().save(); return true; }
    if (t.matches('[data-elclasssubj]')) { L.classSubject[t.dataset.elclasssubj] = t.value; B().save(); return true; }
    if (t.matches('[data-elimport]')) { importBackup(t.files[0]); t.value = ''; return true; }
    return false;
  }

  // ---------- Säkerhetskopia ----------
  function exportBackup() {
    const data = { app: 'bankplacering-elevlogg', version: 1, exported: new Date().toISOString(), settings: cfg(), entries };
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `elevlogg-${today()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function importBackup(file) {
    if (!file) return;
    const { toast } = B();
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const data = JSON.parse(rd.result);
        if (data.app !== 'bankplacering-elevlogg' || !Array.isArray(data.entries)) throw new Error('fel fil');
        let n = 0;
        data.entries.forEach(e => { if (e && e.id && e.studentId) { if (!entries.some(x => x.id === e.id)) n++; put(e); } });
        if (data.settings && Array.isArray(data.settings.behaviors)) {
          const L = cfg();
          data.settings.behaviors.forEach(b => { if (!L.behaviors.some(x => x.id === b.id)) L.behaviors.push(b); });
          (data.settings.subjects || []).forEach(s => { if (!L.subjects.includes(s)) L.subjects.push(s); });
          B().save();
        }
        toast(`Säkerhetskopian är inläst – ${n} nya anteckningar.`);
        B().render();
      } catch (err) { toast('Filen är ingen säkerhetskopia av elevloggen.'); }
    };
    rd.readAsText(file);
  }

  // Siffror till hemskärmen
  function summary() {
    const t = today();
    return { loaded, today: entries.filter(e => e.date === t).length, follow: entries.filter(e => e.followUp && !e.followDone).length, total: entries.length };
  }
  function openLesson(classId) { if (classId) st.classId = classId; st.view = 'lektion'; }

  window.Elevlogg = { render, onClick, onChange, summary, openLesson, _entries: () => entries };
  if (window.indexedDB) load(); else { loaded = true; loadErr = new Error('Ingen IndexedDB'); }
})();
