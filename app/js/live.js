// Prix live sur le chart. Allumé, le chart montre seulement les bougies de la source (celle que TradingView a aussi), pas nos bougies Exness. Le backtest et le replay gardent Exness : les lancer éteint le live.
// Un flux par marché et timeframe, une connexion par source. Si elle coupe, on se reconnecte et on redemande les bougies manquées.
{
  const MB = self.MB, App = self.App, { S, $, chart, saveSet, POPS, esc, TFN, tfMin, phone, toast, openPop, closePop } = App, A = App.acts, X = App.replay, G = App.grid, D = App.draw, Store = MB.Store, Q = MB.LIVE, SRC = MB.LIVESRC;
  const LV = App.live = { on: false, F: new Map(), main: null, at: 0, ms: 0, net: { fetch: (...a) => fetch(...a), WS: self.WebSocket } }, now = () => Date.now() / 6e4, nameOf = (s) => SRC[Q[s].src].n, socks = {};
  const NO = (s) => `Pas de prix live gratuit et fiable pour ${s}.`;

  // ---- connexion : une par source, avec tous ses abonnements
  class Sock {
    constructor(src) { this.src = src; this.want = new Map(); this.tries = 0; this.at = 0; }
    add(sym, base) { const k = sym + '|' + base, n = this.want.get(k) || 0; this.want.set(k, n + 1); if (!n) { if (this.ready) this.send(sym, base, true); else this.open(); } }
    del(sym, base) { const k = sym + '|' + base, n = this.want.get(k) || 0; if (n > 1) { this.want.set(k, n - 1); return; } this.want.delete(k); if (this.ready) this.send(sym, base, false); if (!this.want.size) this.close(); }
    send(sym, base, on) { try { this.w.send(JSON.stringify(MB.liveSub(sym, base, on))); } catch { /* reconnexion en cours */ } }
    open() {
      if (this.w || !this.want.size) return; clearTimeout(this.tm); let w; try { w = this.w = new LV.net.WS(SRC[this.src].ws); } catch { this.w = null; this.later(); return; }
      w.onopen = () => { this.ready = true; this.tries = 0; this.at = Date.now(); for (const k of this.want.keys()) this.send(...k.split('|'), true); if (this.again) for (const f of LV.F.values()) if (f.src === this.src) f.refresh(); this.again = true; ui(); };
      w.onmessage = (e) => { this.at = Date.now(); let L; try { L = MB.liveMsg(this.src, JSON.parse(e.data)); } catch { return; } for (const m of L) for (const f of LV.F.values()) if (f.sym === m.sym && f.base === m.base && f.ok) f.put(m.bar); };
      w.onclose = () => { if (this.w !== w) return; this.w = null; this.ready = false; this.later(); ui(); }; w.onerror = () => { };
    }
    later() { if (!this.want.size) return; this.again = true; clearTimeout(this.tm); this.tm = setTimeout(() => this.open(), Math.min(30000, 1000 * 2 ** this.tries++)); }
    close() { clearTimeout(this.tm); const w = this.w; this.w = null; this.ready = false; try { w?.close(); } catch { /* déjà fermé */ } }
  }
  const sock = (src) => socks[src] ??= new Sock(src);
  const get = async (sym, base, end, n) => { const q = MB.liveAsk(sym, base, end, n); if (!q) return []; const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); try { const r = await LV.net.fetch(q[0], { cache: 'no-store', referrerPolicy: 'no-referrer', signal: c.signal, ...q[1] }); if (r.status === 451 || r.status === 403) throw Object.assign(new Error(`${nameOf(sym)} ne répond pas dans ton pays.`), { stop: true }); if (!r.ok) throw new Error(`${nameOf(sym)} ne répond pas (${r.status}).`); return MB.liveRead(sym, await r.json()); } catch (e) { throw e.name === 'AbortError' || e instanceof TypeError ? new Error(`Impossible de joindre ${nameOf(sym)}. Vérifie ta connexion.`) : e; } finally { clearTimeout(t); } };

  // ---- un flux : bougies d'un marché et d'un timeframe, partagé entre ceux qui l'écoutent
  class Flux {
    constructor(sym, tf) { this.sym = sym; this.tf = tf; this.src = Q[sym].src; this.base = MB.liveBase(sym, tf); this.dec = Q[sym].dec; this.S = new MB.Serie(tf, this.base); this.who = new Set(); this.ok = false; this.full = this.src === 'kr' || this.src === 'hl'; }
    start() { return this.p ||= get(this.sym, this.base).then((L) => { if (!L.length) throw new Error(`${nameOf(this.sym)} n’a rien envoyé.`); this.S.merge(L); this.ok = true; this.at = Date.now(); this.D = this.S.view(); if (this.who.size) sock(this.src).add(this.sym, this.base); this.sub = this.who.size > 0; return this; }).catch((e) => { LV.F.delete(this.sym + '|' + this.tf); throw e; }); }
    put(b) { const r = this.S.put(b); if (!r) return; this.at = Date.now(); if (r === 'gap' && Date.now() - (this.asked || 0) > 60000) this.refresh(); this.tell(r === 'new' || r === 'gap' ? 'new' : 'tick'); }
    tell(k) { if (k === 'new' || !this.kind) this.kind = this.kind === 'new' ? 'new' : k; if (this.t) return; this.t = setTimeout(() => { this.t = 0; const q = this.kind; this.kind = null; this.D = this.S.view(); for (const f of [...this.who]) f(this, q); }, Math.max(0, 180 - (Date.now() - (this.told || 0)))); this.told = Date.now(); }
    async refresh() { if (this.busy || !this.ok) return; this.busy = true; this.asked = Date.now(); try { const z = this.S.last?.[0], miss = z == null ? 100 : Math.ceil((now() - z) / this.S.w) + 5; const r = this.S.merge(await get(this.sym, this.base, null, Math.max(60, Math.min(SRC[this.src].page, miss)))); this.at = Date.now(); if (r) this.tell(r === 'new' ? 'new' : 'tick'); } catch { /* on réessaiera */ } finally { this.busy = false; } }
    async older() { if (this.full || this.busy || !this.ok || this.S.n > 24000) return false; this.busy = true; try { const n = this.S.front(await get(this.sym, this.base, this.S.a[0][0])); if (!n) { this.full = true; return false; } this.D = this.S.view(); for (const f of [...this.who]) f(this, 'more'); return true; } catch { return false; } finally { this.busy = false; } }
    join(f) { this.who.add(f); if (this.ok && !this.sub) { this.sub = true; sock(this.src).add(this.sym, this.base); } }
    leave(f) { if (!this.who.delete(f) || this.who.size) return; if (this.sub) sock(this.src).del(this.sym, this.base); this.sub = false; clearTimeout(this.t); LV.F.delete(this.sym + '|' + this.tf); }
  }
  const flux = LV.flux = (sym, tf, f) => { if (!Q[sym]) return Promise.reject(new Error(NO(sym))); const k = sym + '|' + tf; let q = LV.F.get(k); if (!q) LV.F.set(k, q = new Flux(sym, tf)); q.join(f); return q.start(); };

  // ---- chart principal. app.js appelle LV.open à la place de nos fichiers quand le live est allumé
  let no = 0, seen = null, err = null; const only = (f) => { for (const q of [...LV.F.values()]) if (q !== f) q.leave(tick); };
  LV.open = async (sym, tf) => { // la dernière demande gagne : si on change vite de marché, les autres flux sont fermés
    const n = ++no; LV.main = null; err = null; ui(); let f; try { f = await flux(sym, tf, tick); } catch (e) { if (n === no) { only(null); err = e; ui(e.message); } throw e; } if (n !== no || !LV.on) return null; LV.main = f; only(f); seen = MB.liveSpan(f.D).q; if (f.S.n < 2500) f.older(); LV.at = Date.now(); chart.cut = now(); others(); ui(); return f;
  };
  const grow = (c, d) => { const n = c.d?.t.length || 0, near = c.right >= n - 1; c.cut = now(); c.view(d); const k = c.d.t.length - n; if (k > 0 && near) { c.right += k; c.draw(); } }; // le chart avance avec les nouvelles bougies, sauf si on regarde le passé
  function tick(f, k) {
    if (!LV.on || X.on || f !== LV.main) return; LV.at = Date.now(); App.bars = f.D; const d = f.D; if (k === 'more') { chart.cut = now(); chart.set(d, tfMin(S.tf), f.dec, true); } else grow(chart, d);
    if (!chart.cross) App.legend(chart.d.t.length - 1, chart.d); const z = MB.liveSpan(d, seen); seen = z.q; if (!z.same) App.alerts?.(z.lo, z.hi, now()); if (k === 'new') App.ixAlerts?.(); App.ind?.sync(); App.panel?.('t');
  }
  LV.older = () => { LV.main?.older(); };
  LV.pineT = () => { const s = Math.max(5, Math.min(60, LV.ms / 100)); return Math.floor((LV.main?.at || Date.now()) / 1000 / s) * s / 60; }; // les codes Pine sont recalculés toutes les 5 secondes, moins souvent s'ils sont lourds

  // ---- allumer, éteindre
  const bye = () => { no++; LV.main = null; err = null; for (const q of G.L) if (q.lv) { q.lv.leave(q.lvf); q.lv = null; q.key = null; } for (const f of [...LV.F.values()]) for (const w of [...f.who]) if (!w.al) f.leave(w); watch = null; /* les alertes gardent leur flux : elles marchent aussi quand le chart n'est pas en live */ LV.days = {}; for (const s in sn) delete sn[s]; };
  const mode = (on) => { LV.on = chart.cd = on; MB.ix.utc = on; /* VWAP, plus haut d'hier… : la journée de ces sources commence à minuit UTC, comme dans TradingView */ D.wk = on ? 'wl' : 'wa'; D.wo = on ? 'wlo' : 'woff'; App.app.toggleAttribute('data-live', on); App.ind?.stop(); };
  LV.start = (quiet) => { if (LV.on) return; if (X.on) { toast('Quitte d’abord le backtest manuel.'); return; } S.live = true; saveSet(); mode(true); chart.setTrades([]); chart.setOverlay(null); App.legendTrade(null); if (!quiet && App.app.dataset.page !== 'chart') App.page('chart'); App.loadBars(); others(); ui(); App.pbar?.(); if (!quiet) toast(Q[S.sym] ? `Prix live de ${nameOf(S.sym)}. Dans TradingView, ouvre ${Q[S.sym].tv} pour voir le même prix.` : NO(S.sym), 8000); };
  LV.stop = (quiet) => { if (!LV.on) return; S.live = false; saveSet(); bye(); mode(false); others(); chart.cut = null; App.loadBars(); ui(); App.panel?.('s'); if (!quiet) toast('Live arrêté. Tu revois les bougies du backtest (Exness).'); };
  A.lvT = () => { if (LV.on) { closePop(); openPop('live'); } else { closePop(); LV.start(); } }; A.lvOff = () => { closePop(); LV.stop(); };

  // ---- les autres charts de l'écran, la comparaison, la liste des marchés
  LV.cell = async (q, { sym, tf }) => { // un chart de la grille
    const n = q.n = (q.n || 0) + 1; if (q.lv) { q.lv.leave(q.lvf); q.lv = null; } q.c.setTheme(App.theme()); q.c.tz = S.tz; q.c.hideDate = false; q.c.setView({ ...chart.v, plus: false }); q.c.d = null; q.c.msg = 'Connexion…'; q.c.draw(); q.sym = sym; q.tf = tf; const fn = (f, k) => { if (!LV.on || q.lv !== f || !G.L.includes(q)) { f.leave(fn); return; } q.F = f.D; if (k === 'more') { q.c.cut = now(); q.c.set(f.D, tfMin(tf), f.dec, true); } else grow(q.c, f.D); };
    let f; try { f = await flux(sym, tf, fn); } catch (e) { if (n === q.n) { q.c.msg = e.message; q.c.draw(); } return; } if (n !== q.n || q.i < 0 || !LV.on) { f.leave(fn); return; } Object.assign(q, { lv: f, lvf: fn, key: 'live' + sym + tf, F: f.D, from: -Infinity, to: Infinity }); q.v.old = null; q.v.F = null; q.c.cut = now(); q.c.wait = false; q.c.set(f.D, tfMin(tf), f.dec); G.draws(); if (tf === S.tf) { q.c.bw = chart.bw; q.c.end(); }
  };
  const cmpNo = (f) => f.tf !== S.tf || !S.cv?.cmp?.includes(f.sym), cmpF = (f) => { if (cmpNo(f)) f.leave(cmpF); else App.cmpLive?.(f.sym, f.D); }; LV.hist = async (sym) => { for (const q of [...LV.F.values()]) if (q.who.has(cmpF) && cmpNo(q)) q.leave(cmpF); return (await flux(sym, S.tf, cmpF)).D; };
  LV.days = {}; let watch = null; const sn = {}, dayF = (f) => { const z = MB.liveSpan(f.D, sn[f.sym]); LV.days[f.sym] = f.D; sn[f.sym] = z.q; if (!z.same && !(LV.on && f.sym === S.sym)) crossed(f.sym, z.lo, z.hi); App.panel?.('t'); };
  LV.watch = (list) => { const L = (list || Object.keys(Q)).filter((s) => !(watch ||= new Set()).has(s)); for (const s of L) { watch.add(s); flux(s, 'D', dayF).then((f) => dayF(f), () => { watch?.delete(s); }); } }; // une bougie par jour pour chaque marché : prix et variation
  // alertes de prix posées sur un marché qui n'est pas à l'écran
  const farAl = (s) => (Store.c.draws[s]?.L || []).filter((q) => q.k === 'al' && q.live && q.off == null && !q.hide), others = LV.others = () => { const L = Object.keys(Q).filter((s) => !(LV.on && s === S.sym) && farAl(s).length); if (L.length) LV.watch(L); };
  function crossed(sym, lo, hi) { const H = farAl(sym).filter((q) => q.p[0][1] >= lo && q.p[0][1] <= hi); if (!H.length) return; if (D.sym === sym) { for (const q of D.items) if (H.some((h) => h.id === q.id)) q.off = now(); D.on.change(D.items); LV.say(`${sym} a touché ${H.map((q) => q.p[0][1].toFixed(Q[sym].dec).replace('.', ',')).join(', ')}.`, { sym }); return; } const L = JSON.parse(JSON.stringify(Store.c.draws[sym].L)); for (const q of L) if (H.some((h) => h.id === q.id)) q.off = now(); Store.set('draws', sym, { L }); LV.say(`${sym} a touché ${H.map((q) => q.p[0][1].toFixed(Q[sym].dec).replace('.', ',')).join(', ')}.`, { sym }); } // LV.say : dans alertes.js
  LV.ask = () => { try { if (self.Notification?.permission === 'default') Notification.requestPermission(); } catch { /* pas possible ici */ } }; // demandé seulement quand on pose une alerte live

  // ---- bouton dans le coin du chart, fenêtre, compte à rebours de la bougie
  const b = document.createElement('button'); b.type = 'button'; b.id = 'lvp'; b.className = 'nrm'; b.dataset.act = 'lvT'; $('main').append(b);
  const state = LV.state = () => !LV.on ? 'off' : !Q[S.sym] ? 'no' : LV.main && socks[LV.main.src]?.ready ? 'ok' : LV.main ? 'cut' : 'wait'; let bad = '';
  function ui(err) { bad = err || (LV.main ? '' : bad); const s = state(); b.dataset.s = s; b.innerHTML = '<i></i>Live'; b.title = s === 'off' ? 'Voir le prix live' : s === 'ok' ? `Live, ${nameOf(S.sym)}` : 'Live : connexion…'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', LV.on); if (document.querySelector('.pop')?.dataset.k === 'live') { const e = $('lvS'); if (e) e.textContent = says(); } }
  const says = () => ({ ok: `Connecté à ${Q[S.sym] ? nameOf(S.sym) : ''}`, cut: 'Connexion coupée, je réessaie…', wait: bad || 'Connexion…', no: NO(S.sym), off: 'Éteint' })[state()];
  POPS.live = () => ['Prix live', `<div class="lv1"><b>${S.sym}</b><strong id="lvP">${LV.main ? chart.fmt(LV.main.D.c.at(-1)) : '–'}</strong><span id="lvS">${esc(says())}</span></div>${Q[S.sym] ? `<h3>Dans TradingView, ouvre</h3><div class="lv2"><code>${Q[S.sym].tv}</code><button type="button" class="b line" data-act="lvC" data-k="${S.sym}">Copier</button></div><p class="note">C’est la même source : les bougies sont les mêmes. Un autre symbole (OANDA, Capital.com…) a un prix un peu différent.</p>` : ''}<details class="par"><summary>Les autres marchés</summary>${Object.entries(Q).filter(([k]) => k !== S.sym).map(([k, q]) => `<div class="lv2"><span>${k}</span><code>${q.tv}</code><button type="button" class="b line" data-act="lvC" data-k="${k}">Copier</button></div>`).join('')}<p class="note">GBPJPY : pas de source gratuite fiable pour l’instant.</p></details><p class="note">Le prix peut être différent de celui de ton broker : regarde toujours son prix avant de trader. Le Gold et les indices viennent de contrats qui bougent aussi le week-end. Le backtest, lui, garde les bougies d’Exness.</p><div class="kinds"><button type="button" data-act="lvAl">Alertes</button><button type="button" data-act="lvOff">Arrêter le live</button></div>`];
  A.lvC = async (e) => { const s = Q[e.dataset.k].tv; try { await navigator.clipboard.writeText(s); toast('Copié : ' + s); } catch { toast('Le nom à chercher : ' + s, 8000); } }; A.lvAl = () => { closePop(); if (phone()) A.pnO({ dataset: { k: 'al' } }); else if (S.pn !== 'al') A.pnT({ dataset: { k: 'al' } }); };
  chart.layers.push({ over() { }, axis(c, pw, main) { if (!LV.on || !LV.main || X.on) return; const d = chart.raw || chart.d, y = chart.Y(chart.lastC), w = tfMin(S.tf); if (!d?.t.length || w > 1440 || !(y > 0 && y < main - 30)) return; const s = Math.max(0, Math.round((MB.barStart('BTCUSD', S.tf, now()) + w) * 60 - Date.now() / 1000)), p = (x) => String(x).padStart(2, '0'); chart.tag(c, pw, y + 20, s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`, '#33405c'); } });
  const any = () => LV.F.size > 0; setInterval(() => { if (!any()) return; for (const s of Object.values(socks)) if (s.ready && s.src === 'hl' && Date.now() - s.at > 40000) { try { s.w.send('{"method":"ping"}'); } catch { /* reconnexion */ } } if (!LV.on || document.hidden) return; if (App.app.dataset.page === 'chart' && LV.main && !chart.raf) chart.draw(); const e = $('lvP'); if (e && LV.main) e.textContent = chart.fmt(LV.main.D.c.at(-1)); }, 1000);
  setInterval(() => { if (LV.on && !LV.main && err && !err.stop && Q[S.sym] && !X.on) App.loadBars(); }, 30000); // la source n'a pas répondu : on réessaie
  setInterval(() => { if (!any() || slept) return; for (const f of LV.F.values()) if (f.ok && Date.now() - f.at > 45000) { f.at = Date.now(); f.refresh(); } for (const s of Object.values(socks)) if (s.ready && Date.now() - s.at > 100000) { s.close(); s.again = true; s.open(); } }, 15000); // silence trop long : on redemande, puis on se reconnecte

  // écran éteint ou autre onglet : on coupe après 3 minutes s'il n'y a pas d'alerte, et on rattrape au retour
  let off = 0, slept = false; const alarms = () => App.cal?.busy() || D.items.some((q) => (q.k === 'al' && q.live && q.off == null) || (q.wl && q.wlo == null)) || (S.lal || []).some((q) => q.off == null) || Object.keys(Q).some((s) => s !== S.sym && farAl(s).length);
  document.addEventListener('visibilitychange', () => { clearTimeout(off); if (!any()) return; if (document.hidden) { off = setTimeout(() => { if (alarms()) return; slept = true; for (const s of Object.values(socks)) s.close(); }, 180000); return; } for (const s of Object.values(socks)) if (slept || !s.ready) { s.again = true; s.tries = 0; s.open(); } if (!slept) for (const f of LV.F.values()) if (Date.now() - f.at > 10000) f.refresh(); slept = false; ui(); });
  addEventListener('online', () => { if (any()) for (const s of Object.values(socks)) { s.close(); s.again = true; s.tries = 0; s.open(); } });
  Store.on.push((c) => { if (c === 'draws' || c === '*') others(); }); ui(); App.soon(() => { if (S.live) LV.start(true); else others(); });
}
