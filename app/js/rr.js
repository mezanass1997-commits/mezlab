// RR écrit à la main pour chaque stratégie : TP = RR × la distance du SL. Le résultat est recalculé avec les vraies bougies.
{
  const MB = self.MB, App = self.App, { S, $, esc, nb, sg, toNum, tfMin, phone, toast, rpc, cl, info } = App, Store = MB.Store, A = App.acts, L = App.lab;
  const U = (x, d = 1) => sg(Math.abs(x) < .5 / 10 ** d ? 0 : x, d, 'R') || '0R', fr = (v) => String(+(+v).toFixed(2)).replace('.', ','), code = (id) => Store.c.codes[id], strat = (c) => App.isStrat(c?.src || '');
  // « 2 », « 2,5 » ou « 1:3 » ; vide = TP du code
  App.rrNum = (s) => { const m = /[:/]\s*([\d.,]+)/.exec(String(s)), v = toNum(m ? m[1] : s); return v > 0 ? Math.min(50, Math.max(.1, Math.round(v * 100) / 100)) : 0; };
  App.rrOf = (c) => MB.setOf(c?.cfg).rr; const h1 = (m) => `${Math.floor(m / 60) % 24}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
  App.setText = (cfg) => { const w = MB.setOf(cfg), K = MB.sesOf(w.hours), o = []; if (w.rr) o.push('RR 1:' + fr(w.rr)); if (w.hours) o.push(K ? MB.SES.filter((x) => K.includes(x[0])).map((x) => x[1]).join(' + ') : `${h1(w.hours[0])} à ${h1(w.hours[1])}, New York`); return o.join(', '); };
  const can = (c) => !!c?.last && (strat(c) || (!!c.cfg && c.cfg.sl !== 'none')) && (c.last.unit === 'R' || !c.last.n);
  App.rrCan = (id) => can(code(id));
  const busy = () => App.running || L.job || L.on;

  // recalcul sans relancer le code Pine : les signaux du dernier backtest sont gardés avec lui. null = il faut relancer
  async function load(id) { const c = code(id), run = c?.last && await Store.getRun(id, c.last.at || 0); if (!run) return null; const sg0 = await Store.getSig(id, run.at); return sg0 ? { c, run, sg: sg0 } : null; }
  function sim(q, cfg, w = 0) {
    const { c, run, sg: G } = q, rd = Store.c.rules[q.id]?.bt ? MB.activeRules(Store.c.rules[q.id].L) : {}, rules = Object.keys(rd).length ? rd : null;
    return rpc(w, { op: 'sim', sym: run.sym, tf: run.tf, from: run.from, to: run.to, years: info(run.sym).years, S: G.L ? null : G, list: G.L ? MB.rawList(G.L) : null, cfg: { ...cfg, tfMin: tfMin(run.tf), rules, risk: S.risk }, cost: App.costFor(c, run.sym) }).then((o) => ({ ...o, rules }));
  }
  // change le RR d'une stratégie partout : résultat, calendrier, ensemble, prop firm et code Pine
  App.setSet = async (id, w) => {
    const c = code(id), d = c || App.draft, was = MB.setOf(d.cfg), nw = { ...was, ...w }; if (busy()) { toast('Un calcul est déjà en cours.'); told(); return false; } if (JSON.stringify(was) === JSON.stringify(nw)) return true;
    const cfg = MB.withSet(d.cfg, nw, strat(d)), R = App.R;
    if (!c?.last) { if (c) Store.set('codes', id, { ...c, cfg }); if (!c || App.draft.id === id) App.setDraft({ cfg }); told(); return true; } // pas encore de backtest : ce sera pris en compte au prochain
    if (R?.sim && !R.kind && R.id === id && App.draft.id === id) { R.cfg = cfg || {}; R.at = 0; await App.calc(); told(); return true; } // un nouveau résultat, pas l'ancien corrigé
    L.on = { p: 0, n: `${c.name}${App.setText(cfg) ? ', ' + App.setText(cfg) : ''}` }; told(); let ok = false;
    try {
      const q = await load(id); if (q) { q.id = id; const o = await sim(q, cfg || {}); save(id, cfg, q, o); ok = true; }
      else { const old = App.draft; App.openCode(id); App.setDraft({ cfg, per: c.last?.per || c.per }); ok = await new Promise((r) => App.run({ stay: 1, done: r }).catch(() => r(false))); await new Promise((r) => setTimeout(r, 1400)); if (old.id !== id) { if (old.id && code(old.id)) App.openCode(old.id); else App.draft = old; } }
    } catch { toast('Le calcul s’est arrêté. Réessaie.'); } L.on = null; told(); return ok;
  };
  function save(id, cfg, q, o) {
    const c = code(id), last = { ...App.lastOf(o.stats, q.run, c.last.per, o.rules), at: Store.now() }, w = MB.setOf(cfg); if (w.rr) last.rr = w.rr; if (w.hours) last.h = w.hours;
    Store.set('codes', id, { ...c, cfg, last, runs: [...(c.runs || []), last].slice(-30) }); if (App.draft.id === id) App.draft = { ...App.draft, cfg };
    Store.setRun(id, { name: c.name, sym: q.run.sym, tf: q.run.tf, from: q.run.from, to: q.run.to, unit: o.stats.unit, sg: q.sg }, o.trades, last.at); App.runNow(id, { name: c.name, sym: q.run.sym, tf: q.run.tf, from: q.run.from, to: q.run.to, trades: o.trades }, last.at);
  }
  function told() { const p = App.app.dataset.page; if (p === 'labo') { if (L.tab === 'mix') App.mix.side(); else App.labDraw(true); } else if (p === 'strat') App.drawStrat(); else if (p === 'pine') App.fillPine(); }

  // ---- les réglages : une case pour le RR, des boutons pour les sessions, avec les heures du Maroc
  // les sessions suivent le marché (New York). Elles s'affichent dans l'heure choisie dans Réglages, et le changement d'heure est compté tout seul
  const TZ = { 'America/New_York': 'de New York', 'Africa/Casablanca': 'du Maroc', 'Europe/London': 'de Londres', 'Europe/Paris': 'de Paris', 'Asia/Dubai': 'de Dubaï', 'Asia/Tokyo': 'de Tokyo', 'Australia/Sydney': 'de Sydney', 'America/Chicago': 'de Chicago', UTC: 'UTC' }, off = (t) => MB.tzOffset(S.tz, t) - MB.nyOffset(t), nowM = () => Math.floor(Store.now() / 6e4), hr = (m) => h1((m + off(nowM()) + 2880) % 1440), tzN = () => 'heure ' + (TZ[S.tz] || TZ.UTC);
  App.sesHrs = (k) => { const x = MB.SES.find((q) => q[0] === k); return `${hr(x[2])} à ${hr(x[3])}`; }; App.tzName = tzN;
  const season = () => { const n = nowM(), d = off(n + 262800) - off(n); return d ? ` ${MB.nyOffset(n) === -300 ? 'En été' : 'En hiver'}, c’est ${Math.abs(d) / 60}h plus ${d < 0 ? 'tôt' : 'tard'} : l’app s’en occupe toute seule.` : ''; };
  App.setTz = (v) => { S.tz = v; App.saveSet(); App.chart.tz = v; App.chart.draw(); App.render(); told(); };
  A.sesTz = () => { App.setTz(S.tz === 'Africa/Casablanca' ? 'America/New_York' : 'Africa/Casablanca'); toast(`Tout est affiché à l’${tzN()}, le chart aussi. Les sessions restent les mêmes.`); };
  const tzB = () => `<button type="button" class="tzb" data-act="sesTz" title="Changer l’heure affichée">${tzN()}<i class="i sw"></i></button>`;
  const chips = (id, w, off) => { const K = MB.sesOf(w.hours); return `<div class="ses" role="group" aria-label="Sessions">${MB.SES.map(([k, n, a, b]) => `<button type="button" data-act="sesT" data-id="${esc(id || '')}" data-k="${k}" aria-pressed="${!!K?.includes(k)}"${off ? ' disabled' : ''}>${n}<small>${hr(a)} à ${hr(b)}</small></button>`).join('')}</div>`; };
  const box = (id, p, w, off) => { const c = code(id) || App.draft, own = c.cfg?.tp === 'rr' && !w.rr, no = !!code(id)?.last && !can(code(id)); return `<input type="text" inputmode="decimal" id="${p}RR" data-rr="${esc(id || '')}" value="${w.rr ? fr(w.rr) : ''}" placeholder="${own ? fr(c.cfg.tpK) : 'TP du code'}" autocomplete="off"${off || no ? ' disabled' : ''}>`; };
  App.setHtml = (id, p) => { const c = code(id) || App.draft, w = MB.setOf(c.cfg), K = MB.sesOf(w.hours); return `<div class="f"><label for="${p}RR">RR par trade</label>${box(id, p, w, !!L.on)}</div><div class="sesL"><span>Sessions${tzB()}</span>${chips(id, w, !!L.on)}</div>${w.hours && !K ? `<p class="note">Heures actuelles : ${esc(App.setText({ hours: w.hours }))}. Touche une session pour les changer.</p>` : ''}`; };
  // au-dessus de la performance, de l'analyse et du journal
  const F = $('sF'); let shown = ''; App.rrBar = (id) => {
    const B = F, c = id && code(id); B.hidden = !c; if (!c) { shown = ''; return; } const w = MB.setOf(c.cfg), k = [id, JSON.stringify(w), !!L.on, !!c.last, S.tz].join(); if (k === shown && B.firstChild) return; shown = k;
    const K = MB.sesOf(w.hours), txt = [w.rr ? `TP à ${fr(w.rr)} fois ton SL` : 'RR vide : le TP de ton code', w.hours ? `trades pris seulement en ${K ? MB.SES.filter((x) => K.includes(x[0])).map((x) => x[1]).join(' et ') : App.setText({ hours: w.hours })}` : 'aucune session choisie : toutes'].join(', ');
    const f = document.activeElement?.id === 'sRR'; B.innerHTML = `<label for="sRR"><b>RR par trade</b></label>${box(id, 's', w, !!L.on)}${w.rr ? `<button type="button" class="b line" data-act="rrOff" data-id="${esc(id)}"${L.on ? ' disabled' : ''}>TP du code</button>` : ''}${can(c) ? `<button type="button" class="b line" data-act="rrCmp" data-id="${esc(id)}"${L.on ? ' disabled' : ''}>Comparer les RR</button>` : ''}<span class="sesB"><b>Sessions</b>${tzB()}${chips(id, w, !!L.on)}</span>${L.on ? '<span class="note" id="lOnT">Calcul…</span><i class="lpg"><i id="lOn"></i></i>' : `<span class="note">${esc(txt)}.${season()}</span>`}`; if (f && !L.on) $('sRR').focus({ preventScroll: true });
  };
  A.rrOff = (b) => App.setSet(b.dataset.id, { rr: 0 });
  A.sesT = (b) => { const id = b.dataset.id, c = code(id) || App.draft, K = MB.sesOf(MB.setOf(c.cfg).hours) || [], k = b.dataset.k, N = K.includes(k) ? K.filter((x) => x !== k) : [...K, k]; if (N.length === 3) toast('Les 3 sessions : c’est toute la journée, donc pas de filtre.'); App.setSet(id, { hours: MB.sesHours(N) }); };

  // ---- plusieurs RR d'un coup
  const LIST = [0, 1, 1.5, 2, 2.5, 3, 4, 5]; let T = null;
  A.rrCmp = async (b) => {
    const id = b.dataset.id; if (busy()) { toast('Un calcul est déjà en cours.'); return; } T = { id, rows: [], wait: true }; App.closePop(); App.openPop('rr'); let q = await load(id);
    if (!q) { const old = App.draft, c = code(id); L.on = { p: 0, n: c.name }; App.openCode(id); if (c.last?.per) App.setDraft({ per: c.last.per }); told(); const ok = await new Promise((r) => App.run({ stay: 1, done: r }).catch(() => r(false))); await new Promise((r) => setTimeout(r, 1400)); if (old.id !== id) { if (old.id && code(old.id)) App.openCode(old.id); else App.draft = old; } L.on = null; told(); q = ok && await load(id); if (!q) { App.closePop(); toast('Je n’ai pas pu relancer ce backtest.'); return; } if (!document.querySelector('.pop')) App.openPop('rr'); }
    q.id = id; const c = code(id), now = App.rrOf(c), V = [...new Set([...LIST, now])].sort((x, y) => x - y), out = new Array(V.length); let n = 0;
    await Promise.all(Array.from({ length: Math.min(App.NW, 3) }, async (_, w) => { while (n < V.length) { const i = n++; const o = await sim(q, MB.withSet(c.cfg, { ...MB.setOf(c.cfg), rr: V[i] }, strat(c)) || {}, w).catch(() => null); out[i] = o && { v: V[i], s: o.stats, r: MB.stats(o.trades.filter((t) => t.t0 >= q.run.from + (q.run.to - q.run.from) * .7)) }; } }));
    T = { id, rows: out.filter(Boolean), now }; App.rePop();
  };
  App.POPS.rr = () => { const c = T && code(T.id); return ['Quel RR choisir ?', !c ? '' : T.wait ? `<p>${esc(c.name)}</p><p class="note">Calcul des RR…</p>` : `<p>${esc(c.name)}${MB.setOf(c.cfg).hours ? ', ' + esc(App.setText({ hours: MB.setOf(c.cfg).hours })) : ''}</p><div class="scroll"><table class="d rrT"><thead><tr><th class="l">RR</th><th>Résultat</th><th>Drawdown</th><th>Réussite</th></tr></thead><tbody>${T.rows.map((x) => `<tr class="${x.v === T.now ? 'sel' : ''}" data-act="rrTake" data-v="${x.v}" tabindex="0"><th class="l" scope="row">${x.v ? '1:' + fr(x.v) : 'Code'}</th><td><b class="${cl(x.s.net)}">${U(x.s.net)}</b><small>récent ${U(x.r.net)}</small></td><td>${U(-x.s.dd)}</td><td>${nb(x.s.wr)} %<small>${nb(x.s.n)} trades</small></td></tr>`).join('')}</tbody></table></div><p class="note">Touche une ligne pour prendre ce RR. « Récent » : les derniers 30 % de la période. Choisis un RR bon sur les deux, pas seulement le plus haut.</p>`]; };
  A.rrTake = (b) => { const id = T.id, v = +b.dataset.v; App.closePop(); App.setSet(id, { rr: v }); };
  document.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; if (e.target.matches?.('[data-act=rrTake]')) A.rrTake(e.target); else if (e.target.dataset?.rr !== undefined) e.target.blur(); });
  document.addEventListener('change', (e) => { const t = e.target; if (t.dataset?.rr === undefined) return; const v = App.rrNum(t.value); t.value = v ? fr(v) : ''; setTimeout(() => App.setSet(t.dataset.rr, { rr: v }), 60); }); // le curseur a le temps d'arriver dans la case suivante
}
