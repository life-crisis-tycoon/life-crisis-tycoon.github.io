// Playtest bot for the preview (never linked from the game): plays a city like a sensible new player, fast, and logs the economy and when each star comes.
// Usage in the preview console: const B = await import('./tools/preview/bot.js'); await B.sim('london', 60)
export async function sim(city, maxDays = 60, opt = {}) {
  const d = window.__dbg; try { d.closeModal(); } catch (e) {}
  d.startNew(city); try { d.closeModal(); } catch (e) {} try { d.closeSheet(); } catch (e) {}
  const S = d.S; S.tut = -1; d.setSpeed(0);
  const L = [], E = [], ROOMS = d.ROOMS, P = d.PROBLEMS, out = { city, log: L, ev: E };
  window.SIMR = out;
  const place = (type, size) => { d.startPlace({ type, size }); const pr = d.placingR; if (!pr) return false; let ok = false;
    outer: for (const a of [0, Math.PI / 2]) for (let z = 6; z >= -30; z -= 0.5) for (let x = -24; x <= 24; x += 0.5) { pr.x = x; pr.z = z; pr.a = a; if (d.placeValid(pr)) { ok = true; break outer; } }
    if (ok) { d.placeShow(); d.endPlace(true); } else d.endPlace(false); try { d.closeSheet(); } catch (e) {} return ok; };
  const nRole = (role) => S.staff.filter((s) => s.role === role).length;
  const hire = (role) => { try { d.openHire(role); d.hire(opt.pick ?? 2, role); d.closeSheet(); E.push([S.day, 'hire ' + role]); return true; } catch (e) { E.push([S.day, 'hireFail ' + role]); return false; } };
  const reserve = () => { try { return d.billInfo().total; } catch (e) { return 8000; } };
  let lastStars = 0, dayPrev = S.day, think = 0, noSpace = 0;
  const tick = () => {
    if (!opt.noCleaner && nRole('maint') < 1 + Math.floor(S.rooms.length / 4) && S.cash > 2500) hire('maint');
    for (const r of S.rooms) { const role = ROOMS[r.type].role; if (!role) continue; const need = S.rooms.filter((x) => ROOMS[x.type].role === role).length; if (nRole(role) < need && S.cash > 2500) hire(role); }
    if (!(S.pepCd > 0)) { try { d.pepTalk(); } catch (e) {} }
    const dem = {}; for (const v of d.R.visitors) { if (!v.prob || !P[v.prob]) continue; const rm = v.known === false ? 'therapy' : P[v.prob].room; dem[rm] = (dem[rm] || 0) + 1; }
    const built = new Set(S.rooms.map((r) => r.type));
    for (const [rm] of Object.entries(dem).sort((a, b) => b[1] - a[1])) { if (built.has(rm) || !ROOMS[rm] || !d.unlocked(rm)) continue; const c = d.roomCost(rm, 's'); if (S.cash - c > reserve() * 0.8) { if (place(rm, 's')) { E.push([S.day, 'build ' + rm + ' $' + c]); built.add(rm); break; } } }
    for (const rm of ['toilet', 'cafe', 'therapy', 'lab']) { if (built.has(rm) || !ROOMS[rm] || !d.unlocked(rm)) continue; const c = d.roomCost(rm, 's'); if (S.cash - c > reserve() * 1.5) { if (place(rm, 's')) { E.push([S.day, 'build ' + rm]); built.add(rm); break; } } }
    if (S.cash > reserve() * 2.2 + 3000) { // grow: bigger copies of the busiest rooms; buy the next plot when the lot is full
      const busy = Object.entries(dem).filter(([rm]) => built.has(rm) && ROOMS[rm] && ROOMS[rm].role).sort((a, b) => b[1] - a[1])[0]; const rm = busy ? busy[0] : (S.rooms.find((r) => ROOMS[r.type].role) || {}).type;
      if (rm) { const sz = S.rooms.filter((r) => r.type === rm).length >= 2 ? 'l' : 'm'; const c = d.roomCost(rm, sz);
        if (S.cash - c > reserve() * 2) { if (place(rm, sz)) E.push([S.day, 'expand ' + rm + ' ' + sz + ' $' + c]);
          else { for (let i = 0; i < d.lotCount(); i++) if (d.lotSt(i) === 'locked' && d.lotOpen(i) && S.cash - d.lotCost(i) > reserve() * 1.5) { d.tapLot(i); const b = document.getElementById('buyLot'); if (b && !b.disabled) { b.click(); E.push([S.day, 'buy lot ' + i + ' $' + d.lotCost(i)]); } try { d.closeSheet(); } catch (e) {} break; } } } } }
  };
  while (S.day <= maxDays && S.stars < 3) {
    for (let i = 0; i < 60; i++) { d.step(0.1); think += 0.1; if (think > 3) { think = 0; tick(); } try { d.closeModal(); } catch (e) {} }
    if (S.stars > lastStars) { E.push([S.day, 'STAR ' + S.stars]); lastStars = S.stars; }
    if (S.day !== dayPrev) { L.push({ day: dayPrev, cash: Math.round(S.cash), vibes: Math.round(S.vibes), served: S.served, left: S.left, stars: S.stars, rooms: S.rooms.length, staff: S.staff.length }); dayPrev = S.day; }
    await new Promise((r) => setTimeout(r, 0));
  }
  out.done = true; out.stars = E.filter((e) => /STAR/.test(e[1])).map((e) => e[0]); out.minCash = Math.min(...L.map((l) => l.cash)); out.end = L[L.length - 1];
  return out;
}
