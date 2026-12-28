// Calendrier des news (États-Unis, zone euro, Royaume-Uni) et swap (frais de nuit). Calcul seulement.
(function (g) {
  'use strict';
  const MB = g.MB, ny = (t) => t + MB.nyOffset(t);
  // le vrai marché est-il ouvert à cette minute ? Fermé du vendredi 17:00 au dimanche soir, et de 17:00 à 18:00 pour l'or et les indices (New York). Le Bitcoin ne ferme pas
  MB.openAt = (sym, t) => { const h = MB.MARKETS[sym].day; if (h == null) return true; const L = ny(t), d = new Date(L * 6e4).getUTCDay(), m = ((L % 1440) + 1440) % 1440; return !(d === 6 || (d === 5 && m >= 1020) || (d === 0 && m < h * 60) || (h === 18 && m >= 1020 && m < 1080)); };
  // ---- news. Dates : Réserve fédérale (FOMC) et BLS (NFP, CPI), vérifiées avec le mouvement réel des bougies de 1 minute
  const D = (o) => Object.entries(o).flatMap(([y, s]) => s.split(' ').map((x) => Date.UTC(+y, +x.slice(0, 2) - 1, +x.slice(2)) / 864e5));
  const L = MB.NEWS = {
    FOMC: D({ 2020: '0129 0303 0429 0610 0729 0916 1105 1216', 2021: '0127 0317 0428 0616 0728 0922 1103 1215', 2022: '0126 0316 0504 0615 0727 0921 1102 1214', 2023: '0201 0322 0503 0614 0726 0920 1101 1213', 2024: '0131 0320 0501 0612 0731 0918 1107 1218', 2025: '0129 0319 0507 0618 0730 0917 1029 1210', 2026: '0128 0318 0429 0617 0729 0916 1028 1209', 2027: '0127 0317 0428 0609 0728 0915 1117' }),
    NFP: D({ 2020: '0110 0207 0306 0403 0508 0605 0702 0807 0904 1002 1106 1204', 2021: '0108 0205 0305 0402 0507 0604 0702 0806 0903 1008 1105 1203', 2022: '0107 0204 0304 0401 0506 0603 0708 0805 0902 1007 1104 1202', 2023: '0106 0203 0310 0407 0505 0602 0707 0804 0901 1006 1103 1208', 2024: '0105 0202 0308 0405 0503 0607 0705 0802 0906 1004 1101 1206', 2025: '0110 0207 0307 0404 0502 0606 0703 0801 0905 1120 1216', 2026: '0109 0211 0306 0403 0508 0605 0702 0807 0904 1002 1106 1204', 2027: '0108 0205 0305 0402 0507 0604 0702 0806 0903 1008 1105 1203' }),
    CPI: D({ 2020: '0114 0213 0311 0410 0512 0610 0714 0812 0911 1013 1112 1210', 2021: '0113 0210 0310 0413 0512 0610 0713 0811 0914 1013 1110 1210', 2022: '0112 0210 0310 0412 0511 0610 0713 0810 0913 1013 1110 1213', 2023: '0112 0214 0314 0412 0510 0613 0712 0810 0913 1012 1114 1212', 2024: '0111 0213 0312 0410 0515 0612 0711 0814 0911 1010 1113 1211', 2025: '0115 0212 0312 0410 0513 0611 0715 0812 0911 1024 1218', 2026: '0113 0213 0311 0410 0512 0610 0714 0812 0911 1014 1110 1210', 2027: '0113 0211 0310 0413 0512 0610 0714 0811 0914 1014 1110 1210' }),
    BCE: D({ 2020: '0123 0312 0430 0604 0716 0910 1029 1210', 2021: '0121 0311 0422 0610 0722 0909 1028 1216', 2022: '0203 0310 0414 0609 0721 0908 1027 1215', 2023: '0202 0316 0504 0615 0727 0914 1026 1214', 2024: '0125 0307 0411 0606 0718 0912 1017 1212', 2025: '0130 0306 0417 0605 0724 0911 1030 1218', 2026: '0205 0319 0430 0611 0723 0910 1029 1217', 2027: '0204 0318 0429 0610 0722 0909 1028 1216' }),
    BoE: D({ 2020: '0130 0326 0507 0618 0806 0917 1105 1217', 2021: '0204 0318 0506 0624 0805 0923 1104 1216', 2022: '0203 0317 0505 0616 0804 0922 1103 1215', 2023: '0202 0323 0511 0622 0803 0921 1102 1214', 2024: '0201 0321 0509 0620 0801 0919 1107 1219', 2025: '0206 0320 0508 0619 0807 0918 1106 1218', 2026: '0205 0319 0430 0618 0730 0917 1105 1217', 2027: '0204 0318 0429 0617 0729 0916 1104 1216' })
  };
  // nom, pays, ce que c'est, marchés les plus touchés
  MB.NEWSN = { FOMC: ['FOMC', 'US', 'Taux de la Fed'], NFP: ['NFP', 'US', 'Emploi américain'], CPI: ['CPI', 'US', 'Inflation américaine'], BCE: ['BCE', 'UE', 'Taux de la BCE'], BoE: ['BoE', 'UK', 'Taux de la Banque d’Angleterre'] };
  const SETS = Object.entries(L).map(([k, a]) => [k, new Set(a)]), HOUR = { FOMC: 840, NFP: 510, CPI: 510 }, LON = { BCE: (d) => d < 19194 ? 765 : 795, BoE: (d) => [18389, 18480, 18571].includes(d) ? 420 : 720 }; // BCE : 13:45 puis 14:15 à Paris depuis juillet 2022. BoE : midi à Londres, 7:00 trois fois en 2020
  MB.newsOf = (t) => { const d = Math.floor(ny(t) / 1440), o = []; for (const [k, s] of SETS) if (s.has(d)) o.push(k); return o; }; // news du jour de la minute t (date de New York)
  const EV = SETS.flatMap(([k, s]) => [...s].map((d) => { if (LON[k]) { const u = d * 1440 + LON[k](d); return [u - MB.tzOffset('Europe/London', u), k]; } const x = d * 1440 + (k === 'FOMC' && d === 18324 ? 600 : HOUR[k]); return [x - MB.nyOffset(x + 300), k]; })).sort((a, b) => a[0] - b[0]); // 3 mars 2020 : baisse surprise à 10:00
  MB.newsBetween = (a, b) => EV.filter((e) => e[0] >= a && e[0] <= b);
  MB.newsStats = (T, unit) => { const o = Object.fromEntries([...Object.keys(L), 'autre'].map((k) => [k, { n: 0, r: 0, w: 0 }])); for (const t of T) { if (t.x == null) continue; const k = MB.newsOf(t.t0), v = MB.val(t, unit); for (const q of k.length ? k : ['autre']) { const e = o[q]; e.n++; e.r += v; if (v > 0) e.w++; } } return o; };

  // ---- swap estimé : taux des banques centrales + marge du broker, en % par an
  const at = (s) => s.split(' ').map((x) => { const [d, v] = x.split(':'); return [Date.parse(d + 'T00:00Z') / 6e4, +v]; });
  const RATES = {
    USD: at('2019-01-01:1.55 2020-03-04:1.1 2020-03-16:0.08 2022-03-17:0.33 2022-05-05:0.83 2022-06-16:1.58 2022-07-28:2.33 2022-09-22:3.08 2022-11-03:3.83 2022-12-15:4.33 2023-02-02:4.58 2023-03-23:4.83 2023-05-04:5.08 2023-07-27:5.33 2024-09-19:4.83 2024-11-08:4.58 2024-12-19:4.33 2025-09-18:4.09 2025-10-30:3.87 2025-12-11:3.63 2026-09-17:3.88 2026-12-10:4.13'),
    EUR: at('2019-01-01:-0.5 2022-07-27:0 2022-09-14:0.75 2022-11-02:1.5 2022-12-21:2 2023-02-08:2.5 2023-03-22:3 2023-05-10:3.25 2023-06-21:3.5 2023-08-02:3.75 2023-09-20:4 2024-06-12:3.75 2024-09-18:3.5 2024-10-23:3.25 2024-12-18:3 2025-02-05:2.75 2025-03-12:2.5 2025-04-23:2.25 2025-06-11:2 2026-06-17:2.25 2026-09-16:2.5 2026-12-23:2.75'),
    GBP: at('2019-01-01:0.75 2020-03-11:0.25 2020-03-19:0.1 2021-12-16:0.25 2022-02-03:0.5 2022-03-17:0.75 2022-05-05:1 2022-06-16:1.25 2022-08-04:1.75 2022-09-22:2.25 2022-11-03:3 2022-12-15:3.5 2023-02-02:4 2023-03-23:4.25 2023-05-11:4.5 2023-06-22:5 2023-08-03:5.25 2024-08-01:5 2024-11-07:4.75 2025-02-06:4.5 2025-05-08:4.25 2025-08-07:4 2025-12-18:3.75 2026-11-05:4'),
    JPY: at('2019-01-01:-0.1 2024-03-21:0.08 2024-08-01:0.25 2025-01-27:0.5 2025-12-22:0.75 2026-06-17:1 2026-09-18:1.25 2026-12-21:1.5'),
    CAD: at('2019-01-01:1.75 2020-03-04:1.25 2020-03-16:0.75 2020-03-27:0.25 2022-03-02:0.5 2022-04-13:1 2022-06-01:1.5 2022-07-13:2.5 2022-09-07:3.25 2022-10-26:3.75 2022-12-07:4.25 2023-01-25:4.5 2023-06-07:4.75 2023-07-12:5 2024-06-05:4.75 2024-07-24:4.5 2024-09-04:4.25 2024-10-23:3.75 2024-12-11:3.25 2025-01-29:3 2025-03-12:2.75 2025-09-17:2.5 2025-10-29:2.25 2026-10-28:2.5 2026-12-09:2.75'),
    CHF: at('2019-01-01:-0.75 2022-06-17:-0.25 2022-09-23:0.5 2022-12-16:1 2023-03-24:1.5 2023-06-23:1.75 2024-03-22:1.5 2024-06-21:1.25 2024-09-27:1 2024-12-13:0.5 2025-03-21:0.25 2025-06-20:0')
  };
  const rate = (c, t) => { const R = RATES[c]; if (!R) return 0; let v = R[0][1]; for (const [a, x] of R) { if (a > t) break; v = x; } return v; };
  const MARGE = { XAUUSD: 2.5, US100: 2.5, SP500: 2.5, BTCUSD: 10 };
  // coût d'une nuit simple, en prix (positif = tu paies). mode : 'est' ou [achat, vente]
  MB.swapNight = (sym, d, price, t, mode) => { if (!mode) return 0; if (Array.isArray(mode)) return mode[d > 0 ? 0 : 1] || 0; const fx = sym.length === 6 && !MARGE[sym], b = fx ? rate(sym.slice(0, 3), t) : 0, q = fx ? rate(sym.slice(3), t) : rate('USD', t); return -(d * (b - q) - (fx ? 1 : MARGE[sym])) / 100 * price / 365; };
  // nuits comptées : 17:00 New York ; triple le mercredi (le vendredi pour les indices), chaque jour pour le Bitcoin
  MB.nights = (sym, t0, t1) => { const a = MB.tradeDay(t0), b = MB.tradeDay(t1); if (sym === 'BTCUSD') return b - a; const x3 = sym === 'US100' || sym === 'SP500' ? 5 : 3; let n = 0; for (let i = a; i < b; i++) { const w = (i + 4) % 7; if (w === 0 || w === 6) continue; n += w === x3 ? 3 : 1; } return n; };
  MB.swapOf = (sym, d, price, t0, t1, mode) => { if (!mode) return 0; const n = MB.nights(sym, t0, t1); return n ? n * MB.swapNight(sym, d, price, t0, mode) : 0; };
  // ajoute le swap à des trades déjà calculés sans lui
  MB.addSwap = (T, sym, mode) => !mode ? T : T.map((t) => { if (t.x == null) return t; const k = Math.abs(t.e - t.sl), c = MB.swapOf(sym, t.d, t.e, t.t0, t.t1, mode); return c ? { ...t, r: k > 0 ? t.r - c / k : t.r, pc: t.pc - c / t.e * 100, sw: c } : t; });
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
