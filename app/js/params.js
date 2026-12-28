// Paramètres d'un code Pine : les lire, les changer dans le texte du code, proposer des valeurs, et écrire le code optimisé.
(function (g) {
  'use strict';
  const MB = g.MB;
  // même longueur que le code, textes et commentaires remplacés par des espaces
  const mask = (s) => s.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\/\/[^\n]*/g, (m) => m[0] === '/' ? ' '.repeat(m.length) : m[0] + ' '.repeat(Math.max(0, m.length - 2)) + (m.length > 1 ? m[m.length - 1] : ''));
  const close = (m, i) => { let d = 0; for (; i < m.length; i++) { if ('([{'.includes(m[i])) d++; else if (')]}'.includes(m[i]) && --d === 0) return i; } return -1; };
  const split = (m, a, b) => { const o = []; let d = 0, p = a; for (let i = a; i < b; i++) { if ('([{'.includes(m[i])) d++; else if (')]}'.includes(m[i])) d--; else if (m[i] === ',' && !d) { o.push([p, i]); p = i + 1; } } if (p < b) o.push([p, b]); return o; };
  MB.pineTools = { mask, close, split };
  const lit = (t) => { t = t.trim(); if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return +t; if (t === 'true') return true; if (t === 'false') return false; const q = /^(["'])([\s\S]*)\1$/.exec(t); return q ? q[2].replace(/\\(["'\\])/g, '$1') : undefined; };
  const TYPES = { int: 'int', float: 'float', price: 'float', bool: 'bool', string: 'string', session: 'string', timeframe: 'string', symbol: 'string', text_area: 'string', source: 'source', color: 'color', time: 'time', enum: 'enum' };
  // couleurs écrites dans le code : color.red, #FF0000, color.new(…, 80), color.rgb(…). Rend [couleur, transparence ou null]
  const COL = { aqua: '#00bcd4', black: '#363a45', blue: '#2962ff', fuchsia: '#e040fb', gray: '#787b86', green: '#4caf50', lime: '#00e676', maroon: '#880e4f', navy: '#311b92', olive: '#808000', orange: '#ff9800', purple: '#9c27b0', red: '#f23645', silver: '#b2b5be', teal: '#089981', white: '#ffffff', yellow: '#fdd835' };
  const color = (t) => { t = t.trim(); let r; if ((r = /^color\.(\w+)$/.exec(t)) && COL[r[1]]) return [COL[r[1]], null]; if ((r = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(t))) return ['#' + r[1].toLowerCase(), r[2] ? Math.round(100 - parseInt(r[2], 16) / 2.55) : null]; if ((r = /^color\.new\(\s*(color\.\w+|#[0-9a-f]{6})\s*,\s*(?:transp\s*=\s*)?(\d+(?:\.\d+)?)\s*\)$/i.exec(t))) { const c = color(r[1]); return c && [c[0], +r[2]]; } if ((r = /^color\.rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?)\s*)?\)$/.exec(t))) return ['#' + [1, 2, 3].map((k) => Math.min(255, +r[k]).toString(16).padStart(2, '0')).join(''), r[4] ? +r[4] : null]; return null; };
  // marché ou timeframe : une liste à choisir. La valeur écrite par le code reste la même tant qu'on n'y touche pas
  const pick = (val, L, of, own) => { const k = val === '' ? '' : of(val), o = L.map(([v, n]) => v === k ? [val, n] : [v, n]); if (!o.some((q) => q[0] === val)) o.unshift([val, val === '' ? own : val]); return o; };
  // all : avec les couleurs (réglages du chart). Le Labo n'en a pas besoin
  MB.params = (src, all) => {
    const m = mask(src), out = [], strs = {}; let r;
    for (const q of src.matchAll(/^\s*(?:(?:var|const|string)\s+)*([A-Za-z_]\w*)\s*=\s*("[^"\n]*"|'[^'\n]*')\s*(?:\/\/.*)?$/gm)) strs[q[1]] = lit(q[2]);
    const re = /(^|\n)[ \t]*(?:(?:var|varip|const|simple|input|int|float|bool|string|color)\s+)*([A-Za-z_]\w*)\s*=\s*input(?:\.(\w+))?\s*\(/g, seen = new Set();
    while ((r = re.exec(m))) {
      const open = r.index + r[0].length - 1, end = close(m, open); if (end < 0) continue; const A = split(m, open + 1, end), named = {}, pos = [];
      for (const [a, b] of A) { const n = /^\s*([a-z_]+)\s*=(?!=)/.exec(m.slice(a, b)); if (n) named[n[1]] = [a + n[0].length, b]; else pos.push([a, b]); }
      const df = named.defval || pos[0]; if (!df) continue; let [a, b] = df; while (/\s/.test(src[a])) a++; while (b > a && /\s/.test(src[b - 1])) b--;
      const val = lit(src.slice(a, b)), T = (x) => { if (!x) return undefined; const t = src.slice(x[0], x[1]).trim(), v = lit(t); return v !== undefined ? v : strs[t]; };
      let type = TYPES[r[3]] || (typeof val === 'number' ? (Number.isInteger(val) && !/\./.test(src.slice(a, b)) ? 'int' : 'float') : typeof val === 'boolean' ? 'bool' : typeof val === 'string' ? 'string' : 'source');
      const op = named.options || (r[3] && r[3] !== 'bool' && pos[2] && m.slice(...pos[2]).trim()[0] === '[' ? pos[2] : null), opts = op ? split(m, m.indexOf('[', op[0]) + 1, m.lastIndexOf(']', op[1])).map((x) => lit(src.slice(...x))).filter((x) => x !== undefined) : null;
      if (all && (r[3] === 'color' || !r[3]) && val === undefined && !seen.has(r[2])) { const c = color(src.slice(a, b)); if (c) { seen.add(r[2]); out.push({ id: r[2], k: 'input', type: 'color', val: c[0], tr: c[1], a, b, label: T(named.title || pos[1]) ?? r[2], group: T(named.group) || '', options: null, line: src.slice(0, a).split('\n').length }); continue; } }
      const LS = opts?.length || typeof val !== 'string' ? null : r[3] === 'symbol' ? pick(val, Object.keys(MB.MARKETS).map((k) => [k, k]), MB.symbolOf, 'Celui du chart') : r[3] === 'timeframe' ? pick(val, MB.TFS, MB.tfOf, 'Celui du chart') : null;
      if (val === undefined || type === 'source' || type === 'color' || type === 'time' || type === 'enum' || seen.has(r[2])) continue; seen.add(r[2]);
      out.push({ id: r[2], k: 'input', type, val, a, b, label: T(named.title || pos[1]) ?? r[2], group: T(named.group) || '', options: opts?.length ? opts : LS ? LS.map((q) => q[0]) : null, ...(LS ? { names: LS.map((q) => q[1]) } : {}), min: T(named.minval), max: T(named.maxval), step: T(named.step), line: src.slice(0, a).split('\n').length });
    }
    // sans input : les nombres écrits dans le code
    if (!out.some((p) => p.type === 'int' || p.type === 'float')) {
      let off = 0; m.split('\n').forEach((L, n) => {
        const raw = src.slice(off, off + L.length); if (!/plot|color|label\.|box\.|line\.|table\.|input|indicator\s*\(|strategy\s*\(|alert|hline|fill\s*\(/.test(L.replace(/strategy\.(exit|entry)/g, ''))) for (const q of L.matchAll(/(?<![\w.])(\d+\.?\d*)(?![\w.])/g)) {
          const v = +q[1], bef = L.slice(0, q.index), aft = L.slice(q.index + q[1].length); if (!(v > 0) || /\[\s*$/.test(bef) || (v === 1 && !/[*]/.test(bef.slice(-3) + aft.slice(0, 3)))) continue;
          if (/^\s*\w+\s*=\s*$/.test(bef) && /^\s*$/.test(aft) || /ta\.\w+\s*\([^)]*$/.test(bef) || /\*\s*$/.test(bef) || /^\s*\*/.test(aft) || /ta\.\w+\([^)]*\)\s*[<>]=?\s*$/.test(bef) || /[<>]=?\s*$/.test(bef)) out.push({ id: `n${n + 1}_${q.index}`, k: 'num', type: q[1].includes('.') || /\*/.test(bef.slice(-3) + aft.slice(0, 3)) ? 'float' : 'int', val: v, a: off + q.index, b: off + q.index + q[1].length, label: `Ligne ${n + 1} : ${raw.slice(Math.max(0, q.index - 18), q.index + q[1].length + 12).trim()}`, group: 'Nombres écrits dans le code', options: null, line: n + 1 });
        }
        off += L.length + 1;
      });
    }
    return out;
  };
  const show = (p, v) => p.type === 'color' ? p.tr == null ? v : `color.new(${v}, ${p.tr})` : p.type === 'string' ? '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"' : p.type === 'bool' ? String(!!v) : p.type === 'float' && Number.isInteger(+v) ? (+v).toFixed(1) : String(+(+v).toPrecision(10));
  MB.setParams = (src, vals) => { const P = MB.params(src, true).filter((p) => vals[p.id] !== undefined && vals[p.id] !== p.val).sort((x, y) => y.a - x.a); for (const p of P) src = src.slice(0, p.a) + show(p, vals[p.id]) + src.slice(p.b); return src; };
  // réglages d'affichage, de compte ou de frais : ils ne changent pas les signaux
  const DECO = /couleur|colou?r|taille|texte|text|size|table|tableau|dashboard|position|afficher|affich|montrer|show|display|label|étiquette|width|épais|transp|compte|account|capital|spread|slippage|commission|swap|\$|\blots?\b|risque par trade|risk|date|fuseau|timezone|derniers jours|alert|webhook|symbole|symbol|langue|theme|thème|point pour/i;
  const MAIN = /\brr\b|take|\btp\b|\bsl\b|stop|ema|sma|\bma\b|rsi|atr|longueur|length|period|période|seuil|min|max|marge|buffer|filtre|heure|début|fin|session|distance|force|lookback|swing/i;
  MB.tunable = (p) => p.type !== 'string' ? !DECO.test(p.label + ' ' + p.group) || MAIN.test(p.label) && !/compte|account|spread|slippage|commission|swap|couleur|color|taille du|\$/i.test(p.label + p.group) : !!p.options && p.options.length <= 6 && !DECO.test(p.label + ' ' + p.group);
  MB.weight = (p) => (MAIN.test(p.label) ? 3 : 0) + (/\brr\b|\bsl\b|stop|take|\btp\b/i.test(p.label) ? 3 : 0) + (/ema|sma|rsi|atr|longueur|length/i.test(p.label) ? 1 : 0) + (p.type === 'float' || p.type === 'int' ? 1 : 0) - (p.type === 'bool' ? .5 : 0) - (p.type === 'string' ? .2 : 0);
  // valeurs à essayer autour de la valeur du code
  MB.tries = (p, max = 4) => {
    if (p.options) return p.options.filter((o) => o !== p.val).slice(0, max); if (p.type === 'bool') return [!p.val]; if (p.type === 'string') return [];
    const v = p.val, st = p.step || (p.type === 'int' ? 1 : Math.abs(v) >= 1 ? .25 : Math.abs(v) >= .1 ? .05 : .01), hour = /heure|hour/i.test(p.label) && v <= 24, R = v === 0 ? [st, 2 * st, 4 * st, 8 * st] : hour || (p.type === 'int' && Math.abs(v) <= 4) ? [v - 1, v + 1, v - 2, v + 2] : [v * .7, v * 1.4, v * .5, v * 2], o = [];
    for (let x of R) { x = Math.round(x / st) * st; if (p.type === 'int') x = Math.round(x); x = +x.toPrecision(8); if (p.min != null) x = Math.max(p.min, x); if (p.max != null) x = Math.min(p.max, x); if (hour) x = Math.max(0, Math.min(23, x)); if (p.k === 'num' && x <= 0) continue; if (x !== v && !o.includes(x)) o.push(x); }
    return o.slice(0, max);
  };

  // ---- écrire les réglages de l'app (SL, TP, heures...) dans le code Pine
  const f = (x) => String(+(+x).toPrecision(8)), hm = (m) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  // expression Pine du signal choisi, ou null si on ne la retrouve pas dans le code
  MB.pineSignal = (src, key, d) => {
    if (!key) return ['false']; const k = key[0], nm = key.slice(2), id = /^[A-Za-z_]\w*$/.test(nm), m = mask(src);
    if (k === 'p' && id) return [`${nm} == ${d} and nz(${nm}[1]) != ${d}`];
    if (k === 'b' && id) return [nm, 1];
    if (k === 'a' || k === 's') { const re = k === 'a' ? /alertcondition\s*\(/g : /plot(?:shape|char)\s*\(/g; let r; while ((r = re.exec(m))) { const o = r.index + r[0].length - 1, e = close(m, o), A = split(m, o + 1, e), t = A.map((x) => src.slice(...x).trim()); if (t.some((x) => lit(x.replace(/^title\s*=\s*/, '')) === nm)) { const c = t[0].replace(/^(condition|series)\s*=\s*/, ''); return [c, 1]; } } }
    return null;
  };
  MB.pineExport = (src, cfg, now, name, info) => {
    const buy = MB.pineSignal(src, cfg.buy, 1), sell = MB.pineSignal(src, cfg.sell, -1); if (buy == null || sell == null) return { err: 'Le signal choisi ne se retrouve pas par son nom dans le code. Choisis un autre signal dans Résultats, onglet Signaux.' };
    const id = (v) => /^[A-Za-z_]\w*$/.test(v || ''), R = cfg.rl || {}, L = [], days = R.days ? R.days.map((d) => `mb_dw == ${d + 1}`).join(' or ') : ''; let sl, tp;
    if (cfg.sl === 'code') { if (!id(cfg.slVar)) return { err: 'Le SL du code n’a pas de nom utilisable.' }; sl = `nz(${cfg.slVar}[mb_k], ${cfg.slVar})`; } else sl = cfg.sl === 'atr' ? `mb_e - mb_d * ${f(cfg.slK)} * mb_atr[mb_k]` : cfg.sl === 'pts' ? `mb_e - mb_d * ${f(cfg.slK)}` : cfg.sl === 'swing' ? 'mb_d > 0 ? mb_lo[mb_k] : mb_hi[mb_k]' : null;
    if (!sl) return { err: 'Il faut un SL pour écrire ce code.' };
    if (cfg.tp === 'code') { if (!id(cfg.tpVar)) return { err: 'Le TP du code n’a pas de nom utilisable.' }; tp = `nz(${cfg.tpVar}[mb_k], ${cfg.tpVar})`; } else tp = cfg.tp === 'rr' ? `mb_e + mb_d * ${f(cfg.tpK)} * math.abs(mb_e - mb_s)` : cfg.tp === 'pts' ? `mb_e + mb_d * ${f(cfg.tpK)}` : null; if (!tp) return { err: 'Il faut un TP pour écrire ce code.' };
    const h = R.hours, hc = h ? (h[0] < h[1] ? `mb_mn >= ${h[0]} and mb_mn < ${h[1]}` : `mb_mn >= ${h[0]} or mb_mn < ${h[1]}`) : '', c = ['mb_pos == 0'];
    if (cfg.dir) c.push(`mb_w == ${cfg.dir}`); if (hc) c.push(`(${hc})`); if (days) c.push(`(${days})`); if (R.trDay) c.push(`mb_nt < ${R.trDay}`); if (R.slDay) c.push(`mb_ns < ${R.slDay}`);
    const e = now ? (id(cfg.en) ? `nz(${cfg.en}, open)` : 'open') : id(cfg.en) ? `nz(${cfg.en}[1], open)` : 'open', T = MB.pineText;
    L.push('', '//==================================================================', '// Ajouté par MezLab : entrées et sorties avec les réglages optimisés', ...T(info || name).map((x) => '// ' + x), '//==================================================================',
      ...[['mb_buy ', buy, 'mb_b0'], ['mb_sell', sell, 'mb_s9']].flatMap(([n, [c, edge], v]) => edge ? [`${v}   = ${c}`, `${n} = ${v} and not ${v}[1]`] : [`${n} = ${c}`]), 'mb_atr  = ta.atr(14)', 'mb_lo   = ta.lowest(low, 10)', 'mb_hi   = ta.highest(high, 10)', 'mb_mn   = hour(time, "America/New_York") * 60 + minute(time, "America/New_York")', 'mb_dw   = dayofweek(time, "America/New_York")', 'mb_ses  = ta.change(dayofmonth(time + 7 * 3600000, "America/New_York")) != 0',
      `mb_k    = ${now ? 0 : 1}`, `mb_w    = ${now ? 'mb_buy ? 1 : mb_sell ? -1 : 0' : 'mb_buy[1] ? 1 : mb_sell[1] ? -1 : 0'}`,
      'var int   mb_pos = 0', 'var float mb_en = na', 'var float mb_sl = na', 'var float mb_tp = na', 'var float mb_s0 = na', 'var int   mb_nt = 0', 'var int   mb_ns = 0', 'var float mb_sum = 0.0', ...(R.pt ? ['var bool  mb_half = false'] : []), ...(R.trail ? ['var float mb_best = 0.0'] : []), 'var int   mb_win = 0', 'var int   mb_los = 0', 'var line  mb_l1 = na', 'var line  mb_l2 = na',
      'if mb_ses', '    mb_nt := 0', '    mb_ns := 0', '// entrée', 'mb_d = mb_w', `mb_e = ${e}`, `mb_s1 = ${sl}`, `mb_s = ${cfg.slm && cfg.slm !== 1 ? `mb_e - (mb_e - mb_s1) * ${f(cfg.slm)}` : 'mb_s1'}`, `mb_t = ${tp}`, `mb_ok = mb_w != 0 and ${c.join(' and ')} and (mb_e - mb_s) * mb_d > 0 and (mb_t - mb_e) * mb_d > 0`,
      'if mb_ok', '    mb_pos := mb_d', '    mb_en := mb_e', '    mb_sl := mb_s', '    mb_tp := mb_t', '    mb_s0 := mb_s', '    mb_nt += 1', ...(R.pt ? ['    mb_half := false'] : []), ...(R.trail ? ['    mb_best := 0.0'] : []), '    label.new(bar_index, mb_d > 0 ? low : high, mb_d > 0 ? "BUY" : "SELL", style = mb_d > 0 ? label.style_label_up : label.style_label_down, color = mb_d > 0 ? color.new(#2962ff, 0) : color.new(#e8590c, 0), textcolor = color.white, size = size.small)', '    mb_l1 := line.new(bar_index, mb_sl, bar_index + 1, mb_sl, color = color.new(#f23645, 0), width = 2)', '    mb_l2 := line.new(bar_index, mb_tp, bar_index + 1, mb_tp, color = color.new(#089981, 0), width = 2)',
      `    alert("${T(name)[0].replace(/"/g, "'")} " + (mb_d > 0 ? "BUY" : "SELL") + " " + syminfo.ticker + " | Entrée " + str.tostring(mb_en, format.mintick) + " | SL " + str.tostring(mb_sl, format.mintick) + " | TP " + str.tostring(mb_tp, format.mintick), alert.freq_once_per_bar)`,
      '// sortie', 'if mb_pos != 0', '    line.set_x2(mb_l1, bar_index)', '    line.set_x2(mb_l2, bar_index)', '    mb_r0 = math.abs(mb_en - mb_s0)', '    mb_fav = mb_pos > 0 ? high - mb_en : mb_en - low', '    mb_hs = mb_pos > 0 ? low <= mb_sl : high >= mb_sl', '    mb_ht = mb_pos > 0 ? high >= mb_tp : low <= mb_tp',
      ...(R.pt ? [`    if not mb_hs and not mb_half and mb_fav >= ${f(R.pt)} * mb_r0 and math.abs(mb_tp - mb_en) > ${f(R.pt)} * mb_r0`, '        mb_half := true', `        label.new(bar_index, mb_en + mb_pos * ${f(R.pt)} * mb_r0, "TP partiel ${Math.round((R.pq || .5) * 100)} %", style = label.style_label_center, color = color.new(#067a67, 0), textcolor = color.white, size = size.small)`, `        alert("${T(name)[0].replace(/"/g, "'")} TP partiel ${Math.round((R.pq || .5) * 100)} % " + syminfo.ticker, alert.freq_once_per_bar)`] : []),
      '    if mb_hs or mb_ht', '        mb_r1 = ((mb_hs ? mb_sl : mb_tp) - mb_en) * mb_pos / mb_r0', `        mb_r = ${R.pt ? `mb_half ? ${f((R.pq || .5) * R.pt)} + ${f(1 - (R.pq || .5))} * mb_r1 : mb_r1` : 'mb_r1'}`, '        mb_sum += mb_r', '        if mb_r > 0.05', '            mb_win += 1', '        if mb_r < -0.05', '            mb_los += 1', '            mb_ns += 1', '        label.new(bar_index, mb_hs ? mb_sl : mb_tp, (mb_hs ? (mb_sl == mb_s0 ? "SL " : mb_sl == mb_en ? "BE " : "STOP ") : "TP ") + str.tostring(mb_r, "#.##") + "R", style = label.style_label_center, color = mb_r > 0 ? color.new(#067a67, 0) : color.new(#c81e2e, 0), textcolor = color.white, size = size.small)', '        mb_pos := 0');
    if (R.be || R.trail) { L.push('    else', '        mb_ns1 = mb_sl'); if (R.be) L.push(`        if mb_fav >= ${f(R.be)} * mb_r0`, '            mb_ns1 := mb_pos > 0 ? math.max(mb_ns1, mb_en) : math.min(mb_ns1, mb_en)'); if (R.trail) L.push('        mb_best := math.max(mb_best, mb_fav)', `        if mb_best >= ${f(R.trail)} * mb_r0`, `            mb_ns1 := mb_pos > 0 ? math.max(mb_ns1, mb_en + mb_best - ${f(R.trail)} * mb_r0) : math.min(mb_ns1, mb_en - mb_best + ${f(R.trail)} * mb_r0)`); L.push('        if mb_ns1 != mb_sl', '            mb_sl := mb_ns1', '            line.set_y1(mb_l1, mb_sl)', '            line.set_y2(mb_l1, mb_sl)'); }
    L.push('var table mb_tab = table.new(position.bottom_right, 1, 1)', 'if barstate.islast', '    table.cell(mb_tab, 0, 0, "Optimisé : " + str.tostring(mb_sum, "#.#") + "R, " + str.tostring(mb_win) + " gagnés, " + str.tostring(mb_los) + " perdus", text_color = color.white, bgcolor = color.new(#1c1f2e, 0), text_size = size.small)', '');
    return { src: src.replace(/\s+$/, '') + '\n' + L.join('\n') };
  };
  MB.pineText = (s) => String(s).split('\n').map((x) => x.replace(/[\r\\]/g, '').slice(0, 160));
  MB.rename = (src, add) => { const m = mask(src), r = /\b(?:indicator|strategy)\s*\(/.exec(m); if (!r) return src; const q = /(["'])((?:[^"'\\\n]|\\.)*)\1/.exec(src.slice(r.index)); if (!q || src.slice(r.index, r.index + q.index).includes('\n\n')) return src; const at = r.index + q.index + 1 + q[2].length; return q[2].includes(add) ? src : src.slice(0, at) + ' ' + add + src.slice(at); };
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
