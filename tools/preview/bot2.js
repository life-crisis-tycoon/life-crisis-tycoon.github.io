// Playtest bot v2 for the preview (never linked from the game). Plays one city like a sensible player and records what a player would live through:
// when each star comes, why runs fail, how often the game interrupts (pop-ups, banners, toasts, tips, voice lines), emergencies, raise requests,
// staff life events, and whether anyone walks through a wall (a room-to-room step away from any door) or gets stuck.
// Usage (preview console): const B = await import('./tools/preview/bot2.js'); const r = await B.sim('lagos', { days: 60 });
const mc = new MessageChannel(), waiters = []; mc.port1.onmessage = () => { const w = waiters.shift(); if (w) w(); };
const yieldNow = () => new Promise((r) => { waiters.push(r); mc.port2.postMessage(0); });
export async function sim(city, opt = {}) {
  const d = window.__dbg, maxDays = opt.days || 60; try { d.closeModal(); } catch (e) {}
  d.startNew(city); try { d.closeModal(); } catch (e) {} try { d.closeSheet(); } catch (e) {}
  const S = d.S; S.tut = -1; d.setSpeed(0);
  const ROOMS = d.ROOMS, P = d.PROBLEMS, C = d.CITIES[city], lvl = C.lvl || 0;
  const out = { city, days: [], ev: [], pop: [], stars: [], cross: [], stuck: 0, fail: null }; window.SIMR = out;
  const T = () => Math.round((S.day - 1) * 90 + (S.t || 0)); // game seconds since the start = real seconds at normal speed (90 s days)
  const E = (x) => out.ev.push([S.day, T(), x]);
  // ---- interruptions ----
  const cnt = { modal: {}, banner: 0, toast: 0, tip: 0, voice: 0, chat: 0, chatBy: {} };
  const AU = d.AU, ann = AU.announce; AU.announce = function (k, txt) { cnt.voice++; out.pop.push([T(), 'voice', k]); return ann.apply(this, arguments); };
  const ban = document.getElementById('banner'), toastEl = document.getElementById('toast');
  const mo = new MutationObserver(() => { if (ban.classList.contains('on') && !ban._on) { ban._on = 1; cnt.banner++; out.pop.push([T(), 'banner', (document.getElementById('bnFrom') || {}).textContent]); } if (!ban.classList.contains('on')) ban._on = 0; });
  mo.observe(ban, { attributes: true, attributeFilter: ['class'] });
  const mt = new MutationObserver(() => { if (toastEl.classList.contains('on')) { cnt.toast++; out.pop.push([T(), 'toast', toastEl.textContent.slice(0, 60)]); } }); mt.observe(toastEl, { childList: true, characterData: true, subtree: true });
  let chat0 = S.chat[0], tips0 = Object.keys(S.tips || {}).length;
  // ---- modal policy: what a reasonable player picks ----
  const modalTick = () => { const m = document.getElementById('modal'); if (!m.classList.contains('on')) return false; const box = document.getElementById('modalBox'); const h = (box.querySelector('h2') || {}).textContent || '?';
    const id = (sel) => box.querySelector(sel); let kind = 'info';
    if (id('#emYes')) kind = 'emergency'; else if (id('#rYes')) kind = 'raise'; else if (box.innerHTML.includes('💀')) kind = 'gameover';
    if (kind === 'gameover') { out.fail = { day: S.day, t: T(), why: [...box.querySelectorAll('li')].map((li) => li.textContent) }; return 'over'; }
    cnt.modal[kind === 'info' ? h.slice(0, 40) : kind] = (cnt.modal[kind === 'info' ? h.slice(0, 40) : kind] || 0) + 1; out.pop.push([T(), 'modal', kind, h.slice(0, 50)]);
    if (kind === 'emergency') { const ok = !/disabled/.test(id('#emYes').outerHTML) && !opt.noEm; E((ok ? 'accept ' : 'decline ') + 'em: ' + h); (ok ? id('#emYes') : id('#emNo')).click(); }
    else if (kind === 'raise') { E('raise: ' + h); (opt.refuseRaise ? id('#rNo') : id('#rYes')).click(); }
    else { const g = box.querySelector('button.btn.g:not([disabled])') || box.querySelector('button:not([disabled])'); if (g) g.click(); }
    if (m.classList.contains('on')) d.closeModal(); return true; };
  // ---- walking audit: a step from one room cell to another must pass within ~0.9 m of a door of each room ----
  const last = new Map(); const GW = d.gridDims()[0]; let auditN = 0;
  const audit = () => { const rid = d.gridRid, doors = d.gridDoors; const who = d.R.visitors.map((v) => ['v', v, v.av]).concat(d.R.staff.map((s) => ['s', s, s.av]));
    for (const [k, o, av] of who) { if (!av) continue; if (!Number.isFinite(av.position.x) || !Number.isFinite(av.position.z)) { if (!o._nan) { o._nan = 1; const L0 = last.get(o) || {}; out.nan = out.nan || []; if (out.nan.length < 8) out.nan.push({ day: S.day, t: T(), who: k === 'v' ? 'visitor ' + o.state + ' ' + o.prob : 'staff ' + o.data.role + ' mode=' + o.mode + ' at=' + o.at + ' task=' + (o.task && o.task.kind) + ' break=' + !!o.onBreak + ' away=' + (o.data.awayT > 0) + ' prevMode=' + L0.mode, last: [L0.x, L0.z] }); } continue; }
      if (!av.visible) continue; const p = av.position, [i, j] = d.ci(p.x, p.z), n = j * GW + i, r = rid[n] || 0, L = last.get(o);
      if (L && L.r !== r) { const near = (rr, x, z) => !rr || (doors[rr] && Math.hypot(x - doors[rr].x, z - doors[rr].z) < 0.95); const mx = (p.x + L.x) / 2, mz = (p.z + L.z) / 2, jump = Math.hypot(p.x - L.x, p.z - L.z);
        if (jump < 0.6 && (!near(L.r, mx, mz) || !near(r, mx, mz))) out.cross.push({ day: S.day, who: k === 'v' ? 'visitor ' + (o.prob || '') + ' ' + (o.state || '') : 'staff ' + o.data.role + ' ' + (o.mode || ''), from: L.r ? (S.rooms[L.r - 1] || {}).type : 'hall', to: r ? (S.rooms[r - 1] || {}).type : 'hall', x: +p.x.toFixed(2), z: +p.z.toFixed(2) }); }
      const moving = k === 'v' ? /walk|toLine|toShop|exit|toRoom|toDesk/.test(o.state || '') : o.mode === 'walk';
      const st = L && moving && Math.hypot(p.x - L.x, p.z - L.z) < 0.001 ? (L.still || 0) + 1 : 0; if (st === 150) { out.stuck++; if (out.stuck <= 5) out.cross.push({ stuck: true, day: S.day, who: k === 'v' ? 'visitor ' + o.state : 'staff ' + o.data.role + ' ' + o.mode, x: +p.x.toFixed(2), z: +p.z.toFixed(2) }); }
      last.set(o, { r, x: p.x, z: p.z, still: st, mode: k === 's' ? o.mode + '/' + o.at : o.state }); } };
  // ---- playing ----
  const place = (type, size) => { d.startPlace({ type, size }); const pr = d.placingR; if (!pr) return false; let ok = false;
    outer: for (const a of [0, Math.PI / 2]) for (let z = 6; z >= -30; z -= 0.5) for (let x = -24; x <= 24; x += 0.5) { pr.x = x; pr.z = z; pr.a = a; if (d.placeValid(pr)) { ok = true; break outer; } }
    if (ok) { d.placeShow(); d.endPlace(true); } else d.endPlace(false); try { d.closeSheet(); } catch (e) {} return ok; };
  const nRole = (role) => S.staff.filter((s) => s.role === role).length;
  const hire = (role) => { try { d.openHire(role); d.hire(opt.pick ?? 1, role); d.closeSheet(); E('hire ' + role); return true; } catch (e) { E('hireFail ' + role); return false; } };
  const bill = () => { try { return d.billInfo().total; } catch (e) { return 8000; } };
  const SIG = { wedding: 'wedding', roda: 'roda', tea: 'ahwa', lucha: 'lucha', yoga: 'yoga' };
  const sigRoom = C.goals.flat().map((g) => SIG[g[0]]).find(Boolean);
  const devCost = (k) => Math.round(({ social: 1500, parent: 2000, career: 2500, moving: 2500, glowup: 3000 })[k] * (1 + 0.1 * lvl) / 50) * 50;
  let lastStars = 0, dayPrev = S.day, think = 0, missPrev = {}, leftNoRoom = 0, leftOther = 0, leftPrev = S.left;
  const tick = () => {
    const B = bill(), built = new Set(S.rooms.map((r) => r.type));
    if (!opt.noCleaner && nRole('maint') < 1 + Math.floor(S.rooms.length / 4) && S.cash > B * 0.3) hire('maint');
    for (const r of S.rooms) { const role = ROOMS[r.type].role; if (!role) continue; const need = S.rooms.filter((x) => ROOMS[x.type].role === role).length; if (nRole(role) < need && S.cash > 1500) hire(role); }
    if (!(S.pepCd > 0)) { try { d.pepTalk(); } catch (e) {} }
    if (!opt.ignoreSick) for (const st of S.staff) if (st.sick && !(st.awayT > 0)) { try { d.epi.sendHome(st); E('send sick home ' + st.role); } catch (e) {} } // what the epidemic pop-up tells the player to do
    if (C.power && !S.gen && S.cash > 1500 + B * 0.5) { S.cash -= 1500; S.gen = true; E('buy generator'); }
    if (C.hot && !S.ac && S.cash > 2000 + B * 0.6) { S.cash -= 2000; S.ac = true; E('buy AC'); }
    // demand: what the people in the building came for
    const dem = {}; for (const v of d.R.visitors) { if (!v.prob || !P[v.prob]) continue; const rm = v.diag ? 'therapy' : P[v.prob].room; dem[rm] = (dem[rm] || 0) + 1; }
    for (const [k, n] of Object.entries(S.miss || {})) dem[k] = (dem[k] || 0) + n * 0.5;
    if (sigRoom && !built.has(sigRoom) && d.unlocked(sigRoom)) dem[sigRoom] = (dem[sigRoom] || 0) + 3; // the city's own room counts for a goal
    // development: a known ailment whose room still has to be developed in the lab
    if (S.known && !S.research.active) for (const k of ['social', 'parent', 'career', 'moving', 'glowup']) if (!(S.dev || []).includes(k) && (S.known || []).some((q) => P[q] && P[q].room === k) && built.has('lab') && nRole('researcher') && S.cash - devCost(k) > B * 0.5) { S.cash -= devCost(k); (S.devPaid = S.devPaid || {})['d_' + k] = 1; S.research.active = 'd_' + k; S.research.pts = 0; E('develop ' + k + ' $' + devCost(k)); break; }
    if (S.known && (S.known.length > 6 || S.day > 6) && !built.has('lab')) dem.lab = (dem.lab || 0) + 1.5;
    for (const [rm] of Object.entries(dem).sort((a, b) => b[1] - a[1])) { if (built.has(rm) || !ROOMS[rm] || !d.unlocked(rm)) continue; const c = d.roomCost(rm, 's'); if (S.cash - c > B * 0.5) { if (place(rm, 's')) { E('build ' + rm + ' $' + c); built.add(rm); break; } } }
    for (const rm of ['toilet', 'cafe', 'therapy', 'staffroom']) { if (built.has(rm) || !ROOMS[rm] || !d.unlocked(rm)) continue; const c = d.roomCost(rm, 's'); if (S.cash - c > B * 1.0) { if (place(rm, 's')) { E('build ' + rm); built.add(rm); break; } } }
    if (S.cash > B * 1.4 + 2000) { // grow
      const busy = Object.entries(dem).filter(([rm]) => built.has(rm) && ROOMS[rm] && ROOMS[rm].role).sort((a, b) => b[1] - a[1])[0]; const rm = busy ? busy[0] : (S.rooms.find((r) => ROOMS[r.type].role) || {}).type;
      if (rm) { const sz = S.rooms.filter((r) => r.type === rm).length >= 2 ? 'l' : 'm'; const c = d.roomCost(rm, sz);
        if (S.cash - c > B * 1.2) { if (place(rm, sz)) E('expand ' + rm + ' ' + sz + ' $' + c);
          else { for (let i = 0; i < d.lotCount(); i++) if (d.lotSt(i) === 'locked' && d.lotOpen(i) && S.cash - d.lotCost(i) > B * 1.0) { d.tapLot(i); const b = document.getElementById('buyLot'); if (b && !b.disabled) { b.click(); E('buy lot ' + i + ' $' + d.lotCost(i)); } try { d.closeSheet(); } catch (e) {} break; } } } } }
  };
  const t0 = performance.now();
  loop: while (S.day <= maxDays && S.stars < 3) {
    for (let i = 0; i < 150; i++) {
      d.step(0.1); think += 0.1; if (++auditN % 2 === 0) audit();
      const r = modalTick(); if (r === 'over') break loop;
      if (think > 3) { think = 0; tick(); }
      if (S.chat[0] !== chat0) { chat0 = S.chat[0]; cnt.chat++; const f = String(chat0.from).split(' ·')[0].slice(0, 24); cnt.chatBy[f] = (cnt.chatBy[f] || 0) + 1; }
      const tn = Object.keys(S.tips || {}).length; if (tn > tips0) { cnt.tip += tn - tips0; out.pop.push([T(), 'tip', Object.keys(S.tips).slice(tips0).join(',')]); tips0 = tn; }
      if (S.left > leftPrev) { const mm = Object.values(S.miss || {}).reduce((a, b) => a + b, 0), m0 = Object.values(missPrev).reduce((a, b) => a + b, 0); if (mm > m0) leftNoRoom += S.left - leftPrev; else leftOther += S.left - leftPrev; leftPrev = S.left; missPrev = { ...(S.miss || {}) }; } else if (Object.keys(S.miss || {}).length === 0) missPrev = {};
    }
    if (S.stars > lastStars) { for (let s = lastStars + 1; s <= S.stars; s++) out.stars.push({ star: s, day: S.day, min: +(T() / 60).toFixed(1) }); E('STAR ' + S.stars); lastStars = S.stars; }
    if (S.day !== dayPrev) { out.days.push({ day: dayPrev, cash: Math.round(S.cash), vibes: Math.round(S.vibes), served: S.served, left: S.left, rooms: S.rooms.length, staff: S.staff.length, stars: S.stars }); dayPrev = S.day; }
    await yieldNow(); // a MessageChannel hop: not throttled like setTimeout when the tab is in the background
  }
  mo.disconnect(); mt.disconnect(); AU.announce = ann;
  const mins = T() / 60;
  out.summary = { city, minutes: +mins.toFixed(1), day: S.day, stars: S.stars, starAt: out.stars, fail: out.fail, served: S.served, left: S.left, leftNoRoom, leftOther, vibes: Math.round(S.vibes), cash: Math.round(S.cash), rooms: S.rooms.map((r) => r.type).join(','), staff: S.staff.length,
    perMin: { modal: +(Object.values(cnt.modal).reduce((a, b) => a + b, 0) / mins).toFixed(2), banner: +(cnt.banner / mins).toFixed(2), toast: +(cnt.toast / mins).toFixed(2), voice: +(cnt.voice / mins).toFixed(2), chat: +(cnt.chat / mins).toFixed(2) },
    modals: cnt.modal, chatBy: cnt.chatBy, tips: cnt.tip, emergencies: out.ev.filter((e) => /em:/.test(e[2])).length, emWon: (S.cnt || {}).emwin || 0, raises: out.ev.filter((e) => /raise:/.test(e[2])).length,
    next: (() => { const G = d.GOALS[Math.min(2, S.stars)]; if (!G) return null; return G.parts.map(([m, v]) => m + ' ' + (m === 'vibes' ? Math.round(S.vibes) : m === 'succ' ? (S.outc || []).length ? Math.round((S.outc.reduce((a, b) => a + b, 0) / S.outc.length) * 100) : 0 : m === 'value' ? '?' : m === 'helped' ? S.served : m === 'bestday' ? Math.max(S.bestDay || 0, S.dServ || 0) : m === 'nightbest' ? Math.max(S.bestNight || 0, S.nServ || 0) : (S.cnt || {})[m] || 0) + '/' + v).join(', '); })(),
    hqSample: S.chat.filter((m) => /QG|HQ/.test(m.from)).slice(0, 8).map((m) => String(m.text).replace(/<[^>]+>/g, '').slice(0, 70)),
    crossings: out.cross.filter((c) => !c.stuck).length, crossSample: out.cross.slice(0, 12), nan: out.nan || [], stuck: out.stuck, realSec: Math.round((performance.now() - t0) / 1000) };
  return out.summary;
}
