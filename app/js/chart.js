// Chart : bougies, zoom, déplacement, réticule, dessins du code Pine et trades. Tout est dessiné sur un seul canvas.
(function (g) {
  'use strict';
  const MB = g.MB;
  const FONT = '12px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif', BOLD = '600 12px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif';
  const MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const p2 = (x) => (x < 10 ? '0' : '') + x;
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10; };
  const PSTEP = [1, 2, 2.5, 5, 10];
  const TSTEP = [1, 5, 15, 30, 60, 120, 180, 240, 360, 720, 1440, 2880, 7200, 10080, 43200, 129600, 525600];

  // logo MezLab dans le coin du bas, transparent et derrière les bougies : il ne cache jamais le prix
  const LG = {}, STAR = 'M256 8L328.6 80.6H431.4V183.4L504 256L431.4 328.6V431.4H328.6L256 504L183.4 431.4H80.6V328.6L8 256L80.6 183.4V80.6H183.4z', EM = 'M138 153H194L256 244L318 153H374V359H318V230L256 321L194 230V359H138zM158 118H174V394H158zM338 106H354V374H338z';
  const mark = (col, px) => { const k = col + px; if (LG[k]) return LG[k]; const v = document.createElement('canvas'), g = v.getContext('2d'); v.width = v.height = px; g.scale(px / 512, px / 512); g.fillStyle = col; g.fill(new Path2D(STAR)); g.globalCompositeOperation = 'destination-out'; g.fill(new Path2D(EM)); return LG[k] = v; };
  class Chart {
    constructor(el, on) {
      this.el = el; this.on = on || {}; this.cv = document.createElement('canvas'); this.cx = this.cv.getContext('2d');
      this.cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none'; this.cv.tabIndex = 0;
      this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', 'Chart en bougies. Flèches : se déplacer. Plus et moins : zoomer.');
      el.appendChild(this.cv);
      this.d = null; this.bw = 8; this.right = 0; this.auto = true; this.y0 = 0; this.y1 = 1; this.cross = null; this.trades = []; this.sel = null;
      this.ov = null; this.show = { lines: true, zones: true, trades: true }; this.tz = 'America/New_York'; this.dec = 2;
      this.theme = { bg: '#161824', up: '#ffffff', ub: '#ffffff', dn: '#2962ff', grid: false };
      this.axW = 66; this.axH = 26; this.msg = ''; this.layers = []; this.cut = null; this.hideDate = false; this.panes = []; this.paneK = .2;
      this.v = { ty: 'c', sc: 'n', inv: false, lp: true, hl: false, sep: false, plus: false, lc: '#4c8dff' }; this.ghost = null; // vue : type de chart, échelle, repères
      new ResizeObserver(() => this.size()).observe(el); this.size(); this.events();
    }
    size() {
      const r = this.el.getBoundingClientRect(), k = Math.min(3, g.devicePixelRatio || 1);
      if (!r.width || !r.height) return;
      const w0 = this.W; this.W = r.width; this.H = r.height; this.k = k;
      this.cv.width = Math.round(r.width * k); this.cv.height = Math.round(r.height * k);
      if (!w0 && this.d) this.end();
      this.draw(true);
    }
    // ---- données
    // charts sans le temps (Renko, Kagi…) : raw = vraies bougies, d = briques. Refait seulement si une bougie ou le réglage change
    shape(d) { const v = this.v; if (!d || !MB.SPE?.[v.ty]) { this.raw = null; this.ri = null; return d; } const n = d.t.length, k = [v.ty, v.bx?.[v.ty] || 0, d.t.byteOffset, n, d.h[n - 1], d.l[n - 1], d.c[n - 1]].join(), m = this._sh; let q = m && m.k === k && m.b === d.t.buffer ? m.q : null; if (!q) { q = MB.trans(d, v.ty, v.bx?.[v.ty]); this._sh = { k, b: d.t.buffer, q }; } this.raw = d; this.ri = q.ri; return q; }
    setView(v) { const a = this.v, k = (q) => MB.SPE?.[q.ty] ? q.ty + (q.bx?.[q.ty] || 0) : ''; this.v = v; if (k(a) !== k(v) && this.d) { const raw = this.raw || this.d, n = this.d.t.length, end = this.right >= n - 1, t = this.timeAt(Math.min(n - 1, this.right)); this.d = this.shape(raw); if (end) this.end(); else { this.right = this.indexOf(t); this.clamp(); } this.auto = true; this.sel = null; this.idx(); } this.draw(); }
    get lastC() { const d = this.raw || this.d; return d.c[d.c.length - 1]; }
    set(d, tfMin, dec, keep) {
      d = this.shape(d); const old = keep && !this.raw && this.tf === tfMin && this.d?.t.length ? this.d : null, k = old ? MB.find(d.t, old.t[0]) : -1;
      if (old && d.t[k] === old.t[0]) { this.d = d; this.dec = dec; if (k) { this.right += k; this.moved?.(k); for (const l of this.layers) l.moved?.(k); } this.idx(); this.draw(); return; } // plus de passé : l'écran, l'échelle et le geste en cours restent pareils
      const t = keep && this.d ? this.timeAt(this.right) : null;
      this.d = d; this.tf = tfMin; this.dec = dec; this.sel = keep ? this.sel : null;
      if (t != null) this.right = this.indexOf(t); else this.end();
      this.auto = true; this.idx(); this.draw();
    }
    view(d) { this.d = this.shape(d); if (this.raw) this.idx(); this.draw(); } // replay : les mêmes bougies, coupées à l'heure du replay
    follow(back) { const n = this.d.t.length, v = this.pw / this.bw; const r = (this.room || 0) / this.bw; if (n > this.right - Math.max(v * .06, r) || n < this.right - v * (back ? .55 : .95)) this.right = n + Math.max(v * .12, r); }
    end() { if (this.d) { this.right = this.d.t.length + Math.max(Math.min(12, this.pw / this.bw * .12), (this.room || 0) / this.bw); this.draw(); } }
    get pw() { return Math.max(50, (this.W || 300) - this.axW); }
    setOverlay(o) { this.ov = o; this.idx(); this.draw(); }
    setInd(o) { if (!o && !this.oi) return; this.oi = o; this.idx(); this.draw(); } // codes Pine posés comme des indicateurs, en plus du code du backtest
    setTrades(t) { this.trades = t || []; this.sel = null; this.draw(); }
    setTheme(t) { this.theme = t; this.draw(); }
    idx() { // place chaque dessin sur l'index des bougies
      const d = this.d; if (!d) return;
      for (const o of [this.ov, this.oi]) if (o) for (const l of o.lines) for (const s of l.seg) s.i0 = this.start(s);
    }
    // place de la première valeur d'une courbe. Si elle commence avant les bougies du chart : place négative, comptée avec les bougies du code (s.T), ou hors du chart si on ne les a pas encore
    start(s) { const T = (this.raw || this.d).t; return !T.length || s.t >= T[0] ? MB.find(T, s.t) : s.T ? MB.find(s.T, s.t) - MB.find(s.T, T[0]) : Infinity; }
    indexOf(t) {
      const T = this.d.t, n = T.length; if (!n) return 0;
      if (t >= T[n - 1]) return n - 1 + (t - T[n - 1]) / this.tf;
      if (t < T[0]) return (t - T[0]) / this.tf;
      const i = MB.find(T, t); if (T[i] === t) return i;
      return i - 1 + Math.min(1, (t - T[i - 1]) / this.tf) * .999;
    }
    timeAt(i) { const T = this.d.t, n = T.length, q = Math.round(i); return q >= n ? T[n - 1] + (q - n + 1) * this.tf : q < 0 ? T[0] + q * this.tf : T[q]; }
    X(i) { return this.pw - (this.right - i) * this.bw; }
    I(x) { return this.right - (this.pw - x) / this.bw; }
    // échelle : normale, logarithmique (l) ou en pourcentage (p), et à l'envers si inv
    fw(p) { return this.v.sc === 'l' ? Math.log(Math.max(p, 1e-9)) : p; }
    bk(v) { return this.v.sc === 'l' ? Math.exp(v) : v; }
    pct(v) { return (v < 0 ? '−' : v > 0 ? '+' : '') + Math.abs(v).toFixed(2).replace('.', ',') + ' %'; }
    axf(p) { return this.v.sc === 'p' && this.base ? this.pct((p / this.base - 1) * 100) : this.fmt(p); }
    Y(p) { const a = this.fw(this.y0), b = this.fw(this.y1), q = (b - this.fw(p)) / (b - a); return this.top + (this.v.inv ? 1 - q : q) * this.ph; }
    P(y) { const a = this.fw(this.y0), b = this.fw(this.y1), q = (y - this.top) / this.ph; return this.bk(b - (this.v.inv ? 1 - q : q) * (b - a)); }
    goTo(t, t2) { // centre une date (et montre tout un trade si t2 est donné)
      if (!this.d) return;
      const a = this.indexOf(t), b = t2 ? this.indexOf(t2) : a, vis = this.pw / this.bw, need = (b - a) * 1.8 + 20;
      if (need > vis || this.bw < 3) this.bw = Math.max(1.2, Math.min(t2 ? 14 : 8, this.pw / Math.max(need, 40)));
      this.right = (a + b) / 2 + this.pw / this.bw / 2; this.auto = true; this.clamp(); this.draw();
    }
    clamp() { if (!this.d) return; const n = this.d.t.length, v = this.pw / this.bw; this.right = Math.max(Math.min(n + v * .8, this.right), Math.min(n, v * .2)); }
    zoom(f, x) {
      const i = this.I(x), nb = Math.max(.12, Math.min(60, this.bw * f)); this.bw = nb;
      this.right = i + (this.pw - x) / nb; this.clamp(); this.draw();
    }
    // ---- gestes
    events() {
      const c = this.cv, P = new Map(); let mode = null, sx = 0, sy = 0, r0 = 0, moved = false, pinch = 0, ya = 0, yb = 0, hold = 0, touch = false, V = [], fly = 0; const still = () => { cancelAnimationFrame(fly); fly = 0; }; this.moved = (k) => { r0 += k; };
      const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      c.addEventListener('pointerdown', (e) => {
        const [x, y] = pos(e); touch = this.finger = e.pointerType !== 'mouse'; this.shift = e.shiftKey; this.ctrl = e.ctrlKey || e.metaKey; still(); V = []; if (e.button === 1) { e.preventDefault(); this.on.mid?.(x, y); return; } if (e.button === 2) return; c.setPointerCapture?.(e.pointerId); P.set(e.pointerId, [x, y]); moved = false;
        if (P.size === 1 && this.v.plus && this.cross && (touch ? x > this.pw - 40 : x <= this.pw && x > this.pw - 24) && Math.abs(y - this.cross[1]) < (touch ? 22 : 12) && y < this.mainH) { mode = 'plus'; sx = x; sy = this.cross[1]; return; }
        if (P.size === 2) { if (mode === 'ext') this.on.up?.(sx, sy, true); clearTimeout(hold); const [a, b] = [...P.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); mode = 'pinch'; this.cross = null; return; }
        sx = x; sy = y; r0 = this.right; ya = this.y0; yb = this.y1; mode = x > this.pw ? 'price' : y > this.H - this.axH ? 'time' : 'pan'; if (this.edge(y, e.pointerType !== 'mouse')) { mode = 'split'; return; }
        if (mode === 'pan' && this.d && !(this.panes.length && y > this.mainH) && this.on.down?.(x, y, e)) { mode = 'ext'; this.cross = null; this.draw(); return; }
        if (e.pointerType !== 'mouse') { if (this.cross && mode === 'pan') this.cross = null; hold = setTimeout(() => { if (!moved && mode === 'pan') { mode = 'cross'; this.cross = [sx, sy]; this.draw(); } }, 330); }
      });
      c.addEventListener('pointermove', (e) => {
        const [x, y] = pos(e); this.shift = e.shiftKey; this.ctrl = e.ctrlKey || e.metaKey;
        if (P.has(e.pointerId)) P.set(e.pointerId, [x, y]);
        if (!this.d) return;
        if (mode === 'pinch' && P.size === 2) { const [a, b] = [...P.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 10) this.zoom(q / pinch, (a[0] + b[0]) / 2); pinch = q; return; }
        if (mode === 'ext') { this.on.move?.(Math.min(x, this.pw - 1), Math.max(0, Math.min(y, this.H - this.axH)), e); this.draw(); return; }
        if (!mode) { if (e.pointerType === 'mouse') { this.cross = x < this.pw && y < this.H - this.axH ? [x, y] : null; c.style.cursor = this.edge(y) ? 'row-resize' : x > this.pw ? 'ns-resize' : y > this.H - this.axH ? 'ew-resize' : this.on.hover?.(x, y) || 'crosshair'; this.draw(); } return; }
        if (Math.hypot(x - sx, y - sy) > 5) { moved = true; clearTimeout(hold); }
        if (mode === 'split') { const i = this.cutI, q = this.panes[i], u = this.panes[i - 1], a = this.area || 1, b = q.y0 + q.h, z = Math.max(u ? u.y0 + 40 : a * .25, Math.min(b - 40, y)); this.pk = { ...this.pk, [q.id]: (b - z) / a, ...(u ? { [u.id]: (z - u.y0) / a } : {}) }; this.on.split?.(this.pk); this.draw(true); return; } // séparateur : change la hauteur des panneaux
        if (mode === 'cross') { this.cross = [Math.min(x, this.pw - 1), y]; this.draw(); return; }
        if (!moved) return;
        if (mode === 'pan') { V.push([performance.now(), x]); if (V.length > 6) V.shift(); this.right = r0 - (x - sx) / this.bw; if (!this.auto) { const A = this.fw(ya), B = this.fw(yb), k = (y - sy) / this.ph * (B - A) * (this.v.inv ? -1 : 1); this.y0 = this.bk(A + k); this.y1 = this.bk(B + k); } this.cross = e.pointerType === 'mouse' ? [x, y] : null; this.clamp(); this.draw(); }
        else if (mode === 'price') { const f = Math.exp((y - sy) / 200), A = this.fw(ya), B = this.fw(yb), m = (A + B) / 2; this.auto = false; this.y0 = this.bk(m - (m - A) * f); this.y1 = this.bk(m + (B - m) * f); this.draw(); }
        else if (mode === 'time') { this.right = r0; const f = Math.exp((x - sx) / 200); this.bw = Math.max(.12, Math.min(60, (this._b0 ??= this.bw) * f)); this.clamp(); this.draw(); }
      });
      const up = (e) => {
        clearTimeout(hold); P.delete(e.pointerId); this._b0 = undefined;
        if (mode === 'plus') { mode = null; this.on.menu?.(this.pw - 20, sy, e, 'plus'); return; }
        if (mode === 'pan' && moved && P.size === 0 && V.length > 1 && !matchMedia('(prefers-reduced-motion:reduce)').matches) { // élan : le chart continue un peu après le geste
          const a = V[0], z = V[V.length - 1], now = performance.now(); let v = (z[1] - a[1]) / Math.max(1, z[0] - a[0]); if (now - z[0] < 50 && Math.abs(v) > .25) { v = Math.max(-5, Math.min(5, v)); let q = now; const go = (t) => { const dt = Math.min(40, t - q); q = t; this.right -= v * dt / this.bw; const r = this.right; this.clamp(); v *= Math.exp(-dt / 230); this.draw(); fly = Math.abs(v) > .02 && r === this.right ? requestAnimationFrame(go) : 0; }; fly = requestAnimationFrame(go); }
        }
        if (mode === 'ext') { const [x, y] = pos(e); this.on.up?.(x, y); mode = null; this.draw(); return; }
        if (mode === 'pan' && !moved && this.d) { const [x, y] = pos(e); if (this.on.tap?.(x, y)) { mode = null; this.draw(); return; } const t = this.hit(x, y); this.sel = t; this.on.trade?.(t); this.draw(); }
        if (mode === 'pinch' && P.size === 1) { const [q] = [...P.values()]; sx = q[0]; sy = q[1]; r0 = this.right; ya = this.y0; yb = this.y1; mode = 'pan'; moved = true; return; }
        if (!P.size) mode = null;
      };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('pointerleave', () => { if (!mode) { this.cross = null; this.on.cross?.(null); this.draw(); } });
      c.addEventListener('wheel', (e) => {
        e.preventDefault(); still(); if (!this.d) return; const [x] = pos(e);
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { this.right += e.deltaX / this.bw; this.clamp(); this.draw(); } else this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), Math.min(x, this.pw));
      }, { passive: false });
      c.addEventListener('dblclick', (e) => { const [x, y] = pos(e); if (x > this.pw) this.auto = true; else this.on.dbl?.(x, y); this.draw(); });
      c.addEventListener('contextmenu', (e) => { e.preventDefault(); if (touch || !this.d) return; const [x, y] = pos(e); this.on.menu?.(x, y, e, x > this.pw ? 'price' : 'chart'); });
      c.addEventListener('keydown', (e) => {
        if (this.on.keys?.(e)) return; const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (s) { this.right += s * Math.max(1, this.pw / this.bw * .08); this.clamp(); this.draw(); e.preventDefault(); } else if (e.key === '+' || e.key === '=') this.zoom(1.2, this.pw * .7); else if (e.key === '-') this.zoom(1 / 1.2, this.pw * .7); else if (e.key === 'End') this.end();
      });
    }
    edge(y, fat) { const i = this.panes.findIndex((q) => Math.abs(y - q.y0) < (fat ? 11 : 5)); if (i >= 0) this.cutI = i; return i >= 0; }
    hit(x, y) {
      if (!this.show.trades) return null;
      let b = null;
      for (const t of this.trades) {
        const a = this.X(this.indexOf(t.t0)), z = this.X(t.t1 == null ? this.d.t.length : this.indexOf(t.t1));
        if (z < 0) continue; if (a > this.pw) break;
        const lo = Math.min(t.e, t.sl || t.e, t.tp || t.e, t.x ?? t.e), hi = Math.max(t.e, t.sl || t.e, t.tp || t.e, t.x ?? t.e);
        if (x >= a - 8 && x <= z + 8 && y >= this.Y(hi) - 14 && y <= this.Y(lo) + 14) b = t;
      }
      return b;
    }
    last(c, pw, y, s, light, main) {
      const t = this.cdt?.(), h = t ? 33 : 20, y0 = Math.max(0, Math.min(main - h, y - 10)); c.fillStyle = light ? '#131722' : '#434651'; c.fillRect(pw + 1, y0, this.axW - 2, h); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = FONT; c.fillText(s, pw + 6, y0 + 10.5); if (t) { c.globalAlpha = .8; c.fillText(t, pw + 6, y0 + 24); c.globalAlpha = 1; }
      if (t && this.name && pw > 300) { const w = c.measureText(this.name).width + 10; c.fillStyle = light ? '#131722' : '#434651'; c.fillRect(pw - w - 1, y0, w, 20); c.fillStyle = '#fff'; c.fillText(this.name, pw - w + 4, y0 + 10.5); }
    }
    // ---- dessin
    draw(now) { if (now) { cancelAnimationFrame(this.raf); this.raf = 0; this.paint(); } else if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); }); }
    fmt(p) { const s = Math.abs(p).toFixed(this.dec).split('.'); return (p < 0 ? '−' : '') + s[0].replace(/(\d)(?=(\d{3})+$)/g, '$1 ') + (s[1] ? ',' + s[1] : ''); }
    paint() {
      const c = this.cx, W = this.W, H = this.H, T = this.theme; if (!W) return;
      const light = lum(T.bg) > 140, txt = light ? '#131722' : '#b8b8b8', grid = light ? '#e6e9f0' : '#262d3e', line = light ? '#cfd5e1' : '#2c3447';
      c.setTransform(this.k, 0, 0, this.k, 0, 0); c.fillStyle = T.bg; c.fillRect(0, 0, W, H); c.font = FONT; c.textBaseline = 'middle';
      const d = this.d; if (!d || !d.t.length || this.wait) { c.fillStyle = txt; c.textAlign = 'center'; c.fillText(this.wait ? 'Chargement…' : this.msg || '', W / 2, H / 2); return; }
      const pw = this.pw, n = d.t.length, OL = [this.show.lines && this.ov, this.oi].filter(Boolean), OZ = [this.show.zones && this.ov, this.oi].filter(Boolean), sub = OL.some((o) => o.lines.some((l) => l.pane === 1 && l.seg.length));
      const area = H - this.axH, subH = sub ? Math.round(area * .24) : 0, ex = this.panes = this.layers.flatMap((l) => l.panes?.() || []), hs = ex.map((q) => Math.max(40, area * (this.pk?.[q.id] ?? Math.max(56 / area, Math.min(this.paneK, .6 / ex.length))))), sumH = hs.reduce((a, b) => a + b, 0), fit = Math.min(1, area * .75 / (sumH || 1)), eh = hs.map((v) => Math.round(v * fit)), main = this.mainH = area - subH - eh.reduce((a, b) => a + b, 0); this.area = area;
      this.top = 10; this.ph = main - 20;
      const a = Math.max(0, Math.floor(this.I(0)) - 1), b = Math.min(n - 1, Math.ceil(this.I(pw)) + 1);
      if (this.auto) {
        let lo = Infinity, hi = -Infinity;
        for (let i = a; i <= b; i++) { if (d.l[i] < lo) lo = d.l[i]; if (d.h[i] > hi) hi = d.h[i]; }
        if (this.sel) { for (const p of [this.sel.sl, this.sel.tp]) if (Number.isFinite(p)) { lo = Math.min(lo, p); hi = Math.max(hi, p); } }
        if (this.extra) for (const p of this.extra) if (Number.isFinite(p)) { lo = Math.min(lo, p); hi = Math.max(hi, p); }
        if (this.soft && hi > lo) { const m = (hi - lo) * .9, a = lo - m, b = hi + m; for (const p of this.soft) if (p > a && p < b) { lo = Math.min(lo, p); hi = Math.max(hi, p); } } // SL, TP et ordres proches restent visibles
        for (const l of this.layers) { const r = l.range?.(a, b); if (r) { lo = Math.min(lo, r[0]); hi = Math.max(hi, r[1]); } }
        if (lo === Infinity) { lo = this.y0; hi = this.y1; } const A = this.fw(lo), B = this.fw(hi), m = (B - A) * .08 || Math.abs(B) * .001 || 1; this.y0 = this.bk(A - m); this.y1 = this.bk(B + m);
      }
      c.save(); c.beginPath(); c.rect(0, 0, pw, main); c.clip();
      // fond coloré du code
      for (const o of OL) for (const [t, col] of o.bg) { const i = this.indexOf(t); if (i < a || i > b) continue; c.fillStyle = col; c.fillRect(this.X(i) - this.bw / 2, 0, this.bw + .5, main); }
      // grille + échelle des prix
      const base = this.base = d.c[Math.max(0, Math.min(n - 1, Math.ceil(this.I(0))))], labs = this.v.sc === 'p' ? this.ticks((this.y0 / base - 1) * 100, (this.y1 / base - 1) * 100, this.ph).map((v) => base * (1 + v / 100)) : this.ticks(this.y0, this.y1, this.ph), times = this.timeTicks(a, b);
      if (T.grid) { c.strokeStyle = grid; c.lineWidth = 1; c.beginPath(); for (const p of labs) { const y = Math.round(this.Y(p)) + .5; c.moveTo(0, y); c.lineTo(pw, y); } for (const [i] of times) { const x = Math.round(this.X(i)) + .5; c.moveTo(x, 0); c.lineTo(x, main); } c.stroke(); }
      if (this.v.sep && this.tf < 1440 && this.bw * 1440 / this.tf > 26) { c.strokeStyle = light ? 'rgba(60,70,90,.35)' : 'rgba(170,180,200,.3)'; c.lineWidth = 1; c.setLineDash([2, 4]); c.beginPath(); let k = null; for (let i = Math.max(0, a - 1); i <= b; i++) { const q = Math.floor(this.local(d.t[i]) / 1440); if (k !== null && q !== k) { const x = Math.round(this.X(i) - this.bw / 2) + .5; c.moveTo(x, 0); c.lineTo(x, main); } k = q; } c.stroke(); c.setLineDash([]); } // début de chaque jour
      for (const o of OZ) this.zones(c, o, a, b, true);
      for (const l of this.layers) l.under?.(c, a, b, txt, main);
      if (this.show.trades) this.tradeBoxes(c, a, b);
      if (main > 120 && pw > 160) { const z = pw < 420 || main < 260 ? 26 : 34; c.globalAlpha = light ? .3 : .36; c.drawImage(mark(light ? '#17171a' : '#f5f5f3', Math.round(z * this.k)), 12, main - z - 12, z, z); c.globalAlpha = 1; }
      this.body(c, d, a, b, T, main); if (this.v.hl) this.ends(c, d, a, b, txt, main);
      for (const o of OL) { this.plots(c, o, a, b, 0, main); this.shapes(c, o, a, b, main); for (const h of o.h) if (h.pane !== 1) { c.strokeStyle = h.c || txt; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(0, this.Y(h.v)); c.lineTo(pw, this.Y(h.v)); c.stroke(); c.setLineDash([]); } }
      for (const o of OZ) this.zones(c, o, a, b, false);
      if (this.show.trades) this.tradeMarks(c, a, b, T, light);
      for (const l of this.layers) l.over?.(c, a, b, txt, main, light);
      const lp = this.lastC, ly = this.Y(lp); if (this.v.lp) { c.strokeStyle = txt; c.lineWidth = 1; c.setLineDash([1, 4]); c.beginPath(); c.moveTo(0, ly); c.lineTo(pw, ly); c.stroke(); c.setLineDash([]); }
      if (this.ghost != null && !this.cross) { const x = this.X(this.indexOf(this.ghost)); c.strokeStyle = txt; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, main); c.stroke(); c.setLineDash([]); } // même heure que l'autre chart
      c.restore();
      if (sub) this.subPane(c, { lines: OL.flatMap((o) => o.lines), h: OL.flatMap((o) => o.h) }, a, b, main, subH, pw, txt, line);
      let yp = main + subH; ex.forEach((q, k) => { q.y0 = yp; q.h = eh[k]; yp += eh[k]; c.save(); c.beginPath(); c.rect(0, q.y0, pw, q.h); c.clip(); q.draw(c, a, b, pw, txt, light); c.restore(); c.setLineDash([]); c.font = FONT; });
      // axes
      c.fillStyle = T.bg; c.fillRect(pw, 0, this.axW, H); c.fillRect(0, H - this.axH, W, this.axH);
      c.strokeStyle = line; c.lineWidth = 1; c.beginPath(); c.moveTo(0, H - this.axH + .5); c.lineTo(W, H - this.axH + .5); c.stroke();
      c.fillStyle = txt; c.textAlign = 'left'; { let q = -99; for (const p of labs) { const y = this.Y(p); if (y > 8 && y < main - 6 && Math.abs(y - ly) > 16 && !(this.cd && y > ly && y < ly + 32) && Math.abs(y - q) > 15) { /* cd : live, le temps restant est écrit sous le prix */ c.fillText(this.axf(p), pw + 6, y); q = y; } } }
      c.textAlign = 'center'; for (const [i, s, big] of times) { const x = this.X(i); if (x > 18 && x < pw - 14) { c.font = big ? BOLD : FONT; c.fillText(s, x, H - this.axH / 2); } } c.font = FONT;
      if (sub && this._sub) { const q = this._sub; c.textAlign = 'left'; for (const p of this.ticks(q.lo, q.hi, q.h)) { const y = q.Y(p); if (y > q.y0 + 8 && y < q.y0 + q.h - 8) c.fillText(String(Math.abs(p) >= 1000 ? Math.round(p) : +p.toFixed(4)), pw + 6, y); } }
      for (const q of ex) { c.strokeStyle = line; c.lineWidth = 1; c.beginPath(); c.moveTo(0, q.y0 + .5); c.lineTo(W, q.y0 + .5); c.stroke(); c.fillStyle = txt; c.textAlign = 'left'; q.axis(c, pw, txt); }
      if (ly > 0 && ly < main) this.last(c, pw, ly, this.axf(lp), light, main); // étiquette du prix, comme sur TradingView : le prix, le temps qui reste, et le nom du marché à côté
      if (this.show.trades && this.sel) for (const [p, col] of [[this.sel.e, '#2257e7'], [this.sel.sl, '#c81e2e'], [this.sel.tp, '#067a67']]) if (Number.isFinite(p)) this.tag(c, pw, this.Y(p), this.fmt(p), col);
      for (const l of this.layers) l.axis?.(c, pw, main);
      if (this.cross) this.crosshair(c, d, n, pw, H, main, light);
      this.on.view?.(a, b);
    }
    tag(c, x, y, s, col, ink = '#fff') { c.fillStyle = col; c.beginPath(); c.roundRect(x + 1, y - 10, this.axW - 2, 20, 3); c.fill(); c.fillStyle = ink; c.font = BOLD; c.textAlign = 'left'; c.fillText(s, x + 6, y + .5); c.font = FONT; }
    ticks(lo, hi, h) { const raw = (hi - lo) / Math.max(2, h / 50), e = 10 ** Math.floor(Math.log10(raw)), st = PSTEP.find((q) => q * e >= raw) * e, out = []; for (let p = Math.ceil(lo / st) * st; p <= hi && out.length < 60; p += st) out.push(p); return out; }
    local(t) { return t + MB.tzOffset(this.tz, t); }
    timeTicks(a, b) {
      const d = this.d, out = [], need = 74 / this.bw * this.tf; let st = TSTEP.find((q) => q >= need) || 525600, prev = null, lastX = -1e9;
      if (this.tf >= 1440 && st < 1440) st = 1440;
      const key = (L) => st >= 43200 ? (() => { const D = new Date(L * 6e4), m = D.getUTCFullYear() * 12 + D.getUTCMonth(); return Math.floor(m / (st >= 525600 ? 12 : st >= 129600 ? 3 : 1)); })() : Math.floor((st === 10080 ? L - 4 * 1440 : L) / st);
      let pd = null;
      for (let i = Math.max(0, a - 1); i <= b; i++) {
        const L = this.local(this.tf >= 1440 ? d.t[i] + 720 : d.t[i]), k = key(L), day = Math.floor(L / 1440);
        if (prev !== null && k !== prev) {
          const x = this.X(i), D = new Date(L * 6e4);
          if (x - lastX > 58) { const big = day !== pd && pd !== null; if (this.hideDate) { if (st < 1440) out.push([i, p2(D.getUTCHours()) + ':' + p2(D.getUTCMinutes()), big]); lastX = x; pd = day; prev = k; continue; } out.push([i, st >= 43200 ? (D.getUTCMonth() ? MO[D.getUTCMonth()] : String(D.getUTCFullYear())) : big || st >= 1440 ? D.getUTCDate() + ' ' + MO[D.getUTCMonth()] : p2(D.getUTCHours()) + ':' + p2(D.getUTCMinutes()), big || st >= 43200]); lastX = x; pd = day; }
        }
        prev = k; if (pd === null) pd = day;
      }
      return out;
    }
    when(t, short) { if (this.hideDate) { const D = new Date(this.local(t) * 6e4); return this.tf >= 1440 ? 'date cachée' : p2(D.getUTCHours()) + ':' + p2(D.getUTCMinutes()); } const D = new Date(this.local(this.tf >= 1440 ? t + 720 : t) * 6e4), s = D.getUTCDate() + ' ' + MO[D.getUTCMonth()] + ' ' + D.getUTCFullYear(); return this.tf >= 1440 || short ? s : s + ', ' + p2(D.getUTCHours()) + ':' + p2(D.getUTCMinutes()); }
    // ---- types de chart
    ha(d) { // Heikin Ashi : calculé avec le passé seulement, la dernière bougie est refaite à chaque fois
      const n = d.t.length; let q = this._ha; if (!q || q.b !== d.t.buffer || q.f !== d.t.byteOffset) q = this._ha = { b: d.t.buffer, f: d.t.byteOffset, k: 0, o: new Float64Array(n + 512), c: new Float64Array(n + 512) }; if (q.o.length < n) for (const k of ['o', 'c']) { const x = new Float64Array(n + 4096); x.set(q[k]); q[k] = x; }
      for (let i = Math.min(q.k, n - 1); i < n; i++) { q.c[i] = (d.o[i] + d.h[i] + d.l[i] + d.c[i]) / 4; q.o[i] = i ? (q.o[i - 1] + q.c[i - 1]) / 2 : (d.o[i] + d.c[i]) / 2; } q.k = Math.max(0, n - 1); return q;
    }
    body(c, d, a, b, T, main) {
      const ty = this.v.ty; if (ty === 'c' || ty === 'rk' || ty === 'lb' || ty === 'rg') return this.candles(c, d, a, b, T);
      if (ty === 'kg' || ty === 'pf') return this.points(c, d, a, b, T, ty);
      if (ty === 'vc') { if (!d.v || this.bw < 3) return this.candles(c, d, a, b, T); let m = 0; for (let i = a; i <= b; i++) if (d.v[i] > m) m = d.v[i]; for (let i = a; i <= b; i++) { const up = d.c[i] >= d.o[i], w = Math.max(1, this.bw * .96 * (.12 + .88 * d.v[i] / (m || 1))), x = this.X(i), y1 = this.Y(d.o[i]), y2 = this.Y(d.c[i]), p = this.Y(d.h[i]), q = this.Y(d.l[i]), bor = up ? T.ub || T.up : T.db || T.dn; c.fillStyle = (up ? T.uw : T.dw) || bor; c.fillRect(x - .5, Math.min(p, q), 1, Math.max(1, Math.abs(q - p))); c.fillStyle = up ? T.up : T.dn; c.fillRect(x - w / 2, Math.min(y1, y2), w, Math.max(1, Math.abs(y2 - y1))); if (bor !== c.fillStyle && w > 4) { c.strokeStyle = bor; c.lineWidth = 1; c.strokeRect(x - w / 2, Math.min(y1, y2), w, Math.max(1, Math.abs(y2 - y1))); } } return; }
      if (ty === 'co') { const w = Math.max(.7, this.bw * .72), jump = this.bw < .8 ? Math.ceil(.8 / this.bw) : 1, y0 = this.v.inv ? 0 : main; for (const up of [true, false]) { c.fillStyle = up ? T.up === '#ffffff' ? '#089981' : T.up : T.dn; c.beginPath(); for (let i = a; i <= b; i += jump) if ((d.c[i] >= (i ? d.c[i - 1] : d.o[i])) === up) { const y = this.Y(d.c[i]); c.rect(this.X(i) - w / 2, Math.min(y, y0), w, Math.abs(y0 - y)); } c.fill(); } return; }
      if (ty === 'hc') { const j = this.bw < .8 ? Math.ceil(.8 / this.bw) : 1, I = []; for (let i = a; i <= b; i += j) I.push(i); const ln = (v, f) => I.forEach((i, k) => k || f ? c.lineTo(this.X(i), this.Y(v[i])) : c.moveTo(this.X(i), this.Y(v[i]))), U = '#089981', N = '#f23645'; for (const [v, k] of [[d.h, U], [d.l, N]]) { c.beginPath(); ln(v); for (let z = I.length - 1; z >= 0; z--) c.lineTo(this.X(I[z]), this.Y(d.c[I[z]])); c.closePath(); c.fillStyle = k + '2e'; c.fill(); c.beginPath(); ln(v); c.strokeStyle = k; c.lineWidth = 1; c.stroke(); } c.beginPath(); ln(d.c); c.strokeStyle = this.v.lc; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(); return; }
      if (ty === 'ha') { const q = this.ha(d), n = d.t.length, h = new Float64Array(b - a + 1), l = new Float64Array(b - a + 1); for (let i = a; i <= b; i++) { h[i - a] = Math.max(d.h[i], q.o[i], q.c[i]); l[i - a] = Math.min(d.l[i], q.o[i], q.c[i]); } void n; const of = (v) => new Proxy(v, { get: (z, k) => z[k - a] }); return this.candles(c, { o: q.o, c: q.c, h: of(h), l: of(l) }, a, b, T); }
      const w = this.bw, jump = w < .8 ? Math.ceil(.8 / w) : 1, X = (i) => this.X(i), wide = Math.max(1, w > 4 ? Math.floor(w * .72) : w * .7);
      if (ty === 'b' || ty === 'hl') { if (w < 1.6) return this.candles(c, d, a, b, T); for (const up of [true, false]) { c.fillStyle = up ? T.uw || T.ub || T.up : T.dw || T.dn; c.beginPath(); const k = Math.max(1, Math.min(3, Math.round(w * .16))); for (let i = a; i <= b; i++) if ((d.c[i] >= d.o[i]) === up) { const x = X(i), y1 = this.Y(d.h[i]), y2 = this.Y(d.l[i]), t = Math.min(y1, y2), h = Math.max(1, Math.abs(y2 - y1)); if (ty === 'hl') c.rect(x - wide / 2, t, wide, h); else { c.rect(x - k / 2, t, k, h); c.rect(x - wide / 2, this.Y(d.o[i]) - k / 2, wide / 2, k); c.rect(x, this.Y(d.c[i]) - k / 2, wide / 2, k); } } c.fill(); } return; }
      if (ty === 'cr') { if (w < 1.6) return this.candles(c, d, a, b, T); for (let i = a; i <= b; i++) { const up = d.c[i] >= (i ? d.c[i - 1] : d.o[i]), col = up ? T.ub || T.up : T.db || T.dn, x = Math.round(X(i)) + .5, y1 = this.Y(d.h[i]), y2 = this.Y(d.l[i]), p = this.Y(Math.max(d.o[i], d.c[i])), q = this.Y(Math.min(d.o[i], d.c[i])), t = Math.min(p, q), h = Math.max(1, Math.abs(q - p)); c.strokeStyle = c.fillStyle = col; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y1); c.lineTo(x, p); c.moveTo(x, q); c.lineTo(x, y2); c.stroke(); if (d.c[i] >= d.o[i] && w > 3) c.strokeRect(x - wide / 2, t, wide, h); else c.fillRect(x - wide / 2, t, wide, h); } return; }
      const path = (close) => { c.beginPath(); let py = 0; for (let i = a, k = 0; i <= b; i += jump, k++) { const x = X(i), y = this.Y(d.c[i]); if (!k) c.moveTo(x, y); else { if (ty === 's') c.lineTo(x, py); c.lineTo(x, y); } py = y; } if (jump > 1) c.lineTo(X(b), this.Y(d.c[b])); if (close != null) { c.lineTo(X(b), close); c.lineTo(X(a), close); c.closePath(); } }, col = this.v.lc; c.lineJoin = 'round'; c.lineWidth = 2;
      if (ty === 'bl') { const y0 = this.top + this.ph / 2, U = T.up === '#ffffff' ? '#089981' : T.up, N = T.dn === '#2962ff' || T.dn === '#111318' ? '#f23645' : T.dn; for (const [t, h, k] of [[0, y0, U], [y0, main - y0, N]]) { c.save(); c.beginPath(); c.rect(0, t, this.pw, h); c.clip(); path(y0); c.fillStyle = k + '2e'; c.fill(); path(); c.strokeStyle = k; c.stroke(); c.restore(); } c.strokeStyle = 'rgba(139,150,171,.7)'; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(0, y0); c.lineTo(this.pw, y0); c.stroke(); c.setLineDash([]); return; }
      if (ty === 'a') { const g2 = c.createLinearGradient(0, 0, 0, main); g2.addColorStop(0, col + '66'); g2.addColorStop(1, col + '05'); path(main); c.fillStyle = g2; c.fill(); }
      path(); c.strokeStyle = col; c.stroke(); if (ty === 'lm' && w > 5) { c.fillStyle = col; const r = Math.min(4, w * .3); for (let i = a; i <= b; i++) { c.beginPath(); c.arc(X(i), this.Y(d.c[i]), r, 0, 7); c.fill(); } }
    }
    points(c, d, a, b, T, ty) { // Kagi : trait épais au-dessus du dernier sommet, fin sous le dernier creux. Point & Figure : colonnes de X et de O
      const U = T.up === '#ffffff' && lum(T.bg) > 140 ? '#089981' : T.up, N = T.dn, w = this.bw; if (ty === 'kg') {
        let thick = false; const s = Math.max(0, a - 60), g2 = []; for (let i = s; i <= b; i++) { const o = d.o[i], e = d.c[i], up = e > o, sh = i > 1 ? up ? d.h[i - 1] : d.l[i - 1] : null, P = []; if (sh != null && (up ? e > sh && !thick : e < sh && thick)) { P.push([o, sh, thick]); thick = up; P.push([sh, e, thick]); } else P.push([o, e, thick]); g2.push([i, P]); }
        for (const [i, P] of g2) { if (i < a) continue; const x = this.X(i); for (const [p, q, t] of P) { c.strokeStyle = t ? U : N; c.lineWidth = t ? 3 : 1.5; c.beginPath(); c.moveTo(x, this.Y(p)); c.lineTo(x, this.Y(q)); c.stroke(); } if (i < b) { const t = P[P.length - 1][2], y = this.Y(d.c[i]); c.strokeStyle = t ? U : N; c.lineWidth = t ? 3 : 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(this.X(i + 1), y); c.stroke(); } } return;
      }
      const bx = d.box, h = Math.abs(this.Y(0 + this.y0) - this.Y(this.y0 + bx)), r = Math.min(w * .42, h * .42); c.lineWidth = r > 5 ? 2 : 1.2; for (let i = a; i <= b; i++) { const up = d.c[i] > d.o[i], x = this.X(i), lo = Math.min(d.o[i], d.c[i]), hi = Math.max(d.o[i], d.c[i]); c.strokeStyle = c.fillStyle = up ? U : N; if (r < 1.6) { const y1 = this.Y(hi), y2 = this.Y(lo); c.fillRect(x - w * .35, Math.min(y1, y2), Math.max(1, w * .7), Math.max(1, Math.abs(y2 - y1))); continue; } c.beginPath(); for (let p = lo, k = 0; p < hi + bx * .5 && k < 400; p += bx, k++) { const y = this.Y(p); if (up) { c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x - r, y + r); c.lineTo(x + r, y - r); } else { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); } } c.stroke(); }
    }
    ends(c, d, a, b, txt, main) { // plus haut et plus bas visibles
      let H = -1, L = -1; for (let i = Math.max(a, Math.ceil(this.I(0))); i <= Math.min(b, Math.floor(this.I(this.pw))); i++) { if (H < 0 || d.h[i] > d.h[H]) H = i; if (L < 0 || d.l[i] < d.l[L]) L = i; } if (H < 0) return; c.font = BOLD; c.fillStyle = c.strokeStyle = txt; c.lineWidth = 1;
      for (const [i, p, s] of [[H, d.h[H], 'Haut '], [L, d.l[L], 'Bas ']]) { const x = this.X(i), y = Math.max(8, Math.min(main - 8, this.Y(p))), r = x < this.pw / 2 ? 1 : -1; c.beginPath(); c.moveTo(x + 3 * r, y); c.lineTo(x + 24 * r, y); c.stroke(); c.textAlign = r > 0 ? 'left' : 'right'; c.fillText(s + this.fmt(p), x + 28 * r, y); } c.font = FONT;
    }
    candles(c, d, a, b, T) {
      const w = this.bw;
      if (w < 1.6) { // très dézoomé : une colonne par pixel
        c.fillStyle = T.dn === '#ffffff' ? T.up : T.dn; let px = null, hi = 0, lo = 0, o = 0, cl = 0; const up = [], dn = [];
        const put = () => { if (px !== null) (cl >= o ? up : dn).push([px, this.Y(hi), this.Y(lo)]); };
        for (let i = a; i <= b; i++) { const x = Math.floor(this.X(i)); if (x !== px) { put(); px = x; hi = d.h[i]; lo = d.l[i]; o = d.o[i]; } else { if (d.h[i] > hi) hi = d.h[i]; if (d.l[i] < lo) lo = d.l[i]; } cl = d.c[i]; }
        put(); for (const [L, col] of [[up, T.ub || T.up], [dn, T.dn]]) { c.fillStyle = col; for (const [x, y1, y2] of L) c.fillRect(x, Math.min(y1, y2), 1, Math.max(1, Math.abs(y2 - y1))); }
        return;
      }
      const body = Math.max(1, w > 4 ? Math.floor(w * .72) : w * .7), hb = body / 2, snap = (x) => Math.round(x * this.k) / this.k;
      for (const up of [true, false]) {
        const col = up ? T.up : T.dn, bor = up ? T.ub || T.up : T.db || T.dn;
        c.fillStyle = (up ? T.uw : T.dw) || bor; c.beginPath();
        for (let i = a; i <= b; i++) if ((d.c[i] >= d.o[i]) === up) { const x = snap(this.X(i)), y1 = this.Y(d.h[i]), y2 = this.Y(d.l[i]); c.rect(x - .5, Math.min(y1, y2), 1, Math.max(1, Math.abs(y2 - y1))); }
        c.fill(); c.fillStyle = col; c.beginPath();
        for (let i = a; i <= b; i++) if ((d.c[i] >= d.o[i]) === up) { const x = snap(this.X(i)), y1 = this.Y(Math.max(d.o[i], d.c[i])), y2 = this.Y(Math.min(d.o[i], d.c[i])); c.rect(snap(x - hb), Math.min(y1, y2), body, Math.max(1, Math.abs(y2 - y1))); }
        c.fill(); if (bor !== col && w > 4) { c.strokeStyle = bor; c.lineWidth = 1; c.stroke(); }
      }
    }
    plots(c, ov, a, b, pane, H, Y) {
      Y = Y || ((p) => this.Y(p));
      for (const l of ov.lines) {
        if ((l.pane || 0) !== pane) continue;
        const dots = /circle|cross/.test(l.style), hist = /hist|column/.test(l.style), brk = /br/.test(l.style), stepL = /step/.test(l.style);
        c.lineWidth = Math.min(4, l.w || 1); c.lineJoin = 'round';
        for (const s of l.seg) {
          const R = this.ri, f = R ? a : Math.max(a, s.i0), t = R ? b : Math.min(b, s.i0 + s.v.length - 1); if (f > t) continue;
          const jump = this.bw < .8 ? Math.ceil(.8 / this.bw) : 1; let pen = false, col = null, py = 0;
          const flush = () => { if (pen) c.stroke(); pen = false; };
          for (let i = f; i <= t; i += jump) {
            const z0 = (R ? R[i] : i) - s.i0, v = z0 >= 0 ? s.v[z0] : null, k = s.cs ? s.cs[z0] : l.c;
            if (v == null || Number.isNaN(v) || (s.cs && !k)) { if (brk || v == null) flush(); continue; }
            const x = this.X(i), y = Y(v);
            if (dots) { c.fillStyle = k || '#2962ff'; c.beginPath(); c.arc(x, y, Math.max(1.2, (l.w || 1)), 0, 7); c.fill(); continue; }
            if (hist) { c.fillStyle = k || '#2962ff'; const z = Y(0); c.fillRect(x - Math.max(.5, this.bw * .35), Math.min(y, z), Math.max(1, this.bw * .7), Math.max(1, Math.abs(z - y))); continue; }
            if (!pen || k !== col) { const px = pen ? this.X(i - jump) : 0, had = pen; flush(); col = k; c.strokeStyle = k || '#2962ff'; c.beginPath(); if (had) { c.moveTo(px, py); c.lineTo(x, y); } else c.moveTo(x, y); pen = true; } else { if (stepL) c.lineTo(x, py); c.lineTo(x, y); }
            py = y;
          }
          flush();
        }
      }
    }
    shapes(c, ov, a, b, H) {
      if (this.bw < .5) return; c.textAlign = 'center'; const d = this.d;
      for (const [t, loc, sh, col, text, val] of ov.shapes) {
        const i = Math.round(this.indexOf(t)); if (i < a || i > b || i >= d.t.length) continue;
        const below = /below|bottom/i.test(loc), x = this.X(i), y = /abs/i.test(loc) && val != null ? this.Y(val) : /top/i.test(loc) ? 14 : /bottom/i.test(loc) ? H - 14 : below ? this.Y(d.l[i]) + 10 : this.Y(d.h[i]) - 10, s = Math.max(3, Math.min(6, this.bw * .6)), dn = /down/i.test(sh);
        c.fillStyle = col || '#2962ff'; c.beginPath();
        if (/circle/i.test(sh)) c.arc(x, y, s * .7, 0, 7); else if (/square|diamond|cross|flag/i.test(sh)) c.rect(x - s * .7, y - s * .7, s * 1.4, s * 1.4); else if (/char/i.test(sh)) { c.fillText(text || '•', x, y); continue; } else { const q = dn ? -1 : 1; c.moveTo(x, y - q * s); c.lineTo(x - s, y + q * s); c.lineTo(x + s, y + q * s); }
        c.fill(); if (text && this.bw > 3) c.fillText(text, x, y + (below ? 14 : -14));
      }
    }
    zones(c, ov, a, b, back) {
      const H = this.H, cut = ov.live ? null : this.cut, vis = (x1, x2) => x2 >= -50 && x1 <= this.pw + 50;
      if (back) for (const [t1, top, t2, bot, bg, bc, bw, text, tc] of ov.boxes) {
        if (cut != null && t1 >= cut) continue; const x1 = this.X(this.indexOf(t1)), x2 = this.X(this.indexOf(cut != null ? Math.min(t2, cut) : t2)); if (!vis(x1, x2)) continue;
        const y1 = this.Y(top), y2 = this.Y(bot); if (bg) { c.fillStyle = bg; c.fillRect(x1, y1, x2 - x1, y2 - y1); } if (bc && bw) { c.strokeStyle = bc; c.lineWidth = Math.min(3, bw); c.strokeRect(x1, y1, x2 - x1, y2 - y1); }
        if (text && x2 - x1 > 30) { c.fillStyle = lum(this.theme.bg) < 140 && /^#(131722|000000|363a45)/i.test(tc || '#000000') ? '#d5dbe6' : tc; c.textAlign = 'center'; c.fillText(text, (x1 + x2) / 2, (y1 + y2) / 2); }
      } else {
        for (const [t1, p1, t2, p2_, col, w, st] of ov.segs) { if (cut != null && Math.max(t1, t2) >= cut) continue; const x1 = this.X(this.indexOf(t1)), x2 = this.X(this.indexOf(t2)); if (!vis(Math.min(x1, x2), Math.max(x1, x2)) || !col) continue; c.strokeStyle = lum(this.theme.bg) < 140 && col.toLowerCase().startsWith('#131722') ? '#b4bccb' : col; c.lineWidth = Math.min(4, w || 1); c.setLineDash(/dash|dsh/.test(st) ? [6, 4] : /dot/.test(st) ? [2, 3] : []); c.beginPath(); c.moveTo(x1, this.Y(p1)); c.lineTo(x2, this.Y(p2_)); c.stroke(); } c.setLineDash([]);
        if (this.bw < 1.6) return;
        const seen = []; // pendant le backtest manuel, jamais deux textes l'un sur l'autre : le plus récent gagne
        for (const [t, p, text, col, tc, st, yl] of ov.live ? ov.labels.slice().sort((q, r) => r[0] - q[0]) : ov.labels) {
          if (cut != null && t >= cut) continue; const i = this.indexOf(t), x = this.X(i); if (x < -80 || x > this.pw + 80) continue; const q = Math.max(0, Math.min(this.d.t.length - 1, Math.round(i)));
          const L = String(text).split('\n').slice(0, 6), y = /above|ab$/.test(yl) ? this.Y(this.d.h[q]) - 6 : /below|bl$/.test(yl) ? this.Y(this.d.l[q]) + 6 : this.Y(p), s = String(st || ''); if (y < -60 || y > H + 60) continue;
          c.font = '11px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif'; const w = Math.max(...L.map((z) => c.measureText(z).width)) + 10, h = L.length * 13 + 6, none = /none|text_outline/.test(s) || !text;
          let bx = x - w / 2, by = y - h - 5; if (/label_up|lup/.test(s)) by = y + 5; else if (/label_left/.test(s)) { bx = x + 5; by = y - h / 2; } else if (/label_right/.test(s)) { bx = x - w - 5; by = y - h / 2; } else if (/center|lcr/.test(s) || none) by = y - h / 2;
          if (ov.live && text) { if (seen.some((r) => bx < r[2] + 2 && bx + w > r[0] - 2 && by < r[3] + 1 && by + h > r[1] - 1)) continue; seen.push([bx, by, bx + w, by + h]); }
          const alpha = col && col.length === 9 ? parseInt(col.slice(7), 16) : 255; if (!none && col && alpha > 8) { c.fillStyle = col; c.beginPath(); c.roundRect(bx, by, w, h, 3); c.fill(); }
          c.fillStyle = (none || alpha <= 8) && lum(this.theme.bg) < 140 && /^#(131722|000000)/i.test(tc || '#000000') ? '#b4bccb' : tc || '#fff'; c.textAlign = 'center'; L.forEach((z, k) => c.fillText(z, bx + w / 2, by + 10 + k * 13));
        }
        c.font = FONT;
      }
    }
    eachTrade(a, b, f) { for (const t of this.trades) { const i = this.indexOf(t.t0); if (i > b) break; const j = t.t1 == null ? this.d.t.length - 1 : this.indexOf(t.t1); if (j < a) continue; f(t, i, j); } }
    tradeBoxes(c, a, b) {
      this.eachTrade(a, b, (t, i, j) => {
        const x1 = this.X(i) - this.bw / 2, x2 = Math.max(x1 + 2, this.X(j) + this.bw / 2), y = this.Y(t.e), s = this.sel === t;
        for (const [p, col] of [[t.tp, '8,153,129'], [t.sl, '242,54,69']]) if (Number.isFinite(p)) { const z = this.Y(p); c.fillStyle = `rgba(${col},${s ? .3 : .16})`; c.fillRect(x1, Math.min(y, z), x2 - x1, Math.abs(z - y)); }
      });
    }
    tradeMarks(c, a, b, T, light) {
      const small = this.bw < 2.2, ink = light ? '#131722' : '#e8ebf2'; let lastX = -99;
      this.eachTrade(a, b, (t, i, j) => {
        const x1 = this.X(i), x2 = this.X(j), y = this.Y(t.e), buy = t.d > 0;
        if (!small) { c.strokeStyle = ink; c.lineWidth = 1; c.globalAlpha = .75; c.beginPath(); c.moveTo(x1 - this.bw / 2, y); c.lineTo(Math.max(x1 + 2, x2 + this.bw / 2), y); c.stroke(); c.globalAlpha = 1; }
        const q = Math.max(0, Math.min(this.d.t.length - 1, Math.round(i))), k = (buy ? 1 : -1) * (this.v.inv ? -1 : 1), my = this.Y(buy ? this.d.l[q] : this.d.h[q]) + 8 * k, s = small ? 3 : 6;
        if (!small || x1 - lastX > 5) { c.fillStyle = buy ? '#4c8dff' : '#ff8a3d'; c.strokeStyle = T.bg; c.lineWidth = 2; c.beginPath(); c.moveTo(x1, my); c.lineTo(x1 - s, my + k * s * 1.7); c.lineTo(x1 + s, my + k * s * 1.7); c.closePath(); c.stroke(); c.fill(); lastX = x1; }
        if (!small && t.x != null && x2 < this.pw + 40) {
          const win = (t.p ?? 0) > 0, r = Number.isFinite(t.r) ? t.r : null, s2 = (t.how === 'TP' || t.how === 'SL' ? t.how + ' ' : '') + (r != null ? (r > 0 ? '+' : '−') + String(Math.abs(Math.round(r * 100) / 100)).replace('.', ',') + 'R' : (t.pc > 0 ? '+' : '−') + Math.abs(t.pc).toFixed(2).replace('.', ',') + '%');
          c.font = BOLD; const w = c.measureText(s2).width + 12, yx = this.Y(t.x), up = t.x > t.e, by = up ? yx - 23 : yx + 4; c.fillStyle = win ? '#067a67' : '#c81e2e'; c.beginPath(); c.roundRect(x2 - w / 2, by, w, 19, 4); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(s2, x2, by + 10); c.font = FONT;
        }
      });
    }
    subPane(c, ov, a, b, y0, h, pw, txt, line) {
      let lo = Infinity, hi = -Infinity; const L = ov.lines.filter((l) => l.pane === 1);
      for (const l of L) for (const s of l.seg) for (let i = this.ri ? a : Math.max(a, s.i0); i <= (this.ri ? b : Math.min(b, s.i0 + s.v.length - 1)); i++) { const v = s.v[(this.ri ? this.ri[i] : i) - s.i0]; if (v != null && !Number.isNaN(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }
      for (const q of ov.h) if (q.pane === 1) { lo = Math.min(lo, q.v); hi = Math.max(hi, q.v); }
      if (lo === Infinity) return; const m = (hi - lo) * .1 || 1; lo -= m; hi += m; const Y = (p) => y0 + 6 + (hi - p) / (hi - lo) * (h - 12);
      c.save(); c.beginPath(); c.rect(0, y0, pw, h); c.clip(); this.plots(c, ov, a, b, 1, h, Y); for (const q of ov.h) if (q.pane === 1) { c.strokeStyle = q.c || txt; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(0, Y(q.v)); c.lineTo(pw, Y(q.v)); c.stroke(); c.setLineDash([]); } c.restore();
      c.strokeStyle = line; c.beginPath(); c.moveTo(0, y0 + .5); c.lineTo(this.W, y0 + .5); c.stroke(); this._sub = { lo, hi, Y, y0, h };
      
    }
    crosshair(c, d, n, pw, H, main, light) {
      const [x, y] = this.cross, i = Math.max(0, Math.round(this.I(x))), q = Math.min(n - 1, i), cx = this.X(i), col = light ? '#5b6577' : '#8b96ab', cu = this.v.cur;
      if (cu === 'd') { c.fillStyle = col; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); } else if (cu !== 'f') { c.strokeStyle = col; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(cx, 0); c.lineTo(cx, H - this.axH); c.moveTo(0, y); c.lineTo(pw, y); c.stroke(); c.setLineDash([]); }
      if (y < main) { this.tag(c, pw, y, this.axf(this.P(y)), (light ? '#131722' : '#4a4d57')); if (this.v.plus) { const r = this.finger ? 13 : 9, px = pw - r - 3; c.fillStyle = (light ? '#131722' : '#4a4d57'); c.beginPath(); c.arc(px, y, r, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(px - 4, y); c.lineTo(px + 4, y); c.moveTo(px, y - 4); c.lineTo(px, y + 4); c.stroke(); } } else this.panes.find((q) => y >= q.y0 && y < q.y0 + q.h)?.cross(c, pw, y);
      const s = this.when(this.timeAt(i)); c.font = BOLD; const w = c.measureText(s).width + 14, tx = Math.max(w / 2, Math.min(pw - w / 2, cx)); c.fillStyle = (light ? '#131722' : '#4a4d57'); c.beginPath(); c.roundRect(tx - w / 2, H - this.axH + 3, w, 20, 3); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(s, tx, H - this.axH / 2 + .5); c.font = FONT;
      this.on.bar?.(q, d); this.on.cross?.(this.timeAt(i));
    }
  }
  MB.Chart = Chart;
})(self);
