/* Bänkplacering – grupprum
 * Grupper, lottning av vilket rum varje grupp får, och ett cirkulationsschema
 * som gör att lottningen tar hänsyn till var eleverna suttit tidigare.
 * Helt fristående från bänklottningen – läser bara klasser, klassrum och
 * sparade placeringar.
 */
window.Grupprum = (() => {
  'use strict';

  const B = () => window.BP;
  const $ = (s, r = document) => r.querySelector(s);
  const MAIN = 'main';
  const COLORS = ['#f4a259', '#5b9e8a', '#7fa8d6', '#e07a95', '#a98fd6', '#e3b94a', '#7fb069', '#ef8a7d', '#5fa3ad', '#c4a35a', '#b08a7a', '#8fa3b0'];
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const label = i => (i < 26 ? LETTERS[i] : String(i + 1));
  const openDetails = {};

  const today = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const fmtDay = iso => { try { return new Date(iso + 'T12:00').toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' }); } catch (e) { return iso; } };
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---------- Tillstånd ----------
  function sourcePlacement(c) {
    const { S, room } = B();
    if (!c.sourceId) return null;
    if (c.sourceId === 'current') {
      const cc = S.current;
      if (cc && cc.classId === c.classId && room(cc.roomId) && Object.keys(cc.assignment || {}).length) {
        return { roomId: cc.roomId, assignment: cc.assignment, absent: cc.absent || [], name: 'Aktuell lottning' };
      }
      return null;
    }
    const r = S.results.find(x => x.id === c.sourceId && x.classId === c.classId);
    return r && room(r.roomId) ? { roomId: r.roomId, assignment: r.assignment, absent: r.absent || [], name: r.name } : null;
  }

  const snapshot = c => JSON.parse(JSON.stringify({ sourceId: c.sourceId || '', roomId: c.roomId, groups: c.groups || [], absent: c.absent || [], unavailable: c.unavailable || [], caps: c.caps || {} }));
  // Sparade gruppuppsättningar (namngivna)
  function groupSets(classId) { const { S } = B(); S.gr.groupSets = S.gr.groupSets || []; return S.gr.groupSets.filter(g => g.classId === classId); }

  function cur() {
    const { S, klass, room } = B();
    if (!S.gr.cur) S.gr.cur = {};
    const c = S.gr.cur;
    if (!klass(c.classId)) Object.assign(c, { classId: S.classes[0]?.id || null, sourceId: '', groups: [], absent: [], active: null });
    c.groups = c.groups || []; c.absent = c.absent || []; c.unavailable = c.unavailable || []; c.caps = c.caps || {};
    if (c.sourceId && !sourcePlacement(c)) c.sourceId = '';
    const p = sourcePlacement(c);
    if (p) c.roomId = p.roomId;
    if (!room(c.roomId)) c.roomId = S.rooms[0]?.id || null;
    const k = klass(c.classId);
    if (k) {
      const ids = new Set(k.students.map(s => s.id));
      c.absent = c.absent.filter(id => ids.has(id));
      c.groups.forEach(g => { g.studentIds = g.studentIds.filter(id => ids.has(id) && !c.absent.includes(id)); });
    }
    if (c.active && !c.groups.some(g => g.id === c.active)) c.active = null;
    return c;
  }
  const changed = c => { c.savedId = null; };

  function locations(c, r) {
    const list = [{ id: MAIN, name: 'Klassrummet', main: true, baseCap: r.mainMaxGroups || null }];
    (r.groupRooms || []).forEach(g => list.push({ id: g.id, name: g.name, main: false, baseCap: g.maxGroups || 1 }));
    list.forEach(l => {
      l.available = l.main || !c.unavailable.includes(l.id);
      l.cap = c.caps[l.id] != null ? c.caps[l.id] : l.baseCap;
    });
    return list;
  }

  // Datum som text "ÅÅÅÅ-MM-DD" i lokal tid
  const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() + n); return isoOf(d); };
  // ISO-veckor (svenska veckonummer)
  function isoWeek(iso) {
    const d = new Date(iso + 'T12:00');
    const day = (d.getDay() + 6) % 7;           // mån = 0
    d.setDate(d.getDate() - day + 3);           // torsdag samma vecka
    const y = d.getFullYear();
    const jan4 = new Date(y, 0, 4, 12);
    const w = 1 + Math.round(((d - jan4) / 864e5 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
    return { year: y, week: w };
  }
  function mondayOf(year, week) {
    const jan4 = new Date(year, 0, 4, 12);
    const mon = new Date(jan4); mon.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7) + (week - 1) * 7);
    return isoOf(mon);
  }
  const WD = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag'];
  const longDay = iso => { const d = new Date(iso + 'T12:00'); return `${WD[(d.getDay() + 6) % 7]} ${d.getDate()} ${d.toLocaleDateString('sv-SE', { month: 'long' })}`; };
  // Lektionsdatum: valda veckodagar (1 = mån … 5 = fre) från vecka A till vecka B.
  // Veckor före innevarande vecka tolkas som nästa år (t.ex. v. 50–3).
  function lessonDates(days, fromW, toW) {
    const now = isoWeek(today());
    const yFrom = fromW < now.week ? now.year + 1 : now.year;
    let mon = mondayOf(yFrom, fromW);
    const yTo = toW < fromW ? yFrom + 1 : yFrom;
    const end = mondayOf(yTo, toW);
    const out = [];
    for (let guard = 0; mon <= end && guard < 60; guard++) {
      days.slice().sort().forEach(d => out.push(addDays(mon, d - 1)));
      mon = addDays(mon, 7);
    }
    return out;
  }
  const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);

  // Klassens tillfällen: genomförda (i datumordning) och planerade (i planens ordning).
  function ordered(classId) {
    const { S } = B();
    const list = S.gr.history.filter(h => h.classId === classId);
    const key = h => (h.date || (h.created || '').slice(0, 10)) + (h.created || '');
    const done = list.filter(h => !h.planned).sort((a, b) => key(a).localeCompare(key(b)));
    const plan = list.filter(h => h.planned).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.created || '').localeCompare(b.created || ''));
    return { done, plan };
  }
  const nextOrder = classId => ordered(classId).plan.reduce((m, h) => Math.max(m, h.order ?? 0), 0) + 1;
  // Hur långt det brukar vara mellan tillfällena i planen (för att fylla på datum)
  function planStep(plan) {
    const dated = plan.filter(h => h.date);
    if (dated.length >= 2) { const d = dayDiff(dated[dated.length - 2].date, dated[dated.length - 1].date); if (d > 0) return d; }
    return 7;
  }

  // Historik för en klass: hur många gånger varje elev suttit var, och var senast.
  // Planerade tillfällen räknas med i lottningen (så att planen roterar), men inte i "genomförda".
  function stats(classId, excludeId, doneOnly) {
    const o = ordered(classId);
    const hist = (doneOnly ? o.done : o.done.concat(o.plan)).filter(h => h.id !== excludeId);
    const count = new Map(), last = new Map(), lastDate = new Map(), names = {};
    hist.forEach(h => {
      Object.assign(names, h.locNames || {});
      h.groups.forEach(g => g.studentIds.forEach(sid => {
        if (!count.has(sid)) count.set(sid, {});
        const m = count.get(sid);
        m[g.loc] = (m[g.loc] || 0) + 1;
        last.set(sid, g.loc); lastDate.set(sid, h.date);
      }));
    });
    return { hist, count, last, lastDate, names };
  }

  // ---------- Grupper ----------
  function newGroup(c, ids = []) {
    const usedN = new Set(c.groups.map(g => g.name));
    let i = 0; while (usedN.has('Grupp ' + label(i))) i++;
    const usedC = new Set(c.groups.map(g => g.color));
    let ci = 0; while (usedC.has(ci) && ci < COLORS.length) ci++;
    if (ci >= COLORS.length) ci = c.groups.length % COLORS.length;
    const g = { id: B().uid(), name: 'Grupp ' + label(i), color: ci, studentIds: ids, loc: null };
    c.groups.push(g);
    return g;
  }
  // Tidigare gruppindelningar för en klass (ur genomförda och planerade tillfällen), nyast först.
  // Samma indelning över flera tillfällen räknas som en lottning.
  function groupingsOf(classId) {
    const { S } = B();
    const list = S.gr.history.filter(h => h.classId === classId && h.groups && h.groups.length);
    const byKey = new Map();
    list.forEach(h => {
      // Slå ihop grupper med samma namn (en grupp kan vara delad på flera rum)
      const m = new Map();
      h.groups.forEach(g => { const n = g.name || ''; if (!m.has(n)) m.set(n, []); m.get(n).push(...g.studentIds); });
      const groups = [...m.entries()].filter(([n]) => n).map(([name, ids]) => ({ name, ids: [...new Set(ids)] })).sort((a, b) => a.name.localeCompare(b.name, 'sv'));
      if (!groups.length) return;
      const key = groups.map(g => g.name + ':' + g.ids.slice().sort().join(',')).join('|');
      const d = h.date || (h.created || '').slice(0, 10);
      const o = byKey.get(key) || { key, groups, first: d, last: d, n: 0, planned: 0 };
      if (d && (!o.first || d < o.first)) o.first = d;
      if (d && (!o.last || d > o.last)) o.last = d;
      o.n++; if (h.planned) o.planned++;
      byKey.set(key, o);
    });
    return [...byKey.values()].sort((a, b) => (b.last || '').localeCompare(a.last || ''));
  }
  const dm = iso => { try { return new Date(iso + 'T12:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' }); } catch (e) { return iso; } };
  const groupingLabel = o => `${o.groups.length} grupper (${o.groups.map(g => g.name.replace('Grupp ', '')).join(', ')}) · ${o.first ? dm(o.first) : ''}${o.last && o.last !== o.first ? '–' + dm(o.last) : ''} (${o.n} ${o.n === 1 ? 'tillfälle' : 'tillfällen'}${o.planned ? `, ${o.planned} ${o.planned === 1 ? 'planerat' : 'planerade'}` : ''})`;
  function replaceGroups(c, lists) {
    c.groups = []; c.active = null;
    lists.filter(l => l.length).forEach(l => newGroup(c, l));
    changed(c);
  }
  // Delar en lista i grupper på ungefär k elever, så jämnt som möjligt.
  function chunk(list, k) {
    const m = Math.max(1, Math.round(list.length / k));
    const out = [];
    let i = 0;
    for (let g = 0; g < m; g++) {
      const size = Math.floor(list.length / m) + (g < list.length % m ? 1 : 0);
      out.push(list.slice(i, i + size)); i += size;
    }
    return out.filter(x => x.length);
  }
  function mergeSingles(groups) {
    const out = [];
    groups.forEach(g => {
      if (g.length === 1 && out.length) out[out.length - 1].push(...g);
      else out.push(g.slice());
    });
    if (out.length > 1 && out[0].length === 1) { out[1].unshift(...out[0]); out.shift(); }
    return out;
  }
  const presentIds = c => B().klass(c.classId).students.filter(s => !c.absent.includes(s.id)).map(s => s.id);

  function fromPlacement(c, size) {
    const p = sourcePlacement(c);
    if (!p) return;
    const r = B().room(p.roomId);
    const geo = Lottning.geometry(r);
    const present = new Set(presentIds(c));
    const at = geo.seats.map(s => { const id = p.assignment[s.id]; return present.has(id) ? id : null; });
    let groups = [];
    if (size === 'cluster') {
      const parent = geo.seats.map((_, i) => i);
      const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
      geo.seats.forEach((s, i) => { [geo.partner[i], ...geo.neigh[i]].forEach(j => { parent[find(i)] = find(j); }); });
      const comp = new Map();
      geo.seats.forEach((s, i) => {
        if (!at[i]) return;
        const key = find(i);
        if (!comp.has(key)) comp.set(key, []);
        comp.get(key).push({ id: at[i], x: s.x, y: s.y });
      });
      groups = [...comp.values()]
        .sort((a, b) => a[0].y - b[0].y || a[0].x - b[0].x)
        .map(list => list.sort((a, b) => a.y - b.y || a.x - b.x).map(o => o.id));
    } else {
      const rows = new Map();
      geo.seats.forEach((s, i) => {
        if (!at[i]) return;
        if (!rows.has(s.y)) rows.set(s.y, []);
        rows.get(s.y).push({ id: at[i], x: s.x });
      });
      [...rows.keys()].sort((a, b) => a - b).forEach(y => {
        groups.push(...chunk(rows.get(y).sort((a, b) => a.x - b.x).map(o => o.id), size));
      });
    }
    replaceGroups(c, mergeSingles(groups));
  }

  function clickStudent(c, sid) {
    const from = c.groups.find(g => g.studentIds.includes(sid));
    const act = c.groups.find(g => g.id === c.active);
    if (act && from !== act) {
      if (from) from.studentIds = from.studentIds.filter(x => x !== sid);
      act.studentIds.push(sid);
    } else if (from) {
      from.studentIds = from.studentIds.filter(x => x !== sid);
    } else {
      c.active = newGroup(c, [sid]).id;
    }
    changed(c);
  }

  // ---------- Lottning av rum ----------
  function lotta(c, r) {
    const groups = c.groups.filter(g => g.studentIds.length);
    if (!groups.length) return 'Skapa minst en grupp först.';
    const locs = locations(c, r).filter(l => l.available);
    const slots = [];
    locs.forEach((l, li) => {
      const cap = l.cap == null ? groups.length : Math.min(l.cap, groups.length);
      for (let i = 0; i < cap; i++) slots.push(li);
    });
    if (slots.length < groups.length) {
      return `Det finns ${groups.length} grupper men bara plats för ${slots.length}. Öka "max grupper" eller markera fler rum som lediga.`;
    }
    const k = B().klass(c.classId);
    const sById = new Map(k.students.map(s => [s.id, s]));
    const st = stats(c.classId);
    // Hur många gånger varje elev totalt suttit i något grupprum – den som haft färre turer går före
    const grTurns = new Map();
    st.count.forEach((m, sid) => grTurns.set(sid, Object.entries(m).filter(([id]) => id !== MAIN).reduce((a, [, n2]) => a + n2, 0)));
    const G = groups.length, n = slots.length;
    // Kostnad för att grupp g hamnar på plats l. Lägre = bättre.
    const cost = groups.map(g => locs.map(l => {
      let sum = Math.random() * 6; // lite slump så att lika bra alternativ varierar
      g.studentIds.forEach(sid => {
        const s = sById.get(sid) || {};
        if (s.grStay) { if (!l.main) sum += 300; return; }
        if (s.grBan) return; // stannar i klassrummet ändå – påverkar inte var gruppen hamnar
        if (s.grPromise && l.main) sum += 400;
        if (st.last.get(sid) === l.id) sum += l.main ? 400 : 1000; // satt här senast
        sum += 15 * ((st.count.get(sid) || {})[l.id] || 0);      // varit här många gånger
        if (!l.main) sum += 60 * (grTurns.get(sid) || 0);         // haft många grupprumsturer redan
      });
      return sum / g.studentIds.length; // snitt per elev – stora och små grupper väger lika
    }));
    const total = perm => {
      let s = 0;
      const used = new Set();
      for (let g = 0; g < G; g++) { const li = slots[perm[g]]; s += cost[g][li]; used.add(li); }
      locs.forEach((l, li) => { if (!l.main && !used.has(li)) s += 200; }); // använd lediga grupprum
      return s;
    };
    let best = null, bestS = Infinity;
    for (let r0 = 0; r0 < 150; r0++) {
      const perm = shuffle([...Array(n).keys()]);
      let cs = total(perm);
      for (let it = 0; it < 400; it++) {
        const i = Math.floor(Math.random() * G), j = Math.floor(Math.random() * n);
        if (i === j) continue;
        [perm[i], perm[j]] = [perm[j], perm[i]];
        const ns = total(perm);
        if (ns <= cs) cs = ns; else [perm[i], perm[j]] = [perm[j], perm[i]];
      }
      if (cs < bestS) { bestS = cs; best = perm.slice(); }
    }
    groups.forEach((g, gi) => { g.loc = locs[slots[best[gi]]].id; });
    changed(c);
    return null;
  }

  // ---------- Tillfällen i schemat ----------
  function makeEntry(c, r, groups, { date = '', note = '', planned = false } = {}) {
    const locs = locations(c, r);
    const e = {
      id: B().uid(), classId: c.classId, roomId: c.roomId, date: date || '', note, created: new Date().toISOString(),
      groups: benchBanned(B().klass(c.classId) || { students: [] }, groups.map(g => ({ name: g.name, studentIds: [...g.studentIds], loc: g.loc }))),
      locNames: Object.fromEntries(locs.map(l => [l.id, l.name]))
    };
    if (planned) { e.planned = true; e.order = nextOrder(c.classId); }
    return e;
  }
  // Löften gäller tills eleven faktiskt fått sitta i ett grupprum
  function clearPromises(h) {
    const k = B().klass(h.classId);
    if (!k) return;
    h.groups.forEach(g => { if (g.loc !== MAIN) g.studentIds.forEach(id => { const s = k.students.find(x => x.id === id); if (s && s.grPromise) delete s.grPromise; }); });
  }
  // Lottar flera tillfällen i följd med samma grupper – varje lottning tar hänsyn till de föregående.
  function planAhead(c, r, n, start, every) {
    const { plan } = ordered(c.classId);
    const lastDated = [...plan].reverse().find(h => h.date);
    let date = start || (lastDated ? addDays(lastDated.date, every) : '');
    const dates = [];
    for (let i = 0; i < n; i++) { dates.push(date); if (date) date = addDays(date, every); }
    return planDates(c, r, dates);
  }
  // Veckodag för ett datum: 1 = måndag … 7 = söndag
  const weekdayOf = iso => ((new Date(iso + 'T12:00').getDay() + 6) % 7) + 1;
  // Förutsättningar för en lektionsdag: vilken sal, och vilka grupprum som INTE är lediga
  function lessonSetup(k, c, day) {
    const { room } = B();
    const L = (k.grLessons || {})[day];
    const r = (L && room(L.roomId)) || room(c.roomId);
    const ids = (r.groupRooms || []).map(g => g.id);
    const off = L ? (L.off || []).filter(id => ids.includes(id)) : (r.id === c.roomId ? c.unavailable.filter(id => ids.includes(id)) : []);
    return { room: r, roomId: r.id, off };
  }
  // En tillfällig kopia av grupprumsläget med en viss sal och vissa lediga rum
  const withSetup = (c, L) => Object.assign({}, c, { roomId: L.roomId, unavailable: L.off, caps: L.roomId === c.roomId ? c.caps : {} });

  // Lottar ett tillfälle per datum, i datumordning, och lägger in dem i planen.
  // setupFor(date) kan ge sal och lediga grupprum för just den lektionen.
  function planDates(c, r, dates, setupFor) {
    const { S } = B();
    let last = null;
    for (const date of dates) {
      const L = setupFor && date ? setupFor(date) : null;
      const c2 = L ? withSetup(c, L) : c;
      const r2 = L ? L.room : r;
      const err = lotta(c2, r2);
      if (err) return (date ? `${longDay(date)}: ` : '') + err;
      last = makeEntry(c2, r2, c.groups.filter(g => g.studentIds.length), { date, planned: true });
      S.gr.history.push(last);
    }
    // Planen hålls i datumordning
    const { plan } = ordered(c.classId);
    plan.slice().sort((a, b) => (a.date && b.date ? a.date.localeCompare(b.date) : 0)).forEach((h, i) => { h.order = i + 1; });
    if (last) c.savedId = last.id;
    return null;
  }
  // En lektion föll bort: tillfället flyttas till nästa datum, och resten av planen skjuts fram ett steg.
  function postpone(h) {
    const { plan } = ordered(h.classId);
    const i = plan.indexOf(h);
    const dates = plan.map(x => x.date);
    const lastOld = dates[dates.length - 1];
    const step = planStep(plan);
    for (let j = i; j < plan.length; j++) plan[j].date = j + 1 < plan.length ? dates[j + 1] : (lastOld ? addDays(lastOld, step) : '');
  }
  // Nästa lektionsdatum efter ett datum: klassens lektionsdagar om de finns, annars samma steg som planen brukar ha
  function nextLessonDate(k, plan, after) {
    if (!after) return '';
    const days = (k && k.grDays) || [];
    if (days.length) for (let i = 1; i <= 21; i++) { const d = addDays(after, i); if (days.includes(weekdayOf(d))) return d; }
    return addDays(after, planStep(plan));
  }
  // Grupprumsplatserna i ett tillfälle, i ordning (varje grupp som sitter i ett grupprum = en plats)
  const slotsOf = o => o.groups.filter(g => g.loc !== MAIN && g.studentIds.length);
  // Fyller platser med turer ur kön i tur och ordning – men samma elev kan inte sitta i två rum samtidigt
  function fillSlots(locIds, pool) {
    const gr = [];
    locIds.forEach(loc => {
      if (!pool.length) return;
      const taken = new Set(gr.flatMap(t => t.studentIds));
      const j = pool.findIndex(t => !t.studentIds.some(id => taken.has(id)));
      if (j < 0) return;
      const t = pool.splice(j, 1)[0];
      gr.push({ name: t.name, studentIds: [...t.studentIds], loc });
    });
    return gr;
  }
  // Alla andra sitter i klassrummet – med grupperna som de var
  const withMain = (gr, all) => {
    const inGr = new Set(gr.flatMap(t => t.studentIds));
    return gr.concat(all.filter(g => g.studentIds.length).map(g => ({ name: g.name, studentIds: g.studentIds.filter(id => !inGr.has(id)), loc: MAIN })).filter(g => g.studentIds.length));
  };
  // Några grupper fick inte sitta i grupprummet vid ett tillfälle. De ställs först i kön och får nästa
  // grupprumsplats i planen – oavsett vilket rum – och alla turer efter flyttas fram ett steg.
  // Turer som inte får plats i planen längre läggs i nya tillfällen på slutet.
  // Returnerar { moved, added, removed }.
  function postponeGroups(h, idxs, markDone) {
    const { S, klass, room, uid } = B();
    const k = klass(h.classId);
    const moved = idxs.map(x => h.groups[x]).filter(g => g && g.loc !== MAIN && g.studentIds.length);
    if (!moved.length) return { moved: 0, added: 0, removed: false };
    const { plan } = ordered(h.classId);
    const i = plan.indexOf(h);
    const later = h.planned ? plan.slice(i + 1) : plan.slice();
    moved.forEach(g => { g.loc = MAIN; }); // gruppen satt i klassrummet den här gången
    let queue = moved.map(g => ({ name: g.name, studentIds: [...g.studentIds] }));
    later.forEach(o => {
      if (!queue.length) return;
      const slots = slotsOf(o);
      if (!slots.length) return;
      const pool = queue.concat(slots.map(g => ({ name: g.name, studentIds: [...g.studentIds] })));
      const gr = fillSlots(slots.map(g => g.loc), pool);
      queue = pool;
      o.groups = withMain(gr, o.groups);
    });
    // Det som blev över: nya tillfällen efter planens slut
    let ref = later[later.length - 1] || h;
    let lastDate = ref.date || '';
    let added = 0;
    // Ett tillfälle som lagts till sist tidigare och har lediga platser fylls på först
    if (queue.length && ref.extraSlots && ref.planned) {
      const used = slotsOf(ref).map(g => g.loc);
      const free = ref.extraSlots.slice();
      used.forEach(l => { const x = free.indexOf(l); if (x >= 0) free.splice(x, 1); });
      const grNew = fillSlots(free, queue);
      if (grNew.length) ref.groups = withMain(slotsOf(ref).concat(grNew), ref.groups.concat(grNew.map(g => ({ ...g, loc: MAIN }))));
    }
    for (let guard = 0; queue.length && guard < 50; guard++) {
      const date = nextLessonDate(k, plan, lastDate);
      const L = date ? (k.grLessons || {})[weekdayOf(date)] : null;
      const r = (L && room(L.roomId)) || room(ref.roomId);
      if (!r) break;
      const off = L ? L.off || [] : [];
      let locs = (r.groupRooms || []).filter(g => !off.includes(g.id));
      if (!locs.length) locs = r.groupRooms || [];
      if (!locs.length) break;
      const slotIds = locs.flatMap(g => Array(Math.max(1, g.maxGroups || 1)).fill(g.id));
      const gr = fillSlots(slotIds, queue);
      if (!gr.length) break;
      const e = {
        id: uid(), classId: h.classId, roomId: r.id, date, note: '', created: new Date().toISOString(),
        groups: withMain(gr, ref.groups), planned: true, order: nextOrder(h.classId), extraSlots: slotIds,
        locNames: Object.fromEntries([[MAIN, 'Klassrummet']].concat((r.groupRooms || []).map(g => [g.id, g.name])))
      };
      S.gr.history.push(e); plan.push(e);
      ref = e; lastDate = date; added++;
    }
    // Tillfället självt: satt ingen i grupprum tas det bort ur planen, annars kan det markeras som genomfört
    let removed = false;
    if (h.planned && !slotsOf(h).length) { S.gr.history = S.gr.history.filter(x => x !== h); removed = true; }
    else if (h.planned && markDone) { delete h.planned; delete h.order; if (!h.date) h.date = today(); clearPromises(h); }
    return { moved: moved.length, added, removed };
  }

  function openPostponeDialog(h) {
    const { esc, klass, save, render, toast } = B();
    const k = klass(h.classId);
    const sById = new Map(k.students.map(s => [s.id, s]));
    const nm = id => sById.get(id)?.name || '?';
    const er = entryRooms(h, nm, () => 'Grupprum');
    const gr = h.groups.map((g, i) => ({ g, i })).filter(({ g }) => g.loc !== MAIN && g.studentIds.length);
    const whole = !!(h.planned && h.date);
    const st = { mode: gr.length ? (gr.length > 1 || !whole ? 'groups' : 'whole') : 'whole', sel: new Set(), done: !!(h.planned && h.date && h.date <= today()) };
    if (!gr.length && !whole) { toast('Ingen grupp sitter i grupprum vid det här tillfället.'); return; }
    const m = $('#modal');
    const draw = () => {
      m.innerHTML = `<form method="dialog" class="modal post-dialog">
        <h3>Skjut fram – ${esc(h.date ? longDay(h.date) : 'tillfälle utan datum')}</h3>
        ${whole && gr.length ? `<div class="seg">${[['groups', 'Några grupper kunde inte sitta i grupprum'], ['whole', 'Hela lektionen föll bort']].map(([v, l]) => `<button type="button" class="${st.mode === v ? 'on' : ''}" data-post-mode="${v}">${l}</button>`).join('')}</div>` : ''}
        ${st.mode === 'groups' ? `
          <p class="small muted">Markera de grupper som <b>inte</b> fick sitta i grupprummet. De får nästa lediga grupprumsplats i planen – oavsett vilket rum de skulle ha haft – och alla som kommer efter flyttas fram ett steg. Får någon inte plats längre läggs ett nytt tillfälle till på slutet.</p>
          <div class="post-groups">${gr.map(({ g, i }) => `<button type="button" class="post-group ${st.sel.has(i) ? 'on' : ''}" data-post-group="${i}">
            <span class="pg-check">${st.sel.has(i) ? '☑' : '☐'}</span>
            <span><b>${esc(er.name(g.loc))}</b>${g.name ? ` <span class="muted">${esc(g.name)}</span>` : ''}<br><span class="small">${esc(g.studentIds.map(nm).join(', '))}</span></span></button>`).join('')}</div>
          ${h.planned ? `<label class="check small"><input type="checkbox" data-post-done ${st.done ? 'checked' : ''}> Lektionen har varit – markera tillfället som genomfört för de grupper som satt i grupprum</label>` : ''}`
        : `<p class="small muted">Tillfället flyttas till nästa datum i planen och resten av planen skjuts fram ett steg. Alla grupper behåller sina platser.</p>`}
        <div class="row between"><button class="btn ghost" value="cancel">Avbryt</button><button type="button" class="btn primary" data-post-go ${st.mode === 'groups' && !st.sel.size ? 'disabled' : ''}>Skjut fram</button></div>
      </form>`;
    };
    m.onclick = e => {
      const t = e.target;
      const md = t.closest('[data-post-mode]'); if (md) { st.mode = md.dataset.postMode; draw(); return; }
      const pg = t.closest('[data-post-group]'); if (pg) { const i = +pg.dataset.postGroup; st.sel.has(i) ? st.sel.delete(i) : st.sel.add(i); draw(); return; }
      if (t.matches('[data-post-done]')) { st.done = t.checked; return; }
      if (t.closest('[data-post-go]')) {
        if (st.mode === 'whole') { postpone(h); toast(`Flyttat till ${fmtDay(h.date)} – resten av planen är framskjuten.`); }
        else {
          const r = postponeGroups(h, [...st.sel], st.done);
          toast(`${r.moved === 1 ? 'Gruppen' : r.moved + ' grupper'} skjuts fram till nästa grupprumsplats${r.added ? ` – ${r.added === 1 ? 'ett nytt tillfälle' : r.added + ' nya tillfällen'} har lagts till sist i planen` : ''}.${r.removed ? ' Tillfället är borttaget eftersom ingen satt i grupprum.' : ''}`);
        }
        save(); m.close(); return;
      }
    };
    m.onclose = () => { m.onclick = null; render(); };
    draw();
    if (!m.open) m.showModal();
  }

  function movePlan(h, dir) {
    const { plan } = ordered(h.classId);
    const i = plan.indexOf(h), j = i + dir;
    if (j < 0 || j >= plan.length) return;
    const o = plan[j];
    [h.order, o.order] = [o.order, h.order];
    [h.date, o.date] = [o.date, h.date]; // datumen står kvar på sina platser i planen
  }

  // Text för ett tillfälle: vilka grupper som sitter i vilket grupprum
  function entryRooms(h, nm, locNameFn) {
    const byLoc = new Map();
    h.groups.forEach(g => {
      if (!g.studentIds.length) return;
      if (!byLoc.has(g.loc)) byLoc.set(g.loc, []);
      byLoc.get(g.loc).push(g);
    });
    return { byLoc, name: id => (h.locNames || {})[id] || locNameFn(id) };
  }

  // Planen som tabell – för utskrift och för att klistra in i t.ex. ett Google-dokument
  function planTable(k, withDone) {
    const { esc } = B();
    const sById = new Map(k.students.map(s => [s.id, s]));
    const nm = id => sById.get(id)?.name || '?';
    const { done, plan } = ordered(k.id);
    const rows = (withDone ? done.map(h => ({ h, done: true })) : []).concat(plan.map(h => ({ h, done: false })));
    const locIds = [], locNames = {};
    rows.forEach(({ h }) => h.groups.forEach(g => {
      if (g.loc === MAIN || !g.studentIds.length) return;
      if (!locIds.includes(g.loc)) locIds.push(g.loc);
      locNames[g.loc] = (h.locNames || {})[g.loc] || locNames[g.loc] || 'Grupprum';
    }));
    // Kolumnerna i samma ordning som grupprummen i klassrummet
    const refOrder = [];
    rows.forEach(({ h }) => Object.keys(h.locNames || {}).forEach(id => { if (!refOrder.includes(id)) refOrder.push(id); }));
    locIds.sort((x, y) => (refOrder.indexOf(x) + 1 || 999) - (refOrder.indexOf(y) + 1 || 999));
    // Flera salar: samma grupprumsnamn i olika salar får salens namn efter sig, och salen står vid datumet
    const roomOfLoc = {};
    rows.forEach(({ h }) => h.groups.forEach(g => { if (g.loc !== MAIN) roomOfLoc[g.loc] = h.roomId; }));
    const roomName = id => (B().room(id) || {}).name || '';
    const multiRoom = new Set(rows.map(({ h }) => h.roomId)).size > 1;
    locIds.forEach(id => {
      if (locIds.some(o => o !== id && locNames[o] === locNames[id]) && roomName(roomOfLoc[id])) locNames[id] = `${locNames[id]} (${roomName(roomOfLoc[id])})`;
    });
    const dateTxt = (h, i) => (h.date ? longDay(h.date) : `Tillfälle ${i + 1}`);
    let lastW = null;
    const weekRow = h => {
      if (!h.date) return '';
      const w = isoWeek(h.date).week;
      if (w === lastW) return '';
      lastW = w;
      return `<tr><td colspan="${locIds.length + 1}" style="border:1px solid #999;padding:6px 8px;background:#dfe9e4;font-weight:bold">Vecka ${w}</td></tr>`;
    };
    const cell = (h, loc) => h.groups.filter(g => g.loc === loc && g.studentIds.length)
      .map(g => ({ name: g.name || '', names: g.studentIds.map(nm) }));
    const html = `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:11pt">
      <thead><tr><th style="border:1px solid #999;padding:6px 8px;background:#eee;text-align:left">Datum</th>${locIds.map(id => `<th style="border:1px solid #999;padding:6px 8px;background:#eee;text-align:left">${esc(locNames[id])}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(({ h, done: d }, i) => `${weekRow(h)}<tr${d ? ' style="color:#888"' : ''}><td style="border:1px solid #999;padding:6px 8px;vertical-align:top;white-space:nowrap"><b>${esc(dateTxt(h, i))}</b>${multiRoom && roomName(h.roomId) ? `<br><small>${esc(roomName(h.roomId))}</small>` : ''}${d ? '<br><small>✓ genomfört</small>' : ''}${h.note ? `<br><small>${esc(h.note)}</small>` : ''}</td>${
        locIds.map(id => `<td style="border:1px solid #999;padding:6px 8px;vertical-align:top">${cell(h, id).map(g => `${g.name ? `<b>${esc(g.name)}:</b> ` : ''}${esc(g.names.join(', '))}`).join('<br>') || '–'}</td>`).join('')
      }</tr>`).join('')}</tbody></table>`;
    lastW = null;
    const text = rows.map(({ h, done: d }, i) => `${(() => { if (!h.date) return ''; const w = isoWeek(h.date).week; if (w === lastW) return ''; lastW = w; return `VECKA ${w}\n`; })()}${dateTxt(h, i)}${multiRoom && roomName(h.roomId) ? ', ' + roomName(h.roomId) : ''}${d ? ' (genomfört)' : ''}${h.note ? ' – ' + h.note : ''}\n` +
      locIds.map(id => { const gs = cell(h, id); return gs.length ? `  ${locNames[id]}: ${gs.map(g => (g.name ? g.name + ': ' : '') + g.names.join(', ')).join(' / ')}` : ''; }).filter(Boolean).join('\n')).join('\n\n');
    return { html, text, count: rows.length };
  }

  function printPlan(k, withDone) {
    const { esc, toast } = B();
    const t = planTable(k, withDone);
    if (!t.count) { toast('Det finns inga tillfällen i planen ännu.'); return; }
    const w = window.open('', '_blank');
    if (!w) { toast('Webbläsaren stoppade utskriftsfönstret – tillåt popup-fönster för sidan.'); return; }
    w.document.write(`<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8"><title>Grupprum – ${esc(k.name)}</title>
      <style>body{font-family:Arial,sans-serif;margin:24px;color:#222} h1{font-size:20pt;margin:0 0 4px} p{margin:0 0 14px;color:#555} table{width:100%} @page{margin:14mm}</style></head>
      <body><h1>Grupprum – ${esc(k.name)}</h1><p>Övriga sitter i klassrummet.</p>${t.html}
      <script>window.onload=function(){setTimeout(function(){window.print()},200)}<\/script></body></html>`);
    w.document.close();
  }

  async function copyPlan(k, withDone) {
    const { toast } = B();
    const t = planTable(k, withDone);
    if (!t.count) { toast('Det finns inga tillfällen i planen ännu.'); return; }
    const html = `<p><b>Grupprum – ${k.name.replace(/[<>&]/g, '')}</b></p>${t.html}<p>Övriga sitter i klassrummet.</p>`;
    const text = `Grupprum – ${k.name}\n\n${t.text}\n\nÖvriga sitter i klassrummet.`;
    try {
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      } else throw new Error('no rich clipboard');
      toast('Planen är kopierad – klistra in den i t.ex. ett Google-dokument.');
    } catch (e) {
      // Reserv: markera en tillfällig kopia av tabellen och kopiera den
      const div = document.createElement('div');
      div.style.cssText = 'position:fixed;left:-9999px;top:0';
      div.innerHTML = html;
      document.body.appendChild(div);
      const range = document.createRange(); range.selectNodeContents(div);
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      sel.removeAllRanges(); div.remove();
      toast(ok ? 'Planen är kopierad – klistra in den i t.ex. ett Google-dokument.' : 'Kunde inte kopiera automatiskt. Använd Skriv ut i stället.');
    }
  }

  // ---------- Registrera eller ändra ett tillfälle (dialog) ----------
  function openEntryDialog(entryId) {
    const { S, esc, klass, room, save, render, toast } = B();
    const c = cur();
    const k = klass(c.classId);
    const h = entryId ? S.gr.history.find(x => x.id === entryId) : null;
    const r = room(h ? h.roomId : c.roomId) || room(c.roomId);
    const locs = (r ? r.groupRooms || [] : []).map(g => ({ id: g.id, name: g.name }));
    if (h) h.groups.forEach(g => { if (g.loc !== MAIN && !locs.some(l => l.id === g.loc)) locs.push({ id: g.loc, name: (h.locNames || {})[g.loc] || 'Grupprum' }); });
    if (!locs.length) { toast(`${r ? r.name : 'Klassrummet'} har inga grupprum. Lägg till dem under Klassrum först.`); return; }
    const where = new Map();
    if (h) h.groups.forEach(g => { if (g.loc !== MAIN) g.studentIds.forEach(id => where.set(id, g.loc)); });
    let active = locs[0].id;
    const st = { date: h ? h.date || '' : today(), note: h ? h.note || '' : '', planned: h ? !!h.planned : false };
    const m = $('#modal');
    const draw = () => {
      const students = k.students.slice().sort((a, b) => a.name.localeCompare(b.name, 'sv'));
      m.innerHTML = `<form method="dialog" class="modal reg-dialog">
        <h3>${h ? 'Ändra tillfälle' : 'Registrera ett tillfälle'} – ${esc(k.name)}</h3>
        <p class="small muted">${h ? 'Ändra datum eller vilka som sitter i grupprummen.' : 'För ett tillfälle som redan varit (eller som du vill lägga in i planen själv). Välj ett grupprum och klicka på eleverna som satt där. Alla andra räknas som att de satt i klassrummet.'}</p>
        <div class="row wrap gap">
          <label class="field">Datum <span class="muted small">(kan lämnas tomt)</span><input type="date" data-reg="date" value="${esc(st.date)}"></label>
          <label class="field grow">Anteckning (valfri)<input data-reg="note" value="${esc(st.note)}" placeholder="t.ex. Lektion 2 – skrivuppgift"></label>
        </div>
        ${h ? '' : `<div class="seg reg-status">${[[false, '✓ Har varit (genomfört)'], [true, '📅 Planerat framåt']].map(([v, l]) => `<button type="button" class="${st.planned === v ? 'on' : ''}" data-reg-status="${v ? 1 : 0}">${l}</button>`).join('')}</div>`}
        <div class="reg-rooms">${locs.map(l => {
          const here = students.filter(s => where.get(s.id) === l.id);
          return `<button type="button" class="reg-room ${l.id === active ? 'on' : ''}" data-reg-room="${l.id}"><b>${esc(l.name)}</b><span class="small">${here.length ? esc(here.map(s => s.name).join(', ')) : '<i>ingen ännu</i>'}</span></button>`;
        }).join('')}</div>
        <p class="small muted">Klicka på elever för att lägga dem i <b>${esc(locs.find(l => l.id === active).name)}</b> (klicka igen för att ta bort).</p>
        <div class="chips reg-chips">${students.map(s => {
          const w = where.get(s.id);
          const other = w && w !== active ? locs.find(l => l.id === w) : null;
          return `<button type="button" class="chip ${w === active ? 'on' : ''} ${other ? 'elsewhere' : ''}" data-reg-student="${s.id}" ${other ? `title="I ${esc(other.name)} – klicka för att flytta hit"` : ''}>${esc(s.name)}${other ? ` <small>(${esc(other.name)})</small>` : ''}</button>`;
        }).join('')}</div>
        <div class="row between"><button class="btn ghost" value="cancel">Avbryt</button><button type="button" class="btn primary" data-reg-save>${h ? 'Spara ändringen' : 'Lägg in i schemat'}</button></div>
      </form>`;
    };
    m.onchange = e => {
      const f = e.target.dataset.reg;
      if (f === 'date') st.date = e.target.value;
      if (f === 'note') st.note = e.target.value;
    };
    m.oninput = m.onchange;
    m.onclick = e => {
      const t = e.target;
      const rs = t.closest('[data-reg-status]'); if (rs) { st.planned = rs.dataset.regStatus === '1'; draw(); return; }
      const rr = t.closest('[data-reg-room]'); if (rr) { active = rr.dataset.regRoom; draw(); return; }
      const sb = t.closest('[data-reg-student]');
      if (sb) { const id = sb.dataset.regStudent; if (where.get(id) === active) where.delete(id); else where.set(id, active); draw(); return; }
      if (t.closest('[data-reg-save]')) {
        const inRoom = new Set(where.keys());
        const groups = [];
        locs.forEach(l => {
          const ids = k.students.filter(s => where.get(s.id) === l.id).map(s => s.id);
          if (!ids.length) return;
          // Behåll grupperna från lottningen; nytillkomna elever blir en egen rad
          const kept = h ? h.groups.filter(g => g.loc === l.id).map(g => ({ name: g.name, studentIds: g.studentIds.filter(id => ids.includes(id)), loc: l.id })).filter(g => g.studentIds.length) : [];
          const covered = new Set(kept.flatMap(g => g.studentIds));
          const extra = ids.filter(id => !covered.has(id));
          groups.push(...kept);
          if (extra.length) groups.push({ name: '', studentIds: extra, loc: l.id });
        });
        if (h) {
          h.groups.filter(g => g.loc === MAIN).forEach(g => groups.push({ name: g.name, studentIds: g.studentIds.filter(id => !inRoom.has(id)), loc: MAIN }));
          const placed = new Set(groups.flatMap(g => g.studentIds));
          const was = new Set(h.groups.flatMap(g => g.studentIds));
          const back = k.students.filter(s => was.has(s.id) && !placed.has(s.id)).map(s => s.id);
          if (back.length) groups.push({ name: '', studentIds: back, loc: MAIN });
          h.groups = groups.filter(g => g.studentIds.length);
          h.date = st.date; h.note = st.note.trim();
          if (!h.planned) clearPromises(h);
          toast('Tillfället är ändrat.');
        } else {
          const rest = k.students.filter(s => !inRoom.has(s.id)).map(s => s.id);
          if (rest.length) groups.push({ name: '', studentIds: rest, loc: MAIN });
          const roomRef = { classId: c.classId, roomId: r.id, unavailable: [], caps: {} };
          const e2 = makeEntry(roomRef, r, groups, { date: st.date, note: st.note.trim(), planned: st.planned });
          S.gr.history.push(e2);
          if (!st.planned) clearPromises(e2);
          toast(st.planned ? 'Tillfället är inlagt i planen.' : 'Tillfället är registrerat i schemat.');
        }
        save(); m.close(); return;
      }
    };
    m.onclose = () => { m.onclick = null; m.onchange = null; m.oninput = null; render(); };
    draw();
    if (!m.open) m.showModal();
  }

  // ---------- Elever som inte får sitta i grupprum just nu ----------
  // Flyttar eleven till klassrummet i alla kommande tillfällen (samma grupp, men i klassrummet)
  function benchInPlan(classId, sid) {
    let n = 0;
    ordered(classId).plan.forEach(h => {
      const g = h.groups.find(x => x.loc !== MAIN && x.studentIds.includes(sid));
      if (!g) return;
      g.studentIds = g.studentIds.filter(x => x !== sid);
      const m = h.groups.find(x => x.loc === MAIN && x.name === g.name);
      if (m) m.studentIds.push(sid); else h.groups.push({ name: g.name, studentIds: [sid], loc: MAIN });
      h.groups = h.groups.filter(x => x.studentIds.length);
      n++;
    });
    return n;
  }
  function setBan(classId, sid, on) {
    const { klass, save, toast } = B();
    const k = klass(classId); const s = k && k.students.find(x => x.id === sid);
    if (!s) return;
    if (on) {
      s.grBan = true; delete s.grPromise;
      const n = benchInPlan(classId, sid);
      toast(`${s.name} sitter inte i grupprum tills vidare.${n ? ` Flyttad till klassrummet i ${n} kommande ${n === 1 ? 'tillfälle' : 'tillfällen'}.` : ''}`);
    } else {
      delete s.grBan;
      toast(`${s.name} kan lottas till grupprum igen från nästa lottning. Planen som redan finns ändras inte.`);
    }
    save();
  }
  // Grupper med en elev som inte får sitta i grupprum: eleven stannar i klassrummet, gruppen går
  function benchBanned(k, groups) {
    const ban = new Set(k.students.filter(s => s.grBan).map(s => s.id));
    if (!ban.size) return groups;
    const out = [];
    groups.forEach(g => {
      if (g.loc === MAIN) { out.push(g); return; }
      const keep = g.studentIds.filter(id => !ban.has(id)), out2 = g.studentIds.filter(id => ban.has(id));
      if (keep.length) out.push({ ...g, studentIds: keep });
      if (out2.length) out.push({ name: g.name, studentIds: out2, loc: MAIN });
    });
    return out;
  }

  // ---------- Flytta elever mellan grupper i en plan som redan finns ----------
  function openMoveDialog(k) {
    const { esc, save, toast, render } = B();
    const { plan } = ordered(k.id);
    if (!plan.length) { toast('Det finns ingen plan att ändra.'); return; }
    const names = () => [...new Set(ordered(k.id).plan.flatMap(h => h.groups.map(g => g.name)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'sv'));
    const dateTxt = (h, i) => (h.date ? longDay(h.date) : `Tillfälle ${i + 1}`);
    // Förval: nästa tillfälle som inte har passerat
    const firstUp = plan.find(h => !h.date || h.date >= today()) || plan[0];
    const st = { sel: new Set(), from: firstUp.id, log: [] };
    const sName = id => (k.students.find(x => x.id === id) || {}).name || '?';
    const fromEntry = () => plan.find(h => h.id === st.from) || plan[0];
    // Grupperna och deras elever vid det valda tillfället
    const groupsAt = () => { const h = fromEntry(); return names().map(n => ({ name: n, ids: h.groups.filter(g => g.name === n).flatMap(g => g.studentIds) })); };
    const groupOf = sid => { const g = fromEntry().groups.find(x => x.studentIds.includes(sid)); return g ? g.name : ''; };
    const m = $('#modal');
    const draw = () => {
      const students = k.students.slice().sort((a, b) => a.name.localeCompare(b.name, 'sv'));
      const gs = groupsAt();
      const selNames = [...st.sel].map(sName);
      m.innerHTML = `<form method="dialog" class="modal reg-dialog mv-dialog">
        <h3>Flytta elever mellan grupper – ${esc(k.name)}</h3>
        <p class="small muted">Planen ligger kvar: grupperna har samma rum och datum som förut. Bara de elever du flyttar byter grupp, från och med det tillfälle du väljer.</p>
        <label class="field">Från och med <select data-mv-from>${plan.map((h, i) => `<option value="${h.id}" ${st.from === h.id ? 'selected' : ''}>${esc(dateTxt(h, i))}${h.date && h.date < today() ? ' (passerat)' : ''}</option>`).join('')}</select></label>
        <b class="small">1. Markera en eller flera elever</b>
        <div class="chips reg-chips">${students.map(s => { const g = groupOf(s.id); return `<button type="button" class="chip ${st.sel.has(s.id) ? 'on' : ''}" data-mv-student="${s.id}">${st.sel.has(s.id) ? '✓ ' : ''}${esc(s.name)}${g ? ` <small>(${esc(g.replace('Grupp ', ''))})</small>` : ''}</button>`; }).join('')}</div>
        <b class="small">2. Klicka på gruppen de ska flyttas till</b> ${st.sel.size ? `<span class="small">– ${esc(selNames.join(', '))}</span>` : '<span class="small muted">– markera först minst en elev</span>'}
        <div class="mv-groups">${gs.map(g => `<button type="button" class="mv-group ${st.sel.size ? '' : 'off'}" data-mv-to="${esc(g.name)}" ${st.sel.size ? '' : 'disabled'}>
            <b>${esc(g.name)}</b> <span class="small muted">(${g.ids.length})</span>
            <span class="mv-members small">${g.ids.length ? g.ids.map(id => `<span class="${st.sel.has(id) ? 'sel' : ''}">${esc(sName(id))}</span>`).join(', ') : '<i>tom</i>'}</span>
          </button>`).join('')}</div>
        ${st.log.length ? `<div class="mv-log small"><b>Flyttade:</b><ul>${st.log.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        <div class="row between"><span class="small muted">Grupperna visas som de ser ut vid det valda tillfället.</span><button class="btn" value="cancel">Klar</button></div>
      </form>`;
    };
    const moveTo = to => {
      const start = plan.findIndex(h => h.id === st.from);
      const ids = [...st.sel];
      let n = 0;
      plan.slice(Math.max(0, start)).forEach(h => {
        ids.forEach(sid => {
          const s = k.students.find(x => x.id === sid) || {};
          h.groups.forEach(g => { g.studentIds = g.studentIds.filter(x => x !== sid); });
          let g = h.groups.find(x => x.name === to && !(s.grBan && x.loc !== MAIN));
          if (!g) { const ref = h.groups.find(x => x.name === to); g = { name: to, studentIds: [], loc: ref && !s.grBan ? ref.loc : MAIN }; h.groups.push(g); }
          g.studentIds.push(sid);
        });
        h.groups = h.groups.filter(x => x.studentIds.length);
        n++;
      });
      // Samma ändring i grupperna som används vid nästa lottning
      const c = B().S.gr.cur;
      if (c && c.classId === k.id) {
        (c.groups || []).forEach(g => { g.studentIds = g.studentIds.filter(x => !st.sel.has(x)); });
        const cg = (c.groups || []).find(g => g.name === to); if (cg) cg.studentIds.push(...ids);
        changed(c);
      }
      const who = ids.map(sName).join(', ');
      st.log.push(`${who} → ${to} (${n} ${n === 1 ? 'tillfälle' : 'tillfällen'})`);
      save(); toast(`${who} ${ids.length === 1 ? 'är flyttad' : 'är flyttade'} till ${to}.`);
      st.sel.clear(); draw();
    };
    m.onchange = e => { if (e.target.matches('[data-mv-from]')) { st.from = e.target.value; draw(); } };
    m.onclick = e => {
      const t = e.target;
      const sb = t.closest('[data-mv-student]'); if (sb) { const id = sb.dataset.mvStudent; if (st.sel.has(id)) st.sel.delete(id); else st.sel.add(id); draw(); return; }
      const tb = t.closest('[data-mv-to]'); if (tb && st.sel.size) { moveTo(tb.dataset.mvTo); return; }
    };
    m.onclose = () => { m.onclick = null; m.onchange = null; render(); };
    draw();
    if (!m.open) m.showModal();
  }

  // ---------- Rendering ----------
  function render(v) {
    const { S, esc, klass, room, roomGrid, ui } = B();
    if (!S.classes.length || !S.rooms.length) {
      v.innerHTML = `<section class="card empty"><h2>Grupprum</h2>
        <p>Här delar du in klassen i grupper och lottar vilken grupp som får sitta i vilket grupprum. Du behöver först ett <b>klassrum</b> (med grupprum kopplade till sig) och en <b>klass</b>.</p>
        <div class="row wrap gap"><button class="btn primary" data-go="klassrum">Skapa klassrum</button><button class="btn" data-go="klasser">Skapa klass</button></div></section>`;
      return;
    }
    const c = cur();
    const k = klass(c.classId), r = room(c.roomId);
    const p = sourcePlacement(c);
    const locs = locations(c, r);
    const avail = locs.filter(l => l.available);
    const st = stats(c.classId, null, true);   // bara genomförda – för schemat
    const stAll = stats(c.classId);            // genomförda + planerade
    const { plan } = ordered(c.classId);
    const sById = new Map(k.students.map(s => [s.id, s]));
    const nm = id => sById.get(id)?.name || '?';
    const locName = id => locs.find(l => l.id === id)?.name || st.names[id] || '(borttaget rum)';
    const inGroup = new Map();
    c.groups.forEach(g => g.studentIds.forEach(id => inGroup.set(id, g)));
    const present = k.students.filter(s => !c.absent.includes(s.id));
    const pool = present.filter(s => !inGroup.has(s.id));
    const opt = (val, curV, text) => `<option value="${esc(val)}" ${val === curV ? 'selected' : ''}>${esc(text)}</option>`;
    const gcol = g => COLORS[g.color % COLORS.length];

    // Källor
    const results = S.results.filter(x => x.classId === c.classId && room(x.roomId));
    const hasCurrent = S.current && S.current.classId === c.classId && room(S.current.roomId) && Object.keys(S.current.assignment || {}).length;
    const srcOpts = opt('', c.sourceId, 'Ingen – bara klassrum') +
      (hasCurrent ? opt('current', c.sourceId, 'Aktuell lottning (fliken Lottning)') : '') +
      results.map(x => opt(x.id, c.sourceId, x.name)).join('');

    // Rum idag
    const capTxt = l => (l.cap == null ? 'alla' : l.cap);
    const totalCap = avail.reduce((a, l) => a + (l.cap == null ? Infinity : l.cap), 0);
    const locRow = locs.map(l => `
      <div class="loc ${l.available ? '' : 'off'}">
        <button class="loc-toggle" data-gloc="${l.id}" ${l.main ? 'disabled' : ''} title="${l.main ? 'Klassrummet är alltid tillgängligt' : 'Klicka för att växla ledigt/upptaget'}">
          ${esc(l.name)}<small>${l.main ? 'alltid' : l.available ? 'ledigt' : 'upptaget'}</small></button>
        <label title="Max antal grupper i rummet idag">max <input type="number" min="1" max="20" value="${l.cap == null ? '' : l.cap}" placeholder="alla" data-gcap="${l.id}" ${l.available ? '' : 'disabled'}></label>
      </div>`).join('');

    // Karta
    const seatHTML = seatId => {
      const sid = p.assignment[seatId];
      if (!sid || !sById.has(sid) || c.absent.includes(sid)) return '<div class="seat empty gempty"></div>';
      const g = inGroup.get(sid);
      return `<div class="seat filled gseat ${g ? 'ing' : ''} ${g && g.id === c.active ? 'act' : ''}" data-gstudent="${sid}" ${g ? `style="--gc:${gcol(g)}"` : ''}>` +
        `<span class="nm">${esc(nm(sid))}</span>${g ? `<span class="gtag">${esc(g.name.replace('Grupp ', ''))}</span>` : ''}</div>`;
    };

    // Gruppkort
    const cards = c.groups.map(g => {
      const locOk = g.loc && avail.some(l => l.id === g.loc);
      return `<div class="gcard ${g.id === c.active ? 'active' : ''}" data-ggroup="${g.id}" style="--gc:${gcol(g)}">
        <div class="gcard-head"><span class="gdot"></span><b>${esc(g.name)}</b><span class="muted small">${g.studentIds.length} st</span>
          <button class="icon danger" data-gdel="${g.id}" title="Ta bort gruppen">×</button></div>
        <div class="chips">${g.studentIds.map(id => `<button class="chip gs" data-gstudent="${id}">${esc(nm(id))}</button>`).join('') || '<span class="muted small">Tom – klicka på elever för att lägga till.</span>'}</div>
        <label class="small muted row">Rum <select data-gassign="${g.id}">${opt('', locOk ? g.loc : '', '– inte lottat –')}${avail.map(l => opt(l.id, locOk ? g.loc : '', l.name)).join('')}</select></label>
      </div>`;
    }).join('');

    // Resultat
    const active = c.groups.filter(g => g.studentIds.length);
    const allPlaced = active.length && active.every(g => g.loc && avail.some(l => l.id === g.loc));
    let resultHTML = '';
    if (allPlaced) {
      const prev = stats(c.classId, c.savedId, true); // jämför med de genomförda tillfällena
      const notes = [];
      active.forEach(g => g.studentIds.forEach(sid => {
        const s = sById.get(sid), here = locs.find(l => l.id === g.loc);
        if (s.grStay && !here.main) notes.push(`${s.name} vill helst stanna i klassrummet men hamnade i ${here.name}.`);
        else if (s.grPromise && here.main) notes.push(`${s.name} är lovad grupprum men blev kvar i klassrummet.`);
        else if (!s.grStay && !here.main && prev.last.get(sid) === g.loc) notes.push(`${s.name} satt i ${here.name} förra gången också.`);
      }));
      const over = avail.filter(l => l.cap != null && active.filter(g => g.loc === l.id).length > l.cap);
      over.forEach(l => notes.push(`${l.name} har fler grupper än max (${l.cap}).`));
      resultHTML = `
        <div class="locs-result">${avail.map(l => {
          const here = active.filter(g => g.loc === l.id);
          return `<div class="lres ${l.main ? 'main' : ''}"><h4>${esc(l.name)}</h4>${here.map(g =>
            `<div><span class="gdot" style="--gc:${gcol(g)}"></span> <b>${esc(g.name)}:</b> ${g.studentIds.map(id => esc(nm(id))).join(', ')}</div>`).join('') || '<div class="muted">–</div>'}</div>`;
        }).join('')}</div>
        ${notes.length ? `<ul class="notes small">${notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="small good-text">✓ Ingen hamnade i samma grupprum som förra gången.</p>'}
        <div class="row wrap gap save-row no-print">
          <label class="field">Datum <span class="muted small">(kan lämnas tomt)</span><input type="date" id="g-date" value="${today()}"></label>
          <label class="field grow">Anteckning (valfri) <input id="g-note" placeholder="t.ex. Lektion 2 – skrivuppgift"></label>
          ${c.savedId ? '<span class="good-text small"><b>✓ Sparat i schemat</b></span>' : `<button class="btn primary" data-gaction="save" title="Tillfället har varit – räknas in i rättvisan">✓ Spara som genomfört</button>
            <button class="btn" data-gaction="save-plan" title="Lägg tillfället sist i planen för kommande lektioner">📅 Lägg till i planen</button>`}
        </div>`;
    } else if (active.length) {
      resultHTML = '<p class="hint">Tryck på <b>Lotta rum</b> – eller välj rum för varje grupp själv i grupprutorna.</p>';
    }

    // Cirkulationsschema: hur många gånger varje elev suttit var (genomförda, + planerade inom parentes)
    const locIds = locs.map(l => l.id);
    stAll.count.forEach(m => Object.keys(m).forEach(id => { if (!locIds.includes(id)) locIds.push(id); }));
    Object.assign(st.names, stAll.names);
    let sched = '<p class="muted">Inga genomförda tillfällen ännu.</p>';
    if (st.hist.length || plan.length) {
      const rowsH = k.students.map(s => {
        const m = st.count.get(s.id) || {}, ma = stAll.count.get(s.id) || {};
        const totGR = Object.entries(m).filter(([id]) => id !== MAIN).reduce((a, [, n]) => a + n, 0);
        const totAll = Object.entries(ma).filter(([id]) => id !== MAIN).reduce((a, [, n]) => a + n, 0);
        const last = st.last.get(s.id);
        const plus = (a2, b2) => (b2 > a2 ? ` <span class="planned-n" title="planerat">+${b2 - a2}</span>` : '');
        return `<tr><td>${esc(s.name)}${s.grStay ? ' <span class="muted small" title="Stannar hellre i klassrummet">⌂</span>' : ''}${s.grPromise ? ' <span class="small" title="Lovad grupprum">★</span>' : ''}</td>
          ${locIds.map(id => { const n = m[id] || 0, na = ma[id] || 0; return `<td class="c ${n || na ? '' : 'zero'} ${last === id ? 'last' : ''}">${n}${plus(n, na)}</td>`; }).join('')}
          <td class="c"><b>${totGR}</b>${plus(totGR, totAll)}</td>
          <td class="small muted">${last ? esc(locName(last)) + (st.lastDate.get(s.id) ? ', ' + fmtDay(st.lastDate.get(s.id)) : '') : '–'}</td></tr>`;
      }).join('');
      sched = `<div class="table-wrap"><table class="list-table sched"><thead><tr><th>Elev</th>${locIds.map(id => `<th class="c">${esc(locName(id))}</th>`).join('')}<th class="c">Grupprum totalt</th><th>Senast</th></tr></thead><tbody>${rowsH}</tbody></table></div>
        <p class="muted small">Siffrorna visar hur många gånger eleven suttit på varje plats. Markerad ruta = där eleven satt senast.${plan.length ? ' <span class="planned-n">+1</span> = planerat men inte genomfört än.' : ''}</p>`;
    }

    // Planen: kommande och genomförda tillfällen
    // "Nästa" = första planerade lektionen från och med idag (eller utan datum)
    const nextPlanId = (plan.find(h => !h.date || h.date >= today()) || {}).id;
    const multiRoomApp = new Set(plan.concat(st.hist).map(h => h.roomId)).size > 1;
    const entryRow = (h, i, isPlan) => {
      const er = entryRooms(h, nm, locName);
      const roomsTxt = [...er.byLoc.entries()].filter(([loc]) => loc !== MAIN)
        .map(([loc, gs]) => `<div><b>${esc(er.name(loc))}:</b> ${gs.map(g => `${g.name ? `<span class="muted">${esc(g.name)}</span> ` : ''}${g.studentIds.map(id => esc(nm(id))).join(', ')}`).join(' · ')}</div>`).join('') || '<div class="muted">Alla i klassrummet</div>';
      const mainGs = (er.byLoc.get(MAIN) || []).filter(g => g.name);
      const mainTxt = er.byLoc.size > 1 && mainGs.length ? `<div class="muted" title="${esc(mainGs.map(g => `${g.name}: ${g.studentIds.map(id => nm(id)).join(', ')}`).join('\n'))}">Klassrummet: ${mainGs.map(g => esc(g.name)).join(', ')}</div>` : '';
      const isNext = isPlan && h.id === nextPlanId;
      const overdue = isPlan && h.date && h.date < today();
      return `<div class="plan-row ${isNext ? 'next' : ''} ${isPlan ? 'planned' : 'done'} ${overdue ? 'overdue' : ''}">
        <div class="pr-date"><input type="date" data-ghdate="${h.id}" value="${esc(h.date || '')}" title="Ändra datum">
          <span class="small">${h.date ? esc(longDay(h.date)) : isPlan ? `Tillfälle ${i + 1}` : 'utan datum'}</span>
          ${isNext ? '<span class="tag next-tag">Nästa</span>' : ''}${overdue ? '<span class="tag warn-tag" title="Datumet har passerat – markera som genomfört, skjut fram eller ta bort">Passerat</span>' : ''}${multiRoomApp && room(h.roomId) ? `<div class="small muted">${esc(room(h.roomId).name)}</div>` : ''}${h.note ? `<div class="small muted">${esc(h.note)}</div>` : ''}</div>
        <div class="pr-groups small">${roomsTxt}${mainTxt}</div>
        <div class="pr-acts">${isPlan ? `<button class="btn small-btn" data-gpdone="${h.id}" title="Tillfället har varit – flytta det till genomförda">✓ Genomfört</button>
          <button class="btn small-btn" data-gppost="${h.id}" title="Lektionen föll bort, eller några grupper kunde inte sitta i grupprum – skjut fram dem">↷ Skjut fram</button>
          <button class="icon" data-gpmove="${h.id}" data-dir="-1" title="Flytta upp" ${i === 0 ? 'disabled' : ''}>↑</button><button class="icon" data-gpmove="${h.id}" data-dir="1" title="Flytta ner" ${i === plan.length - 1 ? 'disabled' : ''}>↓</button>` : ''}
          ${!isPlan && slotsOf(h).length ? `<button class="icon" data-gppost="${h.id}" title="Någon grupp fick inte sitta i grupprummet – ge den nästa plats i planen">↷</button>` : ''}<button class="icon" data-ghedit="${h.id}" title="Ändra vilka som sitter var">✎</button><button class="icon danger" data-ghdel="${h.id}" title="Ta bort tillfället">×</button></div>
      </div>`;
    };
    let lastW = null;
    const weekHead = h => {
      if (!h.date) return '';
      const w = isoWeek(h.date).week;
      if (w === lastW) return '';
      lastW = w; return `<div class="week-head">Vecka ${w}</div>`;
    };
    const planHtml = plan.length ? plan.map((h, i) => weekHead(h) + entryRow(h, i, true)).join('')
      : '<p class="muted small">Inga planerade tillfällen. Lotta rum ovan och välj <b>Lägg till i planen</b>, eller använd <b>Planera flera tillfällen framåt</b>.</p>';
    const doneList = st.hist.slice().reverse();
    const doneHtml = doneList.length ? doneList.map((h, i) => entryRow(h, i, false)).join('') : '<p class="muted small">Inga genomförda tillfällen ännu. Har grupprummen redan använts kan du lägga in de tillfällena med <b>+ Registrera tidigare tillfälle</b>.</p>';

    const lastEntry = st.hist[st.hist.length - 1];
    const sizeOpt = (n, sel) => `<option value="${n}" ${n === sel ? 'selected' : ''}>${n}</option>`;

    v.innerHTML = `
      <section class="card">
        <div class="row wrap gap">
          <label class="field">Klass <select data-gfield="classId">${S.classes.map(x => opt(x.id, c.classId, x.name)).join('')}</select></label>
          <label class="field">Utgå från placering <select data-gfield="sourceId">${srcOpts}</select></label>
          <label class="field">Klassrum <select data-gfield="roomId" ${p ? 'disabled title="Bestäms av placeringen"' : ''}>${S.rooms.map(x => opt(x.id, c.roomId, x.name)).join('')}</select></label>
        </div>
        <div class="loc-row"><span class="small muted">Platser idag:</span>${locRow}</div>
        ${(r.groupRooms || []).length ? '' : `<p class="small">${esc(r.name)} har inga grupprum ännu. <button class="btn ghost" data-gaction="edit-room">Lägg till grupprum</button></p>`}
        <p class="muted small">${avail.length} ${avail.length === 1 ? 'plats' : 'platser'} att fördela grupperna på${totalCap === Infinity ? '' : ` · plats för ${totalCap} grupper`}. Klicka på ett rum för att markera det som upptaget idag; "max" ändrar bara för i dag.</p>
      </section>

      <section class="card">
        <div class="row between"><h2 class="h">Grupper</h2><span class="muted small">${c.groups.length} grupper · ${present.length - pool.length} av ${present.length} elever i grupp</span></div>
        <div class="row wrap gap tools-row">
          <button class="btn" data-gaction="new-group">+ Ny grupp</button>
          ${p ? `<span class="row">Från placeringen:
            <select id="g-size">${[['2', '2 – bänkkompisar'], ['3', 'ca 3'], ['4', 'ca 4'], ['6', 'ca 6'], ['cluster', 'bänkar som står ihop']].map(([v2, t]) => `<option value="${v2}" ${v2 === (openDetails.size || '4') ? 'selected' : ''}>${t}</option>`).join('')}</select>
            <button class="btn" data-gaction="from-placement">Skapa</button></span>` : ''}
          <span class="row">Slumpa grupper om <select id="g-rsize">${[2, 3, 4, 5, 6].map(n => sizeOpt(n, openDetails.rsize || 4)).join('')}</select><button class="btn" data-gaction="random-groups">Slumpa</button></span>
          ${(() => { const gl = groupingsOf(c.classId); return gl.length ? `<span class="row gap" title="Kopiera gruppindelningen från en tidigare lottning – samma grupper och namn. Sedan väljer du grupprum, dagar och datum som vanligt.">Samma grupper som <select id="g-prev">${gl.map((o, i) => `<option value="${i}">${esc(groupingLabel(o))}</option>`).join('')}</select><button class="btn" data-gaction="prev-groups">Hämta</button></span>` : ''; })()}
          ${c.groups.length ? '<button class="btn ghost danger" data-gaction="clear-groups">Töm grupper</button>' : ''}
        </div>
        <div class="row wrap gap gsets">
          ${c.groups.some(g => g.studentIds.length) ? '<button class="btn" data-gaction="save-groups" title="Spara grupperna med ett namn så att du kan hämta dem igen">💾 Spara grupperna</button>' : ''}
          ${groupSets(c.classId).length ? `<span class="row gap">Hämta sparade <select id="g-set">${groupSets(c.classId).slice().reverse().map(g => `<option value="${g.id}">${esc(g.name)} (${g.groups.length} gr.)</option>`).join('')}</select><button class="btn" data-gaction="load-groups">Hämta</button><button class="icon danger" data-gaction="del-groups" title="Ta bort den valda uppsättningen">×</button></span>` : ''}
        </div>
        <p class="hint">Klicka på en grupp för att välja den, och klicka sedan på elever${p ? ' – på kartan eller i listorna –' : ''} för att lägga till eller ta bort dem. Klickar du på en elev utan vald grupp skapas en ny grupp.</p>
        ${p ? `<div class="gmap">${roomGrid(r, { edit: false, seatHTML })}</div>` : ''}
        ${c.groups.length ? `<div class="groups">${cards}</div>` : ''}
        <div class="pool"><b class="small">Inte i någon grupp (${pool.length})</b>
          <div class="chips">${pool.map(s => `<button class="chip" data-gstudent="${s.id}">${esc(s.name)}</button>`).join('') || '<span class="muted small">Alla närvarande elever är i en grupp.</span>'}</div></div>
        <details class="add-box" data-gdetails="flags" ${openDetails.flags ? 'open' : ''}>
          <summary>Frånvarande, vill stanna kvar, inte i grupprum och löften${k.students.some(s => s.grBan) ? ` <span class="small">(⛔ ${k.students.filter(s => s.grBan).length})</span>` : ''}</summary>
          <div class="flag-block"><b class="small">Frånvarande idag</b><div class="chips">${k.students.map(s => `<button class="chip ${c.absent.includes(s.id) ? 'off' : ''}" data-gabsent="${s.id}">${esc(s.name)}</button>`).join('')}</div></div>
          <div class="flag-block"><b class="small">⌂ Stannar hellre i klassrummet</b> <span class="muted small">– lottas helst inte till grupprum och räknas inte in i rättvisan</span><div class="chips">${k.students.map(s => `<button class="chip ${s.grStay ? 'on' : ''}" data-gstay="${s.id}">${esc(s.name)}</button>`).join('')}</div></div>
          ${(() => { const ev = window.Elevlogg && window.Elevlogg.grEvents ? window.Elevlogg.grEvents(k.id) : new Map(); return `<div class="flag-block"><b class="small">⛔ Inte i grupprum just nu</b> <span class="muted small">– stannar i klassrummet medan gruppen går; flyttas också ut ur kommande tillfällen. Siffran är antal negativa händelser i grupprum i elevloggen.</span><div class="chips">${k.students.map(s => { const o = ev.get(s.id); return `<button class="chip ${s.grBan ? 'on' : ''}" data-gban="${s.id}">${esc(s.name)}${o && o.neg ? ` <small class="bad-text" title="Senast ${esc(o.last)}">⚠${o.neg}</small>` : ''}</button>`; }).join('')}</div></div>`; })()}
          <div class="flag-block"><b class="small">★ Lovad grupprum nästa gång</b> <span class="muted small">– går före i lottningen; försvinner när eleven fått ett grupprum och tillfället sparats</span><div class="chips">${k.students.map(s => `<button class="chip ${s.grPromise ? 'on' : ''}" data-gpromise="${s.id}">${esc(s.name)}</button>`).join('')}</div></div>
        </details>
      </section>

      <section class="card">
        <div class="row wrap gap"><button class="btn primary" data-gaction="lotta" ${active.length ? '' : 'disabled'}>🎲 Lotta rum</button>
          <span class="muted small">Ingen hamnar om möjligt i samma rum som förra gången, och den som suttit på ett ställe färre gånger går före.</span></div>
        ${resultHTML}
        ${active.length ? (() => {
          const mode = openDetails.pmode || 'weeks';
          const now = isoWeek(today());
          const days = k.grDays && k.grDays.length ? k.grDays : [];
          const wFrom = openDetails.wFrom || (now.week % 52) + 1;
          const wTo = openDetails.wTo || Math.min(52, wFrom + 2);
          const dates = days.length ? lessonDates(days, wFrom, wTo) : [];
          const taken = new Set(S.gr.history.filter(h => h.classId === c.classId && h.date).map(h => h.date));
          const fresh = dates.filter(d => !taken.has(d));
          const byWeek = new Map();
          dates.forEach(d => { const w = isoWeek(d).week; if (!byWeek.has(w)) byWeek.set(w, []); byWeek.get(w).push(d); });
          return `<details class="add-box plan-ahead" data-gdetails="ahead" ${openDetails.ahead ? 'open' : ''}><summary>📅 Planera flera lektioner framåt</summary>
          <p class="small muted">Appen lottar rum för de här grupperna för varje lektion i följd – varje gång med hänsyn till de föregående, så att grupperna turas om – och lägger in lektionerna i planen.</p>
          <div class="seg sm pmode">${[['weeks', 'Veckodagar och veckor'], ['count', 'Antal tillfällen']].map(([v2, l]) => `<button type="button" class="${mode === v2 ? 'on' : ''}" data-gpmode="${v2}">${l}</button>`).join('')}</div>
          ${mode === 'weeks' ? `
            <div class="row wrap gap pweeks">
              <div class="field"><span>Lektionsdagar för ${esc(k.name)}</span><div class="daypick">${['Mån', 'Tis', 'Ons', 'Tor', 'Fre'].map((l, i) => `<label class="daybox ${days.includes(i + 1) ? 'on' : ''}"><input type="checkbox" data-gday="${i + 1}" ${days.includes(i + 1) ? 'checked' : ''}>${l}</label>`).join('')}</div></div>
              <label class="field">Från vecka <input type="number" id="g-wfrom" min="1" max="53" value="${wFrom}" class="numin"></label>
              <label class="field">till vecka <input type="number" id="g-wto" min="1" max="53" value="${wTo}" class="numin"></label>
              <button class="btn primary" data-gaction="plan-weeks" ${fresh.length ? '' : 'disabled'}>Lotta ${fresh.length} ${fresh.length === 1 ? 'lektion' : 'lektioner'}</button>
            </div>
            ${days.length ? `<div class="lesson-setup">
              <div class="small"><b>Sal och lediga grupprum per lektion</b> <span class="muted">– klicka på ett grupprum för att markera att det inte brukar vara ledigt den dagen.</span></div>
              ${days.map(d => {
                const L = lessonSetup(k, c, d);
                const lc = locations(withSetup(c, L), L.room);
                const freeSlots = lc.filter(l => l.available).reduce((a2, l) => a2 + (l.cap == null ? 99 : l.cap), 0);
                const nGR = lc.filter(l => !l.main && l.available).length;
                return `<div class="ls-row">
                  <b class="ls-day">${WD[d - 1]}</b>
                  <label class="small">Sal <select data-glroom="${d}">${S.rooms.map(rr => `<option value="${rr.id}" ${rr.id === L.roomId ? 'selected' : ''}>${esc(rr.name)}</option>`).join('')}</select></label>
                  <span class="ls-rooms">${(L.room.groupRooms || []).length ? L.room.groupRooms.map(g => {
                    const on = !L.off.includes(g.id);
                    return `<label class="daybox gbox ${on ? 'on' : ''}" title="${on ? 'Ledigt – klicka om det inte brukar vara ledigt' : 'Inte ledigt – klicka för att göra det ledigt'}"><input type="checkbox" data-glavail="${d}" data-loc="${g.id}" ${on ? 'checked' : ''}>${on ? '' : '✕ '}${esc(g.name)}</label>`;
                  }).join('') : '<span class="small warn-text">Salen har inga grupprum</span>'}</span>
                  <span class="small ${freeSlots < active.length ? 'bad-text' : 'muted'}">${nGR} ${nGR === 1 ? 'grupprum' : 'grupprum'} ledigt${freeSlots < active.length ? ` – för lite plats för ${active.length} grupper` : ''}</span>
                </div>`;
              }).join('')}
            </div>` : ''}
            ${!days.length ? '<p class="small warn-text">Välj vilka dagar klassen har lektion. Appen kommer ihåg dagarna för klassen.</p>' : `<div class="pweek-prev small">${[...byWeek.entries()].map(([w, ds]) => `<div><b>v. ${w}</b> ${ds.map(d => `<span class="${taken.has(d) ? 'muted taken' : ''}" ${taken.has(d) ? 'title="Det finns redan ett tillfälle detta datum – hoppas över"' : ''}>${esc(longDay(d))}</span>`).join(' · ')}</div>`).join('')}</div>
              ${dates.length > fresh.length ? '<p class="small muted">Överstrukna datum har redan ett tillfälle och hoppas över.</p>' : ''}`}
            <p class="small muted">En lektion som faller bort tar du bort med × i planen – eller använder ↷ Skjut fram.</p>` : `
            <div class="row wrap gap">
              <label class="field">Antal tillfällen <input type="number" id="g-pn" min="1" max="20" value="${openDetails.pn || Math.max(2, Math.min(8, active.length))}" class="numin"></label>
              <label class="field">Första datum <span class="muted small">(valfritt)</span><input type="date" id="g-pstart" value="${(() => { const ld = [...plan].reverse().find(h => h.date); return ld ? addDays(ld.date, planStep(plan)) : ''; })()}"></label>
              <label class="field">Sedan var <input type="number" id="g-pint" min="1" max="60" value="${openDetails.pint || planStep(plan)}" class="numin"> dag</label>
              <button class="btn primary" data-gaction="plan-ahead">Planera</button>
            </div>`}
          </details>`;
        })() : ''}
      </section>

      <section class="card plan-card">
        <div class="row between wrap"><h2 class="h">Grupprumsplan – ${esc(k.name)}</h2>
          <div class="row wrap gap no-print">
            <button class="btn" data-gaction="reg-past">+ Registrera tidigare tillfälle</button>
            <button class="btn" data-gaction="move-student" ${plan.length ? '' : 'disabled'} title="Flytta enstaka elever till en annan grupp – planen ligger kvar">⇄ Flytta elev</button>
            <button class="btn" data-gaction="print-plan" ${plan.length || st.hist.length ? '' : 'disabled'}>🖨 Skriv ut planen</button>
            <button class="btn" data-gaction="copy-plan" ${plan.length || st.hist.length ? '' : 'disabled'}>📋 Kopiera planen</button>
          </div></div>
        <label class="check small no-print"><input type="checkbox" data-gwithdone ${openDetails.withDone ? 'checked' : ''}> Ta med genomförda tillfällen i utskrift och kopia</label>
        <h3 class="h3">Kommande (${plan.length})</h3>
        <div class="plan-list">${planHtml}</div>
        <details class="add-box" data-gdetails="hist" ${openDetails.hist ? 'open' : ''}><summary>Genomförda tillfällen (${st.hist.length})</summary><div class="plan-list">${doneHtml}</div></details>
      </section>

      <section class="card">
        <h2 class="h">Cirkulationsschema – ${esc(k.name)}</h2>
        ${sched}
      </section>`;

    v.querySelectorAll('details[data-gdetails]').forEach(d => d.addEventListener('toggle', () => { openDetails[d.dataset.gdetails] = d.open; }));
    const gs = $('#g-size', v); if (gs) gs.addEventListener('change', () => { openDetails.size = gs.value; });
    const rs = $('#g-rsize', v); if (rs) rs.addEventListener('change', () => { openDetails.rsize = +rs.value; });
    const pn = $('#g-pn', v); if (pn) pn.addEventListener('change', () => { openDetails.pn = +pn.value; });
    const pi = $('#g-pint', v); if (pi) pi.addEventListener('change', () => { openDetails.pint = +pi.value; });
  }

  // ---------- Händelser ----------
  function onClick(e) {
    const { S, save, render, toast, klass, room, ui } = B();
    const t = e.target;
    const c = cur();
    const k = klass(c.classId);
    const done = () => { save(); render(); return true; };
    const stu = id => k.students.find(s => s.id === id);

    const act = t.closest('[data-gaction]');
    if (act) {
      if (act.disabled) return true;
      const a = act.dataset.gaction;
      if (a === 'new-group') { c.active = newGroup(c, []).id; changed(c); return done(); }
      if (a === 'from-placement') {
        if (c.groups.some(g => g.studentIds.length) && !confirm('Ersätta grupperna du har nu?')) return true;
        const v2 = $('#g-size').value;
        fromPlacement(c, v2 === 'cluster' ? 'cluster' : +v2); return done();
      }
      if (a === 'random-groups') {
        if (c.groups.some(g => g.studentIds.length) && !confirm('Ersätta grupperna du har nu?')) return true;
        replaceGroups(c, mergeSingles(chunk(shuffle(presentIds(c)), +$('#g-rsize').value))); return done();
      }
      if (a === 'save-groups') {
        const k = B().klass(c.classId);
        const name = prompt('Namn på gruppuppsättningen:', `Grupper ${k ? k.name : ''} – ${new Date().toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}`);
        if (!name) return true;
        S.gr.groupSets = S.gr.groupSets || [];
        S.gr.groupSets.push({ id: B().uid(), classId: c.classId, name: name.trim(), created: new Date().toISOString(), sourceId: c.sourceId || '', roomId: c.roomId, groups: c.groups.filter(g => g.studentIds.length).map(g => ({ name: g.name, studentIds: [...g.studentIds] })) });
        done(); toast('Grupperna är sparade. Hämta dem igen under "Hämta sparade".'); return true;
      }
      if (a === 'load-groups' || a === 'del-groups') {
        const id = ($('#g-set') || {}).value;
        const set = (S.gr.groupSets || []).find(g => g.id === id);
        if (!set) return true;
        if (a === 'del-groups') { if (confirm(`Ta bort "${set.name}"?`)) { S.gr.groupSets = S.gr.groupSets.filter(g => g.id !== id); done(); } return true; }
        c.groups = set.groups.map(g => ({ id: B().uid(), name: g.name, studentIds: [...g.studentIds], loc: null }));
        c.active = null; c.savedId = null;
        done(); toast(`"${set.name}" är hämtad.`); return true;
      }
      if (a === 'prev-groups') {
        const o = groupingsOf(c.classId)[+(($('#g-prev') || {}).value || 0)];
        if (!o) return true;
        if (c.groups.some(g => g.studentIds.length) && !confirm('Ersätta grupperna du har nu?')) return true;
        const k2 = B().klass(c.classId), exists = new Set((k2 ? k2.students : []).map(x => x.id));
        c.groups = []; c.active = null;
        o.groups.forEach(g => { const ng = newGroup(c, g.ids.filter(id => exists.has(id))); ng.name = g.name; });
        c.groups = c.groups.filter(g => g.studentIds.length);
        changed(c);
        done(); toast(`Grupperna är hämtade (${o.groups.length} grupper). Välj grupprum och datum och lotta.`); return true;
      }
      if (a === 'last-groups') {
        const st = stats(c.classId, null, true), h = st.hist[st.hist.length - 1];
        if (c.groups.some(g => g.studentIds.length) && !confirm('Ersätta grupperna du har nu?')) return true;
        const pres = new Set(presentIds(c));
        replaceGroups(c, h.groups.map(g => g.studentIds.filter(id => pres.has(id)))); return done();
      }
      if (a === 'clear-groups') { if (!confirm('Ta bort alla grupper?')) return true; replaceGroups(c, []); return done(); }
      if (a === 'lotta') {
        const err = lotta(c, room(c.roomId));
        if (err) { toast(err); return true; }
        done(); toast('Rummen är lottade!'); return true;
      }
      if (a === 'save' || a === 'save-plan') {
        const planned = a === 'save-plan';
        const date = ($('#g-date') || {}).value || '';
        const note = (($('#g-note') || {}).value || '').trim();
        const entry = makeEntry(c, room(c.roomId), c.groups.filter(g => g.studentIds.length), { date, note, planned });
        S.gr.history.push(entry);
        if (!planned) clearPromises(entry);
        c.savedId = entry.id;
        done(); toast(planned ? 'Tillfället är inlagt sist i planen.' : 'Tillfället är sparat i cirkulationsschemat.'); return true;
      }
      if (a === 'plan-ahead') {
        const n = Math.max(1, Math.min(20, parseInt(($('#g-pn') || {}).value, 10) || 1));
        const every = Math.max(1, Math.min(60, parseInt(($('#g-pint') || {}).value, 10) || 7));
        const start = ($('#g-pstart') || {}).value || '';
        openDetails.pn = n; openDetails.pint = every;
        const err = planAhead(c, room(c.roomId), n, start, every);
        if (err) { toast(err); return true; }
        openDetails.ahead = false;
        done(); toast(`${n} ${n === 1 ? 'tillfälle är' : 'tillfällen är'} inlagda i planen.`); return true;
      }
      if (a === 'plan-weeks') {
        const days = k.grDays || [];
        const dates = lessonDates(days, openDetails.wFrom || (isoWeek(today()).week % 52) + 1, openDetails.wTo || Math.min(52, (openDetails.wFrom || (isoWeek(today()).week % 52) + 1) + 2));
        const taken = new Set(S.gr.history.filter(h => h.classId === c.classId && h.date).map(h => h.date));
        const fresh = dates.filter(d => !taken.has(d));
        if (!fresh.length) { toast('Inga nya lektionsdatum att lotta.'); return true; }
        const err = planDates(c, room(c.roomId), fresh, d => lessonSetup(k, c, weekdayOf(d)));
        if (err) { toast(err); done(); return true; }
        openDetails.ahead = false;
        done(); toast(`${fresh.length} lektioner är lottade och inlagda i planen.`); return true;
      }
      if (a === 'reg-past') { openEntryDialog(null); return true; }
      if (a === 'print-plan') { printPlan(k, !!openDetails.withDone); return true; }
      if (a === 'copy-plan') { copyPlan(k, !!openDetails.withDone); return true; }
      if (a === 'move-student') { openMoveDialog(k); return true; }
      if (a === 'edit-room') { ui.roomId = c.roomId; ui.tab = 'klassrum'; render(); return true; }
      return true;
    }

    const loc = t.closest('[data-gloc]');
    if (loc) {
      const id = loc.dataset.gloc;
      c.unavailable = c.unavailable.includes(id) ? c.unavailable.filter(x => x !== id) : [...c.unavailable, id];
      c.groups.forEach(g => { if (g.loc === id && c.unavailable.includes(id)) g.loc = null; });
      changed(c); return done();
    }
    const del = t.closest('[data-gdel]');
    if (del) {
      c.groups = c.groups.filter(g => g.id !== del.dataset.gdel);
      changed(c); return done();
    }
    const hdel = t.closest('[data-ghdel]');
    if (hdel) {
      const h = S.gr.history.find(x => x.id === hdel.dataset.ghdel);
      if (!confirm(`Ta bort tillfället ${fmtDay(h.date)} från schemat?`)) return true;
      S.gr.history = S.gr.history.filter(x => x !== h);
      if (c.savedId === h.id) c.savedId = null;
      return done();
    }
    const pm = t.closest('[data-gpmode]');
    if (pm) { openDetails.pmode = pm.dataset.gpmode; render(); return true; }
    const gpd = t.closest('[data-gpdone]');
    if (gpd) {
      const h = S.gr.history.find(x => x.id === gpd.dataset.gpdone);
      delete h.planned; delete h.order;
      if (!h.date) h.date = today();
      clearPromises(h);
      toast('Tillfället är markerat som genomfört.'); return done();
    }
    const gpp = t.closest('[data-gppost]');
    if (gpp) {
      const h = S.gr.history.find(x => x.id === gpp.dataset.gppost);
      openPostponeDialog(h); return true;
    }
    const gpm = t.closest('[data-gpmove]');
    if (gpm) { movePlan(S.gr.history.find(x => x.id === gpm.dataset.gpmove), +gpm.dataset.dir); return done(); }
    const ged = t.closest('[data-ghedit]');
    if (ged) { openEntryDialog(ged.dataset.ghedit); return true; }
    const sb = t.closest('[data-gstudent]');
    if (sb) { clickStudent(c, sb.dataset.gstudent); return done(); }
    const ab = t.closest('[data-gabsent]');
    if (ab) {
      const id = ab.dataset.gabsent;
      if (c.absent.includes(id)) c.absent = c.absent.filter(x => x !== id);
      else { c.absent.push(id); c.groups.forEach(g => { g.studentIds = g.studentIds.filter(x => x !== id); }); }
      changed(c); return done();
    }
    const sy = t.closest('[data-gstay]');
    if (sy) { const s = stu(sy.dataset.gstay); s.grStay = !s.grStay; if (s.grStay) delete s.grPromise; return done(); }
    const bn = t.closest('[data-gban]');
    if (bn) { const s = stu(bn.dataset.gban); setBan(c.classId, s.id, !s.grBan); return done(); }
    const pr = t.closest('[data-gpromise]');
    if (pr) { const s = stu(pr.dataset.gpromise); s.grPromise = !s.grPromise; if (s.grPromise) delete s.grStay; return done(); }
    const card = t.closest('[data-ggroup]');
    if (card) {
      if (t.closest('select, input, label, option')) return true;
      c.active = c.active === card.dataset.ggroup ? null : card.dataset.ggroup;
      return done();
    }
    return false;
  }

  function onChange(e) {
    const { save, render, room, clamp } = B();
    const t = e.target;
    const c = cur();
    if (t.matches('[data-gfield]')) {
      const f = t.dataset.gfield;
      if (f === 'classId') {
        // Varje klass har kvar sina grupper, placering och rum när du byter klass och kommer tillbaka
        const { S } = B();
        S.gr.perClass = S.gr.perClass || {};
        if (c.classId) S.gr.perClass[c.classId] = snapshot(c);
        const back = S.gr.perClass[t.value];
        Object.assign(c, { classId: t.value, sourceId: '', groups: [], absent: [], active: null, unavailable: [], caps: {} }, back ? JSON.parse(JSON.stringify(back)) : {});
        c.savedId = null;
      }
      if (f === 'sourceId') {
        c.sourceId = t.value;
        const p = sourcePlacement(c);
        if (p) {
          if (p.roomId !== c.roomId) { c.unavailable = []; c.caps = {}; c.groups.forEach(g => { g.loc = null; }); }
          c.roomId = p.roomId; c.absent = [...p.absent];
        }
      }
      if (f === 'roomId') { c.roomId = t.value; c.unavailable = []; c.caps = {}; c.groups.forEach(g => { g.loc = null; }); }
      changed(c); save(); render(); return true;
    }
    if (t.matches('[data-gcap]')) {
      const n = parseInt(t.value, 10);
      if (n > 0) c.caps[t.dataset.gcap] = clamp(n, 1, 20); else delete c.caps[t.dataset.gcap];
      changed(c); save(); render(); return true;
    }
    if (t.matches('[data-ghdate]')) {
      const { S } = B();
      const h = S.gr.history.find(x => x.id === t.dataset.ghdate);
      if (h) { h.date = t.value || ''; save(); render(); }
      return true;
    }
    if (t.matches('[data-gwithdone]')) { openDetails.withDone = t.checked; return true; }
    if (t.matches('[data-gday]')) {
      const k = B().klass(c.classId);
      const d = +t.dataset.gday;
      const set = new Set(k.grDays || []);
      if (t.checked) set.add(d); else set.delete(d);
      k.grDays = [...set].sort();
      save(); render(); return true;
    }
    if (t.matches('[data-glroom], [data-glavail]')) {
      const k = B().klass(c.classId);
      const d = +(t.dataset.glroom || t.dataset.glavail);
      const cur0 = lessonSetup(k, c, d);
      k.grLessons = k.grLessons || {};
      const L = k.grLessons[d] = { roomId: cur0.roomId, off: [...cur0.off] };
      if (t.matches('[data-glroom]')) { L.roomId = t.value; L.off = []; }
      else { const id = t.dataset.loc; L.off = t.checked ? L.off.filter(x => x !== id) : [...L.off, id]; }
      save(); render(); return true;
    }
    if (t.matches('#g-wfrom, #g-wto')) {
      const n = clamp(parseInt(t.value, 10) || 1, 1, 53);
      if (t.id === 'g-wfrom') { openDetails.wFrom = n; if (!openDetails.wTo || openDetails.wTo < n) openDetails.wTo = Math.min(53, n + 2); } else openDetails.wTo = n;
      render(); return true;
    }
    if (t.matches('[data-gassign]')) {
      const g = c.groups.find(x => x.id === t.dataset.gassign);
      g.loc = t.value || null;
      changed(c); save(); render(); return true;
    }
    return !!t.closest('[data-gdetails], #g-size, #g-rsize, #g-date, #g-note, #g-pn, #g-pstart, #g-pint');
  }

  return { render, onClick, onChange, setBan };
})();
