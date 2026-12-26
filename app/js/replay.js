// Replay : rejouer le marché bougie par bougie, avec ordres market, limit et stop. Et le deuxième chart.
{
  const MB = self.MB, App = self.App, { S, $, esc, nb, sg, toNum, TFN, tfMin, phone, toast, rpc, chart, POPS, openPop, closePop, info, iso, day, dur, cl } = App, Store = MB.Store;
  const at = (a) => a[a.length - 1], dec = () => MB.MARKETS[S.sym].dec, rnd = (p) => +p.toFixed(dec()), f = (p) => chart.fmt(p), inp = (p) => Number.isFinite(p) ? p.toFixed(dec()).replace('.', ',') : '';
  const NAMES = { market: 'market', limit: 'limit', stop: 'stop' }, side = (d) => d > 0 ? 'Buy' : 'Sell', KINDS = [['market', 1], ['limit', 1], ['stop', 1], ['market', -1], ['limit', -1], ['stop', -1]];

  // ---- une vue = un chart dont on coupe le futur
  class View {
    constructor(c) { this.c = c; }
    async load(F, sym, tf, T) {
      this.restore(); this.F = F; this.sym = sym; this.tf = tf; this.w = tfMin(tf); this.fine = +tf < 5 ? '1' : '5'; this.b0 = this.b1 = null; await this.base(T);
    }
    async base(T) { // bougies fines autour du replay : elles font avancer les ordres et la bougie en cours
      const m = info(this.sym), span = this.fine === '1' ? 40 : 200, a = Math.max(m.from, T - (this.tf === 'D' || +this.tf > 60 ? 6 : 3) * 1440), b = Math.min(m.to + 1, T + span * 1440);
      const n = this.n = (this.n || 0) + 1, d = await rpc(0, { op: 'bars', sym: this.sym, tf: this.fine, years: m.years, from: a, to: b }); if (n !== this.n) return; this.B = d; this.step = +this.fine; this.b0 = a; this.b1 = b;
    }
    need(T) { return !this.B || T < this.b0 + 1440 || (T > this.b1 - 1440 && this.b1 < info(this.sym).to); }
    end(i) { const t = this.F.t; return this.tf === 'D' ? (i + 1 < t.length ? t[i + 1] : info(this.sym).to + 1) : t[i] + this.w; }
    idx(T) { return Math.max(0, MB.find(this.F.t, T) - 1); }
    restore() { const s = this.old; if (s) { [this.F.h[s.i], this.F.l[s.i], this.F.c[s.i]] = [s.h, s.l, s.c]; this.old = null; } }
    show(T, follow) {
      this.restore(); const F = this.F, i = this.idx(T);
      if (T < this.end(i)) { const B = this.B, a = MB.find(B.t, F.t[i]), z = MB.find(B.t, T); if (z > a) { let h = -Infinity, l = Infinity; for (let k = a; k < z; k++) { if (B.h[k] > h) h = B.h[k]; if (B.l[k] < l) l = B.l[k]; } this.old = { i, h: F.h[i], l: F.l[i], c: F.c[i] }; F.h[i] = h; F.l[i] = l; F.c[i] = B.c[z - 1]; } }
      const n = i + 1, d = { step: F.step }; for (const k of ['t', 'o', 'h', 'l', 'c']) d[k] = F[k].subarray(0, n); this.c.cut = T; this.c.view(d); if (follow) this.c.follow(); return i;
    }
    leave() { this.restore(); this.c.cut = null; if (this.F) this.c.view(this.F); }
  }
  const V = new View(chart);
  const X = App.replay = { on: false, T: 0, b: null, id: null, play: 0, speed: 1, draft: null, name: '' };
  const px = () => { const B = V.B, i = MB.find(B.t, X.T) - 1; return i >= 0 ? B.c[i] : NaN; };
  const setSp = () => { const B = V.B, i = B?.s ? MB.find(B.t, X.T) - 1 : -1; if (i >= 0) X.b.spread = B.s[i]; }; // spread réel à cette minute
  const atr = () => { const d = chart.d; if (!d) return px() * .001; const n = d.t.length; let s = 0, k = 0; for (let i = Math.max(1, n - 14); i < n; i++, k++) s += Math.max(d.h[i] - d.l[i], Math.abs(d.h[i] - d.c[i - 1]), Math.abs(d.l[i] - d.c[i - 1])); return k ? s / k : (d.h[n - 1] - d.l[n - 1]) || px() * .001; };
  const rules = () => Store.c.rules.replay || { L: [], block: true }, live = () => X.b.pos.reduce((a, p) => a + X.b.live(p, px()) * p.usd, 0);

  // ---- session
  async function start(T, ses) {
    if (!App.bars || App.running) { toast(App.running ? 'Attends la fin du calcul.' : 'Les bougies ne sont pas encore chargées.'); return; }
    closePop(); App.unselect?.(); App.openRes(false); if (ses && (ses.sym !== S.sym || ses.tf !== S.tf)) { App.setSym(ses.sym, ses.tf); for (let i = 0; i < 100 && !App.bars; i++) await new Promise((r) => setTimeout(r, 80)); }
    const m = info(S.sym); T = Math.max(m.from + 3 * 1440, Math.min(m.to - 60, T)); await App.needBars(T);
    X.id = ses?.id || 'r' + Date.now().toString(36); X.t0 = ses?.t0 || T; X.name = ses?.name || `Replay ${S.sym}`; X.hide = ses ? !!ses.hide : X.hide;
    X.b = new MB.Broker(ses ? { ...ses.b, undo: [] } : { bal: S.acc, start: S.acc, risk: S.risk, spread: MB.MARKETS[S.sym].spread });
    X.b.swapOf = (p, t) => MB.swapOf(S.sym, p.d, p.e, p.t0, t, App.swapOf(S.sym));
    if (ses) for (const t of X.b.trades) if (t.tp == null) t.tp = NaN;
    X.prev = App.R?.kind ? null : App.R; X.on = true; App.app.dataset.replay = '1'; App.tab = 'acc'; chart.hideDate = X.hide; chart.sel = null; App.legendTrade(null); if (App.app.dataset.page !== 'chart') App.page('chart');
    await V.load(App.bars, S.sym, S.tf, T); X.T = T; result(); App.overlay(); go(T, true, true); chart.bw = Math.max(chart.bw, phone() ? 6 : 7); chart.right = chart.d.t.length + chart.pw / chart.bw * .18; chart.auto = true; chart.draw(); await two.sync(); ui();
  }
  function stop(quiet) {
    if (!X.on) return; pause(); save(true); X.on = false; X.draft = null; chart.extra = chart.soft = null; delete App.app.dataset.replay; chart.hideDate = false; V.leave(); App.ind.stop(); App.R = X.prev; chart.setOverlay(null); chart.setTrades([]); App.overlay(); App.chip(); two.sync(); if (chart.d) App.legend(chart.d.t.length - 1, chart.d); closePop(); if (App.R) App.render(); else App.openRes(false);
    if (!quiet && X.b.trades.length + X.b.pos.length + X.b.orders.length) toast('Session enregistrée. Tu peux la reprendre dans Replay ou la voir dans Stratégies.');
  }
  X.stop = stop;
  X.rebase = async (F) => { await V.load(F, S.sym, S.tf, X.T); if (!X.on) return; chart.set(F, tfMin(S.tf), dec(), true); go(X.T, true, true); chart.right = chart.d.t.length + chart.pw / chart.bw * .18; chart.draw(); };
  function save(now) {
    clearTimeout(save.t); const w = () => { if (!X.b || !(X.b.trades.length || X.b.pos.length || X.b.orders.length)) return; Store.set('sessions', X.id, { name: X.name, sym: S.sym, tf: S.tf, t0: X.t0, T: X.T, hide: !!X.hide, b: X.b.json() }); App.sessionSaved?.(X.id); }; if (now) w(); else save.t = setTimeout(w, 1500);
  }
  // résultat de la session, au même format qu'un backtest
  X.run = (ses, id) => { const T = ses.b.trades.map((t) => ({ ...t, tp: t.tp ?? NaN })); return { kind: 'replay', id, name: ses.name, sym: ses.sym, tf: ses.tf, from: ses.t0, to: Math.max(ses.T, ses.t0 + 60), notes: [], usd: ses.b.bal - ses.b.start, sim: { trades: T, stats: Object.assign(MB.stats(T), { unit: 'R' }), amb: 0, bad: 0 } }; };
  // toutes les sessions réunies, dans l'ordre où elles ont été faites : c'est la progression de l'utilisateur
  X.all = () => {
    const L = Object.entries(Store.c.sessions).filter(([, s]) => s.b.trades.length).map(([id, s]) => ({ id, s, made: parseInt(id.slice(1), 36) || s.at || 0 })).sort((a, b) => a.made - b.made); if (!L.length) return null;
    const ses = L.map(({ id, s, made }) => { const r = X.run(s, id), T = r.sim.trades.filter((t) => t.x != null).map((t) => ({ ...t, sym: s.sym, tf: s.tf, r0: t.r, nm: s.name, ses: id })); return { id, s, made, T, st: MB.stats(T), from: r.from, to: r.to }; }), trades = ses.flatMap((q) => q.T);
    return { ses, trades, st: Object.assign(MB.stats(trades, true), { unit: 'R' }), from: Math.min(...ses.map((q) => q.from)), to: Math.max(...ses.map((q) => q.to)) };
  };
  function result() { const T = X.b.trades; App.R = X.run({ name: X.name, sym: S.sym, tf: S.tf, t0: X.t0, T: X.T, b: X.b }, X.id); chart.trades = T; App.sel = -1; chart.soft = [...X.b.pos.flatMap((p) => [p.e, p.sl, p.tp]), ...X.b.orders.flatMap((o) => [o.price, o.sl, o.tp])].filter(Number.isFinite); App.chip(); if (App.resOn()) App.render(); chart.draw(); }

  // ---- le temps
  let busy = false;
  async function go(T, follow, quiet) {
    if (busy || !chart.d) return; const m = info(S.sym); T = Math.min(T, m.to + 1);
    if (V.need(T)) { busy = true; try { const from = Math.min(X.T, T); await V.base(from); if (T > V.b1) T = V.b1; } finally { busy = false; } if (!X.on) return; }
    const ev = [], A = MB.activeRules(rules().L); let ch = false;
    if (T > X.T && !quiet) { const B = V.B; for (let i = MB.find(B.t, X.T); i < B.t.length && B.t[i] < T; i++) { const t2 = B.t[i] + V.step; if (B.s) X.b.spread = B.s[i]; for (const e of X.b.bar({ t: B.t[i], o: B.o[i], h: B.h[i], l: B.l[i], c: B.c[i] }, t2, A.fri != null && X.b.pos.length ? MB.nextFriday(Math.max(...X.b.pos.map((p) => p.t0)), A.fri) : null)) ev.push(e); } }
    else if (T < X.T) ch = X.b.rewind(T);
    X.T = T; setSp(); V.show(T, follow !== false); two.show(); App.legend(chart.d.t.length - 1, chart.d); App.ind.sync();
    for (const e of ev) { if (e.k === 'open') toast(`${side(e.d)} ${NAMES[e.type]} rempli à ${f(e.e)}.`); if (e.k === 'close') toast(`${e.t.how === 'TP' ? 'TP touché' : e.t.how === 'BE' ? 'Sortie au break-even' : e.t.how === 'SL' ? 'SL touché' : e.t.how === 'trailing' ? 'Trailing stop touché' : 'Trade fermé'} : ${sg(e.t.r, 2, 'R')}, ${sg(e.t.usd, 0, ' $')}.`); if (e.k === 'be') toast('SL remonté à l’entrée.'); if (e.k === 'pt') toast(`TP partiel : la moitié est fermée à ${sg(e.r, 2, 'R')}.`); }
    if (ev.length || ch) { result(); save(); } else if (App.tab === 'acc' && App.resOn()) App.render(); App.chip(); if (X.draft) preview(); if (T >= m.to) { pause(); toast('Fin des données.'); }
  }
  const next = () => { const i = V.idx(X.T), e = V.end(i); return go(X.T < e ? e : V.end(Math.min(i + 1, V.F.t.length - 1))); };
  const prev = () => { pause(); const i = V.idx(X.T); return go(V.F.t[Math.max(1, i)]); };
  function pause() { clearTimeout(X.play); X.play = 0; ui(); }
  function play() { if (X.play) return pause(); const tick = async () => { await next(); if (X.play) X.play = setTimeout(tick, 1000 / X.speed); }; X.play = setTimeout(tick, 60); ui(); }
  function nextSession() { pause(); let d = Math.floor((X.T + MB.nyOffset(X.T)) / 1440), t; do { t = d * 1440 + 570; t -= MB.nyOffset(t + 300); d++; } while (t <= X.T || [0, 6].includes(new Date((t + MB.nyOffset(t)) * 6e4).getUTCDay())); const i = V.idx(t); return go(t <= V.end(i) || i + 1 >= V.F.t.length ? t : V.F.t[i + 1]); }
  function ui() { for (const b of document.querySelectorAll('[data-act=rPlay]')) { b.firstElementChild.className = 'i ' + (X.play ? 'pause' : 'play'); b.setAttribute('aria-label', X.play ? 'Pause' : 'Lecture'); } for (const b of document.querySelectorAll('[data-act=rSpeed]')) b.textContent = '×' + X.speed; }
  X.chip = () => { if (!X.on) return; const b = X.b, o = live(); $('chip').innerHTML = `<i class="i play2"></i><span>Compte <b>${nb(b.bal + o)} $</b> <b class="${cl(b.bal + o - b.start)}">${sg(b.bal + o - b.start, 0, ' $')}</b> <em>${b.pos.length} ouvert${b.pos.length > 1 ? 's' : ''}, ${b.orders.length} en attente</em></span>`; $('rAcc').innerHTML = `${nb(b.bal + o)} $`; const p = px(), r = b.pos.reduce((a, q) => a + b.live(q, p), 0); $('tpS').textContent = Number.isFinite(p) ? f(p) : ''; $('tpB').textContent = Number.isFinite(p) ? f(p + b.spread) : ''; $('tpC').hidden = !b.pos.length; $('tpR').textContent = sg(r, 2, 'R') || '0R'; $('tpR').className = cl(r); };

  // ---- ordres
  const broken = () => { const A = MB.activeRules(rules().L); return MB.broken(A, X.T, X.b.trades, X.b.pos, X.b.risk); };
  const ruleName = (k) => { const r = (rules().L || []).find((q) => q.k === k); return MB.RULES[k][0] + (r?.v ? ' : ' + r.v : ''); };
  function setup(type, d) { // prix proposés à partir de l'ATR
    const a = atr(), p = px(), sp = X.b.spread, e = type === 'market' ? (d > 0 ? p + sp : p) : p + (type === 'limit' ? -d : d) * a * 1.2, A = MB.activeRules(rules().L), be = A.be || null, pt = A.pt || null, trail = A.trail || null;
    X.draft = { type, d, price: rnd(e), sl: rnd(e - d * 1.5 * a), tp: rnd(e + d * 3 * a), risk: X.draft?.risk ?? X.b.risk, be: X.draft ? X.draft.be : be, pt: X.draft ? X.draft.pt : pt, trail: X.draft ? X.draft.trail : trail };
  }
  function preview() { const q = X.draft; if (q?.type === 'market') { const p = px(); q.price = rnd(q.d > 0 ? p + X.b.spread : p); } chart.extra = q ? [q.price, q.sl, q.tp] : null; if (q) calc(); chart.draw(); }
  function calc() {
    const q = X.draft, el = $('oCalc'); if (!q || !el) return; const k = Math.abs(q.price - q.sl), usd = X.b.bal * q.risk / 100, L = MB.lots(S.sym, usd, k, q.price), err = X.b.check({ ...q, px: px() }), br = broken(), txt = (rules().L || []).filter((r) => r.on && r.k === 'text');
    const rr = Number.isFinite(q.tp) ? Math.abs(q.tp - q.price) / k : NaN;
    el.innerHTML = `<div class="row2"><span>Taille</span><b>${Number.isFinite(L) ? nb(L, 2) + ' lot' + (L >= 2 ? 's' : '') : '–'}</b><span>RR</span><b>${Number.isFinite(rr) ? '1:' + nb(rr, 2).replace(/,?0+$/, '') : '–'}</b><span>Si TP</span><b class="pos">${Number.isFinite(rr) ? sg(usd * rr, 0, ' $') : '–'}</b><span>Si SL</span><b class="neg">${sg(-usd, 0, ' $')}</b></div><p class="note">1 lot = ${MB.LOT[S.sym][1]}. Vérifie chez ton broker.</p>${txt.length ? `<div class="remind"><b>Tes rappels</b>${txt.map((r) => `<span>${esc(r.txt)}</span>`).join('')}</div>` : ''}${err ? `<p class="bad">${err}</p>` : ''}${br.length ? `<p class="bad">${rules().block === false ? 'Attention, règle cassée : ' : 'Bloqué par ta règle : '}${esc(br.map(ruleName).join(', '))}</p>` : ''}`;
    const b = $('oGo'); b.disabled = !!err || (br.length > 0 && rules().block !== false); b.textContent = q.type === 'market' ? `${side(q.d)} maintenant` : `Placer ${side(q.d)} ${NAMES[q.type]}`;
  }
  function place(q) { const br = broken(); if (br.length && rules().block !== false) { toast('Bloqué par ta règle : ' + br.map(ruleName).join(', ')); return false; } const err = X.b.place({ ...q, px: px() }, X.T); if (err) { toast(err); return false; } if (br.length) toast('Attention, règle cassée : ' + br.map(ruleName).join(', ')); result(); save(); return true; }
  POPS.order = () => { if (!X.draft) setup('limit', 1); const q = X.draft, p = px(); setTimeout(preview); return ['Passer un ordre', `<div class="kinds k3">${KINDS.map(([t, d]) => `<button type="button" data-act="oKind" data-k="${t}" data-d="${d}" aria-pressed="${q.type === t && q.d === d}">${side(d)} ${t === 'market' ? 'direct' : t}</button>`).join('')}</div>
<div class="f3"><div class="f"><label for="oPx">Prix</label><input type="text" inputmode="decimal" id="oPx" value="${inp(q.price)}"${q.type === 'market' ? ' disabled' : ''}></div><div class="f"><label for="oSl">Stop loss</label><input type="text" inputmode="decimal" id="oSl" value="${inp(q.sl)}"></div><div class="f"><label for="oTp">Take profit</label><input type="text" inputmode="decimal" id="oTp" value="${inp(q.tp)}"></div><div class="f"><label for="oRisk">Risque (%)</label><input type="text" inputmode="decimal" id="oRisk" value="${String(q.risk).replace('.', ',')}"></div><div class="f"><label for="oBe">Break-even auto</label><select id="oBe">${[['', 'Non'], ['1', 'à 1R'], ['1.5', 'à 1,5R'], ...(q.be && ![1, 1.5].includes(q.be) ? [[q.be, `à ${String(q.be).replace('.', ',')}R`]] : [])].map(([v, n]) => `<option value="${v}"${String(q.be || '') === String(v) ? ' selected' : ''}>${n}</option>`).join('')}</select></div>${[['oPt', 'TP partiel, 50 %', q.pt], ['oTr', 'Trailing stop', q.trail]].map(([id, n, v]) => `<div class="f"><label for="${id}">${n}</label><select id="${id}">${[['', 'Non'], ['1', 'à 1R'], ['1.5', 'à 1,5R'], ['2', 'à 2R'], ...(v && ![1, 1.5, 2].includes(v) ? [[v, `à ${String(v).replace('.', ',')}R`]] : [])].map(([a, b]) => `<option value="${a}"${String(v || '') === String(a) ? ' selected' : ''}>${b}</option>`).join('')}</select></div>`).join('')}</div><div id="oCalc"></div><button type="button" class="b blue big" id="oGo" data-act="oGo"></button><p class="note">Tu peux déplacer les lignes prix, SL et TP sur le chart. Prix actuel : ${f(p)}.</p>`]; };
  POPS.replay = () => {
    const L = Object.entries(Store.c.sessions).sort((a, b) => b[1].at - a[1].at).slice(0, 5), m = info(S.sym), d0 = App.bars ? chart.timeAt(Math.min(App.bars.t.length - 1, Math.round(chart.right - chart.pw / chart.bw * .3))) : m.to;
    return ['Replay', `<p class="note">Choisis où commencer sur ${S.sym} : le futur est caché et tu avances bougie par bougie.</p><div class="kinds"><button type="button" data-act="rPick">Choisir sur le chart</button><button type="button" data-act="rRandom">Date au hasard</button></div><div class="f"><label for="rD">Date</label><input type="date" id="rD" min="${iso(m.from + 5760)}" max="${iso(m.to)}" value="${iso(d0)}"></div><div class="f"><label for="rH">Heure</label><input type="time" id="rH" value="09:30"></div><button type="button" class="li" role="checkbox" data-act="rHide" aria-checked="${!!X.hide}">Cacher la date<span class="ck"></span></button><button type="button" class="li" data-act="inOpen"><span>Mes indicateurs <small>${esc(S.ind.ids.map((i) => Store.c.codes[i]?.name).filter(Boolean).join(', ') || 'aucun')}</small></span><i class="i rt"></i></button><button type="button" class="b blue big" data-act="rGo">Commencer</button><p class="note">Compte de départ : ${nb(S.acc)} $, risque ${String(S.risk).replace('.', ',')} % par trade. Ça se change dans Réglages.</p>${L.length ? `<h3>Reprendre une session</h3>${L.map(([k, s]) => `<button type="button" class="li" data-act="rResume" data-id="${esc(k)}"><span>${esc(s.name)} <small>${s.hide ? 'date cachée' : day(s.T)}, ${s.b.trades.length} trades</small></span><b class="${cl(s.b.bal - s.b.start)}">${sg(s.b.bal - s.b.start, 0, ' $')}</b></button>`).join('')}` : ''}`];
  };
  POPS.rmenu = () => ['Replay', `<button type="button" class="li" data-act="rSession">Aller à la prochaine ouverture de New York (09:30)</button><button type="button" class="li" data-act="inOpen">Mes indicateurs</button><button type="button" class="li" data-act="rAccount">Voir le compte, les positions et les trades</button><button type="button" class="li" data-act="rDash">Ma performance</button><div class="li" style="cursor:default"><span>Vitesse</span><span class="seg">${[1, 3, 10, 30].map((v) => `<button type="button" data-act="rSp" data-v="${v}" aria-pressed="${v === X.speed}">×${v}</button>`).join('')}</span></div><button type="button" class="li" role="checkbox" data-act="rHide" aria-checked="${!!X.hide}">Cacher la date<span class="ck"></span></button><button type="button" class="b line" data-act="rStop">Quitter le replay</button>`];

  // ---- compte (onglet des résultats)
  App.rAcc = (B) => {
    const b = X.b, p = px(), A = MB.activeRules(rules().L), pct = (b.bal - b.start) / b.start * 100, bar = (l, v, max, c) => `<div class="pbar"><div><span>${l}</span><span>${nb(Math.max(0, v), 2)} % sur ${nb(max, 1)} %</span></div><i><u style="width:${Math.max(0, Math.min(100, v / max * 100))}%;background:${c}"></u></i></div>`;
    const dayR = b.trades.filter((t) => MB.tradeDay(t.t1) === MB.tradeDay(X.T)).reduce((a, t) => a + t.usd, 0) / b.start * 100, xb = (id, act, n) => `<button type="button" class="b line" data-act="${act}" data-id="${id}">${n}</button>`;
    const T = b.trades.filter((t) => t.x != null), s = Object.assign(MB.stats(T), { unit: 'R' }), last = T.at(-1); let nR = 0; for (let i = T.length - 1; i >= 0 && T[i].r > 0 === last.r > 0; i--) nR++; // série en cours
    const dash = `<h3 class="gap">Ma performance</h3>${T.length ? `<div class="sp" style="height:70px">${T.length > 1 ? App.spark(s, 70) : ''}</div><div class="ms four">${[['Résultat', sg(s.net, 2, 'R') || '0R', cl(s.net)], ['Réussite', `${nb(s.wr)} % <small>${s.w} sur ${s.n}</small>`, ''], ['Profit factor', Number.isFinite(s.pf) ? nb(s.pf, 2) : '–', ''], ['Drawdown max', sg(-s.dd, 2, 'R') || '0R', ''], ['Gain moyen', s.w ? sg(s.aw, 2, 'R') : '–', ''], ['Perte moyenne', s.l ? sg(-s.al, 2, 'R') : '–', ''], ['Série en cours', `${nR} ${last.r > 0 ? 'gain' : 'perte'}${nR > 1 ? 's' : ''}`, last.r > 0 ? 'pos' : 'neg'], ['Trades', nb(s.n), '']].map(([l, v, c]) => `<div class="st"><span>${l}</span><strong class="${c}">${v}</strong></div>`).join('')}</div><p><button type="button" class="b blue" data-act="rDash">Voir tout : calendrier, heures, journal</button></p>` : '<p class="note">Ferme un premier trade : ta réussite, ta courbe et ton drawdown s’affichent ici.</p>'}`;
    B.innerHTML = `<div class="acc"><div class="kpi">${[['Solde', `<strong>${nb(b.bal)} $</strong><small>départ ${nb(b.start)} $</small>`], ['Résultat', `<strong class="${cl(b.bal - b.start)}">${sg(b.bal - b.start, 0, ' $')}</strong><small>${sg(pct, 2, ' %')}</small>`], ['En cours', `<strong class="${cl(live())}">${sg(live(), 0, ' $') || '0 $'}</strong><small>${b.pos.length} position${b.pos.length > 1 ? 's' : ''}</small>`]].map(([l, v]) => `<div><span>${l}</span>${v}</div>`).join('')}</div>${A.target || A.total || A.lossDay ? `<div class="chal">${A.target ? bar('Objectif', pct, A.target, '#089981') : ''}${A.lossDay ? bar('Perte du jour', -dayR, A.lossDay, '#f23645') : ''}${A.total ? bar('Perte totale', -pct, A.total, '#f23645') : ''}</div>` : ''}</div>
${b.pos.length ? `<h3 class="gap">Positions ouvertes</h3>${b.pos.map((q) => { const r = b.live(q, p); return `<div class="ordr"><span><b>${side(q.d)}</b> à ${f(q.e)}<small>SL ${f(q.sl)}${q.tp != null ? ', TP ' + f(q.tp) : ''}${q.got ? `, déjà pris ${sg(q.got, 2, 'R')}` : ''}</small></span><b class="${cl(r)}">${sg(r, 2, 'R')}<small>${sg(r * q.usd, 0, ' $')}</small></b>${r > 0 && q.sl !== q.e ? xb(q.id, 'oBeNow', 'SL à l’entrée') : ''}${r > 0 ? xb(q.id, 'oHalf', 'Fermer 50 %') : ''}${xb(q.id, 'oClose', 'Fermer')}</div>`; }).join('')}` : ''}${b.orders.length ? `<h3 class="gap">Ordres en attente</h3>${b.orders.map((o) => `<div class="ordr"><span><b>${side(o.d)} ${o.type}</b> à ${f(o.price)}<small>SL ${f(o.sl)}${o.tp != null ? ', TP ' + f(o.tp) : ''}, risque ${String(o.risk).replace('.', ',')} %</small></span>${xb(o.id, 'oCancel', 'Annuler')}</div>`).join('')}` : ''}${!b.pos.length && !b.orders.length ? '<p class="note gap">Aucune position ni ordre en attente. Utilise Sell, Buy ou Limit / Stop.</p>' : ''}${dash}<p class="gap"><button type="button" class="b line" data-act="rRules">${(rules().L || []).length ? `Mes règles du replay (${rules().L.length})` : 'Ajouter mes règles'}</button></p>`;
  };

  // ---- lignes d'ordre sur le chart, déplaçables
  const lines = () => { if (!X.on) return []; const L = [], b = X.b, add = (id, k, p, c, s, on = true) => { if (Number.isFinite(p)) L.push({ id, k, p, c, s, on }); };
    for (const p of b.pos) { const r = b.live(p, px()); add(p.id, 'e', p.e, '#2257e7', `${side(p.d)} ${sg(r, 2, 'R') || '0R'}`, false); add(p.id, 'sl', p.sl, '#c81e2e', p.sl === p.e ? 'BE' : 'SL ' + sg((p.sl - p.e) * p.d / Math.abs(p.e - p.sl0) * p.usd * (p.q ?? 1), 0, ' $')); add(p.id, 'tp', p.tp, '#067a67', 'TP ' + sg((p.tp - p.e) * p.d / Math.abs(p.e - p.sl0) * p.usd * (p.q ?? 1), 0, ' $')); }
    for (const o of b.orders) { const u = b.bal * o.risk / 100; add(o.id, 'e', o.price, '#2257e7', `${side(o.d)} ${o.type}`); add(o.id, 'sl', o.sl, '#c81e2e', 'SL ' + sg(-u, 0, ' $')); add(o.id, 'tp', o.tp, '#067a67', 'TP ' + sg(u * Math.abs(o.tp - o.price) / Math.abs(o.price - o.sl), 0, ' $')); }
    const q = X.draft; if (q) { const u = b.bal * q.risk / 100; add('d', 'e', q.price, '#5b6f9e', `${side(q.d)} ${q.type} ?`, q.type !== 'market'); add('d', 'sl', q.sl, '#c81e2e', 'SL ' + sg(-u, 0, ' $')); add('d', 'tp', q.tp, '#067a67', 'TP ' + sg(u * Math.abs(q.tp - q.price) / Math.abs(q.price - q.sl), 0, ' $')); }
    return L; };
  chart.layers.push({ over(c) { for (const l of lines()) { const y = chart.Y(l.p); c.strokeStyle = l.c; c.lineWidth = 1.5; c.setLineDash(l.k === 'e' ? [] : [6, 4]); c.beginPath(); c.moveTo(0, y); c.lineTo(chart.pw, y); c.stroke(); c.setLineDash([]); c.font = '600 12.5px Inter, system-ui, sans-serif'; const w = c.measureText(l.s).width + 16, x = chart.pw - w - 8; c.fillStyle = l.c; c.beginPath(); c.roundRect(x, y - 12, w, 24, 4); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(l.s, x + w / 2, y + .5); } }, axis(c, pw) { for (const l of lines()) chart.tag(c, pw, chart.Y(l.p), f(l.p), l.c); } });
  const grab = (x, y, t) => { let b = null; for (const l of lines()) if (l.on) { const q = Math.abs(chart.Y(l.p) - y); if (q < t && (!b || q <= b[0])) b = [q, l]; } return b?.[1]; };
  X.down = (x, y, e) => { const l = X.on && grab(x, y, e.pointerType === 'mouse' ? 8 : 16); if (!l || (e.pointerType !== 'mouse' && x < chart.pw * .45)) return false; X.drag = l; if (l.id !== 'd') X.b.save(X.T - .5); return true; };
  X.move = (x, y) => { const l = X.drag, p = rnd(chart.P(y)); if (l.id === 'd') { const k = { e: 'price', sl: 'sl', tp: 'tp' }[l.k], q = X.draft, o = q.price; q[k] = p; if (l.k === 'e') { q.sl = rnd(q.sl + p - o); q.tp = rnd(q.tp + p - o); } for (const [i, v] of [['oPx', q.price], ['oSl', q.sl], ['oTp', q.tp]]) if ($(i)) $(i).value = inp(v); calc(); } else X.b.edit(l.id, l.k, p, px()); };
  X.up = () => { const l = X.drag; X.drag = null; if (l?.id !== 'd') { result(); save(); } else preview(); };
  X.hover = (x, y) => X.on && grab(x, y, 8) ? 'ns-resize' : null;

  // ---- actions
  const A = App.acts, startAt = () => { const [y, m, d] = $('rD').value.split('-').map(Number), [h, i] = ($('rH').value || '09:30').split(':').map(Number); if (!y) return null; const u = Date.UTC(y, m - 1, d, h, i) / 6e4; return u - MB.tzOffset(S.tz, u); };
  A.rGo = () => { const t = startAt(); if (t) start(t); };
  A.rPick = () => { closePop(); X.pick = true; toast('Touche la bougie où le replay doit commencer.', 8000); };
  X.tap = (x) => { if (!X.pick) return false; X.pick = false; $('toast').hidden = true; const i = Math.max(0, Math.min(chart.d.t.length - 1, Math.round(chart.I(x)))); start(chart.d.t[i] + tfMin(S.tf)); return true; };
  A.rRandom = () => { const m = info(S.sym), a = m.from + 90 * 1440, b = m.to - 45 * 1440; let t, w; do { t = a + Math.random() * (b - a); w = new Date((t + MB.nyOffset(t)) * 6e4).getUTCDay(); } while (w === 0 || w === 6); const L = Math.floor((t + MB.nyOffset(t)) / 1440) * 1440 + 540 + Math.floor(Math.random() * 12) * 5; start(L - MB.nyOffset(L + 300)); };
  A.rHide = (b) => { X.hide = !X.hide; b.setAttribute('aria-checked', X.hide); if (X.on) { chart.hideDate = X.hide; two.c && (two.c.hideDate = X.hide); chart.draw(); save(); if (App.resOn()) App.render(); } };
  A.rResume = (b) => { const s = Store.c.sessions[b.dataset.id]; if (s) start(s.T, { ...s, id: b.dataset.id }); };
  A.rPlay = play; A.rNext = () => { pause(); next(); }; A.rPrev = prev; A.rStop = () => stop(); A.rSession = () => { closePop(); nextSession(); };
  A.rSpeed = () => { X.speed = { 1: 3, 3: 10, 10: 30, 30: 1 }[X.speed]; ui(); }; A.rSp = (b) => { X.speed = +b.dataset.v; ui(); for (const q of b.parentElement.children) q.setAttribute('aria-pressed', q === b); };
  A.rAccount = () => { closePop(); App.tab = 'acc'; App.openRes(!App.resOn()); }; A.rDash = () => { closePop(); if (!X.b?.trades.length) { toast('Ferme un premier trade, puis reviens voir ta performance.'); return; } pause(); save(true); App.openStrat(X.id, 'perf'); }; A.rRules = () => { App.openStrat?.('replay', 'rules'); };
  A.oKind = (b) => { setup(b.dataset.k, +b.dataset.d); App.rePop(); };
  A.oGo = () => { if (place(X.draft)) { X.draft = null; chart.extra = null; closePop(); chart.draw(); } };
  A.quick = (b) => { if (!X.on || !chart.d) return; const keep = X.draft; setup('market', +b.dataset.d); const q = X.draft; X.draft = keep; if (place(q)) toast(`${side(q.d)} à ${f(X.b.pos.at(-1)?.e ?? q.price)}. SL et TP posés à 1,5 et 3 ATR : déplace leurs lignes si tu veux.`, 6000); };
  A.closeAll = () => { if (!X.on || !X.b.pos.length) return; const n0 = X.b.trades.length; for (const p of [...X.b.pos]) X.b.exit(p.id, px(), X.T); const L = X.b.trades.slice(n0); toast(`${L.length > 1 ? L.length + ' trades fermés' : 'Trade fermé'} : ${sg(L.reduce((a, t) => a + t.r, 0), 2, 'R') || '0R'}, ${sg(L.reduce((a, t) => a + t.usd, 0), 0, ' $') || '0 $'}.`); result(); save(); };
  A.oCancel = (b) => { X.b.cancel(+b.dataset.id, X.T); result(); save(); }; A.oClose = (b) => { X.b.exit(+b.dataset.id, px(), X.T); result(); save(); }; A.oHalf = (b) => { const r = X.b.half(+b.dataset.id, px(), X.T); if (r != null) toast(`Moitié fermée à ${sg(r, 2, 'R') || '0R'}.`); result(); save(); }; A.oBeNow = (b) => { const p = X.b.pos.find((q) => q.id === +b.dataset.id); X.b.save(X.T - .5); if (p && !X.b.edit(p.id, 'sl', p.e, px())) toast('Le prix est trop près de l’entrée.'); result(); save(); };
  document.addEventListener('input', (e) => { const q = X.draft, k = { oPx: 'price', oSl: 'sl', oTp: 'tp', oRisk: 'risk' }[e.target.id]; if (!q || !k) return; const v = toNum(e.target.value); q[k] = k === 'tp' && !v ? NaN : k === 'risk' ? Math.max(.01, v) : v; chart.extra = [q.price, q.sl, q.tp]; calc(); chart.draw(); });
  document.addEventListener('change', (e) => { const k = { oBe: 'be', oPt: 'pt', oTr: 'trail' }[e.target.id]; if (k && X.draft) X.draft[k] = +e.target.value || null; });
  const cp = App.closePop; App.closed = () => { if (!App.re && X.draft && !document.getElementById('oGo')) { X.draft = null; chart.extra = null; chart.draw(); } }; void cp;
  App.key = (e) => { if (!X.on || App.app.dataset.page !== 'chart' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === ' ') { e.preventDefault(); play(); } else if (e.key === '.' || (e.key === 'ArrowRight' && e.shiftKey)) A.rNext(); else if (e.key === ',' || (e.key === 'ArrowLeft' && e.shiftKey)) prev(); };

  // ---- deuxième chart
  const two = App.two = { c: null, v: null };
  two.sync = async () => {
    two.lead = 1;
    const on = !!S.two, mid = document.querySelector('.mid'); mid.classList.toggle('two', on); $('two').hidden = !on; if (!on) { chart.size(); return; }
    if (!two.c) { two.c = new MB.Chart($('chart2'), { view: () => { if (two.lead === 2 && two.c.d) link(two.c, chart); } }); two.v = new View(two.c); }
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
