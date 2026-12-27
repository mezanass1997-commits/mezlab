// Optimisation des réglages de l'app (SL, TP, break-even, heures, jours, sens, limites par jour) sur les signaux déjà trouvés.
(function (g) {
  'use strict';
  const MB = g.MB;
  // note d'un résultat : assez de trades, bon gain par rapport au plus gros creux. goal : eq (équilibre), net (gain), dd (creux plus petit)
  MB.fit = (s, n0, goal) => {
    if (!s || !s.n) return -9; const q = Math.min(1, s.n / Math.max(12, n0 * .35)), k = s.unit === 'R' ? 1 : .35;
    if (s.net <= 0) { const L = (-s.net + s.dd * .25) / k * (2 - q); return -8.9 * L / (L + 60); } // en perte : plus la perte ou le creux est grand, plus la note baisse
    return (goal === 'net' ? s.net / (6 * k) * Math.min(1, 12 * k / (s.dd + 1e-9) + .5) : goal === 'dd' ? Math.sqrt(s.net / k) * 3 / (s.dd / k + 2) : s.net / (s.dd + 3 * k)) * q;
  };
  // les deux moitiés de la période de recherche doivent marcher toutes les deux
  MB.note = (S, B, goal) => { const all = S[0], h1 = S[1], h2 = S[2]; return .5 * MB.fit(all, B[0].n, goal) + .5 * Math.min(MB.fit(h1, B[1].n, goal), MB.fit(h2, B[2].n, goal)); };
  MB.cuts = (from, to) => { const c = Math.round(from + (to - from) * .7), h = Math.round(from + (to - from) * .35); return { c, h, L: [[from, c], [from, h], [h, c], [c, to], [from, to]] }; }; // recherche, moitié 1, moitié 2, jamais vu, tout
  // gain total comparé à ce que le hasard seul peut donner : au-dessus de 2, il est difficile à expliquer par la chance
  MB.tstat = (T, s) => { let q = 0; for (const t of T) q += MB.val(t, s.unit) ** 2; return s.n > 1 ? s.net / Math.sqrt(Math.max(1e-9, q - s.net * s.net / s.n)) : 0; };
  MB.segL = (trades, L) => { const T = trades.filter((t) => t.x != null); let h = 0; for (const t of T) h = (h * 31 + t.t0 % 9973 + Math.round((t.r || t.pc || 0) * 1000)) % 1e9; return { h, s: L.map(([a, b]) => { const X = T.filter((t) => t.t0 >= a && t.t0 < b), s = MB.stats(X); return { n: s.n, net: s.net, dd: s.dd, pf: s.pf, wr: s.wr, ls: s.ls, unit: s.unit, t: MB.tstat(X, s) }; }) }; };
  // ce qu'on essaie autour d'un réglage
  MB.moves = (cfg) => {
    // dès qu'on change un réglage, la sortie du code (qui suit son ancien SL / TP) n'est plus utilisée
    const o = [], rl = cfg.rl || {}, put = (k, v, c) => o.push([k + '=' + v, c.ex ? { ...c, ex: '' } : c]), R = (x) => { const q = { ...rl, ...x }; for (const k in q) if (!q[k]) delete q[k]; return { ...cfg, rl: q }; };
    if (cfg.ex) put('ex', '', cfg);
    if (cfg.sl !== 'none') for (const v of [.5, .75, 1, 1.25, 1.5, 2]) if (v !== (cfg.slm || 1)) put('sl', v, { ...cfg, slm: v });
    if (cfg.sl !== 'none') for (const v of [1, 1.5, 2, 2.5, 3, 4]) if (!(cfg.tp === 'rr' && cfg.tpK === v)) put('tp', v, { ...cfg, tp: 'rr', tpK: v });
    if (cfg.tp0 === 'code' && cfg.tp !== 'code') put('tp', 'code', { ...cfg, tp: 'code' });
    for (const v of [0, 1, 1.5]) if (v !== (rl.be || 0)) put('be', v, R({ be: v }));
    if (cfg.sl !== 'none') { for (const v of [0, 1, 1.5, 2]) if (v !== (rl.pt || 0)) put('pt', v, R({ pt: v, pq: 0 })); for (const v of [0, 1, 1.5, 2, 3]) if (v !== (rl.trail || 0)) put('trail', v, R({ trail: v })); }
    for (const v of [0, 1, -1]) if (v !== (cfg.dir || 0)) put('dir', v, { ...cfg, dir: v });
    for (const v of [0, 1, 2, 3]) if (v !== (rl.trDay || 0)) put('tr', v, R({ trDay: v }));
    for (const v of [0, 1, 2]) if (v !== (rl.slDay || 0)) put('sld', v, R({ slDay: v }));
    put('days', 'tous', R({ days: 0 })); for (const d of [1, 2, 3, 4, 5]) { const L = [0, 1, 2, 3, 4, 5, 6].filter((x) => x !== d); if (String(L) !== String(rl.days)) put('days', d, R({ days: L })); }
    put('h', 'toutes', R({ hours: 0 })); for (let a = 0; a < 24; a += 2) for (const n of [4, 6, 8, 10, 12, 16]) { const h = [a * 60, ((a + n) % 24) * 60]; if (String(h) !== String(rl.hours)) put('h', h, R({ hours: h })); }
    return o;
  };
  MB.cfgKey = (c) => JSON.stringify([c.ex || 0, c.slm || 1, c.tp === 'rr' ? c.tpK : c.tp, c.dir || 0, c.rl?.be || 0, c.rl?.hours || 0, c.rl?.days || 0, c.rl?.trDay || 0, c.rl?.slDay || 0, c.rl?.pt || 0, c.rl?.pt && c.rl.pq || 0, c.rl?.trail || 0]);
  MB.changes = (c) => { const t0 = c.tp0 ?? c.tp, b = MB.cfgKey({ ex: c.ex, tp: t0, tpK: c.tpK0 ?? c.tpK }), x = JSON.parse(MB.cfgKey(c)), y = JSON.parse(b); return x.filter((v, i) => JSON.stringify(v) !== JSON.stringify(y[i])).length; };
  // recherche : run(liste de réglages) -> résumés. Chaque réglage changé doit vraiment améliorer la note
  MB.search = async (cfg0, run, { goal = 'eq', beam = 4, rounds = 5, gain = 1.06 } = {}, say, stopped) => {
    const c0 = { ...cfg0, tp0: cfg0.tp0 ?? cfg0.tp, tpK0: cfg0.tpK0 ?? cfg0.tpK, ex0: cfg0.ex0 ?? (cfg0.ex || '') }, seen = new Map(), [b0] = await run([c0]), B = b0.s, val = (r, c) => MB.note(r.s, B, goal) / gain ** 0, all = []; const n0 = val(b0, c0);
    seen.set(MB.cfgKey(c0), 1); let front = [{ c: c0, r: b0, v: n0 }], best = front[0]; all.push(best); let count = 1;
    for (let k = 0; k < rounds; k++) {
      const todo = []; for (const f of front) for (const [, c] of MB.moves(f.c)) { const q = MB.cfgKey(c); if (seen.has(q)) continue; seen.set(q, 1); todo.push({ c, from: f }); }
      if (!todo.length) break; const R = await run(todo.map((x) => x.c), (p) => say?.((k + p) / rounds, count + Math.round(p * todo.length))); if (stopped?.()) return null; count += todo.length;
      const next = todo.map((x, i) => ({ c: x.c, r: R[i], v: val(R[i], x.c), from: x.from })).filter((x) => x.v > x.from.v + Math.max(.03, Math.abs(x.from.v) * (gain - 1))).sort((a, b) => b.v - a.v);
      if (!next.length) break; all.push(...next.slice(0, 40)); const f2 = []; for (const x of next) { if (f2.length >= beam) break; if (!f2.some((y) => y.r.h === x.r.h)) f2.push(x); } front = f2; if (front[0].v > best.v) best = front[0]; say?.((k + 1) / rounds, count);
    }
    // 5 meilleurs réglages différents, puis le premier qui tient aussi sur la période jamais vue
    const fam = (c) => { const q = JSON.parse(MB.cfgKey(c)); return [q[1] !== 1, q[2] !== c.tpK0 && q[2] !== 'code', !!q[3], !!q[4], !!q[5], String(q[6]), !!q[7], !!q[8], !!q[9], !!q[11]].join(); };
    const top = [], F = {}; for (const x of all.sort((a, b) => b.v - a.v)) { if (top.length >= 6) break; const f = fam(x.c); if (F[f] || top.some((y) => y.r.h === x.r.h)) continue; F[f] = 1; top.push(x); }
    const okR = (x) => { const a = x.r.s[3], b = B[3]; return a.net > 0 && MB.fit(a, b.n, goal) >= MB.fit(b, b.n, goal) * .9; };
    const pick = top.find((x) => x.r.h !== b0.h && okR(x)) || null;
    // stabilité : les réglages voisins gagnent-ils aussi ?
    let near = null; const z = pick || top[0]; if (z && z.r.h !== b0.h) { const N = MB.moves(z.c).filter(([k]) => /^(sl|tp|be|pt|trail)=/.test(k)).map(([, c]) => c), rl = z.c.rl || {}; if (rl.hours) for (const d of [-60, 60]) for (const i of [0, 1]) { const h = [...rl.hours]; h[i] = (h[i] + d + 1440) % 1440; N.push({ ...z.c, rl: { ...rl, hours: h } }); } const R = await run(N); near = { n: R.length, ok: R.filter((x) => x.s[0].net > 0 && x.s[3].net > 0).length }; }
    return { base: { c: c0, r: b0, v: n0 }, top: top.map((x) => ({ c: x.c, s: x.r.s, h: x.r.h, v: x.v, ok: okR(x), base: x.r.h === b0.h })), pick: pick && { c: pick.c, s: pick.r.s, h: pick.r.h }, near, count };
  };
  const hh = (m) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), DJ = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], fr = (x) => String(+(+x).toFixed(4)).replace('.', ',');
  MB.cfgText = (c) => { const o = [], r = c.rl || {}; if (c.ex0 && !c.ex && !(c.slm && c.slm !== 1) && !(c.tp === 'rr' && (c.tp0 === 'code' || c.tpK !== c.tpK0))) o.push('sans la sortie du code'); if (c.slm && c.slm !== 1) o.push(`SL × ${fr(c.slm)}`); if (c.tp === 'rr' && (c.tp0 === 'code' || c.tpK !== c.tpK0)) o.push(`TP à RR 1:${fr(c.tpK)}`); if (r.be) o.push(`break-even à ${fr(r.be)}R`); if (r.pt) o.push(`TP partiel : ${Math.round((r.pq || .5) * 100)} % à ${fr(r.pt)}R`); if (r.trail) o.push(`trailing stop à ${fr(r.trail)}R`); if (c.dir) o.push(c.dir > 0 ? 'achats seulement' : 'ventes seulement'); if (r.hours) o.push(`entrées de ${hh(r.hours[0])} à ${hh(r.hours[1])} (New York)`); if (r.days) o.push('sans le ' + [1, 2, 3, 4, 5].filter((d) => !r.days.includes(d)).map((d) => DJ[d]).join(' ni le ')); if (r.trDay) o.push(`max ${r.trDay} trade${r.trDay > 1 ? 's' : ''} par jour`); if (r.slDay) o.push(`stop après ${r.slDay} SL dans la journée`); return o; };
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
