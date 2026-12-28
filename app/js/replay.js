// Replay : rejouer le marché bougie par bougie, avec ordres market, limit et stop, sur un ou plusieurs marchés. Et le deuxième chart.
{
  const MB = self.MB, App = self.App, { S, $, esc, nb, sg, toNum, TFN, tfMin, phone, toast, rpc, chart, POPS, openPop, closePop, info, iso, day, dur, cl } = App, Store = MB.Store;
  const at = (a) => a[a.length - 1], dec = () => MB.MARKETS[S.sym].dec, rnd = (p) => +p.toFixed(dec()), f = (p) => chart.fmt(p), inp = (p) => Number.isFinite(p) ? p.toFixed(dec()).replace('.', ',') : '';
  const NAMES = { market: 'market', limit: 'limit', stop: 'stop' }, side = (d) => d > 0 ? 'Buy' : 'Sell', KINDS = [['market', 1], ['limit', 1], ['stop', 1], ['market', -1], ['limit', -1], ['stop', -1]];

  // ---- une vue = un chart dont on coupe le futur
  class View {
    constructor(c) { this.c = c; }
    async load(F, sym, tf, T) {
      this.restore(); this.F = F; this.sym = sym; this.tf = tf; this.w = tfMin(tf); this.fine = +tf < 5 || stepMin() < 5 || T % 5 ? '1' : '5'; this.b0 = this.b1 = null; await this.base(T);
    }
    async base(T) { // bougies fines autour du replay : elles font avancer les ordres et la bougie en cours
      const m = info(this.sym), span = this.fine === '1' ? 40 : 200, a = Math.max(m.from, T - (this.tf === 'M' ? 42 : this.tf === 'W' ? 14 : this.w > 60 ? 6 : 3) * 1440), b = Math.min(m.to + 1, T + span * 1440);
      const n = this.n = (this.n || 0) + 1, d = await rpc(0, { op: 'bars', sym: this.sym, tf: this.fine, years: m.years, from: a, to: b }); if (n !== this.n) return; this.B = d; this.step = +this.fine; this.b0 = a; this.b1 = b;
    }
    need(T) { return !this.B || T < this.b0 + 1440 || (T > this.b1 - 1440 && this.b1 < info(this.sym).to); }
    end(i) { const t = this.F.t; return MB.big(this.tf) ? (i + 1 < t.length ? t[i + 1] : info(this.sym).to + 1) : t[i] + this.w; }
    idx(T) { return Math.max(0, MB.find(this.F.t, T) - 1); }
    restore() { const s = this.old; if (s) { [this.F.h[s.i], this.F.l[s.i], this.F.c[s.i]] = [s.h, s.l, s.c]; if (this.F.v) this.F.v[s.i] = s.v; this.old = null; } }
    show(T, follow) {
      this.restore(); const F = this.F, i = this.idx(T);
      if (T < this.end(i)) { const B = this.B, a = MB.find(B.t, F.t[i]), z = MB.find(B.t, T); if (z > a) { let h = -Infinity, l = Infinity, v = 0; for (let k = a; k < z; k++) { if (B.h[k] > h) h = B.h[k]; if (B.l[k] < l) l = B.l[k]; if (B.v) v += B.v[k]; } this.old = { i, h: F.h[i], l: F.l[i], c: F.c[i], v: F.v?.[i] }; F.h[i] = h; F.l[i] = l; F.c[i] = B.c[z - 1]; if (F.v) F.v[i] = v; } }
      const n = i + 1, d = { step: F.step }; for (const k of ['t', 'o', 'h', 'l', 'c', 'v']) if (F[k]) d[k] = F[k].subarray(0, n); this.c.cut = T; this.c.view(d); if (follow) this.c.follow(); return i;
    }
    leave() { this.restore(); this.c.cut = null; if (this.F) this.c.view(this.F); }
  }
  const V = new View(chart), feeds = {}; // feeds : les autres marchés où il y a un ordre ou une position
  const X = App.replay = { on: false, T: 0, b: null, id: null, play: 0, speed: 1, draft: null, name: '', step: 'auto', syms: [], act: {} };
  const stepMin = () => X.step === 'auto' ? tfMin(S.tf) : tfMin(X.step), feedOf = (sym) => sym === V.sym ? V : feeds[sym], used = () => [...new Set([...X.b.pos, ...X.b.orders].map((q) => q.sym))].filter((q) => q !== V.sym);
  async function feed(sym, T) { // bougies fines d'un autre marché autour de T
    const m = info(sym), a = Math.max(m.from, T - 3 * 1440), b = Math.min(m.to + 1, T + (V.fine === '1' ? 40 : 200) * 1440), B = await rpc(0, { op: 'bars', sym, tf: V.fine, years: m.years, from: a, to: b }); feeds[sym] = { sym, B, b0: a, b1: b, step: +V.fine };
  }
  const short = (sym, T) => { const q = feeds[sym]; return !q || q.step !== +V.fine || T < q.b0 + 1440 || (T > q.b1 - 1440 && q.b1 < info(sym).to); };
  const px = (sym = V.sym) => { const B = feedOf(sym)?.B; if (!B) return NaN; const i = MB.find(B.t, X.T) - 1; return i >= 0 ? B.c[i] : NaN; };
  const setSp = () => { for (const q of [V, ...Object.values(feeds)]) { const B = q.B, i = B?.s ? MB.find(B.t, X.T) - 1 : -1; if (i >= 0) { X.b.sps[q.sym] = B.s[i]; if (q === V) X.b.spread = B.s[i]; } } }; // spread réel à cette minute
  const atr = () => { const d = chart.raw || chart.d; if (!d) return px() * .001; const n = d.t.length; let s = 0, k = 0; for (let i = Math.max(1, n - 14); i < n; i++, k++) s += Math.max(d.h[i] - d.l[i], Math.abs(d.h[i] - d.c[i - 1]), Math.abs(d.l[i] - d.c[i - 1])); return k ? s / k : (d.h[n - 1] - d.l[n - 1]) || px() * .001; };
  const rules = () => Store.c.rules.replay || { L: [], block: true }, live = () => X.b.pos.reduce((a, p) => { const r = X.b.live(p, px(p.sym)); return a + (Number.isFinite(r) ? r * p.usd : 0); }, 0), fs = (sym, p) => { const d = chart.dec; chart.dec = MB.MARKETS[sym].dec; const s = chart.fmt(p); chart.dec = d; return s; };
  Object.assign(X, { px, live, atr, stepMin, V, feedOf, fmt: fs });

  // ---- session
  // o : réglages d'une nouvelle session { name, bal, risk, base, syms, end, chk, hide, keep }
  async function start(T, ses, o = {}) {
    if (!App.INDEX || App.running) { toast(App.running ? 'Attends la fin du calcul.' : 'Les bougies ne sont pas encore chargées.'); return; }
    if (X.on) stop(true); App.live?.stop(true); closePop(); App.unselect?.(); App.openRes(false); const sym = ses ? (MB.MARKETS[ses.cur] ? ses.cur : ses.sym) : o.sym || S.sym, tf = ses?.tf || o.tf || S.tf, m = info(sym); T = Math.max(m.from + 3 * 1440, Math.min(m.to - 60, T)); X.want = T;
    if (sym !== S.sym || tf !== S.tf) App.setSym(sym, tf); else if (+tf < 5 && (!App.bars || T < App.bars.t[0] + 40 * tfMin(tf) || T > App.bars.t.at(-1) - 1440)) App.loadBars(true); if (App.part) toast('Je charge toute l’histoire du marché…', 20000); await App.loaded(); X.want = null; if (!App.bars) return; if (/histoire/.test($('toast').textContent)) $('toast').hidden = true;
    X.id = ses?.id || 'r' + Date.now().toString(36); X.t0 = ses?.t0 || T; X.name = ses?.name || o.name || `Replay ${sym}`; X.main = ses?.sym || sym; X.hide = ses ? !!ses.hide : o.hide ?? X.hide; X.syms = [...new Set([X.main, ...(ses?.syms || o.syms || []), sym])]; X.end = ses ? ses.end || null : o.end || null; X.chk = ses ? ses.chk || null : o.chk || null; X.keep = ses ? !!ses.keep : !!o.keep; X.act = { ...(ses?.act || {}) }; for (const k in feeds) delete feeds[k];
    X.b = new MB.Broker(ses ? { ...ses.b, undo: [] } : { bal: o.bal || S.acc, start: o.bal || S.acc, risk: o.risk || S.risk, base: o.base || 'cur', spread: MB.MARKETS[sym].spread });
    X.b.swapOf = (p, t) => MB.swapOf(p.sym, p.d, p.e, p.t0, t, App.swapOf(p.sym));
    if (ses) { for (const q of [...X.b.trades, ...X.b.pos, ...X.b.orders]) q.sym ||= X.main; for (const t of X.b.trades) if (t.tp == null) t.tp = NaN; }
    X.prev = App.R?.kind ? null : App.R; for (const c of [chart, ...G.L.map((q) => q.c)]) { c.wait = true; c.draw(true); } X.on = true; App.app.dataset.replay = '1'; App.tab = 'acc'; chart.hideDate = X.hide; chart.sel = null; App.legendTrade(null); if (App.app.dataset.page !== 'chart') App.page('chart');
    await V.load(App.bars, S.sym, S.tf, T); X.T = T; for (const q of used()) await feed(q, T).catch(() => {}); setSp(); result(); App.overlay(); await go(T, true, true); chart.wait = false; chart.bw = Math.max(chart.bw, phone() ? 6 : 7); chart.right = chart.d.t.length + chart.pw / chart.bw * .18; chart.auto = true; chart.draw(); await two.sync(); ui(); if (X.keep) save(true); App.replayOn?.(true);
  }
  X.start = start;
  function stop(quiet) {
    if (!X.on) return; pause(); save(true); X.on = false; chart.wait = false; X.draft = null; if (S.sym !== V.sym) V.old = null; chart.extra = chart.soft = null; delete App.app.dataset.replay; chart.hideDate = false; V.leave(); App.ind.stop(); App.R = X.prev; chart.setOverlay(null); chart.setTrades([]); App.overlay(); App.chip(); two.sync(); if (chart.d) App.legend(chart.d.t.length - 1, chart.d); closePop(); if (App.R) App.render(); else App.openRes(false); if (+S.tf < 5) App.loadBars(); App.replayOn?.(false);
    if (!quiet && (X.keep || X.b.trades.length + X.b.pos.length + X.b.orders.length)) toast('Session enregistrée. Tu la retrouves dans Sessions.');
  }
  X.stop = stop;
  // nouvelles bougies : autre timeframe, autre marché de la session, ou suite des bougies de 1 minute
  X.rebase = async (F) => {
    const sw = S.sym !== V.sym; if (sw) { if (V.B && V.sym) feeds[V.sym] = { sym: V.sym, B: V.B, b0: V.b0, b1: V.b1, step: V.step }; X.draft = null; chart.extra = null; if (!X.syms.includes(S.sym)) X.syms = [...X.syms, S.sym]; }
    const near = !sw && chart.d ? chart.right - chart.d.t.length : null, tf = V.tf; V.old = null; X.wait = true; try { await V.load(F, S.sym, S.tf, X.T); } finally { X.wait = false; } if (!X.on) return; delete feeds[S.sym]; chart.set(F, tfMin(S.tf), dec(), true); if (sw) App.loadDraws?.(); setSp(); refresh(true); if (sw || tf !== S.tf || near == null) { chart.right = chart.d.t.length + chart.pw / chart.bw * .18; chart.auto = true; } else chart.right = chart.d.t.length + near; result(); chart.draw(); ui();
  };
  // fenêtre des bougies de 1 et 3 minutes autour du replay : pas besoin de toutes les années
  X.span = () => { const T = X.want ?? (X.on ? X.T : null), m = info(S.sym); return T == null || tfMin(S.tf) >= 5 ? null : [Math.max(m.from, T - (S.tf === '1' ? 40 : 90) * 1440), Math.min(m.to + 1, T + (S.tf === '1' ? 60 : 120) * 1440)]; };
  function save(now) {
    clearTimeout(save.t); const w = () => { if (!X.b || !(X.keep || X.b.trades.length || X.b.pos.length || X.b.orders.length)) return; Store.set('sessions', X.id, { name: X.name, sym: X.main, cur: S.sym, syms: X.syms, tf: S.tf, t0: X.t0, T: X.T, hide: !!X.hide, ...(X.end ? { end: X.end } : {}), ...(X.chk ? { chk: X.chk } : {}), ...(X.keep ? { keep: 1 } : {}), act: X.act, b: X.b.json() }); App.sessionSaved?.(X.id); }; if (now) w(); else save.t = setTimeout(w, 1500);
  }
  X.save = save;
  // temps passé : compté par jour, seulement quand on travaille vraiment sur le replay
  let last = 0; for (const e of ['pointerdown', 'pointermove', 'keydown']) document.addEventListener(e, () => { last = Date.now(); }, { passive: true, capture: true });
  setInterval(() => { if (!X.on || document.hidden || (!X.play && Date.now() - last > 6e4)) return; const n = new Date(), k = new Date(n - n.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); X.act[k] = (X.act[k] || 0) + 5; if (X.act[k] % 180 === 0) save(); }, 5000);
  // résultat de la session, au même format qu'un backtest
  // nk : clé de la note du trade dans le journal (les anciens trades gardent leur ancienne clé)
  X.nk = (t, main) => t.k ? 'k' + t.k : String(Math.round(t.t0)) + (t.d > 0 ? 'b' : 's') + (t.sym && t.sym !== main ? t.sym : '');
  X.run = (ses, id) => { const T = ses.b.trades.map((t) => ({ ...t, tp: t.tp ?? NaN, sym: t.sym || ses.sym, tf: ses.tf, ses: id, nk: X.nk(t, ses.sym), usd0: ses.b.start })); return { kind: 'replay', id, name: ses.name, sym: ses.sym, tf: ses.tf, from: ses.t0, to: Math.max(ses.T, ses.t0 + 60), notes: [], usd: ses.b.bal - ses.b.start, sim: { trades: T, stats: Object.assign(MB.stats(T), { unit: 'R' }), amb: 0, bad: 0 } }; };
  // toutes les sessions réunies, dans l'ordre où elles ont été faites : c'est la progression de l'utilisateur
  X.all = () => {
    const L = Object.entries(Store.c.sessions).filter(([, s]) => s.b.trades.length).map(([id, s]) => ({ id, s, made: parseInt(id.slice(1), 36) || s.at || 0 })).sort((a, b) => a.made - b.made); if (!L.length) return null;
    const ses = L.map(({ id, s, made }) => { const r = X.run(s, id), T = r.sim.trades.filter((t) => t.x != null).map((t) => ({ ...t, r0: t.r, nm: s.name })); return { id, s, made, T, st: MB.stats(T), from: r.from, to: r.to }; }), trades = ses.flatMap((q) => q.T);
    return { ses, trades, st: Object.assign(MB.stats(trades, true), { unit: 'R' }), from: Math.min(...ses.map((q) => q.from)), to: Math.max(...ses.map((q) => q.to)) };
  };
  function result() { const on = (q) => q.sym === S.sym; App.R = X.run({ name: X.name, sym: X.main, tf: S.tf, t0: X.t0, T: X.T, b: X.b }, X.id); chart.trades = App.R.sim.trades.filter(on); App.sel = -1; chart.soft = [...X.b.pos.filter(on).flatMap((p) => [p.e, p.sl, p.tp]), ...X.b.orders.filter(on).flatMap((o) => [o.price, o.sl, o.tp])].filter(Number.isFinite); App.chip(); if (App.resOn()) App.render(); chart.draw(); }

  // ---- le temps
  let busy = false; const refresh = (follow) => { V.show(X.T, follow); two.show(); App.legend(chart.d.t.length - 1, chart.d); App.ind.sync(); App.panel?.('t'); App.ixAlerts?.(); };
  const say = (e) => { const s = e.sym && X.syms.length > 1 ? e.sym + ', ' : e.t?.sym && X.syms.length > 1 ? e.t.sym + ', ' : ''; if (e.k === 'open') toast(`${s}${side(e.d)} ${NAMES[e.type]} rempli à ${fs(e.sym || S.sym, e.e)}.`); if (e.k === 'close') toast(`${s}${e.t.how === 'TP' ? 'TP touché' : e.t.how === 'BE' ? 'Sortie au break-even' : e.t.how === 'SL' ? 'SL touché' : e.t.how === 'trailing' ? 'Trailing stop touché' : 'Trade fermé'} : ${sg(e.t.r, 2, 'R') || '0R'}, ${sg(e.t.usd, 0, ' $') || '0 $'}.`); if (e.k === 'be') toast('SL remonté à l’entrée.'); if (e.k === 'pt') toast(`TP partiel : ${nb((e.q || .5) * 100)} % fermés à ${sg(e.r, 2, 'R')}.`); };
  // avance ou recule jusqu'à T. until(événement) = true : on s'arrête à cette bougie. Retourne true si l'événement est arrivé
  async function go(T, follow, quiet, until) {
    if (busy || X.wait || !chart.d || V.sym !== S.sym || V.tf !== S.tf) return; if (T % 5 && V.fine === '5') { V.fine = '1'; V.B = null; } // une heure comme 14:37 : il faut les bougies de 1 minute, sinon la bougie de 5 minutes montre 3 minutes de trop
    const m = info(S.sym), act = X.b.pos.length + X.b.orders.length, stop = X.end && X.T < X.end ? Math.min(X.end, m.to + 1) : m.to + 1; T = Math.min(T, stop, act && T > X.T ? X.T + (V.fine === '1' ? 36 : 190) * 1440 : Infinity); let hit = false;
    if (V.need(T) || used().some((q) => short(q, T)) || (+S.tf < 5 && T > V.F.t.at(-1) - 1440 && V.F.t.at(-1) < m.to - 1440) || (+S.tf < 5 && T < V.F.t[0] + 1440 && V.F.t[0] > m.from + 1440)) {
      busy = true; try { const from = act ? Math.min(X.T, T) : T; if (+S.tf < 5 && (T > V.F.t.at(-1) - 1440 || T < V.F.t[0] + 1440)) { X.want = T; await App.loadBars(true); X.want = null; } if (V.need(T)) await V.base(from); if (T > V.b1) T = V.b1; for (const q of used()) if (short(q, T)) await feed(q, from); } finally { busy = false; X.want = null; } if (!X.on) return;
    }
    const ev = [], A = MB.activeRules(rules().L); let ch = false;
    if (T > X.T && !quiet) {
      const L = [V, ...used().map((q) => feeds[q]).filter(Boolean)].map((q) => ({ q, B: q.B, i: MB.find(q.B.t, X.T) }));
      for (;;) { // toutes les bougies fines, dans l'ordre du temps, marché par marché
        let b = null; for (const z of L) if (z.i < z.B.t.length && z.B.t[z.i] < T && (!b || z.B.t[z.i] < b.B.t[b.i])) b = z; if (!b) break;
        const { B, i, q } = b, t2 = B.t[i] + q.step; b.i++; if (q === V && App.alerts?.(B.l[i], B.h[i], t2)) { hit = true; T = t2; } if (B.s) { X.b.sps[q.sym] = B.s[i]; if (q === V) X.b.spread = B.s[i]; }
        for (const e of X.b.bar({ t: B.t[i], o: B.o[i], h: B.h[i], l: B.l[i], c: B.c[i] }, t2, A.fri != null && X.b.pos.length ? MB.nextFriday(Math.max(...X.b.pos.map((p) => p.t0)), A.fri) : null, q.sym)) { ev.push(e); if (until?.(e)) { hit = true; T = t2; } }
        if (hit) break;
      }
    } else if (T < X.T) ch = X.b.rewind(T);
    X.T = T; setSp(); refresh(follow !== false);
    for (const e of ev) say(e); for (const e of ev) App.onTrade?.(e);
    if (ev.length || ch) { result(); save(); } else if (App.tab === 'acc' && App.resOn()) App.render(); App.chip(); if (X.draft) preview(); if (T >= stop) { pause(); toast(T >= m.to ? 'Fin des données.' : `Fin de la session « ${X.name} ». Regarde ta performance dans Analyse.`, 7000); }
    return hit;
  }
  // un pas : la bougie du chart, ou un autre pas choisi (1m, 5m, 1h…). Les heures où le marché est fermé sont sautées
  const nextT = () => { const w = stepMin(); if (w === V.w) { const i = V.idx(X.T), e = V.end(i); return X.T < e ? e : V.end(Math.min(i + 1, V.F.t.length - 1)); } const k = X.step, end = (t) => { const a = MB.barStart(S.sym, k, t); return k === 'D' ? MB.barStart(S.sym, k, a + 1440 + 720) : a + w; }; let T = end(X.T); if (V.B) { const i = MB.find(V.B.t, X.T); if (i < V.B.t.length && V.B.t[i] >= T) T = end(V.B.t[i]); } return T; };
  const next = () => go(nextT());
  const prev = () => { pause(); const w = stepMin(); if (w === V.w) { const i = V.idx(X.T); return go(V.F.t[Math.max(1, i)]); } const i = V.B ? MB.find(V.B.t, X.T) - 1 : -1; return go(i > 0 ? Math.min(X.T - 1, MB.barStart(S.sym, X.step, V.B.t[i])) : X.T - w); };
  X.go = go; X.next = next;
  function pause() { clearTimeout(X.play); X.play = 0; ui(); }
  function play() { if (X.play) return pause(); const tick = async () => { await next(); if (X.play) X.play = setTimeout(tick, 1000 / X.speed); }; X.play = setTimeout(tick, 60); ui(); }
  function nextSession() { return X.toHour(570); }
  // prochaine fois qu'il est cette heure à New York, un jour de marché
  X.hourAt = (min, tz) => { const off = (t) => tz ? MB.tzOffset(tz, t) : MB.nyOffset(t); let d = Math.floor((X.T + off(X.T)) / 1440), t; do { t = d * 1440 + min; t -= off(t + 300); d++; } while (t <= X.T || (S.sym !== 'BTCUSD' && closed(t))); return t; };
  const closed = (t) => { const L = t + MB.nyOffset(t), w = new Date(L * 6e4).getUTCDay(), h = ((L % 1440) + 1440) % 1440; return w === 6 || (w === 0 && h < 1020) || (w === 5 && h >= 1020); };
  X.toTime = (t) => { pause(); const i = V.idx(t); return go(+S.tf < 5 && t > V.F.t.at(-1) ? t : t <= V.end(i) || i + 1 >= V.F.t.length ? t : V.F.t[i + 1]); };
  X.toHour = (min, tz) => X.toTime(X.hourAt(min, tz));
  X.untilClose = async () => { pause(); if (!X.b.pos.length && !X.b.orders.length) { toast('Aucune position ni ordre en attente.'); return; } const n = X.b.trades.length; for (let i = 0; i < 12 && X.on; i++) { const t0 = X.T, h = await go(X.T + 30 * 1440, true, false, (e) => e.k === 'close'); if (h || X.T <= t0 || X.b.trades.length > n) return; } toast('Pas de fermeture trouvée. Le replay a avancé jusqu’ici.'); };
  function ui() { for (const b of document.querySelectorAll('[data-act=rPlay]')) { b.firstElementChild.className = 'i ' + (X.play ? 'pause' : 'play'); b.setAttribute('aria-label', X.play ? 'Pause' : 'Lecture'); } for (const b of document.querySelectorAll('[data-act=rSpeed]')) b.textContent = '×' + X.speed; App.replayUi?.(); }
  X.chip = () => { if (!X.on) return; App.replayChip?.(); const b = X.b, o = live(); $('chip').innerHTML = `<i class="i play2"></i><span>Compte <b>${nb(b.bal + o)} $</b> <b class="${cl(b.bal + o - b.start)}">${sg(b.bal + o - b.start, 0, ' $')}</b> <em>${b.pos.length} ouvert${b.pos.length > 1 ? 's' : ''}, ${b.orders.length} en attente</em></span>`; $('rAcc').innerHTML = `${nb(b.bal + o)} $`; const p = px(), r = b.pos.reduce((a, q) => a + (b.live(q, px(q.sym)) || 0), 0); $('tpS').textContent = Number.isFinite(p) ? f(p) : ''; $('tpB').textContent = Number.isFinite(p) ? f(p + b.spread) : ''; $('tpC').hidden = !b.pos.length; $('tpR').textContent = sg(r, 2, 'R') || '0R'; $('tpR').className = cl(r); };

  // ---- ordres
  const broken = () => { const A = MB.activeRules(rules().L); return MB.broken(A, X.T, X.b.trades, X.b.pos, X.b.risk); };
  const ruleName = (k) => { const r = (rules().L || []).find((q) => q.k === k); return MB.RULES[k][0] + (r?.v ? ' : ' + r.v : ''); };
  function setup(type, d) { // prix proposés à partir de l'ATR
    const a = atr(), p = px(), sp = X.b.spread, e = type === 'market' ? (d > 0 ? p + sp : p) : p + (type === 'limit' ? -d : d) * a * 1.2, A = MB.activeRules(rules().L), be = A.be || null, pt = A.pt || null, trail = A.trail || null;
    X.draft = { type, d, sym: S.sym, price: rnd(e), sl: rnd(e - d * 1.5 * a), tp: rnd(e + d * 3 * a), risk: X.draft?.risk ?? X.b.risk, be: X.draft ? X.draft.be : be, pt: X.draft ? X.draft.pt : pt, trail: X.draft ? X.draft.trail : trail, pts: (X.draft?.pts || []).map((z, i) => ({ q: z.q, p: rnd(e + d * 1.5 * a * (i + 1)) })) };
  }
  function preview() { const q = X.draft; if (q?.type === 'market') { const p = px(); q.price = rnd(q.d > 0 ? p + X.b.spread : p); } chart.extra = q ? [q.price, q.sl, q.tp] : null; if (q) calc(); chart.draw(); }
  const calc = () => App.orderCalc?.();
  function place(q) { const br = broken(); if (br.length && rules().block !== false) { toast('Bloqué par ta règle : ' + br.map(ruleName).join(', ')); return false; } const err = X.b.place({ ...q, px: px() }, X.T); if (err) { toast(err); return false; } if (br.length) toast('Attention, règle cassée : ' + br.map(ruleName).join(', ')); result(); save(); return true; }
  Object.assign(X, { broken, ruleName, setup, preview, place, rules, result, rnd, inp, side, NAMES, KINDS });
  // ---- lignes d'ordre sur le chart, déplaçables
  const lines = () => { if (!X.on) return []; const L = [], b = X.b, add = (id, k, p, c, s, on = true) => { if (Number.isFinite(p)) L.push({ id, k, p, c, s, on }); };
    for (const p of b.pos) { if (p.sym !== S.sym) continue; const r = b.live(p, px()); (p.pts || []).forEach((z, i) => add(p.id, 'pt' + i, z.p, '#0b7d6b', `TP ${nb(z.q * 100)} %`)); add(p.id, 'e', p.e, '#2257e7', `${side(p.d)} ${sg(r, 2, 'R') || '0R'}`, false); add(p.id, 'sl', p.sl, '#c81e2e', p.sl === p.e ? 'BE' : 'SL ' + sg((p.sl - p.e) * p.d / Math.abs(p.e - p.sl0) * p.usd * (p.q ?? 1), 0, ' $')); add(p.id, 'tp', p.tp, '#067a67', 'TP ' + sg((p.tp - p.e) * p.d / Math.abs(p.e - p.sl0) * p.usd * (p.q ?? 1), 0, ' $')); }
    for (const o of b.orders) { if (o.sym !== S.sym) continue; const u = (b.base === 'start' ? b.start : b.bal) * o.risk / 100; (o.pts || []).forEach((z, i) => add(o.id, 'pt' + i, z.p, '#0b7d6b', `TP ${nb(z.q * 100)} %`, false)); add(o.id, 'e', o.price, '#2257e7', `${side(o.d)} ${o.type}`); add(o.id, 'sl', o.sl, '#c81e2e', 'SL ' + sg(-u, 0, ' $')); add(o.id, 'tp', o.tp, '#067a67', 'TP ' + sg(u * Math.abs(o.tp - o.price) / Math.abs(o.price - o.sl), 0, ' $')); }
    const q = X.draft; if (q) { const u = (b.base === 'start' ? b.start : b.bal) * q.risk / 100; (q.pts || []).forEach((z, i) => add('d', 'pt' + i, z.p, '#0b7d6b', `TP ${nb(z.q * 100)} %`)); add('d', 'e', q.price, '#5b6f9e', `${side(q.d)} ${q.type} ?`, q.type !== 'market'); add('d', 'sl', q.sl, '#c81e2e', 'SL ' + sg(-u, 0, ' $')); add('d', 'tp', q.tp, '#067a67', 'TP ' + sg(u * Math.abs(q.tp - q.price) / Math.abs(q.price - q.sl), 0, ' $')); }
    return L; };
  X.lines = lines;
  chart.layers.push({ over(c) { for (const l of lines()) { const y = chart.Y(l.p); c.strokeStyle = l.c; c.lineWidth = 1.5; c.setLineDash(l.k === 'e' ? [] : [6, 4]); c.beginPath(); c.moveTo(0, y); c.lineTo(chart.pw, y); c.stroke(); c.setLineDash([]); c.font = '600 12.5px "Red Hat Text", system-ui, sans-serif'; const w = c.measureText(l.s).width + 16, x = chart.pw - w - 8; c.fillStyle = l.c; c.beginPath(); c.roundRect(x, y - 12, w, 24, 4); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(l.s, x + w / 2, y + .5); } }, axis(c, pw) { for (const l of lines()) chart.tag(c, pw, chart.Y(l.p), f(l.p), l.c); } });
  const grab = (x, y, t) => { let b = null; for (const l of lines()) if (l.on) { const q = Math.abs(chart.Y(l.p) - y); if (q < t && (!b || q <= b[0])) b = [q, l]; } return b?.[1]; };
  X.down = (x, y, e) => { const l = X.on && grab(x, y, e.pointerType === 'mouse' ? 8 : 16); if (!l || (e.pointerType !== 'mouse' && x < chart.pw * .45)) return false; X.drag = l; if (l.id !== 'd') X.b.save(X.T - .5); return true; };
  X.move = (x, y) => { const l = X.drag, p = rnd(chart.P(y)); if (l.id === 'd' && l.k[0] === 'p') { X.draft.pts[+l.k[2]].p = p; App.orderCalc?.(true); } else if (l.id === 'd') { const k = { e: 'price', sl: 'sl', tp: 'tp' }[l.k], q = X.draft, o = q.price; q[k] = p; if (l.k === 'e') { q.sl = rnd(q.sl + p - o); q.tp = rnd(q.tp + p - o); } App.orderCalc?.(true); } else X.b.edit(l.id, l.k, p, px()); };
  X.up = () => { const l = X.drag; X.drag = null; if (l?.id !== 'd') { result(); save(); } else preview(); };
  X.hover = (x, y) => X.on && grab(x, y, 8) ? 'ns-resize' : null;

  // ---- actions
  const A = App.acts;
  A.rPick = () => { App.live?.stop(true); closePop(); X.pick = true; toast('Touche la bougie où le replay doit commencer.', 8000); };
  X.tap = (x) => { if (!X.pick) return false; X.pick = false; $('toast').hidden = true; const i = Math.max(0, Math.min(chart.d.t.length - 1, Math.round(chart.I(x)))); X.picked(Math.floor(chart.d.t[i]) + tfMin(S.tf)); return true; };
  A.rHide = (b) => { X.hide = !X.hide; b.setAttribute('aria-checked', X.hide); if (X.on) { chart.hideDate = X.hide; for (const q of G.L) { q.c.hideDate = X.hide; q.c.draw(); } chart.draw(); save(); if (App.resOn()) App.render(); } };
  A.rPlay = play; A.rNext = () => { pause(); next(); }; A.rPrev = prev; A.rStop = () => stop(); X.pause = pause; A.rSession = () => { closePop(); nextSession(); };
  A.rAccount = () => { closePop(); App.tab = 'acc'; App.openRes(!App.resOn()); }; A.rRules = () => { App.openStrat?.('replay', 'rules'); };
  A.quick = (b) => { if (!X.on || !chart.d) return; const keep = X.draft; X.draft = null; setup('market', +b.dataset.d); const q = X.draft; X.draft = keep; if (App.quickRisk) q.risk = App.quickRisk(); if (place(q)) toast(`${side(q.d)} à ${f(X.b.pos.at(-1)?.e ?? q.price)}. SL et TP posés à 1,5 et 3 ATR : déplace leurs lignes si tu veux.`, 6000); };
  A.closeAll = () => { if (!X.on || !X.b.pos.length) return; const n0 = X.b.trades.length; for (const p of [...X.b.pos]) if (Number.isFinite(px(p.sym))) X.b.exit(p.id, px(p.sym), X.T); const L = X.b.trades.slice(n0); toast(`${L.length > 1 ? L.length + ' trades fermés' : 'Trade fermé'} : ${sg(L.reduce((a, t) => a + t.r, 0), 2, 'R') || '0R'}, ${sg(L.reduce((a, t) => a + t.usd, 0), 0, ' $') || '0 $'}.`); result(); save(); };
  const pOf = (b) => X.b.pos.find((q) => q.id === +b.dataset.id), done = () => { result(); save(); };
  A.oCancel = (b) => { X.b.cancel(+b.dataset.id, X.T); done(); }; A.oClose = (b) => { const p = pOf(b); if (p) X.b.exit(p.id, px(p.sym), X.T); done(); }; A.oBeNow = (b) => { const p = pOf(b); X.b.save(X.T - .5); if (p && !X.b.edit(p.id, 'sl', p.e, px(p.sym))) toast('Le prix est trop près de l’entrée.'); done(); }; X.done = done; X.pOf = pOf;
  const cp = App.closePop; App.closed = () => { if (!App.re && X.draft && !document.getElementById('oGo') && !X.hold) { X.draft = null; chart.extra = null; chart.draw(); } }; void cp;
  App.key = (e) => { if (!X.on || App.app.dataset.page !== 'chart' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (App.shortcut?.(e)) return; if (e.key === ' ' && (e.ctrlKey || e.shiftKey)) { e.preventDefault(); A.rNext(); } else if (e.key === ' ') { e.preventDefault(); play(); } else if (e.key === '.' || (e.key === 'ArrowRight' && e.shiftKey)) A.rNext(); else if (e.key === ',' || (e.key === 'ArrowLeft' && e.shiftKey)) prev(); };

  // ---- plusieurs charts, comme sur TradingView. Le chart principal prend la place « active » ; les autres sont des vues avec leur marché et leur timeframe
  // S.grid = { id : disposition, act : place active, cells : [{ sym, tf }], sync : { sym, tf, cross, time }, ix : indicateurs partout }. r2,3 = rangées de 2 puis 3 charts ; c1,2 = colonnes
  const GRIDS = App.GRIDS = [[1, ['r1']], [2, ['r2', 'r1,1']], [3, ['r3', 'r1,1,1', 'c1,2', 'c2,1', 'r1,2', 'r2,1']], [4, ['r2,2', 'r1,1,1,1', 'r4', 'c1,3', 'c3,1', 'r1,3', 'r3,1', 'c1,1,2', 'c2,1,1']], [5, ['r2,3', 'r3,2', 'r5', 'c1,4', 'c4,1', 'r1,4', 'r4,1', 'r1,2,2', 'c1,2,2']], [6, ['r3,3', 'r2,2,2', 'r6', 'r2,4', 'r4,2']], [7, ['r3,4', 'r4,3', 'c1,3,3']], [8, ['r4,4', 'r2,2,2,2', 'r8']], [9, ['r3,3,3', 'r4,5']], [10, ['r5,5', 'r2,2,2,2,2']], [12, ['r4,4,4', 'r3,3,3,3', 'r6,6']], [14, ['r7,7']], [16, ['r4,4,4,4', 'r8,8']]];
  const rects = App.gridRects = (id, turn) => { const L = id.slice(1).split(',').map(Number), row = (id[0] === 'r') !== !!turn, R = []; L.forEach((n, a) => { for (let b = 0; b < n; b++) { const q = [b / n, a / L.length, 1 / n, 1 / L.length]; R.push(row ? q : [q[1], q[0], q[3], q[2]]); } }); return R; };
  const G = App.grid = { L: [], lead: null, max: false }, sizeOf = (id) => id.slice(1).split(',').reduce((a, b) => a + +b, 0), ctx = () => ({ sym: S.sym, tf: S.tf });
  App.gridFix = () => { // remet des réglages propres, et reprend l'ancien « 2 charts »
    let g = S.grid; if (!g?.id || !GRIDS.some((q) => q[1].includes(g.id))) g = S.two ? { id: 'r2', act: 0, cells: [ctx(), { ...S.two }] } : { id: 'r1', act: 0, cells: [ctx()] }; S.two = null; const n = sizeOf(g.id), D = [['US100', 'SP500', 'XAUUSD', 'EURUSD', 'GBPUSD', 'BTCUSD', 'GBPJPY', 'USDCAD', 'USDCHF'], ['15', '60', '240', '5', 'D', '30', '1', '3']], near = { US100: 'SP500', SP500: 'US100', EURUSD: 'GBPUSD', GBPUSD: 'EURUSD' };
    const C = (g.cells || []).filter((q) => q && MB.MARKETS[q.sym] && TFN[q.tf]).slice(0, Math.max(n, 1)); while (C.length < n) { const k = C.length; C.push(k === 1 && near[S.sym] ? { sym: near[S.sym], tf: S.tf } : { sym: S.sym, tf: D[1].find((z) => !C.some((q) => q.sym === S.sym && q.tf === z)) || S.tf }); }
    S.grid = { id: g.id, act: Math.min(n - 1, g.act || 0), cells: C, sync: { sym: false, tf: false, cross: true, time: true, ...g.sync }, ix: g.ix !== false, w: g.w || {} }; S.grid.cells[S.grid.act] = ctx();
  };
  const cell = (i) => S.grid.cells[i], turned = App.gridTurn = (id) => phone() && innerHeight > innerWidth && (id === 'r2' || rects(id).some((q) => q[2] < .49)), setRect = (el, [x, y, w, h]) => { const g = 1.5; el.style.left = `calc(${x * 100}% + ${x > 0 ? g : 0}px)`; el.style.top = `calc(${y * 100}% + ${y > 0 ? g : 0}px)`; el.style.width = `calc(${w * 100}% - ${(x > 0 ? g : 0) + (x + w < .999 ? g : 0)}px)`; el.style.height = `calc(${h * 100}% - ${(y > 0 ? g : 0) + (y + h < .999 ? g : 0)}px)`; };
  // tailles choisies en tirant les séparations : o = rangées (ou colonnes), i = charts de chaque rangée, en parts de 1
  const wOf = (id, turn) => { const L = id.slice(1).split(',').map(Number), k = id + (turn ? 't' : ''), w = S.grid.w[k]; if (w?.o?.length === L.length && w.i.every((a, x) => a.length === L[x])) return w; return { o: L.map(() => 1 / L.length), i: L.map((n) => Array(n).fill(1 / n)) }; };
  const sized = (id, turn) => { const w = wOf(id, turn), row = (id[0] === 'r') !== !!turn, R = [], P = []; let y = 0; w.o.forEach((h, a) => { let x = 0; w.i[a].forEach((v, b) => { R.push(row ? [x, y, v, h] : [y, x, h, v]); x += v; if (b < w.i[a].length - 1) P.push({ a, b, v: row, p: row ? [x, y, 0, h] : [y, x, h, 0] }); }); y += h; if (a < w.o.length - 1) P.push({ a, b: null, v: !row, p: row ? [0, y, 1, 0] : [y, 0, 0, 1] }); }); return [R, P]; };
  function splits(P, one) { // les séparations à tirer ; double clic : parts égales
    for (const e of $('grid').querySelectorAll('.gsp')) e.remove(); if (one) return; for (const q of P) { const e = document.createElement('i'), [x, y, w, h] = q.p; e.className = 'gsp ' + (q.v ? 'v' : 'h'); e.style.cssText = `left:${x * 100}%;top:${y * 100}%;${q.v ? `height:${h * 100}%` : `width:${w * 100}%`}`; e._q = q; $('grid').append(e); }
  }
  $('grid').addEventListener('pointerdown', (e) => { const q = e.target._q; if (!q) return; e.preventDefault(); e.stopPropagation(); const id = S.grid.id, tn = turned(id), k = id + (tn ? 't' : ''), w0 = JSON.parse(JSON.stringify(wOf(id, tn))), r = $('grid').getBoundingClientRect(), A0 = q.b == null ? w0.o : w0.i[q.a], z = q.b == null ? q.a : q.b, sum = A0[z] + A0[z + 1], c0 = q.v ? e.clientX : e.clientY, len = q.v ? r.width : r.height, m = Math.min(sum * .45, 120 / len); let f = 0; const go = (v) => { const d = ((q.v ? v.clientX : v.clientY) - c0) / len, a = Math.max(m, Math.min(sum - m, A0[z] + d)), w = JSON.parse(JSON.stringify(w0)), L = q.b == null ? w.o : w.i[q.a]; L[z] = a; L[z + 1] = sum - a; S.grid.w = { ...S.grid.w, [k]: w }; if (!f) f = requestAnimationFrame(() => { f = 0; lay(true); }); }, up = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); lay(); App.saveSet(); }; addEventListener('pointermove', go); addEventListener('pointerup', up); addEventListener('pointercancel', up); }, true);
  $('grid').addEventListener('dblclick', (e) => { if (!e.target._q) return; const w = { ...S.grid.w }; delete w[S.grid.id]; delete w[S.grid.id + 't']; S.grid.w = w; lay(); App.saveSet(); });
  function lay(live) { // place chaque chart
    const g = S.grid, n = sizeOf(g.id), one = n < 2 || G.max, [R, PS] = sized(g.id, turned(g.id)); if (!live) splits(PS, one); else for (const e of $('grid').querySelectorAll('.gsp')) { const q = PS.find((z) => z.a === e._q.a && z.b === e._q.b), [x, y, w, h] = q.p; e.style.cssText = `left:${x * 100}%;top:${y * 100}%;${q.v ? `height:${h * 100}%` : `width:${w * 100}%`}`; } const box = $('grid'); box.classList.toggle('many', !one); setRect($('main'), one ? [0, 0, 1, 1] : R[g.act]); const free = R.map((_, i) => i).filter((i) => i !== g.act && !one && App.ixLayer), used = new Set(G.L.filter((q) => free.includes(q.i)).map((q) => q.i));
    for (const q of G.L) if (!free.includes(q.i)) q.i = -1; for (const i of free) if (!used.has(i)) { const q = G.L.find((z) => z.i < 0) || G.L[G.L.push(make()) - 1]; q.i = i; } for (const q of [...G.L]) { if (q.i < 0) { q.el.remove(); G.L = G.L.filter((z) => z !== q); continue; } setRect(q.el, R[q.i]); q.el.classList.toggle('sml', R[q.i][2] < .3 || R[q.i][3] < .3); }
    chart.size(); for (const q of G.L) q.c.size();
  }
  let serial = 0; function make() { // un chart de plus
    const el = document.createElement('div'); el.className = 'gc'; el.innerHTML = '<div class="gcv"></div><div class="gh"></div>'; $('grid').append(el); const q = { el, i: -1, id: ++serial };
    q.c = new MB.Chart(el.firstChild, { view: (a) => { if (a < 40 && q.lv) q.lv.older(); if (G.lead === q.c) spread(q.c); if (a < 40 && q.F && !X.on && !S.grid.sync.time && q.from > info(q.sym).from && !q.busy) fill(q, true); }, tap: () => { G.active(q.i); return true; }, cross: (t) => ghost(q.c, t) }); q.c.who = () => q.i >= 0 && S.grid.ix ? cell(q.i) : null; q.c.uid = q.id; q.v = new View(q.c); App.ixLayer(q.c); q.D = new MB.Draw(q.c); q.c.layers.push({ over: (c) => orders(c, q.c, q.sym), axis: (c, pw) => { if (X.on && q.sym === S.sym) for (const l of lines()) q.c.tag(c, pw, q.c.Y(l.p), q.c.fmt(l.p), l.c); } });
    for (const ev of ['pointerdown', 'wheel']) el.addEventListener(ev, () => { G.lead = q.c; }, { capture: true, passive: true }); return q;
  }
  const orders = (c, ch, sym) => { if (!X.on || sym !== S.sym) return; for (const l of lines()) { const y = ch.Y(l.p); c.strokeStyle = l.c; c.lineWidth = 1; c.setLineDash(l.k === 'e' ? [] : [6, 4]); c.beginPath(); c.moveTo(0, y); c.lineTo(ch.pw, y); c.stroke(); c.setLineDash([]); } };
  const opt = (L, v) => L.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join(''), head = (q) => { const { sym, tf } = cell(q.i); q.el.lastChild.innerHTML = `<select data-gs="${q.i}" aria-label="Marché du chart ${q.i + 1}">${opt(Object.keys(MB.MARKETS).map((k) => [k, k]), sym)}</select><select data-gt="${q.i}" aria-label="Timeframe du chart ${q.i + 1}">${opt(MB.TFS, tf)}</select><button type="button" data-act="gMax" data-i="${q.i}" aria-label="Agrandir ce chart" title="Agrandir"><i class="i full"></i></button>`; };
  async function fill(q, more) { // charge les bougies utiles à ce chart, pas toute l'histoire
    if (App.live?.on && !X.on) { if (!more) await App.live.cell(q, cell(q.i)); return; }
    const { sym, tf } = cell(q.i), m = info(sym), w = tfMin(tf), n = q.n = (q.n || 0) + 1, T = X.on ? X.T : S.grid.sync.time && chart.d ? Math.min(m.to, chart.timeAt(Math.min(chart.d.t.length - 1, chart.right))) : m.to, span = w * 1.5 * (phone() ? 9000 : 16000) * (more ? 3 : 1);
    q.c.setTheme(App.theme()); q.c.tz = S.tz; q.c.hideDate = X.on && X.hide; q.c.setView({ ...chart.v, plus: false }); if (q.key !== sym + tf || more || T < q.from + 400 * w && q.from > m.from || T > q.to - 60 * w && q.to <= m.to) {
      const from = Math.max(m.from, Math.floor(T - span)), to = Math.min(m.to + 1, Math.ceil(X.on || T < m.to - span ? T + Math.max(span / 3, 20 * 1440) : m.to + 1)); if (q.key !== sym + tf) { q.c.d = null; q.c.msg = 'Chargement…'; q.c.draw(); } q.busy = true; let d, seen = false; const ask = { op: 'bars', sym, tf, years: m.years, from, to }; try { d = !X.on && !more && T >= m.to - 60 * w ? await rpc(0, { ...ask, from: m.from, quick: true }).catch(() => null) : null; if (d && d.t.length < 2500 && d.t[0] > from) { if (n === q.n && q.i >= 0 && q.key !== sym + tf) { q.sym = sym; q.tf = tf; q.c.cut = null; q.c.set(d, w, MB.MARKETS[sym].dec); seen = true; if (S.grid.sync.time) link(chart, q.c); } d = null; } d ||= await rpc(0, ask); } catch { q.c.msg = 'Bougies pas chargées'; q.c.draw(); return; } finally { q.busy = false; } if (n !== q.n || q.i < 0) return;
      const near = q.c.d && more ? q.c.timeAt(q.c.right) : null; Object.assign(q, { key: sym + tf, sym, tf, from: d.t.length ? Math.max(from, d.t[0] - 1) : from, to, F: d }); if (from <= m.from) q.from = Math.min(q.from, d.t[0] <= m.from + 5 * 1440 ? m.from : q.from); q.v.old = null; q.v.F = null; let see = d; if (X.on) { see = { step: d.step }; const k = Math.max(0, MB.find(d.t, X.T) - 1); for (const z of ['t', 'o', 'h', 'l', 'c', 'v']) if (d[z]) see[z] = d[z].subarray(0, k); } q.c.cut = X.on ? X.T : null; q.c.set(see, w, MB.MARKETS[sym].dec, seen && !X.on); if (near != null) { q.c.right = q.c.indexOf(near); q.c.draw(); }
    }
    draws(q); if (X.on) { await q.v.load(q.F, sym, tf, X.T); if (n !== q.n || !X.on) return; q.v.show(X.T, true); } else if (q.v.F) q.v.leave(); q.c.wait = false; if (S.grid.sync.time) link(chart, q.c); else if (tf === S.tf) { q.c.bw = chart.bw; q.c.end(); }
  }
  const draws = (q) => { const L = q.sym === S.sym && App.draw?.sym === S.sym ? App.draw.items : Store.c.draws[q.sym]?.L || []; q.D.items = JSON.parse(JSON.stringify(L)).filter((z) => MB.TOOLS[z.k] && z.p?.length); q.D.hidden = !!App.draw?.hidden; q.D.wk = App.draw?.wk || 'wa'; q.c.draw(); };
  G.draws = () => { for (const q of G.L) if (q.F) draws(q); }; G.redraw = () => { for (const q of G.L) { q.c.setView({ ...chart.v, plus: false }); q.c.setTheme(App.theme()); } };
  G.sync = async () => { if (!App.INDEX) return; G.lead = chart; const g = S.grid; g.cells[g.act] = ctx(); if (g.sync.sym) for (const q of g.cells) q.sym = S.sym; if (g.sync.tf) for (const q of g.cells) q.tf = S.tf; lay(); App.gridIcon?.(); for (const q of G.L) head(q); await Promise.all(G.L.map((q) => fill(q))); chart.draw(); };
  G.show = () => { if (!X.on) return; for (const q of G.L) { if (!q.F || q.busy || q.v.F !== q.F || !q.v.B) continue; if (X.T > q.to - 60 * tfMin(q.tf) && q.to <= info(q.sym).to || X.T < q.from + 200 * tfMin(q.tf) && q.from > info(q.sym).from) { fill(q); continue; } const fine = +q.tf < 5 || stepMin() < 5 || X.T % 5 ? '1' : '5'; if (q.v.fine !== fine) { q.v.fine = fine; q.v.B = null; } if (q.v.need(X.T)) { if (q.c.cut > X.T) { q.c.d = null; q.c.msg = 'Chargement…'; q.c.draw(); } if (!q.wait) { q.wait = true; q.v.base(X.T).then(() => { q.wait = false; G.show(); }); } continue; } q.v.show(X.T, true); if (S.grid.sync.time) link(chart, q.c); } };
  G.active = (i) => { if (i === S.grid.act || i < 0) return; const g = S.grid, old = g.act, to = { ...cell(i) }, q = G.L.find((z) => z.i === i); g.cells[old] = ctx(); g.act = i; if (q) q.i = old; const t = chart.d && g.sync.time && !X.on ? chart.timeAt(chart.right) : null; G.back = t; if (to.sym === S.sym && to.tf === S.tf) { App.saveSet(); G.sync(); } else { App.setSym(to.sym, to.tf); App.saveSet(); if (X.on) G.sync(); } };
  G.pick = (id) => { const g = S.grid, n0 = sizeOf(g.id); G.max = false; S.grid = { ...g, id }; App.gridFix(); if (n0 > sizeOf(id)) S.grid.cells.length = sizeOf(id); App.saveSet(); G.sync(); };
  for (const ev of ['pointerdown', 'wheel']) $('chart').addEventListener(ev, () => { G.lead = chart; }, { capture: true, passive: true });
  let linking = false; function link(a, b) { if (linking || a === b || !a?.d || !b?.d || !b.W || !b.d.t.length || !a.d.t.length) return; linking = true; const n = a.d.t.length, i = Math.min(n - 1, Math.floor(a.right)), k = a.right - i, r = b.indexOf(a.timeAt(Math.max(0, i))) + (a.tf === b.tf || a.right <= n ? k : k * a.bw / b.bw); if (Math.abs(r - b.right) > .02 || (a.tf === b.tf && a.bw !== b.bw)) { b.right = r; if (a.tf === b.tf) b.bw = a.bw; b.draw(); } linking = false; }
  let lf = 0; const spread = (c) => { if (!S.grid?.sync.time || lf || !G.L.length) return; lf = requestAnimationFrame(() => { lf = 0; for (const b of [chart, ...G.L.map((q) => q.c)]) link(c, b); if (!X.on) { const t = chart.d ? chart.timeAt(Math.min(chart.d.t.length - 1, chart.right)) : null; for (const q of G.L) if (t != null && q.F && !q.busy && (t < q.from + 300 * tfMin(q.tf) && q.from > info(q.sym).from || t > q.to && q.to <= info(q.sym).to)) fill(q); } }); };
  App.linked = () => { if (G.lead === chart || !G.lead) spread(chart); }; const ghost = App.ghost = (c, t) => { if (!G.L.length || !S.grid.sync.cross) return; for (const b of [chart, ...G.L.map((q) => q.c)]) if (b !== c && b.ghost !== t) { b.ghost = t; b.draw(); } };
  chart.who = () => S; chart.uid = 0; chart.on.cross = (t) => ghost(chart, t);
  const A2 = App.acts; A2.two = () => { closePop(); G.pick(sizeOf(S.grid.id) > 1 ? 'r1' : turned('r2') ? 'r1,1' : 'r2'); }; A2.gPick = (b) => { G.pick(b.dataset.k); App.rePop(); App.gridIcon?.(); }; A2.gSync = (b) => { const k = b.dataset.k, on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on); if (k === 'ix') S.grid.ix = on; else S.grid.sync[k] = on; App.saveSet(); G.sync(); if (!S.grid.sync.cross) for (const c of [chart, ...G.L.map((q) => q.c)]) { c.ghost = null; c.draw(); } };
  A2.gMax = (b) => { if (b.dataset.i != null && +b.dataset.i !== S.grid.act) { G.max = true; G.active(+b.dataset.i); } else G.max = !G.max; G.sync(); $('gmin').hidden = !G.max; };
  document.addEventListener('change', (e) => { const t = e.target, s = t.dataset?.gs, u = t.dataset?.gt; if (s == null && u == null) return; const q = cell(+(s ?? u)); if (s != null) { if (S.grid.sync.sym) { App.setSym(t.value, S.tf); return; } q.sym = t.value; } else { if (S.grid.sync.tf) { App.setSym(S.sym, t.value); return; } q.tf = t.value; } t.blur(); App.saveSet(); G.sync(); });
  let gt = 0; addEventListener('resize', () => { clearTimeout(gt); gt = setTimeout(() => { if (!App.typing?.() && S.grid) lay(); }, 150); });
  App.two = { sync: () => G.sync(), show: () => G.show() }; const two = App.two; App.gridFix(); lay();
  App.barsReady = () => { if (G.back != null && !X.on && chart.d && !(App.part && G.back < chart.d.t[0])) { chart.right = chart.indexOf(G.back); chart.clamp(); G.back = null; chart.draw(); } if (!X.on) G.sync(); };
  ui();
}
