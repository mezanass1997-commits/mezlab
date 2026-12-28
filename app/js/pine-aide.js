// Aide de l'éditeur Pine : liste des fonctions avec une explication courte, complétion pendant qu'on écrit, chercher et remplacer, versions d'avant, raccourcis. Se branche sur App.ed (editeur.js).
{
  const App = self.App, { S, $, esc, POPS, toast, openPop, closePop, phone, day } = App, A = App.acts, Store = self.MB.Store, E = App.ed, T = $('src'), V = () => T.value;
  // nom(paramètres)|explication
  const DOC = `indicator(title, overlay, max_boxes_count, max_lines_count, max_labels_count)|Première ligne d’un indicateur
strategy(title, overlay, initial_capital, default_qty_type, default_qty_value)|Première ligne d’une strategy
input.int(defval, title, minval, maxval, step, group)|Un réglage : nombre entier
input.float(defval, title, minval, maxval, step, group)|Un réglage : nombre à virgule
input.bool(defval, title, group)|Un réglage : oui ou non
input.string(defval, title, options, group)|Un réglage : texte ou liste de choix
input.color(defval, title, group)|Un réglage : couleur
input.source(defval, title, group)|Un réglage : prix utilisé
input.session(defval, title, group)|Un réglage : heures, par exemple 0930-1600
input.timeframe(defval, title, group)|Un réglage : timeframe
ta.sma(source, length)|Moyenne simple
ta.ema(source, length)|Moyenne exponentielle
ta.rma(source, length)|Moyenne lissée, celle du RSI et de l’ATR
ta.wma(source, length)|Moyenne pondérée
ta.hma(source, length)|Moyenne de Hull
ta.vwma(source, length)|Moyenne pondérée par le volume
ta.alma(series, length, offset, sigma)|Moyenne Arnaud Legoux
ta.linreg(source, length, offset)|Droite de régression
ta.vwap(source)|VWAP du jour
ta.rsi(source, length)|RSI, de 0 à 100
ta.macd(source, fastlen, slowlen, siglen)|MACD : rend [macd, signal, histogramme]
ta.stoch(source, high, low, length)|Stochastique
ta.cci(source, length)|CCI
ta.mfi(series, length)|MFI, un RSI avec le volume
ta.mom(source, length)|De combien le prix a bougé
ta.roc(source, length)|De combien le prix a bougé, en %
ta.wpr(length)|Williams %R
ta.tsi(source, short_length, long_length)|True Strength Index
ta.cmo(series, length)|Chande Momentum
ta.atr(length)|ATR : taille moyenne des bougies
ta.tr(handle_na)|Taille vraie de la bougie
ta.bb(series, length, mult)|Bollinger : rend [milieu, haut, bas]
ta.kc(series, length, mult)|Keltner : rend [milieu, haut, bas]
ta.supertrend(factor, atrPeriod)|Supertrend : rend [ligne, sens]
ta.sar(start, inc, max)|Parabolic SAR
ta.dmi(diLength, adxSmoothing)|DMI et ADX : rend [plus, moins, adx]
ta.highest(source, length)|Le plus haut des dernières bougies
ta.lowest(source, length)|Le plus bas des dernières bougies
ta.highestbars(source, length)|Il y a combien de bougies, le plus haut
ta.lowestbars(source, length)|Il y a combien de bougies, le plus bas
ta.pivothigh(source, leftbars, rightbars)|Sommet confirmé après rightbars bougies
ta.pivotlow(source, leftbars, rightbars)|Creux confirmé après rightbars bougies
ta.crossover(source1, source2)|Vrai quand la première passe au-dessus
ta.crossunder(source1, source2)|Vrai quand la première passe en dessous
ta.cross(source1, source2)|Vrai quand elles se croisent
ta.change(source, length)|Différence avec une bougie d’avant
ta.rising(source, length)|Vrai si ça monte à chaque bougie
ta.falling(source, length)|Vrai si ça descend à chaque bougie
ta.barssince(condition)|Combien de bougies depuis que c’était vrai
ta.valuewhen(condition, source, occurrence)|La valeur au moment où c’était vrai
ta.stdev(source, length)|Écart type
ta.variance(source, length)|Variance
ta.correlation(source1, source2, length)|Lien entre deux séries, de −1 à 1
ta.percentrank(source, length)|Classement dans les dernières valeurs
ta.median(source, length)|Valeur du milieu
ta.cum(source)|Somme depuis le début
ta.obv|On Balance Volume
math.abs(number)|Valeur sans le signe
math.max(number0, number1)|Le plus grand
math.min(number0, number1)|Le plus petit
math.round(number, precision)|Arrondir
math.floor(number)|Arrondir en dessous
math.ceil(number)|Arrondir au-dessus
math.sqrt(number)|Racine carrée
math.pow(base, exponent)|Puissance
math.log(number)|Logarithme
math.avg(number0, number1)|Moyenne de plusieurs nombres
math.sum(source, length)|Somme des dernières valeurs
math.sign(number)|1, 0 ou −1
math.round_to_mintick(number)|Arrondir au plus petit pas du marché
plot(series, title, color, linewidth, style)|Dessine une courbe
plotshape(series, title, style, location, color, text)|Dessine une flèche ou une forme
plotchar(series, title, char, location, color)|Dessine un caractère
plotarrow(series, title, colorup, colordown)|Dessine des flèches
hline(price, title, color, linestyle)|Ligne horizontale
fill(plot1, plot2, color)|Colorie entre deux courbes
bgcolor(color)|Colorie le fond
barcolor(color)|Colorie les bougies
alertcondition(condition, title, message)|Déclare une alerte : MezLab s’en sert comme signal
alert(message, freq)|Envoie une alerte
strategy.entry(id, direction, qty, limit, stop)|Ouvre une position
strategy.exit(id, from_entry, stop, limit, trail_points)|Sort avec un SL et un TP
strategy.close(id)|Ferme une position
strategy.close_all()|Ferme tout
strategy.cancel(id)|Annule un ordre
strategy.cancel_all()|Annule tous les ordres
strategy.position_size|Taille de la position : plus que 0 à l’achat
strategy.position_avg_price|Prix moyen d’entrée
strategy.equity|Solde du compte
strategy.opentrades|Combien de trades ouverts
strategy.closedtrades|Combien de trades fermés
strategy.long|Sens : achat
strategy.short|Sens : vente
request.security(symbol, timeframe, expression)|Prend une valeur dans un autre timeframe
box.new(left, top, right, bottom, border_color, bgcolor)|Crée une zone
box.set_right(id, right)|Change le bord droit d’une zone
box.delete(id)|Enlève une zone
line.new(x1, y1, x2, y2, color, width, style)|Crée une ligne
line.set_xy2(id, x, y)|Change la fin d’une ligne
line.delete(id)|Enlève une ligne
label.new(x, y, text, color, style, textcolor)|Crée un texte
label.set_text(id, text)|Change un texte
label.delete(id)|Enlève un texte
table.new(position, columns, rows, bgcolor)|Crée un tableau
table.cell(table_id, column, row, text, text_color)|Remplit une case
color.new(color, transp)|Une couleur avec transparence, de 0 à 100
color.rgb(red, green, blue, transp)|Une couleur faite à la main
array.new_float(size, initial_value)|Liste de nombres
array.new_box(size)|Liste de zones
array.new_line(size)|Liste de lignes
array.push(id, value)|Ajoute à la fin
array.shift(id)|Enlève et rend le premier
array.pop(id)|Enlève et rend le dernier
array.get(id, index)|Lit un élément
array.set(id, index, value)|Change un élément
array.size(id)|Combien d’éléments
array.avg(id)|Moyenne de la liste
str.tostring(value, format)|Un nombre en texte
str.format(formatString, arg0)|Un texte avec des valeurs dedans
timestamp(year, month, day, hour, minute)|Une date en nombre
time(timeframe, session, timezone)|L’heure de la bougie, ou na hors de la session
na(x)|Vrai s’il n’y a pas de valeur
nz(source, replacement)|Remplace une valeur vide
open|Ouverture
high|Plus haut
low|Plus bas
close|Clôture
volume|Volume
hl2|(haut + bas) / 2
hlc3|(haut + bas + clôture) / 3
ohlc4|Moyenne des quatre prix
bar_index|Numéro de la bougie
barstate.isconfirmed|Vrai quand la bougie est fermée
barstate.islast|Vrai sur la dernière bougie
barstate.isfirst|Vrai sur la première bougie
syminfo.ticker|Nom du marché
syminfo.mintick|Plus petit pas de prix
timeframe.period|Timeframe du chart
timeframe.multiplier|Le nombre du timeframe
timeframe.isintraday|Vrai sous le jour
dayofweek|Jour de la semaine
hour|Heure
minute|Minute
color.red|Couleur
color.green|Couleur
color.blue|Couleur
color.orange|Couleur
color.white|Couleur
color.black|Couleur
color.gray|Couleur
color.teal|Couleur
color.purple|Couleur
color.yellow|Couleur
shape.triangleup|Forme : triangle vers le haut
shape.triangledown|Forme : triangle vers le bas
shape.labelup|Forme : étiquette vers le haut
shape.labeldown|Forme : étiquette vers le bas
location.abovebar|Place : au-dessus de la bougie
location.belowbar|Place : sous la bougie
size.tiny|Très petit
size.small|Petit
size.normal|Normal
extend.right|Prolonger à droite
line.style_dashed|Trait en tirets
line.style_dotted|Trait en points
plot.style_line|Courbe
plot.style_histogram|Histogramme
plot.style_circles|Points
plot.style_stepline|Marches`.split('\n').map((l) => { const [a, t] = l.split('|'), i = a.indexOf('('); return { n: i < 0 ? a : a.slice(0, i), a: i < 0 ? '' : a.slice(i), t }; }), BY = new Map(DOC.map((d) => [d.n, d])), KW = ['if', 'else', 'for', 'while', 'switch', 'var', 'varip', 'and', 'or', 'not', 'true', 'false', 'break', 'continue', 'import', 'export', 'method', 'type'].map((n) => ({ n, a: '', t: 'Mot du langage' }));

  // ---- complétion : les fonctions Pine et les noms déjà écrits dans le code
  const box = document.createElement('div'); box.id = 'pcs'; box.hidden = true; box.setAttribute('role', 'listbox'); document.querySelector('.cb').append(box); let L = [], at = 0, w0 = '', skip = false, cw = 0;
  const own = () => { const s = V(), m = new Map(); for (const q of s.matchAll(/^[ \t]*(?:var(?:ip)?\s+)?(?:(?:float|int|bool|string|color|line|label|box)\s+)?([A-Za-z_]\w*)\s*(?:=(?!=)|:=)/gm)) m.set(q[1], { n: q[1], a: '', t: 'Dans ton code' }); for (const q of s.matchAll(/^([A-Za-z_]\w*)(\([^)\n]*\))\s*=>/gm)) m.set(q[1], { n: q[1], a: q[2], t: 'Ta fonction' }); return m; };
  const wide = () => { if (!cw) { const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(T).font; cw = c.measureText('0'.repeat(50)).width / 50; } return cw; };
  const place = () => { const s = V().slice(0, T.selectionStart), n = s.split('\n'), y = 14 + n.length * E.lh() - T.scrollTop, x = 14 + (n[n.length - 1].length - w0.length) * wide() - T.scrollLeft, W = T.clientWidth, H = T.clientHeight; box.style.left = Math.max(4, Math.min(W - box.offsetWidth - 6, x - 8)) + 'px'; box.style.top = (y + box.offsetHeight + 6 > H && y - E.lh() - box.offsetHeight > 0 ? y - E.lh() - box.offsetHeight - 2 : y + 3) + 'px'; };
  const hide = () => { box.hidden = true; L = []; };
  function show(force) {
    const a = T.selectionStart, s = V().slice(0, a); if (a !== T.selectionEnd) return hide(); const ln = s.slice(s.lastIndexOf('\n') + 1); w0 = /[A-Za-z_][\w.]*$/.exec(ln)?.[0] || ''; const quote = (ln.replace(/\\./g, '').match(/"/g) || []).length % 2 || /\/\//.test(ln.replace(/"[^"]*"/g, '')); if (quote || (!force && w0.length < 2) || /[\w.]/.test(V()[a] || '')) return hide();
    const q = w0.toLowerCase(), M = own(); if (M.has(w0) && !force) M.delete(w0); const all = [...M.values(), ...DOC, ...KW], sc = (d) => { const n = d.n.toLowerCase(), z = n.includes('.') ? n.slice(n.indexOf('.') + 1) : n; return n === q ? (d.a ? 0 : 9) : n.startsWith(q) ? 1 : z.startsWith(q) ? 2 : q.length > 2 && n.includes(q) ? 3 : 9; }; L = all.map((d) => [sc(d), d]).filter((x) => x[0] < 9 || (force && !q)).sort((x, y) => x[0] - y[0] || x[1].n.length - y[1].n.length).slice(0, 8).map((x) => x[1]); if (!L.length || (L.length === 1 && L[0].n === w0 && !L[0].a)) return hide(); at = 0; draw(); box.hidden = false; place();
  }
  const draw = () => { box.innerHTML = L.map((d, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${i === at}"><b>${esc(d.n)}</b><small>${esc(d.t)}</small></button>`).join(''); }, take = (i) => { const d = L[i]; if (!d) return; const a = T.selectionStart, nx = V()[a], par = d.a && nx !== '('; skip = true; E.put(a - w0.length, a, d.n + (par ? '()' : ''), a - w0.length + d.n.length + (par ? 1 : 0)); skip = false; hide(); hint(); };
  box.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-i]'); e.preventDefault(); if (b) take(+b.dataset.i); });
  T.addEventListener('input', (e) => { if (skip) return; if (e.inputType === 'insertFromPaste' || e.inputType?.startsWith('history')) return hide(); show(); hint(); }); T.addEventListener('blur', () => setTimeout(hide, 120)); T.addEventListener('scroll', () => { if (!box.hidden) place(); }, { passive: true }); T.addEventListener('click', () => { hide(); hint(); });
  // paramètres de la fonction où se trouve le curseur
  const sig = document.createElement('p'); sig.className = 'note psg'; document.querySelector('.cod').after(sig); const hint = () => { const s = V().slice(Math.max(0, T.selectionStart - 600), T.selectionStart); let k = 0, n = 0; for (let i = s.length - 1; i >= 0; i--) { const c = s[i]; if (c === ')' || c === ']') k++; else if (c === '(' || c === '[') { if (k) { k--; continue; } const f = /([A-Za-z_][\w.]*)$/.exec(s.slice(0, i))?.[1], d = f && (BY.get(f) || own().get(f)); if (!d?.a) break; const P = d.a.slice(1, -1).split(', '); sig.innerHTML = `<b>${esc(d.n)}</b>(${P.map((p, j) => j === Math.min(n, P.length - 1) ? `<mark>${esc(p)}</mark>` : esc(p)).join(', ')}) ${esc(d.t)}`; return; } else if (c === ',' && !k) n++; else if (c === '\n' && !k && /^\S/.test(s.slice(i + 1))) break; } sig.textContent = ''; };

  // ---- clavier : complétion, parenthèses, lignes, enregistrer, mettre sur le chart
  const PAIR = { '(': ')', '[': ']', '"': '"', "'": "'" }, row = () => { const v = V(), a = v.lastIndexOf('\n', T.selectionStart - 1) + 1, e = v.indexOf('\n', T.selectionEnd); return [a, e < 0 ? v.length : e]; };
  T.addEventListener('keydown', (e) => {
    const c = e.ctrlKey || e.metaKey, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); }, k = e.key;
    if (!box.hidden) { if (k === 'ArrowDown' || k === 'ArrowUp') { stop(); at = (at + (k === 'ArrowDown' ? 1 : -1) + L.length) % L.length; draw(); return; } if ((k === 'Enter' || k === 'Tab') && !c && !e.shiftKey) { stop(); take(at); return; } if (k === 'Escape') { stop(); hide(); return; } if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(k)) hide(); }
    if (c && (k === ' ' || e.code === 'Space')) { stop(); show(true); return; } if (c && k === 'Enter') { stop(); A.inPut(); return; } if (c && !e.shiftKey && k.toLowerCase() === 's') { stop(); A.pnSave(); return; } if (c && (k.toLowerCase() === 'f' || k.toLowerCase() === 'h')) { stop(); find(true); return; } if (c && k.toLowerCase() === 'g') { stop(); find(true, true); return; }
    if (c && e.shiftKey && k.toLowerCase() === 'k') { stop(); const [a, b] = row(); E.put(a, Math.min(V().length, b + 1), '', a); return; }
    if (e.altKey && !c && (k === 'ArrowUp' || k === 'ArrowDown')) { stop(); const v = V(), [a, b] = row(), t = v.slice(a, b), s0 = T.selectionStart - a, s1 = T.selectionEnd - a, up = k === 'ArrowUp'; if (e.shiftKey) { E.put(b, b, '\n' + t, up ? a + s0 : b + 1 + s0, up ? a + s1 : b + 1 + s1); return; } if (up) { if (!a) return; const p = v.lastIndexOf('\n', a - 2) + 1; E.put(p, b, t + '\n' + v.slice(p, a - 1), p + s0, p + s1); } else { if (b >= v.length) return; let n = v.indexOf('\n', b + 1); if (n < 0) n = v.length; const nx = v.slice(b + 1, n); E.put(a, n, nx + '\n' + t, a + nx.length + 1 + s0, a + nx.length + 1 + s1); } return; }
    if (c || e.altKey || e.isComposing) return; const a = T.selectionStart, b = T.selectionEnd, nx = V()[b] || '', pv = V()[a - 1] || '';
    if ((k === ')' || k === ']' || k === '"' || k === "'") && a === b && nx === k) { stop(); T.setSelectionRange(a + 1, a + 1); hint(); return; }
    if (PAIR[k] && (a !== b || (/^[\s),\]]?$/.test(nx) && !((k === '"' || k === "'") && /[\w"']/.test(pv))))) { stop(); const t = V().slice(a, b); E.put(a, b, k + t + PAIR[k], a + 1, a + 1 + t.length); hide(); hint(); return; } if (k === 'Backspace' && a === b && PAIR[pv] === nx && nx) { stop(); E.put(a - 1, a + 1, '', a - 1); }
  }, true); T.addEventListener('keyup', (e) => { if (/^Arrow|Home|End/.test(e.key)) hint(); });

  // ---- chercher, remplacer, aller à une ligne
  const bar = document.createElement('div'); bar.id = 'pfb'; bar.hidden = true; bar.innerHTML = `<input type="text" id="pfQ" placeholder="Chercher" aria-label="Chercher dans le code" autocomplete="off" spellcheck="false"><input type="text" id="pfR" placeholder="Remplacer par" aria-label="Remplacer par" autocomplete="off" spellcheck="false"><span id="pfN" class="note"></span><button type="button" class="b ic" data-act="pfGo" data-v="-1" aria-label="Avant" title="Avant (Maj + Entrée)">↑</button><button type="button" class="b ic" data-act="pfGo" data-v="1" aria-label="Après" title="Après (Entrée)">↓</button><button type="button" class="b line" data-act="pfOne">Remplacer</button><button type="button" class="b line" data-act="pfAll">Tout</button><button type="button" class="b ic" data-act="pfX" aria-label="Fermer"><i class="i x"></i></button>`; document.querySelector('.cod').before(bar); let M = [], mi = -1;
  const scan = () => { const q = $('pfQ').value.toLowerCase(), v = V().toLowerCase(); M = []; if (q && !bar.hidden) for (let i = v.indexOf(q); i >= 0 && M.length < 2000; i = v.indexOf(q, i + q.length)) M.push(i); $('pfN').textContent = q ? M.length ? `${mi >= 0 && mi < M.length ? mi + 1 + ' sur ' : ''}${M.length}` : 'rien' : ''; E.draw(true); };
  E.marks = (a, b, R) => { if (bar.hidden || !M.length) return ''; const n = $('pfQ').value.length, o = []; let p = 0; for (let i = 0; i < a; i++) p += R[i].length + 1; for (let i = a, m = 0; i < b; i++) { const z = p + R[i].length; while (m < M.length && M[m] < p) m++; for (let j = m; j < M.length && M[j] <= z; j++) o.push(`<u${j === mi ? ' class="on"' : ''} style="top:${(i - a) * E.lh()}px;left:${(M[j] - p) * wide()}px;width:${n * wide()}px;height:${E.lh()}px"></u>`); p = z + 1; } return o.join(''); };
  const goM = (k) => { scan(); if (!M.length) return; const c = T.selectionStart; mi = mi < 0 || mi >= M.length ? Math.max(0, M.findIndex((p) => p >= c)) : (mi + k + M.length) % M.length; const p = M[mi], n = V().slice(0, p).split('\n').length; T.scrollTop = Math.max(0, (n - 5) * E.lh()); T.setSelectionRange(p, p + $('pfQ').value.length); scan(); };
  function find(on, line) { if (line) { openPop('pgo'); $('pgL')?.focus(); return; } bar.hidden = !on; if (!on) { M = []; mi = -1; E.draw(true); T.focus(); return; } const t = V().slice(T.selectionStart, T.selectionEnd); if (t && !t.includes('\n')) $('pfQ').value = t; mi = -1; $('pfQ').focus(); $('pfQ').select(); goM(0); }
  A.pfOpen = () => find(bar.hidden); A.pfX = () => find(false); A.pfGo = (b) => goM(+b.dataset.v); A.pfOne = () => { const q = $('pfQ').value; if (!q) return; if (mi < 0 || M[mi] == null) goM(0); const p = M[mi]; if (p == null) return; const f = document.activeElement; E.put(p, p + q.length, $('pfR').value); f?.focus?.(); mi = Math.max(-1, mi - 1); goM(1); }; A.pfAll = () => { const q = $('pfQ').value; if (!q) return; scan(); const n = M.length; if (!n) return; const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), r = $('pfR').value; E.put(0, V().length, V().replace(re, () => r), 0); scan(); toast(`${n} remplacement${n > 1 ? 's' : ''}. Ctrl + Z pour revenir.`); };
  bar.addEventListener('input', () => { mi = -1; goM(0); }); bar.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (e.target.id === 'pfR') A.pfOne(); else goM(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.stopPropagation(); find(false); } }); T.addEventListener('input', () => { if (!bar.hidden) { mi = -1; scan(); } });
  POPS.pgo = () => ['Aller à la ligne', `<div class="own"><input type="text" inputmode="numeric" id="pgL" aria-label="Numéro de la ligne" placeholder="1 à ${V().split('\n').length}"><button type="button" class="b blue" data-act="pgGo">Aller</button></div>`]; A.pgGo = () => { const n = parseInt($('pgL').value); closePop(); if (n > 0) E.go(Math.min(n, V().split('\n').length)); }; document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'pgL') A.pgGo(); });

  // ---- liste des fonctions
  let fq = ''; const list = () => { const q = fq.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), P = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), H = DOC.filter((d) => !/^Couleur$/.test(d.t) && (!q || P(d.n + ' ' + d.t).includes(q))); return H.slice(0, 160).map((d) => `<button type="button" class="pdo" data-act="pdIn" data-n="${esc(d.n)}"><code><b>${esc(d.n)}</b>${esc(d.a)}</code><small>${esc(d.t)}</small></button>`).join('') || '<p class="note">Rien trouvé.</p>'; };
  POPS.pdoc = () => ['Fonctions Pine', `<input type="search" id="pdQ" autocomplete="off" placeholder="Chercher : moyenne, croise, zone…" aria-label="Chercher une fonction" value="${esc(fq)}"><div id="pdL">${list()}</div>`]; document.addEventListener('input', (e) => { if (e.target.id === 'pdQ') { fq = e.target.value; $('pdL').innerHTML = list(); } }); A.pdIn = (b) => { const d = BY.get(b.dataset.n); closePop(); const a = T.selectionStart; E.put(a, T.selectionEnd, d.n + (d.a ? '()' : ''), a + d.n.length + (d.a ? 1 : 0)); hint(); }; A.pdOpen = () => { fq = ''; closePop(); openPop('pdoc'); if (!phone()) $('pdQ')?.focus(); };

  // ---- versions d'avant : gardées sur cet appareil, 15 par code
  const KEY = 'mb.vers', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, seen = {}; const save = (o) => { for (let k = 0; k < 6; k++) { try { localStorage.setItem(KEY, JSON.stringify(o)); return; } catch { const old = Object.entries(o).sort((a, b) => b[1].length - a[1].length)[0]; if (!old) return; old[1].splice(Math.ceil(old[1].length / 2)); } } };
  const watch = () => { for (const [id, c] of Object.entries(Store.c.codes)) { const was = seen[id]; if (was != null && was !== c.src && was.trim()) { const o = read(), Q = o[id] ||= []; if (Q[0]?.s !== was) { Q.unshift({ t: Date.now(), s: was }); o[id] = Q.slice(0, 15); save(o); } } seen[id] = c.src || ''; } const o = read(); let del = false; if (Object.keys(Store.c.codes).length) for (const id in o) if (!Store.c.codes[id] && seen[id] != null) { delete o[id]; del = true; } if (del) save(o); }; Store.on.push((c) => { if (c === 'codes' || c === '*') watch(); }); watch();
  const diff = (a, b) => { const A1 = new Map(), n = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean); for (const l of n(a)) A1.set(l, (A1.get(l) || 0) + 1); let add = 0; for (const l of n(b)) { const k = A1.get(l) || 0; if (k) A1.set(l, k - 1); else add++; } return [add, [...A1.values()].reduce((x, y) => x + y, 0)]; }, at2 = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  POPS.pver = () => { const id = App.draft.id, Q = read()[id] || []; return ['Versions d’avant', id && Q.length ? `<p class="note">L’app garde les 15 dernières versions de ce code, sur cet appareil.</p>${Q.map((q, i) => { const [a, b] = diff(q.s, V()); return `<div class="pvr"><span><b>${at2(q.t)}</b><small>${q.s.split('\n').length} lignes${a + b ? `, ${a + b} différente${a + b > 1 ? 's' : ''} d’aujourd’hui` : ', pareille'}</small></span><button type="button" class="b line" data-act="pvGo" data-i="${i}">Remettre</button></div>`; }).join('')}` : '<p class="note">Pas encore de version d’avant. Chaque fois que tu changes un code enregistré, l’ancien est gardé ici.</p>']; };
  A.pvGo = (b) => { const q = (read()[App.draft.id] || [])[+b.dataset.i]; if (!q) return; closePop(); E.put(0, V().length, q.s, 0); toast(`Version du ${at2(q.t)} remise. Ctrl + Z pour revenir.`); }; A.pnSave = () => { if (!V().trim()) { toast('Colle d’abord ton code Pine.'); return; } const c = MB.Store.c.codes[App.draft.id]; App.keep(c ? { sym: c.sym, tf: c.tf } : undefined); /* le marché regardé sur le chart ne devient pas celui du code : seul un backtest le change */ toast(`« ${App.draft.name} » enregistré.`, 2500); };
  // boutons au-dessus de la case
  const tb = document.createElement('div'); tb.className = 'ptb'; tb.innerHTML = `<button type="button" class="b" data-act="pnSave" title="Enregistrer (Ctrl + S)">Enregistrer</button><button type="button" class="b" data-act="pfOpen" title="Chercher et remplacer (Ctrl + F)">Chercher</button><button type="button" class="b" data-pop="pver">Versions</button><button type="button" class="b" data-act="pdOpen">Fonctions</button><span class="note pc">Ctrl + Entrée : mettre sur le chart</span>`; bar.before(tb); App.pineDoc = DOC; void S; void day;
}
