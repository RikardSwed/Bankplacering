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
  // Loggfilen i Obsidian skrivs om för de elever en ändring gäller
  const touch = e => { if (e && window.Obsidian) window.Obsidian.markDirty([e.studentId, ...(e.others || [])]); };
  function put(e) {
    const i = entries.findIndex(x => x.id === e.id);
    if (i >= 0) { touch(entries[i]); entries[i] = e; } else entries.push(e);
    if (db) db.transaction(STORE, 'readwrite').objectStore(STORE).put(e);
    touch(e);
  }
  function remove(id) {
    touch(entries.find(x => x.id === id));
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
    if (!Array.isArray(L.contexts)) { L.contexts = DEFAULT_CONTEXTS.map(label => ({ id: uid(), label })); L.ctxV = 2; }
    // Nya förval i senare versioner läggs till hos den som redan har listan
    if ((L.ctxV || 1) < 2) { ['Läxförhör', 'Prov'].forEach(label => { if (!L.contexts.some(c => c.label === label)) L.contexts.push({ id: uid(), label }); }); L.ctxV = 2; }
    if (L.ctxV < 3) { if (!L.contexts.some(c => c.id === GR_CTX)) L.contexts.splice(3, 0, { id: GR_CTX, label: 'Arbete i grupprum' }); L.ctxV = 3; }
    if (!Array.isArray(L.ladder)) L.ladder = DEFAULT_LADDER.map(([type, count, days, suggestion]) => ({ id: uid(), type, count, days, suggestion }));
    if (!Array.isArray(L.actions)) {
      L.actions = [];
      DEFAULT_ACTIONS.forEach(([beh, type, text]) => {
        const b = beh ? L.behaviors.find(x => x.label === beh) : null;
        if (beh && !b) return;
        L.actions.push({ id: uid(), behaviorId: b ? b.id : '', type, text });
      });
    }
    return L;
  }
  // Vad hände precis innan / i vilken situation
  // Sammanhanget "Arbete i grupprum" har ett fast id, så att grupprumsdelen kan hitta händelserna
  const GR_CTX = 'ctx-grupprum';
  const grCtxIds = () => cfg().contexts.filter(c => c.id === GR_CTX || /grupprum/i.test(c.label)).map(c => c.id);
  const isGr = e => (e.context || []).some(id => grCtxIds().includes(id));
  // Sitter eleven i ett grupprum enligt dagens tillfälle i grupprumsplanen?
  function grToday(classId, sid, date) {
    const { S } = B();
    const hs = ((S.gr && S.gr.history) || []).filter(h => h.classId === classId && h.date === date);
    for (const h of hs) for (const g of h.groups) if (g.loc && g.loc !== 'main' && g.studentIds.includes(sid)) return { entryId: h.id, loc: g.loc, locName: (h.locNames || {})[g.loc] || 'Grupprum', group: g.name || '' };
    return null;
  }
  // För grupprumsdelen: händelser i grupprum per elev i en klass
  function grEvents(classId) {
    const out = new Map();
    entries.filter(e => isEvent(e) && e.classId === classId && isGr(e)).forEach(e => {
      const o = out.get(e.studentId) || { neg: 0, pos: 0, last: '' };
      if (e.kind === 'neg') o.neg++; else if (e.kind === 'pos') o.pos++;
      if (e.date > o.last) o.last = e.date;
      out.set(e.studentId, o);
    });
    return out;
  }
  const DEFAULT_CONTEXTS = ['Genomgång', 'Eget arbete', 'Grupparbete', 'Läxförhör', 'Prov', 'Lektionsstart', 'Övergång mellan moment', 'Slutet av lektionen',
    'Otydlig instruktion', 'Svår uppgift', 'Väntade på hjälp', 'Klar med uppgiften', 'Efter rast'];
  // Åtgärdsbank: i stunden (hantera), förebygga (innan det händer) och relation
  const ACTION_TYPES = [['stund', '⚡ I stunden', 'Hur du hanterar det när det händer'], ['forebygg', '🧭 Förebygga', 'Vad du kan göra innan, så att det inte händer'], ['relation', '🤝 Relation', 'Bygga relation med eleven']];
  const DEFAULT_ACTIONS = [
    ['', 'stund', 'Gå fram och stå nära eleven – utan att avbryta undervisningen'],
    ['', 'stund', 'Diskret, kort tillsägelse med namn – säg vad eleven ska göra, inte vad hen inte ska göra'],
    ['', 'stund', 'Ge eleven ett val: "Du kan jobba här eller vid bordet där borta"'],
    ['', 'stund', 'Kort samtal efter lektionen i stället för inför klassen'],
    ['', 'forebygg', 'Tydlig struktur på tavlan: vad, hur länge, vad gör jag när jag är klar'],
    ['', 'forebygg', 'Dela upp uppgiften i mindre steg och kolla in tidigt'],
    ['', 'forebygg', 'Ändra placeringen – nära läraren eller bort från den eleven pratar med'],
    ['', 'forebygg', 'Bekräfta det som fungerar – minst fyra positiva till en korrigering'],
    ['', 'relation', 'Hälsa vid dörren med namn och några ord'],
    ['', 'relation', 'Småprata på rasten om något eleven är intresserad av'],
    ['', 'relation', 'Fråga om något eleven berättat förra gången'],
    ['', 'relation', 'Ge ett positivt besked hem'],
    ['Pratar under genomgång', 'stund', 'Paus i meningen och blick mot eleven – vänta tills det är tyst'],
    ['Pratar under genomgång', 'forebygg', 'Korta genomgångar (5–7 min) och avbryt med "vänd dig till grannen"-pauser'],
    ['Pratar under genomgång', 'forebygg', 'Tydlig signal för när det är genomgång och när det är prattid'],
    ['Stör andra', 'stund', 'Lugnt flytta eleven till en annan plats för resten av lektionen'],
    ['Stör andra', 'forebygg', 'Ge eleven en uppgift eller roll i början av lektionen'],
    ['Gungar på stolen', 'stund', 'Ickeverbal signal (handrörelse) som ni kommit överens om'],
    ['Gungar på stolen', 'forebygg', 'Rörelsepaus mitt i lektionen'],
    ['Mobilen', 'stund', 'Be eleven lägga mobilen i lådan/väskan – lugnt och kort'],
    ['Mobilen', 'forebygg', 'Mobilerna samlas in eller läggs undan vid lektionsstart, varje gång'],
    ['Datorn – gör annat än uppgiften', 'stund', 'Stå bakom eleven en stund och fråga hur det går med uppgiften'],
    ['Datorn – gör annat än uppgiften', 'forebygg', 'Tydligt vad som ska vara öppet på skärmen, och en delmål-kontroll efter 10 min'],
    ['Arbetar inte', 'stund', 'Hjälp eleven igång med första steget och gå sedan vidare'],
    ['Arbetar inte', 'forebygg', 'Kolla att uppgiften har rätt svårighetsgrad och att instruktionen finns skriftligt'],
    ['Kommer sent', 'stund', 'Hälsa välkommen kort och hänvisa till uppgiften på tavlan – ta det efteråt'],
    ['Kommer sent', 'forebygg', 'Starta med en kort uppgift som "lönar sig" att vara i tid till']
  ];
  // Trappan: regler som ger förslag när något upprepas (typ, antal, inom antal dagar, förslag)
  const LADDER_TYPES = [['same', 'Samma beteende'], ['any', 'Negativa, alla sorter'], ['notcorrected', 'Rättade sig inte vid tillsägelse']];
  const DEFAULT_LADDER = [
    ['same', 3, 14, 'Enskilt samtal med eleven – vad händer, och vad behöver eleven?'],
    ['notcorrected', 2, 14, 'Samtal och en plan för eleven (📋 Planer)'],
    ['any', 5, 14, 'Prata med mentorn'],
    ['any', 8, 30, 'Kontakt med hemmet – tillsammans med mentorn']
  ];
  const REL_LEVELS = [[1, 'Svag'], [2, 'Osäker'], [3, 'Bra'], [4, 'Mycket bra']];
  const RESPONSES = [['', 'Ingen tillsägelse'], ['direct', 'Rättade sig direkt'], ['again', 'Slutade en stund – men gjorde om det'], ['after', 'Rättade sig efter flera'], ['not', 'Rättade sig inte']];
  const RESP_LABEL = Object.fromEntries(RESPONSES);
  // Avvisning från lektionen
  const DIS_LEN = [['rest', 'Resten av lektionen'], ['min', 'En stund']];
  const DIS_WHERE = [['korridor', 'Utanför klassrummet'], ['rum', 'Annat rum / annan lärare'], ['exp', 'Expeditionen / rektor'], ['ehm', 'Elevhälsan'], ['annat', 'Annat']];
  const DIS_OUT = [['ok', 'Kom tillbaka och det fungerade'], ['cont', 'Kom tillbaka men fortsatte'], ['no', 'Kom inte tillbaka'], ['stay', 'Gick inte ut'], ['', 'Inte ifyllt än']];
  const DIS_INF = [['mentor', 'Mentor'], ['hem', 'Vårdnadshavare'], ['rektor', 'Rektor'], ['ehm', 'Elevhälsan']];
  const lblOf = (list, v) => (list.find(x => x[0] === v) || [, ''])[1];
  const isDis = e => !!(e && e.dismiss);
  function disText(e) {
    const x = e.dismiss; if (!x) return '';
    const len = x.len === 'min' ? (x.min ? `${x.min} min` : 'en stund') : 'resten av lektionen';
    return [len, x.where ? lblOf(DIS_WHERE, x.where).toLowerCase() : '', x.outcome ? lblOf(DIS_OUT, x.outcome).toLowerCase() : 'hur det gick är inte ifyllt'].filter(Boolean).join(' · ');
  }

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
  function placementFor(classId, ignoreLesson) {
    const { S, room } = B();
    const L = cfg();
    const want = !ignoreLesson && st.placeOverride && st.placeOverride.classId === classId ? st.placeOverride.id : L.classSource[classId];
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
  const isEvent = e => e.kind === 'neg' || e.kind === 'pos';
  function filtered(list) {
    return list.filter(e => isEvent(e) && (st.kind === 'all' || e.kind === st.kind) && (st.subj === 'all' || e.subject === st.subj) && (!st.onlyFollow || (e.followUp && !e.followDone)));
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
    if (st.view === 'lektion') autoSelectLesson();
    if (!loaded) { v.innerHTML = '<section class="card"><p class="muted">Läser in elevloggen …</p></section>'; return; }
    const tabs = [['lektion', '✏️ Lektion'], ['handelser', '⚡ Händelser'], ['elev', '👤 Elev'], ['klass', '👥 Klass'], ['tid', '📅 Tid'], ['avvisning', '🚪 Avvisningar'], ['grupprum', '🏠 Grupprum'], ['schema', '🗓 Schema'], ['relation', '🤝 Relation'], ['trappa', '📶 Trappa'], ['obsidian', '📓 Obsidian'], ['inst', '⚙️ Inställningar']];
    const follow = entries.filter(e => e.followUp && !e.followDone).length;
    const nLadder = ladderAll().length;
    v.innerHTML = `<div class="wrap elog">
      <section class="card elog-head">
        <div class="row between wrap"><h2 class="h">Elevlogg</h2>
          <div class="seg elog-tabs">${tabs.map(([id, l]) => `<button class="${st.view === id ? 'on' : ''}" data-elview="${id}">${l}</button>`).join('')}</div></div>
        ${loadErr ? '<p class="bad-text small">Webbläsaren tillåter inte lokal lagring (IndexedDB) här – anteckningar sparas inte.</p>' : ''}
        ${follow || nLadder ? `<p class="small">${follow ? `<button class="linkbtn" data-elfollow>⚑ ${follow} ${follow === 1 ? 'händelse' : 'händelser'} att följa upp</button>` : ''}${follow && nLadder ? ' · ' : ''}${nLadder ? `<button class="linkbtn" data-elview="trappa">📶 ${nLadder} ${nLadder === 1 ? 'förslag' : 'förslag'} från trappan</button>` : ''}</p>` : ''}
      </section>
      <div id="elog-body"></div>
    </div>`;
    const body = $('#elog-body', v);
    ({ trappa: renderLadder, lektion: renderLesson, handelser: renderEvents, relation: renderRelations, elev: renderStudent, klass: renderClass, tid: renderTime, avvisning: renderDismiss, grupprum: renderGr, schema: renderSchedule, inst: renderSettings, obsidian: b2 => window.Obsidian ? window.Obsidian.renderTab(b2) : renderLesson(b2) }[st.view] || renderLesson)(body);
    fillObsidian(v);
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
      <div class="ee-when"><b>${ctx.noDate ? '' : esc(shortDay(e.date)) + ' '}${esc(hm(e.ts))}</b><span class="small muted">${esc(e.subject || '')}${e.lesson ? ` · lektion ${esc(e.lesson.start)}${e.lesson.end ? '–' + esc(e.lesson.end) : ''}` : ''}${ctx.showClass && idx.get(e.studentId) ? ' · ' + esc(idx.get(e.studentId).k.name) : ''}</span></div>
      <div class="ee-what">
        <div><span class="ee-kind">${e.kind === 'pos' ? '＋' : '－'}</span> ${ctx.hideName && !involved ? '' : `<b>${esc(nm(e.studentId))}</b> – `}${esc(labelOf(e))}${involved ? ' <span class="tag inv-tag">inblandad</span>' : ''}</div>
        ${(e.others || []).length ? `<div class="small">med ${e.others.map(id => esc(nm(id))).join(', ')}</div>` : ''}
        ${(e.context || []).length ? `<div class="small muted">Situation: ${e.context.map(ctxLabel).map(esc).join(', ')}${e.gr && isGr(e) ? ` – ${esc(e.gr.locName)}${e.gr.group ? ', ' + esc(e.gr.group) : ''}` : ''}</div>` : ''}
        ${e.response ? `<div class="small resp ${e.response}">${esc(RESP_LABEL[e.response])}</div>` : ''}
        ${isDis(e) ? `<div class="small dis-line">🚪 <b>Avvisad</b> – ${esc(disText(e))}${(e.dismiss.informed || []).length ? ` · informerat: ${e.dismiss.informed.map(v2 => lblOf(DIS_INF, v2).toLowerCase()).join(', ')}` : ''}</div>` : ''}
        ${e.action ? `<div class="small"><span class="muted">Åtgärd:</span> ${esc(e.action)}</div>` : ''}
        ${e.note ? `<div class="small ee-note">${esc(e.note)}</div>` : ''}
        ${(e.neighbors || []).length ? `<div class="small muted">Satt bredvid ${e.neighbors.map(id => esc(nm(id))).join(', ')}</div>` : ''}
      </div>
      <div class="ee-acts">
        ${e.followUp ? `<button class="btn small-btn ${e.followDone ? '' : 'warnbtn'}" data-elfdone="${e.id}" title="${e.followDone ? 'Uppföljd – klicka för att ångra' : 'Markera som uppföljd'}">${e.followDone ? '✓ Uppföljd' : '⚑ Följ upp'}</button>` : ''}
        <button class="icon" data-eledit="${e.id}" title="Ändra">✎</button><button class="icon danger" data-eldel="${e.id}" title="Ta bort">×</button>
      </div></div>`;
  }

  // ----- Att uppmärksamma: elever utan något positivt, och elever det inte antecknats något om -----
  // Gäller bara klasser där något antecknats under perioden (annars blir alla "osynliga").
  const attnDays = () => { const n = cfg().attnDays; return n == null ? 21 : +n; };
  function attention(k) {
    const days = attnDays();
    if (!days || !k) return null;
    const since = addDays(today(), -(days - 1));
    const ids = new Set(k.students.map(s => s.id));
    const recent = entries.filter(e => isEvent(e) && e.date >= since && (e.classId === k.id || ids.has(e.studentId)));
    if (!recent.length) return null;
    const lastPos = new Map();
    entries.forEach(e => { if (e.kind === 'pos' && ids.has(e.studentId) && (!lastPos.get(e.studentId) || e.date > lastPos.get(e.studentId))) lastPos.set(e.studentId, e.date); });
    const negN = new Map(), any = new Set(), pos = new Set();
    recent.forEach(e => {
      any.add(e.studentId); (e.others || []).forEach(o => any.add(o));
      if (e.kind === 'neg') negN.set(e.studentId, (negN.get(e.studentId) || 0) + 1);
      if (e.kind === 'pos') pos.add(e.studentId);
    });
    entries.forEach(e => { if (e.kind === 'rel' && e.date >= since) any.add(e.studentId); });
    const byName = (a, b) => a.name.localeCompare(b.name, 'sv');
    const onlyNeg = k.students.filter(s => negN.get(s.id) && !pos.has(s.id)).sort((a, b) => negN.get(b.id) - negN.get(a.id) || byName(a, b))
      .map(s => ({ s, neg: negN.get(s.id), lastPos: lastPos.get(s.id) || '' }));
    const quiet = k.students.filter(s => !any.has(s.id)).sort(byName).map(s => ({ s, lastPos: lastPos.get(s.id) || '' }));
    return { days, onlyNeg, quiet };
  }
  const attnCount = () => B().S.classes.reduce((n, k) => { const a = attention(k); return n + (a ? a.onlyNeg.length : 0); }, 0);
  function attentionHTML(k, compact) {
    const { esc } = B();
    const a = attention(k);
    if (!a || (!a.onlyNeg.length && !a.quiet.length)) return '';
    if (compact && (st.attnHidden || {})[k.id]) return '';
    const lp = x => x.lastPos ? `Senast positivt: ${shortDay(x.lastPos)}` : 'Inget positivt antecknat ännu';
    const chip = (x, extra) => `<button class="chip attn-chip" data-ellog="${x.s.id}" data-kind="pos" title="${esc(lp(x))} – klicka för att skriva upp något positivt">${esc(x.s.name)}${extra || ''}</button>`;
    return `<section class="card attn-card"><div class="row between wrap"><h3 class="h3">☀️ Att uppmärksamma${compact ? '' : ` <span class="muted small">senaste ${a.days} dagarna</span>`}</h3>${compact ? `<button class="xbtn" data-elattnoff="${k.id}" title="Dölj för den här gången">×</button>` : ''}</div>
      ${a.onlyNeg.length ? `<p class="small"><b>Bara negativt</b> på ${a.days} dagar – försök fånga något bra:</p><div class="chips">${a.onlyNeg.map(x => chip(x, ` <small class="bad-text">−${x.neg}</small>`)).join('')}</div>` : ''}
      ${a.quiet.length ? `<p class="small"><b>Inget alls antecknat</b> på ${a.days} dagar – de tysta behöver också bli sedda:</p><div class="chips">${a.quiet.map(x => chip(x)).join('')}</div>` : ''}
      <p class="small muted">Klicka på ett namn för att skriva upp något positivt.${compact ? ' Antal dagar ändrar du under ⚙️ Inställningar.' : ''}</p>
    </section>`;
  }

  // ----- Lektion: snabbregistrering -----
  function renderLesson(body) {
    const { S, esc, klass, room, roomGrid } = B();
    const L = cfg();
    const k = klass(st.classId);
    if (!k) { body.innerHTML = '<section class="card"><p>Lägg till en klass under <b>Klasser</b> först.</p></section>'; return; }
    const { p, opts } = placementFor(k.id);
    const t = today();
    const todays = entries.filter(e => isEvent(e) && e.date === t && e.classId === k.id).sort((a, b) => (b.ts + (b.created || '')).localeCompare(a.ts + (a.created || '')));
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
        return `<div class="seat filled elseat" data-ellog="${sid}"><span class="nm">${esc(sById.get(sid).name)}</span>${badge(sid)}${relNeeds(sid).length ? '<span class="relmark" title="Förslag: bygg relation">🤝</span>' : ''}</div>`;
      };
      map = `<div class="gmap elmap">${roomGrid(r, { edit: false, seatHTML })}</div>`;
    }
    const seated = new Set(p ? Object.values(p.assignment) : []);
    const rest = k.students.filter(s => !seated.has(s.id)).sort((a, b) => a.name.localeCompare(b.name, 'sv'));
    body.innerHTML = `<section class="card">
      <div class="row wrap gap">
        ${classSelect()}
        <label class="field">Ämne <select data-elsubject>${L.subjects.map(s => `<option ${s === st.subject ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
        <label class="field">Placering <span class="small muted">(rådande)</span> <select data-elsource>${opts.map(o => `<option value="${o.id}" ${p && p.id === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}<option value="none" ${!p ? 'selected' : ''}>Ingen karta – bara lista</option></select></label>
      </div>
      ${(() => { const nl = nowLesson(); if (nl && nl.classId === k.id) return `<p class="now-lesson small">🗓 Pågående lektion enligt schemat: <b>${esc(k.name)}</b> ${esc(lessonLabel(nl))}${st.placeOverride && st.placeOverride.classId === k.id ? ' – med lektionens placering' : ''}</p>`; return sched().length ? '' : '<p class="small muted">Tips: lägg in ditt veckoschema under <b>🗓 Schema</b>, så väljs klassen och placeringen automatiskt under lektionen.</p>'; })()}
      <p class="hint">Klicka på en elev för att skriva upp något som hänt – positivt eller negativt. Tid och lektion fylls i automatiskt.</p>
      ${map}
      ${rest.length ? `<div class="el-list">${p ? '<span class="small muted">Inte på kartan:</span>' : ''}${rest.map(s => `<button class="chip el-chip" data-ellog="${s.id}">${esc(s.name)} ${badge(s.id)}</button>`).join('')}</div>` : ''}
    </section>
    ${attentionHTML(k, true)}
    ${(() => { const ids = new Set(k.students.map(x => x.id)); const tr = ladderAll().filter(x => ids.has(x.sid)); return tr.length ? `<section class="card ladder-card"><h3 class="h3">📶 Trappan föreslår (${tr.length})</h3>${tr.slice(0, 6).map(ladderRow).join('')}${tr.length > 6 ? '<button class="linkbtn small" data-elview="trappa">Visa alla …</button>' : ''}</section>` : ''; })()}
    <section class="card"><h3 class="h3">Idag i ${esc(k.name)} (${todays.length})</h3>
      ${todays.length ? `<div class="elog-list">${todays.map(e => entryHTML(e, { noDate: true })).join('')}</div>` : '<p class="muted small">Inget antecknat idag.</p>'}
    </section>`;
  }

  // ----- Elev -----
  // Allt om en elev (används både för en vald elev och utfällt i listan)
  function studentDetail(s, k) {
    const { esc } = B();
    const idx = studentIndex();
    const all = entries.filter(e => e.studentId === s.id || (e.others || []).includes(s.id));
    const list = filtered(all).filter(e => e.date >= periodStart()).sort((a, b) => (b.ts + (b.created || '')).localeCompare(a.ts + (a.created || '')));
    const own = list.filter(e => e.studentId === s.id);
    const nNeg = own.filter(e => e.kind === 'neg').length, nPos = own.filter(e => e.kind === 'pos').length;
    const byBeh = new Map();
    own.forEach(e => { const key = labelOf(e) + '|' + e.kind; byBeh.set(key, (byBeh.get(key) || 0) + 1); });
    const behRows = [...byBeh.entries()].sort((a, b) => b[1] - a[1]);
    const maxB = Math.max(1, ...behRows.map(x => x[1]));
    const RK = ['direct', 'again', 'after', 'not'];
    const resp = Object.fromEntries(RK.map(r => [r, 0]));
    own.forEach(e => { if (resp[e.response] != null) resp[e.response]++; });
    const respTot = RK.reduce((a, r) => a + resp[r], 0);
    const withWho = new Map();
    list.forEach(e => [e.studentId, ...(e.others || [])].forEach(id => { if (id !== s.id) withWho.set(id, (withWho.get(id) || 0) + 1); }));
    const who = [...withWho.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const wd = [0, 0, 0, 0, 0];
    own.filter(e => e.kind === 'neg').forEach(e => { const i = wdIdx(e.date); if (i < 5) wd[i]++; });
    return `<section class="card">
      <div class="row between wrap"><h2 class="h">${esc(s.name)} <span class="muted small">${esc(k.name)}${s.fullName && s.fullName !== s.name ? ' · ' + esc(s.fullName) : ''}</span></h2><div class="row gap"><button class="btn small-btn" data-elmeeting="${s.id}" title="Sammanställning att skriva ut inför mentorssamtal, utvecklingssamtal eller elevhälsomöte">🖨 Inför möte</button><button class="btn primary small-btn" data-ellog="${s.id}">+ Ny händelse</button></div></div>
      <div class="el-stats">
        <div class="el-stat neg"><b>${nNeg}</b><span>negativa</span></div>
        <div class="el-stat pos"><b>${nPos}</b><span>positiva</span></div>
        <div class="el-stat"><b>${respTot ? Math.round(100 * resp.direct / respTot) + ' %' : '–'}</b><span>rättade sig direkt vid tillsägelse</span></div>
        <div class="el-stat"><b>${list.length - own.length}</b><span>gånger inblandad hos andra</span></div>
        ${(() => { const dz = own.filter(isDis); return dz.length ? `<button class="el-stat neg dis-stat" data-eldisgo="${s.id}" title="Visa i Avvisningar"><b>${dz.length}</b><span>🚪 ${dz.length === 1 ? 'avvisning' : 'avvisningar'}</span></button>` : ''; })()}
      </div>
      <div class="el-cols">
        <div><h3 class="h3">Vad har hänt</h3>${behRows.length ? behRows.map(([key, n]) => { const [lab, kind] = key.split('|'); return `<div class="bar-row"><span>${esc(lab)}</span><span class="bar ${kind}" style="--w:${Math.round(100 * n / maxB)}%"></span><b>${n}</b></div>`; }).join('') : '<p class="muted small">Inget under perioden.</p>'}</div>
        <div><h3 class="h3">Vid tillsägelse</h3>${respTot ? RK.map(r => `<div class="bar-row"><span>${RESP_LABEL[r]}</span><span class="bar resp-${r}" style="--w:${Math.round(100 * resp[r] / respTot)}%"></span><b>${resp[r]}</b></div>`).join('') : '<p class="muted small">Inga tillsägelser antecknade.</p>'}
          <h3 class="h3">Oftast tillsammans med</h3>${who.length ? who.map(([id, n]) => `<div class="small">${esc(idx.get(id) ? idx.get(id).s.name : '?')} <span class="muted">(${n})</span></div>`).join('') : '<p class="muted small">–</p>'}
          <h3 class="h3">Negativa per veckodag</h3><div class="wd-row">${wd.map((n, i) => `<span class="wd ${n ? 'has' : ''}" title="${WD[i]}">${WD[i].slice(0, 2)}<b>${n}</b></span>`).join('')}</div></div>
      </div>
    </section>
    <div class="obs-slot" data-obsstudent="${s.id}"></div>
    ${relationCard(s, k)}
    ${(() => { const tr = ladderFor(s.id); return tr.length ? `<section class="card ladder-card"><h3 class="h3">📶 Trappan föreslår</h3>${tr.map(ladderRow).join('')}</section>` : ''; })()}
    ${plansCard(s)}
    ${effectCard(s)}
    <section class="card"><h3 class="h3">Tidslinje (${list.length})</h3>
      ${list.length ? `<div class="elog-list">${list.map(e => entryHTML(e, { idx, forStudent: s.id, hideName: true })).join('')}</div>` : '<p class="muted small">Inga händelser under perioden.</p>'}
    </section>`;
  }
  // ----- Sammanställning inför möte (utskrift) -----
  const MEET_PARTS = [
    ['overview', 'Översikt – antal, det vanligaste, när och hur eleven reagerar', true],
    ['positive', 'Det som fungerar – alla positiva anteckningar', true],
    ['relation', 'Relation, intressen och relationsinsatser', true],
    ['tried', 'Vad som har prövats – planer, trappan, åtgärder och effekt', true],
    ['follow', 'Att följa upp', true],
    ['timeline', 'Alla händelser i datumordning', true],
    ['notes', 'Dina anteckningar till händelserna', true],
    ['obsidian', 'Fält från elevens fil i Obsidian (t.ex. anpassningar)', false]
  ];
  function openMeeting(sid) {
    const { esc } = B();
    const info = studentIndex().get(sid);
    if (!info) return;
    const o = st.meet = st.meet || { period: 'term', names: false, parts: Object.fromEntries(MEET_PARTS.map(([k2, , on]) => [k2, on])) };
    const m = $('#modal');
    const linked = window.Obsidian && window.Obsidian.linked(sid);
    m.innerHTML = `<form method="dialog" class="modal meet-dialog">
      <h3>🖨 Inför möte – ${esc(info.s.name)}</h3>
      <p class="small muted">En sammanställning att skriva ut, eller spara som PDF, inför t.ex. mentorssamtal, utvecklingssamtal eller elevhälsomöte. Den skapas här på datorn – inget skickas någonstans.</p>
      <label class="field">Period <select data-meet="period">${PERIODS.map(([v2, l]) => `<option value="${v2}" ${o.period === v2 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="meet-parts">${MEET_PARTS.map(([k2, l]) => k2 === 'obsidian' && !linked ? '' : `<label class="check small"><input type="checkbox" data-meetpart="${k2}" ${o.parts[k2] ? 'checked' : ''}> ${l}</label>`).join('')}</div>
      <label class="check small meet-names"><input type="checkbox" data-meet="names" ${o.names ? 'checked' : ''}> <span>Visa andra elevers namn <span class="muted">– annars står det <i>en klasskamrat</i>, bra när vårdnadshavare är med. Namn som du själv skrivit i anteckningarna ändras inte, så bocka ur <i>Dina anteckningar</i> om de innehåller andra elevers namn.</span></span></label>
      <div class="row between"><button class="btn ghost" value="cancel">Avbryt</button><button type="button" class="btn primary" data-meetgo>Skriv ut / spara som PDF</button></div>
    </form>`;
    m.onchange = e => {
      const t = e.target;
      if (t.dataset.meet === 'period') o.period = t.value;
      if (t.dataset.meet === 'names') o.names = t.checked;
      if (t.dataset.meetpart) o.parts[t.dataset.meetpart] = t.checked;
    };
    m.onclick = async e => {
      if (!e.target.closest('[data-meetgo]')) return;
      const w = window.open('', '_blank');
      if (!w) { B().toast('Webbläsaren stoppade utskriftsfönstret – tillåt popup-fönster för sidan.'); return; }
      w.document.write('<p style="font-family:Arial">Förbereder …</p>');
      const html = await meetingDoc(sid, o);
      w.document.open(); w.document.write(html); w.document.close();
      m.close();
    };
    m.onclose = () => { m.onclick = null; m.onchange = null; };
    if (!m.open) m.showModal();
  }
  function periodFrom(period) { const keep = st.period; st.period = period; const f = periodStart(); st.period = keep; return f; }
  async function meetingDoc(sid, o) {
    const { esc } = B();
    const idx = studentIndex();
    const { s, k } = idx.get(sid);
    const from = periodFrom(o.period);
    const P = o.parts;
    const other = id => (o.names ? (idx.get(id) ? idx.get(id).s.name : '?') : 'en klasskamrat');
    const others = ids => { const list = ids.filter(id => id !== sid); if (!list.length) return ''; if (o.names) return list.map(other).join(', '); return list.length === 1 ? 'en klasskamrat' : `${list.length} klasskamrater`; };
    const fmtD = iso => new Date(iso + 'T12:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' });
    const ev = entries.filter(e => isEvent(e) && e.date >= from && (e.studentId === sid || (e.others || []).includes(sid))).sort((a, b) => a.ts.localeCompare(b.ts));
    const own = ev.filter(e => e.studentId === sid);
    const neg = own.filter(e => e.kind === 'neg'), pos = own.filter(e => e.kind === 'pos');
    const countBy = (items, fn) => { const mm = new Map(); items.forEach(e => [].concat(fn(e)).forEach(x => { if (x) mm.set(x, (mm.get(x) || 0) + 1); })); return [...mm.entries()].sort((a, b) => b[1] - a[1]); };
    const list = (pairs, max = 6) => pairs.length ? `<ul>${pairs.slice(0, max).map(([l, n]) => `<li>${esc(l)} <span class="n">(${n})</span></li>`).join('')}</ul>` : '<p class="m">–</p>';
    const firstDate = ev.length ? ev[0].date : '';
    const periodTxt = o.period === 'all' ? (firstDate ? `${fmtD(firstDate)} – ${fmtD(today())}` : 'allt') : `${fmtD(from)} – ${fmtD(today())}`;
    const parts = [];
    if (P.overview) {
      const RK = ['direct', 'again', 'after', 'not'];
      const resp = RK.map(r => [RESP_LABEL[r], own.filter(e => e.response === r).length]).filter(x => x[1]);
      const wd = [0, 0, 0, 0, 0]; neg.forEach(e => { const i = wdIdx(e.date); if (i < 5) wd[i]++; });
      const months = countBy(own, e => e.date.slice(0, 7)).sort((a, b) => a[0].localeCompare(b[0]));
      const mName = ym => new Date(ym + '-15T12:00').toLocaleDateString('sv-SE', { month: 'short', year: '2-digit' });
      const subj = countBy(own, e => e.subject);
      parts.push(`<h2>Översikt</h2>
        <table class="nums"><tr><td><b>${neg.length}</b> negativa</td><td><b>${pos.length}</b> positiva</td><td><b>${ev.length - own.length}</b> gånger inblandad när en annan elev antecknats</td></tr></table>
        <div class="cols"><div><h3>Vanligast – negativt</h3>${list(countBy(neg, labelOf))}</div><div><h3>Vanligast – positivt</h3>${list(countBy(pos, labelOf))}</div></div>
        <div class="cols"><div><h3>Vid tillsägelse</h3>${list(resp, 4)}</div><div><h3>Vad hände precis innan</h3>${list(countBy(own, e => (e.context || []).map(ctxLabel)), 5)}</div></div>
        <div class="cols"><div><h3>Negativa per veckodag</h3><p>${WD.slice(0, 5).map((d, i) => `${d.slice(0, 3)}: <b>${wd[i]}</b>`).join(' · ')}</p></div>
          <div><h3>Per månad</h3><p>${months.length ? months.map(([ym]) => `${mName(ym)}: <b>−${own.filter(e => e.kind === 'neg' && e.date.startsWith(ym)).length}</b> / <b>+${own.filter(e => e.kind === 'pos' && e.date.startsWith(ym)).length}</b>`).join(' · ') : '–'}</p></div></div>
        ${subj.length > 1 ? `<h3>Per ämne</h3><p>${subj.map(([l, n]) => `${esc(l)}: <b>${n}</b>`).join(' · ')}</p>` : ''}
        ${o.names ? (() => { const w = countBy(ev, e => [e.studentId, ...(e.others || [])].filter(x => x !== sid)).slice(0, 5); return w.length ? `<h3>Oftast tillsammans med</h3><p>${w.map(([id, n]) => `${esc(other(id))} (${n})`).join(', ')}</p>` : ''; })() : ''}`);
    }
    if (P.positive) parts.push(`<h2>Det som fungerar</h2>${pos.length ? `<ul>${pos.slice().reverse().map(e => `<li><span class="d">${esc(fmtD(e.date))}</span> ${esc(labelOf(e))}${e.subject ? ` <span class="m">(${esc(e.subject)})</span>` : ''}${P.notes && e.note ? ` – ${esc(e.note)}` : ''}</li>`).join('')}</ul>` : '<p class="m">Inga positiva anteckningar under perioden.</p>'}`);
    if (P.relation) {
      const p = profile(sid) || {};
      const ins = entries.filter(e => e.studentId === sid && e.kind === 'rel' && e.date >= from).sort((a, b) => b.ts.localeCompare(a.ts));
      parts.push(`<h2>Relation</h2><p>Lärarens bedömning: <b>${p.level ? REL_LEVELS[p.level - 1][1].toLowerCase() : 'inte bedömd'}</b>${p.levelDate ? ` (${esc(fmtD(p.levelDate))})` : ''}</p>
        ${p.interests ? `<p>Intressen: ${esc(p.interests)}</p>` : ''}
        ${ins.length ? `<h3>Relationsinsatser</h3><ul>${ins.map(e => `<li><span class="d">${esc(fmtD(e.date))}</span> ${esc(e.note)}</li>`).join('')}</ul>` : ''}`);
    }
    if (P.tried) {
      const p = profile(sid) || {};
      const plans = Object.entries(p.plans || {}).filter(([, v]) => v);
      const lad = (p.ladderLog || []).filter(l => l.ts.slice(0, 10) >= from).sort((a, b) => a.ts.localeCompare(b.ts));
      const acts = countBy(own.filter(e => e.action), e => e.action);
      const eff = effectData(s).filter(x => x.d0 >= from);
      parts.push(`<h2>Vad som har prövats</h2>
        ${plans.length ? `<h3>Planer</h3>${plans.map(([bid, txt]) => `<p><b>${esc((behaviorOf(bid) || {}).label || '?')}</b>${(p.planDates || {})[bid] ? ` <span class="m">(sedan ${esc(fmtD(p.planDates[bid].slice(0, 10)))})</span>` : ''}<br>${esc(txt).replace(/\n/g, '<br>')}</p>`).join('')}` : ''}
        ${lad.length ? `<h3>Steg som tagits</h3><ul>${lad.map(l => `<li><span class="d">${esc(fmtD(l.ts.slice(0, 10)))}</span> ${esc(l.text)}</li>`).join('')}</ul>` : ''}
        ${acts.length ? `<h3>Åtgärder i stunden</h3>${list(acts, 8)}` : ''}
        ${eff.length ? `<h3>Effekt</h3><table class="eff"><tr><th></th><th>Före</th><th>Efter</th><th></th></tr>${eff.map(x => `<tr><td>${esc(x.label)} <span class="m">(${esc(fmtD(x.d0))})</span></td><td>${x.before}</td><td>${x.after}${x.passed < x.days ? ` <span class="m">(hittills ${x.passed} d)</span>` : ''}</td><td>${TREND[x.trend]}</td></tr>`).join('')}</table><p class="m">Antal negativa anteckningar lika många dagar före och efter.</p>` : ''}
        ${!plans.length && !lad.length && !acts.length && !eff.length ? '<p class="m">Inget antecknat.</p>' : ''}`);
    }
    if (P.follow) {
      const f = own.filter(e => e.followUp && !e.followDone);
      parts.push(`<h2>Att följa upp</h2>${f.length ? `<ul>${f.map(e => `<li><span class="d">${esc(fmtD(e.date))}</span> ${esc(labelOf(e))}${P.notes && e.note ? ` – ${esc(e.note)}` : ''}</li>`).join('')}</ul>` : '<p class="m">Inget öppet.</p>'}`);
    }
    if (P.timeline) {
      parts.push(`<h2>Alla händelser</h2>${ev.length ? `<table class="tl"><tr><th>Datum</th><th></th><th>Vad</th><th>Mer</th></tr>${ev.map(e => {
        const inv = e.studentId !== sid;
        const bits = [];
        if (inv) bits.push(`inblandad – antecknat för ${esc(other(e.studentId))}`);
        else if ((e.others || []).length) bits.push('tillsammans med ' + esc(others(e.others)));
        if ((e.context || []).length) bits.push('innan: ' + esc(e.context.map(ctxLabel).join(', ').toLowerCase()));
        if (e.response && !inv) bits.push(esc(RESP_LABEL[e.response].toLowerCase()));
        if (isDis(e) && !inv) bits.push('avvisad: ' + esc(disText(e)));
        if (e.action && !inv) bits.push('åtgärd: ' + esc(e.action));
        if (P.notes && e.note && !inv) bits.push(`<i>${esc(e.note)}</i>`);
        return `<tr class="${e.kind}"><td class="d">${esc(shortDay(e.date))} ${esc(hm(e.ts))}${e.subject ? `<br><span class="m">${esc(e.subject)}</span>` : ''}</td><td>${e.kind === 'pos' ? '+' : '−'}</td><td>${esc(labelOf(e))}</td><td>${bits.join('<br>')}</td></tr>`;
      }).join('')}</table>` : '<p class="m">Inga händelser under perioden.</p>'}`);
    }
    if (P.obsidian && window.Obsidian && window.Obsidian.linked(sid)) {
      const r = await window.Obsidian.fieldsFor(sid).catch(() => null);
      if (r && r.props && r.props.length) parts.push(`<h2>Från elevens fil</h2><table class="eff">${r.props.map(([k2, v2]) => `<tr><td><b>${esc(k2)}</b></td><td>${esc(v2)}</td></tr>`).join('')}</table>`);
    }
    const name = s.fullName || s.name;
    return `<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8"><title>${esc(name)} – sammanställning</title>
      <style>body{font-family:Arial,sans-serif;margin:28px;color:#222;font-size:11pt;line-height:1.4} h1{font-size:19pt;margin:0} .sub{color:#555;margin:2px 0 14px}
      h2{font-size:13pt;margin:20px 0 6px;padding-bottom:3px;border-bottom:1.5px solid #5b9e8a;color:#24564a} h3{font-size:10.5pt;margin:10px 0 3px} ul{margin:0 0 6px;padding-left:18px} li{margin:1px 0}
      p{margin:3px 0 6px} .m,.n{color:#777} .d{color:#555;white-space:nowrap;margin-right:4px} .cols{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px}
      table{border-collapse:collapse;width:100%;margin:4px 0} td,th{border:1px solid #ccc;padding:4px 6px;text-align:left;vertical-align:top} th{background:#f2f2f2}
      table.nums td{border:none;padding:4px 16px 4px 0;width:auto} table.nums b{font-size:15pt} tr.pos td:nth-child(2){color:#2d7a5a;font-weight:bold} tr.neg td:nth-child(2){color:#b0453a;font-weight:bold}
      .foot{margin-top:24px;color:#888;font-size:9pt} h2{break-after:avoid} tr{break-inside:avoid} @page{margin:14mm}</style></head>
      <body><h1>${esc(name)}</h1><p class="sub">${esc(k.name)} · ${esc(periodTxt)} · utskrivet ${esc(fmtD(today()))}</p>
      ${parts.join('\n')}
      <p class="foot">Underlag från lärarens anteckningar i Bänkplacering (elevloggen). Anteckningarna är lärarens egna observationer.</p>
      <script>window.onload=function(){setTimeout(function(){window.print()},250)}<\/script></body></html>`;
  }

  // Kort sammanfattning av en elev (rad i listan)
  function studentSummary(s) {
    const from = periodStart();
    const ev = filtered(entries.filter(e => e.studentId === s.id || (e.others || []).includes(s.id))).filter(e => e.date >= from);
    const own = ev.filter(e => e.studentId === s.id);
    const neg = own.filter(e => e.kind === 'neg').length, pos = own.filter(e => e.kind === 'pos').length;
    const last = ev.map(e => e.date).sort().pop();
    const cnt = new Map(); own.filter(e => e.kind === 'neg').forEach(e => cnt.set(labelOf(e), (cnt.get(labelOf(e)) || 0) + 1));
    const top = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0];
    return { neg, pos, inv: ev.length - own.length, last, top: top && top[0], ladder: ladderFor(s.id).length, rel: relNeeds(s.id).length, total: ev.length };
  }
  // Elevfliken: välj klass och elev – eller se en lista att fälla ut
  function renderStudent(body) {
    const { S, esc, klass } = B();
    if (st.elevClass === undefined) st.elevClass = 'all';
    const k = st.elevClass !== 'all' ? klass(st.elevClass) : null;
    if (!k) st.elevClass = 'all';
    const students = k ? k.students.slice().sort((a, b) => a.name.localeCompare(b.name, 'sv')) : [];
    if (st.studentId && !(k && students.some(x => x.id === st.studentId))) st.studentId = null;
    const s = st.studentId ? students.find(x => x.id === st.studentId) : null;
    let main = '';
    if (s) main = studentDetail(s, k);
    else {
      const pool = k ? k.students.map(x => ({ s: x, k })) : S.classes.flatMap(kk => kk.students.map(x => ({ s: x, k: kk })));
      const rows = pool.map(x => ({ ...x, sum: studentSummary(x.s) }))
        .filter(x => k || x.sum.total || x.sum.ladder || x.sum.rel)
        .sort((a, b) => (b.sum.ladder - a.sum.ladder) || (b.sum.neg - a.sum.neg) || (b.sum.pos - a.sum.pos) || a.s.name.localeCompare(b.s.name, 'sv'));
      main = `<section class="card"><h2 class="h">${k ? esc(k.name) : 'Elever med anteckningar'} <span class="muted small">${rows.length} ${rows.length === 1 ? 'elev' : 'elever'} · ${PERIODS.find(x => x[0] === st.period)[1].toLowerCase()}</span></h2>
        <p class="small muted">Fäll ut en elev för att se allt. Välj klass och elev ovan för att bara se en.</p>
        ${rows.length ? `<div class="sum-list">${rows.map(x => `<details class="sum-item" data-elstud="${x.s.id}"><summary>
            <span class="si-name"><b>${esc(x.s.name)}</b>${k ? '' : ` <span class="muted small">${esc(x.k.name)}</span>`}</span>
            <span class="si-stats"><span class="neg">−${x.sum.neg}</span> <span class="pos">+${x.sum.pos}</span>${x.sum.inv ? ` <span class="muted small">inblandad ${x.sum.inv}</span>` : ''}</span>
            <span class="small muted si-top">${x.sum.top ? esc(x.sum.top) : ''}</span>
            <span class="small si-flags">${x.sum.ladder ? '<span class="tag warn-tag">📶 trappan</span>' : ''}${x.sum.rel ? ' <span class="tag rel-tag">🤝</span>' : ''}${x.sum.last ? ` <span class="muted">senast ${esc(shortDay(x.sum.last))}</span>` : ''}</span>
          </summary><div class="si-body"></div></details>`).join('')}</div>` : '<p class="muted">Inga elever med anteckningar under perioden.</p>'}
      </section>`;
    }
    body.innerHTML = `<section class="card">
      <div class="row wrap gap">
        <label class="field">Klass <select data-elevelclass><option value="all">Alla klasser</option>${S.classes.map(x => `<option value="${x.id}" ${k && x.id === k.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        ${k ? `<label class="field">Elev <select data-elstudent><option value="">Alla elever</option>${students.map(x => `<option value="${x.id}" ${x.id === st.studentId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
      </div>
      ${filterBar(true)}
    </section>${main}`;
    // Fäll ut: rita elevens detaljer först när den öppnas
    body.querySelectorAll('details[data-elstud]').forEach(d => d.addEventListener('toggle', () => {
      if (!d.open || d.dataset.filled) return;
      const x = studentIndex().get(d.dataset.elstud);
      if (!x) return;
      d.querySelector('.si-body').innerHTML = studentDetail(x.s, x.k);
      d.dataset.filled = '1';
      fillObsidian(d);
    }));
  }

  // ----- Klass -----
  function renderClass(body) {
    const { S, esc, klass } = B();
    if (st.klassSel === undefined) st.klassSel = 'all';
    const k = st.klassSel !== 'all' ? klass(st.klassSel) : null;
    if (!k) st.klassSel = 'all';
    const top = `<section class="card"><div class="row wrap gap"><label class="field">Klass <select data-elklass><option value="all">Alla klasser</option>${S.classes.map(x => `<option value="${x.id}" ${k && x.id === k.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>${filterBar(true)}</section>`;
    if (k) { body.innerHTML = top + classDetail(k); return; }
    const from = periodStart();
    const rows = S.classes.map(kk => {
      const ids = new Set(kk.students.map(x => x.id));
      const list = filtered(entries.filter(e => (e.classId === kk.id || ids.has(e.studentId)) && e.date >= from));
      const nStud = new Set(list.map(e => e.studentId)).size;
      const cnt = new Map(); list.filter(e => e.kind === 'neg').forEach(e => cnt.set(labelOf(e), (cnt.get(labelOf(e)) || 0) + 1));
      const t = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0];
      const lad = ladderAll().filter(x => ids.has(x.sid)).length;
      return { kk, list, nStud, top: t && t[0], lad, neg: list.filter(e => e.kind === 'neg').length, pos: list.filter(e => e.kind === 'pos').length };
    }).filter(r => r.list.length || r.lad);
    body.innerHTML = top + `<section class="card"><h2 class="h">Klasser med anteckningar <span class="muted small">${PERIODS.find(x => x[0] === st.period)[1].toLowerCase()}</span></h2>
      <p class="small muted">Fäll ut en klass för att se vad som utmärker sig. Välj en klass ovan för att bara se den.</p>
      ${rows.length ? `<div class="sum-list">${rows.map(r => `<details class="sum-item" data-elkl="${r.kk.id}"><summary>
          <span class="si-name"><b>${esc(r.kk.name)}</b></span>
          <span class="si-stats"><span class="neg">−${r.neg}</span> <span class="pos">+${r.pos}</span></span>
          <span class="small muted si-top">${r.nStud} ${r.nStud === 1 ? 'elev' : 'elever'}${r.top ? ' · oftast ' + esc(r.top.toLowerCase()) : ''}</span>
          <span class="small si-flags">${r.lad ? `<span class="tag warn-tag">📶 ${r.lad}</span>` : ''}</span>
        </summary><div class="si-body"></div></details>`).join('')}</div>` : '<p class="muted">Inga anteckningar under perioden.</p>'}
    </section>`;
    body.querySelectorAll('details[data-elkl]').forEach(d => d.addEventListener('toggle', () => {
      if (!d.open || d.dataset.filled) return;
      d.querySelector('.si-body').innerHTML = classDetail(klass(d.dataset.elkl));
      d.dataset.filled = '1';
    }));
  }
  // Allt om en klass
  function classDetail(k) {
    const { esc } = B();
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
    return `<section class="card">
      <h2 class="h">${esc(k.name)} <span class="muted small">${PERIODS.find(x => x[0] === st.period)[1].toLowerCase()}</span></h2>
      <div class="el-stats"><div class="el-stat neg"><b>${neg.length}</b><span>negativa</span></div><div class="el-stat pos"><b>${pos.length}</b><span>positiva</span></div>
        <div class="el-stat"><b>${k.students.length - none.length}</b><span>elever med anteckningar</span></div>
        ${(() => { const dz = list.filter(isDis); return dz.length ? `<button class="el-stat neg dis-stat" data-eldisclassgo="${k.id}" title="Visa i Avvisningar"><b>${dz.length}</b><span>🚪 avvisningar (${new Set(dz.map(e => e.studentId)).size} elever)</span></button>` : ''; })()}</div>
      <h3 class="h3">Vanligast</h3>
      <div class="chips">${behs.slice(0, 10).map(([lab, c]) => `<span class="chip sm ${c.kind === 'pos' ? 'okc' : 'bad'}">${esc(lab)} <b>${c.n}</b></span>`).join('') || '<span class="muted small">Inget under perioden.</span>'}</div>
      ${cols.length ? `<h3 class="h3">Elever och beteenden</h3>
      <div class="table-wrap"><table class="list-table el-matrix"><thead><tr><th>Elev</th><th class="c">−</th><th class="c">+</th>${cols.map(([lab, c]) => `<th class="c ${c.kind}" title="${esc(lab)}"><span>${esc(lab)}</span></th>`).join('')}</tr></thead>
        <tbody>${rows.filter(s => per.get(s.id).neg || per.get(s.id).pos).map(s => { const c = per.get(s.id); return `<tr><td><button class="linkbtn" data-elgo="${s.id}">${esc(s.name)}</button></td><td class="c neg">${c.neg || ''}</td><td class="c pos">${c.pos || ''}</td>${cols.map(([lab, cc]) => `<td class="c ${c.beh[lab] ? 'hit ' + cc.kind : ''}">${c.beh[lab] || ''}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>` : ''}
      ${none.length && none.length < k.students.length ? `<p class="small"><span class="muted">Inga anteckningar under perioden:</span> ${none.map(s => esc(s.name)).join(', ')}</p>` : ''}
      ${(() => {
        const pairs = new Map();
        list.filter(e => e.kind === 'neg').forEach(e => (e.others || []).forEach(o2 => { if (!ids.has(o2)) return; const key = [e.studentId, o2].sort().join('|'); pairs.set(key, (pairs.get(key) || 0) + 1); }));
        const top = [...pairs.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8);
        if (!top.length) return '';
        const sOf = id => k.students.find(x => x.id === id);
        return `<h3 class="h3">Ofta inblandade tillsammans</h3><p class="small muted">Elever som ofta är med i samma negativa händelser. Du kan låta bänkplaceringen hålla isär dem.</p>
          ${top.map(([key, n]) => { const [a, b2] = key.split('|').map(sOf); if (!a || !b2) return ''; const apart = (a.avoid || []).includes(b2.id) || (b2.avoid || []).includes(a.id);
            return `<div class="pair-row"><span><b>${esc(a.name)}</b> och <b>${esc(b2.name)}</b> <span class="muted">– ${n} gånger</span></span>${apart ? '<span class="small good-text">✓ Ska inte sitta med varandra</span>' : `<button class="btn small-btn" data-elapart="${a.id}|${b2.id}">Ska inte sitta med varandra</button>`}</div>`; }).join('')}`;
      })()}
      <h3 class="h3">Vecka för vecka</h3>
      <div class="week-bars">${weeks.map(w => `<div class="wb"><div class="wb-col" title="v. ${w.w}: ${w.neg} negativa, ${w.pos} positiva"><span class="wb-pos" style="height:${Math.round(70 * w.pos / maxW)}px"></span><span class="wb-neg" style="height:${Math.round(70 * w.neg / maxW)}px"></span></div><span class="small">v.${w.w}</span></div>`).join('')}</div>
      <p class="small muted">Grönt = positiva, rött = negativa.</p>
    </section>
    ${attentionHTML(k, false)}`;
  }

  // ----- Tid -----
  function renderTime(body) {
    const { esc } = B();
    const idx = studentIndex();
    const nW = st.nWeeks || 1;
    const mon0 = addDays(mondayOf(today()), 7 * st.weekOff);
    const end = addDays(mon0, 7 * nW);
    const list = filtered(entries.filter(e => e.date >= mon0 && e.date < end));
    const kName = id => (B().klass(id) || {}).name || '?';
    if (!st.day || st.day < mon0 || st.day >= end) st.day = null;
    const lessonsOf = d => {
      const m = new Map();
      list.filter(e => e.date === d).forEach(e => { const key = e.classId + '|' + (e.subject || ''); if (!m.has(key)) m.set(key, { classId: e.classId, subject: e.subject, items: [] }); m.get(key).items.push(e); });
      return [...m.values()].map(x => ({ ...x, from: x.items.map(e => hm(e.ts)).sort()[0] })).sort((a, b) => a.from.localeCompare(b.from));
    };
    const dayList = st.day ? list.filter(e => e.date === st.day).sort((a, b) => (a.ts + (a.created || '')).localeCompare(b.ts + (b.created || ''))) : [];
    const weekGrid = mon => {
      const days = [0, 1, 2, 3, 4].map(i => addDays(mon, i));
      const wl = list.filter(e => e.date >= mon && e.date < addDays(mon, 7));
      const n = wl.filter(e => e.kind === 'neg').length, p = wl.filter(e => e.kind === 'pos').length;
      return `${nW > 1 ? `<h3 class="h3 wk-title">Vecka ${isoWeek(mon)} <span class="small muted">${esc(shortDay(mon))} – ${esc(shortDay(addDays(mon, 4)))} · <span class="neg">−${n}</span> <span class="pos">+${p}</span></span></h3>` : ''}
        <div class="week-grid ${nW > 1 ? 'compact' : ''}">${days.map(d => {
        const ls = lessonsOf(d);
        return `<div class="wg-day ${d === today() ? 'today' : ''} ${d === st.day ? 'sel' : ''}"><button class="wg-head" data-elday="${d}">${esc(WD[wdIdx(d)])} <span class="muted">${new Date(d + 'T12:00').getDate()}/${new Date(d + 'T12:00').getMonth() + 1}</span></button>
          ${ls.map(l => { const n2 = l.items.filter(e => e.kind === 'neg').length, p2 = l.items.filter(e => e.kind === 'pos').length; return `<button class="wg-lesson" data-elday="${d}"><b>${esc(kName(l.classId))}</b> <span class="small muted">${esc(l.subject || '')} ${l.from}</span><span class="elb">${p2 ? `<i class="p">+${p2}</i>` : ''}${n2 ? `<i class="n">−${n2}</i>` : ''}</span></button>`; }).join('') || '<span class="small muted">–</span>'}
        </div>`;
      }).join('')}</div>`;
    };
    const weeks = []; for (let i = 0; i < nW; i++) weeks.push(addDays(mon0, 7 * i));
    const title = nW === 1 ? `Vecka ${isoWeek(mon0)}` : `Vecka ${isoWeek(mon0)}–${isoWeek(addDays(end, -7))}`;
    body.innerHTML = `<section class="card">
      <div class="row between wrap"><div class="row gap"><button class="btn" data-elweek="-1" title="Bakåt">◀</button><h2 class="h">${title}</h2><button class="btn" data-elweek="1" title="Framåt">▶</button>${st.weekOff ? '<button class="btn ghost" data-elweek="0">Nu</button>' : ''}</div>
        <div class="seg sm">${[[1, '1 vecka'], [2, '2 veckor'], [4, '4 veckor']].map(([v2, l]) => `<button class="${nW === v2 ? 'on' : ''}" data-elnweeks="${v2}">${l}</button>`).join('')}</div></div>
      <p class="muted small">${esc(shortDay(mon0))} – ${esc(shortDay(addDays(end, -3)))} · <span class="neg">−${list.filter(e => e.kind === 'neg').length}</span> <span class="pos">+${list.filter(e => e.kind === 'pos').length}</span></p>
      ${filterBar(false)}
      ${weeks.map(weekGrid).join('')}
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
    <section class="card"><h2 class="h">Situationer – vad hände precis innan?</h2>
      <p class="small muted">Valen du kan kryssa i när du antecknar. De hjälper dig se <i>när</i> saker brukar hända – och därmed vad som kan förebyggas.</p>
      ${L.contexts.map(c => `<div class="beh-row ${c.hidden ? 'hidden-beh' : ''}"><input value="${esc(c.label)}" data-elctxlabel="${c.id}"><button class="btn small-btn ghost" data-elctxhide="${c.id}">${c.hidden ? 'Visa' : 'Dölj'}</button></div>`).join('')}
      <button class="btn small-btn" data-elctxadd>+ Lägg till</button>
    </section>
    <section class="card"><h2 class="h">Allmänna åtgärder</h2>
      <p class="small muted">Åtgärder som passar för de flesta beteenden. Åtgärder för ett visst beteende lägger du till under <b>⚡ Händelser</b> – klicka på händelsen.</p>
      <div class="bank">${ACTION_TYPES.map(([type, title, help]) => `<div class="bank-col"><b>${title}</b><div class="small muted">${help}</div>
        ${L.actions.filter(a => a.type === type && !a.behaviorId).map(a => `<div class="bank-item">${esc(a.text)} <button class="xbtn" data-elactdel="${a.id}" title="Ta bort">×</button></div>`).join('')}
        <div class="row gap"><input class="grow" data-elactnew="${type}" placeholder="Ny åtgärd …"><button class="btn small-btn" data-elactadd="${type}" data-beh="">+</button></div></div>`).join('')}</div>
    </section>
    <section class="card"><h2 class="h">📶 Trappan</h2>
      <p class="small muted">Regler som ger förslag när något upprepas. Lägg gärna in skolans rutiner här när du kan dem. Förslagen syns under 📶 Trappa, i lektionsläget och på elevens sida.</p>
      ${L.ladder.map(r => `<div class="rule-row ${r.off ? 'hidden-beh' : ''}">
        <label class="check small"><input type="checkbox" data-elrule="${r.id}" data-f="off" ${r.off ? '' : 'checked'}></label>
        <select data-elrule="${r.id}" data-f="type">${LADDER_TYPES.map(([v2, l]) => `<option value="${v2}" ${r.type === v2 ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input type="number" class="numin" min="1" data-elrule="${r.id}" data-f="count" value="${r.count}"> <span class="small">gånger på</span>
        <input type="number" class="numin" min="1" data-elrule="${r.id}" data-f="days" value="${r.days}"> <span class="small">dagar →</span>
        <input class="grow" data-elrule="${r.id}" data-f="suggestion" value="${esc(r.suggestion)}">
        <button class="xbtn" data-elladdel="${r.id}" title="Ta bort regeln">×</button></div>`).join('')}
      <button class="btn small-btn" data-elladdadd>+ Ny regel</button>
    </section>
    <section class="card"><h2 class="h">☀️ Att uppmärksamma</h2>
      <p class="small muted">Påminner om elever som bara fått negativa anteckningar – eller inga alls – under en tid. Visas i lektionsläget, i klassvyn och på hemskärmen. Gäller bara klasser där du antecknat något under tiden.</p>
      <label class="field">Antal dagar <input type="number" class="numin" min="0" max="120" data-elattndays value="${attnDays()}"> <span class="small muted">0 = av</span></label>
    </section>
    <section class="card"><h2 class="h">Ämnen</h2>
      <div class="chips">${L.subjects.map(s => `<span class="chip">${esc(s)} <button class="xbtn" data-elsubjdel="${esc(s)}" title="Ta bort ämnet">×</button></span>`).join('')}</div>
      <div class="row gap"><input id="el-newsubj" placeholder="Nytt ämne"><button class="btn" data-elsubjadd>Lägg till</button></div>
      <h3 class="h3">Förvalt ämne per klass</h3>
      <div class="row wrap gap">${S.classes.map(k => `<label class="field">${esc(k.name)} <select data-elclasssubj="${k.id}">${L.subjects.map(s => `<option ${(L.classSubject[k.id] || L.subjects[0]) === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>`).join('')}</div>
    </section>
    <section class="card"><h2 class="h">Säkerhetskopia av elevloggen</h2>
      <p class="small muted">Elevloggen sparas lokalt i den här webbläsaren (${entries.length} anteckningar). Den ingår i den automatiska säkerhetskopian i valvet (📓 Obsidian) och i säkerhetskopian under <b>Data</b>. Här kan du ladda ner <i>bara</i> elevloggen. Spara kopian på ett säkert ställe – den innehåller anteckningar om eleverna.</p>
      <div class="row gap"><button class="btn primary" data-elexport>Ladda ner säkerhetskopia</button><label class="btn">Läs in säkerhetskopia<input type="file" accept=".json,application/json" data-elimport hidden></label></div>
    </section>`;
  }

  // ---------- Dialog: ny eller ändrad händelse ----------
  function openEntry(studentId, entryId, startKind) {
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
      created: now.toISOString(), kind: startKind === 'pos' ? 'pos' : 'neg', behaviorId: null, others: [], response: '', action: '', note: '', followUp: false,
      neighbors: nb.close, placement: p ? p.name : ''
    };
    let showAll = false, adding = false, addingCtx = false;
    if (!d.context) d.context = [];
    // Lektionen enligt schemat – den pågående, eller dagens senaste som redan har varit
    const setLesson = (l, keepTime) => {
      if (!l) { d.lessonId = null; d.lesson = null; return; }
      d.lessonId = l.id; d.lesson = lessonSnap(l);
      if (l.subject) d.subject = l.subject;
      if (!keepTime && !inLesson(l, toMin(hm(d.ts)), 0, 0)) d.ts = d.date + 'T' + l.start;
    };
    if (!old) setLesson(lessonFor(k.id, d.date, hm(d.ts)));
    // Sitter eleven i grupprum idag? Då föreslås sammanhanget direkt
    const grNow = old ? null : grToday(k.id, sid, d.date);
    if (grNow) { d.context.push(GR_CTX); d.gr = grNow; }
    const m = $('#modal');
    const prevActions = [...new Set(entries.map(e => e.action).filter(Boolean))].slice(-40);
    let draw = () => {
      const behs = L.behaviors.filter(b => b.kind === d.kind && !b.hidden && (!b.subject || b.subject === d.subject));
      const nm = id => (idx.get(id) ? idx.get(id).s.name : '?');
      const near = [...nb.close, ...nb.near.slice(0, 6)];
      const others = k.students.filter(x => x.id !== sid && !near.includes(x.id)).sort((a, b) => a.name.localeCompare(b.name, 'sv'));
      m.innerHTML = `<form method="dialog" class="modal elog-form">
        <div class="row between"><h3>${esc(info.s.name)}</h3><span class="small muted">${esc(k.name)} · ${esc(d.subject || '')} · ${esc(shortDay(d.date))} ${esc(hm(d.ts))}</span></div>
        <div class="row gap wrap when-row">
          <label class="small">Datum <input type="date" data-fdate value="${esc(d.date)}"></label>
          <label class="small">Tid <input type="time" data-ftime value="${esc(hm(d.ts))}"></label>
          ${(() => { const ls = lessonsOn(d.date, k.id); return ls.length || d.lesson ? `<label class="small">Lektion <select data-flesson><option value="">– ingen lektion –</option>${ls.map(l => `<option value="${l.id}" ${d.lessonId === l.id ? 'selected' : ''}>${esc(lessonLabel(l))}</option>`).join('')}${d.lesson && !ls.some(l => l.id === d.lessonId) ? `<option value="${esc(d.lessonId || '')}" selected>${esc(lessonLabel(d.lesson))}</option>` : ''}</select></label>` : (sched().length ? '<span class="small muted">Ingen lektion med klassen den dagen i schemat.</span>' : ''); })()}
        </div>
        <div class="seg kindseg">${[['neg', '－ Negativt'], ['pos', '＋ Positivt']].map(([v2, l]) => `<button type="button" class="${d.kind === v2 ? 'on ' + v2 : ''}" data-fkind="${v2}">${l}</button>`).join('')}</div>
        <div class="beh-btns">${behs.map(b => `<button type="button" class="behbtn ${d.behaviorId === b.id ? 'on ' + d.kind : ''}" data-fbeh="${b.id}">${esc(b.label)}</button>`).join('')}
          ${adding ? `<span class="newbeh"><input id="f-newbeh" placeholder="Nytt beteende" autofocus><select id="f-newbehsubj"><option value="">Alla ämnen</option>${L.subjects.map(s => `<option ${s === d.subject ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select><button type="button" class="btn small-btn primary" data-fnewbeh>Lägg till</button></span>` : '<button type="button" class="behbtn add" data-faddbeh>+ Nytt</button>'}</div>
        <div class="fsec"><b class="small">Med vem?</b> <span class="small muted">${nb.close.length ? 'bänkgrannar först' : ''}</span>
          <div class="chips">${near.map(id => `<button type="button" class="chip ${d.others.includes(id) ? 'on' : ''} ${nb.close.includes(id) ? 'nb' : ''}" data-fother="${id}">${esc(nm(id))}</button>`).join('')}
            ${showAll ? others.map(x => `<button type="button" class="chip ${d.others.includes(x.id) ? 'on' : ''}" data-fother="${x.id}">${esc(x.name)}</button>`).join('') : `<button type="button" class="chip ghostchip" data-fshowall>Alla i klassen …</button>`}</div></div>
        <div class="fsec"><b class="small">${d.kind === 'neg' ? 'Vad hände precis innan / i vilken situation?' : 'I vilken situation?'}</b> <span class="small muted">(valfritt – hjälper dig se varför)</span>
          ${d.gr && isGr(d) ? `<p class="small gr-hint">🚪 Enligt grupprumsplanen sitter ${esc(info.s.name)} i <b>${esc(d.gr.locName)}</b>${d.gr.group ? ` (${esc(d.gr.group)})` : ''} idag – <i>Arbete i grupprum</i> är förvalt.</p>` : ''}
          <div class="chips">${L.contexts.filter(c => !c.hidden).map(c => `<button type="button" class="chip ${(d.context || []).includes(c.id) ? 'on' : ''}" data-fctx="${c.id}">${esc(c.label)}</button>`).join('')}
            ${addingCtx ? `<span class="newbeh"><input id="f-newctx" placeholder="Annan situation"><button type="button" class="btn small-btn primary" data-fnewctx>Lägg till</button></span>` : '<button type="button" class="chip ghostchip" data-faddctx>+ Annat</button>'}</div></div>
        ${d.kind === 'neg' ? `<div class="fsec"><b class="small">Tillsägelse</b><div class="seg sm respseg">${RESPONSES.map(([v2, l]) => `<button type="button" class="${d.response === v2 ? 'on' : ''}" data-fresp="${v2}">${l}</button>`).join('')}</div></div>` : ''}
        ${d.kind === 'neg' ? `<div class="fsec dis-sec ${d.dismiss ? 'on' : ''}"><label class="check"><input type="checkbox" data-fdis ${d.dismiss ? 'checked' : ''}> <b>🚪 Eleven avvisades från lektionen</b></label>
          ${d.dismiss ? `<div class="dis-body">
            <p class="small muted">Varför: välj vad som hände ovan och skriv gärna mer i anteckningen.</p>
            <div class="row wrap gap"><div class="seg sm">${DIS_LEN.map(([v2, l]) => `<button type="button" class="${d.dismiss.len === v2 ? 'on' : ''}" data-fdislen="${v2}">${l}</button>`).join('')}</div>
              ${d.dismiss.len === 'min' ? `<label class="small">minuter <input type="number" min="1" max="90" class="numin" data-fdismin value="${d.dismiss.min || ''}"></label>` : ''}</div>
            <b class="small">Vart?</b><div class="chips">${DIS_WHERE.map(([v2, l]) => `<button type="button" class="chip ${d.dismiss.where === v2 ? 'on' : ''}" data-fdiswhere="${v2}">${l}</button>`).join('')}</div>
            <b class="small">Hur gick det?</b> <span class="small muted">(kan fyllas i senare)</span><div class="chips">${DIS_OUT.map(([v2, l]) => `<button type="button" class="chip ${(d.dismiss.outcome || '') === v2 ? 'on' : ''}" data-fdisout="${v2}">${l}</button>`).join('')}</div>
            <b class="small">Vem har fått veta?</b><div class="chips">${DIS_INF.map(([v2, l]) => `<button type="button" class="chip ${(d.dismiss.informed || []).includes(v2) ? 'on' : ''}" data-fdisinf="${v2}">${l}</button>`).join('')}</div>
          </div>` : ''}</div>` : ''}
        ${d.kind === 'neg' && d.behaviorId ? (() => { const sug = actionsFor(d.behaviorId, 'stund').slice(0, 4); const plan = planFor(sid, d.behaviorId); return (plan ? `<div class="fsec plan-box"><b class="small">Din plan för ${esc(info.s.name)}:</b><div class="small ee-note">${esc(plan)}</div></div>` : '') + (sug.length ? `<div class="fsec"><b class="small">Förslag i stunden</b><div class="chips">${sug.map(a => `<button type="button" class="chip sugchip" data-fsug="${a.id}">${esc(a.text)}</button>`).join('')}</div></div>` : ''); })() : ''}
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
    m.onchange = e => {
      const tg = e.target;
      if (tg.matches('[data-fdate]') && tg.value) { d.date = tg.value; d.ts = d.date + 'T' + hm(d.ts); setLesson(lessonFor(k.id, d.date, hm(d.ts))); draw(); return; }
      if (tg.matches('[data-ftime]') && tg.value) { d.ts = d.date + 'T' + tg.value; const l = lessonFor(k.id, d.date, tg.value); if (l && l.id !== d.lessonId && inLesson(l, toMin(tg.value))) setLesson(l, true); draw(); return; }
      if (tg.matches('[data-flesson]')) { setLesson(lessonsOn(d.date, k.id).find(l => l.id === tg.value) || null); draw(); return; }
      if (e.target.matches('[data-ffollow]')) d.followUp = e.target.checked;
      if (e.target.matches('[data-fdis]')) { d.dismiss = e.target.checked ? { len: 'rest', min: 5, where: 'korridor', outcome: '', informed: [] } : null; if (e.target.checked) d.followUp = true; draw(); }
      if (e.target.matches('[data-fdismin]') && d.dismiss) d.dismiss.min = Math.max(1, +e.target.value || 0) || null;
    };
    m.onclick = e => {
      const t = e.target;
      const kb = t.closest('[data-fkind]'); if (kb) { if (d.kind !== kb.dataset.fkind) { d.kind = kb.dataset.fkind; d.behaviorId = null; if (d.kind === 'pos') { d.response = ''; d.dismiss = null; } } draw(); return; }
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
      if (d.dismiss) {
        const x = d.dismiss;
        const a1 = t.closest('[data-fdislen]'); if (a1) { x.len = a1.dataset.fdislen; draw(); return; }
        const a2 = t.closest('[data-fdiswhere]'); if (a2) { x.where = x.where === a2.dataset.fdiswhere ? '' : a2.dataset.fdiswhere; draw(); return; }
        const a3 = t.closest('[data-fdisout]'); if (a3) { x.outcome = a3.dataset.fdisout; draw(); return; }
        const a4 = t.closest('[data-fdisinf]'); if (a4) { const v2 = a4.dataset.fdisinf; x.informed = (x.informed || []).includes(v2) ? x.informed.filter(y => y !== v2) : [...(x.informed || []), v2]; draw(); return; }
      }
      const cb = t.closest('[data-fctx]'); if (cb) { const id = cb.dataset.fctx; d.context = d.context.includes(id) ? d.context.filter(x => x !== id) : [...d.context, id]; draw(); return; }
      if (t.closest('[data-faddctx]')) { addingCtx = true; draw(); setTimeout(() => { const i = $('#f-newctx'); if (i) i.focus(); }, 0); return; }
      if (t.closest('[data-fnewctx]')) { const label = ($('#f-newctx').value || '').trim(); if (!label) return; const c = { id: uid(), label }; L.contexts.push(c); B().save(); d.context.push(c.id); addingCtx = false; draw(); return; }
      const sg = t.closest('[data-fsug]'); if (sg) { const a = L.actions.find(x => x.id === sg.dataset.fsug); if (a) d.action = a.text; draw(); return; }
      if (t.closest('[data-fsave]')) {
        if (!d.behaviorId && !d.note.trim()) { toast('Välj vad som hände – eller skriv en anteckning.'); return; }
        const b = behaviorOf(d.behaviorId);
        if (b) d.behaviorLabel = b.label;
        d.note = d.note.trim(); d.action = d.action.trim();
        put(d);
        m.close();
        toast(old ? 'Ändringen är sparad.' : `Antecknat: ${info.s.name} – ${labelOf(d)}${d.dismiss ? ' (avvisad)' : ''}`);
      }
    };
    m.onclose = () => { m.onclick = null; m.oninput = null; m.onchange = null; m.classList.remove('mid'); B().render(); };
    m.classList.add('mid');
    // Från Obsidian: anpassningar och åtgärder visas överst i rutan (läses direkt från elevens fil)
    let obsHtml = '';
    if (window.Obsidian && window.Obsidian.linked(sid)) window.Obsidian.fieldsFor(sid).then(r => {
      if (!r || !r.props) return;
      const want = r.props.filter(([k2]) => /anpassning|åtgärd|behov/i.test(k2));
      if (!want.length) return;
      obsHtml = `<div class="obs-mini small">📓 ${want.map(([k2, v2]) => `<b>${esc(k2)}:</b> ${esc(v2)}`).join(' · ')}</div>`;
      if (m.open) draw();
    });
    const draw0 = draw;
    draw = () => { draw0(); if (obsHtml) { const h3 = m.querySelector('.elog-form > .row'); if (h3) h3.insertAdjacentHTML('afterend', obsHtml); } };
    draw();
    if (!m.open) m.showModal();
  }

  // ---------- Åtgärdsbank, situation, planer ----------
  const ctxLabel = id => (cfg().contexts.find(c => c.id === id) || {}).label || '?';
  // Åtgärder för ett beteende (egna först, sedan allmänna)
  function actionsFor(behaviorId, type) {
    const A = cfg().actions.filter(a => (!type || a.type === type));
    return A.filter(a => a.behaviorId === behaviorId).concat(A.filter(a => !a.behaviorId));
  }
  // Elevens egen plan för ett beteende ("när X händer, gör …")
  function profile(sid) { return entries.find(e => e.id === 'profile:' + sid) || null; }
  function saveProfile(sid, patch) {
    const p = Object.assign({ id: 'profile:' + sid, kind: 'profile', studentId: sid, date: today(), ts: today() + 'T00:00' }, profile(sid) || {}, patch);
    put(p); return p;
  }
  function planFor(sid, behaviorId) { const p = profile(sid); return p && p.plans && p.plans[behaviorId] ? p.plans[behaviorId] : ''; }

  // ---------- Trappan ----------
  const nowTs = () => { const d = new Date(); return isoOf(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  function ladderFor(sid) {
    const L = cfg();
    const done = (profile(sid) || {}).ladderDone || {};
    const neg = entries.filter(e => e.kind === 'neg' && e.studentId === sid);
    const out = [];
    L.ladder.filter(r => !r.off).forEach(r => {
      const since = addDays(today(), -(r.days - 1));
      const fresh = key => neg.filter(e => e.date >= since && (!done[key] || e.ts > done[key]));
      const rn = LADDER_TYPES.find(x => x[0] === r.type);
      if (r.type === 'same') {
        const by = new Map();
        fresh(null).forEach(e => { const k2 = e.behaviorId || labelOf(e); if (!by.has(k2)) by.set(k2, e); });
        by.forEach((e0, bid) => {
          const key = r.id + ':' + bid;
          const ev = fresh(key).filter(e => (e.behaviorId || labelOf(e)) === bid);
          if (ev.length >= r.count) out.push({ sid, key, rule: r, n: ev.length, what: `${ev.length} × ${labelOf(e0).toLowerCase()} på ${r.days} dagar`, bid: e0.behaviorId });
        });
      } else {
        const key = r.id;
        const ev = fresh(key).filter(e => r.type === 'any' || e.response === 'not');
        if (ev.length >= r.count) out.push({ sid, key, rule: r, n: ev.length, what: r.type === 'any' ? `${ev.length} negativa på ${r.days} dagar` : `rättade sig inte ${ev.length} gånger på ${r.days} dagar`, bid: null });
      }
      void rn;
    });
    // bara det "högsta" förslaget per regeltyp och beteende behövs, men visa alla – de är olika steg
    return out;
  }
  function ladderAll() {
    if (!loaded) return [];
    const out = [];
    B().S.classes.forEach(k => k.students.forEach(s => out.push(...ladderFor(s.id))));
    return out;
  }
  function ladderRow(x) {
    const { esc } = B();
    const info = studentIndex().get(x.sid);
    return `<div class="ladder-row"><div><button class="linkbtn" data-elgo="${x.sid}"><b>${esc(info ? info.s.name : '?')}</b></button>${info ? ` <span class="small muted">${esc(info.k.name)}</span>` : ''} – ${esc(x.what)}
        <div class="small">→ <b>${esc(x.rule.suggestion)}</b>${planFor(x.sid, x.bid) ? ' <span class="muted">(eleven har en plan för detta)</span>' : ''}</div></div>
      <button class="btn small-btn" data-elladder="${x.sid}" data-key="${esc(x.key)}" data-text="${esc(x.what + ' → ' + x.rule.suggestion)}" title="Du har gjort det här – trappan börjar räkna om">✓ Gjort</button></div>`;
  }
  function renderLadder(body) {
    const { esc, S } = B();
    const all = ladderAll();
    const byClass = new Map();
    all.forEach(x => { const info = studentIndex().get(x.sid); const kn = info ? info.k.name : '?'; if (!byClass.has(kn)) byClass.set(kn, []); byClass.get(kn).push(x); });
    body.innerHTML = `<section class="card"><h2 class="h">📶 Trappan</h2>
      <p class="small muted">Förslag när något upprepas, enligt reglerna under ⚙️ Inställningar. Tryck <b>✓ Gjort</b> när du har gjort det – då räknar trappan bara händelser efter det. Gjort-markeringarna används också för att visa effekten på elevens sida.</p>
      ${all.length ? [...byClass.entries()].map(([kn, xs]) => `<h3 class="h3">${esc(kn)}</h3>${xs.map(ladderRow).join('')}`).join('') : '<p class="good-text">Inga förslag just nu.</p>'}
    </section>`;
    void S;
  }
  // Effekt: hur ofta det hände före och efter en plan eller en åtgärd från trappan
  // Före/efter för planer och steg i trappan
  function effectData(s) {
    const p = profile(s.id) || {};
    const items = [];
    Object.entries(p.planDates || {}).forEach(([bid, ts]) => { if ((p.plans || {})[bid]) items.push({ ts, label: `Plan: ${(behaviorOf(bid) || {}).label || '?'}`, bid, days: 14 }); });
    (p.ladderLog || []).forEach(l => { const bid = l.key.includes(':') ? l.key.split(':')[1] : null; const r = cfg().ladder.find(x => l.key.startsWith(x.id)); items.push({ ts: l.ts, label: `Trappan: ${l.text}`, bid: bid && behaviorOf(bid) ? bid : null, days: r ? r.days : 14 }); });
    const neg = entries.filter(e => e.kind === 'neg' && e.studentId === s.id);
    return items.sort((a, b) => b.ts.localeCompare(a.ts)).map(it => {
      const d0 = it.ts.slice(0, 10);
      const before = neg.filter(e => (!it.bid || e.behaviorId === it.bid) && e.date >= addDays(d0, -it.days) && e.ts <= it.ts).length;
      const passed = Math.min(it.days, Math.round((new Date(today() + 'T12:00') - new Date(d0 + 'T12:00')) / 864e5));
      const after = neg.filter(e => (!it.bid || e.behaviorId === it.bid) && e.ts > it.ts && e.date <= addDays(d0, it.days)).length;
      const trend = passed < 3 ? 'early' : after < before ? 'down' : after > before ? 'up' : 'same';
      return Object.assign({}, it, { d0, before, after, passed, trend });
    });
  }
  const TREND = { early: 'för tidigt att säga', down: '▼ färre', up: '▲ fler', same: '= lika' };
  function effectCard(s) {
    const { esc } = B();
    const items = effectData(s);
    if (!items.length) return '';
    const rows = items.slice(0, 8).map(it => {
      const trend = `<span class="${it.trend === 'down' ? 'good-text' : it.trend === 'up' ? 'bad-text' : 'muted'}">${TREND[it.trend]}</span>`;
      return `<div class="eff-row"><span>${esc(it.label)} <span class="small muted">(${esc(shortDay(it.d0))})</span></span><span class="small">${it.days} dagar före: <b>${it.before}</b> · efter${it.passed < it.days ? ` (hittills ${it.passed} d)` : ''}: <b>${it.after}</b> ${trend}</span></div>`;
    }).join('');
    return `<section class="card"><h3 class="h3">📈 Effekt</h3><p class="small muted">Hur ofta det hände före och efter att du lade in en plan eller gjorde något från trappan.</p>${rows}</section>`;
  }

  // ---------- Relation ----------
  function relNeeds(sid) {
    const p = profile(sid);
    const lvl = p && p.level;
    const since30 = addDays(today(), -29), since21 = addDays(today(), -20);
    const neg30 = entries.filter(e => e.studentId === sid && e.kind === 'neg' && e.date >= since30).length;
    const lastRel = entries.filter(e => e.studentId === sid && e.kind === 'rel').map(e => e.date).sort().pop();
    const out = [];
    if (lvl && lvl <= 2) out.push(`relationen bedömd som ${REL_LEVELS[lvl - 1][1].toLowerCase()}`);
    if (neg30 >= 3 && (!lastRel || lastRel < since21)) out.push(`${neg30} negativa senaste 30 dagarna och ingen relationsinsats på tre veckor`);
    else if (!lvl && neg30 >= 2) out.push(`${neg30} negativa senaste 30 dagarna – relationen är inte bedömd`);
    return out;
  }
  function relSuggestCount() {
    let n = 0;
    B().S.classes.forEach(k => k.students.forEach(s => { if (relNeeds(s.id).length) n++; }));
    return n;
  }
  function relationCard(s, k) {
    const { esc } = B();
    const p = profile(s.id) || {};
    const ins = entries.filter(e => e.studentId === s.id && e.kind === 'rel').sort((a, b) => b.ts.localeCompare(a.ts));
    const hist = entries.filter(e => e.studentId === s.id && e.kind === 'relrate').sort((a, b) => a.ts.localeCompare(b.ts));
    const needs = relNeeds(s.id);
    return `<section class="card rel-card"><div class="row between wrap"><h3 class="h3">🤝 Relation</h3>
        <div class="seg sm relseg">${REL_LEVELS.map(([v2, l]) => `<button class="${p.level === v2 ? 'on lv' + v2 : ''}" data-elrel="${s.id}" data-lv="${v2}">${l}</button>`).join('')}</div></div>
      <p class="small muted">Hur bedömer du relationen med ${esc(s.name)} just nu? ${p.levelDate ? `Senast bedömd ${esc(shortDay(p.levelDate))}.` : 'Inte bedömd ännu.'}${hist.length > 1 ? ` Tidigare: ${hist.slice(-5, -1).map(h => `${REL_LEVELS[h.level - 1][1].toLowerCase()} (${shortDay(h.date)})`).join(', ')}.` : ''}</p>
      ${needs.length ? `<div class="rel-sug">💡 <b>Förslag: bygg relation med ${esc(s.name)}</b> – ${needs.map(esc).join('; ')}.<div class="small">${actionsFor('', 'relation').slice(0, 3).map(a => '• ' + esc(a.text)).join('<br>')}</div></div>` : ''}
      <label class="field">Intressen och sånt att prata om <textarea data-elinterests="${s.id}" rows="2" placeholder="t.ex. spelar fotboll i …, gillar Minecraft, har en hund">${esc(p.interests || '')}</textarea></label>
      <div class="row gap"><input data-elrelinsin="${s.id}" class="grow" placeholder="Relationsinsats – t.ex. pratade om matchen på rasten"><button class="btn" data-elrelins="${s.id}">+ Spara insats</button></div>
      ${ins.length ? `<div class="small rel-ins">${ins.slice(0, 6).map(e => `<div>${esc(shortDay(e.date))}: ${esc(e.note)} <button class="xbtn" data-eldel="${e.id}" title="Ta bort">×</button></div>`).join('')}</div>` : ''}
    </section>`;
  }
  // Elevens planer per beteende
  function plansCard(s) {
    const { esc } = B();
    const p = profile(s.id) || {};
    const plans = Object.entries(p.plans || {}).filter(([, v]) => v);
    const negBeh = cfg().behaviors.filter(b => b.kind === 'neg' && !b.hidden);
    return `<section class="card"><h3 class="h3">📋 Planer för ${esc(s.name)}</h3>
      <p class="small muted">Vad du gör när ${esc(s.name)} visar ett visst beteende. Planen visas direkt när du antecknar just det beteendet för ${esc(s.name)}.</p>
      ${plans.map(([bid, txt]) => `<div class="plan-item"><div class="row between"><b class="small">${esc((behaviorOf(bid) || {}).label || '?')}</b><button class="btn small-btn ghost" data-elcopyplan data-label="${esc((behaviorOf(bid) || {}).label || '')}" title="Kopiera planen – t.ex. till fältet åtgärder i Obsidian">📋 Kopiera</button></div><textarea data-elplan="${s.id}" data-beh="${bid}" rows="2">${esc(txt)}</textarea></div>`).join('')}
      <div class="row gap"><select data-elplanbeh="${s.id}">${negBeh.filter(b => !(p.plans || {})[b.id]).map(b => `<option value="${b.id}">${esc(b.label)}</option>`).join('')}</select><button class="btn small-btn" data-elplanadd="${s.id}">+ Ny plan</button></div>
    </section>`;
  }
  function renderRelations(body) {
    const { esc, klass } = B();
    const k = klass(st.classId);
    if (!k) { body.innerHTML = '<section class="card"><p>Ingen klass.</p></section>'; return; }
    const since30 = addDays(today(), -29);
    const rows = k.students.map(s => {
      const p = profile(s.id) || {};
      const lastRel = entries.filter(e => e.studentId === s.id && e.kind === 'rel').map(e => e.date).sort().pop();
      const neg = entries.filter(e => e.studentId === s.id && e.kind === 'neg' && e.date >= since30).length;
      const pos = entries.filter(e => e.studentId === s.id && e.kind === 'pos' && e.date >= since30).length;
      return { s, p, lastRel, neg, pos, needs: relNeeds(s.id) };
    }).sort((a, b) => (b.needs.length - a.needs.length) || ((a.p.level || 9) - (b.p.level || 9)) || a.s.name.localeCompare(b.s.name, 'sv'));
    body.innerHTML = `<section class="card"><div class="row wrap gap">${classSelect()}</div>
      <p class="small muted">Bedöm relationen med varje elev (klicka). Appen föreslår att du bygger relation med elever där relationen är svag eller osäker, eller där det hänt flera negativa saker utan att du gjort någon relationsinsats på ett tag.</p></section>
    <section class="card"><div class="table-wrap"><table class="list-table rel-table"><thead><tr><th>Elev</th><th>Relation</th><th class="c">− 30 d</th><th class="c">+ 30 d</th><th>Senaste insats</th><th>Förslag</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><button class="linkbtn" data-elgo="${r.s.id}">${esc(r.s.name)}</button>${r.p.interests ? `<div class="small muted">${esc(r.p.interests.slice(0, 60))}${r.p.interests.length > 60 ? '…' : ''}</div>` : ''}</td>
        <td><div class="seg sm relseg">${REL_LEVELS.map(([v2, l]) => `<button class="${r.p.level === v2 ? 'on lv' + v2 : ''}" data-elrel="${r.s.id}" data-lv="${v2}" title="${l}">${l}</button>`).join('')}</div></td>
        <td class="c neg">${r.neg || ''}</td><td class="c pos">${r.pos || ''}</td>
        <td class="small">${r.lastRel ? esc(shortDay(r.lastRel)) : '<span class="muted">–</span>'}</td>
        <td class="small">${r.needs.length ? `<span class="tag warn-tag" title="${esc(r.needs.join('; '))}">🤝 Bygg relation</span>` : ''}</td></tr>`).join('')}
    </tbody></table></div></section>`;
  }

  // ---------- Händelser: utgå från vad som hänt, inte från eleven ----------
  const TIME_BUCKETS = [['00:00', '10:00', 'Före 10'], ['10:00', '12:00', '10–12'], ['12:00', '14:00', '12–14'], ['14:00', '24:00', 'Efter 14']];
  function renderEvents(body) {
    const { S, esc } = B();
    const idx = studentIndex();
    const from = periodStart();
    const inClass = e => !st.evClass || st.evClass === 'all' || e.classId === st.evClass;
    const list = filtered(entries).filter(e => e.date >= from && inClass(e));
    const len = st.period === 'all' ? 0 : Math.round((new Date(today() + 'T12:00') - new Date(from + 'T12:00')) / 864e5) + 1;
    const prevFrom = len ? addDays(from, -len) : null;
    const prev = len ? filtered(entries).filter(e => e.date >= prevFrom && e.date < from && inClass(e)) : [];
    const keyOf = e => e.behaviorId || 'lbl:' + labelOf(e);
    const groups = new Map();
    list.forEach(e => { const k2 = keyOf(e); if (!groups.has(k2)) groups.set(k2, { key: k2, label: labelOf(e), kind: e.kind, behaviorId: e.behaviorId, items: [] }); groups.get(k2).items.push(e); });
    const prevCount = k2 => prev.filter(e => keyOf(e) === k2).length;
    const G = [...groups.values()].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'neg' ? -1 : 1) || b.items.length - a.items.length);
    if (st.evBeh && !groups.has(st.evBeh)) st.evBeh = null;
    const sel = st.evBeh ? groups.get(st.evBeh) : null;
    const bars = (pairs, cls) => { const max = Math.max(1, ...pairs.map(x => x[1])); return pairs.map(([l, n]) => `<div class="bar-row"><span>${esc(l)}</span><span class="bar ${cls || ''}" style="--w:${Math.round(100 * n / max)}%"></span><b>${n}</b></div>`).join(''); };
    const countBy = (items, fn) => { const m = new Map(); items.forEach(e => [].concat(fn(e)).forEach(k2 => { if (k2) m.set(k2, (m.get(k2) || 0) + 1); })); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
    const ctxTop = countBy(list.filter(e => e.kind === 'neg'), e => (e.context || []).map(ctxLabel)).slice(0, 5);
    let detail = '';
    if (sel) {
      const it = sel.items;
      const wd = [0, 1, 2, 3, 4].map(i => [WD[i], it.filter(e => wdIdx(e.date) === i).length]);
      const tb = TIME_BUCKETS.map(([a, b, l]) => [l, it.filter(e => hm(e.ts) >= a && hm(e.ts) < b).length]);
      const ctx = countBy(it, e => (e.context || []).map(ctxLabel));
      const noCtx = it.filter(e => !(e.context || []).length).length;
      const resp = RESPONSES.filter(r => r[0]).map(([v2, l]) => [l, it.filter(e => e.response === v2).length]);
      const subj = countBy(it, e => e.subject || '–');
      const cls = countBy(it, e => (B().klass(e.classId) || {}).name || '?');
      const stud = countBy(it, e => (idx.get(e.studentId) ? idx.get(e.studentId).s.name : '?'));
      const acts = countBy(it, e => e.action || '');
      const bank = sel.behaviorId ? ACTION_TYPES.map(([type, title, help]) => {
        const own = cfg().actions.filter(a => a.type === type && a.behaviorId === sel.behaviorId);
        const gen = cfg().actions.filter(a => a.type === type && !a.behaviorId);
        return `<div class="bank-col"><b>${title}</b><div class="small muted">${help}</div>
          ${own.map(a => `<div class="bank-item">${esc(a.text)} <button class="xbtn" data-elactdel="${a.id}" title="Ta bort">×</button></div>`).join('')}
          ${gen.length ? `<details class="small"><summary class="muted">Allmänna (${gen.length})</summary>${gen.map(a => `<div class="bank-item gen">${esc(a.text)}</div>`).join('')}</details>` : ''}
          <div class="row gap"><input class="grow" data-elactnew="${type}" placeholder="Ny åtgärd …"><button class="btn small-btn" data-elactadd="${type}" data-beh="${sel.behaviorId}">+</button></div></div>`;
      }).join('') : '';
      detail = `<section class="card ev-detail"><div class="row between wrap"><h2 class="h"><span class="ee-kind ${sel.kind}">${sel.kind === 'pos' ? '＋' : '－'}</span> ${esc(sel.label)}</h2><button class="btn ghost" data-elevbeh="">Stäng</button></div>
        <div class="el-stats"><div class="el-stat ${sel.kind}"><b>${it.length}</b><span>gånger under perioden</span></div>
          ${len ? `<div class="el-stat"><b>${prevCount(sel.key)}</b><span>perioden innan</span></div>` : ''}
          <div class="el-stat"><b>${stud.length}</b><span>${stud.length === 1 ? 'elev' : 'olika elever'}</span></div></div>
        <div class="el-cols">
          <div><h3 class="h3">Vad hände precis innan?</h3>${ctx.length ? bars(ctx) : '<p class="muted small">Ingen situation antecknad ännu.</p>'}${noCtx && ctx.length ? `<p class="small muted">${noCtx} utan situation.</p>` : ''}
            <h3 class="h3">Veckodag</h3>${bars(wd)}
            <h3 class="h3">Tid på dagen</h3>${bars(tb)}</div>
          <div>${sel.kind === 'neg' ? `<h3 class="h3">Vid tillsägelse</h3>${bars(resp)}` : ''}
            <h3 class="h3">Ämne</h3>${bars(subj)}
            ${cls.length > 1 ? `<h3 class="h3">Klass</h3>${bars(cls)}` : ''}
            ${acts.length ? `<h3 class="h3">Åtgärder du använt</h3>${bars(acts.slice(0, 6))}` : ''}</div>
        </div>
        <details class="add-box"><summary>Vilka elever (${stud.length})</summary><div class="chips">${stud.map(([n2, c]) => `<span class="chip sm">${esc(n2)} <b>${c}</b></span>`).join('')}</div></details>
        <details class="add-box"><summary>Alla tillfällen (${it.length})</summary><div class="elog-list">${it.slice().sort((a, b) => b.ts.localeCompare(a.ts)).map(e => entryHTML(e, { idx, showClass: true })).join('')}</div></details>
        ${sel.behaviorId ? `<h3 class="h3">Åtgärdsbank för "${esc(sel.label)}"</h3><div class="bank">${bank}</div>` : ''}
      </section>`;
    }
    body.innerHTML = `<section class="card">
      <div class="row wrap gap"><label class="field">Klass <select data-elevclass><option value="all">Alla klasser</option>${S.classes.map(k => `<option value="${k.id}" ${st.evClass === k.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label></div>
      ${filterBar(true)}
      ${ctxTop.length ? `<div class="ctx-top small"><b>Negativa händelser sker oftast vid:</b> ${ctxTop.map(([l, n]) => `<span class="chip sm">${esc(l)} <b>${n}</b></span>`).join(' ')}
        ${(() => { const tips = cfg().actions.filter(a => a.type === 'forebygg' && !a.behaviorId).slice(0, 2); return tips.length ? `<div class="muted">🧭 Förebygga: ${tips.map(a => esc(a.text)).join(' · ')}</div>` : ''; })()}</div>` : ''}
      <p class="small muted">Utgå från vad som har hänt. Klicka på en händelse för att se när och i vilka situationer den brukar uppstå – och åtgärder för att hantera och förebygga den.</p>
      ${G.length ? `<div class="ev-list">${G.map(g => { const pc = prevCount(g.key); const diff = g.items.length - pc; const nStud = new Set(g.items.map(e => e.studentId)).size; const topCtx = countBy(g.items, e => (e.context || []).map(ctxLabel))[0];
        return `<button class="ev-row ${g.kind} ${st.evBeh === g.key ? 'sel' : ''}" data-elevbeh="${esc(g.key)}"><span class="ee-kind">${g.kind === 'pos' ? '＋' : '－'}</span><b>${esc(g.label)}</b><span class="ev-n">${g.items.length}</span>
          ${len ? `<span class="small ${diff > 0 ? (g.kind === 'neg' ? 'bad-text' : 'good-text') : diff < 0 ? (g.kind === 'neg' ? 'good-text' : 'bad-text') : 'muted'}">${diff > 0 ? '▲ ' + diff : diff < 0 ? '▼ ' + (-diff) : '='} mot perioden innan</span>` : ''}
          <span class="small muted">${nStud} ${nStud === 1 ? 'elev' : 'elever'}${topCtx ? ' · oftast vid ' + esc(topCtx[0].toLowerCase()) : ''}</span></button>`; }).join('')}</div>` : '<p class="muted">Inga händelser under perioden.</p>'}
    </section>${detail}`;
  }

  // ---------- Veckoschema ----------
  // L.schedule: [{ id, wd: 0–4 (mån–fre), start: 'HH:MM', end: 'HH:MM', classId, subject, weeks: 'all'|'even'|'odd', placementId: ''|id|'none' }]
  const sched = () => { const L = cfg(); if (!Array.isArray(L.schedule)) L.schedule = []; return L.schedule; };
  const toMin = x => { const [h, m] = String(x || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const weekOk = (l, iso) => !l.weeks || l.weeks === 'all' || ((isoWeek(iso) % 2 === 0) === (l.weeks === 'even'));
  function lessonsOn(iso, classId) {
    const wd = wdIdx(iso);
    return sched().filter(l => l.wd === wd && l.start && weekOk(l, iso) && (!classId || l.classId === classId)).sort((a, b) => toMin(a.start) - toMin(b.start));
  }
  const inLesson = (l, t, before = 10, after = 10) => t >= toMin(l.start) - before && t <= toMin(l.end || l.start) + after;
  // Lektionen då något hände: pågående vid tidpunkten, annars dagens senaste som redan har börjat, annars dagens första
  function lessonFor(classId, iso, hhmm) {
    const ls = lessonsOn(iso, classId);
    if (!ls.length) return null;
    const t = toMin(hhmm);
    return ls.find(l => inLesson(l, t)) || ls.filter(l => toMin(l.start) <= t).pop() || ls[0];
  }
  function nowLesson() {
    const now = new Date(), t = now.getHours() * 60 + now.getMinutes();
    return lessonsOn(isoOf(now)).find(l => inLesson(l, t, 10, 5)) || null;
  }
  const lessonLabel = l => `${l.start}${l.end ? '–' + l.end : ''}${l.subject ? ' ' + l.subject : ''}`;
  const lessonSnap = l => ({ id: l.id, start: l.start, end: l.end || '', subject: l.subject || '' });
  // Välj den pågående lektionens klass (och placering) när man kommer till Lektion – en gång per lektion
  function autoSelectLesson() {
    const nl = nowLesson();
    if (!nl || !B().S.classes.some(k => k.id === nl.classId)) return null;
    const key = nl.id + '|' + today();
    if (st.autoKey !== key) {
      st.autoKey = key; st.classId = nl.classId; st.studentId = null;
      if (nl.subject && cfg().subjects.includes(nl.subject)) st.subject = nl.subject;
      st.placeOverride = nl.placementId ? { classId: nl.classId, id: nl.placementId } : null;
    }
    return nl;
  }
  const WEEKS = [['all', 'Varje vecka'], ['even', 'Jämna veckor'], ['odd', 'Udda veckor']];
  function renderSchedule(body) {
    const { S, esc } = B();
    const L = cfg();
    const list = sched();
    const nl = nowLesson();
    const plOpts = classId => placementFor(classId, true).opts;
    const row = l => `<div class="sch-row" data-schrow="${l.id}">
        <input type="time" value="${esc(l.start || '')}" data-sch="${l.id}|start" title="Börjar">
        <span>–</span>
        <input type="time" value="${esc(l.end || '')}" data-sch="${l.id}|end" title="Slutar">
        <select data-sch="${l.id}|classId">${S.classes.map(k => `<option value="${k.id}" ${k.id === l.classId ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>
        <select data-sch="${l.id}|subject">${L.subjects.map(x => `<option ${x === l.subject ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
        <select data-sch="${l.id}|weeks">${WEEKS.map(([v2, t2]) => `<option value="${v2}" ${(l.weeks || 'all') === v2 ? 'selected' : ''}>${t2}</option>`).join('')}</select>
        <select data-sch="${l.id}|placementId" title="Vilken placering som visas under lektionen"><option value="">Klassens rådande placering</option>${plOpts(l.classId).map(o => `<option value="${o.id}" ${l.placementId === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}<option value="none" ${l.placementId === 'none' ? 'selected' : ''}>Ingen karta</option></select>
        <button class="linkbtn bad-text" data-schdel="${l.id}" title="Ta bort lektionen">✕</button>
      </div>`;
    body.innerHTML = `<section class="card">
      <h2 class="h">🗓 Veckoschema</h2>
      <p class="small muted">Lägg in dina lektioner. Då väljs klassen, ämnet och placeringen automatiskt när du öppnar <b>✏️ Lektion</b> under en pågående lektion, och varje händelse kopplas till rätt lektion – även om du skriver in den senare samma dag eller en annan dag.</p>
      ${nl ? `<p class="now-lesson small">🟢 Pågår nu: <b>${esc((B().klass(nl.classId) || {}).name || '?')}</b> ${esc(lessonLabel(nl))}</p>` : ''}
      ${S.classes.length ? '' : '<p class="warn-text">Lägg till en klass först.</p>'}
      <div class="sch-week">${WD.slice(0, 5).map((d, i) => `<div class="sch-day"><h3 class="h3">${d}</h3>
        ${list.filter(l => l.wd === i).sort((a, b) => toMin(a.start) - toMin(b.start)).map(row).join('') || '<p class="muted small">Inga lektioner.</p>'}
        <button class="btn small-btn" data-schadd="${i}" ${S.classes.length ? '' : 'disabled'}>+ Lektion</button></div>`).join('')}</div>
    </section>
    <section class="card">
      <h3 class="h3">Rådande placering per klass</h3>
      <p class="small muted">Den placering som gäller just nu – den visas under lektionen om inte lektionen i schemat har en egen. Samma val som <i>Placering</i> under ✏️ Lektion.</p>
      <div class="sch-place">${S.classes.map(k => { const { p, opts } = placementFor(k.id, true); return `<label class="field">${esc(k.name)} <select data-schplace="${k.id}">${opts.map(o => `<option value="${o.id}" ${p && p.id === o.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}<option value="none" ${!p ? 'selected' : ''}>Ingen karta</option></select></label>`; }).join('')}</div>
    </section>`;
  }

  // ---------- Händelser i grupprum ----------
  function renderGr(body) {
    const { S, esc } = B();
    const idx = studentIndex();
    const from = periodStart();
    const inClass = e => !st.disClass || st.disClass === 'all' || e.classId === st.disClass;
    const list = entries.filter(e => isEvent(e) && isGr(e) && e.date >= from && inClass(e)).sort((a, b) => b.ts.localeCompare(a.ts));
    const nm = id => (idx.get(id) ? idx.get(id).s : null);
    const clsName = id => ((B().klass(id) || {}).name || '?');
    const per = new Map();
    list.forEach(e => { const o = per.get(e.studentId) || { neg: 0, pos: 0, last: '', classId: e.classId, beh: new Map() }; if (e.kind === 'neg') { o.neg++; const l = labelOf(e); o.beh.set(l, (o.beh.get(l) || 0) + 1); } else o.pos++; if (e.date > o.last) o.last = e.date; per.set(e.studentId, o); });
    const rows = [...per.entries()].sort((a, b) => b[1].neg - a[1].neg || b[1].last.localeCompare(a[1].last));
    body.innerHTML = `<section class="card">
      <h2 class="h">🏠 Händelser i grupprum</h2>
      <p class="small muted">Allt som är antecknat med sammanhanget <i>Arbete i grupprum</i>. Sitter eleven i grupprum enligt dagens tillfälle i grupprumsplanen är sammanhanget förvalt när du antecknar. I grupprumsdelen kan du markera <b>⛔ Inte i grupprum just nu</b> för elever som har missbrukat sin tid där.</p>
      <div class="row wrap gap">
        <label class="field">Klass <select data-eldisclass><option value="all">Alla klasser</option>${S.classes.map(k => `<option value="${k.id}" ${st.disClass === k.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>
        <label class="field">Period <select data-elperiod>${PERIODS.map(([v2, l]) => `<option value="${v2}" ${st.period === v2 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="el-stats">
        <div class="el-stat neg"><b>${list.filter(e => e.kind === 'neg').length}</b><span>negativa i grupprum</span></div>
        <div class="el-stat pos"><b>${list.filter(e => e.kind === 'pos').length}</b><span>positiva i grupprum</span></div>
        <div class="el-stat"><b>${per.size}</b><span>elever</span></div>
      </div>
      ${rows.length ? `<table class="gr-ev"><thead><tr><th>Elev</th><th>Klass</th><th>Negativa</th><th>Positiva</th><th>Vad</th><th>Senast</th><th></th></tr></thead><tbody>${rows.map(([sid, o]) => { const s = nm(sid); return `<tr><td>${s ? esc(s.name) : '(borttagen)'}${s && s.grBan ? ' <span title="Inte i grupprum just nu">⛔</span>' : ''}</td><td>${esc(clsName(o.classId))}</td><td><b>${o.neg}</b></td><td>${o.pos}</td><td class="small">${esc([...o.beh.entries()].sort((a, b) => b[1] - a[1]).map(([l, n]) => n > 1 ? `${l} (${n})` : l).join(', '))}</td><td class="small">${esc(o.last)}</td><td>${s ? `<button class="btn small-btn" data-elgrban="${sid}">${s.grBan ? 'Får sitta i grupprum igen' : '⛔ Inte i grupprum'}</button>` : ''}</td></tr>`; }).join('')}</tbody></table>
      <h3 class="h3">Alla tillfällen (${list.length})</h3>
      <div class="elog-list">${list.map(e => entryHTML(e, { idx, showClass: true })).join('')}</div>` : '<p class="muted">Inga händelser i grupprum under perioden.</p>'}
    </section>`;
  }

  // ---------- Avvisningar ----------
  function renderDismiss(body) {
    const { S, esc } = B();
    const idx = studentIndex();
    const from = periodStart();
    const all = entries.filter(e => isEvent(e) && isDis(e) && (st.subj === 'all' || e.subject === st.subj));
    const inClass = e => !st.disClass || st.disClass === 'all' || e.classId === st.disClass;
    const inStud = e => !st.disStud || e.studentId === st.disStud;
    const list = all.filter(e => e.date >= from && inClass(e) && inStud(e)).sort((a, b) => b.ts.localeCompare(a.ts));
    const nm = id => (idx.get(id) ? idx.get(id).s.name : '(borttagen elev)');
    const clsName = id => ((B().klass(id) || {}).name || '?');
    const bars = pairs => { const max = Math.max(1, ...pairs.map(x => x[1])); return pairs.length ? pairs.map(([l, n]) => `<div class="bar-row"><span>${esc(l)}</span><span class="bar neg" style="--w:${Math.round(100 * n / max)}%"></span><b>${n}</b></div>`).join('') : '<p class="muted small">–</p>'; };
    const countBy = (items, fn) => { const m = new Map(); items.forEach(e => [].concat(fn(e)).forEach(k2 => { if (k2) m.set(k2, (m.get(k2) || 0) + 1); })); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
    const allClasses = !st.disClass || st.disClass === 'all';
    const studs = new Set(list.map(e => e.studentId));
    const rest = list.filter(e => e.dismiss.len !== 'min').length;
    const withOut = list.filter(e => e.dismiss.outcome);
    const okN = withOut.filter(e => e.dismiss.outcome === 'ok').length;
    const open = list.filter(e => !e.dismiss.outcome).length;
    const weeks = [];
    for (let i = 7; i >= 0; i--) { const mon = addDays(mondayOf(today()), -7 * i); weeks.push({ mon, w: isoWeek(mon), n: 0 }); }
    all.filter(e => inClass(e) && inStud(e)).forEach(e => { const w = weeks.find(x => e.date >= x.mon && e.date < addDays(x.mon, 7)); if (w) w.n++; });
    const maxW = Math.max(1, ...weeks.map(w => w.n));
    const studOpts = [...new Set(all.filter(inClass).map(e => e.studentId))].map(id => [id, nm(id)]).sort((a, b) => a[1].localeCompare(b[1], 'sv'));
    const lenLbl = e => e.dismiss.len === 'min' ? (e.dismiss.min ? (e.dismiss.min <= 5 ? 'Upp till 5 min' : e.dismiss.min <= 15 ? '6–15 min' : 'Mer än 15 min') : 'En stund') : 'Resten av lektionen';
    body.innerHTML = `<section class="card">
      <h2 class="h">🚪 Avvisningar</h2>
      <p class="small muted">Händelser där eleven avvisades från lektionen. Bocka i <i>🚪 Eleven avvisades från lektionen</i> när du antecknar en negativ händelse. <i>Hur gick det?</i> kan du fylla i efteråt genom att ändra händelsen (✎).</p>
      <div class="row wrap gap">
        <label class="field">Klass <select data-eldisclass><option value="all">Alla klasser</option>${S.classes.map(k => `<option value="${k.id}" ${st.disClass === k.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>
        <label class="field">Elev <select data-eldisstud><option value="">Alla elever</option>${studOpts.map(([id, n2]) => `<option value="${id}" ${st.disStud === id ? 'selected' : ''}>${esc(n2)}</option>`).join('')}</select></label>
        <label class="field">Period <select data-elperiod>${PERIODS.map(([v2, l]) => `<option value="${v2}" ${st.period === v2 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field">Ämne <select data-elsubj><option value="all">Alla ämnen</option>${cfg().subjects.map(x => `<option ${st.subj === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      </div>
      <div class="el-stats">
        <div class="el-stat neg"><b>${list.length}</b><span>${list.length === 1 ? 'avvisning' : 'avvisningar'}</span></div>
        <div class="el-stat"><b>${studs.size}</b><span>${studs.size === 1 ? 'elev' : 'olika elever'}</span></div>
        <div class="el-stat"><b>${rest}</b><span>resten av lektionen</span></div>
        <div class="el-stat"><b>${withOut.length ? Math.round(100 * okN / withOut.length) + ' %' : '–'}</b><span>kom tillbaka och det fungerade</span></div>
        ${open ? `<div class="el-stat"><b>${open}</b><span>utan ifyllt resultat</span></div>` : ''}
      </div>
      ${list.length ? `<div class="el-cols">
        <div>${st.disStud ? '' : `<h3 class="h3">Elever</h3>${bars(countBy(list, e => nm(e.studentId) + (allClasses ? ' (' + clsName(e.classId) + ')' : '')).slice(0, 12))}`}
          ${allClasses ? `<h3 class="h3">Klass</h3>${bars(countBy(list, e => clsName(e.classId)))}` : ''}
          <h3 class="h3">Varför</h3>${bars(countBy(list, e => labelOf(e)))}
          <h3 class="h3">Situation</h3>${bars(countBy(list, e => (e.context || []).map(ctxLabel)))}
          <h3 class="h3">Tillsägelse innan</h3>${bars(countBy(list, e => e.response ? RESP_LABEL[e.response] : 'Ingen tillsägelse antecknad'))}</div>
        <div><h3 class="h3">Hur gick det</h3>${bars(countBy(list, e => lblOf(DIS_OUT, e.dismiss.outcome || '')))}
          <h3 class="h3">Hur länge</h3>${bars(countBy(list, lenLbl))}
          <h3 class="h3">Vart</h3>${bars(countBy(list, e => e.dismiss.where ? lblOf(DIS_WHERE, e.dismiss.where) : 'Inte angivet'))}
          <h3 class="h3">Veckodag</h3>${bars([0, 1, 2, 3, 4].map(i => [WD[i], list.filter(e => wdIdx(e.date) === i).length]))}
          <h3 class="h3">Tid på dagen</h3>${bars(TIME_BUCKETS.map(([a, b2, l]) => [l, list.filter(e => hm(e.ts) >= a && hm(e.ts) < b2).length]))}
          <h3 class="h3">Vem har fått veta</h3>${bars(DIS_INF.map(([v2, l]) => [l, list.filter(e => (e.dismiss.informed || []).includes(v2)).length]).filter(x => x[1]))}</div>
      </div>
      <h3 class="h3">Vecka för vecka</h3>
      <div class="week-bars">${weeks.map(w => `<div class="wb"><div class="wb-col" title="v. ${w.w}: ${w.n}"><span class="wb-neg" style="height:${Math.round(70 * w.n / maxW)}px"></span></div><span class="small">v.${w.w}</span><b class="small">${w.n || ''}</b></div>`).join('')}</div>
      <h3 class="h3">Alla tillfällen (${list.length})</h3>
      <div class="elog-list">${list.map(e => entryHTML(e, { idx, showClass: true })).join('')}</div>` : '<p class="muted">Inga avvisningar under perioden.</p>'}
    </section>`;
  }

  // ---------- Händelser ----------
  function onClick(e) {
    const t = e.target;
    const { toast } = B();
    if (window.Obsidian && t.closest('[data-obs], [data-obsunlink], [data-obsrename], [data-obsadd], [data-obsimport], [data-obsunskip], [data-obsrenameall], [data-obsincl], [data-obsrestore]')) { window.Obsidian.onClick(e); return true; }
    const cp = t.closest('[data-elcopyplan]');
    if (cp) { const ta = cp.closest('.plan-item').querySelector('textarea'); const txt = `${cp.dataset.label}: ${ta.value}`; (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Planen är kopierad – klistra in den i Obsidian.'), () => toast('Kunde inte kopiera.')); return true; }
    const vb = t.closest('[data-elview]'); if (vb) { st.view = vb.dataset.elview; B().render(); return true; }
    const gb = t.closest('[data-elgrban]'); if (gb) { const i2 = studentIndex().get(gb.dataset.elgrban); if (i2 && window.Grupprum && window.Grupprum.setBan) window.Grupprum.setBan(i2.k.id, i2.s.id, !i2.s.grBan); B().render(); return true; }
    const sa = t.closest('[data-schadd]');
    if (sa) {
      const wd = +sa.dataset.schadd, same = sched().filter(l => l.wd === wd).sort((a, b) => toMin(a.start) - toMin(b.start)), prev = same[same.length - 1];
      const start = prev && prev.end ? prev.end : '08:20', e2 = toMin(start) + 60;
      const k0 = B().klass(st.classId) || B().S.classes[0];
      sched().push({ id: B().uid(), wd, start, end: String(Math.floor(e2 / 60) % 24).padStart(2, '0') + ':' + String(e2 % 60).padStart(2, '0'), classId: k0 ? k0.id : '', subject: (k0 && cfg().classSubject[k0.id]) || cfg().subjects[0] || '', weeks: 'all', placementId: '' });
      B().save(); B().render(); return true;
    }
    const sdl = t.closest('[data-schdel]'); if (sdl) { cfg().schedule = sched().filter(l => l.id !== sdl.dataset.schdel); B().save(); B().render(); return true; }
    const dg = t.closest('[data-eldisgo]'); if (dg) { const i2 = studentIndex().get(dg.dataset.eldisgo); st.view = 'avvisning'; st.disStud = dg.dataset.eldisgo; st.disClass = i2 ? i2.k.id : 'all'; B().render(); return true; }
    const dc = t.closest('[data-eldisclassgo]'); if (dc) { st.view = 'avvisning'; st.disClass = dc.dataset.eldisclassgo; st.disStud = ''; B().render(); return true; }
    if (t.closest('[data-elfollow]')) { st.view = 'klass'; st.onlyFollow = true; st.period = 'all'; B().render(); return true; }
    const lg = t.closest('[data-ellog]'); if (lg) { openEntry(lg.dataset.ellog, null, lg.dataset.kind); return true; }
    const mt = t.closest('[data-elmeeting]'); if (mt) { openMeeting(mt.dataset.elmeeting); return true; }
    const ao = t.closest('[data-elattnoff]'); if (ao) { st.attnHidden = st.attnHidden || {}; st.attnHidden[ao.dataset.elattnoff] = true; B().render(); return true; }
    const ed = t.closest('[data-eledit]'); if (ed) { openEntry(null, ed.dataset.eledit); return true; }
    const dl = t.closest('[data-eldel]');
    if (dl) { if (confirm('Ta bort anteckningen?')) { remove(dl.dataset.eldel); B().render(); toast('Anteckningen är borttagen.'); } return true; }
    const fd = t.closest('[data-elfdone]');
    if (fd) { const x = entries.find(y => y.id === fd.dataset.elfdone); x.followDone = !x.followDone; put(x); B().render(); return true; }
    const evb = t.closest('[data-elevbeh]'); if (evb) { st.evBeh = evb.dataset.elevbeh || null; B().render(); if (st.evBeh) setTimeout(() => { const d2 = $('.ev-detail'); if (d2) d2.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); return true; }
    const rl = t.closest('[data-elrel]');
    if (rl) {
      const sid = rl.dataset.elrel, lv = +rl.dataset.lv;
      saveProfile(sid, { level: lv, levelDate: today() });
      put({ id: B().uid(), kind: 'relrate', studentId: sid, level: lv, date: today(), ts: new Date().toISOString().slice(0, 16), created: new Date().toISOString() });
      B().render(); return true;
    }
    const ri = t.closest('[data-elrelins]');
    if (ri) {
      const v = ((document.querySelector(`[data-elrelinsin="${ri.dataset.elrelins}"]`) || {}).value || '').trim();
      if (!v) { toast('Skriv vad du gjorde.'); return true; }
      const info = studentIndex().get(ri.dataset.elrelins);
      const now = new Date();
      put({ id: B().uid(), kind: 'rel', studentId: ri.dataset.elrelins, classId: info ? info.k.id : '', note: v, date: isoOf(now), ts: isoOf(now) + 'T' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'), created: now.toISOString() });
      toast('Relationsinsatsen är sparad.'); B().render(); return true;
    }
    const ld = t.closest('[data-elladder]');
    if (ld) {
      const [sid, key, text] = [ld.dataset.elladder, ld.dataset.key, ld.dataset.text];
      const p0 = profile(sid) || {};
      saveProfile(sid, { ladderDone: Object.assign({}, p0.ladderDone, { [key]: nowTs() }), ladderLog: [...(p0.ladderLog || []), { key, ts: nowTs(), text }] });
      toast('Markerat som gjort. Trappan börjar räkna om från nu.'); B().render(); return true;
    }
    const ap = t.closest('[data-elapart]');
    if (ap) {
      const [a, b2] = ap.dataset.elapart.split('|').map(id => studentIndex().get(id));
      if (a && b2) { a.s.avoid = [...new Set([...(a.s.avoid || []), b2.s.id])]; b2.s.avoid = [...new Set([...(b2.s.avoid || []), a.s.id])]; B().save(); toast(`${a.s.name} och ${b2.s.name} ska inte sitta med varandra – det gäller nästa bänkplacering.`); B().render(); }
      return true;
    }
    if (t.closest('[data-elladdadd]')) { cfg().ladder.push({ id: B().uid(), type: 'same', count: 3, days: 14, suggestion: 'Nytt förslag' }); B().save(); B().render(); return true; }
    const lrd = t.closest('[data-elladdel]'); if (lrd) { const L = cfg(); L.ladder = L.ladder.filter(r => r.id !== lrd.dataset.elladdel); B().save(); B().render(); return true; }
    const pa = t.closest('[data-elplanadd]');
    if (pa) { const bid = (document.querySelector(`[data-elplanbeh="${pa.dataset.elplanadd}"]`) || {}).value; if (!bid) return true; const p0 = profile(pa.dataset.elplanadd) || {}; saveProfile(pa.dataset.elplanadd, { plans: Object.assign({}, p0.plans, { [bid]: '1. ' }), planDates: Object.assign({}, p0.planDates, { [bid]: nowTs() }) }); B().render(); return true; }
    const aa = t.closest('[data-elactadd]');
    if (aa) { const inp = aa.parentElement.querySelector('[data-elactnew]'); const v = (inp.value || '').trim(); if (!v) return true; cfg().actions.push({ id: B().uid(), behaviorId: aa.dataset.beh, type: aa.dataset.elactadd, text: v }); B().save(); B().render(); return true; }
    const ad = t.closest('[data-elactdel]'); if (ad) { const L = cfg(); L.actions = L.actions.filter(a => a.id !== ad.dataset.elactdel); B().save(); B().render(); return true; }
    const go = t.closest('[data-elgo]'); if (go) { const x = studentIndex().get(go.dataset.elgo); st.studentId = go.dataset.elgo; st.elevClass = x ? x.k.id : 'all'; st.view = 'elev'; B().render(); window.scrollTo(0, 0); return true; }
    const wk = t.closest('[data-elweek]'); if (wk) { const n = +wk.dataset.elweek; st.weekOff = n === 0 ? 0 : st.weekOff + n * (st.nWeeks || 1); st.day = null; B().render(); return true; }
    const nw = t.closest('[data-elnweeks]'); if (nw) { const n = +nw.dataset.elnweeks; if (n > 1 && (st.nWeeks || 1) === 1) st.weekOff -= n - 1; st.nWeeks = n; B().render(); return true; }
    const dy = t.closest('[data-elday]'); if (dy) { st.day = st.day === dy.dataset.elday ? null : dy.dataset.elday; B().render(); return true; }
    const ba = t.closest('[data-elbehadd]'); if (ba) { cfg().behaviors.push({ id: B().uid(), kind: ba.dataset.elbehadd, label: 'Nytt beteende', subject: '' }); B().save(); B().render(); return true; }
    if (t.closest('[data-elctxadd]')) { cfg().contexts.push({ id: B().uid(), label: 'Ny situation' }); B().save(); B().render(); return true; }
    const ch = t.closest('[data-elctxhide]'); if (ch) { const c = cfg().contexts.find(x => x.id === ch.dataset.elctxhide); c.hidden = !c.hidden; B().save(); B().render(); return true; }
    const bh = t.closest('[data-elbehhide]'); if (bh) { const b = behaviorOf(bh.dataset.elbehhide); b.hidden = !b.hidden; B().save(); B().render(); return true; }
    if (t.closest('[data-elsubjadd]')) { const v = ($('#el-newsubj').value || '').trim(); const L = cfg(); if (v && !L.subjects.includes(v)) { L.subjects.push(v); B().save(); B().render(); } return true; }
    const sd = t.closest('[data-elsubjdel]');
    if (sd) { const L = cfg(); if (L.subjects.length > 1 && confirm(`Ta bort ämnet ${sd.dataset.elsubjdel}? Gamla anteckningar behåller sitt ämne.`)) { L.subjects = L.subjects.filter(s => s !== sd.dataset.elsubjdel); L.behaviors.forEach(b => { if (b.subject === sd.dataset.elsubjdel) b.subject = ''; }); B().save(); B().render(); } return true; }
    if (t.closest('[data-elexport]')) { exportBackup(); return true; }
    return false;
  }
  function onChange(e) {
    const t = e.target;
    if (window.Obsidian && window.Obsidian.onChange(e)) return true;
    const L = cfg();
    if (t.matches('[data-eldisclass]')) { st.disClass = t.value; st.disStud = ''; B().render(); return true; }
    if (t.matches('[data-eldisstud]')) { st.disStud = t.value; B().render(); return true; }
    if (t.matches('[data-elclass]')) { st.classId = t.value; st.subject = L.classSubject[t.value] || st.subject; st.studentId = null; B().render(); return true; }
    if (t.matches('[data-elsubject]')) { st.subject = t.value; L.classSubject[st.classId] = t.value; B().save(); B().render(); return true; }
    if (t.matches('[data-elsource]')) { L.classSource[st.classId] = t.value; st.placeOverride = null; B().save(); B().render(); return true; }
    if (t.matches('[data-schplace]')) { L.classSource[t.dataset.schplace] = t.value; B().save(); B().render(); return true; }
    if (t.matches('[data-sch]')) {
      const [id, f] = t.dataset.sch.split('|'); const l = sched().find(x => x.id === id);
      if (l) { l[f] = t.value; if (f === 'classId') { l.placementId = ''; if (L.classSubject[t.value]) l.subject = L.classSubject[t.value]; } if (f === 'start' && (!l.end || toMin(l.end) <= toMin(l.start))) { const e2 = toMin(l.start) + 60; l.end = String(Math.floor(e2 / 60) % 24).padStart(2, '0') + ':' + String(e2 % 60).padStart(2, '0'); } B().save(); B().render(); }
      return true;
    }
    if (t.matches('[data-elstudent]')) { st.studentId = t.value || null; B().render(); return true; }
    if (t.matches('[data-elevelclass]')) { st.elevClass = t.value; st.studentId = null; B().render(); return true; }
    if (t.matches('[data-elklass]')) { st.klassSel = t.value; B().render(); return true; }
    if (t.matches('[data-elperiod]')) { st.period = t.value; B().render(); return true; }
    if (t.matches('[data-elkind]')) { st.kind = t.value; B().render(); return true; }
    if (t.matches('[data-elsubj]')) { st.subj = t.value; B().render(); return true; }
    if (t.matches('[data-elonlyfollow]')) { st.onlyFollow = t.checked; B().render(); return true; }
    if (t.matches('[data-elbehlabel]')) { const b = behaviorOf(t.dataset.elbehlabel); if (t.value.trim()) b.label = t.value.trim(); B().save(); return true; }
    if (t.matches('[data-elctxlabel]')) { const c = cfg().contexts.find(x => x.id === t.dataset.elctxlabel); if (t.value.trim()) c.label = t.value.trim(); B().save(); return true; }
    if (t.matches('[data-elbehsubj]')) { behaviorOf(t.dataset.elbehsubj).subject = t.value; B().save(); return true; }
    if (t.matches('[data-elclasssubj]')) { L.classSubject[t.dataset.elclasssubj] = t.value; B().save(); return true; }
    if (t.matches('[data-elrule]')) {
      const r = cfg().ladder.find(x => x.id === t.dataset.elrule); const f = t.dataset.f;
      if (f === 'off') r.off = !t.checked; else if (f === 'count' || f === 'days') r[f] = Math.max(1, parseInt(t.value, 10) || 1); else r[f] = t.value;
      B().save(); return true;
    }
    if (t.matches('[data-elevclass]')) { st.evClass = t.value; B().render(); return true; }
    if (t.matches('[data-elattndays]')) { cfg().attnDays = Math.max(0, Math.min(120, +t.value || 0)); B().save(); return true; }
    if (t.matches('[data-elinterests]')) { saveProfile(t.dataset.elinterests, { interests: t.value.trim() }); B().toast('Sparat.'); return true; }
    if (t.matches('[data-elplan]')) { const p0 = profile(t.dataset.elplan) || {}; const plans = Object.assign({}, p0.plans); if (t.value.trim()) plans[t.dataset.beh] = t.value.trim(); else delete plans[t.dataset.beh]; saveProfile(t.dataset.elplan, { plans }); B().toast('Planen är sparad.'); return true; }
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
    return { loaded, ladder: ladderAll().length, rel: relSuggestCount(), attn: attnCount(), today: entries.filter(e => isEvent(e) && e.date === t).length, follow: entries.filter(e => e.followUp && !e.followDone).length, total: entries.length };
  }
  function openLesson(classId) { if (classId) st.classId = classId; st.view = 'lektion'; }

  // Kort med fält från elevens Obsidian-fil (läses när sidan visas)
  function fillObsidian(v) {
    v.querySelectorAll('[data-obsstudent]').forEach(slot => fillObsSlot(slot));
  }
  function fillObsSlot(slot) {
    if (!slot || !window.Obsidian) return;
    const { esc } = B();
    const sid = slot.dataset.obsstudent;
    if (!window.Obsidian.linked(sid)) {
      const stt = window.Obsidian.status();
      slot.innerHTML = stt.root ? '<section class="card obs-card"><p class="small muted">📓 Eleven är inte kopplad till någon fil i Obsidian. Koppla under fliken 📓 Obsidian.</p></section>' : '';
      return;
    }
    window.Obsidian.fieldsFor(sid).then(r => {
      if (!r) { slot.innerHTML = '<section class="card obs-card"><p class="small muted">📓 Kopplad till Obsidian – tryck <b>Tillåt igen</b> under fliken 📓 Obsidian för att se fälten.</p></section>'; return; }
      slot.innerHTML = `<section class="card obs-card"><div class="row between"><h3 class="h3">📓 Från Obsidian</h3><a class="btn small-btn" href="${esc(window.Obsidian.openLink(r.path))}">Öppna i Obsidian</a></div>
        ${r.error ? `<p class="small bad-text">${esc(r.error)}</p>` : r.props.length ? `<dl class="obs-props">${r.props.map(([k2, v2]) => `<dt>${esc(k2)}</dt><dd>${esc(v2)}</dd>`).join('')}</dl>` : '<p class="small muted">Inga ifyllda fält att visa.</p>'}</section>`;
    });
  }

  // Sammanställning av en elev – till loggfilen i Obsidian
  function studentExport(sid) {
    const idx = studentIndex();
    const nm = id => (idx.get(id) ? idx.get(id).s.name : '?');
    const ev = entries.filter(e => isEvent(e) && (e.studentId === sid || (e.others || []).includes(sid))).sort((a, b) => b.ts.localeCompare(a.ts));
    const own = ev.filter(e => e.studentId === sid);
    const since30 = addDays(today(), -29);
    const cnt = new Map(); own.forEach(e => cnt.set(labelOf(e), (cnt.get(labelOf(e)) || 0) + 1));
    const top = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0];
    const p = profile(sid) || {};
    const rels = entries.filter(e => e.studentId === sid && e.kind === 'rel').sort((a, b) => b.ts.localeCompare(a.ts));
    let md = '## Relation\n';
    md += `- Bedömning: ${p.level ? REL_LEVELS[p.level - 1][1] + (p.levelDate ? ` (${p.levelDate})` : '') : 'inte bedömd'}\n`;
    if (p.interests) md += `- Intressen: ${p.interests.replace(/\n/g, ' ')}\n`;
    rels.slice(0, 10).forEach(e => { md += `- ${e.date}: ${e.note}\n`; });
    const plans = Object.entries(p.plans || {}).filter(([, v]) => v);
    if (plans.length) { md += '\n## Planer\n'; plans.forEach(([bid, txt]) => { md += `### ${(behaviorOf(bid) || {}).label || '?'}\n${txt}\n\n`; }); }
    md += '\n## Logg\n';
    let month = '';
    ev.forEach(e => {
      const mo = new Date(e.date + 'T12:00').toLocaleDateString('sv-SE', { month: 'long', year: 'numeric' });
      if (mo !== month) { month = mo; md += `\n### ${mo[0].toUpperCase() + mo.slice(1)}\n`; }
      const inv = e.studentId !== sid;
      const bits = [];
      if (inv) bits.push(`inblandad hos ${nm(e.studentId)}`);
      if (e.subject) bits.push(e.subject);
      if ((e.others || []).filter(x => x !== sid).length && !inv) bits.push('med ' + e.others.map(nm).join(', '));
      if ((e.context || []).length) bits.push('situation: ' + e.context.map(ctxLabel).join(', ').toLowerCase());
      if (e.response) bits.push(RESP_LABEL[e.response].toLowerCase());
      if (isDis(e)) bits.push('🚪 avvisad: ' + disText(e) + ((e.dismiss.informed || []).length ? ', informerat: ' + e.dismiss.informed.map(v2 => lblOf(DIS_INF, v2).toLowerCase()).join(', ') : ''));
      if (e.action) bits.push('åtgärd: ' + e.action);
      md += `- **${shortDay(e.date)} ${hm(e.ts)}** ${e.kind === 'pos' ? '➕' : '➖'} ${labelOf(e)}${bits.length ? ' – ' + bits.join(' · ') : ''}${e.followUp ? (e.followDone ? ' ✓ uppföljd' : ' ⚑ följ upp') : ''}\n`;
      if (e.note && !inv) md += `  - ${e.note.replace(/\n/g, ' ')}\n`;
    });
    if (!ev.length) md += '\nInget antecknat ännu.\n';
    return {
      count: ev.length + rels.length + (p.level ? 1 : 0),
      pos: own.filter(e => e.kind === 'pos').length, neg: own.filter(e => e.kind === 'neg').length,
      neg30: own.filter(e => e.kind === 'neg' && e.date >= since30).length,
      last: ev[0] ? ev[0].date : '', top: top ? top[0] : '', follow: own.filter(e => e.followUp && !e.followDone).length,
      relation: p.level ? REL_LEVELS[p.level - 1][1] : '', markdown: md
    };
  }

  // Ersätter hela elevloggen (vid återställning från säkerhetskopia)
  async function replaceAll(list) {
    entries = list.filter(e => e && e.id && e.studentId);
    if (!db) return;
    await new Promise(res => {
      const tx = db.transaction(STORE, 'readwrite');
      const os = tx.objectStore(STORE);
      os.clear(); entries.forEach(e => os.put(e));
      tx.oncomplete = res; tx.onerror = res;
    });
  }
  window.Elevlogg = { grEvents, openEntry, render, onClick, onChange, summary, openLesson, studentExport, replaceAll, view: () => st.view, setView: v => { st.view = v; }, _entries: () => entries };
  if (window.indexedDB) load(); else { loaded = true; loadErr = new Error('Ingen IndexedDB'); }
})();
