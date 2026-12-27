// Boutons des outils de dessin, plein écran, et partage des gestes entre replay et dessins.
{
  const MB = self.MB, App = self.App, { S, $, esc, chart, POPS, openPop, closePop, toast, phone } = App, Store = MB.Store, X = App.replay, A = App.acts;
  const D = App.draw = new MB.Draw(chart, {
    change: (L) => { clearTimeout(D.t); const sym = D.sym; D.t = setTimeout(() => { if (L.length || Store.c.draws[sym]) Store.set('draws', sym, { L }); }, 700); },
    select: (it) => bar(it), text: (it) => ask(it),
    tool: (k) => { App.toolbar?.(); $('hint').hidden = !k; if (k) { const n = MB.TOOLS[k][1]; $('hint').innerHTML = `<span>${esc(MB.TOOLS[k][0])} : ${n === 2 ? 'touche 2 points, ou glisse' : n === 1 ? 'touche le chart' : 'dessine en glissant'}</span><button type="button" class="b line" data-act="dCancel">Annuler</button>`; } }
  });
  D.kz = !!S.kz; D.news = !!S.news; D.magnet = !!S.magnet; const COL = ['#4c8dff', '#8b7cf0', '#d28e05', '#089981', '#f23645', '#8b96ab'];
  App.loadDraws = () => { D.set(JSON.parse(JSON.stringify(Store.c.draws[S.sym]?.L || [])), S.sym); };
  let had = null; const was = App.barsReady; App.barsReady = () => { was?.(); if (had !== S.sym) { had = S.sym; App.loadDraws(); } };
  Store.on.push((c, id) => { if (c === 'draws' && id === '*' && !D.drag && !D.tmp) { const a = JSON.stringify(Store.c.draws[S.sym]?.L || []); if (a !== JSON.stringify(D.items)) App.loadDraws(); } if (c === '*' && had) App.loadDraws(); });
  function bar(it) {
    const el = $('dsel'); el.hidden = !it; if (!it) return;
    el.innerHTML = COL.map((c) => `<button type="button" data-act="dCol" data-c="${c}" aria-label="Couleur" aria-pressed="${c === it.c}" style="background:${c}"></button>`).join('') + (['text', 'rect', 'fvg', 'ob', 'liq'].includes(it.k) ? '<button type="button" class="b line" data-act="dText">Texte</button>' : '') + (X.on && (it.k === 'long' || it.k === 'short') ? '<button type="button" class="b blue" data-act="dOrd">Passer l’ordre</button>' : '') + '<button type="button" class="b line ic" data-act="dDel" aria-label="Supprimer ce dessin"><i class="i bin"></i></button>';
  }
  App.unselect = () => { D.pick(null); D.sel = null; bar(null); };
  function ask(it) { D.sel = it.id; bar(it); const el = $('dsel'); el.innerHTML = `<input type="text" id="dTx" maxlength="40" aria-label="Texte" placeholder="Écris ton texte" value="${esc(it.tx || '')}"><button type="button" class="b blue" data-act="dOk">OK</button>`; $('dTx').focus(); }
  A.dCol = (b) => { const it = D.item(); if (it) { D.remember(); it.c = b.dataset.c; D.done(); } }; A.dText = () => { const it = D.item(); if (it) ask(it); }; A.dDel = () => D.sel && D.remove(D.sel);
  A.dOk = () => { const it = D.item(), v = $('dTx')?.value.trim(); if (!it) return; if (it.k === 'text' && !v) { D.remove(it.id); return; } it.tx = v || undefined; D.done(); };
  A.dOrd = () => { const it = D.item(); if (it) App.posOrder(it); };
  A.dCancel = () => D.pick(null); A.dUndo = () => { if (!D.undo()) toast('Rien à annuler.'); }; A.dHide = (b) => { D.hidden = !D.hidden; D.sel = null; bar(null); b.setAttribute('aria-checked', D.hidden); chart.draw(); };
  A.dMag = (b) => { S.magnet = D.magnet = !D.magnet; App.saveSet(); b.setAttribute('aria-checked', D.magnet); }; A.dKz = (b) => { A.kz(); b.setAttribute('aria-checked', D.kz); };
  A.news = () => { S.news = D.news = !D.news; App.saveSet(); if (D.news && App.tfMin(S.tf) > 240) toast('Les news se voient jusqu’à 4h.'); chart.draw(); }; A.dNews = (b) => { A.news(); b.setAttribute('aria-checked', D.news); };
  A.kz = () => { S.kz = D.kz = !D.kz; App.saveSet(); if (D.kz && App.tfMin(S.tf) > 60) toast('Les killzones se voient jusqu’à 1h.'); chart.draw(); };
  A.dClear = (b) => { if (!D.items.length) { toast('Aucun dessin sur ' + S.sym + '.'); return; } if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Toucher encore pour tout effacer'; return; } D.clear(); closePop(); };
  A.dTool = (b) => { closePop(); D.hidden = false; D.pick(b.dataset.k); };
  const ic = (d) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`, ck = (act, n, on) => `<button type="button" class="li" role="checkbox" data-act="${act}" aria-checked="${!!on}">${n}<span class="ck"></span></button>`;
  POPS.tools = () => ['Outils', MB.TOOLSETS.map(([n, L]) => `<h3>${n}</h3><div class="tools">${L.map((k) => `<button type="button" data-act="dTool" data-k="${k}">${ic(MB.TOOLS[k][3])}<span>${esc(MB.TOOLS[k][0])}</span></button>`).join('')}</div>`).join('') + ck('dKz', 'Killzones (Asie, Londres, New York)', D.kz) + ck('dNews', 'Heure des news', D.news) + ck('dMag', 'Aimant sur les bougies', D.magnet) + ck('dHide', 'Masquer mes dessins', D.hidden) + `<div class="kinds"><button type="button" data-act="dUndo">Annuler</button><button type="button" data-act="dClear">Tout effacer</button></div>`];
  // barre d'outils à gauche du chart (PC), comme sur TradingView ; une flèche la cache
  App.toolbar = () => { const el = $('tbar'), on = S.tbar !== false; $('app').toggleAttribute('data-tb', on); el.innerHTML = (on ? MB.TOOLSETS.map(([, L]) => L.map((k) => `<button type="button" data-act="dTool" data-k="${k}" aria-pressed="${D.tool === k}" aria-label="${esc(MB.TOOLS[k][0])}" title="${esc(MB.TOOLS[k][0])}">${ic(MB.TOOLS[k][3])}</button>`).join('')).join('<s></s>') + `<s></s><button type="button" data-act="dUndo" aria-label="Annuler le dernier dessin" title="Annuler (Ctrl + Z)"><i class="i und"></i></button><button type="button" data-act="dMag" aria-checked="${D.magnet}" role="checkbox" aria-label="Aimant" title="Aimant sur les bougies"><i class="i mag"></i></button><button type="button" data-act="dHide" role="checkbox" aria-checked="${D.hidden}" aria-label="Masquer mes dessins" title="Masquer mes dessins"><i class="i eye"></i></button>` : '') + `<button type="button" class="tbx" data-act="tbar" aria-label="${on ? 'Cacher les outils' : 'Montrer les outils'}" title="${on ? 'Cacher les outils' : 'Montrer les outils'}"><i class="i ${on ? 'lt' : 'rt'}"></i></button>`; };
  A.tbar = () => { S.tbar = S.tbar === false; App.saveSet(); App.toolbar(); }; App.toolbar();
  // ---- gestes : dessin en cours d'abord, puis lignes d'ordre, puis dessins existants
  let who = null;
  App.down = (x, y, e) => { if (X.pick) return false; if (!D.tool && X.down(x, y, e)) { who = X; return true; } if (D.down(x, y, e)) { who = D; return true; } return false; };
  App.move = (x, y, e) => who?.move(x, y, e); App.up = (x, y, c) => { const w = who; who = null; w?.up(x, y, c); }; App.hover = (x, y) => D.tool ? D.hover(x, y) : X.hover(x, y) || D.hover(x, y); App.tap = (x, y) => X.tap(x, y);
  App.escape = () => { if (X.pick) { X.pick = false; $('toast').hidden = true; return true; } if (D.tool || D.tmp) { D.pick(null); return true; } if (D.sel) { D.sel = null; bar(null); chart.draw(); return true; } if (App.app.classList.contains('full')) { A.full(); return true; } return false; };
  App.back = () => { if (document.querySelector('.pop')) { closePop(); return true; } if (App.escape()) return true; if (App.app.dataset.page === 'chart' && phone() && App.resOn()) { App.openRes(false); return true; } if (App.app.dataset.page !== 'home') { App.page('home'); return true; } return false; }; // bouton retour du téléphone
  const key = App.key; App.key = (e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && D.sel && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { D.remove(D.sel); return; } if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !/INPUT|TEXTAREA/.test(e.target.tagName)) { D.undo(); return; } if (e.key === 'Enter' && e.target.id === 'dTx') { A.dOk(); return; } key?.(e); };
  // téléphone couché : le chart prend tout l'écran tout seul, et revient quand on le redresse
  const land = matchMedia('(orientation:landscape) and (max-height:500px)'); let auto = false;
  App.turn = () => { if (App.typing()) return; const on = App.app.classList.contains('full'), want = land.matches && App.app.dataset.page === 'chart'; if (want && !on) { auto = true; App.app.classList.add('full'); $('unfull').hidden = false; closePop(); self.MezAndroid?.full(true); } else if (!want && on && auto) { auto = false; App.app.classList.remove('full'); $('unfull').hidden = true; self.MezAndroid?.full(false); } };
  land.addEventListener('change', App.turn);
  POPS.more = () => ['Plus', [['ind', 'Affichage'], ['theme', 'Thème du chart'], ['date', 'Aller à une date'], ...(App.replay.on ? [['rmenu', 'Menu du replay']] : [['set', 'Réglages']])].map(([k, n]) => `<button type="button" class="li" data-pop="${k}">${n}</button>`).join('') + '<button type="button" class="li" data-act="full">Quitter le plein écran</button>'];
  A.full = () => { auto = false; closePop(); const on = App.app.classList.toggle('full'); $('unfull').hidden = !on; if (self.MezAndroid) self.MezAndroid.full(on); else if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && App.app.classList.contains('full')) A.full(); });
}
