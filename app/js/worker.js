// Worker : charge les données, fait tourner le code Pine par morceaux, simule les trades.
importScripts('data.js', 'market.js', 'fasttime.js', 'engine.js', 'backtest.js', 'analysis.js', 'report.js', 'firms.js', 'optim.js', 'idees.js', 'forge.js');
const files = {}, series = {}, SIG = {}, has = new Set(), miss = new Set(), fine = async (m) => MB.slice(await get(m.sym, +m.tf < 5 ? '1' : '5', m.from, m.to, m.years), m.from, m.to), base = new URL('../data/', self.location.href).href;
let engine = null, stopId = 0;
const load = (name) => files[name] ??= (async () => {
  const r = await fetch(base + name); if (!r.ok) throw new Error('données introuvables : ' + name);
  return MB.decode(await r.json());
})().then((d) => { has.add(name); return d; }, (e) => { delete files[name]; throw e; });
const year = (m) => new Date(m * 6e4).getUTCFullYear();
// bougies d'un marché ; pour 1 et 3 minutes, seulement les années utiles
async function get(sym, tf, from, to, years) {
  if (+tf < 5) {
    const a = Math.max(years[0], year(from)), b = Math.min(years[years.length - 1], year(to)), k = `${sym}1:${a}-${b}`;
    const one = series[k] ??= Promise.all(years.filter((y) => y >= a && y <= b).map((y) => load(`${sym}_1_${y}.json`))).then(MB.join);
    return tf === '1' ? one : series[k + '/' + tf] ??= one.then((s) => MB.aggregate(sym, s, tf));
  }
  return series[sym + tf] ??= load(sym + '_5.json').then((s) => MB.aggregate(sym, s, tf));
}
// les derniers mois (petit fichier de tools/recent.cjs), pour montrer le chart tout de suite. null si tout est déjà là ou si le petit fichier manque
async function recent(sym, tf, years) {
  const low = +tf < 5, k = `${sym}_${low ? 1 : 5}r.json`; if (has.has(low ? `${sym}_1_${years[years.length - 1]}.json` : sym + '_5.json') || miss.has(k)) return null;
  let s; try { s = await load(k); } catch { miss.add(k); return null; } const q = MB.aggregate(sym, s, tf); return q === s ? s : MB.slice(q, q.t[1], null); // la première grande bougie est coupée : on l'enlève
}
let jours = null, regles = null;
const ops = {
  // une bougie par jour pour tous les marchés. Si jours.json manque, on prend les derniers mois de chaque marché
  async days({ M }) { jours ??= (async () => { const o = {}; try { const r = await fetch(base + 'jours.json'); if (!r.ok) throw 0; const j = await r.json(); for (const s in j.m) o[s] = await MB.decode(j.m[s]); } catch { for (const s in M) { const d = await recent(s, 'D', M[s].years).catch(() => null) || await get(s, 'D', M[s].from, M[s].to, M[s].years).catch(() => null); if (d) o[s] = d; } } if (!Object.keys(o).length) throw new Error('journées introuvables'); return o; })(); try { return [await jours]; } catch (e) { jours = null; throw e; } },
  async bars({ sym, tf, from, to, years, quick }) {
    const a = quick ? await recent(sym, tf, years) : await get(sym, tf, from, to, years); if (!a) return [null]; const s = MB.slice(a, from, to), o = {};
    for (const k of ['t', 'o', 'h', 'l', 'c', 'v', 's']) if (s[k]) o[k] = Float64Array.from(s[k]);
    return [o, Object.values(o).map((a) => a.buffer)];
  },
  async run({ id, code, sym, tf, p, end, years, draw }, say) {
    if (!engine) { importScripts('../vendor/pinets.min.browser.js'); engine = PineTSLib.PineTS; }
    let total = 0, t0 = performance.now();
    const g = (s, k) => get(s, k, p.warm - 1440, p.to, years);
    total = MB.slice(await g(sym, tf), p.warm, p.to).t.length;
    const r = await MB.runPine(engine, code, { sym, tf, get: g, warm: p.warm, from: p.from, end: p.end, to: p.to, now: end, draw, step: (i) => { if (stopId >= id) throw new Error('arrêté'); if (performance.now() - t0 > 150) { t0 = performance.now(); say({ part: i / total }); return new Promise((ok) => setTimeout(ok)); } } });
    return [r];
  },
  // signaux d'un code sur les bougies live (alertes.js)
  async sig(m) { const [r, need] = await onLive(m, { raw: true }); return [{ strat: r.strat, L: MB.signals(r), need }]; },
  // un indicateur pendant le replay : le code ne reçoit que ce qui existe à la minute T. La bougie en cours des grands timeframes est refaite avec le passé seulement
  async ind({ code, sym, tf, years, T, warm, all, bars, more, day }) {
    if (!engine) { importScripts('../vendor/pinets.min.browser.js'); engine = PineTSLib.PineTS; }
    if (bars) { const [r, need] = await onLive({ code, sym, tf, T, bars, more, day }, { draw: true }); return [{ d: r.draw, n: bars.t.length, t: bars.t, need, cpu: Date.now() - engine.__hooks.go }]; } // prix live : seulement les bougies de la source
    const low = +tf < 5 ? '1' : '5', g = async (s, k) => {
      const y = years, q = await get(s, k, warm - 1440, T, y), n = MB.find(q.t, T); if (!n) return MB.slice(q, 0, 0); if (all) return MB.slice(q, q.t[0], T); const i = n - 1, end = /^\d+$/.test(k) ? q.t[i] + +k : q.t[i + 1] ?? Infinity; if (end <= T) return MB.slice(q, q.t[0], T); if (s === sym && k === tf) return MB.slice(q, q.t[0], q.t[i]);
      const F = await get(s, low, warm - 1440, T, y), a = MB.find(F.t, q.t[i]), z = MB.find(F.t, T), o = { ...MB.slice(q, q.t[0], T) }; if (z <= a) return MB.slice(q, q.t[0], q.t[i]); for (const x of ['h', 'l', 'c', 'v']) if (o[x]) o[x] = Float64Array.from(o[x]);
      let h = -Infinity, l = Infinity, v = 0; for (let j = a; j < z; j++) { h = Math.max(h, F.h[j]); l = Math.min(l, F.l[j]); v += F.v?.[j] || 0; } const e = o.t.length - 1; o.h[e] = h; o.l[e] = l; o.c[e] = F.c[z - 1]; if (o.v) o.v[e] = v; return o;
    };
    const B = MB.slice(await g(sym, tf), warm, T), r = await MB.runPine(engine, code, { sym, tf, get: g, warm, from: B.t[0], end: T, to: T, now: T, draw: true }); return [{ d: all ? r.draw : MB.zonesOnly(r.draw, r.sig, B), n: B.t.length, t: Float64Array.from(B.t) }]; // all : hors replay, tout le dessin du code
  },
  // jusqu'où chaque trade est allé (bougies de 5 minutes)
  async runup({ sym, years, list }) { const a = Math.min(...list.map((t) => t.t0)) - 60, b = Math.max(...list.map((t) => t.t1)) + 7200, B = MB.slice(await get(sym, '5', a, b, years), a, b); return [MB.excursion(B, list)]; },
  async sim({ sym, tf, from, to, years, S, cfg, cost, list }) {
    const B = MB.slice(await get(sym, +tf < 5 ? '1' : '5', from, to, years), from, to); let r = list ? MB.fromStrategy(MB.listSet(list, B, cfg), cost, B, cfg.tfMin) : MB.simulate(B, S, cfg, cost);
    if (list && cfg.rules) r = MB.filterRules(r, cfg.rules, cfg.risk || 1);
    return [{ ...r, stats: MB.stats(r.trades) }];
  },
  // optimisation : les signaux sont envoyés une fois, puis beaucoup de réglages sont essayés
  async gset({ key, S }) { for (const k in SIG) delete SIG[k]; SIG[key] = S; return [true]; },
  async grid(m, say) { const base = await fine(m), S = SIG[m.key], o = []; let t = performance.now(); for (let i = 0; i < m.cfgs.length; i++) { o.push(MB.segL(MB.simulate(base, S, m.cfgs[i], m.cost).trades, m.L)); if (performance.now() - t > 200) { t = performance.now(); say({ part: i / m.cfgs.length }); await new Promise((ok) => setTimeout(ok)); if (stopId >= m.id) throw new Error('arrêté'); } } return [o]; },
  // un code relancé avec d'autres paramètres : résumé par périodes
  async score(m) { const base = await fine(m), r = m.list ? MB.fromStrategy(MB.listSet(m.list, base, m.cfg), m.cost, base, m.cfg.tfMin) : MB.simulate(base, m.S, m.cfg, m.cost); return [{ ...MB.segL(r.trades, m.L), sp: r.sp }]; },
  // chercheur : idées de filtres sur les trades d'une stratégie
  async solve(m, say) { const a = m.from - MB.WARM[m.tf] * 1440, B = MB.slice(await get(m.sym, m.tf, a, m.to, m.years), a, m.to); return [await MB.solve(m, await fine(m), B, m.opt, (p) => say({ part: p }), () => stopId >= m.id)]; },
  // les règles retenues (forge.js) et tous leurs trades : le fichier du jour, ou le calcul s'il manque
  async proven({ syms }, say) { regles ??= (async () => { try { const r = await fetch(base + 'forge.json'); if (!r.ok) throw 0; const o = await r.json(); if (o.R.length !== MB.FORGE_OK.length) throw 0; return o; } catch { return MB.forgeData((s) => load(s + '_5.json'), syms, (p) => say({ part: p })); } })(); try { return [await regles]; } catch (e) { regles = null; throw e; } },
  // la liste des idées possibles pour ces trades, à choisir à la main
  async ideas(m) { const a = m.from - MB.WARM[m.tf] * 1440, F = MB.ideaBars(MB.slice(await get(m.sym, m.tf, a, m.to, m.years), a, m.to)); return [MB.ideas(F, MB.ideaAt(m.trades, F.B, F, m.tfMin), { strat: m.strat, tfMin: m.tfMin }).map(({ f, ...o }) => { void f; return o; })]; },
  async prop({ items, opt }, say) { let K = []; for (const m of items) K = K.concat(MB.marks(await fine(m), MB.addSwap(m.trades, m.sym, m.swap), m.cost)); K.sort((a, b) => a.t0 - b.t0); if (K.length < 20) return [{ n: K.length, rows: [] }]; return [{ n: K.length, from: K[0].t0, to: K[K.length - 1].t1, wk: K.filter((t) => t.wk != null).length, rows: MB.rankPlans(K, opt, (p) => say({ part: p })) }]; }
};
// un code sur les bougies live. more = { 'SP500|5': bougies ou null } : les autres marchés et timeframes que le code demande. Ce qui manque est rendu dans need, l'app le cherche et relance
async function onLive({ code, sym, tf, bars, T, more, day }, o) {
  if (!engine) { importScripts('../vendor/pinets.min.browser.js'); engine = PineTSLib.PineTS; } const B = { ...bars, step: tf }, up = {}, need = new Set(), first = Math.min(B.t[0], ...Object.values(more || {}).filter((q) => q?.t?.length).map((q) => q.t[0]));
  const r = await MB.runPine(engine, code, { sym, tf, get: async (s, k) => { if (s === sym && k === tf) return B; const id = s + '|' + k, q = more?.[id]; if (q) return { ...q, step: k }; if (q !== null) need.add(id); return s !== sym ? MB.slice(B, 0, 0) : MB.tfMin(k) > MB.tfMin(tf) ? up[k] ??= MB.aggregate(day || 'BTCUSD', B, k) : B; }, warm: first, from: B.t[0], end: T, to: T, now: T, ...o }); return [r, [...need]];
}
onmessage = async (e) => {
  const m = e.data;
  if (m.op === 'stop') { stopId = m.upto; return; }
  try { const [r, tr] = await ops[m.op](m, (x) => postMessage({ id: m.id, ...x })); postMessage({ id: m.id, ok: r }, tr || []); }
  catch (err) { postMessage({ id: m.id, err: String(err?.message || err), line: err?.line ?? err?.lineNumber ?? null }); }
};
