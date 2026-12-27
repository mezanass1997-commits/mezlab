// Image du résultat à partager (1080 × 1350), dessinée dans l'app avec le logo.
{
  const MB = self.MB, App = self.App, { S, $, POPS, esc, nb, sg, TFN, toast, openPop, closePop, day } = App, Store = MB.Store, A = App.acts, X = { d: null, name: true, cv: null, blob: null };
  const V = (n) => getComputedStyle(document.documentElement).getPropertyValue('--' + n).trim(), F = (w, s) => `${w} ${s}px "Red Hat Display", system-ui, sans-serif`;
  const logo = () => [...document.querySelectorAll('.lg0 svg g path')].map((p) => [getComputedStyle(p).fill, new Path2D(p.getAttribute('d'))]);
  function draw(d) {
    const c = document.createElement('canvas'), W = c.width = 1080, H = c.height = 1350, g = c.getContext('2d'), s = d.st, u = s.unit === 'R' ? 'R' : ' %', p = 72; const G = { grey: V('mut'), ink: V('ink'), green: V('up'), gold: V('c1'), red: V('dn'), bg: V('pan') }; g.fillStyle = G.bg; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    const text = (t, x, y, f, col, al = 'left') => { g.font = f; g.fillStyle = col; g.textAlign = al; g.fillText(t, x, y); }, fit = (t, w, sz, max) => { let z = sz; do { g.font = F(w, z); z -= 2; } while (g.measureText(t).width > max && z > 24); return z + 2; };
    g.save(); g.translate(p, 62); g.scale(.195, .195); for (const [f, q] of logo()) { g.fillStyle = f; g.fill(q); } g.restore(); text('MezLab', p + 116, 132, F(700, 46), G.ink); text('Backtest', W - p, 130, F(500, 30), G.grey, 'right');
    const name = X.name ? d.name : 'Ma stratégie'; text(name, p, 262, F(750, fit(name, 750, 64, W - 2 * p)), G.ink); text(`${d.sym}${d.tf ? ', ' + (TFN[d.tf] || d.tf) : ''}, du ${day(d.from)} au ${day(d.to - 1)}`, p, 312, F(500, 31), G.grey);
    const net = sg(s.net, Math.abs(s.net) < 100 ? 1 : 0, u) || '0' + u, ns = fit(net, 800, 168, W - 2 * p); g.letterSpacing = '-4px'; text(net, p - 4, 488, F(800, ns), s.net >= 0 ? G.green : G.red); g.letterSpacing = '0px';
    const E = s.eq, y0 = 560, h = 440, w = W - 2 * p, v = E.map((e) => e[1]), lo = Math.min(0, ...v), hi = Math.max(0, ...v), a = d.from, b = Math.max(E.at(-1)[0], a + 1), PX = (t) => p + (t - a) / (b - a) * w, PY = (z) => y0 + (hi - z) / (hi - lo || 1) * h, col = s.net >= 0 ? G.green : G.red;
    g.beginPath(); g.moveTo(p, PY(0)); for (const e of E) g.lineTo(PX(e[0]), PY(e[1])); g.lineTo(PX(b), PY(0)); g.closePath(); g.globalAlpha = .14; g.fillStyle = col; g.fill(); g.globalAlpha = 1; g.strokeStyle = V('e1'); g.lineWidth = 2; g.beginPath(); g.moveTo(p, PY(0)); g.lineTo(W - p, PY(0)); g.stroke();
    g.beginPath(); g.moveTo(p, PY(0)); for (const e of E) g.lineTo(PX(e[0]), PY(e[1])); g.strokeStyle = col; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
    const K = [[nb(s.n), 'trades'], [nb(s.wr) + ' %', 'réussite'], [s.dd ? sg(-s.dd, s.dd < 100 ? 1 : 0, u) : '0', 'drawdown'], [nb(s.pf, 2), 'profit factor']], q = (w - 54) / 4; K.forEach(([n, l], i) => { const x = p + i * (q + 18); g.fillStyle = G.gold; g.fillRect(x, 1064, q, 4); text(n, x, 1130, F(700, fit(n, 700, 46, q)), G.ink); text(l, x, 1172, F(500, 28), G.grey); });
    text('Résultat du passé, pas une promesse pour la suite.', p, 1278, F(500, 27), G.grey); return c;
  }
  const make = async () => { await document.fonts?.ready; const c = draw(X.d); X.cv = c; $('shI')?.replaceChildren(c); X.blob = await new Promise((ok) => c.toBlob(ok, 'image/png')); };
  const file = () => `MezLab-${(X.name ? X.d.name : 'resultat').normalize('NFD').replace(/[^\w ()-]/g, '').trim().replace(/\s+/g, '-').slice(0, 50) || 'resultat'}.png`, can = () => { if (self.MezAndroid) return true; try { return !self.claude && !!navigator.canShare?.({ files: [new File([X.blob || 'x'], 'x.png', { type: 'image/png' })] }); } catch { return false; } };
  POPS.share = () => ['Image à partager', `<div id="shI" role="img" aria-label="Aperçu de l’image du résultat"></div><button type="button" class="li" role="checkbox" data-act="shName" aria-checked="${X.name}">Montrer le nom de la stratégie<span class="ck"></span></button><button type="button" class="b blue big" data-act="shSave">Télécharger l’image</button>${can() ? '<button type="button" class="b line" data-act="shSend">Partager</button>' : ''}`];
  App.shareImage = (d) => { if (!d?.st?.n) { toast('Il faut au moins un trade fermé pour faire l’image.'); return; } X.d = d; X.blob = null; $('toast').hidden = true; closePop(); openPop('share'); make(); };
  A.share = () => { const R = App.R; if (!R?.sim) { toast('Lance d’abord un backtest.'); return; } App.shareImage({ name: R.name, sym: R.sym, tf: R.tf, from: R.from, to: R.to, st: R.sim.stats }); };
  A.shName = (b) => { X.name = !X.name; b.setAttribute('aria-checked', X.name); make(); };
  A.shSave = async () => { if (X.blob && await App.saveFile(file(), X.blob, 'image/png') && !self.MezAndroid) toast('Image enregistrée.'); };
  A.shSend = async () => { if (self.MezAndroid) { if (X.blob && !await App.device.send('share', file(), X.blob, 'image/png')) toast('Le partage n’est pas possible sur ce téléphone.'); return; } try { await navigator.share({ files: [new File([X.blob], file(), { type: 'image/png' })] }); } catch { /* fermé par l'utilisateur */ } };
}
