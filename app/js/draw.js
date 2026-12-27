// Outils de dessin sur le chart : lignes, zones, Fibonacci, positions, outils ICT. Enregistrés par marché.
(function (g) {
  'use strict';
  const MB = g.MB, F0 = '12px "Red Hat Text", system-ui, sans-serif', F = '12px "Red Hat Text", system-ui, sans-serif', BF = '600 12px "Red Hat Text", system-ui, sans-serif';
  // clé : [nom, nombre de points, couleur, icône]
  MB.TOOLS = {
    trend: ['Ligne de tendance', 2, '#4c8dff', 'M5 19L19 5'], hline: ['Ligne horizontale', 1, '#4c8dff', 'M3 12h18'], vline: ['Ligne verticale', 1, '#8b96ab', 'M12 3v18'], rect: ['Rectangle', 2, '#4c8dff', 'M4 7h16v10H4z'], fib: ['Fibonacci', 2, '#d28e05', 'M4 5h16M4 10h16M4 14h16M4 19h16'],
    long: ['Position long', 1, '#089981', 'M4 4h16v9H4zM4 13h16v6H4zM12 11V6M9.5 8.5L12 6l2.5 2.5'], short: ['Position short', 1, '#f23645', 'M4 4h16v6H4zM4 10h16v9H4zM12 12v5M9.5 14.5L12 17l2.5-2.5'], text: ['Texte', 1, '#8b96ab', 'M5 6h14M12 6v13'], brush: ['Pinceau', 0, '#4c8dff', 'M4 20c4 0 4-4 7-7l7-8 2 2-8 7c-3 3-3 6-8 6z'], measure: ['Mesure', 2, '#8b96ab', 'M3 15L15 3l6 6L9 21zM8 10l2 2M11 7l2 2'],
    fvg: ['FVG', 2, '#8b7cf0', 'M4 9h16v6H4zM8 3v6M16 15v6'], ob: ['Order block', 2, '#d28e05', 'M5 6h5v12H5zM10 9h10v6H10z'], liq: ['Liquidité BSL / SSL', 1, '#d28e05', 'M3 6h18M3 18h18M8 14V9M6 11l2-2 2 2'], ote: ['OTE 0,62 à 0,79', 2, '#8b7cf0', 'M4 4h16M4 20h16M4 13h16v4H4z'], pd: ['Premium / Discount', 2, '#8b96ab', 'M4 4h16v16H4zM4 12h16']
  };
  MB.TOOLSETS = [['Dessin', ['trend', 'hline', 'vline', 'rect', 'fib', 'long', 'short', 'text', 'brush', 'measure']], ['ICT', ['fvg', 'ob', 'liq', 'ote', 'pd']]];
  const a2 = (c, a) => c + Math.round(a * 255).toString(16).padStart(2, '0');
  const seg = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / q)) : 0; return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); };
  const FIB = [0, .236, .382, .5, .618, .786, 1], OTE = [0, .5, .62, .705, .79, 1];
  // killzones ICT, heure de New York
  const KZ = (sym) => sym === 'US100' || sym === 'SP500' ? [[1200, 1440, 'Asie', '#e11d48'], [120, 300, 'Londres', '#2563eb'], [510, 660, 'NY AM', '#ea580c'], [810, 960, 'NY PM', '#a855f7']] : [[1200, 1440, 'Asie', '#e11d48'], [120, 300, 'Londres', '#2563eb'], [420, 600, 'New York', '#ea580c'], [600, 720, 'London close', '#a855f7']];

  class Draw {
    constructor(chart, on) { this.c = chart; this.on = on || {}; this.items = []; this.tool = null; this.sel = null; this.hidden = false; this.magnet = false; this.kz = false; this.sym = 'US100'; this.old = []; this.tmp = null; chart.layers.push(this); }
    set(items, sym) { this.items = items || []; this.sym = sym; this.sel = this.tmp = null; this.old = []; this.c.draw(); }
    remember() { this.old.push(JSON.stringify(this.items)); if (this.old.length > 60) this.old.shift(); }
    undo() { if (!this.old.length) return false; this.items = JSON.parse(this.old.pop()); this.sel = null; this.done(); return true; }
    done() { this.on.change?.(this.items); this.on.select?.(this.items.find((q) => q.id === this.sel) || null); this.c.draw(); }
    pick(k) { this.tool = k; this.tmp = null; this.sel = null; this.on.tool?.(k); this.on.select?.(null); this.c.draw(); }
    remove(id) { this.remember(); this.items = this.items.filter((q) => q.id !== id); this.sel = null; this.done(); }
    clear() { if (!this.items.length) return; this.remember(); this.items = []; this.sel = null; this.done(); }
    item() { return this.items.find((q) => q.id === this.sel); }
    pt(x, y) { // écran -> [temps, prix], avec aimant
      const c = this.c, i = Math.round(c.I(x)), t = c.timeAt(i); let p = c.P(y);
      if (this.magnet && i >= 0 && i < c.d.t.length) { let b = null; for (const k of ['o', 'h', 'l', 'c']) { const q = Math.abs(c.Y(c.d[k][i]) - y); if (q < 28 && (!b || q < b[0])) b = [q, c.d[k][i]]; } if (b) p = b[1]; }
      return [t, p];
    }
    xy(p) { return [this.c.X(this.c.indexOf(p[0])), this.c.Y(p[1])]; }
    make(k, p) {
      const it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), k, p, c: MB.TOOLS[k][2] };
      if (k === 'long' || k === 'short') { const c = this.c, s = k === 'long' ? 1 : -1, h = (c.y1 - c.y0) * .1, t1 = c.timeAt(Math.round(c.indexOf(p[0][0]) + Math.max(8, c.pw / c.bw * .16))); it.p = [p[0], [t1, p[0][1] - s * h], [t1, p[0][1] + 2 * s * h]]; }
      if (k === 'liq') { const c = this.c, i = Math.max(0, Math.min(c.d.t.length - 1, Math.round(c.indexOf(p[0][0])))); it.tx = p[0][1] >= (c.d.h[i] + c.d.l[i]) / 2 ? 'BSL' : 'SSL'; }
      return it;
    }
    // ---- gestes (true = le chart ne bouge pas)
    down(x, y, e) {
      const touch = e.pointerType !== 'mouse'; this.touch = touch;
      if (this.tool) {
        const p = this.pt(x, y);
        if (this.tmp?.wait) { this.tmp.it.p[1] = p; this.tmp.wait = false; this.tmp.last = true; return true; }
        const n = MB.TOOLS[this.tool][1]; this.tmp = { it: this.make(this.tool, n === 2 ? [p, [...p]] : [p]), x, y, n }; return true;
      }
      if (this.hidden) return false;
      const it = this.item(), H = it && this.handles(it).findIndex(([a, b]) => Math.hypot(a - x, b - y) < (touch ? 22 : 9));
      if (it && H >= 0) { this.remember(); this.drag = { it, h: H }; return true; }
      const hit = this.hit(x, y, touch ? 14 : 7);
      if (hit) { if (hit.id === this.sel || !touch) { this.remember(); this.drag = { it: hit, x, y, p0: JSON.parse(JSON.stringify(hit.p)), i0: hit.p.map((q) => this.c.indexOf(q[0])) }; } this.sel = hit.id; this.on.select?.(hit); return true; }
      if (this.sel) { this.sel = null; this.on.select?.(null); } return false;
    }
    move(x, y) {
      const q = this.tmp, d = this.drag;
      if (q) { const p = this.pt(x, y); if (q.it.k === 'brush') { const a = this.xy(q.it.p.at(-1)); if (Math.hypot(a[0] - x, a[1] - y) > 3) q.it.p.push([this.free(x), this.c.P(y)]); } else if (q.n === 2) q.it.p[1] = p; else if (q.n === 1) q.it.p = this.make(q.it.k, [p]).p; if (Math.hypot(x - q.x, y - q.y) > 8) q.moved = true; return; }
      if (!d) return; d.moved = true;
      if (d.h !== undefined) this.handle(d.it, d.h, this.pt(x, y));
      else { const di = Math.round((x - d.x) / this.c.bw), dp = this.c.P(y) - this.c.P(d.y); d.it.p = d.p0.map((p, i) => [d.it.k === 'brush' ? p[0] + di * this.c.tf : this.c.timeAt(Math.round(d.i0[i]) + di), p[1] + dp]); }
    }
    free(x) { const c = this.c, i = c.I(x), a = Math.floor(i); return c.timeAt(a) + (i - a) * c.tf; }
    up(x, y, cancel) {
      const q = this.tmp; if (this.drag) { const d = this.drag; this.drag = null; if (d.moved) this.done(); else this.old.pop(); return; }
      if (!q) return; if (cancel) { this.tmp = null; return; }
      if (q.n === 2 && !q.moved && !q.last) { q.wait = true; return; } // premier clic : on attend le deuxième
      this.tmp = null; const it = q.it;
      if (it.k === 'brush' && it.p.length < 3) return;
      if (q.n === 2 && it.p[0][0] === it.p[1][0] && it.p[0][1] === it.p[1][1]) return;
      this.remember(); this.items.push(it); this.sel = it.id; this.tool = null; this.on.tool?.(null); this.done(); if (it.k === 'text') this.on.text?.(it);
    }
    hover(x, y) { if (this.tmp?.wait) this.tmp.it.p[1] = this.pt(x, y); if (this.tool) return 'crosshair'; if (this.hidden) return null; const it = this.item(); if (it && this.handles(it).some(([a, b]) => Math.hypot(a - x, b - y) < 9)) return 'grab'; return this.hit(x, y, 7) ? 'pointer' : null; }
    handles(it) { if (it.k === 'brush') return []; if (it.k === 'hline') return [[this.c.pw / 2, this.c.Y(it.p[0][1])]]; if (it.k === 'vline') return [[this.xy(it.p[0])[0], this.c.H / 2]]; return it.p.map((p) => this.xy(p)); }
    handle(it, h, p) {
      if (it.k === 'long' || it.k === 'short') { const s = it.k === 'long' ? 1 : -1; if (h === 0) it.p[0] = [Math.min(p[0], it.p[1][0] - this.c.tf), (it.p[1][1] - p[1]) * s < 0 && (it.p[2][1] - p[1]) * s > 0 ? p[1] : it.p[0][1]]; else { const k = h === 1 ? -s : s; it.p[h] = [p[0], (p[1] - it.p[0][1]) * k > 0 ? p[1] : it.p[h][1]]; const t = Math.max(p[0], it.p[0][0] + this.c.tf); it.p[1][0] = it.p[2][0] = t; } } else it.p[h] = p;
    }
    hit(x, y, tol) {
      for (let i = this.items.length - 1; i >= 0; i--) {
        const it = this.items[i], P = it.p.map((p) => this.xy(p)), c = this.c, box = (a, b) => x >= Math.min(a[0], b[0]) - tol && x <= Math.max(a[0], b[0]) + tol && y >= Math.min(a[1], b[1]) - tol && y <= Math.max(a[1], b[1]) + tol, edge = (a, b) => box(a, b) && (Math.min(Math.abs(x - a[0]), Math.abs(x - b[0])) < tol || Math.min(Math.abs(y - a[1]), Math.abs(y - b[1])) < tol); let ok = false;
        switch (it.k) {
          case 'trend': ok = seg(x, y, P[0], P[1]) < tol; break; case 'hline': ok = Math.abs(y - P[0][1]) < tol; break; case 'vline': ok = Math.abs(x - P[0][0]) < tol; break; case 'liq': ok = x > P[0][0] - tol && Math.abs(y - P[0][1]) < tol; break;
          case 'brush': for (let k = 1; k < P.length && !ok; k++) ok = seg(x, y, P[k - 1], P[k]) < tol; break; case 'text': ok = x > P[0][0] - 6 && x < P[0][0] + (it.w || 60) && Math.abs(y - P[0][1]) < 14; break;
          case 'long': case 'short': ok = box([P[0][0], P[1][1]], [P[1][0], P[2][1]]); break; case 'rect': ok = edge(P[0], P[1]) || (it.id === this.sel && box(P[0], P[1])); break; default: ok = box(P[0], P[1]);
        }
        if (ok) return it; void c;
      }
      return null;
    }
    // ---- dessin
    under(c, a, b, txt, main) { if (this.news) this.newsAt(c, a, b, main); if (this.newsF) this.newsNext(c, main); if (this.kz) this.zones(c, a, b, txt, main); if (!this.hidden) for (const it of this.items) this.one(c, it, txt, true); }
    over(c, a, b, txt) {
      if (this.hidden && !this.tmp) return; if (!this.hidden) for (const it of this.items) this.one(c, it, txt, false);
      if (this.tmp) { this.one(c, this.tmp.it, txt, true); this.one(c, this.tmp.it, txt, false); }
      const s = !this.hidden && this.item(); if (s) for (const [x, y] of this.handles(s)) { c.fillStyle = this.c.theme.bg; c.strokeStyle = '#4c8dff'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, this.touch ? 7 : 5, 0, 7); c.fill(); c.stroke(); }
    }
    lab(c, s, x, y, col, al) { c.font = BF; c.fillStyle = col; c.textAlign = al || 'left'; c.fillText(s, x, y); c.font = F; }
    one(c, it, txt, back) {
      const ch = this.c, P = it.p.map((p) => this.xy(p)), [x0, y0] = P[0], [x1, y1] = P[1] || P[0], R = ch.pw, fill = (al, a = P[0], b = P[1]) => { c.fillStyle = a2(it.c, al); c.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); }, line = (ax, ay, bx, by, col = it.c, w = 2, dash) => { c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash || []); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); c.setLineDash([]); };
      const L = Math.min(x0, x1), W = Math.max(x0, x1), num = (q) => String(q).replace('.', ',');
      switch (it.k) {
        case 'trend': if (!back) line(x0, y0, x1, y1); break;
        case 'hline': if (!back) line(0, y0, R, y0); break;
        case 'vline': if (!back) line(x0, 0, x0, ch.H, it.c, 1.5, [5, 4]); break;
        case 'liq': if (!back) { line(x0, y0, R, y0, it.c, 1.5); this.lab(c, it.tx || 'BSL', x0 + 6, y0 + (it.tx === 'SSL' ? 11 : -9), txt); } break;
        case 'rect': if (back) fill(.14); else { c.strokeStyle = it.c; c.lineWidth = 1.5; c.strokeRect(L, Math.min(y0, y1), W - L, Math.abs(y1 - y0)); if (it.tx) this.lab(c, it.tx, L + 6, Math.min(y0, y1) + 11, txt); } break;
        case 'fvg': case 'ob': if (back) { fill(.26); line(L, (y0 + y1) / 2, W, (y0 + y1) / 2, a2(it.c, .8), 1, [4, 3]); } else if (W - L > 24) this.lab(c, it.tx || (it.k === 'fvg' ? 'FVG' : 'OB'), L + 6, Math.min(y0, y1) + Math.min(11, Math.abs(y1 - y0) / 2), txt); break;
        case 'fib': case 'ote': { const V = it.k === 'fib' ? FIB : OTE, Y = (v) => y1 + (y0 - y1) * v; if (back) { if (it.k === 'ote') { c.fillStyle = a2(it.c, .24); c.fillRect(L, Math.min(Y(.62), Y(.79)), W - L, Math.abs(Y(.79) - Y(.62))); } else { c.fillStyle = a2(it.c, .07); c.fillRect(L, Math.min(y0, y1), W - L, Math.abs(y1 - y0)); } } else { line(x0, y0, x1, y1, a2(it.c, .6), 1, [4, 4]); for (const v of V) { line(L, Y(v), W, Y(v), v === .5 ? txt : it.c, v === 0 || v === 1 ? 1.5 : 1); if (W - L > 50) { c.fillStyle = txt; c.textAlign = 'left'; c.fillText(num(v) + '  ' + ch.fmt(ch.P(Y(v))), L + 4, Y(v) - 7); } } } break; }
        case 'pd': { const m = (y0 + y1) / 2, t = Math.min(y0, y1), h = Math.abs(y1 - y0) / 2; if (back) { c.fillStyle = 'rgba(242,54,69,.13)'; c.fillRect(L, t, W - L, h); c.fillStyle = 'rgba(8,153,129,.13)'; c.fillRect(L, m, W - L, h); } else { line(L, m, W, m, txt, 1.5, [5, 4]); if (W - L > 70 && h > 16) { this.lab(c, 'Premium', L + 6, t + 11, txt); this.lab(c, 'Discount', L + 6, m + h - 11, txt); } } break; }
        case 'long': case 'short': { const [, s] = P[1], [, t] = P[2], k = Math.abs(it.p[0][1] - it.p[1][1]), g2 = Math.abs(it.p[2][1] - it.p[0][1]); if (back) { c.fillStyle = 'rgba(242,54,69,.2)'; c.fillRect(L, Math.min(y0, s), W - L, Math.abs(s - y0)); c.fillStyle = 'rgba(8,153,129,.2)'; c.fillRect(L, Math.min(y0, t), W - L, Math.abs(t - y0)); } else { line(L, y0, W, y0, txt, 1.5); if (W - L > 60) { this.lab(c, 'RR 1:' + num(Math.round(g2 / k * 100) / 100), L + 6, y0 + (it.k === 'long' ? -10 : 11), txt); c.fillStyle = txt; c.textAlign = 'left'; c.fillText('TP ' + ch.fmt(it.p[2][1]), L + 6, t + (it.k === 'long' ? 11 : -9)); c.fillText('SL ' + ch.fmt(it.p[1][1]), L + 6, s + (it.k === 'long' ? -9 : 11)); } } break; }
        case 'text': if (!back) { c.font = '600 14px "Red Hat Text", system-ui, sans-serif'; c.fillStyle = it.c === '#8b96ab' ? txt : it.c; c.textAlign = 'left'; const s = it.tx || 'Texte'; it.w = c.measureText(s).width + 6; c.fillText(s, x0, y0); c.font = F; } break;
        case 'brush': if (!back) { c.strokeStyle = it.c; c.lineWidth = 2; c.lineJoin = c.lineCap = 'round'; c.beginPath(); P.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); c.lineCap = 'butt'; } break;
        case 'measure': if (back) fill(.16); else { const dp = it.p[1][1] - it.p[0][1], n = Math.round(ch.indexOf(it.p[1][0]) - ch.indexOf(it.p[0][0])), m = Math.abs(it.p[1][0] - it.p[0][0]), s = `${dp >= 0 ? '+' : ''}${ch.fmt(dp)} (${(dp / it.p[0][1] * 100).toFixed(2).replace('.', ',')} %), ${n} bougies, ${m < 60 ? m + ' min' : m < 2880 ? Math.round(m / 6) / 10 + ' h' : Math.round(m / 144) / 10 + ' j'}`.replace('.', ','); line(x0, y0, x0, y1, it.c, 1.5); line(x0, y1, x1, y1, it.c, 1.5); c.font = BF; const w = c.measureText(s).width + 14, bx = Math.max(4, Math.min(R - w - 4, (x0 + x1) / 2 - w / 2)), by = y1 + (y1 < y0 ? -28 : 8); c.fillStyle = '#33405c'; c.beginPath(); c.roundRect(bx, by, w, 20, 4); c.fill(); this.lab(c, s, bx + 7, by + 10.5, '#fff'); } break;
      }
    }
    newsAt(c, a, b, main) { // un trait à l'heure de chaque news
      const ch = this.c, T = ch.d.t; if (ch.tf > 240 || b < a) return; let last = -99;
      for (const [t, k] of MB.newsBetween(T[a], T[b] + ch.tf - 1)) { if (this.newsK && !this.newsK.includes(k)) continue; const i = MB.find(T, t + 1) - 1; if (i < 0 || t >= T[i] + Math.max(ch.tf, 90)) continue; const x = ch.X(i); c.strokeStyle = a2('#d9a514', .75); c.lineWidth = 1; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, main); c.stroke(); c.setLineDash([]); if (x - last < 46) continue; last = x; c.font = BF; const w = c.measureText(k).width + 12; c.fillStyle = '#5a4300'; c.beginPath(); c.roundRect(x - w / 2, main - 50, w, 19, 4); c.fill(); c.fillStyle = '#ffe08a'; c.textAlign = 'center'; c.fillText(k, x, main - 40); }
    }
    newsNext(c, main) { // news à venir : un rond en bas, à droite de la dernière bougie. after = heures des prochaines bougies (sans leurs prix)
      const ch = this.c, T = ch.d.t, n = T.length, t0 = T[n - 1] + ch.tf; if (ch.tf > 240) return; const F = this.after, R = ch.I(ch.pw), end = F ? F[Math.min(F.length - 1, Math.ceil(R))] : ch.timeAt(Math.ceil(R)); let last = -99; if (!(end > t0 - ch.tf)) return;
      for (const [t, k] of MB.newsBetween(ch.cut ?? t0, end)) { if (this.newsK && !this.newsK.includes(k)) continue; const x = ch.X(F ? MB.find(F, t + 1) - 1 : ch.indexOf(t)); if (x < 0 || x > ch.pw || x - last < 24) continue; last = x; const q = MB.NEWSN[k][1]; c.fillStyle = { US: '#3f6fd8', UE: '#7a5cd6', UK: '#c2415a' }[q]; c.beginPath(); c.arc(x, main - 15, 11, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '700 10px "Red Hat Text", system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(q, x, main - 14.5); if (ch.bw > 0) { c.font = '600 11px "Red Hat Text", system-ui, sans-serif'; c.fillStyle = '#8b96ab'; c.fillText(k, x, main - 34); } c.font = F0; }
    }
    zones(c, a, b, txt, main) {
      const ch = this.c, d = ch.d; if (ch.tf > 60 || ch.bw * (60 / ch.tf) < 7) return;
      for (const [f, t, n, col] of KZ(this.sym)) { let s = null; const put = (e) => { const x = ch.X(s) - ch.bw / 2, w = ch.X(e) + ch.bw / 2 - x; c.fillStyle = a2(col, .1); c.fillRect(x, 0, w, main); if (w > 46) { c.fillStyle = txt; c.font = F; c.textAlign = 'center'; c.fillText(n, x + w / 2, main - 12); } s = null; };
        for (let i = a; i <= b; i++) { const m = (((d.t[i] + MB.nyOffset(d.t[i])) % 1440) + 1440) % 1440, on = m >= f && m < t; if (on && s === null) s = i; if (!on && s !== null) put(i - 1); } if (s !== null) put(b); }
    }
    axis(c, pw) { if (this.hidden) return; for (const it of this.items) if (it.k === 'hline' || (it.id === this.sel && it.k !== 'brush')) for (const p of it.k === 'hline' ? [it.p[0]] : it.p) this.c.tag(c, pw, this.c.Y(p[1]), this.c.fmt(p[1]), '#33405c'); }
  }
  MB.Draw = Draw;
})(self);
