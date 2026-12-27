// Analyse : règles, journée de trading, calendrier, heures, sessions, Monte Carlo, challenge, comparaison. Calcul seulement.
(function (g) {
  'use strict';
  const MB = g.MB;
  const ny = (t) => t + MB.nyOffset(t);
  MB.tradeDay = (t) => Math.floor((ny(t) + 420) / 1440); // journée de 17:00 à 17:00, New York
  const dateKey = (t) => new Date(ny(t) * 6e4).toISOString().slice(0, 10);
  MB.dateKey = dateKey;
  // jour de marché : de 17h à 17h, New York, comme la bougie du jour. Le dimanche soir, quand le marché rouvre, compte donc dans lundi. Le Bitcoin ne ferme jamais : jour normal
  MB.dayKey = (t, sym) => sym === 'BTCUSD' ? dateKey(t) : new Date(MB.tradeDay(t) * 864e5).toISOString().slice(0, 10);
  MB.val = (t, unit) => unit === 'R' ? (Number.isFinite(t.r) ? t.r : 0) : t.pc;

  // ---- règles ajoutées par l'utilisateur (rien par défaut)
  MB.RULES = {
    slDay: ['Max de SL par jour', 'ex. 2', 'SL'], trDay: ['Max de trades par jour', 'ex. 3', 'trades'], lossDay: ['Perte max par jour', 'ex. 3', '%'], gainDay: ['Gain du jour atteint, j’arrête', 'ex. 4', 'R'],
    hours: ['Heures autorisées (New York)', 'ex. 09:30 à 12:00', ''], days: ['Jours autorisés', 'ex. lun, mar, mer', ''], pause: ['Pause après un SL', 'ex. 30', 'minutes'], one: ['Un seul trade ouvert à la fois', '', ''],
    be: ['Break-even auto à', 'ex. 1', 'R'], pt: ['TP partiel : fermer la moitié à', 'ex. 1', 'R'], trail: ['Trailing stop, distance', 'ex. 1', 'R'], news: ['Pas de trade les jours de news', 'ex. FOMC, NFP, CPI', ''], fri: ['Fermer avant le week-end, vendredi à', 'ex. 16:00', 'NY'], target: ['Objectif du challenge', 'ex. 8', '%'], total: ['Perte totale max', 'ex. 10', '%']
  };
  const N = (v) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) && x > 0 ? x : null; };
  const hm = (s) => { const m = /(\d{1,2})\s*[:h]\s*(\d{2})?/.exec(s); return m && +m[1] < 25 ? +m[1] * 60 + +(m[2] || 0) : null; };
  const DAYS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
  // valeur lue : null = pas encore remplie ou mal écrite
  MB.ruleVal = (r) => {
    if (r.k === 'one') return true;
    if (r.k === 'hours') { const p = String(r.v || '').split(/\s*(?:à|a|-|–|jusqu)\s*/).map(hm).filter((x) => x != null); return p.length === 2 && p[0] !== p[1] ? p : null; }
    if (r.k === 'days') { const s = String(r.v || '').toLowerCase(), m = /(dim|lun|mar|mer|jeu|ven|sam)\w*\s*(?:à|a|-|–)\s*(dim|lun|mar|mer|jeu|ven|sam)/.exec(s); if (m) { const a = DAYS.indexOf(m[1]), b = DAYS.indexOf(m[2]), o = []; for (let i = a; ; i = (i + 1) % 7) { o.push(i); if (i === b) break; } return o; } const o = DAYS.map((d, i) => s.includes(d) ? i : -1).filter((i) => i >= 0); return o.length ? o : null; }
    if (r.k === 'news') { const s = String(r.v || '').toUpperCase(), o = ['FOMC', 'NFP', 'CPI', 'BCE', 'BoE'].filter((k) => s.includes(k.toUpperCase())); return o.length ? o : null; }
    if (r.k === 'fri') return hm(String(r.v || ''));
    return N(r.v);
  };
  MB.activeRules = (L) => { const o = {}; for (const r of L || []) if (r.on && r.k !== 'text') { const v = MB.ruleVal(r); if (v != null) o[r.k] = v; } return o; };
  // quelles règles interdisent un nouveau trade à la minute t ? done = trades fermés, open = trades ouverts, risk en % du compte
  MB.broken = (A, t, done, open, risk) => {
    const out = [], L = ny(t), m = ((L % 1440) + 1440) % 1440, day = MB.tradeDay(t), D = new Date(L * 6e4).getUTCDay();
    if (A.hours) { const [a, b] = A.hours; if (!(a < b ? m >= a && m < b : m >= a || m < b)) out.push('hours'); }
    if (A.days && !A.days.includes(D)) out.push('days');
    if (A.one && open.length) out.push('one');
    if (A.news && MB.newsOf(t).some((k) => A.news.includes(k))) out.push('news');
    let sl = 0, n = 0, r = 0, last = -Infinity, all = 0;
    if (A.slDay || A.trDay || A.lossDay || A.gainDay || A.pause || A.total || A.target) {
      for (let i = done.length - 1; i >= 0; i--) { const q = done[i]; if (!A.total && !A.target && MB.tradeDay(q.t1) < day && MB.tradeDay(q.t0) < day) break; all += q.r || 0; if (MB.tradeDay(q.t0) === day) n++; if (MB.tradeDay(q.t1) === day) { r += q.r || 0; if (q.r < 0) { sl++; last = Math.max(last, q.t1); } } }
      for (const q of open) if (MB.tradeDay(q.t0) === day) n++;
      if (A.slDay && sl >= A.slDay) out.push('slDay'); if (A.trDay && n >= A.trDay) out.push('trDay'); if (A.lossDay && -r * risk >= A.lossDay - 1e-9) out.push('lossDay'); if (A.gainDay && r >= A.gainDay - 1e-9) out.push('gainDay');
      if (A.pause && t - last < A.pause) out.push('pause'); if (A.total && -all * risk >= A.total - 1e-9) out.push('total'); if (A.target && all * risk >= A.target - 1e-9) out.push('target');
    }
    return out;
  };
  // minute UTC du prochain vendredi à l'heure donnée (New York), à partir de t
  MB.nextFriday = (t, min) => { const L = ny(t), d = Math.floor(L / 1440), w = (d + 4) % 7; let f = d + ((5 - w + 7) % 7), x = f * 1440 + min; if (x <= L) { f += 7; x = f * 1440 + min; } return x - MB.nyOffset(x + 300); };

  // ---- regroupements
  const group = (T, unit, key) => { const o = new Map(); for (const t of T) { if (t.x == null) continue; const k = key(t), q = o.get(k) || { r: 0, n: 0, w: 0 }; const v = MB.val(t, unit); q.r += v; q.n++; if (v > 0) q.w++; o.set(k, q); } return o; };
  MB.byDay = (T, u, sym) => group(T, u, (t) => MB.dayKey(t.t1, t.sym || sym));
  MB.byHour = (T, u) => group(T, u, (t) => Math.floor((((ny(t.t0) % 1440) + 1440) % 1440) / 60));
  MB.byDow = (T, u) => group(T, u, (t) => new Date(ny(t.t0) * 6e4).getUTCDay());
  MB.bySession = (T, u) => group(T, u, (t) => { const h = (((ny(t.t0) % 1440) + 1440) % 1440) / 60; return h >= 18 || h < 2 ? 'Asie' : h < 8 ? 'Londres' : 'New York'; });
  MB.streaks = (T, u) => { const w = [], l = []; let c = 0, s = null; for (const t of T) { if (t.x == null || (t.how === 'BE' && Math.abs(MB.val(t, u)) < .05)) continue; const k = MB.val(t, u) > 0; if (k === s) c++; else { if (s !== null) (s ? w : l).push(c); s = k; c = 1; } } if (s !== null) (s ? w : l).push(c); return { w, l }; };

  // ---- Monte Carlo : on retire les trades au hasard, avec remise
  const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  MB.monteCarlo = (rs, sims = 1000, seed = 7) => {
    const n = rs.length, R = rng(seed), K = Math.min(n, 120), at = Array.from({ length: K + 1 }, (_, i) => Math.round(i * n / K)), P = at.map(() => new Float64Array(sims)), dd = new Float64Array(sims); let pos = 0;
    for (let s = 0; s < sims; s++) { let e = 0, p = 0, d = 0, k = 1; for (let i = 1; i <= n; i++) { e += rs[(R() * n) | 0]; if (e > p) p = e; if (p - e > d) d = p - e; if (i === at[k]) P[k++][s] = e; } dd[s] = d; if (e > 0) pos++; }
    const q = (a, z) => a[Math.min(sims - 1, Math.floor(z * sims))]; for (const a of P) a.sort(); dd.sort();
    return { n, at, lo: P.map((a) => q(a, .05)), mid: P.map((a) => q(a, .5)), hi: P.map((a) => q(a, .95)), ddMid: q(dd, .5), ddHard: q(dd, .95), pos: pos / sims * 100 };
  };
  // ---- challenge prop firm : un départ chaque semaine de l'historique
  MB.challenge = (T, { target, day, total, risk }) => {
    const L = T.filter((t) => t.x != null && Number.isFinite(t.r)).sort((a, b) => a.t1 - b.t1); let ok = 0, ko = 0, open = 0; const days = [], why = { day: 0, total: 0 }; if (!L.length) return null;
    const S0 = L.map((t) => t.t0);
    for (let s = L[0].t0; s < L.at(-1).t0; s += 10080) {
      let e = 0, d = null, dr = 0, res = null;
      for (let i = 0; i < L.length; i++) { const t = L[i]; if (S0[i] < s) continue; const k = MB.tradeDay(t.t1); if (k !== d) { d = k; dr = 0; } const x = t.r * risk; e += x; dr += x; if (e <= -total + 1e-9) { res = 'total'; break; } if (dr <= -day + 1e-9) { res = 'day'; break; } if (e >= target - 1e-9) { res = 'ok'; days.push((t.t1 - s) / 1440); break; } }
      if (res === 'ok') ok++; else if (res) { ko++; why[res]++; } else open++;
    }
    days.sort((a, b) => a - b); const n = ok + ko;
    return { starts: n + open, pass: n ? ok / n * 100 : NaN, open, days: days.length ? days[days.length >> 1] : NaN, why };
  };
  // ---- ensemble : les trades de plusieurs stratégies dans un seul compte, dans l'ordre des entrées, sur la période commune
  // w = risque de la stratégie par rapport au risque de l'app ; r0 garde le résultat d'origine
  MB.mixList = (items) => {
    const from = Math.max(...items.map((m) => m.from)), to = Math.min(...items.map((m) => m.to)), list = [];
    items.forEach((m, k) => { for (const t of m.trades) if (t.x != null && Number.isFinite(t.r) && t.t0 >= from && t.t0 < to) list.push({ ...t, k, sym: m.sym, tf: m.tf, nm: m.name, r0: t.r, r: t.r * (m.w ?? 1) }); });
    return { from, to, list: list.sort((a, b) => a.t0 - b.t0 || a.k - b.k) };
  };
  // o.tr : max de trades par jour ; o.sl : arrêt après N pertes de suite dans la journée ; o.loss : perte max du jour en %. Au moment d'une entrée, seuls les trades déjà fermés comptent
  MB.mixRun = (list, o, risk = 1) => {
    const trades = [], skip = [], why = { tr: 0, sl: 0, loss: 0 }; let open = [], cd = null, run = 0, sum = 0, stop = '', ed = null, n = 0, both = 0; const turn = (d) => { if (d !== cd) { cd = d; run = 0; sum = 0; stop = ''; } };
    for (const t of list) {
      const d = MB.tradeDay(t.t0), done = open.filter((q) => q.t1 <= t.t0).sort((a, b) => a.t1 - b.t1); if (done.length) open = open.filter((q) => q.t1 > t.t0);
      for (const q of done) { turn(MB.tradeDay(q.t1)); sum += q.r; if (!(q.how === 'BE' && Math.abs(q.r0 ?? q.r) < .05)) run = q.r < 0 ? run + 1 : 0; if (!stop && o.sl && run >= o.sl) stop = 'sl'; if (!stop && o.loss && -sum * risk >= o.loss - 1e-9) stop = 'loss'; }
      turn(d); if (d !== ed) { ed = d; n = 0; } const no = stop || (o.tr && n >= o.tr ? 'tr' : ''); if (no) { why[no]++; skip.push(t); continue; }
      if (open.some((q) => q.k !== t.k)) both++; n++; trades.push(t); open.push(t);
    }
    return { trades, skip, why, both };
  };
  // ---- ancien / récent : la même stratégie sur deux parties de la période
  MB.split = (T, cut) => [T.filter((t) => t.t0 < cut), T.filter((t) => t.t0 >= cut)].map((x) => MB.stats(x));
  // ---- « En bref » : perdante, fragile, bonne ou trop peu de trades. leaks : ce qui perd sur l'ancien ET sur le récent, pas un hasard d'une seule période
  MB.verdict = (trades, from, to) => {
    const T = trades.filter((t) => t.x != null), s = MB.stats(T), u = s.unit, cut = from + (to - from) * .7, A = T.filter((t) => t.t0 < cut), Z = T.filter((t) => t.t0 >= cut), o = MB.stats(A), r = MB.stats(Z), leaks = [];
    const why = r.n && r.net <= 0 ? 'old' : o.n && o.net <= 0 ? 'new' : s.dd >= s.net ? 'dd' : '', k = s.n < 30 ? 'few' : s.net <= 0 ? 'bad' : why ? 'weak' : 'good';
    // de chaque côté, la perte par trade doit faire au moins 30 % de sa moyenne : une perte presque nulle ne compte pas
    if (k !== 'few') for (const [g, f] of [['h', MB.byHour], ['j', MB.byDow]]) { const a = f(A, u), z = f(Z, u), lose = (x, e) => x && x.r / x.n <= .3 * e.r / e.n; for (const [q, e] of f(T, u)) if (e.n >= 30 && e.r < -.15 * s.dd && lose(a.get(q), e) && lose(z.get(q), e)) leaks.push({ g, q, r: e.r, n: e.n }); }
    return { k, why, s, o, r, cut, leaks: leaks.sort((a, b) => a.r - b.r).slice(0, 2) };
  };
  // ---- suivi d'une solution : ce qu'elle fait sur les données arrivées après l'avoir prise (seen), par rapport à avant
  MB.follow = (trades, seen, to) => {
    const T = trades.filter((t) => t.x != null), [a, b] = MB.split(T, seen), was = a.n ? a.net / a.n : 0, now = b.n ? b.net / b.n : 0;
    return { n: b.n, net: b.net, unit: MB.stats(T).unit, was, now, k: to - seen < 1440 || (!b.n && to - seen < 20160) ? 'wait' : b.n < 20 ? 'few' : b.net <= 0 ? 'bad' : now < Math.max(was * .5, .02) ? 'down' : 'good' };
  };
  MB.combine = (A, B) => MB.stats([...A, ...B].filter((t) => t.x != null).sort((a, b) => a.t1 - b.t1));
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
