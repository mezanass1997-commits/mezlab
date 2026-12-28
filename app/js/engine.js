// Moteur : fait tourner un code Pine (PineTS) sur une période et en sort les signaux, les prix SL/TP et les dessins.
(function (g) {
  'use strict';
  const MB = g.MB;
  const RE = {
    buy: /(^|[^a-z])(buy|long|achat|acheter|bull|bullish|haussier|enterl|entryl|golong|up)([^a-z]|$)|buy|long(?!ueur)|achat|enterL\b|haussi/i,
    sell: /(^|[^a-z])(sell|short|vente|vendre|bear|bearish|baissier|enters|entrys|goshort|down)([^a-z]|$)|sell|short|vente|enterS\b|baissi/i,
    exit: /exit|close|ferm|sortie|cover|tp\b|sl\b|stop|target/i,
    entry: /^(p?en|p?entry.*|entree|entr[ée]e|.*entry(price)?|outen|en_?price|openprice)$/i,
    sl: /(^|[^a-z])(p?sl|stop|stoploss|slx|outsl|.*stop.*|.*sl(price|level)?)$|^sl|stop/i,
    tp: /(^|[^a-z])(p?tp\d?|target|takeprofit|outtp|.*target.*|.*tp\d?(price|level)?)$|^tp|target|profit/i
  };
  MB.RE = RE;

  // ---- fournisseur de données pour PineTS (marché du chart + request.security)
  MB.provider = (get, chartSym, from, to) => ({
    async getMarketData(id, tf) {
      const s = MB.symbolOf(id), k = MB.tfOf(tf);
      if (!s) throw new Error(`Ton code demande le marché « ${id} », il n'est pas dans l'app.`);
      if (!k) throw new Error(`Ton code demande le timeframe « ${tf} », il n'est pas dans l'app.`);
      const warm = { D: 500, W: 1500, M: 3000 }[k] ?? (+k >= 60 ? 120 : 0);
      const b = MB.slice(await get(s, k), from - warm * 1440, to), n = b.t.length, out = new Array(n), st = /^\d+$/.test(k) ? +k * 6e4 : 0;
      for (let i = 0; i < n; i++) {
        const ot = b.t[i] * 6e4;
        out[i] = { openTime: ot, closeTime: st ? ot + st : i + 1 < n ? b.t[i + 1] * 6e4 : ot + 864e5, open: b.o[i], high: b.h[i], low: b.l[i], close: b.c[i], volume: b.v ? b.v[i] : 0 };
      }
      return out;
    },
    async getSymbolInfo(id) {
      const s = MB.symbolOf(id) || chartSym, m = MB.MARKETS[s];
      return { ticker: s, tickerid: 'MEZ:' + s, main_tickerid: 'MEZ:' + s, root: s, prefix: 'MEZ', description: m.n, type: m.type, currency: m.cur, basecurrency: s.slice(0, 3), timezone: m.day == null ? 'Etc/UTC' : 'America/New_York', session: '24x7', mintick: 10 ** -m.dec, minmove: 1, pricescale: 10 ** m.dec, pointvalue: 1, mincontract: .01, volumetype: s === 'BTCUSD' ? 'base' : 'tick', current_contract: '', isin: '', country: '', employees: NaN, industry: '', sector: '' };
    },
    configure() {}
  });

  // ordres de sortie notés au passage, pour connaître le SL de chaque trade d'une strategy()
  class Orders extends Array {
    push(...o) { for (const x of o) if (x && (x.category === 'exit' || x.from_entry !== undefined) && (x.stop != null || x.loss != null || x.limit != null || x.profit != null)) Orders.log?.push([x.from_entry ?? '', x.bar, x.stop, x.loss, x.limit, x.profit]); return super.push(...o); }
  }
  const patch = (PineTS, hooks) => {
    if (!PineTS.prototype.__mb) {
      const init = PineTS.prototype._initializeContext, exec = PineTS.prototype._executeIterations;
      PineTS.prototype._initializeContext = function (...a) {
        const c = init.apply(this, a);
        Object.defineProperty(c.pine, 'timenow', { get: () => PineTS.__hooks.now, configurable: true });
        // str.tostring(x, "+0.0;-0.0") : le moteur ne connaît pas le format en deux parties (positif;négatif)
        const str = c.pine.str, ts = str?.tostring;
        if (ts && !str.__mb) {
          const un = (x) => x && typeof x === 'object' ? (typeof x.get === 'function' ? x.get(0) : Array.isArray(x) ? x[x.length - 1] : x) : x;
          const two = function (v, f, ...r) {
            const F = un(f), V = un(v);
            if (typeof F !== 'string' || !F.includes(';') || typeof V !== 'number' || !Number.isFinite(V)) return ts.call(str, v, f, ...r);
            const L = F.split(';'), q = V < 0 ? L[1] || '-' + L[0] : V === 0 && L[2] ? L[2] : L[0], m = /^([^#0.,]*)([#0.,]*)(.*)$/.exec(q);
            return m[1] + ts.call(str, Math.abs(V), m[2] || '0') + m[3];
          };
          try { Object.defineProperty(str, 'tostring', { value: two, configurable: true, writable: true }); str.__mb = true; } catch { /* moteur figé : on garde l'original */ }
        }
        if (!this._isSecondaryContext) {
          let st = c.strategy;
          Object.defineProperty(c, 'strategy', { configurable: true, enumerable: true, get: () => st, set(v) {
            st = v;
            if (v && Array.isArray(v.pending_orders)) { let p = Orders.from(v.pending_orders); Object.defineProperty(v, 'pending_orders', { configurable: true, enumerable: true, get: () => p, set(q) { p = q instanceof Orders ? q : Orders.from(q); } }); }
          } });
        }
        return c;
      };
      PineTS.prototype._executeIterations = async function (c, fn, a, b) {
        if (this._isSecondaryContext) return exec.call(this, c, fn, a, b);
        for (let i = a; i < b; i += 1500) { const e = Math.min(b, i + 1500); await exec.call(this, c, fn, i, e); await PineTS.__hooks.step?.(e); }
      };
      PineTS.prototype.__mb = true;
    }
    PineTS.__hooks = hooks;
  };

  const arr = (s) => Array.isArray(s) ? s : Array.isArray(s?.data) ? s.data : null;
  const clean = (k) => k.replace(/^(glb\d+_|if\d+_|for\d+_|else\d+_|fn\d+_)+/, '');

  // un trade fermé en plusieurs fois (TP1, TP2...) reste un seul trade : prix de sortie moyen selon la taille de chaque partie
  MB.mergeParts = (L) => { const by = new Map(); for (const t of L) { const k = [t.entry_bar_index, t.entry_id, Math.sign(t.size), t.entry_price].join('|'), q = by.get(k); if (q) q.push(t); else by.set(k, [t]); } return [...by.values()].map((P) => { if (P.length === 1) return P[0]; const s = P.reduce((a, t) => a + Math.abs(t.size), 0), end = P.reduce((a, t) => (t.exit_bar_index ?? Infinity) >= (a.exit_bar_index ?? Infinity) ? t : a), open = P.some((t) => t.exit_price == null); return { ...end, size: Math.sign(end.size) * s, exit_price: open ? null : P.reduce((a, t) => a + t.exit_price * Math.abs(t.size), 0) / s, exit_time: open ? null : end.exit_time, exit_bar_index: open ? undefined : end.exit_bar_index, exit_id: P.every((t) => t.exit_id === end.exit_id) ? end.exit_id : 'partiel', parts: P }; }); };

  // Fait tourner le code sur [warm, to] et garde ce qui se passe dans [from, end[
  MB.runPine = async (PineTS, code, { sym, tf, get, warm, from, end, to, now, step, draw, inputs, raw }) => {
    const errs = [];
    patch(PineTS, { now: now * 6e4, step });
    Orders.log = [];
    const pt = new PineTS(MB.provider(get, sym, warm, to), 'MEZ:' + sym, tf, undefined, warm * 6e4, to * 6e4);
    pt.setAlertMode('all');
    const src = code;
    const ctx = await pt.run(inputs && PineTS.Indicator ? new PineTS.Indicator(src, inputs) : src);
    const B = ctx.marketData, n = B.length, T = new Float64Array(n);
    for (let i = 0; i < n; i++) T[i] = B[i].openTime / 6e4;
    const i0 = MB.find(T, from), i1 = MB.find(T, end), isStrat = !!ctx.strategy;
    const out = { bars: n, first: T[i0], strat: isStrat, title: ctx.indicator?.title || ctx.strategy?.config?.title || '', overlay: ctx.indicator?.overlay ?? ctx.strategy?.config?.overlay ?? false, warnings: (ctx.warnings || []).slice(0, 5).map((w) => w.message), errs };

    if (isStrat) {
      const mt = 10 ** -MB.MARKETS[sym].dec, byE = {}, ok = (v) => v != null && Number.isFinite(v);
      for (const [id, ...q] of Orders.log) (byE[id] ??= []).push(q);
      // premier SL (ou TP) posé pour ce trade : prix direct, ou distance en ticks
      const all = [...ctx.strategy.closedtrades, ...ctx.strategy.opentrades], ends = ctx.strategy.closedtrades.map((t) => t.exit_bar_index).filter(ok).sort((a, b) => a - b);
      const find = (t, dir, ip, it) => {
        const d = Math.sign(t.size), en = t.entry_bar_index, val = (x) => { const v = ok(x[ip]) ? x[ip] : ok(x[it]) ? t.entry_price + d * dir * x[it] * mt : NaN; return (v - t.entry_price) * d * dir > 0 ? v : NaN; }, first = (a, z) => { for (const k of [t.entry_id, '']) for (const x of byE[k] || []) if (x[0] >= a && x[0] <= z) { const v = val(x); if (ok(v)) return v; } return NaN; };
        const v = first(en - 1, en); if (ok(v)) return v;
        // entrée limit ou stop remplie plusieurs bougies après le signal : le dernier SL posé depuis la fin du trade d'avant
        const e0 = ends[MB.find(ends, en + 1) - 1 - (t.parts || [t]).filter((q) => q.exit_bar_index === en).length] ?? -1; for (const k of [t.entry_id, '']) { const Q = byE[k] || []; for (let i = Q.length - 1; i >= 0; i--) if (Q[i][0] < en - 1 && Q[i][0] >= e0) { const y = val(Q[i]); if (ok(y)) return y; } }
        return first(en + 1, t.exit_bar_index ?? n);
      };
      // plusieurs TP : on montre le plus loin
      const far = (t) => { let y = find(t, 1, 3, 4); if (t.parts) { const d = Math.sign(t.size); for (const k of [t.entry_id, '']) for (const x of byE[k] || []) if (x[0] >= t.entry_bar_index - 1 && x[0] <= t.entry_bar_index) { const v = ok(x[3]) ? x[3] : ok(x[4]) ? t.entry_price + d * x[4] * mt : NaN; if ((v - t.entry_price) * d > 0 && !((v - y) * d <= 0)) y = v; } } return y; };
      // cut : part déjà fermée avant la dernière sortie (w), son prix moyen (p), sa dernière heure (t) ; l = prix de la dernière sortie
      const cutOf = (t) => { const P = t.parts, L = P?.[P.length - 1]; if (!P || t.exit_price == null || P.every((q) => q.exit_price === L.exit_price)) return {}; const last = P.filter((q) => q.exit_bar_index === t.exit_bar_index && q.exit_price === L.exit_price), A = P.filter((q) => !last.includes(q)), w = A.reduce((a, q) => a + Math.abs(q.size), 0), s = Math.abs(t.size); return { cut: { w: w / s, p: A.reduce((a, q) => a + q.exit_price * Math.abs(q.size), 0) / w, t: Math.max(...A.map((q) => q.exit_time)) / 6e4, l: L.exit_price } }; };
      out.trades = MB.mergeParts(all.filter((t) => t.entry_bar_index >= i0 && t.entry_bar_index < i1)).map((t) => ({ ...cutOf(t), d: Math.sign(t.size), t0: t.entry_time / 6e4, e: t.entry_price, sl: find(t, -1, 1, 2), tp: far(t), t1: t.exit_time != null ? t.exit_time / 6e4 : null, x: t.exit_price ?? null, id: t.entry_id, how: t.exit_id || '' }));
    }
    {
      // ---- variables globales du code : booléens (signaux), positions -1/0/1, prix
      const ev = {}, price = {}, cl = new Float64Array(n);
      for (let i = 0; i < n; i++) cl[i] = B[i].close;
      const add = (key, label, kind, side, idx) => { if (idx.length && idx.length < (i1 - i0) * .25) ev[key] = { label, kind, side, i: idx }; };
      const rise = (a, f) => { const r = []; for (let i = Math.max(1, i0); i < i1; i++) if (f(a[i]) && !f(a[i - 1])) r.push(i); return r; };
      const sideOf = (s) => RE.exit.test(s) ? 0 : RE.buy.test(s) && !RE.sell.test(s) ? 1 : RE.sell.test(s) && !RE.buy.test(s) ? -1 : 0;
      const seen = new Set(), prices = [];
      for (const box of [ctx.var, ctx.let, ctx.const]) for (const k of Object.keys(box || {})) {
        if (!/^glb\d+_/.test(k)) continue;
        const a = arr(box[k]), nm = clean(k);
        if (!a || a.length < n || /^(temp_|p\d+$)/.test(nm) || seen.has(nm)) continue;
        seen.add(nm);
        let kind = null, ups = 0, dns = 0, bad = false, near = 0, num = 0;
        const st = Math.max(1, Math.floor((i1 - i0) / 4000));
        for (let i = i0; i < i1; i += st) {
          const v = a[i];
          if (v === true || v === false) { kind = kind === null || kind === 'b' ? 'b' : 'x'; continue; }
          if (typeof v !== 'number') { if (v != null) bad = true; continue; }
          if (Number.isNaN(v)) continue;
          num++;
          if (v !== 0 && v !== 1 && v !== -1) kind = 'p'; else if (kind === null) kind = 'n';
          if (v === 1) ups++; if (v === -1) dns++;
          if (Math.abs(v - cl[i]) < cl[i] * .06) near++;
        }
        if (bad || kind === 'x') continue;
        if (kind === 'b') add('b:' + nm, nm, 'variable', sideOf(nm), rise(a, (v) => v === true));
        else if (kind === 'n' || (kind === null)) {
          const u = rise(a, (v) => v === 1), d = rise(a, (v) => v === -1);
          if ((u.length && d.length) || (nm === 'mb_pos' && (u.length || d.length))) { add('p:' + nm, nm, 'position', 2, [...u, ...d].sort((x, y) => x - y)); if (ev['p:' + nm]) { ev['p:' + nm].pos = a; add('z:' + nm, nm + ' revient à 0', 'position', 0, rise(a, (v) => v === 0)); } }
          else if (u.length && num) add('b:' + nm, nm, 'variable', sideOf(nm), u);
        }
        // un SL ou TP peut rester loin du prix quand il n'y a pas de trade : on garde aussi les noms parlants
        if (kind === 'p' && num && (near / num > .9 || (near && (RE.sl.test(nm) || RE.tp.test(nm) || RE.entry.test(nm))))) prices.push([nm, a]);
      }
      for (const [k, p] of Object.entries(ctx.plots || {})) {
        const s = p.options?.style;
        if ((s === 'shape' || s === 'char') && p.data?.length) { const a = p.data.map((d) => d.value != null && d.value !== false && d.value !== 0 && !Number.isNaN(d.value)); const off = n - a.length; const r = []; for (let i = Math.max(1, i0); i < i1; i++) if (a[i - off] && !a[i - off - 1]) r.push(i); add('s:' + k, p.title || k, 'dessin', sideOf(p.title || k) || (p.options?.location === 'BelowBar' ? 1 : p.options?.location === 'AboveBar' ? -1 : 0), r); }
        else if (!k.startsWith('__') && p.data?.length === n && !s?.includes?.('background') && s !== 'hline') prices.push([p.title || k, p.data.map((d) => typeof d.value === 'number' ? d.value : NaN), true]);
      }
      const msg = {};
      const numAfter = (m, re) => { const x = m.match(re); return x ? parseFloat(x[1].replace(',', '.')) : NaN; };
      for (const al of ctx.alerts || []) {
        const i = al.bar_index; if (i < i0 || i >= i1) continue;
        if (al.type === 'alertcondition') { const k = 'a:' + (al.title || al.id); (ev[k] ??= { label: al.title || al.message, kind: 'alerte', side: sideOf(al.title || al.message), i: [] }).i.push(i); continue; }
        const m = String(al.message), sd = /\b(buy|long|achat)\b/i.test(m) ? 1 : /\b(sell|short|vente)\b/i.test(m) ? -1 : 0, sl = numAfter(m, /\bSL\b[^\d\n]{0,6}(\d+(?:[.,]\d+)?)/i);
        if (!sd || !Number.isFinite(sl) || Math.abs(sl - cl[i]) > cl[i] * .1) continue;
        const k = sd > 0 ? 'm:BUY' : 'm:SELL';
        (ev[k] ??= { label: 'Message d’alerte ' + k.slice(2), kind: 'message', side: sd, i: [] }).i.push(i);
        msg[i] = { sl, tp: numAfter(m, /\bTP\b[^\d\n]{0,6}(\d+(?:[.,]\d+)?)/i), en: numAfter(m, /\b(?:Entr[ée]e|Entry)\b[^\d\n]{0,6}(\d+(?:[.,]\d+)?)/i) };
      }
      const S = new Set(); for (const e of Object.values(ev)) for (const i of e.i) S.add(i);
      const idx = [...S].sort((a, b) => a - b);
      for (const [nm, a] of prices) { if (price[nm]) continue; const v = idx.map((i) => { const x = a[i]; return typeof x === 'number' && x > 0 ? x : NaN; }); if (v.some((x) => !Number.isNaN(x))) price[nm] = v; }
      if (Object.keys(msg).length) for (const [f, nm] of [['sl', 'message SL'], ['tp', 'message TP'], ['en', 'message Entrée']]) price[nm] = idx.map((i) => msg[i]?.[f] ?? NaN);
      out.sig = { t: idx.map((i) => T[i]), o: idx.map((i) => B[i].open), c: idx.map((i) => B[i].close), pc: idx.map((i) => i ? B[i - 1].close : NaN), price, ev: Object.fromEntries(Object.entries(ev).map(([k, e]) => { const at = new Map(idx.map((x, q) => [x, q])); return [k, { label: e.label, kind: e.kind, side: e.side, i: e.i.map((x) => at.get(x)), d: e.pos ? e.i.map((x) => e.pos[x]) : null }]; })) };
      // ATR 14 et extrêmes récents aux signaux, pour les SL choisis dans l'app
      const atr = new Float64Array(n); let q = NaN;
      for (let i = 0; i < n; i++) { const tr = i ? Math.max(B[i].high - B[i].low, Math.abs(B[i].high - B[i - 1].close), Math.abs(B[i].low - B[i - 1].close)) : B[i].high - B[i].low; q = i < 14 ? (i ? (q * i + tr) / (i + 1) : tr) : q + (tr - q) / 14; atr[i] = q; }
      out.sig.atr = idx.map((i) => atr[i]);
      out.sig.lo = idx.map((i) => { let m = Infinity; for (let k = Math.max(0, i - 9); k <= i; k++) m = Math.min(m, B[k].low); return m; });
      out.sig.hi = idx.map((i) => { let m = -Infinity; for (let k = Math.max(0, i - 9); k <= i; k++) m = Math.max(m, B[k].high); return m; });
    }
    if (raw) out.al = (ctx.alerts || []).filter((a) => a.bar_index >= i0 && a.bar_index < i1).map((a) => { const b = B[a.bar_index], F = { ticker: sym, interval: tf, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume, time: new Date(b.openTime).toISOString(), exchange: '' }; return [T[a.bar_index], a.type === 'alertcondition' ? a.title || 'Alerte' : null, String(a.message ?? '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => F[k] ?? m)]; }); // messages alert() et alertcondition(), avec {{close}} et les autres remplis
    if (draw) out.draw = drawings(ctx, T, i0, n);
    return out;
  };

  // ---- seulement les zones : on enlève les signaux, l'entrée, le SL et le TP dessinés par le code. B = bougies du chart, S = signaux trouvés
  const TRADE = /(^|[^a-zà-ÿ])(buy|sell|long|short|achat|vente|entr(y|[ée]e)|sl\d?|tp\d?|stop( ?loss)?|take ?profit|target|objectif|signal|lots?|risk|risque|rr|win|loss|gagn[ée]?|perdu)([^a-zà-ÿ]|$)|▲|▼|[+\-−]\s?\d+([.,]\d+)?\s?R\b/i, ZONE = /side|liquid|zone|block|demand|supply|support|r[ée]sist|fvg|imbalance|gap|range|swing|high|low|session/i, isTrade = (s) => TRADE.test(s) && !ZONE.test(s);
  MB.zonesOnly = (D, S, B) => {
    const w = (B.step || 5) * 1.5, eq = (a, b) => Math.abs(a - b) <= Math.abs(b) * 2e-6, lv = [], drop = new Set(), at = (t) => { const i = Math.max(0, Math.min(B.t.length - 1, MB.find(B.t, t + 1) - 1)); return [B.l[i], B.h[i]]; };
    // deux boîtes collées qui partent d'une bougie, avec leur bord commun dans cette bougie : c'est un trade (entrée au milieu, TP d'un côté, SL de l'autre)
    const Q = D.boxes, by = new Map(); Q.forEach((b, i) => { const k = Math.round(b[0]); by.set(k, [...(by.get(k) || []), i]); });
    for (const [t, I] of by) for (const i of I) for (const j of I) if (i !== j && eq(Q[i][3], Q[j][1])) { const e = Q[i][3], [l, h] = at(t), m = (h - l) * .6; if (e >= l - m && e <= h + m) { drop.add(i).add(j); lv.push([t, e, Q[i][1], Q[j][3]]); } }
    // et les prix que le code donne lui-même à chaque signal
    const c = S && MB.autoMap(S); if (c) for (const { i } of MB.events(S, c.buy, c.sell)) { const p = (k) => S.price[k]?.[i], L = [p(c.en) ?? S.c[i], c.sl === 'code' ? p(c.slVar) : NaN, c.tp === 'code' ? p(c.tpVar) : NaN].filter(num); if (L.length > 1) lv.push([S.t[i], ...L]); }
    const hit = (t, ...P) => lv.some(([q, ...L]) => t >= q - w && t <= q + 2 * w && P.every((x) => L.some((y) => eq(x, y))));
    return { ...D, table: null, boxes: Q.filter((b, i) => !drop.has(i) && !hit(b[0], b[1], b[3]) && !isTrade(b[7] || '')), segs: D.segs.filter((l) => !(eq(l[1], l[3]) && hit(Math.min(l[0], l[2]), l[1]))), labels: D.labels.filter((l) => !isTrade(l[2]) && !(/^[\d\s.,]+$/.test(l[2]) && hit(l[0], l[1]))), lines: D.lines.filter((l) => !isTrade(l.title)), shapes: D.shapes.filter((s) => /circle|cross|diamond|square|flag/i.test(s[2]) && !isTrade(`${s[4]} ${s[6]}`)) };
  };

  // textes d'état qui se répètent (« LYOUM BLA TREND », « DABA UP TREND »…) : seul le dernier dit où on en est. Les noms de zones et les textes courts (BOS, PDH…) restent
  MB.lastTexts = (L, boxes = []) => {
    const first = (s) => s.trim().split(/\s+/)[0].toLowerCase(), n = {}, free = L.filter((l) => { const s = l[2].trim(); if (s.length < 8 || !/\S\s+\S/.test(s) || ZONE.test(s)) return false; return !boxes.some((b) => num(l[1]) && l[1] <= b[1] && l[1] >= b[3] && (Math.abs(l[0] - b[0]) < 1 || Math.abs(l[0] - b[2]) < 1)); });
    for (const l of free) { const k = first(l[2]); n[k] = (n[k] || 0) + 1; } const rep = new Set(free.filter((l) => n[first(l[2])] > 1)); if (!rep.size) return L; for (const l of free) if (/[a-zà-ÿ]/i.test(l[2]) && [...rep].some((r) => r[2].trim().split(/\s+/).slice(-1)[0] === l[2].trim().split(/\s+/).slice(-1)[0])) rep.add(l); // même famille : « LYOUM … TREND » et « DABA … TREND »
    const last = [...rep].reduce((a, l) => l[0] >= a[0] ? l : a); return L.filter((l) => l === last || !rep.has(l));
  };

  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  function drawings(ctx, T, i0, n) {
    const D = { from: T[i0], lines: [], shapes: [], bg: [], h: [], boxes: [], labels: [], segs: [], table: null }, val = (x) => typeof x === 'object' && x && 'value' in x ? x.value : x;
    const over = ctx.indicator?.overlay ?? ctx.strategy?.config?.overlay ?? false;
    for (const [k, p] of Object.entries(ctx.plots || {})) {
      if (k.startsWith('__') || !p.data?.length) continue;
      const o = p.options || {}, s = o.style || 'line', off = n - p.data.length, pane = p.force_overlay || o.force_overlay || over ? 0 : 1;
      if (o.display === 'none' || o.display === 'data_window' || o.display === 0) continue;
      if (s === 'hline') { const v = p.data[p.data.length - 1].value; if (num(v)) D.h.push({ v, c: o.color, pane }); continue; }
      if (s === 'background' || s === 'bgcolor') { for (let i = Math.max(0, i0 - off); i < p.data.length; i++) { const c = p.data[i].value ?? p.data[i].options?.color; if (c && typeof c === 'string') D.bg.push([T[i + off], c]); } continue; }
      if (s === 'barcolor') continue;
      if (s === 'shape' || s === 'char') { for (let i = Math.max(0, i0 - off); i < p.data.length; i++) { const d = p.data[i]; if (d.value == null || d.value === false || Number.isNaN(d.value) || d.value === 0) continue; const q = { ...o, ...d.options }; D.shapes.push([T[i + off], q.location || 'AboveBar', q.shape || 'char', q.color, q.text || q.char || '', num(d.value) ? d.value : null, p.title || k]); } continue; }
      const v = [], c = []; let any = false;
      for (let i = Math.max(0, i0 - off); i < p.data.length; i++) { const d = p.data[i], ok = num(d.value); v.push(ok ? d.value : null); any ||= ok; c.push(d.options?.color ?? o.color); }
      if (any) { const one = c.every((x) => x === c[0]); D.lines.push({ title: p.title || k, style: s, w: o.linewidth || 1, c: one ? c[0] : null, cs: one ? null : c, v, t: T[i0], pane }); }
    }
    const list = (k) => (ctx.plots?.[k]?.data?.[0]?.value || []).filter((x) => x && !x._deleted);
    const X = (x, xl) => xl === 'bar_time' || xl === 'bt' || x > 1e8 ? x / 6e4 : { b: x };
    const tt = (x, xl) => { const r = X(x, xl); if (typeof r === 'number') return r; const i = Math.round(r.b); return i < 0 ? T[0] : i < n ? T[i] : T[n - 1] + (i - n + 1) * (T[n - 1] - T[n - 2]); };
    try {
      for (const b of list('__boxes__')) D.boxes.push([tt(b.left, b.xloc), b.top, tt(b.right, b.xloc), b.bottom, b.bgcolor, b.border_color, b.border_width, b.text || '', b.text_color]);
      for (const l of list('__lines__')) D.segs.push([tt(l.x1, l.xloc), l.y1, tt(l.x2, l.xloc), l.y2, l.color, l.width, l.style, l.extend]);
      for (const l of list('__labels__')) D.labels.push([tt(l.x, l.xloc), l.y, String(val(l.text) ?? ''), l.color, l.textcolor, l.style, l.yloc]);
      const tb = list('__tables__').filter((t) => t.cells?.some((r) => r?.some((c) => c?.text)));
      if (tb.length) D.table = tb.map((t) => ({ pos: t.position, bg: t.bgcolor, cells: t.cells.map((r) => (r || []).map((c) => c && c.text != null ? [String(c.text), c.text_color, c.bgcolor, c.text_halign] : null)) }));
    } catch (e) { D.err = String(e.message || e); }
    return D;
  }
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
