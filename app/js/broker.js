// Compte du replay : ordres market, limit, stop, SL, TP, break-even. Calcul seulement.
(function (g) {
  'use strict';
  const MB = g.MB;
  class Broker {
    constructor(s) { Object.assign(this, { bal: 10000, start: 10000, risk: 1, spread: 0, id: 1, orders: [], pos: [], trades: [], undo: [] }, s); }
    json() { const { bal, start, risk, spread, id, orders, pos, trades } = this; return { bal, start, risk, spread, id, orders, pos, trades }; }
    save(t) { this.undo.push([t, JSON.stringify(this.json())]); if (this.undo.length > 300) this.undo.shift(); } // avant chaque changement
    rewind(t) { let x = null; while (this.undo.length && this.undo.at(-1)[0] > t) x = this.undo.pop(); if (x) Object.assign(this, JSON.parse(x[1])); return !!x; }
    check(o) { // message d'erreur ou null. px = dernier prix (bid)
      const ask = o.px + this.spread, e = o.type === 'market' ? (o.d > 0 ? ask : o.px) : o.price;
      if (!(e > 0)) return 'Donne un prix d’entrée.';
      if (o.type === 'limit' && (o.d > 0 ? e >= ask : e <= o.px)) return o.d > 0 ? 'Un Buy limit se place sous le prix actuel.' : 'Un Sell limit se place au-dessus du prix actuel.';
      if (o.type === 'stop' && (o.d > 0 ? e <= ask : e >= o.px)) return o.d > 0 ? 'Un Buy stop se place au-dessus du prix actuel.' : 'Un Sell stop se place sous le prix actuel.';
      if (!((e - o.sl) * o.d > 0)) return o.d > 0 ? 'Pour un achat, le SL doit être sous l’entrée.' : 'Pour une vente, le SL doit être au-dessus de l’entrée.';
      if (o.tp != null && Number.isFinite(o.tp) && !((o.tp - e) * o.d > 0)) return o.d > 0 ? 'Pour un achat, le TP doit être au-dessus de l’entrée.' : 'Pour une vente, le TP doit être sous l’entrée.';
      return null;
    }
    place(o, t) {
      const err = this.check(o); if (err) return err; this.save(t - .5);
      const q = { id: this.id++, type: o.type, d: o.d, price: o.type === 'market' ? null : o.price, sl: o.sl, tp: Number.isFinite(o.tp) ? o.tp : null, be: o.be || null, pt: o.pt || null, trail: o.trail || null, risk: o.risk ?? this.risk, at: t };
      if (o.type === 'market') this.open(q, o.d > 0 ? o.px + this.spread : o.px, t); else this.orders.push(q);
      return null;
    }
    open(q, e, t) { this.pos.push({ id: q.id, type: q.type, d: q.d, e, sl: q.sl, sl0: q.sl, tp: q.tp, be: q.be, pt: q.pt || null, trail: q.trail || null, best: 0, q: 1, got: 0, usd: this.bal * q.risk / 100, risk: q.risk, t0: t }); }
    cancel(id, t) { this.save(t - .5); this.orders = this.orders.filter((o) => o.id !== id); }
    edit(id, k, v, px) { // déplacer entrée, SL ou TP ; refuse une valeur du mauvais côté
      const o = this.orders.find((x) => x.id === id), p = this.pos.find((x) => x.id === id), q = o || p; if (!q || !(v > 0)) return false;
      if (o) { const n = { ...o, [k === 'e' ? 'price' : k]: v }; if (this.check({ ...n, px })) return false; Object.assign(o, n); return true; }
      if (k === 'sl') { if (!((px - v) * p.d > 0)) return false; p.sl = v; if (p.be) p.be = null; return true; }
      if (k === 'tp') { if (!((v - px) * p.d > 0)) return false; p.tp = v; return true; }
      return false;
    }
    closePos(p, x, t, how) {
      const k = Math.abs(p.e - p.sl0), got = p.got || 0, sw = this.swapOf ? this.swapOf(p, t) / k : 0, r = got + (p.q ?? 1) * (x - p.e) * p.d / k - sw; this.pos = this.pos.filter((q) => q !== p); this.bal += (r - got) * p.usd;
      this.trades.push({ d: p.d, t0: p.t0, e: p.e, sl: p.sl0, tp: p.tp ?? NaN, t1: t, x, how, r, p: r * k, pc: r * k / p.e * 100, usd: r * p.usd, type: p.type, id: p.id });
    }
    cut(p, r, part) { p.got = (p.got || 0) + (p.q ?? 1) * part * r; this.bal += (p.q ?? 1) * part * r * p.usd; p.q = (p.q ?? 1) * (1 - part); } // ferme une partie
    half(id, px, t) { const p = this.pos.find((q) => q.id === id); if (!p) return null; this.save(t - .5); const x = p.d > 0 ? px : px + this.spread, r = (x - p.e) * p.d / Math.abs(p.e - p.sl0); this.cut(p, r, .5); p.pt = null; return r; }
    exit(id, px, t) { const p = this.pos.find((q) => q.id === id); if (!p) return; this.save(t - .5); this.closePos(p, p.d > 0 ? px : px + this.spread, t, 'fermé'); }
    live(p, px) { const x = p.d > 0 ? px : px + this.spread; return (p.q ?? 1) * (x - p.e) * p.d / Math.abs(p.e - p.sl0); }
    // une bougie fine de plus : b = { t (début), o, h, l, c }, t2 = fin. Retourne ce qui s'est passé
    bar(b, t2, fri) {
      if (!this.orders.length && !this.pos.length) return [];
      const ev = [], sp = this.spread; let saved = false; const mark = () => { if (!saved) { this.save(t2 - .5); saved = true; } }, fresh = new Set();
      for (const o of [...this.orders]) {
        const s = o.d > 0 ? sp : 0, hi = b.h + s, lo = b.l + s, op = b.o + s, down = (o.type === 'limit') === (o.d > 0);
        if (down ? lo > o.price : hi < o.price) continue;
        mark(); const e = down ? Math.min(op, o.price) : Math.max(op, o.price); this.orders = this.orders.filter((q) => q !== o); this.open(o, e, b.t); fresh.add(this.pos.at(-1)); ev.push({ k: 'open', d: o.d, type: o.type, e });
      }
      for (const p of [...this.pos]) {
        const s = p.d < 0 ? sp : 0, hi = b.h + s, lo = b.l + s, op = b.o + s, isNew = fresh.has(p), hs = p.d > 0 ? lo <= p.sl : hi >= p.sl, ht = p.tp != null && !isNew && (p.d > 0 ? hi >= p.tp : lo <= p.tp);
        if (hs) { mark(); const x = !isNew && (p.d > 0 ? op <= p.sl : op >= p.sl) ? op : p.sl; this.closePos(p, x, t2, Math.abs(p.sl - p.e) < Math.abs(p.e - p.sl0) * .01 ? 'BE' : (p.sl - p.e) * p.d > 0 || p.moved ? 'trailing' : 'SL'); ev.push({ k: 'close', t: this.trades.at(-1) }); continue; }
        const k0 = Math.abs(p.e - p.sl0), fav = p.d > 0 ? hi - p.e : p.e - lo; if (p.pt && !isNew && fav >= p.pt * k0 && (p.tp == null || Math.abs(p.tp - p.e) > p.pt * k0)) { mark(); const a = p.pt; this.cut(p, a, .5); p.pt = null; ev.push({ k: 'pt', d: p.d, r: a }); }
        if (ht) { mark(); this.closePos(p, p.tp, t2, 'TP'); ev.push({ k: 'close', t: this.trades.at(-1) }); continue; }
        if (fri != null && t2 >= fri && p.t0 < fri) { mark(); this.closePos(p, b.c + s, t2, 'week-end'); ev.push({ k: 'close', t: this.trades.at(-1) }); continue; }
        if (p.be && (p.d > 0 ? hi - p.e : p.e - lo) >= p.be * Math.abs(p.e - p.sl0)) { mark(); if ((p.e - p.sl) * p.d > 0) p.sl = p.e; p.be = null; ev.push({ k: 'be', d: p.d }); }
        if (p.trail && !isNew && fav > (p.best || 0)) { mark(); p.best = fav; if (fav >= p.trail * k0) { const s = p.e + p.d * (fav - p.trail * k0); if ((s - p.sl) * p.d > 0) { p.sl = s; p.moved = 1; } } }
      }
      return ev;
    }
  }
  MB.Broker = Broker;
  // taille approximative en lots : 1 lot = … (à vérifier chez le broker)
  MB.LOT = { US100: [1, '1 $ par point'], SP500: [1, '1 $ par point'], XAUUSD: [100, '100 onces'], BTCUSD: [1, '1 BTC'], EURUSD: [1e5, '100 000'], GBPUSD: [1e5, '100 000'], USDCAD: [1e5, '100 000'], USDCHF: [1e5, '100 000'], GBPJPY: [1e5, '100 000'] };
  MB.lots = (sym, usd, dist, price) => { const [k] = MB.LOT[sym], q = sym === 'USDCAD' || sym === 'USDCHF' ? price : sym === 'GBPJPY' ? NaN : 1; return usd * q / (dist * k); };
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
