// Hand-play helpers for the preview (never linked from the game): the tester decides, these only look and wait.
// look(): a compact picture of the game right now. wait(sec): let the game run (normal speed = game seconds) and stop early on anything that asks the player.
const d = () => window.__dbg;
const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
export function look() {
  const D = d(), S = D.S, G = D.GOALS[Math.min(2, S.stars)];
  const m = document.getElementById('modal'), box = document.getElementById('modalBox');
  const modal = m && m.classList.contains('on') ? { h: txt(box.querySelector('h2')), p: txt(box).slice(0, 260), btns: [...box.querySelectorAll('button')].map((b) => (b.id || '') + ':' + txt(b).slice(0, 40)) } : null;
  const tut = document.getElementById('tut'); const amara = tut && tut.classList.contains('on') ? txt(tut).slice(0, 200) : null;
  const dem = {}; for (const v of D.R.visitors) { if (!v.prob) continue; const rm = D.PROBLEMS[v.prob] ? D.PROBLEMS[v.prob].room : '?'; dem[rm] = (dem[rm] || 0) + 1; }
  const acts = S.chat.filter((c) => c.act && !c.done).slice(0, 4).map((c) => c.act.k + ':' + String(c.text).replace(/<[^>]+>/g, '').slice(0, 60));
  const chats = S.chat.slice(0, 5).map((c) => String(c.from).split(' ·')[0].slice(0, 18) + ': ' + String(c.text).replace(/<[^>]+>/g, '').slice(0, 80));
  let goal = ''; try { goal = G ? G.parts.map(([k, v]) => k + ' ' + (k === 'vibes' ? Math.round(S.vibes) : k === 'helped' ? S.served : (S.cnt || {})[k] ?? '?') + '/' + v).join(', ') : 'done'; } catch (e) {}
  return { day: S.day, t: Math.round(S.t), min: +(((S.day - 1) * 90 + S.t) / 60).toFixed(1), cash: Math.round(S.cash), vibes: Math.round(S.vibes), stars: S.stars, goal,
    served: S.served, left: S.left, rooms: S.rooms.map((r) => r.type + '/' + r.size).join(' '), staff: S.staff.map((s) => s.role + (s.sick ? '🤒' : '') + Math.round((s.energy ?? 1) * 100)).join(' '),
    inside: D.R.visitors.length, demand: dem, litter: D.R.litter.length, rats: D.R.rats.length, ev: S.ev && S.ev.k, epi: S.epi && S.epi.ph, tut: S.tut, modal, amara, acts, chats,
    toast: txt(document.getElementById('toast')).slice(0, 80) };
}
// run the game for `sec` game seconds; stops as soon as a pop-up opens, Amara speaks (tutorial) or a star is won
export async function wait(sec, opt = {}) {
  const D = d(), S = D.S, st0 = S.stars, t0 = (S.day - 1) * 90 + S.t; D.setSpeed(0);
  const m = document.getElementById('modal');
  while ((S.day - 1) * 90 + S.t - t0 < sec) {
    for (let i = 0; i < 20; i++) D.step(0.1);
    if (m.classList.contains('on') || S.stars > st0) break;
    if (opt.tut && document.getElementById('tut').classList.contains('on') && S.tut !== opt.tut) break;
    await new Promise((r) => requestAnimationFrame ? setTimeout(r, 0) : r());
  }
  return look();
}
