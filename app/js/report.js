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
  MB.SES3 = SES;
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
