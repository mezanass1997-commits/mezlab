// Backtest : choix automatique des signaux, simulation des trades sur les bougies les plus fines, statistiques.
(function (g) {
  'use strict';
  const MB = g.MB, RE = MB.RE || {};
  const med = (a) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };
  MB.WARM = { 1: 12, 2: 20, 3: 30, 5: 60, 10: 90, 15: 120, 30: 200, 45: 200, 60: 200, 120: 300, 180: 400, 240: 500, D: 900 };
  MB.BPD = { 1: 1400, 2: 700, 3: 470, 5: 285, 10: 143, 15: 96, 30: 48, 45: 32, 60: 24, 120: 12, 180: 8, 240: 6, D: 1 };
  // découpe la période en morceaux que la mémoire du téléphone ou du PC supporte
  MB.plan = (from, to, tf, first, cap) => {
    const warm = MB.WARM[tf], per = MB.BPD[tf] * 5 / 7, days = Math.max(7, Math.floor(cap / per) - warm), out = [];
    for (let a = from; a < to; a += days * 1440) { const b = Math.min(to, a + days * 1440); if (out.length && to - a < days * 1440 * .15) { out[out.length - 1].end = to; break; } out.push({ from: a, end: b, warm: Math.max(first, a - warm * 1440) }); }
    return out;
  };
  // réunit les signaux de plusieurs morceaux
  MB.mergeSig = (L) => {
    const S = { t: [], o: [], c: [], pc: [], atr: [], lo: [], hi: [], price: {}, ev: {} };
    for (const s of L) {
      const base = S.t.length, n = s.t.length;
      for (const k of ['t', 'o', 'c', 'pc', 'atr', 'lo', 'hi']) for (const x of s[k]) S[k].push(x);
      for (const k of new Set([...Object.keys(S.price), ...Object.keys(s.price)])) { const a = S.price[k] ??= new Array(base).fill(NaN), b = s.price[k]; for (let i = 0; i < n; i++) a.push(b ? b[i] ?? NaN : NaN); }
      for (const [k, e] of Object.entries(s.ev)) { const a = S.ev[k] ??= { label: e.label, kind: e.kind, side: e.side, i: [], d: e.d ? [] : null }; for (const x of e.i) a.i.push(x + base); if (e.d) for (const x of e.d) a.d.push(x); }
    }
    return S;
  };
  // événements [{i, d}] pour un choix Achat / Vente
  const events = (S, buy, sell) => {
    const out = [];
    const take = (k, d) => { const e = S.ev[k]; if (!e) return; for (let q = 0; q < e.i.length; q++) if (!e.d || e.d[q] === d) out.push({ i: e.i[q], d }); };
    take(buy, 1); take(sell, -1);
    return out.sort((a, b) => a.i - b.i);
  };
  MB.events = events;
  const nameRank = (nm, re, core) => (core.test(nm) ? 3 : re.test(nm) ? 2 : 0) - (/^(last|x|prev|old|cL|cS|h|w)/.test(nm) ? 1.5 : 0) - nm.length / 100;
  const right = (S, ev, nm, sgn) => { const p = S.price[nm]; let ok = 0; for (const e of ev) { const x = p[e.i], ref = S.o[e.i]; if (Number.isFinite(x) && (x - ref) * e.d * sgn > 0 && Math.abs(x - ref) < ref * .08) ok++; } return ev.length ? ok / ev.length : 0; };
  // cherche seul : quel signal = Achat / Vente, et où sont l'entrée, le SL et le TP dans le code
  MB.autoMap = (S) => {
    const K = Object.keys(S.ev), prio = { alerte: 4, message: 2.9, variable: 3, dessin: 2.5 }, cand = [];
    for (const k of K) {
      const e = S.ev[k];
      if (e.side === 2) cand.push([k, k, /^(pos|position|inpos|trade|postrade|curpos|mpos|marketposition|state)$/i.test(e.label) ? 3.4 : /pos/i.test(e.label) ? 2.6 : /dir|signal|trend/i.test(e.label) ? 1.2 : .6]);
      if (e.side === 1) for (const q of K) if (S.ev[q].side === -1 && S.ev[q].kind === e.kind) {
        const same = e.label.replace(RE.buy, '').length - S.ev[q].label.replace(RE.sell, '').length;
        const en = /enter|entry|entr|signal|cond|go/i.test(e.label) ? .3 : 0;
        cand.push([k, q, prio[e.kind] + en - Math.min(.5, Math.abs(same) / 10)]);
      }
      if (e.side === 1 && !K.some((q) => S.ev[q].side === -1)) cand.push([k, '', prio[e.kind] - .5]);
      if (e.side === -1 && !K.some((q) => S.ev[q].side === 1)) cand.push(['', k, prio[e.kind] - .5]);
    }
    let best = null;
    for (const [b, s, p] of cand) {
      const ev = events(S, b, s); if (!ev.length) continue;
      const pick = (sgn, re, core) => { let m = null; for (const nm of Object.keys(S.price)) { const r = nameRank(nm, re, core); if (r <= .5) continue; const ok = right(S, ev, nm, sgn); if (ok < .85) continue; const v = r + ok * 2 + (nm.startsWith('mb_') === (b === 'p:mb_pos') ? 0 : -9); if (!m || v > m[1]) m = [nm, v]; } return m?.[0] || ''; };
      const sl = pick(-1, RE.sl, /^p?(sl|stop|stoploss|stopprice)$/i), tp = pick(1, RE.tp, /^p?(tp|target|takeprofit|tp1)$/i);
      let en = null;
      for (const nm of Object.keys(S.price)) { if (!RE.entry.test(nm) && nm !== 'message Entrée') continue; let ok = 0; for (const e of ev) { const x = S.price[nm][e.i], a = S.atr[e.i] || Infinity; if (Math.min(Math.abs(x - S.o[e.i]), Math.abs(x - S.c[e.i])) < a * .35) ok++; } const v = ok / ev.length + (/^p?en(try)?$/i.test(nm) ? .1 : 0) - (/^(last|out|x)/i.test(nm) ? .05 : 0); if (ok / ev.length >= .9 && (!en || v > en[1])) en = [nm, v]; }
      const score = (b === 'p:mb_pos' ? 10 : 0) + (+/^b:mz(\d+)_(achat|vente)$/.exec(b || s)?.[1] || 0) * 6 + p + (sl ? 2 : 0) + (tp ? 1 : 0) + (en ? .2 : 0) + Math.min(.4, ev.length / 1000);
      if (!best || score > best.score) best = { buy: b, sell: s, sl: sl ? 'code' : 'atr', slVar: sl, slK: 1.5, tp: tp ? 'code' : 'rr', tpVar: tp, tpK: 2, en: en?.[0] || '', score, n: ev.length };
    }
    if (best) {
      best.ex = '';
      const z = 'z:' + best.buy.slice(2);
      if (best.buy[0] === 'p' && S.ev[z]) best.ex = z;
      else { let m = null; for (const k of K) { const e = S.ev[k]; if (e.side !== 0 || k[0] === 'z' || !/ferm|clos|exit|sortie/i.test(e.label) || /tp|sl|stop|wasopen/i.test(e.label.replace(/\(.*\)/, ''))) continue; const q = (e.kind === 'alerte' ? 2 : 1) - Math.abs(e.i.length - best.n) / best.n; if (e.i.length > best.n * .5 && e.i.length < best.n * 1.6 && (!m || q > m[1])) m = [k, q]; } if (m) best.ex = m[0]; }
    }
    return best;
  };
  // ce qui peut donner une alerte live : [{ k, n: nom, c: combien, at: [{ t, d, s, e, sl, tp }] }], le choix conseillé d'abord. r = runPine avec raw
  MB.signals = (r) => {
    const L = [], S = r.sig, put = (k, n, at) => { if (at.length) L.push({ k, n, c: at.length, at: at.sort((a, b) => a.t - b.t).slice(-60) }); }, val = (nm, i) => { const v = nm ? S.price[nm]?.[i] : NaN; return Number.isFinite(v) ? v : undefined; };
    if (r.strat) { const A = r.trades.map((t) => ({ t: t.t0, d: t.d, e: t.e, sl: t.sl, tp: t.tp })), Z = r.trades.filter((t) => t.t1 != null).map((t) => ({ t: t.t1, d: 0, e: t.x, s: 'Sortie' + (t.how ? ` (${t.how})` : '') })); put('io', 'Entrées et sorties', [...A, ...Z]); put('in', 'Entrées seulement', A); }
    put('m', 'Tous les messages alert()', (r.al || []).filter((a) => a[1] == null).map(([t, , s]) => ({ t, d: 0, s: s || 'Alerte' }))); const c = r.strat ? null : MB.autoMap(S); if (c) put('bs', 'Achats et ventes', events(S, c.buy, c.sell).map(({ i, d }) => ({ t: S.t[i], d, e: val(c.en, i) ?? S.c[i], sl: c.sl === 'code' ? val(c.slVar, i) : undefined, tp: c.tp === 'code' ? val(c.tpVar, i) : undefined })));
    const by = new Map(); for (const [t, n, s] of r.al || []) if (n != null) by.set(n, [...(by.get(n) || []), { t, d: 0, s: s || n }]); for (const [n, at] of by) put('c:' + n, n, at); for (const [k, e] of Object.entries(S.ev)) if (e.kind === 'dessin') put(k, 'Dessin « ' + e.label + ' »', e.i.map((i) => ({ t: S.t[i], d: 0, s: e.label, e: S.c[i] }))); return L;
  };
  const risk0 = (e, sl) => Math.abs(e - sl);
  // spread à chaque bougie : 'real' = celui d'Exness à cette minute, sinon une valeur fixe
  const spreadOf = (cost, base) => { const S = cost.spread === 'real' ? base?.s : null, f = cost.spread === 'real' ? cost.def || 0 : cost.spread || 0; return S ? (k) => S[Math.max(0, Math.min(S.length - 1, k))] : () => f; };
  // ---- simulation. base = bougies fines ; tfMin = durée d'une bougie du chart
  MB.simulate = (base, S, cfg, cost) => {
    const ev = events(S, cfg.buy, cfg.sell), P = S.price, out = [], tfMin = cfg.tfMin, spr = spreadOf(cost, base), com = cost.com || 0;
    const T = base.t, O = base.o, H = base.h, L = base.l, n = T.length;
    let now = false, amb = 0, bad = 0, skip = 0, spS = 0, swR = 0, swN = 0;
    if (cfg.en && P[cfg.en]) { const a = med(ev.map((e) => Math.abs(P[cfg.en][e.i] - S.o[e.i]))), b = med(ev.map((e) => Math.abs(P[cfg.en][e.i] - S.c[e.i]))); now = a <= b; }
    const EX = cfg.ex && S.ev[cfg.ex] ? S.ev[cfg.ex].i : null;
    const A = { ...cfg.rules, ...cfg.rl }, hasA = Object.keys(A).length > 0, done = [], rk = cfg.risk || 1, ruled = { n: 0, by: {} };
    let free = -1, zx = 0;
    for (let q = 0; q < ev.length; q++) {
      const { i, d } = ev[q], ts = S.t[i]; if (cfg.dir && d !== cfg.dir) continue;
      let j = MB.find(T, now ? ts : ts + tfMin);
      if (j >= n) break;
      if (j < free) { skip++; continue; }
      if (hasA) { const b = MB.broken(A, T[j], done, [], rk); if (b.length) { ruled.n++; ruled.by[b[0]] = (ruled.by[b[0]] || 0) + 1; continue; } }
      let e = cfg.en && Number.isFinite(P[cfg.en]?.[i]) ? P[cfg.en][i] : O[j];
      if (d > 0) e += spr(j);
      const a = S.atr[i];
      let sl = NaN, tp = NaN;
      if (cfg.sl === 'code') sl = P[cfg.slVar]?.[i] ?? NaN;
      else if (cfg.sl === 'atr') sl = e - d * cfg.slK * a;
      else if (cfg.sl === 'pts') sl = e - d * cfg.slK;
      else if (cfg.sl === 'swing') sl = d > 0 ? S.lo[i] : S.hi[i];
      if (cfg.sl !== 'none' && !((e - sl) * d > 0)) { bad++; continue; }
      if (cfg.slm && cfg.slm !== 1 && cfg.sl !== 'none') sl = e - (e - sl) * cfg.slm; // réglage de l'optimisation
      const risk = Math.abs(e - sl);
      if (cfg.tp === 'code') tp = P[cfg.tpVar]?.[i] ?? NaN;
      else if (cfg.tp === 'rr') tp = e + d * cfg.tpK * risk;
      else if (cfg.tp === 'pts') tp = e + d * cfg.tpK;
      if (cfg.tp !== 'none' && !((tp - e) * d > 0)) { bad++; continue; }
      let flip = Infinity;
      if (cfg.flip || (cfg.tp === 'none' && cfg.sl === 'none')) for (let z = q + 1; z < ev.length; z++) if (ev[z].d !== d) { flip = MB.find(T, now ? S.t[ev[z].i] : S.t[ev[z].i] + tfMin); break; }
      let cx = Infinity;
      if (EX) { while (zx < EX.length && EX[zx] <= i) zx++; if (zx < EX.length) cx = MB.find(T, S.t[EX[zx]] + tfMin); }
      const fx = A.fri != null ? MB.find(T, MB.nextFriday(T[j], A.fri)) : Infinity, k0 = risk0(e, sl), beAt = A.be ? A.be * k0 : Infinity, ptAt = A.pt && !(Math.abs(tp - e) <= A.pt * k0) ? A.pt * k0 : Infinity, pq = A.pq || .5, trl = A.trail ? A.trail * k0 : 0; let stop = sl, be = false, part = null, best = 0;
      let x = null, how = '', k = j;
      for (; k < n; k++) {
        if (k === flip) { x = O[k] + (d < 0 ? spr(k) : 0); how = 'signal inverse'; break; }
        if (k === cx) { x = O[k] + (d < 0 ? spr(k) : 0); how = 'code'; break; }
        if (k === fx) { x = O[k] + (d < 0 ? spr(k) : 0); how = 'week-end'; break; }
        const as = d < 0 ? spr(k) : 0, hi = H[k] + as, lo = L[k] + as, op = O[k] + as;
        const hs = d > 0 ? lo <= stop : hi >= stop, ht = d > 0 ? hi >= tp : lo <= tp;
        if (hs) { if (ht) amb++; x = k > j && (d > 0 ? op <= stop : op >= stop) ? op : stop; how = stop === sl ? 'SL' : stop === e ? 'BE' : 'trailing'; break; }
        const fav = d > 0 ? hi - e : e - lo; if (!part && fav >= ptAt) part = [T[k], e + d * ptAt, pq]; // TP partiel
        if (ht) { x = tp; how = 'TP'; break; }
        if (!be && fav >= beAt) { be = true; if ((e - stop) * d > 0) stop = e; }
        if (trl && fav > best) { best = fav; if (best >= trl) { const s = e + d * (best - trl); if ((s - stop) * d > 0) stop = best === trl ? e : s; } } // le trailing sert à partir de la bougie suivante
      }
      const tr = { d, t0: T[j], e, sl, tp, t1: x == null ? null : T[k], x, how: x == null ? 'ouvert' : how, sig: ts };
      spS += spr(d > 0 ? j : k); if (x != null) { const sw = cost.swap ? MB.swapOf(cost.sym, d, e, T[j], T[k], cost.swap) * (part ? 1 - pq : 1) + (part ? MB.swapOf(cost.sym, d, e, T[j], part[0], cost.swap) * pq : 0) : 0, p = (part ? pq * ptAt + (1 - pq) * (x - e) * d : (x - e) * d) - com - sw; if (part) tr.pt = part; if (sw) { tr.sw = sw; swN++; if (risk > 0) swR += sw / risk; } tr.p = p; tr.r = Number.isFinite(risk) && risk > 0 ? p / risk : NaN; tr.pc = p / e * 100; free = k + (how === 'signal inverse' || how === 'code' ? 0 : 1); } else free = Infinity;
      out.push(tr); if (x != null) done.push(tr);
    }
    return { trades: out, amb, bad, skip, now, ruled, swR, swN, sp: out.length ? spS / out.length : 0 };
  };
  // ---- RR écrit à la main : TP = v × la distance du SL ; la sortie du code suit son ancien TP, donc elle n'est plus utilisée. v = 0 remet le code
  MB.withRR = (cfg, v, strat) => {
    if (strat || !cfg?.tp) { const o = { ...cfg, rr: v }; if (!v) delete o.rr; return Object.keys(o).length ? o : null; } const c = { ...cfg };
    if (v) { c.tp0 ??= c.tp; c.tpK0 ??= c.tpK; c.tp = 'rr'; c.tpK = v; c.rrw = 1; if (c.ex) { c.ex0 = c.ex; c.ex = ''; } return c; }
    c.tp = c.tp0 ?? c.tp; c.tpK = c.tpK0 ?? c.tpK; delete c.tp0; delete c.tpK0; delete c.rrw; if (c.ex0 && !c.ex && !(c.rl?.be || c.rl?.pt || c.rl?.trail)) { c.ex = c.ex0; delete c.ex0; } return c;
  };
  // sessions, en minutes de New York : les mêmes que dans Analyse. Deux sessions choisies se suivent toujours : une seule plage d'heures suffit
  MB.SES = [['a', 'Asie', 1080, 120], ['l', 'Londres', 120, 480], ['n', 'New York', 480, 1080]];
  MB.sesHours = (K) => { const s = MB.SES.filter((x) => K.includes(x[0])); if (!s.length || s.length === 3) return null; if (s.length === 1) return [s[0][2], s[0][3]]; const [x, y] = s; return x[3] === y[2] ? [x[2], y[3]] : [y[2], x[3]]; };
  MB.sesOf = (h) => { if (!h) return []; for (const K of ['a', 'l', 'n', 'al', 'ln', 'an']) if (String(MB.sesHours(K)) === String(h)) return [...K]; return null; }; // null = une autre plage, par exemple celle de l'optimisation
  MB.inHours = (h, t) => { const m = (((t + MB.nyOffset(t)) % 1440) + 1440) % 1440, [a, b] = h; return a < b ? m >= a && m < b : m >= a || m < b; };
  // réglages écrits par l'utilisateur : RR et sessions
  MB.setOf = (c) => ({ rr: c?.rr || (c?.tp === 'rr' && (c.tp0 !== undefined || c.rrw) ? c.tpK : 0) || 0, hours: c?.hours || c?.rl?.hours || null });
  MB.withSet = (cfg, w, strat) => {
    if (strat || !cfg?.tp) { const o = {}; if (w.rr) o.rr = w.rr; if (w.hours) o.hours = w.hours; return Object.keys(o).length ? o : null; }
    const c = MB.withRR(cfg, w.rr), rl = { ...c.rl }; if (w.hours) rl.hours = w.hours; else delete rl.hours; if (Object.keys(rl).length) c.rl = rl; else delete c.rl; return c;
  };
  // trades d'une strategy() avec les réglages de l'utilisateur
  MB.listSet = (list, base, cfg) => { const L = cfg.hours ? list.filter((t) => MB.inHours(cfg.hours, t.t0)) : list; return cfg.rr ? MB.rrList(L, base, cfg.rr, cfg.tfMin) : L; };
  // ne garde que les bougies qui ont un signal : de quoi refaire la simulation plus tard, sans relancer le code Pine
  MB.compact = (S, c) => {
    const K = [...new Set([c.buy, c.sell, c.ex, c.ex0].filter((k) => k && S.ev[k]))], I = [...new Set(K.flatMap((k) => S.ev[k].i))].sort((a, b) => a - b), at = new Map(I.map((i, q) => [i, q])), r = (x) => Number.isFinite(x) ? Math.round(x * 1e7) / 1e7 : null, pick = (a) => I.map((i) => r(a[i])), o = { t: I.map((i) => S.t[i]), price: {}, ev: {} };
    for (const k of ['o', 'c', 'atr', 'lo', 'hi']) o[k] = pick(S[k]); for (const k of [c.slVar, c.tpVar, c.en]) if (k && S.price[k]) o.price[k] = pick(S.price[k]); for (const k of K) { const e = S.ev[k]; o.ev[k] = { kind: e.kind, side: e.side, i: e.i.map((i) => at.get(i)), d: e.d ? [...e.d] : null }; } return o;
  };
  // trades bruts d'une strategy(), en liste courte, et retour
  MB.packList = (T) => ({ L: T.flatMap((t) => [t.t0, t.t1 ?? null, t.d, t.e, Number.isFinite(t.sl) ? t.sl : null, Number.isFinite(t.tp) ? t.tp : null, t.x ?? null]) });
  MB.rawList = (L) => { const o = []; for (let i = 0; i + 6 < L.length; i += 7) o.push({ t0: L[i], t1: L[i + 1], d: L[i + 2], e: L[i + 3], sl: L[i + 4] ?? NaN, tp: L[i + 5] ?? NaN, x: L[i + 6] }); return o; };
  // les trades d'une strategy() avec un autre RR : même entrée, même SL, nouveau TP, bougie par bougie. Un trade qui commence pendant le précédent est sauté, sauf si le code les prenait déjà ensemble
  MB.rrList = (list, base, v, tfMin) => {
    const T = base.t, out = []; let free = -Infinity, was = -Infinity;
    for (const t of list.slice().sort((a, b) => a.t0 - b.t0)) {
      const k = Math.abs(t.e - t.sl), end = t.t1 ?? Infinity; if (t.t0 >= was && (t.t0 < free || (t.t0 === free && free !== was))) continue; was = Math.max(was, end); if (!(k > 0)) { out.push(t); free = Math.max(free, end); continue; }
      const tp = t.e + t.d * v * k, n = T.length, hit = t.x != null && (Math.abs(t.x - t.sl) < k * .15 || (Number.isFinite(t.tp) && Math.abs(t.x - t.tp) < Math.abs(t.tp - t.e) * .1)); let i = MB.find(T, t.t0), x = null, t1 = null;
      if (i < n && Math.abs(base.o[i] - t.e) > k * .001) { const z = MB.find(T, t.t0 + tfMin); let j = i; while (j < z && !(base.l[j] <= t.e && base.h[j] >= t.e)) j++; if (j < z) i = j; } // entrée au milieu de la bougie du chart
      for (let j = i; j < n; j++) { const s = t.d > 0 ? base.l[j] <= t.sl : base.h[j] >= t.sl, g = t.d > 0 ? base.h[j] >= tp : base.l[j] <= tp; if (s) { x = j > i && (t.d > 0 ? base.o[j] <= t.sl : base.o[j] >= t.sl) ? base.o[j] : t.sl; t1 = T[j]; break; } if (g) { x = tp; t1 = T[j]; break; } if (!hit && T[j] >= end) { x = t.x; t1 = t.t1; break; } }
      out.push({ ...t, tp, x, t1 }); free = Math.max(free, t1 ?? Infinity);
    }
    return out;
  };
  MB.filterRules = (r, A, risk) => { const done = [], out = [], ruled = { n: 0, by: {} }; for (const t of r.trades) { const D = done.filter((q) => q.t1 <= t.t0), b = MB.broken(A, t.t0, D.slice(-60), done.filter((q) => q.t1 > t.t0), risk); if (b.length) { ruled.n++; ruled.by[b[0]] = (ruled.by[b[0]] || 0) + 1; continue; } out.push(t); if (t.x != null) { done.push(t); done.sort((a, b) => a.t1 - b.t1); } } return { ...r, trades: out, ruled }; };
  // strategy() : quand le SL et le TP sont dans la même bougie du chart, les bougies plus petites disent lequel est touché en premier
  MB.finer = (list, base, tfMin) => {
    let fix = 0, amb = 0; if (!base || !tfMin || tfMin <= base.step) return { list, fix, amb };
    return { list: list.map((t) => {
      const xl = t.cut ? t.cut.l : t.x; if (t.x == null || !Number.isFinite(t.sl) || !Number.isFinite(t.tp)) return t; const k = Math.abs(t.e - t.sl), was = Math.abs(xl - t.tp) < k * .1 ? 'tp' : Math.abs(xl - t.sl) < k * .1 ? 'sl' : null; if (!was) return t;
      const a = MB.find(base.t, t.t1), z = MB.find(base.t, t.t1 + tfMin); let first = null, hs = false, ht = false, at = t.t1, half = !t.cut || t.cut.t < t.t1; // half : la première partie était déjà sortie
      for (let i = a; i < z; i++) { const s = t.d > 0 ? base.l[i] <= t.sl : base.h[i] >= t.sl, p = t.d > 0 ? base.h[i] >= t.tp : base.l[i] <= t.tp; hs ||= s; ht ||= p; if (!half && !first && !s && (t.d > 0 ? base.h[i] >= t.cut.p : base.l[i] <= t.cut.p)) half = true; if (!first && (s || p)) { first = s ? 'sl' : 'tp'; at = base.t[i]; if (s && p) amb++; } }
      if (first === 'sl' && !half) { fix++; const { cut, ...q } = t; void cut; return { ...q, x: t.sl, t1: at }; } // le SL est venu avant le premier TP
      if (!hs || !ht || first === was) return t; fix++; return { ...t, x: t.cut ? t.cut.w * t.cut.p + (1 - t.cut.w) * t[first] : t[first], t1: at };
    }), fix, amb };
  };
  MB.fromStrategy = (list0, cost, base, tfMin) => { const F = MB.finer(list0, base, tfMin), list = F.list, spr = spreadOf(cost, base), at = (t) => base ? spr(MB.find(base.t, t.d > 0 ? t.t0 : t.t1)) : spr(0); let spS = 0, spN = 0, swR = 0, swN = 0; const o = { amb: F.amb, fix: F.fix, bad: 0, skip: 0, trades: list.map((t) => { const o = { ...t, how: 'ouvert' }; if (t.x != null) { const c = at(t), sw = cost.swap ? MB.swapOf(cost.sym, t.d, t.e, t.t0, t.t1, cost.swap) : 0, p = (t.x - t.e) * t.d - c - (cost.com || 0) - sw, k = Math.abs(t.e - t.sl); if (sw) { o.sw = sw; swN++; if (k > 0) swR += sw / k; } spS += c; spN++; o.p = p; o.r = k > 0 ? p / k : NaN; o.pc = p / t.e * 100; const q = (t.x - t.e) * t.d, z = (t.tp - t.e) * t.d; o.how = t.cut ? 'partiel' : k > 0 && Math.abs(q + k) < k * .15 ? 'SL' : z > 0 && Math.abs(q - z) < z * .1 ? 'TP' : 'code'; } return o; }).sort((a, b) => a.t0 - b.t0) }; o.sp = spN ? spS / spN : 0; o.swR = swR; o.swN = swN; return o; };
  // résumé par périodes, pour l'optimisation : cuts = [début, coupure, ..., fin]
  MB.segs = (trades, cuts) => { const o = [], T = trades.filter((t) => t.x != null); let h = 0; for (const t of T) h = (h * 31 + t.t0 + Math.round((t.r || t.pc || 0) * 1000)) % 1e9; for (let i = 0; i + 1 < cuts.length; i++) { const s = MB.stats(T.filter((t) => t.t0 >= cuts[i] && t.t0 < cuts[i + 1])); o.push({ n: s.n, net: s.net, dd: s.dd, pf: s.pf, wr: s.wr, ls: s.ls, unit: s.unit }); } return { s: o, h }; };
  // ---- statistiques
  MB.stats = (trades, asIs) => { // asIs : garder l'ordre donné, par exemple l'ordre où l'utilisateur a fait ses trades
    const T = trades.filter((t) => t.x != null), withR = T.filter((t) => Number.isFinite(t.r)).length, unit = T.length && withR >= T.length * .95 ? 'R' : '%', v = (t) => unit === 'R' ? (Number.isFinite(t.r) ? t.r : 0) : t.pc;
    const s = { unit, n: T.length, open: trades.length - T.length, net: 0, w: 0, l: 0, gw: 0, gl: 0, dd: 0, ws: 0, ls: 0, best: 0, worst: 0, dw: 0, dl: 0, eq: [], months: {}, nl: 0, ns: 0, rl: 0, rs: 0, be: 0 };
    let pk = 0, a = 0, b = 0, runW = 0, runL = 0, nW = 0, nL = 0;
    for (const t of asIs ? T : T.slice().sort((x, y) => x.t1 - y.t1)) {
      const r = v(t); s.net += r; pk = Math.max(pk, s.net); s.dd = Math.max(s.dd, pk - s.net); s.eq.push([t.t1, s.net]);
      if (t.how === 'BE' && Math.abs(r) < .05) s.be++; // sortie à l'entrée : ni gain ni perte
      else if (r > 0) { s.w++; s.gw += r; s.dw += t.t1 - t.t0; if (!a) nW++; a++; b = 0; runW = a; } else { s.l++; s.gl -= r; s.dl += t.t1 - t.t0; if (!b) nL++; b++; a = 0; runL = b; }
      s.ws = Math.max(s.ws, a); s.ls = Math.max(s.ls, b); s.best = Math.max(s.best, r); s.worst = Math.min(s.worst, r);
      if (t.d > 0) { s.nl++; s.rl += r; } else { s.ns++; s.rs += r; }
      const D = new Date((t.t1 + MB.nyOffset(t.t1)) * 6e4), k = D.getUTCFullYear() + '-' + String(D.getUTCMonth() + 1).padStart(2, '0'), m = s.months[k] ??= { r: 0, n: 0, w: 0 };
      m.r += r; m.n++; if (r > 0) m.w++;
    }
    s.wr = s.w + s.l ? s.w / (s.w + s.l) * 100 : 0; s.pf = s.gl ? s.gw / s.gl : s.gw ? Infinity : 0; s.aw = s.w ? s.gw / s.w : 0; s.al = s.l ? s.gl / s.l : 0;
    s.aws = nW ? s.w / nW : 0; s.als = nL ? s.l / nL : 0; s.dw = s.w ? s.dw / s.w : 0; s.dl = s.l ? s.dl / s.l : 0;
    return s;
  };
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
