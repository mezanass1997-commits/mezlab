// Données : lecture des fichiers compacts, unités de temps, séances. Sert à la page, au worker et aux tests.
(function (g) {
  'use strict';
  const MB = g.MB = g.MB || {};
  // jour = heure (New York) où commence la journée du marché ; null = UTC (Bitcoin)
  MB.MARKETS = {
    US100: { n: 'Nasdaq 100', day: 18, dec: 1, spread: 1.5, type: 'cfd', cur: 'USD', alias: /^(US100|USTEC|NAS100|NASDAQ|NDX|NDQ|NSXUSD|NQ|MNQ|USATECH)/ },
    SP500: { n: 'S&P 500', day: 18, dec: 1, spread: .5, type: 'cfd', cur: 'USD', alias: /^(SP500|SPX|US500|SP ?500|ES(\d?!?|[HMUZ]\d{1,4})$|MES|USA500)/ },
    XAUUSD: { n: 'Gold', day: 18, dec: 2, spread: .3, type: 'cfd', cur: 'USD', alias: /^(XAUUSD|GOLD|GC(\d?!?|[GJMQVZ]\d{1,4})$|MGC)/ },
    BTCUSD: { n: 'Bitcoin', day: null, dec: 1, spread: 10, type: 'crypto', cur: 'USD', alias: /^(BTC|XBT)/ },
    EURUSD: { n: 'Euro / Dollar', day: 17, dec: 5, spread: .0001, type: 'forex', cur: 'USD', alias: /^EURUSD/ },
    GBPUSD: { n: 'Livre / Dollar', day: 17, dec: 5, spread: .00012, type: 'forex', cur: 'USD', alias: /^GBPUSD/ },
    GBPJPY: { n: 'Livre / Yen', day: 17, dec: 3, spread: .02, type: 'forex', cur: 'JPY', alias: /^GBPJPY/ },
    USDCAD: { n: 'Dollar / Dollar canadien', day: 17, dec: 5, spread: .00015, type: 'forex', cur: 'CAD', alias: /^USDCAD/ },
    USDCHF: { n: 'Dollar / Franc suisse', day: 17, dec: 5, spread: .00015, type: 'forex', cur: 'CHF', alias: /^USDCHF/ }
  };
  MB.TFS = [['1', '1m'], ['2', '2m'], ['3', '3m'], ['5', '5m'], ['10', '10m'], ['15', '15m'], ['30', '30m'], ['45', '45m'], ['60', '1h'], ['120', '2h'], ['180', '3h'], ['240', '4h'], ['D', '1J'], ['W', '1 sem.'], ['M', '1 mois']];
  MB.big = (tf) => tf === 'D' || tf === 'W' || tf === 'M'; // jour, semaine, mois : leur durée n'est pas fixe
  MB.tfMin = (tf) => tf === 'D' ? 1440 : tf === 'W' ? 10080 : tf === 'M' ? 43200 : +tf; MB.tfKey = (m) => m === 1440 ? 'D' : m === 10080 ? 'W' : m === 43200 ? 'M' : String(m);
  MB.TFB = MB.TFS.filter((q) => q[0] !== 'W' && q[0] !== 'M'); // timeframes des backtests
  const even = (tf) => +tf <= 60 && 60 % +tf === 0; // 45m, 2h… partent du début de la journée du marché
  MB.symbolOf = (id) => {
    const t = String(id || '').toUpperCase().split(':').pop().replace(/[^A-Z0-9! ]/g, '');
    return Object.keys(MB.MARKETS).find((k) => MB.MARKETS[k].alias.test(t)) || null;
  };
  MB.tfOf = (tf) => {
    const t = String(tf ?? '').toUpperCase().trim();
    if (/^\d+$/.test(t)) return +t >= 1440 ? 'D' : String(+t);
    return { '1D': 'D', D: 'D', '1W': 'W', W: 'W', '1M': 'M', M: 'M', '1H': '60', '4H': '240', '1S': null }[t] ?? null;
  };

  // ---- heure de New York : passage à l'heure d'été (2e dimanche de mars, 1er dimanche de novembre)
  const DST = [];
  for (let y = 2015; y < 2036; y++) {
    const sun = (m, n) => { const d = new Date(Date.UTC(y, m, 1)); return Date.UTC(y, m, 1 + ((7 - d.getUTCDay()) % 7) + 7 * (n - 1)); };
    DST.push([sun(2, 2) / 6e4 + 420, sun(10, 1) / 6e4 + 360]);
  }
  MB.nyOffset = (min) => { // décalage en minutes à ajouter à l'UTC
    const y = new Date(min * 6e4).getUTCFullYear() - 2015, d = DST[y];
    return d && min >= d[0] && min < d[1] ? -240 : -300;
  };

  const tzc = {};
  MB.tzOffset = (tz, min) => {
    if (tz === 'UTC') return 0;
    if (tz === 'America/New_York') return MB.nyOffset(min);
    if (tz === 'Africa/Casablanca' && min >= 29831100) return 0; // le Maroc est revenu à GMT le 20 septembre 2026 ; beaucoup de téléphones et de PC ne le savent pas encore
    const z = tzc[tz] ??= { f: new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }), m: new Map() };
    const k = Math.floor(min / 60); let v = z.m.get(k);
    if (v === undefined) { const o = {}; for (const p of z.f.formatToParts(k * 36e5)) o[p.type] = +p.value; v = Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute) / 6e4 - k * 60; z.m.set(k, v); }
    return v;
  };

  // ---- lecture d'un fichier compact -> { t (minutes UTC), o, h, l, c, v }
  const inflate = async (b64) => {
    if (typeof Buffer !== 'undefined' && typeof process !== 'undefined' && process.versions?.node) return new Uint8Array(process.getBuiltinModule('zlib').inflateRawSync(Buffer.from(b64, 'base64')));
    const s = atob(b64), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  };
  MB.decode = async (j) => {
    const raw = await inflate(j.d), n = j.n, k = j.tick, cols = [];
    let p = 0;
    for (const len of j.len) {
      const a = new Float64Array(n); let q = p;
      for (let i = 0; i < n; i++) { let v = 0, m = 1, b; do { b = raw[q++]; v += (b & 127) * m; m *= 128; } while (b > 127); a[i] = v; }
      if (q !== p + len) throw new Error('fichier de données abîmé');
      cols.push(a); p += len;
    }
    const uz = (v) => v % 2 ? -(v + 1) / 2 : v / 2, inv = Math.round(1 / k), r = (x) => x / inv;
    const t = new Float64Array(n), o = new Float64Array(n), h = new Float64Array(n), l = new Float64Array(n), c = new Float64Array(n), v = cols[5] || null, s = cols[6] || null;
    let tt = j.t0, pc = j.o0;
    for (let i = 0; i < n; i++) {
      if (i) tt += (cols[0][i] + 1) * j.step;
      const oo = pc + uz(cols[1][i]), cc = oo + uz(cols[2][i]);
      t[i] = tt; o[i] = r(oo); c[i] = r(cc); h[i] = r(Math.max(oo, cc) + cols[3][i]); l[i] = r(Math.min(oo, cc) - cols[4][i]); pc = cc;
    }
    if (v && (j.vk ?? 100) !== 1) for (let i = 0; i < n; i++) v[i] /= j.vk ?? 100;
    if (s) for (let i = 0; i < n; i++) s[i] = r(s[i]); // spread moyen de la bougie
    return { t, o, h, l, c, v, s, step: j.step };
  };
  MB.join = (parts) => {
    if (parts.length === 1) return parts[0];
    const n = parts.reduce((a, p) => a + p.t.length, 0), out = { step: parts[0].step };
    for (const k of ['t', 'o', 'h', 'l', 'c', 'v', 's']) {
      if (!parts[0][k]) { out[k] = null; continue; }
      const a = out[k] = new Float64Array(n); let q = 0;
      for (const p of parts) { a.set(p[k], q); q += p.t.length; }
    }
    return out;
  };
  MB.find = (t, x) => { let a = 0, b = t.length; while (a < b) { const m = (a + b) >> 1; if (t[m] < x) a = m + 1; else b = m; } return a; }; // premier indice avec t >= x
  MB.slice = (s, from, to) => {
    const a = from == null ? 0 : MB.find(s.t, from), b = to == null ? s.t.length : MB.find(s.t, to), out = { step: s.step };
    for (const k of ['t', 'o', 'h', 'l', 'c', 'v', 's']) out[k] = s[k] ? s[k].subarray(a, b) : null;
    return out;
  };
  // ---- début de la bougie (minutes UTC) qui contient la minute m
  MB.barStart = (sym, tf, m) => {
    if (even(tf)) return Math.floor(m / +tf) * +tf;
    const day = MB.MARKETS[sym].day;
    const off = day == null ? 0 : MB.nyOffset(m), base = day == null ? 0 : day * 60;
    const loc = m + off - base, d0 = Math.floor(loc / 1440) * 1440;
    if (tf !== 'D' && tf !== 'W' && tf !== 'M') return d0 + Math.floor((loc - d0) / +tf) * +tf + base - off;
    // la journée porte le nom du jour où elle se termine (la séance du dimanche soir = lundi)
    let start = d0;
    const name = day == null ? d0 : d0 + 1440;
    if (tf === 'W') { const w = (Math.floor(name / 1440) + 3) % 7; start = d0 - w * 1440; }
    if (tf === 'M') { const D = new Date(name * 6e4); start = d0 - (D.getUTCDate() - 1) * 1440; }
    return start + base - MB.nyOffset(start + base + 300) * (day == null ? 0 : 1);
  };
  MB.aggregate = (sym, s, tf) => {
    if (String(s.step) === String(tf)) return s;
    const n = s.t.length, T = [], O = [], H = [], L = [], C = [], V = s.v ? [] : null;
    const simple = even(tf), w = +tf;
    let k = NaN, j = -1, end = -Infinity;
    for (let i = 0; i < n; i++) {
      const m = s.t[i];
      let b;
      if (simple) b = Math.floor(m / w) * w;
      else if (m < end) b = k;
      else { b = MB.barStart(sym, tf, m); end = tf === 'D' || tf === 'W' || tf === 'M' ? Math.min(m + 60 - (m % 60), b + 1e9) : b + w; if (tf !== 'D' && tf !== 'W' && tf !== 'M' && MB.barStart(sym, tf, b + w - 1) !== b) end = m + 60 - (m % 60); }
      if (b !== k) { k = b; j++; T.push(b); O.push(s.o[i]); H.push(s.h[i]); L.push(s.l[i]); C.push(s.c[i]); if (V) V.push(s.v[i]); }
      else { if (s.h[i] > H[j]) H[j] = s.h[i]; if (s.l[i] < L[j]) L[j] = s.l[i]; C[j] = s.c[i]; if (V) V[j] += s.v[i]; }
    }
    const f = (a) => a && Float64Array.from(a);
    return { t: f(T), o: f(O), h: f(H), l: f(L), c: f(C), v: f(V), step: tf };
  };
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
