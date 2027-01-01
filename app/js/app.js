// Page : marché, timeframe, code Pine, lancement du backtest, résultats. PC et téléphone.
{
  const MB = self.MB, Store = MB.Store, App = self.App = { acts: {} }, $ = (id) => document.getElementById(id), app = $('app');
  const phone = () => matchMedia('(max-width:899px)').matches, wide = () => !phone() && (S.side || (innerWidth >= 1200 ? 'right' : 'bottom')) === 'bottom', narrow = () => !wide(); // résultats : à droite du chart, en bas, ou panneau du téléphone
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nb = (x, d = 0) => { if (!Number.isFinite(x)) return x === Infinity ? '∞' : '–'; const s = Math.abs(x).toFixed(d).split('.'); return s[0].replace(/(\d)(?=(\d{3})+$)/g, '$1 ') + (s[1] ? ',' + s[1] : ''); };
  const sg = (x, d = 1, u = '') => (x > 0 ? '+' : x < 0 ? '−' : '') + nb(Math.abs(x), d) + u;
  const toNum = (s) => { const v = parseFloat(String(s).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(v) ? v : 0; };
  const MOIS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];
  const TFN = Object.fromEntries(MB.TFS), tfMin = MB.tfMin;
  const PER = [['3', '3 derniers mois'], ['6', '6 derniers mois'], ['12', '1 an'], ['36', '3 ans'], ['0', 'Tout, depuis 2020']];
  const THEMES = { ict: ['ICT', { bg: '#161824', up: '#ffffff', ub: '#ffffff', dn: '#2962ff', grid: false }], cla: ['Vert et rouge', { bg: '#131722', up: '#089981', ub: '#089981', dn: '#f23645', grid: true }], noir: ['Noir et gris', { bg: '#000000', up: '#ffffff', ub: '#ffffff', dn: '#6b7280', grid: false }], clair: ['Clair', { bg: '#ffffff', up: '#089981', ub: '#089981', dn: '#f23645', grid: true }], pap: ['Blanc et noir', { bg: '#ffffff', up: '#ffffff', ub: '#111318', dn: '#111318', grid: false }] };

  // ---- réglages gardés sur cet appareil
  const LS = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
  const S = Object.assign({ sym: 'US100', tf: '5', theme: 'ict', colors: null, mode: 'sombre', tz: 'America/New_York', acc: 10000, risk: 1, show: { lines: true, zones: true, trades: true, table: false }, kz: false, news: false, swap: '', swf: {}, side: null, magnet: false, two: null, tags: ['FVG', 'Order block', 'Liquidité', 'Erreur'] }, LS.get('mb.set', {}));
  if (!MB.MARKETS[S.sym]) S.sym = 'US100'; if (!TFN[S.tf]) S.tf = '5';
  const saveSet = () => LS.set('mb.set', S);
  let draft = Object.assign({ id: null, name: '', src: '', sym: S.sym, tf: S.tf, per: '0', sp: null, com: 0, cfg: null, vals: null }, LS.get('mb.draft', {}));
  for (const x of [S, draft]) if (!TFN[x.tf]) x.tf = '5'; if (MB.big(draft.tf) && draft.tf !== 'D') draft.tf = '60'; S.tfb = Array.isArray(S.tfb) ? S.tfb.filter((k) => TFN[k]) : ['1', '3', '5', '15', '30', '60', '240', 'D'];
  const TFL = (k) => k === 'D' ? '1 jour' : k === 'W' ? '1 semaine' : k === 'M' ? '1 mois' : +k < 60 ? `${k} minute${+k > 1 ? 's' : ''}` : `${k / 60} heure${+k > 60 ? 's' : ''}`; App.acts.tfFav = (b) => { const k = b.dataset.k; S.tfb = S.tfb.includes(k) ? S.tfb.filter((q) => q !== k) : [...S.tfb, k]; saveSet(); b.setAttribute('aria-pressed', S.tfb.includes(k)); heads(); };
  const saveDraft = () => LS.set('mb.draft', draft);
  let INDEX = null, R = null, tab = 'sum', sel = -1, running = null;

  // ---- workers
  const cores = navigator.hardwareConcurrency || 4, NW = phone() ? (cores >= 6 ? 2 : 1) : Math.max(1, Math.min(4, cores - 1)), CAP = phone() ? 42000 : 75000;
  const pool = []; let rid = 0;
  const wk = (i) => { if (!pool[i]) { const w = new Worker('js/worker.js'); w.p = {}; w.onmessage = (e) => { const m = e.data, q = w.p[m.id]; if (!q) return; if (m.part !== undefined) { q.say?.(m.part); return; } delete w.p[m.id]; if (m.err !== undefined) q.no(Object.assign(new Error(m.err), { line: m.line })); else q.ok(m.ok); }; w.onerror = (e) => { for (const k in w.p) { w.p[k].no(new Error(e.message || 'le calcul s’est arrêté (mémoire ?)')); delete w.p[k]; } }; pool[i] = w; } return pool[i]; };
  const rpc = (i, m, say) => new Promise((ok, no) => { const w = wk(i), id = ++rid; w.p[id] = { ok, no, say }; w.postMessage({ ...m, id }); });

  // ---- chart
  const chart = new MB.Chart($('chart'), { down: (x, y, e) => App.down?.(x, y, e), move: (x, y, e) => App.move?.(x, y, e), up: (x, y, c) => App.up?.(x, y, c), hover: (x, y) => App.hover?.(x, y), dbl: (x, y) => App.dbl?.(x, y), keys: (e) => App.arrows?.(e), tap: (x, y) => App.tap?.(x, y), bar: (i, d) => legend(i, d), trade: (t) => { sel = t && R ? R.sim.trades.indexOf(t) : -1; legendTrade(t); markRow(); }, view: (a) => { if (a < 60 && !App.replay?.on) older(); const h = !(part && a < 4); if ($('hist').hidden !== h) $('hist').hidden = h; App.linked?.(); } });
  let bars = null, part = false, barsFrom = 0, loading = 0, loadedP = Promise.resolve();
  const info = (s) => INDEX.m[s], range = (sym, tf) => { const m = info(sym); return { sym, tf, years: m.years, from: m.from, to: m.to + 1 }; };
  { const st = chart.setTrades; chart.setTrades = function (t) { st.call(this, t); app.toggleAttribute('data-tr', !!t?.length); }; } // les flèches « trade précédent, suivant » : seulement quand il y a des trades
  const loadBars = (keep) => loadedP = load0(keep);
  async function load0(keep) {
    const n = ++loading, m = info(S.sym), dc = MB.MARKETS[S.sym].dec; part = false; if (App.live?.on && !App.replay?.on) { if (MB.LIVE[S.sym]) return live0(n, keep); App.live.none(); } const small = tfMin(S.tf) < 5, W = App.replay?.span?.(); let to = m.to + 1; if (W) { [barsFrom, to] = W; if (!keep) { bars = null; chart.msg = 'Chargement des bougies…'; } }
    else if (!keep) { barsFrom = small ? Math.max(m.from, to - (S.tf === '1' ? 120 : 365) * 1440) : m.from; bars = null; chart.d = null; chart.msg = 'Chargement des bougies…'; chart.draw(); }
    try {
      const ask = { op: 'bars', sym: S.sym, tf: S.tf, years: m.years, from: barsFrom, to };
      if (!keep && !W && !App.replay?.on) { // les derniers mois d'abord : le chart s'ouvre, puis toute l'histoire arrive derrière. bars reste vide jusque-là
        const q = await rpc(0, { ...ask, quick: true }).catch(() => null); if (n !== loading) return; if (q?.t.length > 30) { part = true; chart.set(q, tfMin(S.tf), dc, false); legend(q.t.length - 1, q); overlay(); App.barsReady?.(); App.splashOff?.(); }
      }
      const d = await rpc(0, ask); if (n !== loading) return; keep ||= part; part = false; bars = d; if (App.replay?.on) { chart.dec = MB.MARKETS[S.sym].dec; await App.replay.rebase(d); return; } chart.set(d, tfMin(S.tf), MB.MARKETS[S.sym].dec, keep); legend(d.t.length - 1, d); overlay(); App.barsReady?.();
    } catch (e) { if (n === loading) { part = false; if (chart.d) { toast('Toute l’histoire du marché n’est pas arrivée. Vérifie ta connexion et recharge la page.', 8000); return; } chart.msg = 'Impossible de charger les bougies. Vérifie ta connexion.'; chart.draw(); toast(e.message); } }
  }
  async function live0(n, keep) { // prix live : les bougies de la source (live.js), pas nos fichiers
    if (!keep && !App.live.has(S.sym, S.tf)) { bars = null; chart.d = null; chart.msg = 'Connexion au prix live…'; chart.draw(); $('legend').innerHTML = `<span><b>${S.sym}</b> ${TFN[S.tf]}</span>`; } let f = null, m = '', stop = false; try { f = await App.live.open(S.sym, S.tf); } catch (e) { m = e.message; stop = !!e.stop; } if (n !== loading) return;
    if (!f && m && App.live.fall) return App.live.fall(m, stop); // la source ne répond pas : nos bougies à la place d'un chart vide
    if (!f) { bars = null; chart.d = null; chart.msg = m || 'Pas de prix live.'; chart.draw(); App.barsReady?.(); App.splashOff?.(); return; } bars = f.D; chart.set(bars, tfMin(S.tf), f.dec, keep); legend(bars.t.length - 1, bars); overlay(); App.barsReady?.(); App.splashOff?.();
  }
  function older() { if (App.live?.on && MB.LIVE[S.sym]) { App.live.older(); return; } const m = info(S.sym); if (!bars || tfMin(S.tf) >= 5 || barsFrom <= m.from || older.busy) return; older.busy = true; barsFrom = Math.max(m.from, barsFrom - (S.tf === '1' ? 180 : 365) * 1440); loadBars(true).finally(() => { older.busy = false; }); }
  const tvTf = App.tvTf = (tf) => MB.big(tf) ? { D: '1J', W: '1S', M: '1M' }[tf] : +tf < 60 ? tf : +tf / 60 + 'h'; // comme sur TradingView : 5, 15, 1h
  function legend(i, d) { // nom du marché, timeframe, source ; puis O H L C de la couleur de la bougie
    if (!d || !d.t.length) return; const f = (x) => chart.fmt(x), up = d.c[i] >= d.o[i];
    const lv = App.live?.on && MB.LIVE[S.sym], sg1 = `<span class="${up ? 'u' : 'd'}">`; $('legend').innerHTML = `<span class="lgt">${S.sym}<i>·</i>${tvTf(S.tf)}${lv ? `<i class="pc">·</i><em class="pc">${MB.LIVESRC[lv.src].n}${MB.spotOn(S.sym) ? ', ' + MB.SPOT[S.sym].n : ''}</em><u title="Prix live"></u>` : ''}</span>` + (S.cv?.oh === false ? '' : `<span class="ohl"><span>O <b>${f(d.o[i])}</b></span><span>H <b>${f(d.h[i])}</b></span><span>L <b>${f(d.l[i])}</b></span><span>C <b>${f(d.c[i])}</b></span>${sg1}${sg((d.c[i] / d.o[i] - 1) * 100, 2, ' %')}</span></span>`.replace(/<b>/g, `<b class="${up ? 'u' : 'd'}">`));
  }
  function legendTrade(t, u0) {
    $('tinfo').hidden = !t;
    if (t) { const u = u0 || R?.sim?.stats.unit || 'R', r = u === 'R' ? t.r : t.pc; $('tinfo').innerHTML = `<span><b>${t.d > 0 ? 'Achat' : 'Vente'}</b> ${chart.when(t.t0)}, entrée <b>${chart.fmt(t.e)}</b>${Number.isFinite(t.sl) ? ', SL <b>' + chart.fmt(t.sl) + '</b>' : ''}${Number.isFinite(t.tp) ? ', TP <b>' + chart.fmt(t.tp) + '</b>' : ''}${t.x != null ? `, ${esc(t.how)} <b class="${r > 0 ? 'pos' : 'neg'}">${sg(r, 2, u === 'R' ? 'R' : ' %')}</b>` : ', encore ouvert'}</span>`; }
    const d = App.replay?.on ? chart.d : bars; if (d) legend(d.t.length - 1, d); // pendant le replay, jamais la dernière bougie des données
  }
  // mode de l'app : sombre ou clair. Le chart garde son propre thème
  function applyMode() { if (S.mode !== 'clair') S.mode = 'sombre'; if (S.mode === 'clair') document.documentElement.dataset.mode = 'clair'; else delete document.documentElement.dataset.mode; document.querySelector('meta[name=theme-color]')?.setAttribute('content', S.mode === 'clair' ? '#eeeeec' : '#121214'); }
  App.acts.mode = (b) => { S.mode = b.dataset.v; saveSet(); applyMode(); rePop(); }; applyMode();
  const theme = () => S.theme === 'perso' && S.colors ? S.colors : (THEMES[S.theme] || THEMES.ict)[1];
  function applyTheme() {
    const t = theme(), n = parseInt(t.bg.slice(1), 16), light = ((n >> 16) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10 > 140, mid = document.querySelector('.mid');
    mid.style.setProperty('--cbg', t.bg); mid.style.setProperty('--cink', light ? '#131722' : '#e8ebf2'); $('legend').style.color = light ? '#4a5263' : '';
    const [a, b] = $('sw').children; a.style.background = t.up; b.style.background = t.dn; chart.setTheme(t);
  }

  // ---- petites fenêtres
  const POPS = {
    sym: () => ['Marché', Object.entries(MB.MARKETS).map(([k, m]) => `<button type="button" class="li" data-sym="${k}" aria-pressed="${k === S.sym}"><span><b>${k}</b> <small>${esc(m.n)}</small></span></button>`).join('')],
    tf: () => ['Timeframe', [['Minutes', (m) => m < 60], ['Heures', (m) => m >= 60 && m < 1440], ['Jours', (m) => m >= 1440]].map(([h, f]) => `<h3>${h}</h3>${MB.TFS.filter(([k]) => f(tfMin(k))).map(([k, n]) => `<div class="tr"><button type="button" data-tf="${k}" aria-pressed="${k === S.tf}"><span>${TFL(k)}</span></button><button type="button" class="tst pc" data-act="tfFav" data-k="${k}" aria-pressed="${S.tfb.includes(k)}" aria-label="Montrer ${n} dans la barre" title="Montrer dans la barre">${App.ic(App.STAR, 16)}</button></div>`).join('')}`).join('')],
    ind: () => ['Affichage', [['lines', 'Courbes et signaux du code'], ['zones', 'Zones, lignes et textes du code'], ['trades', 'Trades du backtest (SL et TP)'], ['table', 'Tableau du code'], ['kz', 'Killzones ICT'], ['news', 'Heure des news']].map(([k, n]) => `<button type="button" class="li" role="checkbox" data-show="${k}" aria-checked="${!!(k === 'kz' || k === 'news' ? S[k] : S.show[k])}">${n}<span class="ck"></span></button>`).join('') + `<h3>Aussi</h3><div class="kinds k3"><button type="button" data-pop="theme">Thème</button><button type="button" data-pop="lay">Mises en page</button><button type="button" data-pop="news">News</button></div>` + (R ? '' : '<p class="note">Lance d’abord un backtest pour voir ton code sur le chart.</p>')],
    theme: () => ['Thème du chart', `<div class="cards">${Object.entries(THEMES).map(([k, [n, t]]) => `<button type="button" class="card" data-theme="${k}" aria-pressed="${S.theme === k}">${mini(t)}${n}</button>`).join('')}</div>` + ((S.myt || []).length ? `<h3>Mes thèmes</h3><div class="cards">${S.myt.map((q, i) => `<span class="myt"><button type="button" class="card" data-act="thGo" data-i="${i}" aria-pressed="${S.theme === 'perso' && JSON.stringify(S.colors) === JSON.stringify(q.t)}">${mini({ ...q.t, ub: q.t.ub || q.t.up })}${esc(q.n)}</button><button type="button" class="b ic" data-act="thDel" data-i="${i}" aria-label="Supprimer ${esc(q.n)}"><i class="i bin"></i></button></span>`).join('')}</div>` : '') + (S.theme === 'perso' ? '<div class="own"><input type="text" id="thN" maxlength="20" placeholder="Nom de mes couleurs"><button type="button" class="b line" data-act="thAdd">Garder</button></div>' : '') + [['bg', 'Fond'], ['up', 'Bougie qui monte'], ['dn', 'Bougie qui descend']].map(([k, n]) => `<div class="f"><label for="c_${k}">${n}</label><input type="color" id="c_${k}" data-col="${k}" value="${theme()[k]}"></div>`).join('') + `<button type="button" class="li" role="checkbox" data-grid aria-checked="${!!theme().grid}">Grille<span class="ck"></span></button>`],
    set: () => ['Réglages', `<div class="f"><span id="sMo">Mode</span><div class="seg" role="group" aria-labelledby="sMo">${[['sombre', 'Sombre'], ['clair', 'Clair']].map(([k, n]) => `<button type="button" data-act="mode" data-v="${k}" aria-pressed="${S.mode === k}">${n}</button>`).join('')}</div></div><div class="f"><label for="sAcc">Compte ($)</label><input type="text" inputmode="decimal" id="sAcc" value="${nb(S.acc)}"></div><div class="f"><label for="sRisk">Risque par trade (%)</label><input type="text" inputmode="decimal" id="sRisk" value="${String(S.risk).replace('.', ',')}"></div><div class="f"><label for="sTz">Heure affichée</label><select id="sTz">${App.TZS.map(([k, n]) => `<option value="${k}"${k === S.tz ? ' selected' : ''}>${n}</option>`).join('')}</select></div><p class="note">Données de ${S.sym} : du ${day(info(S.sym).from)} au ${day(info(S.sym).to)}.${info(S.sym).holes.length ? ' Il manque des bougies de mars à juillet 2023.' : ''}</p>${App.cloud?.on ? App.cloud.html() : `<p class="note">${Store.online ? 'Tes codes, sessions, dessins et notes sont enregistrés en ligne : les mêmes sur le PC et le téléphone.' : 'Tes codes, sessions, dessins et notes sont enregistrés sur cet appareil.'}</p>`}${App.device?.html() || ''}<h3>Sauvegarde</h3><div class="kinds bk"><button type="button" data-act="bkSave">Tout sauvegarder</button><label class="b line file"><input id="bkFile" type="file" accept=".json,application/json">Restaurer</label></div><p class="note">Un fichier avec toutes tes stratégies, règles, notes, dessins et sessions. Il marche aussi dans la version HTML.</p>`],
    date: () => ['Aller à une date', `<div class="f"><label for="gD">Date</label><input type="date" id="gD" min="${iso(info(S.sym).from)}" max="${iso(info(S.sym).to)}" value="${iso(bars ? chart.timeAt(Math.min(bars.t.length - 1, chart.right - chart.pw / chart.bw / 2)) : info(S.sym).to)}"></div><div class="f"><label for="gT">Heure</label><input type="time" id="gT" value="09:30"></div><button type="button" class="b blue big" data-go>Aller</button><button type="button" class="b line" data-last>Dernière bougie</button>`]
  };
  App.acts.thAdd = () => { const n = $('thN').value.trim(); if (!n) { toast('Donne un nom à ce thème.'); return; } S.myt = [...(S.myt || []).filter((q) => q.n !== n), { n, t: { ...theme() } }].slice(-8); saveSet(); rePop(); }; App.acts.thGo = (b) => { const q = S.myt[+b.dataset.i]; if (!q) return; S.colors = { ...q.t }; S.theme = 'perso'; saveSet(); applyTheme(); App.grid?.redraw(); rePop(); }; App.acts.thDel = (b) => { S.myt = S.myt.filter((_, i) => i !== +b.dataset.i); saveSet(); rePop(); };
  const iso = (m) => new Date(m * 6e4).toISOString().slice(0, 10), day = (m) => { const [y, a, d] = iso(m).split('-'); return `${d}/${a}/${y}`; };
  const mini = (t) => { const q = [[.62, .8, 1], [.5, .68, 1], [.56, .7, 0], [.36, .6, 1], [.22, .42, 1], [.28, .46, 0], [.4, .58, 0], [.24, .5, 1]]; return `<svg viewBox="0 0 144 56" preserveAspectRatio="none" aria-hidden="true"><rect width="144" height="56" fill="${t.bg}"/>${q.map(([a, b, u], i) => { const x = 16 * (i + 1), c = u ? t.ub : t.dn; return `<path d="M${x} ${56 * (a - .09)}V${56 * (b + .09)}" stroke="${c}"/><rect x="${x - 4.5}" y="${56 * a}" width="9" height="${56 * (b - a)}" fill="${u ? t.up : t.dn}" stroke="${c}"/>`; }).join('')}</svg>`; };
  let pop = null;
  function openPop(k, btn) {
    if (pop === k || !k || !INDEX) { closePop(); return; }
    closePop(); $('toast').hidden = true; pop = k; const [t, h] = POPS[k](), el = document.createElement('div'); el.className = 'pop'; el.dataset.k = k; el.dataset.w = { order: 400, replay: 420, jr: 400, goto: 350, news: 350, inds: 350 }[k] || 320; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', t);
    el.innerHTML = `<div class="t"><h2>${t}</h2><button type="button" class="b ic" data-close aria-label="Fermer"><i class="i x"></i></button></div>${h}`;
    if (!phone() && btn?.closest('#side')) { el.style.left = $('side').offsetWidth + 8 + 'px'; el.style.top = 'auto'; el.style.bottom = '8px'; } else if (!phone() && btn) { const m = $('pops').getBoundingClientRect(), r = btn.getBoundingClientRect(); if (k === 'date') { el.style.top = 'auto'; el.style.bottom = '8px'; } el.style.left = Math.max(8, Math.min(m.width - el.dataset.w - 8, r.left - m.left)) + 'px'; }
    else if (k === 'date') { el.style.top = 'auto'; el.style.bottom = '8px'; }
    if (!phone() && !btn) { el.style.left = 'calc(50% - 180px)'; el.style.width = '360px'; }
    $('pops').append(el); btn?.classList.add('on'); btn?.setAttribute('aria-expanded', 'true'); openPop.btn = btn; if (phone()) { el.tabIndex = -1; el.focus({ preventScroll: true }); } else el.querySelector('.li[aria-pressed=true],.li,input,select')?.focus({ preventScroll: true });
  }
  function closePop() { pop = null; $('pops').textContent = ''; openPop.btn?.classList.remove('on'); openPop.btn?.setAttribute('aria-expanded', 'false'); App.closed?.(); }
  const rePop = () => { const k = pop, b = openPop.btn; if (k) { const y = document.querySelector('.pop')?.scrollTop; App.re = true; closePop(); openPop(k, b); App.re = false; const el = document.querySelector('.pop'); if (el && y) el.scrollTop = y; } };
  let tt = 0; const toast = (s, ms = 4500) => { $('toast').style.removeProperty('bottom'); $('toast').textContent = s; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; }, ms); };

  function setSym(sym, tf) {
        const ch = sym !== S.sym || tf !== S.tf; S.sym = sym; S.tf = tf; saveSet(); heads();
    if (ch) { legendTrade(null); if (R && (R.sym !== sym || R.tf !== tf)) { chart.setTrades(R.sym === sym && R.sim && !App.live?.on ? R.sim.trades : []); chart.setOverlay(null); $('ptable').hidden = true; } loadBars(); chip(); }
  }
  function heads() {
    $('symName').textContent = S.sym; $('tfName').textContent = TFN[S.tf]; $('pSym').textContent = S.sym; $('pTf').textContent = TFN[S.tf];
    $('tfs').innerHTML = MB.TFS.filter(([k]) => S.tfb.includes(k) || k === S.tf).map(([k, n]) => `<button type="button" data-tf="${k}" aria-pressed="${k === S.tf}">${n}</button>`).join('') + '<button type="button" data-pop="tf" aria-label="Tous les timeframes" title="Tous les timeframes"><i class="i dn"></i></button>';
    if (INDEX) $('upto').textContent = 'Données jusqu’au ' + day(info(S.sym).to);
  }

  // ---- code Pine : liste, brouillon, options
  const auto = (src) => { const m = /\b(?:indicator|strategy|study)\s*\(\s*(?:title\s*=\s*)?["']([^"']+)/.exec(src); return m ? m[1].slice(0, 60) : ''; };
  const hasOwnCost = (src) => /\binput[\w.]*\([^\n]*(spread|slippage)/i.test(src) || /^\s*(spread|slip(page)?)\s*=/im.test(src);
  const bare = (src) => src.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""').replace(/\/\/.*$/gm, ''); // sans textes ni commentaires
  const isStrat = (src) => /^\s*strategy\s*\(/m.test(src);
  function fillPine() {
    const L = Object.entries(Store.c.codes).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
    $('saved').innerHTML = `<option value="">${L.length ? 'Choisir un code…' : 'Aucun code enregistré'}</option>` + L.map(([k, c]) => `<option value="${esc(k)}"${k === draft.id ? ' selected' : ''}>${esc(c.name || 'Sans nom')}${c.last ? ` (${sg(c.last.net, 1, c.last.unit === 'R' ? 'R' : ' %')})` : ''}</option>`).join('');
    $('delB').hidden = !draft.id || !Store.c.codes[draft.id];
    if (document.activeElement !== $('name')) $('name').value = draft.name; if (document.activeElement !== $('src') && $('src').value !== draft.src) $('src').value = draft.src;
    $('oSym').innerHTML = Object.entries(MB.MARKETS).map(([k, m]) => `<option value="${k}"${k === draft.sym ? ' selected' : ''}>${k}, ${esc(m.n)}</option>`).join('');
    $('oTf').innerHTML = MB.TFB.map(([k, n]) => `<option value="${k}"${k === draft.tf ? ' selected' : ''}>${n}</option>`).join('');
    $('oPer').innerHTML = PER.map(([k, n]) => `<option value="${k}"${k === draft.per ? ' selected' : ''}>${n}</option>`).join('');
    costs(); srcInfo(); if ($('oSet') && document.activeElement?.id !== 'oRR') $('oSet').innerHTML = App.setHtml?.(draft.id, 'o') || '';
  }
  const spread = () => draft.sp ?? (hasOwnCost(draft.src) ? 0 : 'real'), trim = (x) => String(+x.toFixed(6)).replace('.', ',');
  const swapOf = (sym) => S.swap === 'est' ? 'est' : S.swap === 'fix' ? S.swf[sym] || 0 : 0;
  function swaps() { // choix du swap : page Code Pine
    const s = draft.sym, M = INDEX?.m[s]; $('oSw').value = S.swap; $('oSwF').hidden = S.swap !== 'fix'; const v = S.swf[s] || [0, 0]; if (document.activeElement !== $('oSwL')) $('oSwL').value = trim(v[0]); if (document.activeElement !== $('oSwS')) $('oSwS').value = trim(v[1]); if (!M) return;
    const px = bars && S.sym === s ? bars.c.at(-1) : 0, w = (d) => { const c = MB.swapNight(s, d, px, M.to, 'est'); return (c < 0 ? 'tu reçois ' : 'tu paies ') + trim(+Math.abs(c).toPrecision(2)); };
    $('swInfo').textContent = S.swap === 'est' ? `Estimé avec les taux des banques centrales et une marge de broker.${px ? ` Aujourd’hui sur ${s}, par nuit et en prix : ${w(1)} à l’achat, ${w(-1)} à la vente.` : ''} ${s === 'BTCUSD' ? 'Compté chaque jour, week-end aussi.' : `Triple le ${s === 'US100' || s === 'SP500' ? 'vendredi' : 'mercredi'}.`}` : S.swap === 'fix' ? 'Mets ce que tu paies par nuit, en prix. Avec un moins si tu reçois.' : 'Choisis « Estimé » si ton compte paie un swap la nuit.';
  }
  const sgn = (v) => { const x = parseFloat(String(v).replace(/[\s\u202f]/g, '').replace(/[−–]/, '-').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  function costs() {
    swaps();
    const f = trim;
    const sp = spread(), real = sp === 'real', avg = INDEX?.m[draft.sym]?.sp, own = hasOwnCost(draft.src); $('oSpM').value = real ? 'real' : 'fix'; $('oSpF').hidden = real; if (!real && document.activeElement !== $('oSp')) $('oSp').value = trim(sp); if (document.activeElement !== $('oCom')) $('oCom').value = f(draft.com || 0);
    $('costInfo').textContent = real ? `Le vrai spread d’Exness (compte Standard) à la minute de chaque trade${avg ? `, en moyenne ${trim(+avg.toPrecision(2))} sur ${draft.sym} ces derniers mois` : ''}.${own ? ' Attention : ton code semble déjà compter un spread, il serait compté 2 fois.' : ''}` : draft.sp == null && own ? 'Ton code compte déjà le spread, donc il est à 0 ici.' : `Compté sur chaque trade de ${draft.sym}. Mets la valeur de ton broker.`;
    $('oFrS').textContent = `${real ? 'spread réel' : sp ? `spread ${trim(sp)}` : own ? 'spread du code' : 'sans spread'}${draft.com ? `, commission ${f(draft.com)}` : ''}${S.swap === 'est' ? ', swap estimé' : S.swap === 'fix' ? ', mon swap' : ', sans swap'}`; if (real && own) $('oFr').open = true; // le spread serait compté 2 fois : on montre l'avertissement
  }
  function srcInfo() {
    const s = draft.src, v = /\/\/@version=(\d+)/.exec(s), w = [];
    if (s.trim()) { w.push(isStrat(s) ? 'Type : strategy' : 'Type : indicator'); if (v) w.push('version ' + v[1]); w.push(s.split('\n').length + ' lignes'); }
    $('srcInfo').textContent = w.join(', '); $('run2').disabled = $('runB').disabled = !!running;
    const heavy = +draft.tf < 5 && draft.tf !== 'D' && (draft.per === '0' || +draft.per > 6);
    $('optInfo').textContent = heavy ? 'En 1 ou 3 minutes sur une longue période, le calcul peut durer longtemps. Commence par 3 mois.' : 'Plus la période est longue, plus le calcul dure. Tu peux continuer à regarder le chart pendant ce temps.';
  }
  const setDraft = (o) => { Object.assign(draft, o); saveDraft(); };
  function openCode(id) { const c = Store.c.codes[id]; if (!c) return; draft = { id, name: c.name || '', src: c.src || '', sym: MB.MARKETS[c.sym] ? c.sym : S.sym, tf: TFN[c.tf] ? c.tf : S.tf, per: c.per || '12', sp: c.sp ?? null, com: c.com || 0, cfg: c.cfg || null, vals: c.vals || null }; saveDraft(); showErr(); fillPine(); }
  function keep(extra) { // enregistre le code courant
    if (!draft.src.trim()) return; if (!draft.name.trim()) draft.name = auto(draft.src) || 'Sans nom';
    draft.id ||= 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); saveDraft();
    const old = Store.c.codes[draft.id], same = !old || (old.src === draft.src && JSON.stringify(old.vals || null) === JSON.stringify(draft.vals || null)); // code changé à la main : le suivi de la solution n'a plus de sens
    Store.set('codes', draft.id, { ...old, ...(same ? {} : { seen: null }), name: draft.name, src: draft.src, sym: draft.sym, tf: draft.tf, per: draft.per, sp: draft.sp, com: draft.com, cfg: draft.cfg, vals: draft.vals || null, ...extra });
    if (app.dataset.page === 'pine') fillPine();
  }
  function showErr(m) { $('err').hidden = !m; if (m) $('err').textContent = m; }
  function explain(e) {
    const m = String(e.message || e); let r;
    if ((r = /Unsupported Pine Script version (\d+)/.exec(m))) return `Ce code est en version ${r[1]}. L’app lit seulement les versions 5 et 6. Dans TradingView : Pine Editor, menu « … », « Convertir le code en v5 » (ou v6).`;
    if ((r = /Undeclared identifier "([^"]+)"/.exec(m))) return `Le code utilise « ${r[1]} » mais ce nom n’existe pas dans le code, ou le moteur ne le connaît pas.`;
    if ((r = /Unexpected (?:token|character|indent)?(.*?) at (\d+):(\d+)/.exec(m))) return `Erreur d’écriture dans le code, vers la ligne ${r[2]}, colonne ${r[3]}. Vérifie que le code est copié en entier.\n\nDétail : ${m}`;
    if (/arrêté/.test(m)) return '';
    if ((r = /Ton code demande le (?:marché|timeframe) .*/.exec(m))) return r[0].replace(/'/g, '’') + (/le marché/.test(m) ? ` Marchés possibles : ${Object.keys(MB.MARKETS).join(', ')}.` : '');
    return `Le moteur n’arrive pas à lire ce code.\n\nDétail : ${m}`;
  }

  // ---- lancement
  async function run(o = {}) {
    if (running || !INDEX) return; if (App.replay?.on) App.replay.stop(); App.live?.stop(true); if (!draft.src.trim()) { page('pine'); showErr('Colle d’abord ton code Pine.'); return; }
    if (/\/\/@version=[1-4]\b/.test(draft.src)) { page('pine'); showErr(explain('Unsupported Pine Script version ' + /=(\d)/.exec(draft.src)[1])); return; }
    showErr(); closePop(); setSym(draft.sym, draft.tf); if (!o.stay) page('chart'); keep();
    const { sym, tf } = draft, src = MB.setParams(draft.src, draft.vals || {}), m = info(sym), to = m.to + 1, strat = isStrat(src), from = draft.per === '0' ? m.from : Math.max(m.from, to - Math.round(+draft.per * 30.44) * 1440);
    const P = MB.plan(from, to, tf, m.first ?? m.from, CAP), job = running = { stop: false, part: P.map(() => 0), t: performance.now() }; srcInfo(); busy(job);
    const out = new Array(P.length); let next = P.length - 1, fail = null;
    const one = async (w) => { while (next >= 0 && !fail && !job.stop) { const i = next--, p = P[i]; try { out[i] = await rpc(w, { op: 'run', code: src, sym, tf, years: m.years, end: to, draw: true, p: { ...p, to: strat ? Math.min(to, p.end + 40 * 1440) : p.end } }, (x) => { job.part[i] = x; busy(job); }); job.part[i] = 1; busy(job); } catch (e) { fail ||= e; } } };
    await Promise.all(Array.from({ length: Math.min(NW, P.length) }, (_, w) => one(w)));
    running = null; $('busy').hidden = true; srcInfo();
    if (job.stop) { toast('Calcul arrêté.'); o.done?.(false); return; }
    if (fail) { const s = explain(fail); if (s) { page('pine'); showErr(s); } o.done?.(false); return; }
    const r = { sym, tf, from, to, years: m.years, name: draft.name, id: draft.id, src, strat: out.some((x) => x.strat), sig: MB.mergeSig(out.map((x) => x.sig)), list: null, ov: merge(out), notes: [], ms: performance.now() - job.t };
    if (r.strat) r.list = out.flatMap((x) => x.trades || []);
    const w = [...new Set(out.flatMap((x) => x.warnings))].slice(0, 2);
    if (sym !== 'BTCUSD' && /\bvolume\b|ta\.(vwap|obv|mfi|vwma|accdist|pvt)\b/.test(bare(src))) r.notes.push(`Volume de ${sym} : c’est le nombre de ticks d’Exness. Il peut être différent de celui de ton chart TradingView.`);
    if (m.holes.length && from < Date.UTC(2023, 7, 1) / 6e4) r.notes.push('De mars à juillet 2023, il manque environ un quart des bougies dans les données gratuites.');
    for (const x of w) r.notes.push('Message du moteur : ' + x);
    const old = draft.cfg, ok = old && !r.strat && (r.sig.ev[old.buy] || r.sig.ev[old.sell]);
    const want = MB.setOf(old); r.cfg = r.strat ? MB.withSet(null, want, true) || {} : ok ? old : MB.autoMap(r.sig); if (!r.strat && !ok && r.cfg && (want.rr || want.hours)) r.cfg = MB.withSet(r.cfg, want); R = r; tab = 'sum';
    if (!r.strat && !r.cfg) { R = null; r.none = true; chart.setOverlay(r.ov); overlay.r = r; chip(); page('pine'); showErr(`Aucun signal d’achat ou de vente trouvé sur ${sym} en ${TFN[tf]}.\n\nVérifie que ton code marche sur ce marché et ce timeframe${hint(src)}.`); o.done?.(false); return; }
    await calc(true); chart.end(); if (o.stay) { o.done?.(true); return; } page('chart'); openRes(true);
  }
  const hint = (s) => { const t = []; const a = /multiplier\s*==\s*(\d+)/.exec(s), b = Object.keys(MB.MARKETS).filter((k) => s.toUpperCase().includes(k)); if (b.length) t.push(b.join(' ou ')); if (a) t.push(a[1] + ' minutes'); return t.length ? ' (le code parle de ' + t.join(', ') + ')' : ''; };
  function busy(j) {
    const p = j.part.reduce((a, b) => a + b, 0) / j.part.length, s = (performance.now() - j.t) / 1000, left = p > .04 && s > 3 ? s / p * (1 - p) : 0;
    $('busy').hidden = false; $('busyB').style.width = (p * 100).toFixed(1) + '%'; $('busyT').textContent = `Calcul ${Math.floor(p * 100)} %` + (left > 4 ? `, encore ${left > 90 ? Math.round(left / 60) + ' min' : Math.ceil(left / 5) * 5 + ' s'}` : '');
  }
  function merge(L) { // réunit les dessins des morceaux
    const o = { lines: [], shapes: [], bg: [], h: L.at(-1).draw?.h || [], boxes: [], labels: [], segs: [], table: L.at(-1).draw?.table || null }, by = {};
    for (const x of L) { const d = x.draw; if (!d) continue; for (const l of d.lines) { const k = by[l.title] ??= { title: l.title, style: l.style, w: l.w, c: l.c, pane: l.pane, seg: [] }; if (!by[l.title].in) { by[l.title].in = 1; o.lines.push(k); } if (l.c && !k.c) k.c = l.c; k.seg.push({ t: l.t, v: l.v, cs: l.cs, i0: 0 }); } for (const k of ['shapes', 'bg', 'boxes', 'labels', 'segs']) for (const q of d[k]) o[k].push(q); }
    return o;
  }
  const lastOf = (st, q, per, rules) => ({ n: st.n, net: +st.net.toFixed(2), wr: +st.wr.toFixed(1), dd: +st.dd.toFixed(2), pf: Number.isFinite(st.pf) ? +st.pf.toFixed(2) : null, unit: st.unit, sym: q.sym, tf: q.tf, per, from: q.from, to: q.to, rules: !!rules });
  const costFor = (c, sym) => ({ spread: c.sp ?? (hasOwnCost(c.src || '') ? 0 : 'real'), def: MB.MARKETS[sym].spread, com: c.com || 0, sym, swap: swapOf(sym) });
  async function calc(first) {
    const r = R; if (!r) return;
    const cost = { spread: spread(), def: MB.MARKETS[r.sym].spread, com: draft.com || 0, sym: r.sym, swap: swapOf(r.sym) }, RD = Store.c.rules[r.id], act = RD?.bt ? MB.activeRules(RD.L) : {}, rules = Object.keys(act).length ? act : null;
    overlay.r = r;
    r.sim = await rpc(0, { op: 'sim', sym: r.sym, tf: r.tf, from: r.from, to: r.to, years: r.years, S: r.list ? null : r.sig, cfg: { ...r.cfg, tfMin: tfMin(r.tf), rules, risk: S.risk }, cost, list: r.list });
    r.bare = rules ? await rpc(0, { op: 'sim', sym: r.sym, tf: r.tf, from: r.from, to: r.to, years: r.years, S: r.list ? null : r.sig, cfg: { ...r.cfg, tfMin: tfMin(r.tf) }, cost, list: r.list }) : null;
    if (R !== r) return; r.rules = rules; r.ov2 = dedupe(r); r.cost = cost; const st = r.sim.stats; draft.cfg = r.strat ? MB.withSet(null, r.cfg, true) : r.cfg;
    if (draft.id === r.id) {
      const last = lastOf(st, r, draft.per, rules), want = MB.setOf(r.cfg), old = Store.c.codes[r.id]?.runs || [], H = r.at ? old.filter((x) => x.at !== r.at) : old;
      if (want.rr) last.rr = want.rr; if (want.hours) last.h = want.hours; r.at ||= Store.now(); last.at = r.at; keep({ last, runs: [...H, last].slice(-30) }); App.runSaved?.(r.id);
      clearTimeout(calc.t); calc.t = setTimeout(() => Store.c.codes[r.id] && Store.setRun(r.id, { name: r.name, sym: r.sym, tf: r.tf, from: r.from, to: r.to, unit: st.unit, sg: r.strat ? MB.packList(r.list) : MB.compact(r.sig, r.cfg) }, r.sim.trades).then(() => App.runSaved?.(r.id)), 1200);
    }
    sel = -1; if (r.sym === S.sym) chart.setTrades(r.sim.trades); overlay(); chip(); render(); App.labFresh?.(); if (first && !st.n) toast('Aucun trade fermé sur cette période.');
  }
  // le code dessine souvent les mêmes boîtes SL/TP et étiquettes que l'app : on ne les montre qu'une fois
  function dedupe(r) {
    const w = tfMin(r.tf) * 1.5, T = r.sim.trades, S0 = T.map((t) => t.t0), near = (x) => { const o = []; for (let i = Math.max(0, MB.find(S0, x - w)); i < T.length && S0[i] <= x + w; i++) o.push(T[i]); return o; }, eq = (a, b, k) => Math.abs(a - b) <= k * .02 + 1e-9;
    const ends = T.filter((t) => t.t1 != null).map((t) => t.t1).sort((a, b) => a - b), end = (x) => { const i = MB.find(ends, x - w); return i < ends.length && ends[i] <= x + w; };
    return { ...r.ov, boxes: r.ov.boxes.filter((b) => !near(b[0]).some((t) => { const k = Math.abs(t.e - t.sl) || 1, hi = Math.max(b[1], b[3]), lo = Math.min(b[1], b[3]); return [t.sl, t.tp].some((p) => Number.isFinite(p) && eq(hi, Math.max(p, t.e), k) && eq(lo, Math.min(p, t.e), k)); })), labels: r.ov.labels.filter((l) => !(/\b(SL|TP)\b|BUY|SELL/i.test(l[2]) && near(l[0]).length) && !(/^\s*((SL|TP)\s*)?[+\-−]?[\d.,]+\s*R\s*$/i.test(l[2]) && end(l[0]))) };
  }
  function overlay() {
    App.panel?.('s'); if (R?.kind === 'replay') { chart.show = { lines: S.show.lines, zones: S.show.zones, trades: true }; chart.tz = S.tz; $('ptable').hidden = true; chart.setOverlay(null); App.ind?.apply(); return; }
    const r = R || overlay.r, on = !App.live?.on && r && r.sym === S.sym && r.tf === S.tf; chart.show = { lines: S.show.lines, zones: S.show.zones, trades: S.show.trades }; chart.tz = S.tz;
    if (on) chart.setOverlay(S.show.trades && r.ov2 || r.ov); if (R && !App.live?.on && R.sym === S.sym && chart.trades !== R.sim?.trades) chart.setTrades(R.sim?.trades || []); App.ind?.apply(); chart.draw();
    const T = on && S.show.table && r.ov.table?.[0], el = $('ptable'); el.hidden = !T; if (!T) return;
    el.textContent = ''; const tb = document.createElement('table'), rows = Math.max(...T.cells.map((c) => c.length)); el.style.background = T.bg || '#1c1f2e';
    // le moteur range les cellules par ligne
    for (const row of T.cells) { if (!row.some((c) => c && c[0])) continue; const tr = tb.insertRow(); for (const c of row) { const td = tr.insertCell(); if (!c) continue; td.textContent = c[0]; if (c[1]) td.style.color = c[1]; if (c[2]) td.style.background = c[2]; td.style.textAlign = c[3] || 'left'; } } void rows; el.append(tb);
    const p = T.pos || 'top_right'; el.style.cssText += `;top:${/bottom/.test(p) ? 'auto' : /middle/.test(p) ? '30%' : '34px'};bottom:${/bottom/.test(p) ? '34px' : 'auto'};left:${/left/.test(p) ? '10px' : 'auto'};right:${/left/.test(p) ? 'auto' : '76px'}`;
  }

  // ---- résultats
  const U = (x, d) => R.sim.stats.unit === 'R' ? sg(x, d ?? 1, 'R') : sg(x, d ?? 2, ' %'), cl = (x) => x > 0 ? 'pos' : x < 0 ? 'neg' : '';
  const dur = (m) => m < 60 ? Math.round(m) + ' min' : m < 2880 ? Math.floor(m / 60) + ' h ' + String(Math.round(m % 60)).padStart(2, '0') : (m / 1440).toFixed(1).replace('.', ',') + ' j';
  function chip() {
    if (App.replay?.on) { App.replay.chip(); peek(); return; }
    const st = R?.sim?.stats, done = st && R.id === draft.id && !R.kind; $('runB').innerHTML = done ? '<i class="i lab"></i>Ouvrir le Labo' : '<i class="i play"></i>Backtest automatique'; // le bouton dit ce qu'il fait
    if (!st) { $('chip').innerHTML = `<i class="i code"></i><span>${draft.src.trim() ? 'Code : ' + esc(draft.name || 'Sans nom') + ` <em>${draft.sym}, ${TFN[draft.tf]}</em>` : 'Colle ton code Pine'}</span>`; return; }
    $('chip').innerHTML = `<i class="i ind"></i><span>${esc(R.name)} <b class="${cl(st.net)}">${U(st.net)}</b> <em>${nb(st.wr, 1)} %, ${st.n} trades</em></span>`; peek();
  }
  const peek = () => { if (phone()) { place(); $('peek').innerHTML = `<s></s><span class="chip">${$('chip').innerHTML}</span>`; } };
  const page = (p) => { app.dataset.page = p; closePop(); if (p === 'home') App.showHome?.(); if (p === 'admin') App.showAdmin?.(); if (p === 'strat') App.showStrat?.(); if (p === 'sess') App.showSessions?.(); if (p === 'check') App.showChecks?.(); if (p === 'journal') App.showJournal?.(); if (p === 'ana') App.showAna?.(); if (p === 'annee') App.showYear?.(); if (p === 'fonda') App.showFonda?.(); if (p === 'labo') App.showLab?.(); if (p === 'pine') fillPine(); else if (!R || p === 'chart') chip(); if (p === 'chart') App.panel?.('s'); App.navs?.(); App.turn?.(); };
  // résultats : sheet = 0 fermé (une ligne sur le téléphone), 1 moitié, 2 tout l'écran
  let sheet = 0; const resOn = () => phone() ? sheet > 0 && !!R : !$('res').hidden;
  const place = () => { const el = $('res'), ph = phone(), w = wide(); app.dataset.side = ph ? '' : w ? 'bottom' : 'right'; el.classList.toggle('nw', !w); if (ph) { el.hidden = !R?.sim && !App.replay?.on; app.dataset.sheet = el.hidden ? '' : sheet; el.style.height = ''; } else { app.dataset.sheet = ''; el.style.height = ''; } $('resW').innerHTML = `<i class="i ${w ? 'sdr' : 'sdb'}"></i>`; $('resW').title = w ? 'Mettre à droite du chart' : 'Mettre en bas du chart'; $('resW').setAttribute('aria-label', $('resW').title); };
  const openRes = (v) => { if (phone()) { sheet = v ? v === 2 ? 2 : Math.max(1, sheet) : 0; if (v && app.dataset.page !== 'chart') page('chart'); } else $('res').hidden = !v; place(); if (v) render(); };
  App.acts.side = () => { S.side = wide() ? 'right' : 'bottom'; saveSet(); place(); render(); };
  { // panneau du téléphone : on le tire avec le doigt
    let d = null; const el = $('res'), H = () => $('wk').clientHeight;
    const down = (e) => { if (!phone() || e.target.closest('.rh button')) return; d = { y: e.clientY, h: el.offsetHeight, m: 0, id: e.pointerId, peek: !!e.target.closest('#peek') }; };
    const move = (e) => { if (!d || e.pointerId !== d.id) return; const k = d.y - e.clientY; if (!d.m && Math.abs(k) < 6) return; if (!d.m) { d.m = 1; el.classList.add('drag'); el.setPointerCapture?.(d.id); if (!sheet) { app.dataset.sheet = '1'; render(); } } el.style.height = Math.max(44, Math.min(H(), d.h + k)) + 'px'; };
    const up = (e) => { if (!d || e.pointerId !== d.id) return; const q = d, h = el.offsetHeight / H(), k = q.y - e.clientY; d = null; el.classList.remove('drag'); if (!q.m) { if (q.peek) openRes(sheet ? false : 1); return; } const was = q.h / H(); sheet = h < was ? (h > .62 ? 2 : h > .24 && k > -120 ? 1 : h > .3 ? 1 : 0) : h > .62 ? 2 : h > .1 ? 1 : 0; place(); if (sheet) render(); down.t = performance.now(); };
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('#peek,.rh')) down(e); }); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', (e) => { if (d) { d = null; el.classList.remove('drag'); place(); } });
    $('peek').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRes(sheet ? false : 1); } });
  }
  function render() {
    const rp = R?.kind === 'replay'; if (rp && tab === 'map') tab = 'acc'; if (!rp && tab === 'acc') tab = 'sum';
    $('resTabs').innerHTML = [...(rp ? [['acc', 'Positions'], ['tr', 'Fermées']] : []), ['sum', 'Résumé'], ['perf', 'Chiffres'], ['dist', 'Analyse'], ['mon', 'Mois'], ...(rp ? [] : [['tr', 'Trades']]), ...(rp ? [] : [['map', 'Signaux']])].map(([k, n]) => `<button type="button" data-tab="${k}" aria-pressed="${k === tab}">${n}</button>`).join('');
    const B = $('resB');
    if (!R?.sim) { $('resT').textContent = 'Résultats'; $('resD').textContent = ''; B.innerHTML = '<p class="note" style="padding:16px 0">Pas encore de résultat. Ouvre « Code Pine », colle ton code et lance le backtest.</p>'; return; }
    $('resT').textContent = R.name; $('resD').textContent = rp && chart.hideDate ? `${R.sym}, date cachée` : `${R.sym} ${TFN[R.tf]}, du ${day(R.from)} au ${day(R.to - 1)}`;
    { const n = $('resTabs'), e = n.querySelector('[aria-pressed=true]'); if (e && n.scrollWidth > n.clientWidth) n.scrollLeft = e.offsetLeft - n.offsetLeft - (n.clientWidth - e.offsetWidth) / 2; } ({ acc: App.rAcc, sum: rSum, perf: App.rPerf, dist: App.rDist, mon: rMon, tr: rTr, map: rMap })[tab](B);
  }
  // « En bref » : le même verdict, en mots simples, sur le chart, dans Labo et dans Stratégies
  const VT = { bad: 'Cette stratégie perd', weak: 'Elle gagne, mais c’est fragile', good: 'Elle gagne', few: 'Trop peu de trades pour juger' }, VJ = ['le dimanche', 'le lundi', 'le mardi', 'le mercredi', 'le jeudi', 'le vendredi', 'le samedi'], vMemo = new WeakMap();
  const verdict = (trades, from, to, act) => {
    const v = vMemo.get(trades) || MB.verdict(trades, from, to), { s, o, r, k } = v; vMemo.set(trades, v); if (!s.n) return ''; const u = (x) => sg(x, 1, s.unit === 'R' ? 'R' : ' %') || '0', dp = `depuis le ${day(v.cut)}`;
    const txt = k === 'few' ? `${s.n} trade${s.n > 1 ? 's' : ''}, ${u(s.net)}. Il en faut au moins 30.` : k === 'bad' ? `${u(s.net)} en ${nb(s.n)} trades. ${r.n && r.net > 0 ? `Elle gagne ${dp} (${u(r.net)}), mais avant elle perdait (${u(o.net)}).` : `Elle perd aussi ${dp}.`}` : v.why === 'old' ? `${u(s.net)} en tout, mais elle perd ${dp} : ${u(r.net)}.` : v.why === 'new' ? `Tout le gain est récent : ${u(r.net)} ${dp}, et ${u(o.net)} avant.` : v.why === 'dd' ? `${u(s.net)} en tout, mais son plus gros creux (${u(-s.dd)}) est plus grand que son gain.` : `${u(s.net)} en ${nb(s.n)} trades. Elle gagnait avant, et elle gagne aussi ${dp}. Plus gros creux : ${u(-s.dd)}.`;
    const lk = v.leaks.map((l) => `${l.g === 'h' ? `les entrées de ${l.q}h à ${(l.q + 1) % 24}h (New York)` : VJ[l.q]}, <b class="neg">${u(l.r)}</b>`).join(', et ');
    const sans = v.leaks.length ? `<button type="button" class="b line" data-act="lSans">Essayer sans ${v.leaks[0].g === 'h' ? `${v.leaks[0].q}h` : VJ[v.leaks[0].q]}</button>` : '';
    if (act === 'leak') return k === 'few' ? '' : `<section class="vd"><h3>À retenir</h3><p>${lk ? `Ce qui perd le plus, avant comme maintenant : ${lk}.` : 'Aucune heure et aucun jour ne perd beaucoup à la fois avant et maintenant. Si elle perd, cherche plutôt du côté des règles d’entrée, du SL et du TP.'}</p>${lk ? `<div class="btns">${sans}</div>` : ''}</section>`;
    const bt = !act || k === 'few' ? '' : act === 'labo' ? sans && `<div class="btns">${sans}</div>` : act === 'strat' ? '<div class="btns"><button type="button" class="b line" data-act="sTab" data-k="ana">Où elle perd</button></div>' : `<div class="btns">${k === 'good' ? '<button type="button" class="b blue" data-act="vProp">Trouver ma prop firm</button>' : ''}<button type="button" class="b ${k === 'good' ? 'line' : 'blue'}" data-act="vImp">Améliorer</button><button type="button" class="b line" data-act="vWhy">Où elle perd</button>${sans}</div>`;
    return `<section class="vd ${k}"><h3>${VT[k]}</h3><p>${txt}</p>${lk ? `<p>Ce qui perd le plus, avant comme maintenant : ${lk}.</p>` : ''}${bt}</section>`;
  };
  // suivi : une solution se juge sur les données arrivées après l'avoir prise
  const follow = (id, trades, to) => {
    const c = Store.c.codes[id]; if (!c?.seen || !trades?.length) return ''; const f = MB.follow(trades, c.seen, to), u = (x, d = 1) => sg(x, d, f.unit === 'R' ? 'R' : ' %') || '0', d0 = `le ${day(c.seen - 1)}`, more = INDEX && info(c.sym).to + 1 - to > 4320 ? ' De nouvelles données sont arrivées : relance le backtest.' : '';
    if (f.k === 'wait') return `<p class="note fol">Suivi : cette solution a été trouvée avec les données jusqu’au ${day(c.seen - 1)}. Les prochaines diront si elle tient.${more || ' Elles arrivent du mardi au samedi : relance le backtest de temps en temps.'}</p>`;
    const T = { few: ['few', 'Suivi : trop tôt pour juger', `${f.n} trade${f.n > 1 ? 's' : ''} depuis ${d0}, ${u(f.net)}. Il en faut 20.`], bad: ['bad', 'Suivi : elle ne tient plus', `Depuis ${d0}, elle perd : ${u(f.net)} en ${f.n} trades. Avant, elle faisait ${u(f.was, 2)} par trade.`], down: ['weak', 'Suivi : gain faible', `Depuis ${d0}, ${u(f.net)} en ${f.n} trades : ${u(f.now, 2)} par trade, contre ${u(f.was, 2)} avant.`], good: ['good', 'Suivi : elle tient', `Depuis ${d0}, ${u(f.net)} en ${f.n} trades : ${u(f.now, 2)} par trade, contre ${u(f.was, 2)} avant.`] }[f.k]; return `<section class="vd ${T[0]}"><h3>${T[1]}</h3><p>${T[2]} Elle n’avait jamais vu ces données.${more}</p></section>`;
  };
  const same = () => { if (R?.id && !R.kind && draft.id !== R.id && Store.c.codes[R.id]) openCode(R.id); }; // Labo travaille sur la stratégie affichée
  App.acts.vImp = () => { same(); App.openLab('opt'); }; App.acts.vProp = () => { same(); App.acts.hProp(); }; App.acts.vWhy = () => App.openStrat(R?.id, 'ana');
  function rSumN(B, n, wk, money) { // à droite du chart ou sur le téléphone
    const s = R.sim.stats, T = R.sim.trades, last = []; for (let i = T.length - 1; i >= 0 && last.length < 6; i--) if (T[i].x != null) last.push(i); const v = (t) => s.unit === 'R' ? t.r : t.pc;
    B.innerHTML = `${R.kind ? '' : verdict(T, R.from, R.to, true)}<div class="k4">${[['Profit net', U(s.net), cl(s.net)], ['Drawdown max', s.dd ? U(-s.dd) : '0', ''], ['Réussite', nb(s.wr, 1) + ' %', ''], ['Profit factor', nb(s.pf, 2), '']].map(([a, b, c]) => `<div><span>${a}</span><strong class="${c}">${b}</strong></div>`).join('')}</div><p class="note">${money.replace(/<\/?small>/g, '')}</p><div class="eq" id="eq"><svg role="img" aria-label="Courbe de résultat"></svg><div class="tip" hidden></div></div>
<h3>Derniers trades</h3><table class="d"><tbody>${last.map((i) => { const t = T[i]; return `<tr data-i="${i}" tabindex="0"${i === sel ? ' class="sel"' : ''}><td class="l">${chart.when(t.t0).replace(/ (\d{4}),/, ',')}</td><td class="l">${t.d > 0 ? 'Achat' : 'Vente'}</td><td class="${cl(v(t))}"><b>${U(v(t), 2)}</b></td></tr>`; }).join('')}</tbody></table>${T.length > 6 ? `<button type="button" class="b line" data-tab="tr">Voir les ${nb(T.length)} trades</button>` : ''}
<h3>En détail</h3><dl class="dl">${[['Trades', `${nb(s.n)}, ${nb(s.n / wk, 1)} par semaine`], ['Gagnés, perdus', `${s.w}, ${s.l}`], ['Pertes de suite', s.ls], ['Gains de suite', s.ws], ['Achats', `<b class="${cl(s.rl)}">${U(s.rl) || '0'}</b>, ${s.nl} trades`], ['Ventes', `<b class="${cl(s.rs)}">${U(s.rs) || '0'}</b>, ${s.ns} trades`], ['Durée d’un gain', s.w ? dur(s.dw) : '–'], ['Durée d’une perte', s.l ? dur(s.dl) : '–']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>${n.length ? `<div class="warn">${n.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}${R.strat || R.kind ? '' : `<p class="note">${esc(mapText())}</p><button type="button" class="b line" data-tab="map">Changer SL, TP et signaux</button>`}`;
    App.drawEq();
  }
  function rSum(B) {
    const s = R.sim.stats, q = S.acc * S.risk / 100, money = R.kind === 'replay' ? `<small>${sg(R.usd, 2, ' $')}</small>` : s.unit === 'R' ? `<small>${sg(s.net * q, 0, ' $')} avec ${nb(q)} $ de risque</small>` : '<small>somme des trades, en % du prix</small>', wk = (R.to - R.from) / 10080;
    const n = [...R.notes]; if (R.rules) { const b = R.sim.ruled, w = R.bare.stats; n.push(`Avec tes règles : ${b.n} signal${b.n > 1 ? 'aux bloqués' : ' bloqué'}. Sans tes règles : ${U(w.net)}, ${w.n} trades, drawdown ${w.dd ? U(-w.dd) : '0'}.`); } if (R.sim.swN) n.push(`Swap compté sur ${R.sim.swN} trades gardés la nuit : ${sg(-R.sim.swR, 1, 'R') || '0R'} au total.`); if (s.unit === '%') n.push('Ton code ne donne pas de SL : le résultat est en % du prix, pas en R.'); if (R.cost?.spread === 'real') n.push(`Spread réel d’Exness compté : ${trim(+R.sim.sp.toPrecision(2))} en moyenne par trade.`); if (R.sim.fix) n.push(`${R.sim.fix} trade${R.sim.fix > 1 ? 's corrigés' : ' corrigé'} : le SL et le TP étaient dans la même bougie, l’ordre réel vient des bougies plus petites.`); if (R.sim.amb) n.push(`${R.sim.amb} trade${R.sim.amb > 1 ? 's ont' : ' a'} touché le SL et le TP dans la même bougie : compté${R.sim.amb > 1 ? 's' : ''} en SL.`); if (R.sim.bad) n.push(`${R.sim.bad} signaux ignorés : leur SL ou TP n’était pas du bon côté du prix. Regarde l’onglet Signaux.`); if (R.kind && s.n && s.n < 30) n.push('Moins de 30 trades : c’est trop peu pour juger une stratégie.');
    if (narrow()) { rSumN(B, n, wk, money); return; }
    B.innerHTML = `${R.kind ? '' : verdict(R.sim.trades, R.from, R.to, true)}<div class="sum"><div><div class="kpi">${[['Profit net', `<strong class="${cl(s.net)}">${U(s.net)}</strong>${money}`], ['Taux de réussite', `<strong>${nb(s.wr, 1)} %</strong><small>${s.w} gagnés, ${s.l} perdus</small>`], ['Profit factor', `<strong>${nb(s.pf, 2)}</strong>`], ['Drawdown max', `<strong>${s.dd ? U(-s.dd) : '0'}</strong>`], ['Trades', `<strong>${nb(s.n)}</strong><small>${nb(s.n / wk, 1)} par semaine</small>`], ['Pertes de suite', `<strong>${s.ls}</strong><small>gains de suite : ${s.ws}</small>`], ['Achats', `<strong class="${cl(s.rl)}">${U(s.rl)}</strong><small>${s.nl} trades</small>`], ['Ventes', `<strong class="${cl(s.rs)}">${U(s.rs)}</strong><small>${s.ns} trades</small>`], ['Durée d’un gain', `<strong>${s.w ? dur(s.dw) : '–'}</strong>`], ['Durée d’une perte', `<strong>${s.l ? dur(s.dl) : '–'}</strong>`]].map(([l, v]) => `<div><span>${l}</span>${v}</div>`).join('')}</div>${n.length ? `<div class="warn">${n.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}</div><div><h3>Courbe de résultat, ${s.unit === 'R' ? 'en R' : 'en % du prix'}</h3><div class="eq" id="eq"><svg role="img" aria-label="Courbe de résultat"></svg><div class="tip" hidden></div></div>${R.strat || R.kind ? '' : `<p class="note">${esc(mapText())} <button type="button" class="b line" data-tab="map" style="height:32px">Changer</button></p>`}</div></div>`;
    App.drawEq();
  }
  const evn = (k) => { const e = R.sig.ev[k]; return e ? (e.kind === 'position' ? 'position « ' + e.label + ' »' : e.label) : 'aucun'; };
  function mapText() { const c = R.cfg, sl = { code: `du code (${c.slVar})`, atr: String(c.slK).replace('.', ',') + ' × ATR', pts: c.slK + ' en prix', swing: 'dernier plus haut ou plus bas', none: 'aucun' }[c.sl], tp = { code: `du code (${c.tpVar})`, rr: 'RR 1:' + String(c.tpK).replace('.', ','), pts: c.tpK + ' en prix', none: 'aucun' }[c.tp]; const x = MB.cfgText({ rl: c.rl }), q = x.length ? ` ${x.join(', ').replace(/^./, (z) => z.toUpperCase())}.` : ''; return (c.buy === c.sell ? `Signal : ${evn(c.buy)}. SL ${sl}, TP ${tp}.` : `Achat : ${evn(c.buy)}. Vente : ${evn(c.sell)}. SL ${sl}, TP ${tp}.`) + q; }
  function drawEq() {
    const box = $('eq'); if (!box || !R?.sim) return; const svg = box.firstElementChild, W = svg.clientWidth, H = svg.clientHeight, s = R.sim.stats, E = s.eq, ec = s.net >= 0 ? 'var(--gn)' : 'var(--ls)'; if (!W) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); if (!E.length) { svg.innerHTML = ''; return; }
    const l = 48, r = 64, t = 12, b = 24, x0 = R.from, x1 = Math.max(E.at(-1)[0], R.to), ys = E.map((e) => e[1]); let lo = Math.min(0, ...ys), hi = Math.max(0, ...ys); const raw = (hi - lo || 1) / 4, e10 = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].find((q) => q * e10 >= raw) * e10; lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
    const X = (v) => l + (v - x0) / (x1 - x0) * (W - l - r), Y = (v) => t + (hi - v) / (hi - lo) * (H - t - b), u = s.unit === 'R' ? 'R' : ' %', dg = st < 1 ? 1 : 0; let g = '';
    for (let v = lo; v <= hi + st / 2; v += st) g += `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${Math.abs(v) < st / 9 ? 'var(--e3)' : 'var(--e1)'}"/><text x="${l - 7}" y="${Y(v) + 4}" fill="var(--mut)" font-size="12" text-anchor="end">${(v < 0 ? '−' : '') + nb(Math.abs(v), dg) + u}</text>`;
    const mo = (x1 - x0) / 43830, step = mo > 60 ? 12 : mo > 30 ? 6 : mo > 14 ? 3 : mo > 7 ? 2 : 1, D = new Date(x0 * 6e4); let yy = D.getUTCFullYear(), mm = D.getUTCMonth() + 1, lx = -99;
    for (let k = 0; k < 130; k++, mm++) { const v = Date.UTC(yy, mm, 1) / 6e4; if (v > x1) break; const q = new Date(v * 6e4), m = q.getUTCMonth(); if (m % step) continue; const x = X(v); if (x - lx < 44 || x > W - r - 6) continue; lx = x; g += `<text x="${x}" y="${H - 6}" fill="var(--mut)" font-size="12" text-anchor="middle">${m === 0 ? q.getUTCFullYear() : MOIS[m]}</text>`; }
    const k = Math.max(1, Math.floor(E.length / 1500)), pts = E.filter((_, i) => i % k === 0 || i === E.length - 1), d = 'M' + X(x0).toFixed(1) + ' ' + Y(0).toFixed(1) + pts.map((e) => 'L' + X(e[0]).toFixed(1) + ' ' + Y(e[1]).toFixed(1)).join(''), z = E.at(-1);
    svg.innerHTML = g + `<path d="${d}L${X(z[0])} ${Y(0)}z" fill="${ec}" fill-opacity=".12"/><path d="${d}" fill="none" stroke="${ec}" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(z[0])}" cy="${Y(z[1])}" r="4.5" fill="${ec}" stroke="var(--pan)" stroke-width="2"/><text x="${X(z[0]) + 9}" y="${Y(z[1]) + 4}" fill="var(--ink)" font-size="13" font-weight="600">${U(z[1])}</text><line id="eqL" y1="${t}" y2="${H - b}" stroke="var(--e4)" stroke-dasharray="3 3" visibility="hidden"/><circle id="eqC" r="4" fill="var(--ink)" visibility="hidden"/>`;
    const tip = box.lastElementChild, L = svg.querySelector('#eqL'), C = svg.querySelector('#eqC');
    svg.onpointermove = (ev) => { const v = x0 + (ev.offsetX - l) / (W - l - r) * (x1 - x0); let a = 0, c = E.length; while (a < c) { const m = (a + c) >> 1; if (E[m][0] < v) a = m + 1; else c = m; } const e = E[Math.min(E.length - 1, Math.max(0, a - (a && Math.abs(E[a - 1][0] - v) < Math.abs((E[a] || z)[0] - v) ? 1 : 0)))], x = X(e[0]); L.setAttribute('x1', x); L.setAttribute('x2', x); C.setAttribute('cx', x); C.setAttribute('cy', Y(e[1])); L.setAttribute('visibility', 'visible'); C.setAttribute('visibility', 'visible'); tip.hidden = false; tip.textContent = `${day(e[0])} : ${U(e[1])}`; tip.style.left = Math.min(W - tip.offsetWidth - 4, Math.max(0, x - tip.offsetWidth / 2)) + 'px'; };
    svg.onpointerleave = () => { tip.hidden = true; L.setAttribute('visibility', 'hidden'); C.setAttribute('visibility', 'hidden'); };
  }
  function rMon(B) {
    if (narrow()) {
      const M = R.sim.stats.months, d = R.sim.stats.unit === 'R' ? 1 : 2, ys = [...new Set(Object.keys(M).map((k) => k.slice(0, 4)))].sort().reverse();
      B.innerHTML = ys.map((y) => { let t = 0, n = 0; const c = MOIS.map((k, i) => { const m = M[y + '-' + String(i + 1).padStart(2, '0')]; if (m) { t += m.r; n += m.n; } return `<div><span>${k}</span><strong class="${m ? cl(m.r) : ''}">${m ? sg(m.r, d) || '0' : '–'}</strong><small>${m ? m.n + (m.n > 1 ? ' trades' : ' trade') : ''}</small></div>`; }).join(''); return `<section class="yr"><h3>${y} <b class="${cl(t)}">${U(t)}</b> <small>${n} trades</small></h3><div class="mo">${c}</div></section>`; }).join('') + `<p class="note">Résultats ${R.sim.stats.unit === 'R' ? 'en R' : 'en % du prix'}, mois de sortie du trade (New York).</p>`;
      return;
    }
    const M = R.sim.stats.months, ys = [...new Set(Object.keys(M).map((k) => k.slice(0, 4)))].sort().reverse(), d = R.sim.stats.unit === 'R' ? 1 : 2; let pos = 0, all = 0;
    const rows = ys.map((y) => { let t = 0, n = 0; const c = MOIS.map((_, i) => { const m = M[y + '-' + String(i + 1).padStart(2, '0')]; if (!m) return '<td></td>'; t += m.r; n += m.n; all++; if (m.r > 0) pos++; return `<td class="${cl(m.r)}" title="${m.n} trades">${sg(m.r, d)}</td>`; }).join(''); return `<tr><th class="l" scope="row">${y}</th>${c}<td class="${cl(t)}"><b>${sg(t, d)}</b></td><td>${n}</td></tr>`; }).join('');
    B.innerHTML = `<p class="note" style="margin-bottom:8px">${pos} mois gagnants sur ${all}. Résultats ${R.sim.stats.unit === 'R' ? 'en R' : 'en % du prix'}, mois de sortie du trade (New York).</p><div class="scroll"><table class="d"><thead><tr><th class="l" scope="col">Année</th>${MOIS.map((m) => `<th scope="col">${m}</th>`).join('')}<th scope="col">Total</th><th scope="col">Trades</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  let shown = 100;
  function rTr(B) {
    if (R.kind === 'replay' && App.rClosed) { App.rClosed(B); return; } if (App.rList) { App.rList(B, shown); markRow(); return; }
    const T = R.sim.trades, n = T.length, f = (x) => Number.isFinite(x) ? chart.fmt(x) : '–', ps = narrow(), rows = []; const dc = chart.dec; chart.dec = MB.MARKETS[R.sym].dec;
    for (let i = n - 1; i >= Math.max(0, n - shown); i--) { const t = T[i], r = R.sim.stats.unit === 'R' ? t.r : t.pc; rows.push(`<tr data-i="${i}" tabindex="0"${i === sel ? ' class="sel"' : ''}><td class="l">${chart.when(t.t0).replace(/ (\d{4}),/, ps ? ',' : ' $1,')}</td><td class="l">${t.d > 0 ? 'Achat' : 'Vente'}</td><td class="pc">${f(t.e)}</td><td class="pc">${f(t.sl)}</td><td class="pc">${f(t.tp)}</td><td class="l pc">${t.x == null ? 'ouvert' : esc(t.how)}</td><td class="pc">${t.t1 ? dur(t.t1 - t.t0) : '–'}</td><td class="${cl(r)}"><b>${t.x == null ? 'ouvert' : U(r, 2)}</b></td></tr>`); }
    chart.dec = dc;
    B.innerHTML = `<p class="note" style="margin-bottom:8px">Touche un trade pour le voir sur le chart.</p><table class="d"><thead><tr><th class="l" scope="col">Entrée</th><th class="l" scope="col">Sens</th><th class="pc" scope="col">Prix</th><th class="pc" scope="col">SL</th><th class="pc" scope="col">TP</th><th class="l pc" scope="col">Sortie</th><th class="pc" scope="col">Durée</th><th scope="col">Résultat</th></tr></thead><tbody>${rows.join('')}</tbody></table>${n > shown ? `<button type="button" class="b line" data-more style="margin-top:12px">Voir plus (${n - shown})</button>` : ''}`;
  }
  function markRow() { if (resOn()) for (const tr of $('resB').querySelectorAll('tr[data-i]')) tr.classList.toggle('sel', +tr.dataset.i === sel); }
  function rMap(B) {
    if (R.strat) { B.innerHTML = '<p class="note" style="padding:8px 0">C’est une strategy : les entrées, les SL et les TP viennent directement de ton code. Les frais se règlent dans la page Code Pine.</p>'; return; }
    const c = R.cfg, ev = Object.entries(R.sig.ev), kind = { alerte: 'Alertes', message: 'Messages d’alerte', position: 'Positions', variable: 'Variables', dessin: 'Flèches et formes' };
    const opt = (v, side) => `<option value="">Aucun</option>` + ['alerte', 'position', 'message', 'dessin', 'variable'].map((k) => { const L = ev.filter(([q, e]) => e.kind === k && q[0] !== 'z').sort((a, b) => (b[1].side === side) - (a[1].side === side)); return L.length ? `<optgroup label="${kind[k]}">${L.map(([q, e]) => `<option value="${esc(q)}"${q === v ? ' selected' : ''}>${esc(e.label)}${e.side === 2 ? (side > 0 ? ' = 1' : ' = −1') : ''} (${e.d ? e.d.filter((x) => x === side).length : e.i.length})</option>`).join('')}</optgroup>` : ''; }).join('');
    const pr = (v) => Object.keys(R.sig.price).map((k) => `<option${k === v ? ' selected' : ''}>${esc(k)}</option>`).join(''), sw = (L, v) => L.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('');
    B.innerHTML = `<p class="note" style="margin-bottom:8px">L’app a choisi ces réglages toute seule. Change-les si besoin : le résultat se recalcule tout de suite.</p><div class="map">
<div class="f"><label for="mB">Signal d’achat</label><select id="mB" data-m="buy">${opt(c.buy, 1)}</select></div><div class="f"><label for="mS">Signal de vente</label><select id="mS" data-m="sell">${opt(c.sell, -1)}</select></div>
<div class="f"><label for="mSl">Stop loss</label><span class="two"><select id="mSl" data-m="sl">${sw([['code', 'Du code'], ['atr', 'x ATR 14'], ['pts', 'Distance en prix'], ['swing', 'Plus haut / bas (10)'], ['none', 'Aucun']], c.sl)}</select>${c.sl === 'atr' || c.sl === 'pts' ? `<input type="text" inputmode="decimal" data-m="slK" aria-label="Valeur du SL" value="${String(c.slK).replace('.', ',')}">` : ''}</span></div>${c.sl === 'code' ? `<div class="f"><label for="mSv">SL : nom dans le code</label><select id="mSv" data-m="slVar"><option value="">Choisir…</option>${pr(c.slVar)}</select></div>` : ''}
<div class="f"><label for="mTp">Take profit</label><span class="two"><select id="mTp" data-m="tp">${sw([['code', 'Du code'], ['rr', 'RR 1 :'], ['pts', 'Distance en prix'], ['none', 'Aucun']], c.tp)}</select>${c.tp === 'rr' || c.tp === 'pts' ? `<input type="text" inputmode="decimal" data-m="tpK" aria-label="Valeur du TP" value="${String(c.tpK).replace('.', ',')}">` : ''}</span></div>${c.tp === 'code' ? `<div class="f"><label for="mTv">TP : nom dans le code</label><select id="mTv" data-m="tpVar"><option value="">Choisir…</option>${pr(c.tpVar)}</select></div>` : ''}
${c.sl === 'none' ? '' : [['be', 'Break-even', [[0, 'Non'], [1, 'à 1R'], [1.5, 'à 1,5R'], [2, 'à 2R']]], ['pt', 'TP partiel', [[0, 'Non'], [1, 'à 1R'], [1.5, 'à 1,5R'], [2, 'à 2R'], [3, 'à 3R']]], ['trail', 'Trailing stop', [[0, 'Non'], [1, 'à 1R du plus haut gain'], [1.5, 'à 1,5R'], [2, 'à 2R'], [3, 'à 3R']]]].map(([k, n, o]) => { const v = c.rl?.[k] || 0, O = o.some((x) => x[0] === v) ? o : [...o, [v, `à ${String(v).replace('.', ',')}R`]]; return `<div class="f"><label for="mx_${k}">${n}</label><span class="two"><select id="mx_${k}" data-rl="${k}">${O.map(([a, b]) => `<option value="${a}"${a === v ? ' selected' : ''}>${b}</option>`).join('')}</select>${k === 'pt' && v ? `<select data-rl="pq" aria-label="Part fermée">${[[.25, '25 %'], [.5, '50 %'], [.75, '75 %']].map(([a, b]) => `<option value="${a}"${a === (c.rl.pq || .5) ? ' selected' : ''}>${b}</option>`).join('')}</select>` : ''}</span></div>`; }).join('')}
<div class="f"><label for="mEn">Prix d’entrée</label><select id="mEn" data-m="en"><option value="">Ouverture de la bougie suivante</option><optgroup label="Du code">${pr(c.en)}</optgroup></select></div>
<div class="f"><label for="mEx">Sortie demandée par le code</label><select id="mEx" data-m="ex"><option value="">Non</option>${ev.filter(([, e]) => e.side === 0).map(([k, e]) => `<option value="${esc(k)}"${k === c.ex ? ' selected' : ''}>${esc(e.label)}</option>`).join('')}</select></div>
<div class="f"><label for="mFl">Fermer au signal inverse</label><select id="mFl" data-m="flip"><option value="">Non</option><option value="1"${c.flip ? ' selected' : ''}>Oui</option></select></div></div><button type="button" class="b line" data-auto style="margin-top:12px">Remettre le choix automatique</button>`;
  }
  const gotoTrade = (i) => { const t = R?.sim?.trades[i]; if (!t) return; if (R.kind !== 'replay') App.live?.stop(true); if (app.dataset.page !== 'chart') page('chart'); if (phone() && sheet === 2) { sheet = 1; place(); } if (R.kind === 'replay') { if (t.sym && t.sym !== S.sym) { App.toSym(t.sym); App.loaded().then(() => setTimeout(() => { const j = chart.trades.find((q) => q.nk === t.nk); if (j) { chart.sel = j; chart.goTo(j.t0, j.t1); legendTrade(j); } }, 60)); return; } sel = i; chart.sel = t; chart.goTo(t.t0, t.t1); legendTrade(t); markRow(); return; } sel = i; if (S.sym !== R.sym || S.tf !== R.tf) App.toSym(R.sym, R.tf); const f = () => { if (!bars) return setTimeout(f, 120); if (t.t0 < bars.t[0] && +S.tf < 5) { barsFrom = Math.max(info(S.sym).from, t.t0 - 20000); return loadBars(true).then(f); } chart.sel = t; chart.goTo(t.t0, t.t1); legendTrade(t); markRow(); }; f(); };

  // ---- actions
  document.addEventListener('click', (e) => {
    const q = (s) => e.target.closest(s); let x;
    if ((x = q('[data-pop]'))) { if (app.dataset.page !== 'chart' && !['set', 'menu', 'pver', 'pdoc', 'pgo'].includes(x.dataset.pop)) page('chart'); openPop(x.dataset.pop, x.closest('.pop') ? openPop.btn : x); return; }
    if (pop && !q('.pop') && !q('#pops') && !(pop === 'order' && q('#chart'))) closePop();
    if ((x = q('[data-act]'))) { App.acts[x.dataset.act]?.(x, e); return; }
    if (q('[data-close]')) closePop();
    else if ((x = q('[data-page]')) && x !== app) { page(x.dataset.page); if (x.dataset.page === 'chart') App.live?.go(); }
    else if ((x = q('[data-sym]'))) { closePop(); setSym(x.dataset.sym, S.tf); setDraft({ sym: S.sym, sp: null }); }
    else if ((x = q('[data-tf]'))) { closePop(); setSym(S.sym, x.dataset.tf); if (S.tf !== 'W' && S.tf !== 'M') setDraft({ tf: S.tf }); }
    else if ((x = q('[data-show=news]'))) { App.acts.news(); x.setAttribute('aria-checked', !!S.news); }
    else if ((x = q('[data-show=kz]'))) { App.acts.kz(); x.setAttribute('aria-checked', !!S.kz); }
    else if ((x = q('[data-show]'))) { S.show = { ...S.show, [x.dataset.show]: !S.show[x.dataset.show] }; saveSet(); x.setAttribute('aria-checked', S.show[x.dataset.show]); overlay(); }
    else if ((x = q('[data-theme]'))) { S.theme = x.dataset.theme; saveSet(); applyTheme(); rePop(); }
    else if (q('[data-grid]')) { S.colors = { ...theme(), grid: !theme().grid }; S.theme = 'perso'; saveSet(); applyTheme(); rePop(); }
    else if (q('[data-go]')) { const [y, m, d] = $('gD').value.split('-').map(Number), [h, mi] = ($('gT').value || '00:00').split(':').map(Number); if (!y) return; const u = Date.UTC(y, m - 1, d, h, mi) / 6e4, t = u - MB.tzOffset(S.tz, u); closePop(); if (bars && t < bars.t[0] && +S.tf < 5) { barsFrom = Math.max(info(S.sym).from, t - 40000); loadBars(true).then(() => chart.goTo(t)); } else (part ? loadedP : Promise.resolve()).then(() => chart.goTo(t)); }
    else if (q('[data-last]')) { closePop(); chart.end(); }
    else if ((x = q('[data-tab]'))) { tab = x.dataset.tab; shown = 100; render(); $('resB').scrollTop = 0; }
    else if (q('[data-more]')) { shown += 300; render(); }
    else if (q('[data-auto]')) { R.cfg = MB.autoMap(R.sig); calc(); }
    else if ((x = q('tr[data-i]'))) gotoTrade(+x.dataset.i);
    else if ((x = q('[data-trade]'))) { if (!R?.sim?.trades.length) { toast('Lance d’abord un backtest pour passer d’un trade à l’autre.'); return; } const T = R.sim.trades, s = +x.dataset.trade; let i = sel; if (i < 0 && bars) { const c = chart.timeAt(chart.right - chart.pw / chart.bw / 2); i = T.findIndex((t) => t.t0 >= c); if (i < 0) i = T.length; if (s > 0) i--; } gotoTrade(Math.max(0, Math.min(T.length - 1, i + s))); }
    else if (q('#chip')) { if (R) openRes(!resOn()); else page('pine'); }
    else if (q('#resX')) openRes(false);
    else if (q('#runB')) { if (!draft.src.trim()) page('pine'); else if (R?.sim && R.id === draft.id && !R.kind) { page('labo'); return; } run(); }
    else if (q('#run2')) run();
    else if (q('#stop')) { if (running) { running.stop = true; for (const w of pool) w?.postMessage({ op: 'stop', upto: rid }); } }
    else if (q('#newB')) { draft = VIDE(); saveDraft(); showErr(); fillPine(); $('src').focus(); }
    else if (q('#delB')) App.askDel(draft.id);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (pop) closePop(); else if (App.escape?.()) { /* outil annulé */ } } else App.key?.(e); if (e.key === 'Enter' && e.target.matches?.('tr[data-i]')) gotoTrade(+e.target.dataset.i); });
  document.addEventListener('change', (e) => {
    const t = e.target, v = t.value;
    if (t.id === 'oSym') { setDraft({ sym: v, sp: null }); costs(); } else if (t.id === 'oTf') { setDraft({ tf: v }); srcInfo(); } else if (t.id === 'oPer') { setDraft({ per: v }); srcInfo(); }
    else if (t.id === 'oSpM') { setDraft({ sp: v === 'real' ? 'real' : hasOwnCost(draft.src) ? 0 : MB.MARKETS[draft.sym].spread }); costs(); if (R?.sim && !R.kind && R.sym === draft.sym) calc(); } else if (t.id === 'oSw' || t.id === 'oSwL' || t.id === 'oSwS') { if (t.id === 'oSw') S.swap = v; else { const a = [...(S.swf[draft.sym] || [0, 0])]; a[t.id === 'oSwL' ? 0 : 1] = sgn(v); S.swf = { ...S.swf, [draft.sym]: a }; } saveSet(); costs(); if (R?.sim && !R.kind && R.sym === draft.sym) calc(); } else if (t.id === 'oSp') { setDraft({ sp: Math.max(0, toNum(v)) }); costs(); if (R?.sim && !R.kind && R.sym === draft.sym) calc(); } else if (t.id === 'oCom') { setDraft({ com: Math.max(0, toNum(v)) }); costs(); if (R?.sim && !R.kind && R.sym === draft.sym) calc(); }
    else if (t.id === 'saved') { if (v) openCode(v); }
    else if (t.id === 'file') { const f = t.files[0]; if (f) f.text().then((s) => { setDraft({ id: null, src: s, name: auto(s) || f.name.replace(/\.\w+$/, ''), cfg: null, sp: null, vals: null }); showErr(); fillPine(); }); t.value = ''; }
    else if (t.id === 'sAcc') { S.acc = Math.max(1, toNum(v)) || 10000; saveSet(); render(); } else if (t.id === 'sRisk') { S.risk = Math.max(.01, toNum(v)) || 1; saveSet(); render(); }
    else if (t.id === 'sTz') App.setTz(v);
    else if (t.dataset.rl && R) { const rl = { ...(R.cfg.rl || {}) }, k = t.dataset.rl; if (+v) rl[k] = +v; else delete rl[k]; if (!rl.pt) delete rl.pq; const c = { ...R.cfg, rl }, on = rl.be || rl.pt || rl.trail; if (on && c.ex) { c.ex0 = c.ex; c.ex = ''; } else if (!on && c.ex0 && !c.ex) c.ex = c.ex0; if (!Object.keys(rl).length) delete c.rl; R.cfg = c; calc(); }
    else if (t.dataset.m && R) { const k = t.dataset.m; R.cfg = { ...R.cfg, [k]: k === 'slK' || k === 'tpK' ? Math.max(.0001, toNum(v)) : k === 'flip' ? !!v : v }; if (k === 'sl' && v === 'pts') R.cfg.slK = +(MB.MARKETS[R.sym].spread * 20).toPrecision(2); if (k === 'sl' && v === 'atr') R.cfg.slK = 1.5; if (k === 'tp' && v === 'pts') R.cfg.tpK = +(MB.MARKETS[R.sym].spread * 40).toPrecision(2); if (k === 'tp' && v === 'rr') R.cfg.tpK = 2; calc(); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'src') { const was = auto(draft.src); setDraft({ src: t.value, cfg: null, vals: null }); if (!draft.name || draft.name === was.slice(0, 60)) { setDraft({ name: auto(t.value) }); $('name').value = draft.name; } costs(); srcInfo(); showErr(); }
    else if (t.id === 'name') setDraft({ name: t.value });
    else if (t.dataset.col) { const c = { ...theme(), [t.dataset.col]: t.value }; if (t.dataset.col === 'up') c.ub = t.value; S.colors = c; S.theme = 'perso'; saveSet(); applyTheme(); }
  });
  // le clavier du téléphone change la hauteur de l'écran : on ne redessine rien pendant qu'on écrit, sinon la case se ferme. Et une page se redessine seulement si la largeur change
  let rz = 0, late = false, W0 = innerWidth; const typing = () => !!document.activeElement?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]),textarea,select');
  App.typing = typing;
  const fit = () => { if (typing()) { late = true; return; } late = false; const w = app.dataset.side; place(); if (innerWidth !== W0) { W0 = innerWidth; App.resized?.(); } App.turn?.(); if (R?.sim && w !== app.dataset.side && resOn()) render(); else if (tab === 'sum') App.drawEq(); else if (['perf', 'dist'].includes(tab) && resOn() && R?.sim) render(); };
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(fit, 120); }); document.addEventListener('focusout', () => { if (late) { clearTimeout(rz); rz = setTimeout(fit, 350); } });

  // ---- démarrage
  heads(); applyTheme(); chart.tz = S.tz; place();
  const VIDE = () => ({ id: null, name: '', src: '', sym: S.sym, tf: MB.big(S.tf) && S.tf !== 'D' ? '60' : S.tf, per: '0', sp: null, com: 0, cfg: null, vals: null });
  if (!draft.id && /Exemple : croisement EMA 20 \/ 50/.test(draft.src)) { draft = VIDE(); saveDraft(); } // l'ancien exemple : l'app s'ouvre vide
  chip();
  App.navs?.();
  // écran du logo : il part dès que les bougies (ou un message d'erreur) sont là
  const splashOff = () => { const x = $('splash'); if (x && !x.classList.contains('off')) { x.classList.add('off'); setTimeout(() => x.remove(), 300); } }; let calm = null; const calmP = new Promise((ok) => { calm = ok; }); App.soon = (f) => { calmP.then(f); }; App.splashOff = () => { splashOff(); calm(); }; setTimeout(App.splashOff, 8000); // App.soon : ce qui peut attendre que le chart soit là
  fetch('data/index.json').then((r) => { if (!r.ok) throw 0; return r.json(); }).then((j) => { INDEX = j; heads(); App.navs?.(); return loadBars(); }).then(App.splashOff).catch(() => { App.splashOff(); chart.msg = 'Impossible de charger les données. Vérifie ta connexion et recharge la page.'; chart.draw(); });
  Store.fail = (col, e) => toast(e?.code === 'quota_exceeded' ? 'La mémoire en ligne est pleine : supprime d’anciennes stratégies.' : 'Un élément est trop grand pour être enregistré en ligne.');
  let known = new Set(), seen = false;
  Store.on.push((col, id) => {
    if (col !== 'codes' && col !== '*') return;
    if (id === '*' && !running && draft.id && Store.c.codes[draft.id]) { const c = Store.c.codes[draft.id].cfg || null; if (JSON.stringify(c) !== JSON.stringify(draft.cfg || null)) { draft.cfg = c; saveDraft(); } } // réglage changé sur un autre appareil
    const now = new Set(Object.keys(Store.c.codes)); if (draft.id && known.has(draft.id) && !now.has(draft.id)) { const id = draft.id; draft = VIDE(); saveDraft(); if (R && !R.kind && R.id === id) { R = null; overlay.r = null; chart.setTrades([]); chart.setOverlay(null); legendTrade(null); $('ptable').hidden = true; if (phone()) sheet = 0; else $('res').hidden = true; place(); render(); } chip(); } known = now; // stratégie supprimée, ici ou sur un autre appareil
    if (!draft.src && !draft.id && !R && !running && !seen) { seen = true; const k = Object.keys(Store.c.codes).sort((a, b) => (Store.c.codes[b].at || 0) - (Store.c.codes[a].at || 0))[0]; if (k) { openCode(k); if (S.ind?.ids?.length || (S.grid?.id || 'r1') !== 'r1') { /* chart déjà réglé : on ne change pas son marché */ } else if (INDEX) setSym(draft.sym, draft.tf); else { S.sym = draft.sym; S.tf = draft.tf; } chip(); } }
    if (app.dataset.page === 'pine') fillPine();
  });
  Object.defineProperties(App, Object.getOwnPropertyDescriptors({ lastOf, costFor, calc, applyTheme, S, $, app, esc, nb, sg, toNum, MOIS, TFN, tfMin, phone, saveSet, toast, rpc, chart, POPS, openPop, closePop, rePop, setSym, page, info, day, iso, dur, cl, theme, legend, legendTrade, heads, chip, render, openRes, overlay, loadBars, run, loaded: async () => { for (;;) { const p = loadedP; await p; if (p === loadedP) return; } }, openCode, fillPine, showErr, isStrat, bare, gotoTrade, U, drawEq, verdict, follow, keep, setDraft, spread, swapOf, resOn, narrow, place, peek, explain, auto, CAP, NW, halt: () => { for (const w of pool) w?.postMessage({ op: 'stop', upto: rid }); }, 
    get bars() { return bars; }, set bars(v) { bars = v; }, get part() { return part; }, get R() { return R; }, set R(v) { R = v; }, get tab() { return tab; }, set tab(v) { tab = v; }, get draft() { return draft; }, set draft(v) { draft = v; saveDraft(); }, get INDEX() { return INDEX; }, set sel(v) { sel = v; }, get running() { return running; },
    needBars: async (t) => { if (bars && t < bars.t[0] + 40 * tfMin(S.tf) && +S.tf < 5) { barsFrom = Math.max(info(S.sym).from, t - 60 * 1440); await loadBars(true); } } }));
  Store.init();
  self.__mb = { S, get R() { return R; }, get draft() { return draft; }, chart, run, setDraft, fillPine, page };
}
