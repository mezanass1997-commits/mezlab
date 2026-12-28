// Indicateurs prêts (ICT, SMC, price action, moyennes, oscillateurs) : liste, réglages et calculs, sans rien dessiner. auto.js les montre sur le chart.
// Un calcul lit seulement les bougies reçues. En replay le chart lui donne le passé, donc aucun indicateur ne voit le futur.
(function (g) {
  'use strict';
  const MB = g.MB, DAY = 1440, OK = Number.isFinite, nan = (n) => new Float64Array(n).fill(NaN), mod = (a, b) => ((a % b) + b) % b;
  const X = MB.ix = { list: [], by: {} }, tfm = (k) => MB.tfMin(k), mm = (s) => { const [h, m] = String(s).split(':'); return mod((+h || 0) * 60 + (+m || 0), DAY); };
  const C = { up: '#089981', dn: '#f23645', bl: '#4c8dff', or: '#f5a623', vi: '#8b7cf0', pu: '#ab47bc', cy: '#26c6da', ye: '#d4ac3a', gr: '#8b96ab', pk: '#e11d48', br: '#ea580c' };

  // ---- outils de calcul
  const M = X.M = {
    src(d, s) { const n = d.t.length, o = new Float64Array(n); if (!s || s === 'c') return d.c; if (d[s]) return d[s]; for (let i = 0; i < n; i++) o[i] = s === 'hl2' ? (d.h[i] + d.l[i]) / 2 : s === 'hlc3' ? (d.h[i] + d.l[i] + d.c[i]) / 3 : (d.o[i] + d.h[i] + d.l[i] + d.c[i]) / 4; return o; },
    sma(v, n) { const o = nan(v.length); let s = 0, k = 0; for (let i = 0; i < v.length; i++) { if (!OK(v[i])) { s = k = 0; continue; } s += v[i]; if (++k > n) { s -= v[i - n]; k = n; } if (k === n) o[i] = s / n; } return o; },
    exp(v, n, q) { const o = nan(v.length); let s = 0, k = 0, e = NaN; for (let i = 0; i < v.length; i++) { if (!OK(v[i])) continue; if (k < n) { s += v[i]; if (++k === n) o[i] = e = s / n; } else o[i] = e += (v[i] - e) * q; } return o; }, // départ sur la moyenne simple, comme TradingView
    ema: (v, n) => M.exp(v, n, 2 / (n + 1)), rma: (v, n) => M.exp(v, n, 1 / n),
    wma(v, n) { const o = nan(v.length), w = n * (n + 1) / 2; for (let i = n - 1; i < v.length; i++) { let s = 0; for (let k = 0; k < n; k++) s += v[i - k] * (n - k); o[i] = s / w; } return o; },
    hma(v, n) { const a = M.wma(v, Math.max(1, Math.floor(n / 2))), b = M.wma(v, n), q = Math.max(1, Math.round(Math.sqrt(n))), r = a.map((x, i) => 2 * x - b[i]), o = nan(v.length); const w = q * (q + 1) / 2; for (let i = n + q - 2; i < v.length; i++) { let s = 0; for (let k = 0; k < q; k++) s += r[i - k] * (q - k); o[i] = s / w; } return o; },
    vwma(v, n, vol) { if (!vol) return M.sma(v, n); const a = M.sma(v.map((x, i) => x * vol[i]), n), b = M.sma(vol, n); return a.map((x, i) => b[i] > 0 ? x / b[i] : NaN); },
    dev(v, n) { const m = M.sma(v, n), o = nan(v.length); for (let i = n - 1; i < v.length; i++) if (OK(m[i])) { let s = 0; for (let k = 0; k < n; k++) s += (v[i - k] - m[i]) ** 2; o[i] = Math.sqrt(s / n); } return [m, o]; },
    tr(d) { return d.c.map((_, i) => i ? Math.max(d.h[i], d.c[i - 1]) - Math.min(d.l[i], d.c[i - 1]) : d.h[i] - d.l[i]); },
    atr: (d, n) => M.rma(M.tr(d), n),
    top(v, n) { const o = nan(v.length); for (let i = n - 1; i < v.length; i++) { let m = -Infinity; for (let k = 0; k < n; k++) if (v[i - k] > m) m = v[i - k]; o[i] = m; } return o; },
    bot(v, n) { const o = nan(v.length); for (let i = n - 1; i < v.length; i++) { let m = Infinity; for (let k = 0; k < n; k++) if (v[i - k] < m) m = v[i - k]; o[i] = m; } return o; },
    // sommets et creux : un sommet est connu seulement R bougies plus tard. h[i] et l[i] donnent le sommet et le creux confirmés à la bougie i, ou -1
    piv(d, nc, L, R = L) {
      const h = new Int32Array(d.t.length).fill(-1), l = new Int32Array(d.t.length).fill(-1);
      for (let i = L; i + R < nc; i++) { const x = d.h[i], y = d.l[i]; let a = true, b = true; for (let k = 1; k <= R && (a || b); k++) { if (d.h[i + k] >= x) a = false; if (d.l[i + k] <= y) b = false; } for (let k = 1; k <= L && (a || b); k++) { if (d.h[i - k] > x) a = false; if (d.l[i - k] < y) b = false; } if (a) h[i + R] = i; if (b) l[i + R] = i; }
      return { h, l };
    },
    // heure locale de chaque bougie. Gardée en mémoire : en replay, seule la nouvelle bougie est calculée
    loc(t, tz) {
      let q = locs.find((e) => e.b === t.buffer && e.o === t.byteOffset && e.z === tz); const n = t.length; if (!q) { q = { b: t.buffer, o: t.byteOffset, z: tz, n: 0, a: new Float64Array(n + 512) }; locs.push(q); if (locs.length > 12) locs.shift(); }
      if (q.a.length < n) { const a = new Float64Array(n + 2048); a.set(q.a.subarray(0, q.n)); q.a = a; } let H = null, f = 0; for (let i = q.n; i < n; i++) { const k = Math.floor(t[i] / 60); if (k !== H) { H = k; f = MB.tzOffset(tz, t[i]); } q.a[i] = t[i] + f; } q.n = Math.max(q.n, n); return q.a;
    }
  }, locs = [];

  // ---- plus grand timeframe : i0 = première bougie du chart dans chaque grande bougie, nc = nombre de grandes bougies fermées
  const htf = (w, x, k) => {
    if (!k || tfm(k) <= x.tf || !w.t.length || (k !== 'D' && tfm(k) % x.tf)) return null; const s = MB.aggregate(x.sym, { t: w.t, o: w.o, h: w.h, l: w.l, c: w.c, v: w.v, step: x.tfk }, k), m = s.t.length, i0 = s.i0 = new Int32Array(m + 1);
    for (let j = 0; j < m; j++) i0[j] = MB.find(w.t, s.t[j]); i0[m] = w.t.length; s.nc = k !== 'D' && x.nc === w.t.length && w.t[x.nc - 1] + x.tf >= s.t[m - 1] + tfm(k) ? m : m - 1; return s;
  };
  const base = (w, x, k) => htf(w, x, k) || { t: w.t, o: w.o, h: w.h, l: w.l, c: w.c, v: w.v, nc: x.nc }, at = (s, j) => s.i0 ? s.i0[j] : j, end = (s, j) => s.i0 ? s.i0[j + 1] - 1 : j, eps = (x) => .5 * 10 ** -x.dec;

  // ---- briques communes
  // trous de prix : trois bougies, la première et la troisième ne se touchent pas
  const fvgs = (s, min, e) => { const A = min > 0 ? M.atr(s, 14) : null, G = []; for (let i = s.i0 ? 3 : 2; i < s.nc; i++) { const z = Math.max(e, A ? (A[i - 1] || 0) * min : 0); if (s.l[i] - s.h[i - 2] > z && s.c[i - 1] > s.h[i - 2]) G.push({ i: at(s, i - 1), c: end(s, i), d: 1, t: s.l[i], b: s.h[i - 2] }); else if (s.l[i - 2] - s.h[i] > z && s.c[i - 1] < s.l[i - 2]) G.push({ i: at(s, i - 1), c: end(s, i), d: -1, t: s.l[i - 2], b: s.h[i] }); } return G; };
  // quand chaque trou est-il rempli ? e = bougie du remplissage, x = jusqu'où le prix est déjà entré dedans
  const fill = (w, x, G, by) => {
    const n = w.t.length, U = [], D = [], u = (g, p) => by === 'm' ? p <= (g.t + g.b) / 2 : by === 'c' ? p < g.b : p <= g.b, v = (g, p) => by === 'm' ? p >= (g.t + g.b) / 2 : by === 'c' ? p > g.t : p >= g.t; let q = 0;
    for (let i = 0; i < n; i++) { const lo = by === 'c' ? i < x.nc ? w.c[i] : Infinity : w.l[i], hi = by === 'c' ? i < x.nc ? w.c[i] : -Infinity : w.h[i]; while (U.length && u(U[U.length - 1], lo)) U.pop().e = i; while (D.length && v(D[D.length - 1], hi)) D.pop().e = i; while (q < G.length && G[q].c <= i) { const z = G[q++]; (z.d > 0 ? U : D).push(z); } }
    let a = Infinity, z = -Infinity, i = n - 1; for (let k = G.length - 1; k >= 0; k--) { const f = G[k]; for (; i > f.c; i--) { if (w.l[i] < a) a = w.l[i]; if (w.h[i] > z) z = w.h[i]; } f.x = f.d > 0 ? a : z; } return G;
  };
  // une zone qui tient tant que le prix ne ferme pas de l'autre côté
  const hold = (w, x, z, wick) => { const n = wick ? w.t.length : x.nc; for (let i = z.c + 1; i < n; i++) { if (z.k == null && (z.d > 0 ? w.l[i] <= z.t : w.h[i] >= z.b)) z.k = i; if (z.d > 0 ? (wick ? w.l[i] : w.c[i]) < z.b : (wick ? w.h[i] : w.c[i]) > z.t) { z.e = i; break; } } return z; };
  // structure : le prix casse le dernier sommet ou le dernier creux. BOS = la tendance continue, CHoCH = elle change
  const struct = (s, len, wick) => {
    const P = M.piv(s, s.nc, len), E = []; let H = null, L = null, tr = 0;
    for (let i = 0; i < s.nc; i++) {
      if (P.h[i] >= 0) H = { i: P.h[i], y: s.h[P.h[i]] }; if (P.l[i] >= 0) L = { i: P.l[i], y: s.l[P.l[i]] }; const u = wick ? s.h[i] : s.c[i], v = wick ? s.l[i] : s.c[i];
      if (H && u > H.y) { E.push({ i: H.i, j: i, y: H.y, d: 1, k: tr < 0 ? 1 : 0 }); H = null; tr = 1; } if (L && v < L.y) { E.push({ i: L.i, j: i, y: L.y, d: -1, k: tr > 0 ? 1 : 0 }); L = null; tr = -1; }
    }
    return E;
  };
  // order block : la dernière bougie contraire avant le mouvement qui casse la structure
  const blocks = (s, len, body, gap, e) => {
    const B = [], seen = new Set(); for (const q of struct(s, len, false)) {
      let m = q.i + 1; for (let k = m; k <= q.j; k++) if (q.d > 0 ? s.l[k] < s.l[m] : s.h[k] > s.h[m]) m = k; let k = m; for (let r = m; r >= Math.max(0, m - 4); r--) if (q.d > 0 ? s.c[r] < s.o[r] : s.c[r] > s.o[r]) { k = r; break; }
      if (seen.has(k * q.d) || (s.i0 && k < 1)) continue; if (gap) { let f = false; for (let r = Math.max(2, k + 1); r <= q.j && !f; r++) f = q.d > 0 ? s.l[r] - s.h[r - 2] > e : s.l[r - 2] - s.h[r] > e; if (!f) continue; }
      seen.add(k * q.d); B.push({ i: at(s, k), c: end(s, q.j), d: q.d, t: body ? Math.max(s.o[k], s.c[k]) : s.h[k], b: body ? Math.min(s.o[k], s.c[k]) : s.l[k] });
    } return B;
  };
  // plages d'heures (sessions, killzones…) : une plage par jour, avec haut, bas, ouverture et moyenne
  const spans = (w, x, R, tz) => {
    const L = M.loc(w.t, tz), n = w.t.length, G = []; R.forEach((r, k) => { if (!r.on || r.f === r.t) return; let q = null; for (let i = 0; i < n; i++) { const m = mod(L[i], DAY); if (!(r.f < r.t ? m >= r.f && m < r.t : m >= r.f || m < r.t)) { if (q) q.end = true; q = null; continue; } const id = Math.floor((L[i] - r.f) / DAY); if (!q || q.id !== id) { if (q) q.end = true; q = { r, k, id, i, j: i, H: i, L: i, o: w.o[i], s: 0, n: 0, cut: i === 0 && x.off > 0 }; G.push(q); } q.j = i; if (w.h[i] > w.h[q.H]) q.H = i; if (w.l[i] < w.l[q.L]) q.L = i; q.s += w.c[i]; q.n++; } if (q && L[n - 1] + x.tf >= q.id * DAY + r.f + mod(r.t - r.f, DAY) && x.nc === n) q.end = true; }); return G.filter((q) => !q.cut);
  };
  const row = (v, o) => ({ on: v[0], s: v[1], f: mm(v[2]), t: mm(v[3]), c: v[4], ...o });
  // jours, semaines et mois de marché (de 17:00 à 17:00, New York)
  const dayN = (t) => X.utc ? Math.floor(t / DAY) : MB.tradeDay(t), num = { D: dayN, W: (t) => Math.floor((dayN(t) + 3) / 7), M: (t) => { const D = new Date(dayN(t) * 864e5); /* X.utc : prix live, la journée commence à minuit UTC */ return D.getUTCFullYear() * 12 + D.getUTCMonth(); } };
  const day0 = { D: (k) => k, W: (k) => k * 7 - 3, M: (k) => Date.UTC(Math.floor(k / 12), mod(k, 12), 1) / 864e5 }, tDay = (d) => { if (X.utc) return d * DAY; const u = d * DAY - 420; return u - MB.nyOffset(u + 300); }, mem = new WeakMap();
  const per = (w, K, k) => { // une période finie ne change plus : on la garde
    let m = mem.get(w.t.buffer); if (!m) mem.set(w.t.buffer, m = new Map()); const key = w.t.byteOffset + K + k, was = m.get(key); if (was && was.b < w.t.length) return was; /* en replay, un retour en arrière peut rouvrir une période finie : elle est alors recalculée */
    const a = MB.find(w.t, tDay(day0[K](k))), b = MB.find(w.t, tDay(day0[K](k + 1))), q = { a, b, h: -Infinity, l: Infinity }; for (let i = a; i < b; i++) { if (w.h[i] > q.h) q.h = w.h[i]; if (w.l[i] < q.l) q.l = w.l[i]; } if (b < w.t.length) m.set(key, q); return q;
  };
  const prev = (w, K, k) => { for (let i = 1; i < 8; i++) { const q = per(w, K, k - i); if (q.b > q.a) return q.a > 0 ? q : null; } return null; };
  const seen = (w, x, K, all) => { const z = num[K](w.t[w.t.length - 1]); if (!all) return [z]; const a = num[K](w.t[x.a]), b = num[K](w.t[Math.min(x.b, w.t.length - 1)]), L = []; for (let k = Math.max(a, b - 400); k <= b; k++) L.push(k); return L; }; // périodes à montrer
  // dernière jambe du prix : du dernier creux au dernier sommet, ou l'inverse
  const leg = (w, x, len) => { const P = M.piv(w, x.nc, len); let H = -1, L = -1; for (let i = x.nc - 1; i >= 0 && (H < 0 || L < 0); i--) { if (H < 0 && P.h[i] >= 0) H = P.h[i]; if (L < 0 && P.l[i] >= 0) L = P.l[i]; } if (H < 0 || L < 0) return null; const s = Math.min(H, L); for (let i = s; i < w.t.length; i++) { if (w.h[i] > w.h[H]) H = i; if (w.l[i] < w.l[L]) L = i; } return { i: Math.min(H, L), H, L, h: w.h[H], l: w.l[L], up: H > L }; };
  const last = (L, n) => n > 0 ? L.slice(-n) : [];
  X.gapText = (sym, v) => { const m = MB.MARKETS[sym] || {}; return m.type === 'forex' ? String(Math.round(v / (/JPY$/.test(sym) ? .01 : .0001) * 10) / 10).replace('.', ',') + ' pips' : v.toFixed(v < 100 ? 2 : 0).replace('.', ',') + (/^(XAU|BTC)/.test(sym) ? ' $' : ' pts'); };

  // ---- réglages : [clé, nom, type, valeur de départ, options]. Types : n nombre, b oui/non, s choix, c couleur, h heure, a transparence, w épaisseur, d trait, x plusieurs cases sur une ligne, g titre
  const TF = ['tf', 'Timeframe', 's', '', [['', 'Celui du chart'], ['15', '15m'], ['30', '30m'], ['60', '1h'], ['240', '4h'], ['D', '1 jour']]], SRC = ['src', 'Prix utilisé', 's', 'c', [['c', 'Clôture'], ['o', 'Ouverture'], ['h', 'Haut'], ['l', 'Bas'], ['hl2', 'Milieu (H+L)/2'], ['hlc3', '(H+L+C)/3'], ['ohlc4', '(O+H+L+C)/4']]];
  const TZ = ['tz', 'Fuseau des heures', 's', 'America/New_York', [['America/New_York', 'New York'], ['Africa/Casablanca', 'Maroc'], ['Europe/London', 'Londres'], ['UTC', 'UTC']]], W = (v = 1) => ['w', 'Épaisseur', 'w', v], D = (v = 0) => ['d', 'Trait', 'd', v], AL = (v) => ['al', 'Remplissage', 'a', v], LB = ['lb', 'Afficher le nom', 'b', true], UP = (n = 'Couleur haussière') => ['up', n, 'c', C.up], DN = (n = 'Couleur baissière') => ['dn', n, 'c', C.dn], HR = ['b', 't', 'h', 'h', 'c'];
  const tn = (k) => k ? k === 'D' ? ' 1J' : +k >= 60 ? ` ${k / 60}h` : ` ${k}m` : '';
  const add = (k, n, gr, t, o) => { const d = { k, n, g: gr, t, in: [], st: [], ...o }; X.list.push(d); X.by[k] = d; };
  X.groups = [['ict', 'ICT'], ['smc', 'SMC'], ['pa', 'Price action'], ['ma', 'Moyennes'], ['osc', 'Oscillateurs']];
  X.defs = (k, sym) => { const o = {}, d = X.by[k]; for (const f of [...d.in, ...d.st]) if (f[2] !== 'g') o[f[0]] = f[3]; return { ...o, ...d.dv?.(sym) }; };
  X.p = (q, sym) => ({ ...X.defs(q.k, sym), ...q.p });

  // ==== ICT
  add('kz', 'Killzones', 'ict', 'Les heures où le prix bouge le plus : Asie, Londres, New York. Avec le haut et le bas de chacune si tu veux.', {
    q: 'ict asian london new york session kill zone', mt: 60, dv: (sym) => /^(US100|SP500)$/.test(sym) ? { r3: [true, 'NY AM', '08:30', '11:00', C.br], r4: [true, 'NY PM', '13:30', '16:00', '#a855f7'] } : {},
    in: [['r1', '', 'x', [true, 'Asie', '20:00', '00:00', C.pk], HR], ['r2', '', 'x', [true, 'Londres', '02:00', '05:00', '#2563eb'], HR], ['r3', '', 'x', [true, 'New York', '07:00', '10:00', C.br], HR], ['r4', '', 'x', [true, 'London close', '10:00', '12:00', '#a855f7'], HR], TZ, ['pv', 'Haut et bas prolongés jusqu’à être pris', 'b', false], ['nb', 'Combien de jours pour ces lignes', 'n', 2, { min: 1, max: 20 }]],
    st: [['sty', 'Affichage', 's', 'v', [['v', 'Bande sur toute la hauteur'], ['b', 'Boîte du haut au bas']]], AL(10), LB, W(1)], calc: hours
  });
  add('sb', 'Silver Bullet', 'ict', 'Les trois fenêtres d’une heure de la stratégie Silver Bullet : 3h, 10h et 14h, heure de New York.', {
    q: 'ict silver bullet', mt: 60, in: [['r1', '', 'x', [true, 'SB Londres', '03:00', '04:00', '#2563eb'], HR], ['r2', '', 'x', [true, 'SB AM', '10:00', '11:00', C.ye], HR], ['r3', '', 'x', [true, 'SB PM', '14:00', '15:00', '#a855f7'], HR], TZ, ['pv', 'Haut et bas prolongés jusqu’à être pris', 'b', false], ['nb', 'Combien de jours pour ces lignes', 'n', 2, { min: 1, max: 20 }]],
    st: [['sty', 'Affichage', 's', 'v', [['v', 'Bande sur toute la hauteur'], ['b', 'Boîte du haut au bas']]], AL(14), LB, W(1)], calc: hours
  });
  add('mac', 'Macros ICT', 'ict', 'Les petites fenêtres de 20 à 30 minutes où l’algorithme cherche la liquidité.', {
    q: 'ict macro', mt: 15, in: [['r1', '', 'x', [true, '02:33', '02:33', '03:00', C.cy], HR], ['r2', '', 'x', [true, '04:03', '04:03', '04:30', C.cy], HR], ['r3', '', 'x', [true, '08:50', '08:50', '09:10', C.cy], HR], ['r4', '', 'x', [true, '09:50', '09:50', '10:10', C.cy], HR], ['r5', '', 'x', [true, '10:50', '10:50', '11:10', C.cy], HR], ['r6', '', 'x', [true, '11:50', '11:50', '12:10', C.cy], HR], ['r7', '', 'x', [true, '13:10', '13:10', '13:40', C.cy], HR], ['r8', '', 'x', [true, '15:15', '15:15', '15:45', C.cy], HR], TZ],
    st: [['sty', 'Affichage', 's', 'v', [['v', 'Bande sur toute la hauteur'], ['b', 'Boîte du haut au bas']]], AL(12), LB, W(1)], calc: hours
  });
  function hours(w, x, p) {
    const R = []; for (let i = 1; i < 9; i++) if (p['r' + i]) R.push(row(p['r' + i])); const G = spans(w, x, R, p.tz), o = { bd: [], bx: [], sg: [] };
    for (const q of G) if (p.sty === 'v') o.bd.push({ i: q.i, j: q.j, c: q.r.c, al: p.al, s: p.lb ? q.r.s : '' }); else o.bx.push({ i: q.i, j: q.j, t: w.h[q.H], b: w.l[q.L], c: q.r.c, al: p.al, w: p.w, s: p.lb ? q.r.s : '', sp: 't' });
    if (p.pv) R.forEach((r, k) => { for (const q of last(G.filter((z) => z.k === k && z.end), p.nb)) for (const [i, y, s] of [[q.H, w.h[q.H], 1], [q.L, w.l[q.L], -1]]) { let e = null; for (let u = q.j + 1; u < w.t.length && e == null; u++) if (s > 0 ? w.h[u] > y : w.l[u] < y) e = u; o.sg.push({ i, j: e, y, c: r.c, w: p.w, d: 0, s: `${r.s} ${s > 0 ? 'H' : 'L'}`, sp: 'r', up: s > 0, ci: q.j }); } }); return o;
  }
  add('ses', 'Sessions', 'ict', 'Une boîte par session, du plus haut au plus bas, avec sa taille et son prix moyen.', {
    q: 'trading sessions tokyo london new york asia', mt: 60, in: [['r1', '', 'x', [true, 'Asie', '18:00', '02:00', C.pk], HR], ['r2', '', 'x', [true, 'Londres', '02:00', '08:00', '#2563eb'], HR], ['r3', '', 'x', [true, 'New York', '08:00', '17:00', C.br], HR], ['r4', '', 'x', [false, 'Session 4', '09:30', '16:00', '#a855f7'], HR], TZ, LB, ['rg', 'Afficher la taille de la session', 'b', true], ['av', 'Afficher le prix moyen', 'b', true], ['oc', 'Lignes d’ouverture et de clôture', 'b', false]],
    st: [AL(12), W(1)], calc(w, x, p) {
      const o = { bx: [], sg: [] }; for (const q of spans(w, x, [1, 2, 3, 4].map((i) => row(p['r' + i])), p.tz)) {
        const h = w.h[q.H], l = w.l[q.L], c = q.r.c, m = q.s / q.n, s = []; if (p.lb) s.push(q.r.s); if (p.rg) s.push('Taille ' + X.gapText(x.sym, h - l)); if (p.av) s.push('Moy. ' + m.toFixed(x.dec).replace('.', ',')); o.bx.push({ i: q.i, j: q.j, t: h, b: l, c, al: p.al, w: p.w, s, sp: 'b' });
        if (p.av) o.sg.push({ i: q.i, j: q.j, y: m, c, w: 1.5, d: 2, full: true }); if (p.oc) for (const y of [q.o, w.c[q.j]]) o.sg.push({ i: q.i, j: q.j, y, c, w: 1, d: 1, full: true });
      } return o;
    }
  });
  const GAPS = [['min', 'Taille minimum (× ATR)', 'n', .2, { min: 0, max: 5, step: .05 }], ['max', 'Combien au maximum', 'n', 12, { min: 1, max: 200 }]];
  add('fvg', 'Fair Value Gap (FVG)', 'ict', 'Les trous laissés par une bougie forte. Le prix revient souvent les remplir.', {
    q: 'fvg fair value gap imbalance ict smc trou', sh: (p) => 'FVG' + tn(p.tf), in: [TF, ...GAPS, ['by', 'Rempli quand', 's', 'w', [['w', 'une mèche traverse tout'], ['m', 'le prix touche le milieu (50 %)'], ['c', 'une bougie ferme de l’autre côté']]], ['old', 'Garder aussi les FVG remplis', 'b', false], ['cut', 'Réduire la zone déjà touchée', 'b', true]],
    st: [UP(), DN(), AL(20), ['ce', 'Ligne du milieu (CE 50 %)', 'b', false], LB], calc(w, x, p) {
      const s = base(w, x, p.tf), G = fill(w, x, fvgs(s, p.min, eps(x)), p.by), o = { bx: [] }, on = G.filter((q) => q.e == null), L = p.old ? G.filter((q) => q.e != null) : [];
      for (const q of [...L, ...last(on, p.max)]) { let { t, b } = q; if (q.e == null && p.cut) { if (q.d > 0) t = Math.min(t, Math.max(b, q.x)); else b = Math.max(b, Math.min(t, q.x)); } o.bx.push({ i: q.i, j: q.e ?? null, t, b, c: q.d > 0 ? p.up : p.dn, al: q.e == null ? p.al : p.al / 2, s: p.lb && q.e == null ? 'FVG' + tn(s.i0 ? p.tf : '') : '', sp: 'r', m: p.ce ? (q.t + q.b) / 2 : null, ci: q.c, d: q.d }); } return o;
    }
  });
  add('ifvg', 'FVG inversé (IFVG)', 'ict', 'Un FVG cassé par une clôture : il change de rôle, le support devient résistance et l’inverse.', {
    q: 'ifvg inverse inversion fair value gap', sh: (p) => 'IFVG' + tn(p.tf), in: [TF, ...GAPS.map((f) => f[0] === 'max' ? [...f.slice(0, 3), 6, f[4]] : f), ['old', 'Garder aussi les anciens', 'b', false]], st: [UP(), DN(), AL(22), LB],
    calc(w, x, p) { const s = base(w, x, p.tf), I = fill(w, x, fvgs(s, p.min, eps(x)), 'c').filter((q) => q.e != null).sort((a, b) => a.e - b.e).map((q) => hold(w, x, { i: q.e, c: q.e, d: -q.d, t: q.t, b: q.b })), o = { bx: [] }; for (const q of [...(p.old ? I.filter((z) => z.e != null) : []), ...last(I.filter((z) => z.e == null), p.max)]) o.bx.push({ i: q.i, j: q.e ?? null, t: q.t, b: q.b, c: q.d > 0 ? p.up : p.dn, al: q.e == null ? p.al : p.al / 2, s: p.lb && q.e == null ? 'IFVG' : '', sp: 'r', br: 1, ci: q.c, d: q.d }); return o; }
  });
  add('pd', 'Haut et bas d’hier, semaine, mois', 'ict', 'PDH, PDL, PWH, PWL, PMH et PML : la liquidité que tout le monde regarde.', {
    q: 'pdh pdl pwh pwl pmh pml previous day week month high low liquidity', sh: () => 'PDH / PWH', full: true, mt: 1440, in: [['D', 'Hier (PDH, PDL)', 'x', [true, C.bl], ['b', 'c']], ['W', 'Semaine passée (PWH, PWL)', 'x', [true, C.ye], ['b', 'c']], ['M', 'Mois passé (PMH, PML)', 'x', [false, C.pu], ['b', 'c']], ['old', 'Aussi les jours d’avant', 'b', false], ['eq', 'Milieu (50 %)', 'b', false]], st: [W(1.5), D(1), LB],
    calc(w, x, p) { const o = { sg: [] }; for (const [K, a, m] of [['D', 'PDH', 'PDL'], ['W', 'PWH', 'PWL'], ['M', 'PMH', 'PML']]) if (p[K][0] && !(K === 'D' && x.tf > 240)) for (const k of seen(w, x, K, p.old)) { const q = prev(w, K, k), n = per(w, K, k); if (!q || n.b <= n.a) continue; const j = n.b < w.t.length ? n.b - 1 : null; for (const [y, s] of [[q.h, a], [q.l, m], ...(p.eq ? [[(q.h + q.l) / 2, a.slice(0, 2) + ' 50 %']] : [])]) o.sg.push({ i: n.a, j, y, c: p[K][1], w: p.w, d: p.d, s: p.lb ? s : '', sp: 'r', up: s !== m, full: true, ci: n.a }); } return o; }
  });
  add('op', 'Ouvertures (00:00, 8:30, 9:30…)', 'ict', 'Le prix d’ouverture à minuit, à 8:30 et à 9:30, heure de New York. Et celui de la semaine.', {
    q: 'midnight open true day open new york opening price ny', sh: () => 'Ouvertures', full: true, mt: 60, in: [['o1', '', 'x', [true, '00:00', C.vi], ['b', 'h', 'c']], ['o2', '', 'x', [true, '08:30', C.cy], ['b', 'h', 'c']], ['o3', '', 'x', [true, '09:30', C.or], ['b', 'h', 'c']], ['o4', '', 'x', [false, '18:00', C.gr], ['b', 'h', 'c']], ['wk', 'Ouverture de la semaine', 'x', [false, C.ye], ['b', 'c']], ['old', 'Aussi les jours d’avant', 'b', false]], st: [W(1.5), D(2), LB],
    calc(w, x, p) {
      const o = { sg: [] }, T = w.t, n = T.length, ny = (t) => t + MB.nyOffset(t), z = Math.floor(ny(T[n - 1]) / DAY), days = [z]; if (p.old) for (let k = Math.max(z - 400, Math.floor(ny(T[x.a]) / DAY) - 1); k < z; k++) days.push(k);
      const put = (i, s, c, now) => { const e = MB.find(T, tDay(num.D(T[i]) + 1)); o.sg.push({ i, j: now || e >= n ? null : e - 1, y: w.o[i], c, w: p.w, d: p.d, s: p.lb ? s : '', sp: 'r', up: true, full: true, ci: i }); };
      for (const v of [p.o1, p.o2, p.o3, p.o4]) if (v[0]) { const m = mm(v[1]), get = (k) => { const t = k * DAY + m, u = t - MB.nyOffset(t + 300), i = MB.find(T, u); return i < n && T[i] - u <= 90 ? i : -1; }; for (const k of days) { let i = get(k); if (i < 0 && k === z) i = get(k - 1); if (i >= 0) put(i, 'Ouv. ' + (v[1] === '00:00' ? v[1] : v[1].replace(/^0/, '')), v[2], k === z && MB.tradeDay(T[i]) === MB.tradeDay(T[n - 1])); } }
      if (p.wk[0]) for (const k of seen(w, x, 'W', p.old)) { const q = per(w, 'W', k); if (q.b > q.a && q.a > 0) o.sg.push({ i: q.a, j: q.b < n ? q.b - 1 : null, y: w.o[q.a], c: p.wk[1], w: p.w, d: p.d, s: p.lb ? 'Ouv. semaine' : '', sp: 'r', up: true, full: true, ci: q.a }); } return o;
    }
  });
  add('gap', 'Gaps d’ouverture (NWOG, NDOG)', 'ict', 'L’écart entre la clôture et la réouverture du marché, chaque semaine et chaque jour.', {
    q: 'nwog ndog new week opening gap new day opening gap', sh: () => 'NWOG / NDOG', full: true, mt: 240, in: [['wk', 'Semaine (NWOG)', 'x', [true, 3, C.ye], ['b', 'n', 'c']], ['dy', 'Jour (NDOG)', 'x', [true, 2, C.cy], ['b', 'n', 'c']], ['ce', 'Ligne du milieu (50 %)', 'b', true]], st: [AL(16), LB],
    calc(w, x, p) { const o = { bx: [] }, n = w.t.length; for (const [K, v, s] of [['W', p.wk, 'NWOG'], ['D', p.dy, 'NDOG']]) if (v[0]) { let c = 0; const z = num[K](w.t[n - 1]); for (let k = z; k > z - v[1] * 3 - 6 && c < v[1]; k--) { if (K === 'D' && mod(k + 3, 7) === 0) continue; const i = MB.find(w.t, tDay(day0[K](k))); if (i <= 0 || i >= n || num[K](w.t[i]) !== k) continue; c++; const a = w.c[i - 1], b = w.o[i]; if (Math.abs(a - b) < eps(x)) continue; o.bx.push({ i: i - 1, j: null, t: Math.max(a, b), b: Math.min(a, b), c: v[2], al: p.al, br: 1, s: p.lb ? s : '', sp: 'r', m: p.ce ? (a + b) / 2 : null, ci: i }); } } return o; }
  });
  add('orb', 'Opening Range (ORB)', 'ict', 'Le haut et le bas des premières minutes après l’ouverture, prolongés jusqu’à la fin de la séance.', {
    q: 'orb opening range breakout 9:30 ouverture', sh: (p) => `ORB ${p.du}m`, mt: 60, in: [['f', 'Début', 'h', '09:30'], ['du', 'Durée du range', 's', '15', [['5', '5 minutes'], ['10', '10 minutes'], ['15', '15 minutes'], ['30', '30 minutes'], ['60', '1 heure']]], ['t', 'Prolonger jusqu’à', 'h', '16:00'], TZ, ['md', 'Ligne du milieu', 'b', false], ['t1', 'Objectif 1 (× la taille)', 'x', [false, 1, C.gr], ['b', 'n', 'c']], ['t2', 'Objectif 2 (× la taille)', 'x', [false, 2, C.gr], ['b', 'n', 'c']]],
    st: [['up', 'Haut du range', 'c', C.up], ['dn', 'Bas du range', 'c', C.dn], ['c', 'Boîte', 'c', C.bl], AL(16), W(1.5), LB], calc(w, x, p) {
      const du = +p.du, o = { bx: [], sg: [] }; if (x.tf > du) return { msg: `prends un timeframe de ${du} minutes ou moins` }; const L = M.loc(w.t, p.tz), f = mm(p.f), z = mod(mm(p.t) - f, DAY) || DAY, G = []; let q = null;
      for (let i = 0; i < w.t.length; i++) { const id = Math.floor((L[i] - f) / DAY), m = L[i] - f - id * DAY; if (m < du) { if (!q || q.id !== id) { q = { id, i, j: i, h: -Infinity, l: Infinity, e: null, cut: i === 0 && x.off > 0 }; G.push(q); } q.j = i; q.h = Math.max(q.h, w.h[i]); q.l = Math.min(q.l, w.l[i]); if (m + x.tf >= du && i < x.nc) q.ok = true; } else if (q && q.id === id) { q.ok = true; if (m < z) q.e = i; else q.fin = true; } else if (q) q.fin = true; }
      for (const r of G) { if (r.cut) continue; o.bx.push({ i: r.i, j: r.j, t: r.h, b: r.l, c: p.c, al: p.al, ci: r.j }); if (!r.ok) continue; const j = r.fin || r !== q ? r.e ?? r.j : null, a = r.j, S = [[r.h, p.up, 0, 'ORB H', 1], [r.l, p.dn, 0, 'ORB L', 0]]; if (p.md) S.push([(r.h + r.l) / 2, C.gr, 2, '', 1]); for (const [k, s] of [[p.t1, 'T1'], [p.t2, 'T2']]) if (k[0]) S.push([r.h + (r.h - r.l) * k[1], k[2], 1, s, 1], [r.l - (r.h - r.l) * k[1], k[2], 1, s, 0]); for (const [y, c, d, s, u] of S) o.sg.push({ i: a, j, y, c, w: d ? 1 : p.w, d, s: p.lb ? s : '', sp: 'r', up: !!u, ci: r.j }); } return o;
    }
  });
  add('htf', 'Bougies d’un plus grand timeframe', 'ict', 'Les dernières bougies 1h, 4h ou jour dessinées à droite du prix, sans changer de timeframe.', {
    q: 'htf candles higher timeframe power of three po3 multi', sh: (p) => 'Bougies' + (tn(p.tf) || ' HTF'), in: [['tf', 'Timeframe', 's', '', [['', 'Automatique'], ['15', '15m'], ['30', '30m'], ['60', '1h'], ['240', '4h'], ['D', '1 jour']]], ['nb', 'Combien de bougies', 'n', 4, { min: 1, max: 60 }], ['pl', 'Place', 's', 'r', [['r', 'À droite du prix'], ['o', 'Derrière les bougies du chart']]]], st: [UP('Bougie qui monte'), DN('Bougie qui descend'), LB], warm: (p, x) => (p.nb + 2) * 1440 / x.tf,
    calc(w, x, p) { const k = p.tf || (x.tf < 5 ? '15' : x.tf < 15 ? '60' : x.tf < 60 ? '240' : 'D'), s = htf(w, x, k); if (!s) return { msg: 'choisis un timeframe plus grand que celui du chart' }; const L = []; for (let j = Math.max(x.off > 0 ? 1 : 0, s.t.length - p.nb); j < s.t.length; j++) L.push({ i: s.i0[j], j: s.i0[j + 1] - 1, o: s.o[j], h: s.h[j], l: s.l[j], c: s.c[j] }); return { hc: { r: p.pl === 'r', L, up: p.up, dn: p.dn, s: p.lb ? tn(k).trim() : '' } }; }
  });

  // ==== SMC
  add('ms', 'Structure (BOS et CHoCH)', 'smc', 'Montre quand le prix casse un sommet ou un creux : BOS si la tendance continue, CHoCH si elle change.', {
    q: 'bos choch mss market structure shift break of structure smart money concepts smc', sh: (p) => `Structure ${p.len}`, in: [['len', 'Taille des swings', 'n', 8, { min: 2, max: 100 }], ['wk', 'Cassure', 's', 'c', [['c', 'par une clôture'], ['w', 'par une mèche']]], ['bos', 'Montrer les BOS', 'b', true], ['ch', 'Montrer les CHoCH', 'b', true], ['nm', 'Nom du changement', 's', 'CHoCH', [['CHoCH', 'CHoCH (SMC)'], ['MSS', 'MSS (ICT)']]], ['in', 'Structure interne', 'x', [false, 3], ['b', 'n']], ['hh', 'Noms des swings (HH, HL, LH, LL)', 'b', true]],
    st: [UP(), DN(), W(1.5), LB], calc(w, x, p) {
      const o = { sg: [], mk: [] }, s = base(w, x), put = (E, d, wd) => { for (const e of E) { if (!(e.k ? p.ch : p.bos)) continue; o.sg.push({ i: e.i, j: e.j, y: e.y, c: e.d > 0 ? p.up : p.dn, w: wd, d, s: p.lb ? (e.k ? p.nm : 'BOS') : '', sp: 'm', up: e.d > 0, sm: d > 0, ci: e.j }); } };
      if (p.in[0] && p.in[1] < p.len) put(struct(s, Math.max(1, Math.round(p.in[1])), p.wk === 'w'), 1, 1); put(struct(s, p.len, p.wk === 'w'), 0, p.w); if (p.hh) names(w, x, p.len, p.len, p.up, p.dn, o); return o;
    }
  });
  function names(w, x, L, R, up, dn, o, tri) { const P = M.piv(w, x.nc, L, R); let H = null, B = null; for (let i = 0; i < x.nc; i++) { const h = P.h[i], l = P.l[i]; if (h >= 0) { o.mk.push({ i: h, up: true, c: dn, s: tri ? '' : H == null ? '' : w.h[h] > H ? 'HH' : 'LH', tri, ci: i }); H = w.h[h]; } if (l >= 0) { o.mk.push({ i: l, up: false, c: up, s: tri ? '' : B == null ? '' : w.l[l] < B ? 'LL' : 'HL', tri, ci: i }); B = w.l[l]; } } }
  add('ob', 'Order blocks et breakers', 'smc', 'La dernière bougie contraire avant un mouvement qui casse la structure : la zone d’où le prix est parti.', {
    q: 'order block ob breaker mitigation supply demand smart money concepts smc ict', sh: (p) => 'Order blocks' + tn(p.tf), in: [TF, ['len', 'Taille des swings', 'n', 6, { min: 2, max: 60 }], ['z', 'Zone', 's', 'w', [['w', 'Bougie entière (mèches)'], ['b', 'Corps de la bougie']]], ['fg', 'Seulement avec un FVG', 'b', true], ['max', 'Combien de chaque côté', 'n', 3, { min: 1, max: 50 }], ['one', 'Cacher après le premier retour', 'b', false], ['bk', 'Montrer les breakers', 'b', false], ['old', 'Garder aussi les anciens', 'b', false]],
    st: [UP('Order block haussier'), DN('Order block baissier'), ['ub', 'Breaker haussier', 'c', C.bl], ['db', 'Breaker baissier', 'c', C.pu], AL(20), ['ce', 'Ligne du milieu (50 %)', 'b', false], LB], calc(w, x, p) {
      const s = base(w, x, p.tf), B = blocks(s, p.len, p.z === 'b', p.fg, eps(x)).map((q) => hold(w, x, q)), o = { bx: [] }, n = tn(s.i0 ? p.tf : '');
      const put = (q, c, nm) => o.bx.push({ i: q.i, j: q.e ?? null, t: q.t, b: q.b, c, al: q.e == null ? p.al : p.al / 2, br: 1, s: p.lb && q.e == null ? nm + n : '', sp: 'r', m: p.ce ? (q.t + q.b) / 2 : null, ci: q.c, d: q.d });
      for (const d of [1, -1]) { const on = B.filter((q) => q.d === d && q.e == null && !(p.one && q.k != null)); if (p.old) for (const q of B) if (q.d === d && q.e != null) put(q, d > 0 ? p.up : p.dn, ''); for (const q of last(on, p.max)) put(q, d > 0 ? p.up : p.dn, 'OB'); }
      if (p.bk) { const K = B.filter((q) => q.e != null).sort((a, b) => a.e - b.e).map((q) => hold(w, x, { i: q.e, c: q.e, d: -q.d, t: q.t, b: q.b })).filter((q) => q.e == null); for (const d of [1, -1]) for (const q of last(K.filter((r) => r.d === d), p.max)) put(q, d > 0 ? p.ub : p.db, 'Breaker'); } return o;
    }
  });
  // SMT : un marché fait un nouveau sommet (ou un nouveau creux) et l'autre non. x.mate = bougies de l'autre marché, même timeframe. On part des sommets des deux marchés, sur leurs bougies communes : les deux charts montrent donc les mêmes SMT
  const PAIR = { US100: 'SP500', SP500: 'US100', EURUSD: 'GBPUSD', GBPUSD: 'EURUSD', USDCAD: 'USDCHF', USDCHF: 'USDCAD', XAUUSD: 'EURUSD', GBPJPY: 'GBPUSD', BTCUSD: 'US100' };
  X.pair = PAIR;
  X.smt = (w, m, nc, len, max, first) => { // rend [{ up, a: [bougie, bougie], b: …, k: bougie où on le sait }] ; a = ce chart, b = l'autre marché
    const J = [], K = []; for (let i = 0, j = nc ? MB.find(m.t, w.t[0] - 1) : 0; i < nc && j < m.t.length; i++) { while (j < m.t.length && m.t[j] < w.t[i]) j++; if (m.t[j] === w.t[i]) { J.push(i); K.push(j); } }
    const n = J.length, S = [[w, J], [m, K]].map(([d, I]) => ({ t: I, h: Float64Array.from(I, (i) => d.h[i]), l: Float64Array.from(I, (i) => d.l[i]) })), r = Math.min(2, len), E = [], order = first ? [0, 1] : [1, 0];
    for (const up of [true, false]) { const f = up ? 'h' : 'l', g = up ? 1 : -1, L = [], best = (v, c) => { let b = c; for (let i = Math.max(0, c - r); i <= Math.min(n - 1, c + r); i++) if ((v[i] - v[b]) * g > 0) b = i; return b; };
      for (const s of order) { const P = M.piv(S[s], n, len)[f], v = S[s][f], u = S[1 - s][f]; let p = -1; for (let i = 0; i < n; i++) { const q = P[i]; if (q < 0) continue; if (p >= 0 && q - p <= max) { const a = best(u, p), b = best(u, q); if ((v[q] - v[p]) * (u[b] - u[a]) < 0 && b > a) L.push({ up, k: i, q, s: s ? [[a, b], [p, q]] : [[p, q], [a, b]] }); } p = q; } }
      L.sort((x, y) => x.q - y.q); let z = null; for (const e of L) { if (z && e.q - z.q <= len) continue; z = e; E.push({ up, k: J[e.k], a: e.s[0].map((i) => J[i]), b: e.s[1].map((i) => K[i]) }); } }
    return E;
  };
  add('smt', 'SMT (divergence entre deux marchés)', 'ict', 'Un marché fait un nouveau sommet ou un nouveau creux, et l’autre ne suit pas : US100 et SP500, EURUSD et GBPUSD… Mets les deux marchés côte à côte pour voir la ligne sur chacun.', {
    q: 'smt divergence smart money technique correlation nq es us100 sp500 nasdaq', sh: (p) => 'SMT ' + p.sym, dv: (s) => ({ sym: PAIR[s] || 'SP500' }), warm: () => 600, mate: (p, s) => p.sym === s ? PAIR[s] : p.sym,
    in: [['sym', 'Autre marché', 's', 'SP500', Object.keys(MB.MARKETS).map((k) => [k, k])], ['len', 'Bougies de chaque côté du sommet', 'n', 3, { min: 1, max: 50 }], ['max', 'Bougies au plus entre les deux', 'n', 60, { min: 3, max: 500 }], ['hi', 'Sur les sommets (baissier)', 'b', true], ['lo', 'Sur les creux (haussier)', 'b', true]], st: [['dn', 'Sur les sommets', 'c', C.dn], ['up', 'Sur les creux', 'c', C.up], W(2), D(), LB],
    calc(w, x, p) {
      const o = { sg: [] }, s = X.by.smt.mate(p, x.sym); if (!x.mate) return { ...o, msg: x.wait || 'attend ' + s }; if (!x.mate.t.length) return o;
      for (const e of X.smt(w, x.mate, x.nc, p.len, p.max, x.sym < s)) if (e.up ? p.hi : p.lo) { const [i, j] = e.a, v = e.up ? w.h : w.l; if (j > i) o.sg.push({ i, j, y: v[i], y2: v[j], c: e.up ? p.dn : p.up, w: p.w, d: p.d, s: p.lb ? 'SMT' : '', sp: 'm', up: e.up, ci: e.k }); } return o;
    }
  });
  add('liq', 'Liquidité et sweeps', 'smc', 'Les sommets et creux pas encore pris (BSL, SSL), et les mèches qui viennent les prendre puis rejettent.', {
    q: 'liquidity sweep grab bsl ssl buy side sell side stop hunt turtle soup liquidite', sh: () => 'Liquidité', in: [['len', 'Taille des swings', 'n', 8, { min: 2, max: 100 }], ['on', 'Niveaux pas encore pris', 'b', true], ['max', 'Combien de chaque côté', 'n', 4, { min: 1, max: 50 }], ['sw', 'Montrer les sweeps', 'b', true], ['old', 'Montrer aussi les niveaux cassés', 'b', false]], st: [['up', 'Au-dessus (BSL)', 'c', C.dn], ['dn', 'En dessous (SSL)', 'c', C.up], W(1), D(2), LB],
    calc(w, x, p) {
      const P = M.piv(w, x.nc, p.len), n = w.t.length, o = { sg: [], mk: [] }, U = [], B = [];
      const take = (S, up) => (i) => { while (S.length && (up ? w.h[i] > S[S.length - 1].y : w.l[i] < S[S.length - 1].y)) { const q = S.pop(), sw = i < x.nc && (up ? w.c[i] <= q.y : w.c[i] >= q.y); if (sw ? p.sw : p.old) { o.sg.push({ i: q.i, j: i, y: q.y, c: up ? p.up : p.dn, w: p.w, d: sw ? 0 : p.d, ci: i }); if (sw) o.mk.push({ i, up, c: up ? p.up : p.dn, s: p.lb ? 'Sweep' : '', x: true, ci: i }); } } }, tu = take(U, true), tb = take(B, false);
      for (let i = 0; i < n; i++) { tu(i); tb(i); if (P.h[i] >= 0) U.push({ i: P.h[i], y: w.h[P.h[i]], c: i }); if (P.l[i] >= 0) B.push({ i: P.l[i], y: w.l[P.l[i]], c: i }); }
      if (p.on) for (const [S, up] of [[U, true], [B, false]]) for (const q of last(S, p.max)) o.sg.push({ i: q.i, j: null, y: q.y, c: up ? p.up : p.dn, w: p.w, d: p.d, s: p.lb ? (up ? 'BSL' : 'SSL') : '', sp: 'r', up, ci: q.c }); return o;
    }
  });
  add('eq', 'Sommets et creux égaux (EQH, EQL)', 'smc', 'Deux sommets ou deux creux au même prix : beaucoup de stops sont cachés juste derrière.', {
    q: 'equal highs lows eqh eql double top bottom liquidity', sh: () => 'EQH / EQL', in: [['len', 'Taille des swings', 'n', 3, { min: 1, max: 50 }], ['tol', 'Écart permis (× ATR)', 'n', .1, { min: 0, max: 2, step: .05 }], ['old', 'Garder ceux déjà pris', 'b', true]], st: [['up', 'EQH', 'c', C.dn], ['dn', 'EQL', 'c', C.up], W(1.5), D(2), LB],
    calc(w, x, p) {
      const P = M.piv(w, x.nc, p.len), A = M.atr(w, 14), n = w.t.length, o = { sg: [] };
      for (const [S, v, up] of [[P.h, w.h, true], [P.l, w.l, false]]) { const L = []; for (let i = 0; i < x.nc; i++) { const q = S[i]; if (q < 0) continue; const z = (A[i] || 0) * p.tol; for (let k = L.length - 1; k >= Math.max(0, L.length - 3); k--) { const r = L[k]; if (Math.abs(v[q] - v[r]) > z) continue; let ok = true; const y = up ? Math.max(v[q], v[r]) : Math.min(v[q], v[r]); for (let u = r + 1; u < q && ok; u++) if (up ? v[u] > y : v[u] < y) ok = false; if (!ok) continue; let e = null; for (let u = q + 1; u < n && e == null; u++) if (up ? w.h[u] > y : w.l[u] < y) e = u; if (e == null || p.old) { o.sg.push({ i: r, j: q, y: v[r], y2: v[q], c: up ? p.up : p.dn, w: p.w, d: p.d, s: p.lb ? (up ? 'EQH' : 'EQL') : '', sp: 'm', up, ci: i }); if (e == null) o.sg.push({ i: q, j: null, y, c: up ? p.up : p.dn, w: 1, d: 2, ci: i, tail: true }); } break; } L.push(q); } } return o;
    }
  });
  add('prd', 'Premium, discount et OTE', 'smc', 'Coupe le dernier mouvement en deux : cher en haut (premium), pas cher en bas (discount). Avec la zone OTE.', {
    q: 'premium discount equilibrium ote optimal trade entry pd array', sh: () => 'Premium / discount', in: [['len', 'Taille des swings', 'n', 15, { min: 3, max: 200 }], ['ote', 'Zone OTE (62 % à 79 %)', 'b', true], ['zn', 'Colorer premium et discount', 'b', true]], st: [['dn', 'Premium', 'c', C.dn], ['up', 'Discount', 'c', C.up], ['c', 'OTE', 'c', C.ye], AL(8), LB],
    calc(w, x, p) { const q = leg(w, x, p.len), o = { bx: [], sg: [] }; if (!q) return o; const r = q.h - q.l, m = q.l + r / 2; if (p.zn) o.bx.push({ i: q.i, j: null, t: q.h, b: m, c: p.dn, al: p.al, s: p.lb ? 'Premium' : '', sp: 'rt' }, { i: q.i, j: null, t: m, b: q.l, c: p.up, al: p.al, s: p.lb ? 'Discount' : '', sp: 'rb' }); o.sg.push({ i: q.i, j: null, y: m, c: C.gr, w: 1, d: 1, s: p.lb ? 'EQ 50 %' : '', sp: 'r', up: true }); if (p.ote) { const a = q.up ? q.h - r * .62 : q.l + r * .62, b = q.up ? q.h - r * .79 : q.l + r * .79; o.bx.push({ i: Math.max(q.H, q.L), j: null, t: Math.max(a, b), b: Math.min(a, b), c: p.c, al: 22, br: 1, s: p.lb ? 'OTE' : '', sp: 'r' }); } return o; }
  });

  // ==== price action
  add('sr', 'Supports et résistances', 'pa', 'Les zones où le prix a déjà tourné plusieurs fois. Le chiffre dit combien de fois.', {
    q: 'support resistance zones levels sr niveaux', sh: () => 'Supports / résistances', in: [['len', 'Taille des swings', 'n', 8, { min: 2, max: 60 }], ['bk', 'Bougies regardées', 'n', 1500, { min: 200, max: 5000, step: 100 }], ['mn', 'Touches minimum', 'n', 3, { min: 2, max: 20 }], ['max', 'Combien de zones', 'n', 6, { min: 1, max: 30 }], ['th', 'Épaisseur de zone (× ATR)', 'n', .6, { min: .1, max: 5, step: .1 }]], st: [['dn', 'Résistance', 'c', C.dn], ['up', 'Support', 'c', C.up], AL(16), LB], warm: (p) => p.bk,
    calc(w, x, p) {
      const P = M.piv(w, x.nc, p.len), A = M.atr(w, 14), n = w.t.length, z = (A[n - 1] || 0) * p.th, o = { bx: [] }, s = Math.max(0, n - p.bk); let L = []; for (let i = s; i < x.nc; i++) { if (P.h[i] >= s) L.push({ i: P.h[i], y: w.h[P.h[i]] }); if (P.l[i] >= s) L.push({ i: P.l[i], y: w.l[P.l[i]] }); }
      L.sort((a, b) => a.y - b.y); for (let k = 0; k < p.max && L.length; k++) { let A0 = 0, B0 = -1; for (let a = 0, b = 0; a < L.length; a++) { while (b + 1 < L.length && L[b + 1].y - L[a].y <= z) b++; if (b - a > B0 - A0) { A0 = a; B0 = b; } } if (B0 - A0 + 1 < p.mn) break; const G = L.slice(A0, B0 + 1), t = G[G.length - 1].y, b = G[0].y, m = (t + b) / 2, h = Math.max(t - b, z / 3) / 2, up = w.c[n - 1] >= m; o.bx.push({ i: Math.min(...G.map((q) => q.i)), j: null, t: m + h, b: m - h, c: up ? p.up : p.dn, al: p.al, s: p.lb ? `${up ? 'Support' : 'Résistance'} ×${G.length}` : '', sp: 'r', n: G.length }); L = L.filter((q) => q.y < b - z / 2 || q.y > t + z / 2); } return o;
    }
  });
  add('frac', 'Swings et fractals', 'pa', 'Marque chaque sommet et chaque creux, avec leur nom si tu veux : HH, HL, LH, LL.', {
    q: 'swing high low fractal pivot hh hl lh ll sommets creux', sh: (p) => `Swings ${p.len}`, in: [['len', 'Bougies de chaque côté', 'n', 2, { min: 1, max: 60 }], ['nm', 'Noms (HH, HL, LH, LL)', 'b', false]], st: [['dn', 'Sommets', 'c', C.dn], ['up', 'Creux', 'c', C.up]], calc(w, x, p) { const o = { mk: [] }; names(w, x, p.len, p.len, p.up, p.dn, o, !p.nm); return o; }
  });
  add('pat', 'Figures de bougies', 'pa', 'Reconnaît engulfing, pin bar, inside bar, doji, étoile et bougie de force.', {
    q: 'candlestick patterns engulfing pin bar hammer inside bar doji morning star displacement momentum', sh: () => 'Figures de bougies', in: [['en', 'Engulfing', 'b', true], ['pb', 'Pin bar', 'b', true], ['ib', 'Inside bar', 'b', false], ['dj', 'Doji', 'b', false], ['st', 'Étoile du matin et du soir', 'b', true], ['fo', 'Bougie de force', 'x', [false, 2], ['b', 'n']], ['mz', 'Marubozu', 'b', false], ['ha', 'Harami', 'b', false], ['pc', 'Piercing et nuage noir', 'b', false], ['t3', 'Trois soldats et trois corbeaux', 'b', false], ['tw', 'Tweezers', 'b', false], ['min', 'Taille minimum (× ATR)', 'n', 1, { min: 0, max: 5, step: .1 }]], st: [UP(), DN(), ['c', 'Neutre', 'c', C.gr], LB],
    calc(w, x, p) {
      const A = M.atr(w, 14), o = { mk: [] }, B = (i) => Math.abs(w.c[i] - w.o[i]), up = (i) => w.c[i] > w.o[i], put = (i, d, s) => o.mk.push({ i, up: d < 0, c: d > 0 ? p.up : d < 0 ? p.dn : p.c, s: p.lb ? s : '', tri: d !== 0, ci: i });
      for (let i = 2; i < x.nc; i++) {
        const a = A[i - 1]; if (!OK(a)) continue; const r = w.h[i] - w.l[i], b = B(i), z = r >= a * p.min, hi = w.h[i] - Math.max(w.o[i], w.c[i]), lo = Math.min(w.o[i], w.c[i]) - w.l[i], u = up(i), e = a * .05;
        if (p.st && B(i - 2) > a * .6 && B(i - 1) < B(i - 2) * .35 && up(i - 2) !== u && b > B(i - 2) * .5 && (u ? w.c[i] > (w.o[i - 2] + w.c[i - 2]) / 2 : w.c[i] < (w.o[i - 2] + w.c[i - 2]) / 2)) { put(i, u ? 1 : -1, 'Étoile'); continue; }
        if (p.en && z && b >= a * p.min * .7 && up(i - 1) !== u && B(i - 1) > 0 && b > B(i - 1) && (u ? w.c[i] > w.o[i - 1] && w.o[i] <= w.c[i - 1] + e : w.c[i] < w.o[i - 1] && w.o[i] >= w.c[i - 1] - e)) { put(i, u ? 1 : -1, 'Engulfing'); continue; }
        if (p.pb && z && r > 0) { if (lo >= b * 2 && lo >= r * .6) { put(i, 1, 'Pin bar'); continue; } if (hi >= b * 2 && hi >= r * .6) { put(i, -1, 'Pin bar'); continue; } }
        if (p.t3 && [i, i - 1, i - 2].every((k) => up(k) === u && B(k) > A[k] * .5) && (u ? w.c[i] > w.c[i - 1] && w.c[i - 1] > w.c[i - 2] : w.c[i] < w.c[i - 1] && w.c[i - 1] < w.c[i - 2]) && (i < 3 || up(i - 3) !== u)) { put(i, u ? 1 : -1, u ? '3 soldats' : '3 corbeaux'); continue; }
        if (p.pc && z && up(i - 1) !== u && B(i - 1) > a * .5 && b > a * .4) { const m = (w.o[i - 1] + w.c[i - 1]) / 2; if (u ? w.o[i] <= w.c[i - 1] + e && w.c[i] > m && w.c[i] < w.o[i - 1] : w.o[i] >= w.c[i - 1] - e && w.c[i] < m && w.c[i] > w.o[i - 1]) { put(i, u ? 1 : -1, u ? 'Piercing' : 'Nuage noir'); continue; } }
        if (p.ha && up(i - 1) !== u && B(i - 1) > a * .7 && b < B(i - 1) * .5 && Math.max(w.o[i], w.c[i]) <= Math.max(w.o[i - 1], w.c[i - 1]) && Math.min(w.o[i], w.c[i]) >= Math.min(w.o[i - 1], w.c[i - 1])) { put(i, u ? 1 : -1, 'Harami'); continue; }
        if (p.tw && z && up(i - 1) !== u && r > 0 && Math.abs(u ? w.l[i] - w.l[i - 1] : w.h[i] - w.h[i - 1]) <= e && (u ? w.l[i] <= M.bot(w.l.subarray(Math.max(0, i - 9), i + 1), Math.min(10, i + 1)).at(-1) : w.h[i] >= M.top(w.h.subarray(Math.max(0, i - 9), i + 1), Math.min(10, i + 1)).at(-1))) { put(i, u ? 1 : -1, 'Tweezers'); continue; }
        if (p.mz && z && b >= r * .95) { put(i, u ? 1 : -1, 'Marubozu'); continue; } if (p.fo[0] && b >= a * p.fo[1]) { put(i, u ? 1 : -1, 'Force'); continue; } if (p.dj && z && b <= r * .1) { put(i, 0, 'Doji'); continue; } if (p.ib && w.h[i] < w.h[i - 1] && w.l[i] > w.l[i - 1]) put(i, 0, 'IB');
      } return o;
    }
  });
  add('tl', 'Lignes de tendance', 'pa', 'Relie les derniers sommets qui baissent et les derniers creux qui montent, jusqu’à la cassure.', {
    q: 'trendline trend line breaks diagonale', sh: () => 'Lignes de tendance', in: [['len', 'Taille des swings', 'n', 10, { min: 2, max: 100 }], ['max', 'Combien de chaque côté', 'n', 1, { min: 1, max: 20 }], ['old', 'Garder celles déjà cassées', 'b', false]], st: [['dn', 'Ligne baissière', 'c', C.dn], ['up', 'Ligne haussière', 'c', C.up], W(1.5), D(0)],
    calc(w, x, p) { const P = M.piv(w, x.nc, p.len), o = { sg: [] }; for (const [S, v, k] of [[P.h, w.h, 1], [P.l, w.l, -1]]) { const T = []; let a = -1; for (let i = 0; i < x.nc; i++) { const q = S[i]; if (q < 0) continue; if (a >= 0 && (v[q] - v[a]) * k < 0) { const m = (v[q] - v[a]) / (q - a), y = (u) => v[a] + m * (u - a); let ok = true, e = null; for (let u = a + 1; u < q && ok; u++) if ((w.c[u] - y(u)) * k > 0) ok = false; for (let u = q + 1; ok && u < x.nc && e == null; u++) if ((w.c[u] - y(u)) * k > 0) e = u; if (ok) T.push({ i: a, j: e ?? q, y: v[a], y2: e == null ? v[q] : y(e), ray: e == null, e, c: k > 0 ? p.dn : p.up, w: p.w, d: p.d, ci: i }); } a = q; } o.sg.push(...(p.old ? T.filter((q) => q.e != null).map((q) => ({ ...q, dim: true })) : []), ...last(T.filter((q) => q.e == null), p.max)); } return o; }
  });
  add('fib', 'Fibonacci automatique', 'pa', 'Les niveaux de Fibonacci sur le dernier mouvement, sans rien tracer à la main.', {
    q: 'fibonacci retracement auto fib 0.618', sh: () => 'Fibonacci', in: [['len', 'Taille des swings', 'n', 15, { min: 3, max: 200 }], ...[[0, 1], [.236, 0], [.382, 1], [.5, 1], [.618, 1], [.705, 0], [.786, 1], [1, 1]].map(([v, on], i) => ['f' + i, 'Niveau ' + (i + 1), 'x', [!!on, v, [C.gr, C.dn, C.or, C.up, C.ye, C.cy, C.bl, C.gr][i]], ['b', 'n', 'c']])], st: [W(1), D(0), LB],
    calc(w, x, p) { const q = leg(w, x, p.len), o = { sg: [] }; if (!q) return o; const r = q.h - q.l; for (let i = 0; i < 8; i++) { const f = p['f' + i]; if (f[0]) { const y = q.up ? q.h - r * f[1] : q.l + r * f[1]; o.sg.push({ i: q.i, j: null, y, c: f[2], w: p.w, d: p.d, s: p.lb ? String(f[1]).replace('.', ',') : '', sp: 'r', up: true }); } } o.sg.push({ i: Math.min(q.H, q.L), j: Math.max(q.H, q.L), y: q.up ? q.l : q.h, y2: q.up ? q.h : q.l, c: C.gr, w: 1, d: 1 }); return o; }
  });
  add('rn', 'Niveaux ronds', 'pa', 'Une ligne à chaque prix rond (2 700, 21 500…). L’écart s’adapte au zoom.', { q: 'round numbers psychological levels', sh: () => 'Niveaux ronds', in: [['step', 'Écart entre les lignes (0 = automatique)', 'n', 0, { min: 0, max: 1e6, step: 'any' }]], st: [['c', 'Niveaux', 'c', C.bl], ['g', 'Grands niveaux', 'c', C.ye], W(1)], calc: (w, x, p) => ({ rn: p }) });

  // ==== moyennes et tendance
  const MA = { ema: M.ema, sma: M.sma, wma: M.wma, rma: M.rma, hma: M.hma }, maOf = (ty, s, src, len) => ty === 'vwma' ? M.vwma(M.src(s, src), len, s.v) : MA[ty](M.src(s, src), len);
  const mean = (w, x, ty, len, src, tf) => { // avec un plus grand timeframe : la valeur de la dernière grande bougie fermée, donc elle ne change jamais après coup
    const s = htf(w, x, tf); if (!s) return maOf(ty, w, src, len); const n = w.t.length, v = maOf(ty, s, src, len), o = nan(n); for (let j = 0; j < s.t.length; j++) for (let i = s.i0[j]; i < s.i0[j + 1]; i++) o[i] = j < s.nc && i === s.i0[j + 1] - 1 ? v[j] : j ? v[j - 1] : NaN; return o;
  };
  const wma = (p, x) => (p.len || 50) * 6 * (p.tf && tfm(p.tf) > x.tf ? tfm(p.tf) / x.tf : 1), TY = ['ty', 'Type', 's', 'ema', [['ema', 'EMA'], ['sma', 'SMA'], ['wma', 'WMA'], ['hma', 'HMA'], ['rma', 'RMA'], ['vwma', 'VWMA']]], PAL = X.pal = [C.or, C.pu, C.bl, C.cy, '#ef5350', '#9ccc65'], TAG = ['tg', 'Valeur sur l’échelle des prix', 'b', true];
  for (const [k, n, t, len] of [['ema', 'EMA', 'Moyenne mobile exponentielle : elle suit le prix de près. Ajoute-la plusieurs fois avec des longueurs différentes.', 50], ['sma', 'SMA', 'Moyenne mobile simple des dernières clôtures.', 200], ['hma', 'HMA (Hull)', 'Une moyenne très réactive, avec peu de retard.', 55], ['vwma', 'VWMA', 'Une moyenne où les bougies avec beaucoup de volume comptent plus.', 20]]) add(k, n, 'ma', t, { q: 'moving average moyenne mobile ' + k, cyc: true, sh: (p) => `${k.toUpperCase()} ${p.len}${tn(p.tf)}`, warm: wma, in: [['len', 'Longueur', 'n', len, { min: 1, max: 1000 }], SRC, TF], st: [['c', 'Couleur', 'c', C.or], W(2), D(0), TAG], calc(w, x, p) { const v = mean(w, x, k, p.len, p.src, p.tf); return { ln: [{ v, c: p.c, w: p.w, d: p.d }], vals: [{ v, c: p.c }], tg: p.tg }; } });
  add('emas', '4 EMA ensemble', 'ma', 'Quatre moyennes en une seule fois : 9, 21, 50 et 200. Tu changes les longueurs et les couleurs.', {
    q: 'ema ribbon 9 21 50 200 multi moving average moyenne', sh: (p) => `${p.ty.toUpperCase()} ` + [1, 2, 3, 4].filter((i) => p['e' + i][0]).map((i) => p['e' + i][1]).join(' '), warm: (p) => Math.max(...[1, 2, 3, 4].map((i) => p['e' + i][1])) * 6, in: [TY, ...[9, 21, 50, 200].map((v, i) => ['e' + (i + 1), 'Moyenne ' + (i + 1), 'x', [true, v, [C.cy, C.or, C.bl, C.pu][i]], ['b', 'n', 'c']]), SRC], st: [W(1.5), TAG],
    calc(w, x, p) { const L = [1, 2, 3, 4].map((i) => p['e' + i]).filter((e) => e[0] && e[1] > 0).map((e) => ({ v: maOf(p.ty, w, p.src, Math.round(e[1])), c: e[2], w: p.w })); return { ln: L, vals: L, tg: p.tg }; }
  });
  add('vwap', 'VWAP', 'ma', 'Le prix moyen payé depuis le début de la journée, avec le volume. Très regardé par les pros.', {
    q: 'vwap volume weighted average price bands anchored', sh: (p) => 'VWAP' + ({ D: '', S: ' 9:30', W: ' semaine', M: ' mois' }[p.an]), mt: 240, in: [['an', 'Recommence', 's', 'D', [['D', 'chaque jour (17:00 New York, en live 00:00 UTC)'], ['S', 'à l’ouverture de 9:30'], ['W', 'chaque semaine'], ['M', 'chaque mois']]], [...SRC.slice(0, 3), 'hlc3', SRC[4]], ['b1', 'Bande 1 (× écart type)', 'x', [false, 1, C.up], ['b', 'n', 'c']], ['b2', 'Bande 2 (× écart type)', 'x', [false, 2, C.dn], ['b', 'n', 'c']]], st: [['c', 'Couleur', 'c', '#f06292'], W(2), TAG], warm: (p, x) => ({ D: 3, S: 3, W: 10, M: 40 }[p.an]) * 1440 / x.tf,
    calc(w, x, p) {
      const n = w.t.length, L = M.loc(w.t, 'America/New_York'), S = M.src(w, p.src), v = nan(n), sd = nan(n), cut = []; let id = null, on = !(x.off > 0), a = 0, b = 0, c = 0; // cut : là où le calcul recommence, la ligne s'arrête
      for (let i = 0; i < n; i++) { const dy = X.utc ? Math.floor(w.t[i] / DAY) : Math.floor((L[i] + 420) / DAY), k = p.an === 'S' ? Math.floor((L[i] - 570) / DAY) : p.an === 'D' ? dy : p.an === 'W' ? Math.floor((dy + 3) / 7) : num.M(w.t[i]); if (k !== id) { if (id !== null) { on = true; cut.push(i); } id = k; a = b = c = 0; } if (!on) continue; const q = w.v ? Math.max(w.v[i], 1e-9) : 1; a += q; b += q * S[i]; c += q * S[i] * S[i]; v[i] = b / a; sd[i] = Math.sqrt(Math.max(0, c / a - v[i] * v[i])); }
      const ln = [{ v, c: p.c, w: p.w, cut }]; for (const e of [p.b1, p.b2]) if (e[0]) for (const s of [1, -1]) ln.push({ v: v.map((y, i) => y + s * e[1] * sd[i]), c: e[2], w: 1, cut }); return { ln, vals: [{ v, c: p.c }], tg: p.tg };
    }
  });
  add('bb', 'Bandes de Bollinger', 'ma', 'Une moyenne avec une bande au-dessus et en dessous : larges quand le marché bouge, serrées quand il est calme.', {
    q: 'bollinger bands bb volatility', sh: (p) => `Bollinger ${p.len} ${String(p.mu).replace('.', ',')}`, in: [['len', 'Longueur', 'n', 20, { min: 2, max: 500 }], ['mu', 'Écart type', 'n', 2, { min: .1, max: 10, step: .1 }], SRC], st: [['c', 'Moyenne', 'c', C.or], ['b', 'Bandes', 'c', C.bl], AL(6), W(1.5)], warm: (p) => p.len * 3,
    calc(w, x, p) { const [m, s] = M.dev(M.src(w, p.src), p.len), u = m.map((v, i) => v + p.mu * s[i]), l = m.map((v, i) => v - p.mu * s[i]); return { fl: [{ a: u, b: l, c: p.b, al: p.al }], ln: [{ v: m, c: p.c, w: p.w }, { v: u, c: p.b, w: p.w }, { v: l, c: p.b, w: p.w }], vals: [{ v: m, c: p.c }, { v: u, c: p.b }, { v: l, c: p.b }] }; }
  });
  add('st', 'Supertrend', 'ma', 'Une ligne sous le prix quand la tendance monte, au-dessus quand elle descend.', {
    q: 'supertrend trend atr tendance', sh: (p) => `Supertrend ${p.len} ${String(p.mu).replace('.', ',')}`, in: [['len', 'Longueur ATR', 'n', 10, { min: 1, max: 200 }], ['mu', 'Facteur', 'n', 3, { min: .1, max: 20, step: .1 }]], st: [UP('Tendance qui monte'), DN('Tendance qui descend'), W(2), AL(6)], warm: (p) => p.len * 20,
    calc(w, x, p) { const n = w.t.length, A = M.atr(w, p.len), a = nan(n), b = nan(n); let U = NaN, L = NaN, d = 1; for (let i = 0; i < n; i++) { if (!OK(A[i])) continue; const m = (w.h[i] + w.l[i]) / 2, u = m + p.mu * A[i], l = m - p.mu * A[i], pc = i ? w.c[i - 1] : w.c[i], pu = U, pl = L; L = !OK(pl) || l > pl || pc < pl ? l : pl; U = !OK(pu) || u < pu || pc > pu ? u : pu; if (OK(pu)) d = d < 0 ? (w.c[i] > U ? 1 : -1) : (w.c[i] < L ? -1 : 1); if (d > 0) a[i] = L; else b[i] = U; } const m = w.c.map((_, i) => (w.o[i] + w.c[i]) / 2); return { fl: [{ a, b: m, c: p.up, al: p.al }, { a: b, b: m, c: p.dn, al: p.al }], ln: [{ v: a, c: p.up, w: p.w }, { v: b, c: p.dn, w: p.w }], vals: [{ v: a, c: p.up }, { v: b, c: p.dn }] }; }
  });
  add('don', 'Canal de Donchian', 'ma', 'Le plus haut et le plus bas des dernières bougies.', { q: 'donchian channel high low breakout', sh: (p) => `Donchian ${p.len}`, in: [['len', 'Longueur', 'n', 20, { min: 1, max: 500 }]], st: [['b', 'Haut et bas', 'c', C.bl], ['c', 'Milieu', 'c', C.or], AL(6), W(1.5)], warm: (p) => p.len, calc(w, x, p) { const u = M.top(w.h, p.len), l = M.bot(w.l, p.len), m = u.map((v, i) => (v + l[i]) / 2); return { fl: [{ a: u, b: l, c: p.b, al: p.al }], ln: [{ v: u, c: p.b, w: p.w }, { v: l, c: p.b, w: p.w }, { v: m, c: p.c, w: 1 }], vals: [{ v: u, c: p.b }, { v: l, c: p.b }] }; } });
  add('ichi', 'Ichimoku', 'ma', 'Le nuage japonais : tendance, supports et résistances en un seul indicateur.', {
    q: 'ichimoku cloud kumo tenkan kijun nuage', sh: () => 'Ichimoku', in: [['a', 'Tenkan', 'n', 9, { min: 1, max: 200 }], ['b', 'Kijun', 'n', 26, { min: 1, max: 400 }], ['c', 'Senkou B', 'n', 52, { min: 1, max: 600 }], ['o', 'Décalage du nuage', 'n', 26, { min: 1, max: 200 }]], st: [['ca', 'Tenkan', 'c', C.bl], ['cb', 'Kijun', 'c', '#ef5350'], ['cc', 'Chikou', 'c', C.gr], UP('Nuage haussier'), DN('Nuage baissier'), AL(12)], warm: (p) => p.c * 2,
    calc(w, x, p) { const f = (n) => { const a = M.top(w.h, n), b = M.bot(w.l, n); return a.map((v, i) => (v + b[i]) / 2); }, t = f(p.a), k = f(p.b), A = t.map((v, i) => (v + k[i]) / 2), B = f(p.c), o = p.o - 1; return { fl: [{ a: A, b: B, c: p.up, c2: p.dn, al: p.al, o }], ln: [{ v: A, c: p.up, w: 1, o }, { v: B, c: p.dn, w: 1, o }, { v: t, c: p.ca, w: 1 }, { v: k, c: p.cb, w: 1 }, { v: w.c, c: p.cc, w: 1, o: -o }], vals: [{ v: t, c: p.ca }, { v: k, c: p.cb }] }; }
  });
  add('sar', 'Parabolic SAR', 'ma', 'Des points qui suivent la tendance et changent de côté quand elle tourne.', {
    q: 'parabolic sar stop and reverse', sh: () => 'SAR', in: [['s', 'Départ', 'n', .02, { min: .001, max: 1, step: .001 }], ['i', 'Pas', 'n', .02, { min: .001, max: 1, step: .001 }], ['m', 'Maximum', 'n', .2, { min: .01, max: 1, step: .01 }]], st: [['c', 'Couleur', 'c', C.bl], W(1.5)], warm: () => 500,
    calc(w, x, p) { // même règle que ta.sar de Pine
      const n = w.t.length, v = nan(n); if (n < 3) return { ln: [] }; let up = w.c[1] > w.c[0], r = up ? w.l[0] : w.h[0], e = up ? w.h[1] : w.l[1], a = p.s;
      for (let i = 1; i < n; i++) { let first = i === 1; r += a * (e - r); if (up ? r > w.l[i] : r < w.h[i]) { first = true; r = up ? Math.max(w.h[i], e) : Math.min(w.l[i], e); up = !up; e = up ? w.h[i] : w.l[i]; a = p.s; } if (!first && (up ? w.h[i] > e : w.l[i] < e)) { e = up ? w.h[i] : w.l[i]; a = Math.min(p.m, a + p.i); } const b = Math.max(0, i - 2); r = up ? Math.min(r, w.l[i - 1], w.l[b]) : Math.max(r, w.h[i - 1], w.h[b]); v[i] = r; }
      return { ln: [{ v, c: p.c, w: p.w, dot: true }], vals: [{ v, c: p.c }] };
    }
  });

  // ==== oscillateurs : dans leur panneau, sous le chart
  add('rsi', 'RSI', 'osc', 'La force du mouvement de 0 à 100. Au-dessus de 70 le prix a beaucoup monté, sous 30 beaucoup baissé.', {
    q: 'rsi relative strength index', pane: true, sh: (p) => `RSI ${p.len}`, in: [['len', 'Longueur', 'n', 14, { min: 1, max: 200 }], SRC, ['hi', 'Niveau haut', 'n', 70, { min: 50, max: 100 }], ['lo', 'Niveau bas', 'n', 30, { min: 0, max: 50 }], ['ma', 'Moyenne du RSI', 'x', [true, 14, C.ye], ['b', 'n', 'c']]], st: [['c', 'RSI', 'c', '#7e57c2'], W(1.5), AL(8)], warm: (p) => p.len * 20,
    calc(w, x, p) { const s = M.src(w, p.src), u = M.rma(s.map((v, i) => i ? Math.max(0, v - s[i - 1]) : NaN), p.len), d = M.rma(s.map((v, i) => i ? Math.max(0, s[i - 1] - v) : NaN), p.len), v = u.map((a, i) => d[i] === 0 ? 100 : 100 - 100 / (1 + a / d[i])), L = [{ v, c: p.c, w: p.w }]; if (p.ma[0]) L.push({ v: M.sma(v, Math.max(1, Math.round(p.ma[1]))), c: p.ma[2], w: 1 }); return { pn: { ln: L, lv: [p.hi, 50, p.lo], bz: [p.lo, p.hi, p.c, p.al], lo: 20, hi: 80, dec: 2 }, vals: L }; }
  });
  add('macd', 'MACD', 'osc', 'La différence entre deux EMA : montre quand l’élan change de côté.', {
    q: 'macd moving average convergence divergence', pane: true, sh: (p) => `MACD ${p.a} ${p.b} ${p.s}`, in: [['a', 'EMA rapide', 'n', 12, { min: 1, max: 400 }], ['b', 'EMA lente', 'n', 26, { min: 1, max: 600 }], ['s', 'Signal', 'n', 9, { min: 1, max: 200 }], SRC], st: [['c', 'MACD', 'c', C.bl], ['g', 'Signal', 'c', C.or], UP('Histogramme positif'), DN('Histogramme négatif'), W(1.5)], warm: (p) => p.b * 8,
    calc(w, x, p) { const s = M.src(w, p.src), a = M.ema(s, p.a), b = M.ema(s, p.b), m = a.map((v, i) => v - b[i]), g2 = M.ema(m, p.s), h = m.map((v, i) => v - g2[i]); return { pn: { hs: { v: h, up: p.up, dn: p.dn, two: true }, ln: [{ v: m, c: p.c, w: p.w }, { v: g2, c: p.g, w: p.w }], lv: [0], dec: x.dec + 1 }, vals: [{ v: h, c: p.up, c2: p.dn }, { v: m, c: p.c }, { v: g2, c: p.g }] }; }
  });
  add('sto', 'Stochastique', 'osc', 'Où se trouve la clôture entre le plus haut et le plus bas des dernières bougies.', {
    q: 'stochastic oscillator stoch', pane: true, sh: (p) => `Stoch ${p.len} ${p.k} ${p.s}`, in: [['len', 'Longueur', 'n', 14, { min: 1, max: 200 }], ['k', 'Lissage %K', 'n', 1, { min: 1, max: 50 }], ['s', 'Lissage %D', 'n', 3, { min: 1, max: 50 }], ['hi', 'Niveau haut', 'n', 80, { min: 50, max: 100 }], ['lo', 'Niveau bas', 'n', 20, { min: 0, max: 50 }]], st: [['c', '%K', 'c', C.bl], ['g', '%D', 'c', C.or], W(1.5), AL(8)], warm: (p) => p.len * 3,
    calc(w, x, p) { const h = M.top(w.h, p.len), l = M.bot(w.l, p.len), k = M.sma(w.c.map((c, i) => h[i] > l[i] ? (c - l[i]) / (h[i] - l[i]) * 100 : OK(h[i]) ? 50 : NaN), p.k), d = M.sma(k, p.s), L = [{ v: k, c: p.c, w: p.w }, { v: d, c: p.g, w: p.w }]; return { pn: { ln: L, lv: [p.hi, p.lo], bz: [p.lo, p.hi, p.c, p.al], lo: 0, hi: 100, dec: 2 }, vals: L }; }
  });
  add('atr', 'ATR', 'osc', 'La taille moyenne des bougies : pratique pour choisir la distance du stop.', { q: 'atr average true range volatility', pane: true, sh: (p) => `ATR ${p.len}`, in: [['len', 'Longueur', 'n', 14, { min: 1, max: 200 }]], st: [['c', 'Couleur', 'c', '#ef5350'], W(1.5)], warm: (p) => p.len * 20, calc(w, x, p) { const L = [{ v: M.atr(w, p.len), c: p.c, w: p.w }]; return { pn: { ln: L, lv: [], dec: x.dec }, vals: L }; } });
  add('adx', 'ADX et DI', 'osc', 'Dit si la tendance est forte (au-dessus de 25) ou si le marché est en range.', {
    q: 'adx dmi directional movement trend strength', pane: true, sh: (p) => `ADX ${p.len}`, in: [['len', 'Longueur', 'n', 14, { min: 1, max: 200 }], ['lv', 'Niveau', 'n', 25, { min: 0, max: 100 }], ['di', 'Montrer DI+ et DI-', 'b', true]], st: [['c', 'ADX', 'c', C.or], ['up', 'DI+', 'c', C.up], ['dn', 'DI-', 'c', C.dn], W(1.5)], warm: (p) => p.len * 25,
    calc(w, x, p) { const T = M.rma(M.tr(w), p.len), f = (k) => M.rma(w.h.map((_, i) => { if (!i) return NaN; const u = w.h[i] - w.h[i - 1], d = w.l[i - 1] - w.l[i]; return k > 0 ? u > d && u > 0 ? u : 0 : d > u && d > 0 ? d : 0; }), p.len), a = f(1).map((v, i) => 100 * v / T[i]), b = f(-1).map((v, i) => 100 * v / T[i]), v = M.rma(a.map((q, i) => q + b[i] > 0 ? 100 * Math.abs(q - b[i]) / (q + b[i]) : OK(q) ? 0 : NaN), p.len), L = [{ v, c: p.c, w: p.w }]; if (p.di) L.push({ v: a, c: p.up, w: 1 }, { v: b, c: p.dn, w: 1 }); return { pn: { ln: L, lv: [p.lv], lo: 0, dec: 2 }, vals: L }; }
  });
  add('vol', 'Volume', 'osc', 'Le volume de chaque bougie, en bas du chart, avec sa moyenne.', { q: 'volume ticks', sh: () => 'Volume', in: [['ma', 'Moyenne', 'x', [false, 20, C.or], ['b', 'n', 'c']], ['h', 'Hauteur (% du chart)', 'n', 18, { min: 5, max: 50 }]], st: [UP('Bougie qui monte'), DN('Bougie qui descend'), AL(45)], calc(w, x, p) { if (!w.v) return { msg: 'pas de volume pour ce marché' }; const m = p.ma[0] ? M.sma(w.v, Math.max(1, Math.round(p.ma[1]))) : null; return { vb: { v: w.v, up: p.up, dn: p.dn, al: p.al, h: p.h, m, mc: p.ma[2] }, vals: [{ v: w.v, c: p.up, c2: p.dn, vol: true }, ...(m ? [{ v: m, c: p.ma[2], vol: true }] : [])] }; } });

  X.kit = { add, C, W, D, AL, LB, UP, DN, TAG, SRC, TF, TZ, TY, tn, base, last, eps, per, prev, seen, num, fill, maOf, mm, DAY }; // pour indic2.js

  // plusieurs indicateurs d'un coup
  X.packs = [['ict', 'Pack ICT', ['kz', 'fvg', 'pd', 'op']], ['smc', 'Pack SMC', ['ms', 'ob', 'liq']], ['pa', 'Pack Price action', ['sr', 'pat', 'tl']], ['ma', 'Pack EMA', ['emas', 'vwap']]];

  // ---- calcul pour un chart. d = bougies visibles par l'utilisateur (le passé en replay), a et b = première et dernière bougie à l'écran.
  // On calcule sur une fenêtre qui commence toujours au même endroit (par blocs de 2000), sinon les dessins changeraient pendant qu'on se déplace.
  const LIM = 10000, BL = 2000;
  X.range = (def, p, d, x) => { const n = d.t.length; if (def.full || def.all) return [0, n]; const wm = Math.max(BL, Math.min(150000, Math.ceil(def.warm?.(p, x) || 0))), near = x.a - wm >= n - LIM, z = near ? n : Math.min(n, Math.ceil((x.b + 1) / 1000) * 1000), s = Math.max(0, Math.floor(Math.min(near ? n - LIM : Infinity, x.a - wm) / BL) * BL); return [s, z]; };
  X.run = (q, d, x) => { const def = X.by[q.k], p = X.p(q, x.sym), [s, z] = X.range(def, p, d, x), w = {}; if (p.tf && tfm(p.tf) > x.tf && p.tf !== 'D' && tfm(p.tf) % x.tf) return { s: 0, n: 0, p, msg: 'timeframe impossible depuis ce chart' }; for (const k of ['t', 'o', 'h', 'l', 'c', 'v']) w[k] = d[k] ? d[k].subarray(s, z) : null; const o = def.calc(w, { ...x, a: x.a - s, b: x.b - s, nc: Math.max(0, Math.min(z, x.nc) - s), off: s }, p); o.s = s; o.n = z - s; o.p = p; return o; };
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
