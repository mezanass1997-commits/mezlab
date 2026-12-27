// Analyse des trades : filtres, sens, mois, fréquence, RR idéal, Monte Carlo réglable, export. Calcul seulement.
(function (g) {
  'use strict';
  const MB = g.MB, ny = (t) => t + MB.nyOffset(t), num = Number.isFinite;
  const SES = ['Asie', 'Londres', 'New York'];
  MB.sesName = (t) => { const h = (((ny(t) % 1440) + 1440) % 1440) / 60; return h >= 18 || h < 2 ? 'Asie' : h < 8 ? 'Londres' : 'New York'; };
  MB.dowOf = (t) => new Date(ny(t) * 6e4).getUTCDay();
  // F : { sym, d, ses, dow, tag, from, to }. Une liste vide ne filtre rien. tags(t) donne les tags d'un trade
  MB.pick = (T, F, tags) => T.filter((t) => t.x != null && (!F.sym?.length || F.sym.includes(t.sym)) && (!F.d || t.d === F.d) && (!F.ses?.length || F.ses.includes(MB.sesName(t.t0))) && (!F.dow?.length || F.dow.includes(MB.dowOf(t.t0))) && (!F.tag?.length || F.tag.some((q) => tags?.(t)?.includes(q))) && (!F.src?.length || F.src.includes(t.src)) && (F.from == null || t.t0 >= F.from) && (F.to == null || t.t0 < F.to));
  // résumé d'un groupe : th = seuil en R sous lequel un trade compte comme break-even
  MB.sumUp = (T, unit = 'R', th = 0) => { let r = 0, w = 0, l = 0, be = 0, gw = 0, gl = 0, best = -Infinity, worst = Infinity; for (const t of T) { const v = MB.val(t, unit); r += v; if (Math.abs(v) <= th + 1e-9 || (t.how === 'BE' && Math.abs(v) < .05)) be++; else if (v > 0) { w++; gw += v; } else { l++; gl -= v; } best = Math.max(best, v); worst = Math.min(worst, v); } return { n: T.length, r, w, l, be, wr: w + l ? w / (w + l) * 100 : 0, aw: w ? gw / w : 0, al: l ? gl / l : 0, pf: gl ? gw / gl : gw ? Infinity : 0, best: T.length ? best : 0, worst: T.length ? worst : 0, avg: T.length ? r / T.length : 0 }; };
  MB.groups = (T, f, unit, th) => { const o = new Map(); for (const t of T) { const k = f(t); if (!o.has(k)) o.set(k, []); o.get(k).push(t); } return new Map([...o].map(([k, q]) => [k, MB.sumUp(q, unit, th)])); };
  // combien de trades par jour, semaine et mois où il y a eu au moins un trade
  MB.freq = (T) => {
    const D = new Map(), W = new Map(), M = new Map(), add = (m, k) => m.set(k, (m.get(k) || 0) + 1), dow = [0, 0, 0, 0, 0, 0, 0], dn = dow.map(() => new Set());
    for (const t of T) { const d = MB.tradeDay(t.t0), wd = (d + 4) % 7, k = MB.dayKey(t.t0, t.sym); add(D, d); add(W, Math.floor((d + 3) / 7)); add(M, k.slice(0, 7)); dow[wd]++; dn[wd].add(d); }
    const av = (m) => m.size ? T.length / m.size : 0; return { day: av(D), week: av(W), month: av(M), days: D.size, dow: dow.map((n, i) => n / (dn[i].size || 1)), weeks: [...W].sort((a, b) => a[0] - b[0]), months: [...M].sort() };
  };
  // jusqu'où le prix est allé dans le sens du trade : pendant le trade (mfe, mae) et avant de toucher le SL de départ (run), pour 5 jours au plus
  MB.excursion = (B, T, max = 7200) => T.map((t) => {
    const k = Math.abs(t.e - t.sl); if (!(k > 0) || t.t1 == null) return null; const n = B.t.length, z = Math.max(t.t1, t.t0 + max); let i = MB.find(B.t, t.t0), mfe = 0, mae = 0, run = 0, hit = false; // la bougie d’entrée incomplète ne compte pas
    for (; i < n && B.t[i] < z; i++) { const s = t.d < 0 ? B.s?.[i] || 0 : 0, up = (t.d > 0 ? B.h[i] - t.e : t.e - B.l[i] - s) / k, dn = (t.d > 0 ? t.e - B.l[i] : B.h[i] + s - t.e) / k, on = B.t[i] < t.t1; if (!hit && dn >= 1 - 1e-9) hit = true; if (!hit) run = Math.max(run, up); if (on) { mae = Math.min(mae, -dn); if (dn < 1 - 1e-9 || t.r > 0) mfe = Math.max(mfe, up); } if (hit && !on) break; }
    const r2 = (x) => Math.round(x * 100) / 100; return { mfe: r2(Math.max(mfe, t.r || 0)), mae: r2(Math.max(mae, Math.min(-1, t.r || 0))), run: r2(Math.max(run, 0)) };
  });
  // Monte Carlo avec les chiffres de l'utilisateur : n courbes de k trades. gain et perte en $, réussite en %
  MB.mcLines = ({ n = 10, k = 100, start = 10000, gain, loss, wr }, seed = 11) => {
    let s = seed; const R = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    n = Math.max(1, Math.min(200, Math.round(n))); k = Math.max(1, Math.min(2000, Math.round(k))); const L = []; let mw = 0, ml = 0, W = 0, X = 0, dd = 0, ruin = 0;
    for (let i = 0; i < n; i++) { let b = start, p = start, cw = 0, cl = 0, d = 0; const e = [b]; for (let j = 0; j < k; j++) { if (R() * 100 < wr) { b += gain; W++; cw++; cl = 0; mw = Math.max(mw, cw); } else { b -= loss; X++; cl++; cw = 0; ml = Math.max(ml, cl); } p = Math.max(p, b); d = Math.max(d, (p - b) / p * 100); e.push(b); } if (Math.min(...e) <= 0) ruin++; dd = Math.max(dd, d); L.push(e); }
    const E = L.map((e) => e.at(-1)); return { L, avg: E.reduce((a, b) => a + b, 0) / n, max: Math.max(...E), min: Math.min(...E), pf: X * loss ? W * gain / (X * loss) : Infinity, mw, ml, win: W, lose: X, up: E.filter((x) => x > start).length / n * 100, dd, ruin };
  };
  // série de jours : jours de suite où l'utilisateur a travaillé, jusqu'à aujourd'hui (ou hier, si la journée n'est pas finie)
  MB.streakDays = (days, today) => { const S = new Set(days); let d = S.has(today) ? today : today - 1, n = 0; while (S.has(d)) { n++; d--; } return n; };
  MB.csv = (T, head, row) => '\ufeff' + [head, ...T.map(row)].map((r) => r.map((x) => { const s = String(x ?? ''); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : /^[=+@]/.test(s) && !/^\+?[\d.,]+$/.test(s) ? "'" + s : s; }).join(';')).join('\r\n');
  // ---- rapport : tout ce qui se calcule sur une liste de trades fermés
  const vv = (t, unit) => unit === 'R' ? (num(t.r) ? t.r : 0) : t.pc || 0, byEnd = (T) => T.filter((t) => t.t1 != null).sort((a, b) => a.t1 - b.t1);
  MB.perf = (trades, unit = 'R') => {
    const T = byEnd(trades), s = { n: T.length, net: 0, w: 0, l: 0, gw: 0, gl: 0, best: -Infinity, worst: Infinity, ws: 0, ls: 0, dw: 0, dl: 0, dur: 0, dd: 0, eq: [] }; let pk = 0, a = 0, b = 0;
    for (const t of T) { const v = vv(t, unit), d = t.t1 - t.t0; s.net += v; s.dur += d; s.best = Math.max(s.best, v); s.worst = Math.min(s.worst, v); if (t.how === 'BE' && Math.abs(v) < .05) { /* sortie à l'entrée */ } else if (v > 0) { s.w++; s.gw += v; s.dw += d; a++; b = 0; } else { s.l++; s.gl -= v; s.dl += d; b++; a = 0; } s.ws = Math.max(s.ws, a); s.ls = Math.max(s.ls, b); pk = Math.max(pk, s.net); s.dd = Math.max(s.dd, pk - s.net); s.eq.push([t.t1, s.net]); }
    if (!s.n) { s.best = s.worst = 0; } s.wr = s.w + s.l ? s.w / (s.w + s.l) * 100 : 0; s.pf = s.gl ? s.gw / s.gl : s.gw ? Infinity : 0; s.aw = s.w ? s.gw / s.w : 0; s.al = s.l ? s.gl / s.l : 0; s.dw = s.w ? s.dw / s.w : 0; s.dl = s.l ? s.dl / s.l : 0; s.dur = s.n ? s.dur / s.n : 0; s.exp = s.n ? s.net / s.n : 0;
    const D = MB.sinks(s.eq); s.dda = D.length ? D.reduce((x, q) => x + q.v, 0) / D.length : 0; s.ddt = D.reduce((x, q) => Math.max(x, (q.z ?? T[T.length - 1].t1) - q.a), 0); return s;
  };
  // creux de la courbe : a = dernier sommet, z = sommet refait (null si pas encore), v = profondeur. Du plus gros au plus petit
  MB.sinks = (eq, max = Infinity) => { const D = []; let pk = 0, at = eq[0]?.[0] ?? 0, q = null; for (const [t, v] of eq) { if (v >= pk - 1e-9) { if (q) { q.z = t; D.push(q); q = null; } pk = Math.max(pk, v); at = t; } else { q ||= { a: at, z: null, v: 0 }; q.v = Math.max(q.v, pk - v); } } if (q) D.push(q); return D.sort((x, y) => y.v - x.v).slice(0, max); };
  // mois du premier au dernier trade, les mois sans trade comptent pour 0. Sharpe et Sortino sur un an
  MB.months = (T, unit = 'R') => { const Q = byEnd(T), M = new Map(), k = (t) => { const D = new Date(ny(t) * 6e4); return D.getUTCFullYear() * 12 + D.getUTCMonth(); }; if (!Q.length) return { n: 0, up: 0, avg: 0, sharpe: NaN, sortino: NaN }; for (let i = k(Q[0].t1); i <= k(Q[Q.length - 1].t1); i++) M.set(i, 0); for (const t of Q) M.set(k(t.t1), M.get(k(t.t1)) + vv(t, unit)); const V = [...M.values()], n = V.length, avg = V.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(V.reduce((a, v) => a + (v - avg) ** 2, 0) / Math.max(1, n - 1)), ds = Math.sqrt(V.reduce((a, v) => a + Math.min(0, v) ** 2, 0) / n); return { n, up: V.filter((v) => v > 0).length, avg, sharpe: n > 2 && sd ? avg / sd * Math.sqrt(12) : NaN, sortino: n > 2 && ds ? avg / ds * Math.sqrt(12) : NaN }; };
  // séries : trades gagnés ou perdus de suite
  MB.runs = (T, unit = 'R') => { const o = []; for (const t of byEnd(T)) { const v = vv(t, unit); if (Math.abs(v) < 1e-9 || (t.how === 'BE' && Math.abs(v) < .05)) continue; const d = Math.sign(v), q = o[o.length - 1]; if (q && q.d === d) { q.n++; q.r += v; } else o.push({ d, n: 1, r: v }); } return o; };
  // histogramme avec des marches rondes, 0 est toujours au bord d'une barre
  MB.hist = (V, max = 24) => { let lo = Math.min(0, ...V), hi = Math.max(0, ...V); const S = V.slice().sort((a, b) => a - b); hi = Math.min(hi, Math.max(1e-6, S[Math.floor(S.length * .99)] * 1.5)); lo = Math.max(lo, Math.min(-1e-6, S[Math.floor(S.length * .01)] * 1.5)); const raw = (hi - lo) / max || 1, e = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].find((q) => q * e >= raw - 1e-12) * e, a = Math.floor(lo / st + 1e-9) * st, k = Math.max(1, Math.round((Math.ceil(hi / st - 1e-9) * st - a) / st)), n = new Array(k).fill(0); for (const v of V) n[Math.max(0, Math.min(k - 1, Math.floor((v - a) / st + 1e-9)))]++; return { a, st, n }; };
  // par heure (h), jour (d) ou mois (m) d'entrée, heure de New York
  MB.moments = (T, unit = 'R', by = 'h') => { const o = new Map(); for (const t of T) { if (t.t1 == null) continue; const L = ny(t.t0), k = by === 'h' ? Math.floor((((L % 1440) + 1440) % 1440) / 60) : by === 'd' ? new Date(L * 6e4).getUTCDay() : new Date(L * 6e4).getUTCMonth(), v = vv(t, unit), e = o.get(k) || { k, n: 0, w: 0, l: 0, r: 0 }; e.n++; e.r += v; if (v > 1e-9) e.w++; else if (v < -1e-9) e.l++; o.set(k, e); } return [...o.values()].sort((a, b) => (by === 'd' ? (a.k || 7) - (b.k || 7) : a.k - b.k)); };
  MB.SES3 = SES;
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
