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

  // ---- plus vite, même résultat. Un code avec request.security tourne une fois par timeframe demandé, et recalcule partout la même chose. On enlève seulement ce qui ne peut rien changer ; au moindre doute, on garde le code entier
  const OBJ = /\b(array|matrix|map|table|label|box|line|linefill|polyline|chart)\s*\.|\.(new|copy|split|from)\b|callMethod/, RISK = /\b(label|box|line|linefill|polyline|table|strategy|log|runtime|request|alert|alertcondition|plot\w*|hline|fill|bgcolor|barcolor)\s*[.(]|\.random\b|callMethod|varip/, SCRIPT = /^ {2}(indicator|strategy|library)\(/, GLB = /(?:^|[^$])\$\.(?:let|var|const)\.(\w+)/g;
  const bare = (s) => s.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''"), all = (s, re) => [...s.matchAll(re)].map((m) => m[1]), words = (s) => new Set(s.match(/[A-Za-z_$][\w$]*/g) || []);
  const make = (L) => new Function(`var _r = async $ => {\n${L.join('\n')}\n}\n; return _r;`)();
  // les instructions du premier niveau, avec ce que chacune écrit et lit
  const parse = (fn) => { const t = String(fn), L = t.split('\n'), S = []; if (t.includes('`') || !/^async \(?\$\)? => \{$/.test(L[0]) || L[L.length - 1] !== '}') return null; for (let i = 1; i < L.length - 1; i++) if (/^ {2}[^\s})\]]/.test(L[i]) || !S.length) S.push(L[i]); else S[S.length - 1] += '\n' + L[i];
    return S.map((s) => { const b = bare(s), d = /^ {2}(?:const|let|var)\s*[{[]([^}\]]*)[}\]]\s*=/.exec(b), f = /^ {2}(?:async )?function\s*(\w+)/.exec(b); return { s, b, f: f?.[1], r: words(b), w: new Set([...all(b, /([A-Za-z_]\w*)\s*(?:[-+*\/%]|\*\*|\|\||&&|\?\?)?=(?![=>])/g), ...all(b, /([A-Za-z_]\w*)\s*(?:\+\+|--)/g), ...all(b, /(?:\+\+|--)\s*([A-Za-z_]\w*)/g), ...all(b, /\$\.set\(\$\.(?:let|var|const)\.(\w+)/g), ...(d ? d[1].match(/\w+/g) || [] : []), ...(f ? [f[1]] : []), ...(/^ {2}(\w+)\./.test(b) && /^ {2}(\w+)\.\w+\s*=/.test(b) ? [/^ {2}(\w+)\./.exec(b)[1]] : [])]) }; }); };
  // les noms qui peuvent contenir un tableau ou un dessin : une autre instruction pourrait les changer sans les écrire
  const objects = (S) => { const O = new Set(), F = new Set(S.filter((q) => q.f && OBJ.test(q.b)).map((q) => q.f)); for (let n = -1; n !== O.size + F.size;) { n = O.size + F.size; for (const q of S) { if (q.f) { if (!F.has(q.f) && [...F].some((x) => q.r.has(x))) F.add(q.f); continue; } if (OBJ.test(q.b) || [...q.r].some((x) => O.has(x) || F.has(x))) for (const x of q.w) O.add(x); } } return O; };
  // chart : le calcul donné à request.security pour un autre timeframe ou un autre marché n'y sert à rien, si la fonction ne touche à rien d'autre
  const forChart = (fn) => { const S = parse(fn); if (!S) return fn; const O = objects(S), D = new Map(S.filter((q) => q.f).map((q) => [q.f, q])), pure = (n, seen = new Set()) => { if (seen.has(n)) return true; seen.add(n); const q = D.get(n); return !!q && !RISK.test(q.b) && !/(^|[^$])\$\.set\(\$\.|(^|[^$])\$\.(let|var|const)\.\w+\s*=(?!=)/.test(q.b) && !all(q.b, GLB).some((x) => O.has(x)) && [...q.r].every((x) => x === n || !D.has(x) || pure(x, seen)); };
    let k = 0; const t = S.map((q) => q.s).join('\n'), out = t.replace(/request\.param\((\$\.call\((\w+), "_fn\w+"((?:, (?:[^()]|\$\.get\([^()]*\))*)?)\)), undefined, '(p\d+)'\)/g, (m, call, f, a, p) => { const z = new RegExp(`request\\.security\\((p\\d+), (p\\d+), ${p}\\b`).exec(t); if (!z || !pure(f) || (t.match(new RegExp(`\\b${p}\\b`, 'g')) || []).length !== 3) return m; k++; return `request.param($.__else(${z[1]}, ${z[2]}) ? NaN : ${call}, undefined, '${p}')`; }); return k ? make([out]) : fn; };
  // autre timeframe : seulement les instructions dont dépend la valeur demandée (id)
  const forOther = (fn, id) => { const S = parse(fn), e = `'${id}'`; if (!S || S.length < 3 || !(S[S.length - 1].r.has(id) || S[S.length - 1].s.includes(e)) || S.some((q) => q.f && q.s.includes(e))) return fn; const O = objects(S), keep = new Set([S.length - 1]), need = new Set(S[S.length - 1].r); S.forEach((q, i) => { if (SCRIPT.test(q.s)) { keep.add(i); for (const x of q.r) need.add(x); } });
    for (let n = -1; n !== keep.size;) { n = keep.size; S.forEach((q, i) => { if (keep.has(i) || !([...q.w].some((x) => need.has(x)) || !q.f && [...q.r].some((x) => O.has(x) && need.has(x)))) return; keep.add(i); for (const x of q.r) need.add(x); }); } if (keep.size === S.length || [...keep].some((i) => !SCRIPT.test(S[i].s) && /\bstrategy\s*\./.test(S[i].b))) return fn; return make(S.filter((q, i) => keep.has(i)).map((q) => q.s)); };
  // réglages du code (input.int, input.string…) : lus une fois au lieu d'une fois par bougie. input.source et input(close) changent à chaque bougie : on n'y touche pas
  const once = (fn) => { const S = parse(fn); if (!S) return fn; const G = new Map(); S.forEach((q, i) => { const m = /^ {2}const (temp_\d+) = input\.(\w+)\(/.exec(q.b); if (m && /^(int|float|bool|string|color|time|timeframe|symbol|session|price|text_area|enum)$/.test(m[2])) G.set(i, m[1]); }); if (!G.size) return fn;
    for (let i = S.length - 1; i >= 0; i--) { const m = /^ {2}const (p\d+) = input\.param\(/.exec(S[i].b); if (!m) continue; const U = new Set(); let own = true; S.forEach((q, j) => { if (j === i || !q.r.has(m[1])) return; if (G.has(j)) U.add(G.get(j)); else own = false; }); if (own && U.size === 1) G.set(i, [...U][0]); }
    return make(S.map((q, i) => { const t = G.get(i); if (!t) return q.s; const m = /^( {2}const \w+ = )([^]*);$/.exec(q.s); return !m ? q.s : m[1].endsWith(t + ' = ') ? `${m[1]}'${t}' in $.__in ? $.__in.${t} : $.__keep('${t}', ${m[2]});` : `${m[1]}'${t}' in $.__in ? undefined : ${m[2]};`; })); };
  const slims = new WeakMap(), ids = new WeakMap(), slim = (c, fn, other) => { if (!other) for (const [k, f] of Object.entries(c._ltfTruncatedBodies || {})) ids.set(f, k); let q = slims.get(fn); if (!q) { q = fn; try { q = !other ? forChart(fn) : ids.has(fn) ? forOther(fn, ids.get(fn)) : fn; q = once(q); } catch { /* code entier */ } slims.set(fn, q); } return q; };
  // valeur d'un paramètre du moteur : [valeur, nom] ou série
  const un = (x) => { if (Array.isArray(x) && x.length === 2 && typeof x[1] === 'string') x = x[0]; return x && typeof x === 'object' && typeof x.get === 'function' ? x.get(0) : x; };
  const keep = (c) => { c.__in = {}; c.__keep = (k, v) => { if (['string', 'number', 'boolean'].includes(typeof v)) c.__in[k] = v; return v; }; };
  // le même code garde sa traduction : le navigateur garde aussi ses optimisations d'un calcul à l'autre
  const texts = new Map(), text = (P, s) => { let q = texts.get(s); if (q) texts.delete(s); else q = new P.Indicator(s); texts.set(s, q); if (texts.size > 6) texts.delete(texts.keys().next().value); return q; };
  const speed = (c, sym, tf) => { const seen = {}, st = {}; c.__else = (a, b) => { const s = un(a), t = un(b), k = s + '|' + t; return seen[k] ??= (() => { const S = s === '' ? sym : MB.symbolOf(s), T = t === '' ? tf : MB.tfOf(t); return !!S && !!T && (S !== sym || T !== tf); })() ? 1 : 0; };
    // bougie de l'autre timeframe : le moteur la cherche depuis le début à chaque fois ; ici on repart de la dernière trouvée
    const rq = c.pine.request, real = rq?.security; if (typeof real !== 'function') return; const fast = async (...a) => { const id = Array.isArray(a[2]) && typeof a[2][1] === 'string' ? a[2][1] : null, z = id && st[id], v = a.map((x, i) => i === 2 ? 0 : un(x)); if (z && v.length === z.v.length && v.every((x, i) => x === z.v[i])) {
      const O = z.d.openTime.data, C = z.d.closeTime.data, t = un(c.data.openTime), e = un(c.data.closeTime); let i = z.i; if (O[i] > t) i = 0; while (i + 1 < O.length && O[i + 1] <= t) i++; z.i = i; if (!(O[i] <= t)) return NaN; while (i > 0 && C[i - 1] > t) i--; if (!(t < C[i])) return NaN; if (!(z.on || (c.idx === c.length - 1 && e > Date.now()) || e >= C[i])) i--; if (i < 0) return NaN; const r = z.p[i]; return Array.isArray(r) ? [r] : r; }
      const r = await real(...a); if (id && !z && c.cache) { const T = v[1] === '' ? tf : MB.tfOf(v[1]), K = Object.keys(c.cache).filter((k) => k.endsWith('_' + id)), q = K.length === 1 && c.cache[K[0]]; if (T && MB.tfMin(T) > MB.tfMin(tf) && q?.context?.params?.[id] && !v.slice(3).some((x) => x && typeof x === 'object') && v[3] !== true && v[3] !== 'gaps_on') st[id] = { v, i: 0, d: q.context.data, p: q.context.params[id], on: v[4] === true || v[4] === 'lookahead_on' }; } return r; };
    try { Object.defineProperty(rq, 'security', { value: fast, configurable: true, writable: true }); } catch { /* moteur figé */ } };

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
        if (PineTS.__hooks.slim) keep(c); if (!this._isSecondaryContext) {
          if (PineTS.__hooks.slim) speed(c, PineTS.__hooks.sym, PineTS.__hooks.tf);
          let st = c.strategy;
          Object.defineProperty(c, 'strategy', { configurable: true, enumerable: true, get: () => st, set(v) {
            st = v;
            if (v && Array.isArray(v.pending_orders)) { let p = Orders.from(v.pending_orders); Object.defineProperty(v, 'pending_orders', { configurable: true, enumerable: true, get: () => p, set(q) { p = q instanceof Orders ? q : Orders.from(q); } }); }
          } });
        }
        return c;
      };
      PineTS.prototype._executeIterations = async function (c, fn, a, b) {
        PineTS.__hooks.go ??= Date.now(); if (PineTS.__hooks.slim) fn = slim(c, fn, this._isSecondaryContext); if (this._isSecondaryContext) return exec.call(this, c, fn, a, b);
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
  MB.runPine = async (PineTS, code, { sym, tf, get, warm, from, end, to, now, step, draw, inputs, raw, slim: sl = true }) => {
    const errs = [];
    patch(PineTS, { now: now * 6e4, step, sym, tf, slim: sl });
    Orders.log = [];
    const pt = new PineTS(MB.provider(get, sym, warm, to), 'MEZ:' + sym, tf, undefined, warm * 6e4, to * 6e4);
    pt.setAlertMode('all');
    const src = code, I = PineTS.Indicator || g.PineTSLib?.Indicator;
    const ctx = await pt.run(inputs && PineTS.Indicator ? new PineTS.Indicator(src, inputs) : sl && I && typeof src === 'string' ? text({ Indicator: I }, src) : src);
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
