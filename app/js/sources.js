// Prix live : d'où vient chaque marché, comment demander ses bougies et lire ses messages. Sources publiques, sans compte ni clé : Binance, Hyperliquid (Trade[XYZ]), Kraken.
// tv = le nom du même marché dans TradingView : ouvert là-bas, il montre la même source. Calcul seulement, l'écran est dans live.js.
(function (g) {
  'use strict';
  const MB = g.MB;
  MB.LIVE = {
    XAUUSD: { src: 'bf', id: 'XAUUSDT', tv: 'BINANCE:XAUUSDT.P', dec: 2 }, BTCUSD: { src: 'bs', id: 'BTCUSDT', tv: 'BINANCE:BTCUSDT', dec: 2 },
    US100: { src: 'hl', id: 'xyz:XYZ100', tv: 'HIP3XYZ:XYZ100USDC.P', dec: 1 }, SP500: { src: 'hl', id: 'xyz:SP500', tv: 'HIP3XYZ:SP500USDC.P', dec: 2 },
    EURUSD: { src: 'kr', id: 'EUR/USD', tv: 'KRAKEN:EURUSD', dec: 5 }, GBPUSD: { src: 'kr', id: 'GBP/USD', tv: 'KRAKEN:GBPUSD', dec: 5 }, USDCAD: { src: 'kr', id: 'USD/CAD', tv: 'KRAKEN:USDCAD', dec: 5 }, USDCHF: { src: 'kr', id: 'USD/CHF', tv: 'KRAKEN:USDCHF', dec: 5 }
  }; // GBPJPY : aucune source gratuite fiable (essayé : Kraken et Hyperliquid, trop peu d'échanges)
  MB.LIVESRC = { bs: { n: 'Binance', ws: 'wss://data-stream.binance.vision/ws', page: 1000 }, bf: { n: 'Binance', ws: 'wss://fstream.binance.com/market/ws', page: 1500 }, hl: { n: 'Hyperliquid', ws: 'wss://api.hyperliquid.xyz/ws', page: 5000 }, kr: { n: 'Kraken', ws: 'wss://ws.kraken.com/v2', page: 720 } };
  const ALL = ['1', '3', '5', '15', '30', '60', '120', '240', 'D'], NAT = { bs: [...ALL, 'W', 'M'], bf: ALL, hl: ALL, kr: ['1', '5', '15', '30', '60', '240', 'D'] }, IV = { 1: '1m', 3: '3m', 5: '5m', 15: '15m', 30: '30m', 60: '1h', 120: '2h', 240: '4h', D: '1d', W: '1w', M: '1M' }, BACK = Object.fromEntries(Object.entries(IV).map(([k, v]) => [v, k]));
  // timeframe à demander : le même s'il existe chez la source, sinon le plus grand qui le divise (45m se fait avec des 15m)
  MB.liveBase = (sym, tf) => { const N = NAT[MB.LIVE[sym].src]; if (N.includes(tf)) return tf; if (MB.big(tf)) return 'D'; return N.filter((k) => /^\d+$/.test(k) && +k < +tf && +tf % +k === 0).pop(); };
  // demande de bougies : end = juste avant cette minute (null = jusqu'à maintenant)
  MB.liveAsk = (sym, base, end, n) => {
    const { src, id } = MB.LIVE[sym], L = Math.min(n || 1e9, MB.LIVESRC[src].page), z = end == null ? '' : `&endTime=${end * 6e4 - 1}`; if (src === 'bs') return ['https://data-api.binance.vision/api/v3/klines?symbol=' + id + '&interval=' + IV[base] + '&limit=' + L + z]; if (src === 'bf') return ['https://fapi.binance.com/fapi/v1/klines?symbol=' + id + '&interval=' + IV[base] + '&limit=' + L + z];
    if (src === 'kr') return end == null ? [`https://api.kraken.com/0/public/OHLC?pair=${id.replace('/', '')}&interval=${MB.tfMin(base)}`] : null; const e = end == null ? Date.now() : end * 6e4 - 1; return ['https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin: id, interval: IV[base], startTime: Math.round(e - L * MB.tfMin(base) * 6e4), endTime: e } }) }];
  };
  MB.liveRead = (sym, j) => { // réponse -> [[minute, o, h, l, c, v]…], dans l'ordre
    const { src } = MB.LIVE[sym]; let R; if (src === 'kr') { if (j?.error?.length) throw new Error(j.error[0]); const k = Object.keys(j.result).find((q) => q !== 'last'); R = j.result[k].map((q) => [q[0] / 60, +q[1], +q[2], +q[3], +q[4], +q[6]]); } else if (!Array.isArray(j)) throw new Error(j?.msg || 'réponse illisible'); else R = src === 'hl' ? j.map((q) => [q.t / 6e4, +q.o, +q.h, +q.l, +q.c, +q.v]) : j.map((q) => [q[0] / 6e4, +q[1], +q[2], +q[3], +q[4], +q[5]]);
    return R.filter((q) => q.every(Number.isFinite) && q[5] > 0).sort((a, b) => a[0] - b[0]); // une minute sans échange n'a pas de bougie, comme dans TradingView
  };
  // abonnement en direct, et lecture d'un message : { sym, base, bar }
  let no = 0; MB.liveSub = (sym, base, on = true) => { const { src, id } = MB.LIVE[sym]; return src === 'hl' ? { method: on ? 'subscribe' : 'unsubscribe', subscription: { type: 'candle', coin: id, interval: IV[base] } } : src === 'kr' ? { method: on ? 'subscribe' : 'unsubscribe', params: { channel: 'ohlc', symbol: [id], interval: MB.tfMin(base) } } : { method: on ? 'SUBSCRIBE' : 'UNSUBSCRIBE', params: [id.toLowerCase() + '@kline_' + IV[base]], id: ++no }; };
  const OF = {}; for (const [s, q] of Object.entries(MB.LIVE)) OF[q.src + q.id] = s; MB.liveMsg = (src, m) => read(src, m).filter((q) => q.base && q.bar.every(Number.isFinite) && q.bar[5] > 0); const read = (src, m) => {
    if (src === 'kr') return m.channel === 'ohlc' && Array.isArray(m.data) ? m.data.map((q) => ({ sym: OF['kr' + q.symbol], base: MB.tfKey(q.interval), bar: [Math.round(Date.parse(q.interval_begin.replace(/\.\d+Z$/, 'Z')) / 6e4), +q.open, +q.high, +q.low, +q.close, +q.volume] })).filter((q) => q.sym).sort((a, b) => a.bar[0] - b.bar[0]) : [];
    if (src === 'hl') { const q = m.channel === 'candle' && m.data; return q && OF['hl' + q.s] ? [{ sym: OF['hl' + q.s], base: BACK[q.i], bar: [q.t / 6e4, +q.o, +q.h, +q.l, +q.c, +q.v] }] : []; } const d = m.data || m, k = d.k; return k && OF[src + (k.s || d.s)] ? [{ sym: OF[src + (k.s || d.s)], base: BACK[k.i], bar: [k.t / 6e4, +k.o, +k.h, +k.l, +k.c, +k.v] }] : [];
  };
  // prix touchés depuis la dernière fois, mèches comprises, même après une coupure. z = ce que la fois d'avant a rendu (q)
  MB.liveSpan = (d, z) => { const n = d.t.length - 1, q = { t: d.t[n], h: d.h[n], l: d.l[n], c: d.c[n] }; if (!z) return { q, lo: q.c, hi: q.c, same: true }; let lo = Math.min(z.c, q.c), hi = Math.max(z.c, q.c); for (let i = MB.find(d.t, z.t); i <= n; i++) { const s = d.t[i] === z.t; if (!s || d.h[i] > z.h) hi = Math.max(hi, d.h[i]); if (!s || d.l[i] < z.l) lo = Math.min(lo, d.l[i]); } return { q, lo, hi, same: lo === hi }; };
  // ---- signaux d'un code : partagé par l'app (alertes.js) et par la page cachée du téléphone (veille.js)
  MB.liveClosed = (d, w, T) => { let n = d.t.length; while (n && d.t[n - 1] + w > T) n--; return n; }; // combien de bougies sont fermées à la minute T
  MB.liveCut = (d, n, sym, tf, wk, max) => { const L = ['t', 'o', 'h', 'l', 'c', 'v'], a = Math.max(0, n - max), w = MB.tfMin(tf); let I = null; if (wk) { I = []; for (let i = a; i < n; i++) if (MB.openAt(sym, d.t[i]) || MB.openAt(sym, d.t[i] + w - 1)) I.push(i); } const o = {}; for (const k of L) o[k] = I ? Float64Array.from(I, (i) => d[k][i]) : d[k].slice(a, n); return o; }; // les dernières bougies, wk : sans le week-end
  const sid = MB.sigId = (e) => [e.t, e.d, e.s || ''].join('|'), num = Number.isFinite;
  // nouveaux signaux de l'alerte a dans g (réponse de « sig ») : nw à annoncer, late trop vieux. z = dernière bougie fermée. Met à jour a.seen et a.t0
  MB.sigNew = (a, g, z, w, T) => { const N = (g.L.find((q) => q.k === a.w)?.at || []).filter((e) => e.t > a.t0 && (g.strat || e.t <= z) && !a.seen.includes(sid(e))); if (N.length) a.seen = [...N.map(sid), ...a.seen].slice(0, 60); a.t0 = Math.max(a.t0, z - 20 * w); const late = N.filter((e) => T - e.t > 3 * w); return { late, nw: N.filter((e) => !late.includes(e)) }; };
  MB.sigText = (e, f) => `${e.s || (e.d > 0 ? 'Achat' : 'Vente')}${num(e.e) ? ' à ' + f(e.e) : ''}${num(e.sl) ? ', SL ' + f(e.sl) : ''}${num(e.tp) ? ', TP ' + f(e.tp) : ''}`;
  MB.liveFmt = (sym, p) => { const s = p.toFixed(MB.LIVE[sym].dec).split('.'); return s[0].replace(/(\d)(?=(\d{3})+$)/g, '$1 ') + (s[1] ? ',' + s[1] : ''); };
  // ---- une suite de bougies qui grandit : la dernière change, une nouvelle arrive, le passé peut s'ajouter devant
  const K = ['t', 'o', 'h', 'l', 'c', 'v'];
  MB.Serie = class {
    constructor(tf, base) { this.tf = tf; this.base = base; this.w = MB.tfMin(base); this.n = 0; this.a = K.map(() => new Float64Array(512)); }
    room(n) { if (this.a[0].length >= n) return; this.a = this.a.map((x) => { const y = new Float64Array(Math.ceil(n * 1.25) + 1024); y.set(x.subarray(0, this.n)); return y; }); }
    get last() { return this.n ? this.a.map((x) => x[this.n - 1]) : null; }
    // rend 'same' (dernière bougie), 'new' (une de plus), 'gap' (il en manque avant), 'old' (une ancienne corrigée) ou null (rien de changé)
    put(b) { const n = this.n, z = n ? this.a[0][n - 1] : -Infinity; if (b[0] > z) { this.room(n + 1); this.a.forEach((x, k) => { x[n] = b[k]; }); this.n++; return n && !MB.big(this.base) && b[0] - z > this.w ? 'gap' : 'new'; } const i = b[0] === z ? n - 1 : MB.find(this.a[0].subarray(0, n), b[0]); if (this.a[0][i] !== b[0]) return null; let ch = false; this.a.forEach((x, k) => { if (x[i] !== b[k]) { x[i] = b[k]; ch = true; } }); return ch ? i === n - 1 ? 'same' : 'old' : null; }
    front(L) { const z = this.n ? this.a[0][0] : Infinity, P = L.filter((b) => b[0] < z); if (!P.length) return 0; const m = P.length; this.a = this.a.map((x, k) => { const y = new Float64Array(this.n + m + 1024); for (let i = 0; i < m; i++) y[i] = P[i][k]; y.set(x.subarray(0, this.n), m); return y; }); this.n += m; return m; }
    merge(L) { // réponse d'une demande : corrige, ajoute à la fin, et remet au milieu ce qui manquait (coupure)
      let r = null; if (this.n) { const T = this.a[0].subarray(0, this.n), z = T[this.n - 1], M = L.filter((b) => b[0] > T[0] && b[0] < z && T[MB.find(T, b[0])] !== b[0]); if (M.length) { const R = [...M]; for (let i = 0; i < this.n; i++) R.push(this.a.map((x) => x[i])); R.sort((a, b) => a[0] - b[0]); this.a = K.map((_, k) => { const y = new Float64Array(R.length + 1024); for (let i = 0; i < R.length; i++) y[i] = R[i][k]; return y; }); this.n = R.length; r = 'new'; } }
      for (const b of L) { const q = this.put(b); if (q === 'new' || q === 'gap') r = 'new'; else r ||= q; } return r; }
    // bougies du timeframe demandé. Les journées de ces sources commencent à minuit UTC, comme dans TradingView
    view() { const o = { step: this.base }; K.forEach((k, i) => { o[k] = this.a[i].subarray(0, this.n); }); if (this.base === this.tf || !this.n) return o; const q = MB.aggregate('BTCUSD', o, this.tf); if (q.t.length > 1 && MB.barStart('BTCUSD', this.tf, o.t[0]) !== o.t[0]) { const r = { step: this.tf }; for (const k of K) r[k] = q[k].subarray(1); return r; } return q; }
  };
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
