// Indicateurs pendant le backtest manuel : les codes de l'utilisateur, avec leurs zones et leurs lignes seulement. Pas de signal, pas d'entrée, pas de SL ni de TP.
// Le code tourne à chaque nouvelle bougie avec le passé seulement, comme si on était à cette date.
{
  const MB = self.MB, App = self.App, { S, $, POPS, esc, TFN, phone, toast, rpc, chart, info, openPop, closePop } = App, Store = MB.Store, A = App.acts, X = App.ind = { k: '', T: null, busy: false }, MAX = 3;
  S.ind = { ids: [], z: true, l: true, t: true, o: false, b: false, ...S.ind };
  const DAYS = { 1: 4, 3: 10, 5: 17, 15: 45, 30: 90, 60: 150, 240: 500, D: 900 }, SHOW = [['z', 'Zones et lignes'], ['l', 'Courbes (EMA, VWAP…)'], ['t', 'Textes'], ['o', 'Anciens textes aussi'], ['b', 'Fond coloré']];
  const ids = () => S.ind.ids.filter((i) => Store.c.codes[i]), name = (i) => Store.c.codes[i]?.name || 'Sans nom', memo = new Map(), bad = new Map();
  const key = (i, T) => [i, Store.c.codes[i]?.src.length, JSON.stringify(Store.c.codes[i]?.vals || 0), S.sym, S.tf, T].join('|'), where = () => S.sym + S.tf;
  // heure de la dernière bougie fermée : entre deux bougies, rien ne change
  const last = () => { const t = chart.d?.t, w = App.tfMin(S.tf), T = App.replay.T; if (!t?.length) return null; return S.tf === 'D' || t[t.length - 1] + w > T ? t[t.length - 1] : t[t.length - 1] + w; };
  function put(L) { // réunit les dessins et les montre
    if (!L?.length) { X.T = null; chart.setOverlay(null); return; } const o = { lines: [], shapes: [], bg: [], h: [], boxes: [], labels: [], segs: [], table: null, live: true }, v = S.ind;
    for (const d of L) { if (v.l) { for (const l of d.lines) o.lines.push({ title: l.title, style: l.style, w: l.w, c: l.c, pane: l.pane, seg: [{ t: l.t, v: l.v, cs: l.cs, i0: 0 }] }); o.h.push(...d.h); o.shapes.push(...d.shapes); } if (v.z) { o.boxes.push(...d.boxes.map((b) => v.t ? b : [...b.slice(0, 7), '', b[8]])); o.segs.push(...d.segs); } if (v.t) o.labels.push(...(v.o ? d.labels : MB.lastTexts(d.labels, d.boxes))); if (v.b) o.bg.push(...d.bg); }
    chart.show = { lines: true, zones: true, trades: true }; chart.setOverlay(o);
  }
  const have = (T) => ids().filter((i) => memo.has(key(i, T))).map((i) => memo.get(key(i, T)));
  X.apply = () => { if (!App.replay.on) return; const T = last(); if (X.k === where() && X.T != null && X.T <= T) { const L = have(X.T); if (L.length) return put(L); } put(null); X.sync(); };
  X.sync = () => { // appelé à chaque pas du replay
    if (!App.replay.on) return; const T = last(); if (T == null) return; if (X.k !== where() || (X.T != null && X.T > T)) { put(null); X.k = where(); } // retour en arrière : on enlève tout de suite ce qui vient du futur
    chip(); if (!ids().length) { if (chart.ov) put(null); return; } if (X.T === T) return; if (have(T).length === ids().filter((i) => !bad.has(key(i, 0))).length) { X.T = T; put(have(T)); return; } if (!X.busy) work();
  };
  async function work() {
    X.busy = true; chip();
    try {
      for (;;) {
        const T = last(), w = where(), L = ids(); if (!App.replay.on || T == null || !L.length) break; const { sym, tf } = S, m = info(sym);
        for (const i of L) {
          const k = key(i, T); if (memo.has(k) || bad.has(key(i, 0))) continue; const c = Store.c.codes[i];
          try { const r = await rpc(App.NW - 1, { op: 'ind', code: MB.setParams(c.src, c.vals || {}), sym, tf, years: m.years, T, warm: Math.max(m.first ?? m.from, T - DAYS[tf] * (phone() ? 1 : 1.6) * 1440) }); memo.set(k, r.d); if (memo.size > 90) memo.delete(memo.keys().next().value); const d = r.d; if (!(d.boxes.length + d.segs.length + d.labels.length + d.lines.length + d.shapes.length + d.bg.length) && !X['e' + i + w]) { X['e' + i + w] = 1; toast(`« ${name(i)} » ne dessine aucune zone sur ${sym} en ${TFN[tf]}. Essaie un autre timeframe.`, 6000); } }
          catch (e) { bad.set(key(i, 0), 1); const s = App.explain(e); toast(`« ${name(i)} » ne marche pas ici. ${s ? s.split('\n')[0] : ''}`, 8000); }
        }
        if (!App.replay.on || where() !== w) continue; const now = last(); if (T <= now) { X.T = T; put(have(T)); } if (T === now && String(ids()) === String(L)) break;
      }
    } finally { X.busy = false; chip(); }
  }
  X.stop = () => { X.T = null; X.k = ''; chip(); };
  const chip = () => { const L = ids(), e = $('indN'); e.hidden = !App.replay.on || !L.length; e.classList.toggle('run', X.busy); e.textContent = L.map(name).join(', '); };

  // ---- choisir et ajouter
  const row = (act, k, n, on, s = '') => `<button type="button" class="li" role="checkbox" data-act="${act}" data-k="${esc(k)}" aria-checked="${on}"><span>${esc(n)}${s ? ` <small>${s}</small>` : ''}</span><span class="ck"></span></button>`;
  const html = () => { const L = Object.entries(Store.c.codes).sort((a, b) => S.ind.ids.includes(b[0]) - S.ind.ids.includes(a[0]) || (b[1].at || 0) - (a[1].at || 0)); return `<p class="note">Le chart montre seulement leurs zones et leurs lignes. Pas de BUY, SELL, entrée, SL ou TP : c’est toi qui prends les trades.</p>${L.map(([k, c]) => row('inPick', k, c.name || 'Sans nom', S.ind.ids.includes(k))).join('') || '<p>Tu n’as pas encore de code enregistré.</p>'}<button type="button" class="b line" data-act="inNew"><i class="i plus"></i>Ajouter un indicateur</button>${ids().length ? `<h3>Ce que je veux voir</h3>${SHOW.map(([k, n]) => row('inShow', k, n, !!S.ind[k])).join('')}` : ''}`; };
  const old = POPS.ind; POPS.inds = () => ['Mes indicateurs', html()];
  POPS.ind = () => App.replay.on ? ['Affichage', `<h3>Mes indicateurs</h3>${html()}<h3>Sur le chart</h3>${[['kz', 'Killzones ICT'], ['news', 'Heure des news (FOMC, NFP, CPI)']].map(([k, n]) => `<button type="button" class="li" role="checkbox" data-show="${k}" aria-checked="${!!S[k]}">${n}<span class="ck"></span></button>`).join('')}<button type="button" class="li" role="checkbox" data-act="two" aria-checked="${!!S.two}">2 charts sur l’écran<span class="ck"></span></button>`] : old();
  POPS.inNew = () => ['Ajouter un indicateur', `<p class="note">Colle le code Pine de ton indicateur (version 5 ou 6). Il reste enregistré dans ton compte.</p><label for="inN">Nom</label><input type="text" id="inN" maxlength="60" autocomplete="off" placeholder="Ex. Zones 4H"><label for="inS">Code Pine</label><textarea id="inS" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" placeholder="//@version=5"></textarea><button type="button" class="b blue big" data-act="inAdd">Ajouter</button>`];
  const changed = () => { App.saveSet(); X.T = null; X.sync(); if (X.k === where()) { const L = have(last()); if (L.length === ids().length) { X.T = last(); put(L); } } App.rePop(); };
  A.inOpen = () => { closePop(); openPop('inds'); }; A.inNew = () => { closePop(); openPop('inNew'); };
  A.inPick = (b) => { const k = b.dataset.k, L = ids(), i = L.indexOf(k); if (i >= 0) L.splice(i, 1); else if (L.length >= MAX) { toast(`${MAX} indicateurs au maximum : enlève-en un d’abord.`); return; } else { L.push(k); for (const q of bad.keys()) if (q.startsWith(k + '|')) bad.delete(q); } S.ind = { ...S.ind, ids: L }; changed(); };
  A.inShow = (b) => { S.ind = { ...S.ind, [b.dataset.k]: !S.ind[b.dataset.k] }; App.saveSet(); if (App.replay.on && X.T != null) put(have(X.T)); App.rePop(); };
  A.inAdd = () => {
    const src = $('inS').value, n = $('inN').value.trim() || /\b(?:indicator|strategy|study)\s*\(\s*(?:title\s*=\s*)?["']([^"'\n]+)/.exec(src)?.[1] || 'Indicateur'; if (!src.trim()) { toast('Colle d’abord ton code Pine.'); return; } if (/\/\/@version=[1-4]\b/.test(src)) { toast('Ce code est en ancienne version. Il faut la version 5 ou 6.', 6000); return; }
    const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); Store.set('codes', id, { name: n.slice(0, 60), src, sym: S.sym, tf: S.tf, per: '0', sp: null, com: 0, cfg: null, vals: null, ind: 1 }); if (ids().length < MAX) S.ind = { ...S.ind, ids: [...ids(), id] }; App.saveSet(); closePop(); openPop('inds'); X.T = null; X.sync(); toast(`« ${n.slice(0, 60)} » est ajouté.`);
  };
}
