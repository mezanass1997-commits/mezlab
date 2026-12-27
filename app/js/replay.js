// Replay : rejouer le marché bougie par bougie, avec ordres market, limit et stop, sur un ou plusieurs marchés. Et le deuxième chart.
{
  const MB = self.MB, App = self.App, { S, $, esc, nb, sg, toNum, TFN, tfMin, phone, toast, rpc, chart, POPS, openPop, closePop, info, iso, day, dur, cl } = App, Store = MB.Store;
  const at = (a) => a[a.length - 1], dec = () => MB.MARKETS[S.sym].dec, rnd = (p) => +p.toFixed(dec()), f = (p) => chart.fmt(p), inp = (p) => Number.isFinite(p) ? p.toFixed(dec()).replace('.', ',') : '';
  const NAMES = { market: 'market', limit: 'limit', stop: 'stop' }, side = (d) => d > 0 ? 'Buy' : 'Sell', KINDS = [['market', 1], ['limit', 1], ['stop', 1], ['market', -1], ['limit', -1], ['stop', -1]];

  // ---- une vue = un chart dont on coupe le futur
  class View {
    constructor(c) { this.c = c; }
    async load(F, sym, tf, T) {
      this.restore(); this.F = F; this.sym = sym; this.tf = tf; this.w = tfMin(tf); this.fine = +tf < 5 || (this.c === chart && stepMin() < 5) ? '1' : '5'; this.b0 = this.b1 = null; await this.base(T);
    }
    async base(T) { // bougies fines autour du replay : elles font avancer les ordres et la bougie en cours
      const m = info(this.sym), span = this.fine === '1' ? 40 : 200, a = Math.max(m.from, T - (this.tf === 'D' || +this.tf > 60 ? 6 : 3) * 1440), b = Math.min(m.to + 1, T + span * 1440);
      const n = this.n = (this.n || 0) + 1, d = await rpc(0, { op: 'bars', sym: this.sym, tf: this.fine, years: m.years, from: a, to: b }); if (n !== this.n) return; this.B = d; this.step = +this.fine; this.b0 = a; this.b1 = b;
    }
    need(T) { return !this.B || T < this.b0 + 1440 || (T > this.b1 - 1440 && this.b1 < info(this.sym).to); }
    end(i) { const t = this.F.t; return this.tf === 'D' ? (i + 1 < t.length ? t[i + 1] : info(this.sym).to + 1) : t[i] + this.w; }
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
  const atr = () => { const d = chart.d; if (!d) return px() * .001; const n = d.t.length; let s = 0, k = 0; for (let i = Math.max(1, n - 14); i < n; i++, k++) s += Math.max(d.h[i] - d.l[i], Math.abs(d.h[i] - d.c[i - 1]), Math.abs(d.l[i] - d.c[i - 1])); return k ? s / k : (d.h[n - 1] - d.l[n - 1]) || px() * .001; };
  const rules = () => Store.c.rules.replay || { L: [], block: true }, live = () => X.b.pos.reduce((a, p) => { const r = X.b.live(p, px(p.sym)); return a + (Number.isFinite(r) ? r * p.usd : 0); }, 0), fs = (sym, p) => { const d = chart.dec; chart.dec = MB.MARKETS[sym].dec; const s = chart.fmt(p); chart.dec = d; return s; };
  Object.assign(X, { px, live, atr, stepMin, V, feedOf, fmt: fs });

  // ---- session
  // o : réglages d'une nouvelle session { name, bal, risk, base, syms, end, chk, hide, keep }
  async function start(T, ses, o = {}) {
    if (!App.INDEX || App.running) { toast(App.running ? 'Attends la fin du calcul.' : 'Les bougies ne sont pas encore chargées.'); return; }
    if (X.on) stop(true); closePop(); App.unselect?.(); App.openRes(false); const sym = ses ? (MB.MARKETS[ses.cur] ? ses.cur : ses.sym) : o.sym || S.sym, tf = ses?.tf || o.tf || S.tf, m = info(sym); T = Math.max(m.from + 3 * 1440, Math.min(m.to - 60, T)); X.want = T;
    if (sym !== S.sym || tf !== S.tf) App.setSym(sym, tf); else if (+tf < 5 && (!App.bars || T < App.bars.t[0] + 40 * tfMin(tf) || T > App.bars.t.at(-1) - 1440)) App.loadBars(true); await App.loaded(); X.want = null; if (!App.bars) return;
    X.id = ses?.id || 'r' + Date.now().toString(36); X.t0 = ses?.t0 || T; X.name = ses?.name || o.name || `Replay ${sym}`; X.main = ses?.sym || sym; X.hide = ses ? !!ses.hide : o.hide ?? X.hide; X.syms = [...new Set([X.main, ...(ses?.syms || o.syms || []), sym])]; X.end = ses ? ses.end || null : o.end || null; X.chk = ses ? ses.chk || null : o.chk || null; X.keep = ses ? !!ses.keep : !!o.keep; X.act = { ...(ses?.act || {}) }; for (const k in feeds) delete feeds[k];
    X.b = new MB.Broker(ses ? { ...ses.b, undo: [] } : { bal: o.bal || S.acc, start: o.bal || S.acc, risk: o.risk || S.risk, base: o.base || 'cur', spread: MB.MARKETS[sym].spread });
    X.b.swapOf = (p, t) => MB.swapOf(p.sym, p.d, p.e, p.t0, t, App.swapOf(p.sym));
    if (ses) { for (const q of [...X.b.trades, ...X.b.pos, ...X.b.orders]) q.sym ||= X.main; for (const t of X.b.trades) if (t.tp == null) t.tp = NaN; }
    X.prev = App.R?.kind ? null : App.R; X.on = true; App.app.dataset.replay = '1'; App.tab = 'acc'; chart.hideDate = X.hide; chart.sel = null; App.legendTrade(null); if (App.app.dataset.page !== 'chart') App.page('chart');
    await V.load(App.bars, S.sym, S.tf, T); X.T = T; for (const q of used()) await feed(q, T).catch(() => {}); setSp(); result(); App.overlay(); go(T, true, true); chart.bw = Math.max(chart.bw, phone() ? 6 : 7); chart.right = chart.d.t.length + chart.pw / chart.bw * .18; chart.auto = true; chart.draw(); await two.sync(); ui(); if (X.keep) save(true); App.replayOn?.(true);
  }
  X.start = start;
  function stop(quiet) {
    if (!X.on) return; pause(); save(true); X.on = false; X.draft = null; if (S.sym !== V.sym) V.old = null; chart.extra = chart.soft = null; delete App.app.dataset.replay; chart.hideDate = false; V.leave(); App.ind.stop(); App.R = X.prev; chart.setOverlay(null); chart.setTrades([]); App.overlay(); App.chip(); two.sync(); if (chart.d) App.legend(chart.d.t.length - 1, chart.d); closePop(); if (App.R) App.render(); else App.openRes(false); if (+S.tf < 5) App.loadBars(); App.replayOn?.(false);
    if (!quiet && (X.keep || X.b.trades.length + X.b.pos.length + X.b.orders.length)) toast('Session enregistrée. Tu la retrouves dans Sessions.');
  }
  X.stop = stop;
  // nouvelles bougies : autre timeframe, autre marché de la session, ou suite des bougies de 1 minute
  X.rebase = async (F) => {
    const sw = S.sym !== V.sym; if (sw) { if (V.B && V.sym) feeds[V.sym] = { sym: V.sym, B: V.B, b0: V.b0, b1: V.b1, step: V.step }; X.draft = null; chart.extra = null; if (!X.syms.includes(S.sym)) X.syms = [...X.syms, S.sym]; }
    const near = !sw && chart.d ? chart.right - chart.d.t.length : null, tf = V.tf; V.old = null; X.wait = true; try { await V.load(F, S.sym, S.tf, X.T); } finally { X.wait = false; } if (!X.on) return; delete feeds[S.sym]; chart.set(F, tfMin(S.tf), dec(), true); if (sw) App.loadDraws?.(); setSp(); refresh(true); if (sw || tf !== S.tf || near == null) { chart.right = chart.d.t.length + chart.pw / chart.bw * .18; chart.auto = true; } else chart.right = chart.d.t.length + near; result(); chart.draw(); ui();
  };
  // fenêtre des bougies de 1 et 3 minutes autour du replay : pas besoin de toutes les années
  X.span = () => { const T = X.want ?? (X.on ? X.T : null), m = info(S.sym); return T == null || +S.tf >= 5 || S.tf === 'D' ? null : [Math.max(m.from, T - (S.tf === '1' ? 40 : 90) * 1440), Math.min(m.to + 1, T + (S.tf === '1' ? 60 : 120) * 1440)]; };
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
  let busy = false; const refresh = (follow) => { V.show(X.T, follow); two.show(); App.legend(chart.d.t.length - 1, chart.d); App.ind.sync(); };
  const say = (e) => { const s = e.sym && X.syms.length > 1 ? e.sym + ', ' : e.t?.sym && X.syms.length > 1 ? e.t.sym + ', ' : ''; if (e.k === 'open') toast(`${s}${side(e.d)} ${NAMES[e.type]} rempli à ${fs(e.sym || S.sym, e.e)}.`); if (e.k === 'close') toast(`${s}${e.t.how === 'TP' ? 'TP touché' : e.t.how === 'BE' ? 'Sortie au break-even' : e.t.how === 'SL' ? 'SL touché' : e.t.how === 'trailing' ? 'Trailing stop touché' : 'Trade fermé'} : ${sg(e.t.r, 2, 'R') || '0R'}, ${sg(e.t.usd, 0, ' $') || '0 $'}.`); if (e.k === 'be') toast('SL remonté à l’entrée.'); if (e.k === 'pt') toast(`TP partiel : ${nb((e.q || .5) * 100)} % fermés à ${sg(e.r, 2, 'R')}.`); };
  // avance ou recule jusqu'à T. until(événement) = true : on s'arrête à cette bougie. Retourne true si l'événement est arrivé
  async function go(T, follow, quiet, until) {
    if (busy || X.wait || !chart.d || V.sym !== S.sym || V.tf !== S.tf) return; const m = info(S.sym), act = X.b.pos.length + X.b.orders.length, stop = X.end && X.T < X.end ? Math.min(X.end, m.to + 1) : m.to + 1; T = Math.min(T, stop, act && T > X.T ? X.T + (V.fine === '1' ? 36 : 190) * 1440 : Infinity); let hit = false;
    if (V.need(T) || used().some((q) => short(q, T)) || (+S.tf < 5 && T > V.F.t.at(-1) - 1440 && V.F.t.at(-1) < m.to - 1440) || (+S.tf < 5 && T < V.F.t[0] + 1440 && V.F.t[0] > m.from + 1440)) {
      busy = true; try { const from = act ? Math.min(X.T, T) : T; if (+S.tf < 5 && (T > V.F.t.at(-1) - 1440 || T < V.F.t[0] + 1440)) { X.want = T; await App.loadBars(true); X.want = null; } if (V.need(T)) await V.base(from); if (T > V.b1) T = V.b1; for (const q of used()) if (short(q, T)) await feed(q, from); } finally { busy = false; X.want = null; } if (!X.on) return;
    }
    const ev = [], A = MB.activeRules(rules().L); let ch = false;
    if (T > X.T && !quiet) {
      const L = [V, ...used().map((q) => feeds[q]).filter(Boolean)].map((q) => ({ q, B: q.B, i: MB.find(q.B.t, X.T) }));
      for (;;) { // toutes les bougies fines, dans l'ordre du temps, marché par marché
        let b = null; for (const z of L) if (z.i < z.B.t.length && z.B.t[z.i] < T && (!b || z.B.t[z.i] < b.B.t[b.i])) b = z; if (!b) break;
        const { B, i, q } = b, t2 = B.t[i] + q.step; b.i++; if (B.s) { X.b.sps[q.sym] = B.s[i]; if (q === V) X.b.spread = B.s[i]; }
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
  A.rPick = () => { closePop(); X.pick = true; toast('Touche la bougie où le replay doit commencer.', 8000); };
  X.tap = (x) => { if (!X.pick) return false; X.pick = false; $('toast').hidden = true; const i = Math.max(0, Math.min(chart.d.t.length - 1, Math.round(chart.I(x)))); X.picked(chart.d.t[i] + tfMin(S.tf)); return true; };
  A.rHide = (b) => { X.hide = !X.hide; b.setAttribute('aria-checked', X.hide); if (X.on) { chart.hideDate = X.hide; two.c && (two.c.hideDate = X.hide); chart.draw(); save(); if (App.resOn()) App.render(); } };
  A.rPlay = play; A.rNext = () => { pause(); next(); }; A.rPrev = prev; A.rStop = () => stop(); X.pause = pause; A.rSession = () => { closePop(); nextSession(); };
  A.rAccount = () => { closePop(); App.tab = 'acc'; App.openRes(!App.resOn()); }; A.rRules = () => { App.openStrat?.('replay', 'rules'); };
  A.quick = (b) => { if (!X.on || !chart.d) return; const keep = X.draft; X.draft = null; setup('market', +b.dataset.d); const q = X.draft; X.draft = keep; if (App.quickRisk) q.risk = App.quickRisk(); if (place(q)) toast(`${side(q.d)} à ${f(X.b.pos.at(-1)?.e ?? q.price)}. SL et TP posés à 1,5 et 3 ATR : déplace leurs lignes si tu veux.`, 6000); };
  A.closeAll = () => { if (!X.on || !X.b.pos.length) return; const n0 = X.b.trades.length; for (const p of [...X.b.pos]) if (Number.isFinite(px(p.sym))) X.b.exit(p.id, px(p.sym), X.T); const L = X.b.trades.slice(n0); toast(`${L.length > 1 ? L.length + ' trades fermés' : 'Trade fermé'} : ${sg(L.reduce((a, t) => a + t.r, 0), 2, 'R') || '0R'}, ${sg(L.reduce((a, t) => a + t.usd, 0), 0, ' $') || '0 $'}.`); result(); save(); };
  const pOf = (b) => X.b.pos.find((q) => q.id === +b.dataset.id), done = () => { result(); save(); };
  A.oCancel = (b) => { X.b.cancel(+b.dataset.id, X.T); done(); }; A.oClose = (b) => { const p = pOf(b); if (p) X.b.exit(p.id, px(p.sym), X.T); done(); }; A.oBeNow = (b) => { const p = pOf(b); X.b.save(X.T - .5); if (p && !X.b.edit(p.id, 'sl', p.e, px(p.sym))) toast('Le prix est trop près de l’entrée.'); done(); }; X.done = done; X.pOf = pOf;
  const cp = App.closePop; App.closed = () => { if (!App.re && X.draft && !document.getElementById('oGo') && !X.hold) { X.draft = null; chart.extra = null; chart.draw(); } }; void cp;
  App.key = (e) => { if (!X.on || App.app.dataset.page !== 'chart' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (App.shortcut?.(e)) return; if (e.key === ' ' && (e.ctrlKey || e.shiftKey)) { e.preventDefault(); A.rNext(); } else if (e.key === ' ') { e.preventDefault(); play(); } else if (e.key === '.' || (e.key === 'ArrowRight' && e.shiftKey)) A.rNext(); else if (e.key === ',' || (e.key === 'ArrowLeft' && e.shiftKey)) prev(); };

  // ---- deuxième chart
  const two = App.two = { c: null, v: null };
  two.sync = async () => {
    two.lead = 1;
    const on = !!S.two, mid = document.querySelector('.mid'); mid.classList.toggle('two', on); $('two').hidden = !on; if (!on) { chart.size(); return; }
    if (!two.c) { two.c = new MB.Chart($('chart2'), { view: () => { if (two.lead === 2 && two.c.d) link(two.c, chart); } }); two.v = new View(two.c); App.ixLayer(two.c); }
    const { sym, tf } = S.two, m = info(sym); two.c.setTheme(App.theme()); two.c.tz = S.tz; two.c.hideDate = X.on && X.hide; two.c.dec = MB.MARKETS[sym].dec;
    $('two').innerHTML = `<select id="tSym" aria-label="Marché du 2e chart">${Object.keys(MB.MARKETS).map((k) => `<option${k === sym ? ' selected' : ''}>${k}</option>`).join('')}</select><select id="tTf" aria-label="Timeframe du 2e chart">${MB.TFS.map(([k, n]) => `<option value="${k}"${k === tf ? ' selected' : ''}>${n}</option>`).join('')}</select><button type="button" class="b ic" data-act="two" aria-label="Fermer le 2e chart"><i class="i x"></i></button>`;
    const key = sym + tf, T = X.on ? X.T : m.to, small = +tf < 5 && tf !== 'D', from = small ? Math.max(m.from, T - 150 * 1440) : m.from, n = two.n = (two.n || 0) + 1;
    if (two.key !== key || (small && T < two.from + 20 * 1440)) { const d = await rpc(0, { op: 'bars', sym, tf, years: m.years, from, to: small ? Math.min(m.to + 1, T + 120 * 1440) : m.to + 1 }); if (n !== two.n) return; two.key = key; two.from = from; two.F = d; two.v.old = null; two.c.set(d, tfMin(tf), MB.MARKETS[sym].dec); }
    if (X.on) { await two.v.load(two.F, sym, tf, X.T); two.show(); } else if (two.v.F) two.v.leave(); two.c.bw = tf === S.tf ? chart.bw : two.c.bw; two.c.size(); chart.size(); link(chart, two.c);
  };
  two.show = () => { if (!S.two || !X.on || !two.v?.B) return; if (two.v.need(X.T)) { if (!two.wait) { two.wait = true; two.v.base(X.T).then(() => { two.wait = false; two.show(); }); } return; } two.lead = 1; two.v.show(X.T, false); link(chart, two.c); };
  for (const [id, n] of [['chart', 1], ['chart2', 2]]) for (const ev of ['pointerdown', 'wheel']) $(id).addEventListener(ev, () => { two.lead = n; }, { capture: true, passive: true });
  let linking = false; function link(a, b) { if (linking || !S.two || !a?.d || !b?.d || !b.W) return; linking = true; const n = a.d.t.length, i = Math.min(n - 1, Math.floor(a.right)), r = b.indexOf(a.timeAt(Math.max(0, i))) + (a.right - i); if (Math.abs(r - b.right) > .02 || (a.tf === b.tf && a.bw !== b.bw)) { b.right = r; if (a.tf === b.tf) b.bw = a.bw; b.draw(); } linking = false; }
  let lf = 0; App.linked = () => { if (S.two && two.c && two.lead !== 2 && !lf) lf = requestAnimationFrame(() => { lf = 0; link(chart, two.c); }); };
  A.two = () => { S.two = S.two ? null : { sym: S.sym === 'US100' ? 'SP500' : S.sym === 'SP500' ? 'US100' : S.sym, tf: S.sym === 'US100' || S.sym === 'SP500' ? S.tf : S.tf === '15' ? '60' : '15' }; App.saveSet(); closePop(); two.sync(); };
  document.addEventListener('change', (e) => { if (e.target.id === 'tSym') S.two.sym = e.target.value; else if (e.target.id === 'tTf') S.two.tf = e.target.value; else return; App.saveSet(); two.sync(); });
  App.barsReady = () => { if (S.two && !X.on) two.sync(); };
  ui();
}
