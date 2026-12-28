// Chercheur : essaie des idées de filtres sur les trades d'une stratégie (heure, jour, tendance, volatilité...), écarte celles qui ressemblent au hasard, et les écrit dans le code Pine. Calcul seulement.
(function (g) {
  'use strict';
  const MB = g.MB, DAY = 1440, JO = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], NYZ = '"America/New_York"';
  const f2 = (x) => String(+(+x).toPrecision(3)), fr = (x) => f2(x).replace('.', ',');

  // ---- mesures sur les bougies du chart, comme en Pine. Chaque valeur est connue à la clôture de la bougie
  const ema = (a, n) => { const o = new Float64Array(a.length).fill(NaN), k = 2 / (n + 1); let s = 0; for (let i = 0; i < a.length; i++) { if (i < n) { s += a[i]; if (i === n - 1) o[i] = s / n; } else o[i] = a[i] * k + o[i - 1] * (1 - k); } return o; };
  const rma = (a, n) => { const o = new Float64Array(a.length).fill(NaN); let s = 0; for (let i = 0; i < a.length; i++) { if (i < n) { s += a[i]; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + a[i]) / n; } return o; };
  const sma = (a, n) => { const o = new Float64Array(a.length).fill(NaN); let s = 0, c = 0; for (let i = 0; i < a.length; i++) { if (Number.isFinite(a[i])) { s += a[i]; c++; } if (i >= n && Number.isFinite(a[i - n])) { s -= a[i - n]; c--; } if (c === n) o[i] = s / n; } return o; };
  const ext = (a, n, sg) => { const o = new Float64Array(a.length).fill(NaN), q = []; for (let i = 0; i < a.length; i++) { while (q.length && (a[q[q.length - 1]] - a[i]) * sg <= 0) q.pop(); q.push(i); if (q[0] <= i - n) q.shift(); if (i >= n - 1) o[i] = a[q[0]]; } return o; };
  MB.ideaBars = (B) => {
    const n = B.t.length, c = B.c, tr = new Float64Array(n), up = new Float64Array(n), dn = new Float64Array(n), op = new Float64Array(n).fill(NaN); let day = null, d0 = NaN;
    for (let i = 0; i < n; i++) { tr[i] = i ? Math.max(B.h[i] - B.l[i], Math.abs(B.h[i] - c[i - 1]), Math.abs(B.l[i] - c[i - 1])) : B.h[i] - B.l[i]; const x = i ? c[i] - c[i - 1] : 0; up[i] = Math.max(x, 0); dn[i] = Math.max(-x, 0); const k = Math.floor((B.t[i] + MB.nyOffset(B.t[i])) / DAY); if (k !== day) { if (day !== null) d0 = B.o[i]; day = k; } op[i] = d0; }
    const atr = rma(tr, 14), u = rma(up, 14), d = rma(dn, 14), E = Object.fromEntries([50, 100, 200, 400].map((k) => [k, ema(c, k)])), av = sma(atr, 200), hi = ext(B.h, 100, 1), lo = ext(B.l, 100, -1), h24 = ext(B.h, 24, 1), l24 = ext(B.l, 24, -1), map = (f) => Float64Array.from({ length: n }, (_, i) => f(i));
    // journée de marché : elle commence à 17h à New York. Plus haut, plus bas et sens d'hier, ouverture de la semaine, range d'Asie (18h à 2h), derniers FVG
    const N = () => new Float64Array(n).fill(NaN), J = { dj: new Int32Array(n), dh: N(), dl: N(), ph: N(), pl: N(), pd: N(), wo: N(), ah: N(), al: N(), as: new Uint8Array(n), hp: new Uint8Array(n), bp: new Uint8Array(n), fa: N(), fv: N(), er: N() }; let dk = null, wk = null, q = { dh: NaN, dl: NaN, do: NaN, ph: NaN, pl: NaN, pd: NaN, wo: NaN, ah: NaN, al: NaN, hp: 0, bp: 0 }, fa = NaN, fv = NaN, way = 0;
    for (let i = 0; i < n; i++) {
      const t = B.t[i], k = Math.floor((t + 420 + MB.nyOffset(t + 420)) / DAY), w = (k + 4) % 7, h = Math.floor((((t + MB.nyOffset(t)) % DAY) + DAY) % DAY / 60), as = h >= 18 || h < 2;
      if (dk !== null && k !== dk) { q.ph = q.dh; q.pl = q.dl; q.pd = c[i - 1] - q.do; q.do = B.o[i]; q.dh = B.h[i]; q.dl = B.l[i]; } else { q.dh = Math.max(q.dh, B.h[i]); q.dl = Math.min(q.dl, B.l[i]); } if (wk !== null && w < wk) q.wo = B.o[i]; dk = k; wk = w;
      if (as && !(i && J.as[i - 1])) { q.ah = B.h[i]; q.al = B.l[i]; q.hp = q.bp = 0; } else if (as) { q.ah = Math.max(q.ah, B.h[i]); q.al = Math.min(q.al, B.l[i]); } else { if (B.h[i] > q.ah) q.hp = 1; if (B.l[i] < q.al) q.bp = 1; }
      fa = i > 1 && B.l[i] > B.h[i - 2] ? 0 : fa + 1; fv = i > 1 && B.h[i] < B.l[i - 2] ? 0 : fv + 1; if (i) way += Math.abs(c[i] - c[i - 1]); if (i > 20) way -= Math.abs(c[i - 20] - c[i - 21]); if (i >= 20) J.er[i] = way > 0 ? Math.abs(c[i] - c[i - 20]) / way : NaN;
      J.dj[i] = k; J.as[i] = as ? 1 : 0; J.fa[i] = fa; J.fv[i] = fv; for (const z of ['dh', 'dl', 'ph', 'pl', 'pd', 'wo', 'ah', 'al', 'hp', 'bp']) J[z][i] = q[z];
    }
    return { B, ...J, atr, E, op, rsi: map((i) => d[i] ? 100 - 100 / (1 + u[i] / d[i]) : 100), vol: map((i) => atr[i] / av[i]), big: map((i) => (B.h[i] - B.l[i]) / atr[i]), far: map((i) => Math.abs(c[i] - E[200][i]) / atr[i]), box: map((i) => (h24[i] - l24[i]) / atr[i]), pos: map((i) => (c[i] - lo[i]) / (hi[i] - lo[i])) };
  };

  // définitions Pine des mesures, ajoutées au code seulement si l'idée s'en sert. @ = préfixe des noms ajoutés
  const DEF = {
    h: [`@h = hour(time_close, ${NYZ})`], j: [`@j = dayofweek(time_close, ${NYZ})`], atr: ['@atr = ta.atr(14)'], rsi: ['@rsi = ta.rsi(close, 14)'],
    vol: ['@vol = @atr / ta.sma(@atr, 200)'], big: ['@big = (high - low) / @atr'], far: ['@far = math.abs(close - ta.ema(close, 200)) / @atr'], box: ['@box = (ta.highest(high, 24) - ta.lowest(low, 24)) / @atr'],
    pos: ['@hi = ta.highest(high, 100)', '@lo = ta.lowest(low, 100)', '@pos = (close - @lo) / (@hi - @lo)'],
    op: [`@jour = dayofmonth(time, ${NYZ})`, 'var float @op = na', 'if @jour != @jour[1]', '    @op := open'],
    dj: [`@dj = dayofmonth(time + 25200000, ${NYZ})`],
    hier: ['var float @dh = na', 'var float @dl = na', 'var float @do = na', 'var float @ph = na', 'var float @pl = na', 'var float @pd = na', 'if @dj != @dj[1]', '    @ph := @dh', '    @pl := @dl', '    @pd := close[1] - @do', '    @do := open', '    @dh := high', '    @dl := low', 'else', '    @dh := math.max(@dh, high)', '    @dl := math.min(@dl, low)'],
    sem: [`@ds = dayofweek(time + 25200000, ${NYZ})`, 'var float @wo = na', 'if @ds < @ds[1]', '    @wo := open'],
    asie: [`@hm = hour(time, ${NYZ})`, '@asie = @hm >= 18 or @hm < 2', 'var float @ah = na', 'var float @al = na', 'var bool @hp = false', 'var bool @bp = false', 'if @asie and not @asie[1]', '    @ah := high', '    @al := low', '    @hp := false', '    @bp := false', 'else if @asie', '    @ah := math.max(@ah, high)', '    @al := math.min(@al, low)', 'else', '    @hp := @hp or high > @ah', '    @bp := @bp or low < @al'],
    fvg: ['@fa = ta.barssince(low > high[2])', '@fv = ta.barssince(high < low[2])'], er: ['@er = math.abs(close - close[20]) / math.sum(math.abs(close - close[1]), 20)'],
    tot: ['@tot = strategy.closedtrades + strategy.opentrades', 'var int @t0 = 0', 'if @dj != @dj[1]', '    @t0 := nz(@tot[1])'], los: ['@los = strategy.losstrades', 'var int @l0 = 0', 'if @dj != @dj[1]', '    @l0 := nz(@los[1])'],
    ...Object.fromEntries([50, 100, 200, 400].map((n) => ['e' + n, [`@e${n} = ta.ema(close, ${n})`]]))
  };
  const NEED = { vol: ['atr'], big: ['atr'], far: ['atr'], box: ['atr'], hier: ['dj'], tot: ['dj'], los: ['dj'] }; MB.IDEA_DEF = DEF; MB.IDEA_NEED = NEED; // forge.js s'en sert aussi

  // ---- la liste des idées. f(i, d, h, j, n, p) : garder ce trade ? i = bougie du signal, d = sens, h et j = heure et jour de l'entrée à New York, n et p = trades et pertes déjà pris dans la journée. o : { strat, tfMin }
  const quant = (a, q) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * q))] : NaN; };
  MB.ideas = (F, X, { strat = false, tfMin = 60 } = {}) => { // X = trades de la période de recherche : [bougie, sens, heure, jour]
    const o = [], c = F.B.c, add = (grp, txt, need, l, s, f) => o.push({ g: grp, txt, need, l, s: s ?? l, f }), hs = new Set(X.map((x) => x[2])), js = new Set(X.map((x) => x[3]));
    for (let h = 0; h < 24; h++) { if (!hs.has(h)) continue; const e = (h + 1) % 24, k = (h + 2) % 24; add('h', `pas d’entrée de ${h}h à ${e}h (New York)`, ['h'], `@h != ${h}`, null, (i, d, H) => H !== h); if (hs.has(e)) add('h', `pas d’entrée de ${h}h à ${k}h (New York)`, ['h'], `@h != ${h} and @h != ${e}`, null, (i, d, H) => H !== h && H !== e); }
    for (const j of js) add('j', `pas de trade le ${JO[j]}`, ['j'], `@j != ${j + 1}`, null, (i, d, H, J) => J !== j);
    for (const n of [50, 100, 200, 400]) { const E = F.E[n], P = (i) => E[i - 10] ?? NaN; add('t', `seulement dans le sens de la tendance (EMA ${n})`, ['e' + n], `close > @e${n}`, `close < @e${n}`, (i, d) => (c[i] - E[i]) * d > 0); add('t', `seulement contre la tendance (EMA ${n})`, ['e' + n], `close < @e${n}`, `close > @e${n}`, (i, d) => (c[i] - E[i]) * d < 0); add('p', `seulement si l’EMA ${n} va dans le sens du trade`, ['e' + n], `@e${n} > @e${n}[10]`, `@e${n} < @e${n}[10]`, (i, d) => (E[i] - P(i)) * d > 0); add('p', `seulement si l’EMA ${n} va dans l’autre sens`, ['e' + n], `@e${n} < @e${n}[10]`, `@e${n} > @e${n}[10]`, (i, d) => (E[i] - P(i)) * d < 0); }
    const Q = { vol: ['v', 'seulement si le marché bouge plus que d’habitude (ATR au-dessus de # fois sa moyenne)', 'seulement si le marché est calme (ATR sous # fois sa moyenne)'], big: ['b', 'seulement après une grande bougie (plus de # ATR)', 'pas d’entrée après une trop grande bougie (plus de # ATR)'], far: ['d', 'seulement si le prix est déjà loin de l’EMA 200 (plus de # ATR)', 'pas d’entrée trop loin de l’EMA 200 (plus de # ATR)'], box: ['q', 'seulement si le marché vient de bien bouger (24 bougies, plus de # ATR)', 'seulement après une zone serrée (24 bougies, moins de # ATR)'], er: ['e', 'seulement si le marché avance droit (20 bougies, régularité de plus de #)', 'seulement si le marché part dans tous les sens (20 bougies, régularité de moins de #)'] };
    for (const [k, [grp, a, b]] of Object.entries(Q)) { const v = X.map((x) => F[k][x[0]]), seen = new Set(); for (const q of [.25, .5, .75]) { const z = +f2(quant(v, q)); if (!Number.isFinite(z) || seen.has(z)) continue; seen.add(z); add(grp, a.replace('#', fr(z)), [k], `@${k} > ${f2(z)}`, null, (i) => F[k][i] > z); add(grp, b.replace('#', fr(z)), [k], `@${k} < ${f2(z)}`, null, (i) => F[k][i] < z); } }
    for (const z of [60, 70]) add('r', `pas d’achat si le RSI dépasse ${z}, pas de vente sous ${100 - z}`, ['rsi'], `@rsi < ${z}`, `@rsi > ${100 - z}`, (i, d) => d > 0 ? F.rsi[i] < z : F.rsi[i] > 100 - z);
    for (const z of [50, 55]) add('r', `achat si le RSI est au-dessus de ${z}, vente s’il est sous ${100 - z}`, ['rsi'], `@rsi > ${z}`, `@rsi < ${100 - z}`, (i, d) => d > 0 ? F.rsi[i] > z : F.rsi[i] < 100 - z);
    add('o', 'achat au-dessus de l’ouverture du jour, vente en dessous', ['op'], 'close > @op', 'close < @op', (i, d) => (c[i] - F.op[i]) * d > 0); add('o', 'achat sous l’ouverture du jour, vente au-dessus', ['op'], 'close < @op', 'close > @op', (i, d) => (c[i] - F.op[i]) * d < 0);
    add('z', 'achat dans le bas du range (discount), vente dans le haut (premium)', ['pos'], '@pos < 0.5', '@pos > 0.5', (i, d) => (F.pos[i] - .5) * d < 0); add('z', 'achat dans le haut du range, vente dans le bas', ['pos'], '@pos > 0.5', '@pos < 0.5', (i, d) => (F.pos[i] - .5) * d > 0);
    const { o: O, h: Hi, l: Lo } = F.B, two = (grp, a, b, need, l, s, f) => { add(grp, a, need, l, s, f); add(grp, b, need, s, l, (i, d) => f(i, -d)); };
    two('m', 'seulement si le prix monte depuis 20 bougies pour acheter, baisse pour vendre', 'seulement si le prix baisse depuis 20 bougies pour acheter, monte pour vendre', [], 'close > close[20]', 'close < close[20]', (i, d) => (c[i] - c[i - 20]) * d > 0);
    add('c', 'seulement si la bougie du signal ferme dans le sens du trade', [], 'close > open', 'close < open', (i, d) => (c[i] - O[i]) * d > 0);
    add('c', 'seulement après une mèche de rejet (40 % de la bougie ou plus)', [], 'math.min(open, close) - low >= 0.4 * (high - low)', 'high - math.max(open, close) >= 0.4 * (high - low)', (i, d) => (d > 0 ? Math.min(O[i], c[i]) - Lo[i] : Hi[i] - Math.max(O[i], c[i])) >= .4 * (Hi[i] - Lo[i]));
    add('c', 'pas d’entrée après 3 bougies de suite dans le sens du trade', [], 'not (close > open and close[1] > open[1] and close[2] > open[2])', 'not (close < open and close[1] < open[1] and close[2] < open[2])', (i, d) => ![0, 1, 2].every((k) => (c[i - k] - O[i - k]) * d > 0));
    add('f', 'seulement s’il y a un FVG dans le sens du trade (10 dernières bougies)', ['fvg'], '@fa <= 10', '@fv <= 10', (i, d) => (d > 0 ? F.fa[i] : F.fv[i]) <= 10);
    if (tfMin <= 240) {
      two('y', 'seulement dans le sens de la journée d’hier', 'seulement contre le sens de la journée d’hier', ['dj', 'hier'], '@pd > 0', '@pd < 0', (i, d) => F.pd[i] * d > 0);
      two('w', 'achat au-dessus de l’ouverture de la semaine, vente en dessous', 'achat sous l’ouverture de la semaine, vente au-dessus', ['sem'], 'close > @wo', 'close < @wo', (i, d) => (c[i] - F.wo[i]) * d > 0);
      add('x', 'achat seulement au-dessus du plus haut d’hier, vente sous le plus bas d’hier', ['hier'], 'close > @ph', 'close < @pl', (i, d) => d > 0 ? c[i] > F.ph[i] : c[i] < F.pl[i]);
      add('x', 'achat seulement si le plus bas d’hier a été pris aujourd’hui, vente si le plus haut d’hier a été pris (liquidité)', ['hier'], '@dl < @pl', '@dh > @ph', (i, d) => d > 0 ? F.dl[i] < F.pl[i] : F.dh[i] > F.ph[i]);
      add('x', 'seulement si le prix est dans le range d’hier', ['hier'], 'close < @ph and close > @pl', null, (i) => c[i] < F.ph[i] && c[i] > F.pl[i]);
    }
    if (tfMin <= 60) {
      const SE = [['en Asie (18h à 2h)', '@h >= 18 or @h < 2', (h) => h >= 18 || h < 2], ['à Londres (2h à 8h)', '@h >= 2 and @h < 8', (h) => h >= 2 && h < 8], ['à New York (8h à 18h)', '@h >= 8 and @h < 18', (h) => h >= 8 && h < 18]], on = SE.filter((x) => X.some((t) => x[2](t[2]))); if (on.length > 1) for (const [t, p, f] of on) add('S', `seulement ${t}, heure de New York`, ['h'], p, null, (i, d, h) => f(h));
      if (X.filter((t) => t[2] >= 2 && t[2] < 18).length > X.length * .5) {
        add('A', 'achat seulement si le bas d’Asie a été pris, vente si le haut d’Asie a été pris (liquidité)', ['asie'], '@bp and not @asie', '@hp and not @asie', (i, d) => !F.as[i] && !!(d > 0 ? F.bp[i] : F.hp[i]));
        add('A', 'achat seulement au-dessus du range d’Asie, vente en dessous', ['asie'], 'close > @ah and not @asie', 'close < @al and not @asie', (i, d) => !F.as[i] && (d > 0 ? c[i] > F.ah[i] : c[i] < F.al[i]));
        add('A', 'seulement si le prix est encore dans le range d’Asie', ['asie'], 'close < @ah and close > @al and not @asie', null, (i) => !F.as[i] && c[i] < F.ah[i] && c[i] > F.al[i]);
      }
    }
    if (strat && X.some((t) => t[4] > 0)) { add('n', 'seulement le premier trade de la journée', ['tot'], '@tot - @t0 < 1', null, (i, d, h, j, n) => n < 1); add('n', '2 trades par jour au plus', ['tot'], '@tot - @t0 < 2', null, (i, d, h, j, n) => n < 2); add('l', 'stop après une perte dans la journée', ['los'], '@los - @l0 < 1', null, (i, d, h, j, n, p) => p < 1); }
    add('s', 'achats seulement', [], 'true', 'false', (i, d) => d > 0); add('s', 'ventes seulement', [], 'false', 'true', (i, d) => d < 0);
    return o;
  };

  // ---- recherche. L = périodes de MB.cuts : recherche, moitié 1, moitié 2, jamais vue, tout
  const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const LUCK = .1, avg = (s) => s.n ? s.net / s.n : -1e9, better = (v, v0) => v > v0 + Math.max(.05, Math.abs(v0) * .08);
  // niveau d'un résultat : perdante, fragile (le gain peut encore venir du hasard), solide (il dépasse 2 fois l'écart normal chaque partie gagne, et le gain par trade tient dans la partie jamais vue)
  MB.level = (s) => s[4].net <= 0 ? 'bad' : (s[4].t ?? 0) >= 2 && s[1].net > 0 && s[2].net > 0 && avg(s[3]) > 0 && avg(s[3]) >= avg(s[0]) * .5 ? 'good' : 'weak';
  const seg = (p, K, [a, b]) => { const { T, v, n, unit } = p; let m = 0, net = 0, pk = 0, dd = 0, w = 0, gw = 0, gl = 0, ls = 0, run = 0, q2 = 0; for (let i = 0; i < n; i++) if ((!K || K[i]) && T[i].t0 >= a && T[i].t0 < b) { const r = v[i]; m++; net += r; q2 += r * r; if (net > pk) pk = net; if (pk - net > dd) dd = pk - net; if (r > 0) { w++; gw += r; run = 0; } else { gl -= r; if (++run > ls) ls = run; } } return { n: m, net, dd, pf: gl ? gw / gl : gw ? Infinity : 0, wr: m ? w / m * 100 : 0, ls, unit, t: m > 1 ? net / Math.sqrt(Math.max(1e-9, q2 - net * net / m)) : 0 }; };
  // bougie du signal : la dernière déjà fermée à l'entrée. Rien après n'est lu
  // k0 = heure d'entrée d'origine quand l'entrée a été retardée : le filtre se lit toujours au signal
  MB.ideaAt = (T, B, F, tfMin) => {
    const A = T.map((t) => { const s = t.k0 ?? t.t0, i = MB.find(B.t, s - tfMin + .5) - 1, z = (i >= 0 ? B.t[i] : s - tfMin) + tfMin, q = z + MB.nyOffset(z); return [i, t.d, Math.floor(((q % DAY) + DAY) % DAY / 60), new Date(q * 6e4).getUTCDay(), 0, 0]; });
    const O = T.map((_, i) => i).sort((a, b) => T[a].t0 - T[b].t0); O.forEach((a, k) => { const i = A[a][0]; if (i < 0) return; const day = F.dj[i], end = B.t[i] + tfMin; for (let z = k - 1; z >= 0 && k - z < 60; z--) { const y = T[O[z]], e = MB.find(B.t, y.t0 + .5) - 1; if (F.dj[e] < day - 1) break; if (F.dj[e] === day && y.t0 < end) A[a][4]++; if (y.t1 < end && F.dj[MB.find(B.t, y.t1 + .5) - 1] === day && (y.x - y.e) * y.d < 0) A[a][5]++; } }); return A;
  };
  const pack = (trades, B, F, tfMin, unit) => { const T = trades.filter((t) => t.x != null).sort((a, b) => a.t1 - b.t1); return { T, n: T.length, unit, v: Float64Array.from(T, (t) => MB.val(t, unit)), at: MB.ideaAt(T, B, F, tfMin) }; };
  // filtres pour un lot de trades. S0 = résultat de départ, qui sert de repère aux notes
  const filters = async (p, F, L, S0, perms, tick, opt) => {
    const { n, v } = p, inS = p.T.map((t) => t.t0 >= L[0][0] && t.t0 < L[0][1]), I = MB.ideas(F, p.at.filter((_, i) => inS[i]), opt), M = I.map((x) => Uint8Array.from(p.at, (a) => a[0] >= 0 && x.f(...a) ? 1 : 0)), s0 = L.slice(0, 3).map((l) => seg(p, null, l)), N = s0[0].n, min = Math.max(40, Math.round(N * .35));
    const and = (ids) => { const o = new Uint8Array(n).fill(1); for (const q of ids) for (let i = 0; i < n; i++) o[i] &= M[q][i]; return o; }, val = (ids) => { const K = and(ids), s = L.slice(0, 3).map((l) => seg(p, K, l)); return { ids, s, v: MB.note(s, S0, 'eq') }; }; let front = [{ ids: [], s: s0, v: MB.note(s0, S0, 'eq') }], found = [], count = 0;
    if (N < 80) return { I, count, sols: [] };
    for (let k = 0; k < 3; k++) {
      const next = [], seen = new Set(); for (const f of front) for (let q = 0; q < I.length; q++) {
        if (f.ids.includes(q) || f.ids.some((z) => I[z].g === I[q].g && I[q].g !== 'h')) continue; const ids = [...f.ids, q].sort((a, b) => a - b); if (seen.has(String(ids))) continue; seen.add(String(ids)); count++;
        const x = val(ids); if (x.s[0].n < min || x.s[0].n > f.s[0].n - 5 || avg(x.s[1]) <= avg(f.s[1]) || avg(x.s[2]) <= avg(f.s[2])) continue; if (better(x.v, f.v)) next.push(x); // doit aider dans les deux moitiés
      }
      if (!next.length) break; next.sort((a, b) => b.v - a.v); found.push(...next.slice(0, 12)); front = next.slice(0, 4);
    }
    // hasard : on mélange les résultats entre les trades. Combien de fois le meilleur de tous les filtres fait-il aussi bien que celui-ci ?
    const memo = {}, luck = (q, rest) => {
      const key = q + '|' + rest; if (memo[key] !== undefined) return memo[key]; const K = and(rest), P = []; for (let i = 0; i < n; i++) if (inS[i] && K[i]) P.push(i); const m = P.length, y = Float64Array.from(P, (i) => v[i]), mu = y.reduce((a, b) => a + b, 0) / m, sd = Math.sqrt(y.reduce((a, b) => a + (b - mu) ** 2, 0) / m) || 1, lo = Math.min(min, m * .35), MS = [], C = []; I.forEach((_, z) => { const a = []; for (let i = 0; i < m; i++) if (M[z][P[i]]) a.push(i); if (z === q) MS.z = a; if (a.length >= lo && a.length <= m - 5) { MS.push(Int32Array.from(a)); C.push(Math.sqrt(a.length * m / (m - a.length)) / sd); } });
      const zs = (a, c) => { let s = 0; for (let i = 0; i < a.length; i++) s += y[a[i]]; return (s / a.length - mu) * c; }, z0 = zs(MS.z, Math.sqrt(MS.z.length * m / Math.max(1, m - MS.z.length)) / sd), R = rng(11 + m); let hit = 0;
      for (let k = 0; k < perms; k++) { for (let i = m - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0, t = y[i]; y[i] = y[j]; y[j] = t; } for (let z = 0; z < MS.length; z++) if (zs(MS[z], C[z]) >= z0) { hit++; break; } } return memo[key] = hit / perms;
    };
    const out = new Map(); for (const f of found.sort((a, b) => b.v - a.v).slice(0, 14)) { // une règle qui n'apporte rien de plus que le hasard est retirée
      let ids = f.ids, l; for (;;) { l = ids.map((q) => luck(q, ids.filter((z) => z !== q))); const w = Math.max(...l); if (w <= LUCK || ids.length === 1) break; ids = ids.filter((_, i) => l[i] !== w || i !== l.indexOf(w)); } if (!out.has(String(ids))) out.set(String(ids), { ...(ids === f.ids ? f : val(ids)), luck: Math.max(...l) }); await tick();
    }
    return { I, count, sols: [...out.values()].map((x) => ({ ...x, K: and(x.ids), rules: x.ids.map((q) => { const { f, ...o } = I[q]; void f; return o; }) })) };
  };
  // strategy() : les mêmes signaux avec une autre entrée ou une autre sortie, bougie par bougie, comptés comme les vrais trades du code. Les distances partent de la clôture du signal, comme dans le code écrit par MB.ideaStrat
  // x : slm (SL × ), rr (TP), be (SL à l'entrée après be R), bars (durée max en bougies), eod (fermer à 16h), pull (attendre un repli de pull ATR), conf (attendre une bougie dans le même sens), trail (trailing stop en R), pt (la moitié fermée à pt R)
  const WAIT = 8, NYH = (t) => Math.floor((((t + MB.nyOffset(t)) % DAY) + DAY) % DAY / 60);
  const reExit = (list, base, B, F, x, tfMin) => {
    const { slm = 1, rr = 0, be = 0, bars = 0, eod = 0, pull = 0, conf = 0, trail = 0, pt = 0 } = x, T = base.t, n = T.length, out = []; let free = -Infinity, was = -Infinity;
    for (const t of list.slice().sort((a, b) => a.t0 - b.t0)) {
      const end = t.t1 ?? Infinity, d = t.d; if (t.t0 >= was && (t.t0 < free || (t.t0 === free && free !== was))) continue; was = Math.max(was, end); const k = Math.abs(t.e - t.sl); if (!(k > 0)) { out.push(t); free = Math.max(free, end); continue; }
      const q = MB.find(B.t, t.t0 - tfMin + .5) - 1, c = q >= 0 && Math.abs(B.c[q] - t.e) < k * .5 ? B.c[q] : t.e, sl = c - (c - t.sl) * slm, tp = rr ? c + (c - t.sl) * slm * rr : t.tp, hit = t.x != null && (Math.abs(t.x - t.sl) < k * .15 || (Number.isFinite(t.tp) && Math.abs(t.x - t.tp) < Math.abs(t.tp - t.e) * .1)); let i = MB.find(T, t.t0), e = t.e, t0 = t.t0, b = q + 1, o = null, t1 = null, best = 0, stop = sl, nb = 0, half = null; const pp = c + (c - sl) * pt;
      if (conf) { const z = q + 1; if (q < 0 || z + 1 >= B.t.length || !((B.c[z] - B.o[z]) * d > 0) || !((B.c[z] - sl) * d > 0) || (tp - B.c[z]) * d <= 0) continue; b = z + 1; t0 = B.t[b]; i = MB.find(T, t0); if (i >= n) continue; e = base.o[i]; } else if (pull) {
        const lim = c - d * pull * F.atr[q], z = Math.min(n, MB.find(T, B.t[q + 1 + WAIT] ?? Infinity)); if (q < 0 || !((lim - sl) * d > 0)) continue; let j = MB.find(T, B.t[q + 1] ?? Infinity); while (j < z && !(d > 0 ? base.l[j] <= lim : base.h[j] >= lim)) j++; if (j >= z) continue; e = d > 0 ? Math.min(base.o[j], lim) : Math.max(base.o[j], lim); i = j; b = MB.find(B.t, T[j] + .5) - 1; t0 = B.t[b];
      } else if (i < n && Math.abs(base.o[i] - t.e) > k * .001) { const z = MB.find(T, t.t0 + tfMin); let j = i; while (j < z && !(base.l[j] <= t.e && base.h[j] >= t.e)) j++; if (j < z) i = j; }
      const R0 = Math.abs(e - sl), more = be || bars || eod || trail;
      for (let j = i; j < n; j++) {
        if (more && T[j] >= (B.t[b + 1] ?? Infinity)) { nb++; const h = NYH(B.t[b] + tfMin); b++; if (be && stop === sl && best >= be * R0 && (e - sl) * d > 0) stop = e; if (trail && best >= trail * R0) { const y = e + d * (best - trail * R0); if ((y - stop) * d > 0) stop = y; } if ((bars && nb >= bars) || (eod && h === 16)) { o = base.o[j]; t1 = T[j]; break; } } // décidé à la clôture de la bougie du chart, comme le code
        const s = d > 0 ? base.l[j] <= stop : base.h[j] >= stop, g = d > 0 ? base.h[j] >= tp : base.l[j] <= tp; if (s) { o = j > i && (d > 0 ? base.o[j] <= stop : base.o[j] >= stop) ? base.o[j] : stop; t1 = T[j]; break; } if (pt && half === null && !((tp - pp) * d <= 0) && (d > 0 ? base.h[j] >= pp : base.l[j] <= pp)) half = j > i && (base.o[j] - pp) * d > 0 ? base.o[j] : pp; if (g) { o = tp; t1 = T[j]; break; } if (!hit && T[j] >= end) { o = t.x; t1 = t.t1; break; } best = Math.max(best, d > 0 ? base.h[j] - e : e - base.l[j]);
      }
      out.push({ ...t, cut: half !== null && o !== null && o !== half ? { w: .5, p: half, t: t0, l: o } : undefined, k0: t.t0, t0, e, sl, tp, x: half !== null && o !== null ? (half + o) / 2 : o, t1 }); free = Math.max(free, t1 ?? Infinity);
    }
    return out;
  };
  // la même solution sur les autres marchés : combien gagnent plus par trade qu'avant ? Au hasard, ce serait environ la moitié. rows : { marché : { a : avant, b : après } }, sym = marché de la recherche
  MB.across = (rows, sym, wide) => { const R = Object.entries(rows).filter(([k, x]) => k !== sym && x.a?.n >= 20 && x.b?.n >= 20), up = R.filter(([, x]) => x.b.net / x.b.n > x.a.net / x.a.n).length, n = R.length, win = R.filter(([, x]) => x.b.net > 0).length; return { n, up, win, k: n < 4 ? 'few' : up / n >= .75 ? win >= (wide ? n / 2 : 1) ? 'good' : 'less' : up / n <= .5 ? 'bad' : 'mid' }; }; // less : elle perd moins, sans gagner. wide : SL plus large, qui fait baisser les pertes en R partout à cause du spread ; il faut alors que la moitié des marchés gagne
  MB.reExit = reExit;
  // m : { trades, C, cfg, tfMin, cost, S (indicateur) ou list (strategy) } ; fine = bougies fines ; B = bougies du chart
  MB.solve = async (m, fine, B, { perms = 200, tell = 3 } = {}, say, stopped) => {
    const unit = MB.stats(m.trades).unit, L = m.C.L, F = MB.ideaBars(B), p0 = pack(m.trades, B, F, m.tfMin, unit), S0 = L.map((l) => seg(p0, null, l)), v0 = MB.note(S0, S0, 'eq'), strat = !!m.list; let part = 0; const tick = async () => { say?.(Math.min(.98, part += .015)); await new Promise((ok) => setTimeout(ok)); if (stopped?.()) throw new Error('arrêté'); };
    if (S0[0].n < 80) return { few: true, n: p0.n, base: S0, sols: [], no: [], count: 0 };
    // ---- autres SL et TP, sur les mêmes entrées
    let X = [], count = 0, edge = null; const list = strat && (m.cfg?.hours ? m.list.filter((t) => MB.inHours(m.cfg.hours, t.t0)) : m.list), own = strat ? m.cfg?.rr : 0;
    const opt = { strat, tfMin: m.tfMin };
    if (unit === 'R') {
      const c0 = { ...m.cfg, tfMin: m.tfMin, ex: '' }, rl0 = m.cfg?.rl || {}, hasTp = !strat || own || list.filter((t) => Number.isFinite(t.tp)).length > list.length * .9;
      const raw = strat ? (x) => MB.fromStrategy(reExit(list, fine, B, F, own ? { ...x, rr: own } : x, m.tfMin), m.cost, fine, m.tfMin) : (x) => MB.simulate(fine, m.S, { ...c0, slm: +((x.slm || 1) * (m.cfg.slm || 1)).toPrecision(4), ...(x.rr ? { tp: 'rr', tpK: x.rr } : {}), rl: { ...rl0, ...Object.fromEntries(['be', 'trail', 'pt'].filter((k) => x[k]).map((k) => [k, x[k]])) } }, m.cost), sim = (x) => pack(raw(x).trades, B, F, m.tfMin, unit);
      { const r = raw({ slm: 1, rr: 1 }), T = r.trades.filter((t) => t.x != null); if (T.length >= 80 && !own) { const A = T.filter((t) => t.t0 < m.C.c), pc = (Q) => Q.filter((t) => t.how === 'TP').length / Q.length * 100; edge = { n: T.length, hit: pc(T), old: pc(A), fair: strat ? 50 : 50 - T.reduce((a, t) => a + r.sp / Math.abs(t.e - t.sl), 0) / T.length * 50 }; } } // +1R touché avant −1R. Un indicateur entre avec le spread : au hasard, un peu moins de la moitié
      // ce qu'on essaie : SL et TP, puis la gestion du trade, puis l'entrée
      const V = []; for (const slm of [1, .5, .75, 1.5, 2]) for (const rr of [0, 1, 1.5, 2, 3, 4]) if (!(slm === 1 && !rr) && !(rr && own) && (rr || hasTp)) V.push({ g: 'x', slm, rr });
      if (!own) {
        if (hasTp) for (const be of [1, 1.5]) if (!rl0.be) V.push({ g: 'be', be }, { g: 'be', be, rr: 3 });
        for (const trail of [1, 1.5, 2]) if (!rl0.trail) V.push({ g: 'tr', trail }); if (!rl0.pt) V.push({ g: 'pt', pt: 1 }, { g: 'pt', pt: 1.5 }); if (!rl0.pt && !rl0.be) V.push({ g: 'pt', pt: 1, be: 1 });
        if (strat) { const D = p0.T.filter((t) => t.t0 < m.C.c).map((t) => (t.t1 - t.t0) / m.tfMin); for (const b of new Set([.5, .75, .9].map((q) => Math.max(2, Math.round(quant(D, q)))))) V.push({ g: 'tm', bars: b }); if (m.tfMin <= 60 && m.cost.sym !== 'BTCUSD') V.push({ g: 'tm', eod: 1 }); for (const pull of [.25, .5, 1]) V.push({ g: 'en', pull }); V.push({ g: 'en', conf: 1 }, { g: 'en', conf: 1, rr: 2 }); }
      }
      // hasard : par rapport au trade d'origine (recalculé de la même façon), chaque changement gagne ou perd quelque chose. Un signal qui ne donne plus de trade compte pour la moyenne. On tire ces écarts à pile ou face, avec la même pièce pour tous les essais
      const b0 = strat && !own ? sim({}) : p0, Sb = L.slice(0, 3).map((l) => seg(b0, null, l)), P = b0.T.map((t, i) => [t.k0 ?? t.t0, t.d, b0.v[i]]).filter((t) => t[0] >= L[0][0] && t[0] < L[0][1]), mu0 = P.reduce((a, t) => a + t[2], 0) / P.length, all = [];
      for (const x of V) { count++; const q = sim(x), s = L.slice(0, 3).map((l) => seg(q, null, l)), at = new Map(q.T.map((t, i) => [(t.k0 ?? t.t0) + '/' + t.d, q.v[i]])), D = Float64Array.from(P, ([t, d, r]) => (at.get(t + '/' + d) ?? mu0) - r), mu = D.reduce((a, d) => a + d, 0) / D.length, sd = Math.sqrt(D.reduce((a, d) => a + (d - mu) ** 2, 0) / D.length) || 1; all.push({ x, q, s, D, c: 1 / sd / Math.sqrt(D.length), v: MB.note(s, S0, 'eq'), z: mu / sd * Math.sqrt(D.length) }); await tick(); }
      const R = rng(5), nul = []; for (let k = 0; k < perms; k++) { const f = Int8Array.from(P, () => R() < .5 ? 1 : -1); let b = -9; for (const a of all) { let s = 0; for (let i = 0; i < f.length; i++) s += a.D[i] * f[i]; b = Math.max(b, s * a.c); } nul.push(b); }
      X = all.filter((a) => a.s[0].n >= Math.max(40, S0[0].n * .35) && [1, 2].every((k) => avg(a.s[k]) > Math.max(avg(S0[k]), avg(Sb[k]))) && better(a.v, v0)).map((a) => ({ ...a, luck: nul.filter((z) => z >= a.z).length / perms })).sort((a, b) => b.v - a.v);
    }
    // ---- filtres, avec le trade d'origine puis avec les meilleurs autres trades
    const exit = (x) => { const { g, ...o } = x.x; void g; return { slm: 1, rr: 0, ...o }; }, cand = [], X1 = []; for (const a of X.filter((a) => a.luck <= LUCK)) if (X1.length < 3 && !X1.some((b) => b.x.g === a.x.g)) X1.push(a);
    for (const x of [null, ...X1]) { const q = x ? x.q : p0, r = await filters(q, F, L, S0, perms, tick, opt); count += r.count; for (const s of r.sols) cand.push({ p: q, K: s.K, rules: s.rules, exit: x && exit(x), fx: x?.x.g, v: s.v, luck: Math.max(s.luck, x?.luck || 0) }); } for (const x of X.slice(0, 6)) cand.push({ p: x.q, K: null, rules: [], exit: exit(x), fx: x.x.g, v: x.v, luck: x.luck });
    // seulement quelques solutions différentes ont le droit d'être vérifiées sur la partie jamais vue
    const fam = (x) => (x.fx || '') + '/' + [...new Set(x.rules.map((r) => r.g))].sort().join(), pick = (A, n) => { const o = [], f = new Set(); for (const x of A.sort((a, b) => b.v - a.v)) { if (o.length >= n) break; if (f.has(fam(x))) continue; f.add(fam(x)); o.push(x); } return o; };
    const out = (x) => { const s = L.map((l) => seg(x.p, x.K, l)), hold = s[3].n >= 10 && s[3].net > 0 && avg(s[3]) > avg(S0[3]); return { rules: x.rules, exit: x.exit, s, luck: x.luck, v: x.v, hold, level: MB.level(s), ok: hold && x.luck <= LUCK }; };
    const good = pick(cand.filter((x) => x.luck <= LUCK), tell).map(out), bad = pick(cand.filter((x) => x.luck > LUCK), 3).map(out);
    return { n: p0.n, base: S0, count, edge, sols: good.filter((x) => x.ok), no: [...good.filter((x) => !x.ok), ...bad].slice(0, 4) };
  };

  // ---- idées choisies à la main : les filtres rangés par sujet, puis les changements de SL, de TP, de gestion et d'entrée
  const TOPIC = [['Heure et session', 'hS'], ['Jour', 'j'], ['Trades par jour', 'nl'], ['Sens', 's'], ['Tendance', 'tpmywo'], ['Volatilité et distance', 'vbqed'], ['RSI', 'r'], ['Niveaux et liquidité', 'xAz'], ['Bougies', 'cf']];
  MB.ideaMenu = (rules, strat, own) => {
    const E = (t, L) => [t, L.map((e) => { const x = { rules: [], exit: { slm: 1, rr: 0, ...e } }; return { txt: MB.ideaText(x).join(', '), x }; })], o = TOPIC.map(([t, g]) => [t, rules.filter((r) => g.includes(r.g)).map((r) => ({ txt: r.txt, x: { rules: [r], exit: null } }))]);
    o.push(E('SL et TP', [.5, .75, 1.5, 2].map((slm) => ({ slm })).concat(own ? [] : [1, 1.5, 2, 3, 4].map((rr) => ({ rr }))))); if (!own) o.push(E('Pendant le trade', [{ be: 1 }, { be: 1.5 }, { trail: 1 }, { trail: 1.5 }, { trail: 2 }, { pt: 1 }, { pt: 1.5 }, { pt: 1, be: 1 }, ...(strat ? [{ eod: 1 }] : [])])); if (strat && !own) o.push(E('Entrée', [{ pull: .25 }, { pull: .5 }, { pull: 1 }, { conf: 1 }])); return o.filter((g) => g[1].length);
  };

  // ---- écrire les règles dans le code Pine
  MB.ideaPine = (rules, pre) => { const D = [], seen = new Set(), put = (k) => { if (seen.has(k)) return; for (const z of NEED[k] || []) put(z); seen.add(k); D.push(...DEF[k]); }, x = (s) => s.replace(/@/g, pre); for (const r of rules) for (const k of r.need) put(k); return { defs: D.map(x), l: rules.map((r) => `(${x(r.l)})`).join(' and '), s: rules.map((r) => `(${x(r.s)})`).join(' and ') }; };
  const exitText = (e) => [[e.slm !== 1 ? `SL × ${fr(e.slm)}` : '', e.rr ? `TP à RR 1:${fr(e.rr)}` : ''].filter(Boolean).join(', '), e.be ? `SL remis à l’entrée quand le trade a fait +${fr(e.be)}R` : '', e.trail ? `trailing stop à ${fr(e.trail)}R` : '', e.pt ? `TP partiel : la moitié à +${fr(e.pt)}R` : '', e.bars ? `fermer le trade après ${e.bars} bougies` : '', e.eod ? 'fermer les trades à 16h (New York)' : '', e.pull ? `entrer sur un repli de ${fr(e.pull)} ATR, ${WAIT} bougies d’attente au plus` : '', e.conf ? 'entrer seulement si la bougie suivante confirme (elle ferme dans le même sens)' : ''].filter(Boolean);
  MB.ideaText = (x) => [...(x.exit ? exitText(x.exit) : []), ...x.rules.map((r) => r.txt)];
  const prefix = (m) => { let k = 1; while (new RegExp(`\\bmz${k}_`).test(m)) k++; return `mz${k}_`; }, head = (x) => `// ---- ajouté par MezLab : ${MB.ideaText(x).join(' ; ')}`;
  // strategy() : chaque entrée du code passe derrière le filtre, et ses sorties prennent les nouvelles règles. Le reste ne change pas
  MB.ideaStrat = (src, x) => {
    const { mask, close, split } = MB.pineTools, m = mask(src), no = (t) => ({ err: `Je n’arrive pas à écrire cette solution dans ton code : ${t}` }), dc = /(^|\n)[ \t]*strategy\s*\(/.exec(m); if (!dc) return no('je ne trouve pas la ligne strategy().');
    const pre = prefix(m), P = MB.ideaPine(x.rules, pre), X = x.exit || {}, late = X.conf, E = [], defs = [...P.defs], tail = [], badE = 'ses entrées sont écrites d’une façon que je ne sais pas modifier.', badX = 'ses sorties sont écrites d’une façon que je ne sais pas modifier.';
    // tous les appels strategy.entry ou strategy.exit : place, arguments, retrait de la ligne, et s'ils sont seuls sur leur ligne
    const calls = (w) => { const re = new RegExp(`strategy\\s*\\.\\s*${w}\\s*\\(`, 'g'), O = []; let r; while ((r = re.exec(m))) { const o = r.index + r[0].length - 1, z = close(m, o); if (z < 0) return null; const a = m.lastIndexOf('\n', r.index) + 1; let e = m.indexOf('\n', z); if (e < 0) e = m.length; const A = split(m, o + 1, z).map(([a, b]) => { const q = /^\s*([a-z_]+)\s*=(?!=)/.exec(m.slice(a, b)); return { a, b, n: q?.[1], v: src.slice(a + (q ? q[0].length : 0), b).trim() }; }), P = A.filter((q) => !q.n), ind = /^[ \t]*/.exec(src.slice(a, e))[0]; O.push({ i: r.index, z, a, e, A, ind, tab: ind.includes('\t') ? '\t' : '    ', solo: !m.slice(a, r.index).trim() && !m.slice(z + 1, e).trim(), g: (n) => A.find((y) => y.n === n), pos: (k) => P[k]?.v, txt: src.slice(r.index, z + 1) }); } return O; };
    const En = calls('entry'), Ex = calls('exit'); if (!En || !Ex) return no(badE); for (const q of En) { q.dx = q.g('direction')?.v || q.pos(1); q.id = q.g('id')?.v || q.pos(0); q.side = /^strategy\s*\.\s*long$/.test(q.dx || '') ? 1 : /^strategy\s*\.\s*short$/.test(q.dx || '') ? -1 : 0; }
    if (x.rules.length || X.pull || late) {
      if (/strategy\s*\.\s*order\s*\(/.test(m)) return no('il utilise strategy.order.'); if (!En.length || En.some((q) => !q.solo || !q.dx)) return no(badE); if (x.rules.length) defs.push(`${pre}achat = ${P.l}`, `${pre}vente = ${P.s}`);
      if ((X.pull || late) && En.some((q) => q.g('limit') || q.g('stop') || q.pos(3) || !q.id || !q.side)) return no('ses entrées ne sont pas de simples entrées au marché.');
      En.forEach((q, k) => {
        const c = q.side > 0 ? pre + 'achat' : q.side < 0 ? pre + 'vente' : `((${q.dx}) == strategy.long ? ${pre}achat : ${pre}vente)`, wrap = x.rules.length, i2 = q.ind + (wrap ? q.tab : ''); if (wrap) E.push([q.a, q.a, `${q.ind}if ${c}\n`]);
        if (late) { defs.push(`var int ${pre}a${k} = na`); E.push([q.a, q.e, `${i2}${pre}a${k} := bar_index`]); return; }
        if (X.pull) { E.push([q.a, q.a, `${i2}${pre}b := bar_index\n`]); E.push([q.z, q.z, `, limit = close ${q.side > 0 ? '-' : '+'} ${f2(X.pull)} * ${pre}atr14`]); }
        if (wrap) for (let p = q.a; p < q.e; p = (m.indexOf('\n', p) + 1) || q.e) E.push([p, p, q.tab]);
      });
      if (X.pull) { defs.push(`${pre}atr14 = ta.atr(14)`, `var int ${pre}b = na`); tail.push('// le repli n’est pas venu : l’ordre est annulé', `if strategy.position_size == 0 and bar_index - ${pre}b >= ${WAIT}`, '    strategy.cancel_all()'); }
    }
    if (x.exit) {
      const { slm = 1, rr = 0, be = 0, trail = 0, pt = 0 } = X, k = f2(slm), w = f2(slm * rr), px = pre + 'prix', keepIt = be || late || trail; if (!Ex.length) return no(badX); defs.push(`${px} = strategy.position_size == 0 ? close : strategy.position_avg_price`);
      for (const [y, q] of Ex.entries()) {
        const S = q.g('stop'), T = q.g('limit'), Lo = q.g('loss'), Pr = q.g('profit'), change = slm !== 1 || rr; if (q.A.some((z) => /^trail_/.test(z.n || '')) || (!S && !Lo)) return no(badX);
        const st = S && (slm === 1 ? S.v : `${px} - (${px} - (${S.v})) * ${k}`), tp = S && (rr ? `${px} + (${px} - (${S.v})) * ${w}` : T?.v);
        if (pt) { // la moitié sort au premier objectif, avec le même SL ; l'ordre du code garde le reste
          const from = q.g('from_entry')?.v || q.pos(1), id = q.g('id')?.v || q.pos(0); if (!S || !q.solo || !id || !from || Ex.some((z) => z.g('qty') || z.g('qty_percent')) || Ex.filter((z) => (z.g('from_entry')?.v || z.pos(1)) === from).length > 1) return no('il a déjà ses propres TP partiels, ou une sortie que je ne sais pas couper en deux.');
          E.push([q.a, q.a, `${q.ind}if strategy.position_size == 0\n${q.ind}${q.tab}strategy.exit(${id} + " 1", ${from}, qty_percent = 50, stop = ${st}, limit = ${px} + (${px} - (${st})) * ${f2(pt)})\n`]);
        }
        if (keepIt) { // le SL et le TP du signal sont gardés en mémoire
          const from = q.g('from_entry')?.v || q.pos(1), id = q.g('id')?.v || q.pos(0), n = En.findIndex((z) => z.id === from); if (!S || !q.solo || !id || n < 0 || !En[n].side) return no(badX); const s = `${pre}s${y}`, t = `${pre}t${y}`, up = En[n].side > 0, hold = `strategy.position_size == 0 ? `; defs.push(`var float ${s} = na`, `var float ${t} = na`);
          const save = `${q.ind}${s} := ${hold}${st} : ${s}\n${q.ind}${t} := ${hold}${tp ?? 'na'} : ${t}`, rest = q.A.filter((z) => !['stop', 'limit'].includes(z.n)).map((z) => src.slice(z.a, z.b).trim()).join(', ');
          if (late) { E.push([q.a, q.e, save]); tail.push(`if strategy.position_size == 0 and ${pre}a${n} == bar_index - 1 and close ${up ? '>' : '<'} open and close ${up ? '>' : '<'} ${s}${tp ? ` and close ${up ? '<' : '>'} ${t}` : ''}`, `    ${En[n].txt.replace(/\s*\n\s*/g, ' ')}`, `    strategy.exit(${rest}, stop = ${s}${tp ? `, limit = ${t}` : ''})`); continue; }
          E.push([q.a, q.a, save + '\n']); if (!tail.some((z) => z.includes(`${pre}best :=`))) { defs.push(`var float ${pre}best = 0.0`); tail.push('// SL qui suit le trade', `${pre}best := strategy.position_size == 0 ? 0.0 : math.max(${pre}best, strategy.position_size > 0 ? high - strategy.position_avg_price : strategy.position_avg_price - low)`); }
          if (be) tail.push(`if strategy.position_size ${up ? '>' : '<'} 0 and ${pre}best >= ${f2(be)} * math.abs(strategy.position_avg_price - ${s})`, `    strategy.exit(${rest}, stop = strategy.position_avg_price${tp ? `, limit = ${t}` : ''})`);
          if (trail) { const r = `${f2(trail)} * math.abs(strategy.position_avg_price - ${s})`; tail.push(`if strategy.position_size ${up ? '>' : '<'} 0 and ${pre}best >= ${r}`, `    strategy.exit(${rest}, stop = math.${up ? 'max' : 'min'}(${s}, strategy.position_avg_price ${up ? '+' : '-'} (${pre}best - ${r}))${tp ? `, limit = ${t}` : ''})`); }
        }
        if (!change || late) continue; const put = (o, t, d) => { if (o) E.push([o.a, o.b, ` ${t}`]); else if (d) E.push([q.z, q.z, `, ${t}`]); };
        if (S) { put(S, `stop = ${st}`); if (rr) put(T, `limit = ${tp}`, true); } else { put(Lo, `loss = (${Lo.v}) * ${k}`); if (rr) put(Pr, `profit = (${Lo.v}) * ${w}`, true); }
      }
      if (X.bars) { defs.push(`var int ${pre}n = 0`); tail.push('// durée maximum', `${pre}n := strategy.position_size == 0 ? 0 : ${pre}n + 1`, `if ${pre}n >= ${X.bars}`, '    strategy.close_all()'); } if (X.eod) tail.push('// fermeture à 16h, New York', `if strategy.position_size != 0 and hour(time_close, ${NYZ}) == 16`, '    strategy.close_all()');
    }
    let e = m.indexOf('\n', close(m, dc.index + dc[0].length - 1)); if (e < 0) e = m.length; E.push([e, e, ['', head(x), ...defs, '// ---- fin de l’ajout'].join('\n')]);
    let out = src; E.map((q, i) => [...q, i]).sort((a, b) => b[0] - a[0] || b[3] - a[3]).forEach(([a, b, t]) => { out = out.slice(0, a) + t + out.slice(b); }); return { src: tail.length ? out.replace(/\s+$/, '') + '\n' + ['// ---- gestion du trade ajoutée par MezLab', ...tail, '// ---- fin de l’ajout', ''].join('\n') : out };
  };
  // indicateur : le code garde ses signaux ; deux nouveaux signaux filtrés sont ajoutés à la fin et l'app s'en sert. now = l'entrée se fait à l'ouverture de la bougie du signal
  MB.ideaInd = (src, x, cfg, now) => {
    const c = { ...cfg }; if (x.exit) { c.tp0 ??= c.tp; c.tpK0 ??= c.tpK; if (x.exit.slm !== 1) c.slm = +(x.exit.slm * (c.slm || 1)).toPrecision(4); if (x.exit.rr) { c.tp = 'rr'; c.tpK = x.exit.rr; } for (const k of ['be', 'trail', 'pt']) if (x.exit[k]) c.rl = { ...c.rl, [k]: x.exit[k] }; if (c.ex) { c.ex0 = c.ex; c.ex = ''; } } if (!x.rules.length) return { src, cfg: c };
    const pre = prefix(MB.pineTools.mask(src)), P = MB.ideaPine(x.rules, pre), B = MB.pineSignal(src, cfg.buy, 1), S = MB.pineSignal(src, cfg.sell, -1); if (!B || !S) return { err: 'Je n’arrive pas à écrire cette solution dans ton code : je ne retrouve pas le nom du signal.' };
    const ed = ([e, one], n) => one ? [`${pre}${n}0 = ${e}`, `${pre}${n} = ${pre}${n}0 and not ${pre}${n}0[1]`] : [`${pre}${n} = ${e}`], k = now ? '[1]' : '', L = ['', head(x), ...P.defs, `${pre}ok_a = ${P.l}`, `${pre}ok_v = ${P.s}`, ...ed(B, 'a'), ...ed(S, 'v'), `${pre}achat = ${pre}a and ${pre}ok_a${k}`, `${pre}vente = ${pre}v and ${pre}ok_v${k}`, `alertcondition(${pre}achat, "MezLab BUY", "BUY")`, `alertcondition(${pre}vente, "MezLab SELL", "SELL")`, '// ---- fin de l’ajout', ''];
    return { src: src.replace(/\s+$/, '') + '\n' + L.join('\n'), cfg: { ...c, buy: cfg.buy ? `b:${pre}achat` : '', sell: cfg.sell ? `b:${pre}vente` : '' } };
  };
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
