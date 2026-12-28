// Codes Pine de l'utilisateur posés sur le chart comme des indicateurs : nom, œil, réglages, corbeille. Hors replay, tout le dessin du code.
// Pendant le backtest manuel : zones et lignes seulement. Pas de signal, pas d'entrée, pas de SL ni de TP, et le code tourne avec le passé seulement, comme si on était à cette date.
{
  const MB = self.MB, App = self.App, { S, $, POPS, esc, TFN, phone, toast, rpc, chart, info, openPop, closePop } = App, Store = MB.Store, A = App.acts, X = App.ind = { k: '', T: null, busy: false }, MAX = 5;
  S.ind = { ids: [], z: true, l: true, t: true, s: true, o: false, b: false, off: [], vals: {}, sh: {}, ...S.ind };
  const DAYS = { 1: 4, 2: 7, 3: 10, 5: 17, 10: 30, 15: 45, 30: 90, 45: 120, 60: 150, 120: 300, 180: 400, 240: 500, D: 900, W: 2600, M: 2600 }, SHOW = [['z', 'Zones et lignes'], ['l', 'Courbes (EMA, VWAP…)'], ['s', 'Flèches et signaux (hors replay)'], ['t', 'Textes'], ['o', 'Anciens textes aussi'], ['b', 'Fond coloré']];
  const live = () => App.replay.on, md = () => live() ? 'r' : App.live?.on ? 'l' : 'n', ids = () => S.ind.ids.filter((i) => Store.c.codes[i]), act = () => ids().filter((i) => !S.ind.off.includes(i)), name = (i) => Store.c.codes[i]?.name || 'Sans nom', memo = new Map(), bad = new Map(), show = (i) => { const o = {}; for (const [k] of SHOW) o[k] = S.ind.sh[i]?.[k] ?? S.ind[k]; return o; };
  const marks = {}, mark = (i) => { const s = Store.c.codes[i]?.src || '', q = marks[i]; if (q && q[0] === s) return q[1]; let h = 7; for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) | 0; marks[i] = [s, h]; return h; }; // le même code garde la même marque
  const src = (i) => { const c = Store.c.codes[i]; return MB.setParams(c.src, { ...c.vals, ...S.ind.vals[i] }); }, key = (i, T) => [i, mark(i), JSON.stringify(Store.c.codes[i]?.vals || 0), JSON.stringify(S.ind.vals[i] || 0), S.sym, S.tf, md(), T].join('|'), where = () => S.sym + S.tf + md();
  // en replay : heure de la dernière bougie fermée, entre deux bougies rien ne change. Hors replay : la fin des données
  const last = () => { if (md() === 'l') return App.live.main && App.bars ? App.live.pineT() : null; if (!live()) return App.INDEX ? info(S.sym).to + 1 : null; const t = chart.d?.t, w = App.tfMin(S.tf), T = App.replay.T; if (!t?.length) return null; return MB.big(S.tf) || t[t.length - 1] + w > T ? t[t.length - 1] : t[t.length - 1] + w; };
  function put(L) { // réunit les dessins et les montre
    if (!L?.length) { X.T = null; chart.setInd(null); return; } const o = { lines: [], shapes: [], bg: [], h: [], boxes: [], labels: [], segs: [], table: null, live: true };
    for (const [i, d] of L) { const v = show(i); if (v.l) { for (const l of d.lines) o.lines.push({ title: l.title, style: l.style, w: l.w, c: l.c, pane: l.pane, seg: [{ t: l.t, v: l.v, cs: l.cs, T: d.T, i0: 0 }] }); o.h.push(...d.h); } if (v.s) o.shapes.push(...d.shapes); if (v.z) { o.boxes.push(...d.boxes.map((b) => v.t ? b : [...b.slice(0, 7), '', b[8]])); o.segs.push(...d.segs); } if (v.t) o.labels.push(...(v.o ? d.labels : MB.lastTexts(d.labels, d.boxes))); if (v.b) o.bg.push(...d.bg); }
    chart.setInd(o);
  }
  const good = () => act().filter((i) => !bad.has(key(i, 0))), have = (T) => act().filter((i) => memo.has(key(i, T))).map((i) => [i, memo.get(key(i, T))]);
  X.apply = () => { const T = last(); if (T == null) return; if (X.k === where() && X.T != null && X.T <= T) { const L = have(X.T); if (L.length && L.length === good().length) return put(L); } put(null); X.sync(); };
  X.sync = () => { // appelé à chaque pas du replay, et quand le marché, le timeframe ou les codes changent
    const T = last(); if (T == null) return; if (X.k !== where() || (X.T != null && X.T > T)) { put(null); X.k = where(); } // retour en arrière : on enlève tout de suite ce qui vient du futur
    names(); if (!act().length) { put(null); return; } if (X.T === T) return; if (have(T).length === good().length) { const L = have(T); if (L.length) X.T = T; put(L); return; } if (!X.busy) work();
  };
  async function work() {
    X.busy = true; names();
    try {
      for (let n = 0; n < 500; n++) {
        const T = last(), w = where(), L = act(), all = !live(); if (T == null || !L.length) break; const { sym, tf } = S, m = info(sym);
        for (const i of L) {
          const k = key(i, T), k0 = key(i, 0); if (memo.has(k) || bad.has(k0) || where() !== w || !act().includes(i)) continue;
          const lv = md() === 'l' ? Object.fromEntries(['t', 'o', 'h', 'l', 'c', 'v'].map((q) => [q, App.bars[q].slice(-6000)])) : null, t0 = performance.now(); // live : le code lit les bougies de la source
          try { const r = await rpc(App.NW - 1, { op: 'ind', ...(lv ? { bars: lv } : {}), code: src(i), sym, tf, years: m.years, T, all, warm: Math.max(m.first ?? m.from, T - DAYS[tf] * (phone() ? 1 : 1.6) * 1440) }); if (lv) App.live.ms = performance.now() - t0; r.d.T = r.t; memo.set(k, r.d); if (memo.size > 90) memo.delete(memo.keys().next().value); const d = r.d; if (!(d.boxes.length + d.segs.length + d.labels.length + d.lines.length + d.shapes.length + d.bg.length) && !X['e' + i + w]) { X['e' + i + w] = 1; toast(`« ${name(i)} » ne dessine rien sur ${sym} en ${TFN[tf]}. Essaie un autre timeframe.`, 6000); } }
          catch (e) { const s = App.explain(e); bad.set(k0, s ? s.split('\n')[0] : 'erreur'); toast(`« ${name(i)} » ne marche pas ici. ${s ? s.split('\n')[0] : ''}`, 8000); }
        }
        if (where() !== w) continue; const now = last(); if (T <= now) { const Q = have(T); if (Q.length) { X.k = w; X.T = T; if (md() === 'l') for (const q of [...memo.keys()]) if (q.includes('|l|') && !q.endsWith('|l|' + T)) memo.delete(q); /* live : garder seulement le dernier calcul */ } put(Q); } if (T === now && good().every((i) => memo.has(key(i, T)))) break;
      }
    } finally { X.busy = false; names(); }
  }
  X.stop = () => { X.T = null; X.k = ''; chart.setInd(null); names(); };
  X.src = src; X.mark = mark; const names = () => { $('indN').hidden = true; App.ixLegend?.(); };
  // pour les noms en haut du chart (auto.js)
  X.rows = () => ids().map((i) => ({ id: 'pine:' + i, n: name(i), on: !S.ind.off.includes(i), wait: X.busy && !S.ind.off.includes(i) && !memo.has(key(i, X.T ?? last())) && !bad.has(key(i, 0)), err: bad.get(key(i, 0)) }));
  X.vals = (id, t) => { const i = id.slice(5), d = X.T != null && memo.get(key(i, X.T)); if (!d || !chart.d || !show(i).l) return []; const n = MB.find((chart.raw || chart.d).t, Math.floor(t)); return d.lines.filter((l) => l.v && !/circle|cross/.test(l.style)).slice(0, 5).map((l) => { const q = n - chart.start({ t: l.t, T: d.T }), v = l.v[q]; return Number.isFinite(v) ? [l.cs?.[q] || l.c || '#8b96ab', l.pane === 1 ? String(+v.toFixed(2)).replace('.', ',') : chart.fmt(v)] : null; }).filter(Boolean); };

  // ---- choisir et ajouter
  const row = (a, k, n, on) => `<button type="button" class="li" role="checkbox" data-act="${a}" data-k="${esc(k)}" aria-checked="${on}"><span>${esc(n)}</span><span class="ck"></span></button>`;
  const html = () => { const L = Object.entries(Store.c.codes).sort((a, b) => S.ind.ids.includes(b[0]) - S.ind.ids.includes(a[0]) || (b[1].at || 0) - (a[1].at || 0)); return `<p class="note">Touche un code pour le mettre sur le chart. Son nom apparaît en haut, avec ses réglages. Pendant le backtest manuel, il montre seulement ses zones et ses lignes : pas de BUY, SELL, entrée, SL ou TP.</p>${L.map(([k, c]) => row('inPick', k, c.name || 'Sans nom', S.ind.ids.includes(k))).join('') || '<p>Tu n’as pas encore de code enregistré.</p>'}<button type="button" class="b line" data-act="inNew"><i class="i plus"></i>Ajouter un code Pine</button>`; };
  const old = POPS.ind; POPS.inds = () => ['Mes indicateurs', html()];
  POPS.ind = () => App.replay.on ? ['Affichage', `<h3>Sur le chart</h3>${[['kz', 'Killzones ICT'], ['news', 'Heure des news']].map(([k, n]) => `<button type="button" class="li" role="checkbox" data-show="${k}" aria-checked="${!!S[k]}">${n}<span class="ck"></span></button>`).join('')}<h3>Mes codes Pine</h3>${html()}`] : old();
  POPS.inNew = () => ['Ajouter un code Pine', `<p class="note">Colle le code Pine de ton indicateur (version 5 ou 6). Il reste enregistré dans ton compte.</p><label for="inN">Nom</label><input type="text" id="inN" maxlength="60" autocomplete="off" placeholder="Ex. Zones 4H"><label for="inS">Code Pine</label><textarea id="inS" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" placeholder="//@version=5"></textarea><button type="button" class="b blue big" data-act="inAdd">Ajouter</button>`];
  const again = () => { X.T = null; App.saveSet(); const T = last(), L = T == null ? [] : have(T); if (L.length && L.length === good().length) { X.k = where(); X.T = T; put(L); names(); } else X.sync(); App.ixLegend?.(true); }, changed = () => { again(); App.rePop(); };
  A.inOpen = () => { closePop(); openPop('inds'); }; A.inNew = () => { closePop(); openPop('inNew'); };
  const fresh = (k) => { for (const q of [...bad.keys()]) if (q.startsWith(k + '|')) bad.delete(q); };
  X.add = (k) => { const L = ids(); if (L.includes(k)) return true; if (L.length >= MAX) { toast(`${MAX} codes au maximum sur le chart : enlève-en un d’abord.`); return false; } fresh(k); S.ind = { ...S.ind, ids: [...L, k], off: S.ind.off.filter((q) => q !== k) }; return true; };
  X.del = (id) => { const k = id.slice(5); S.ind = { ...S.ind, ids: ids().filter((q) => q !== k) }; if (!act().length) put(null); again(); };
  X.eye = (id) => { const k = id.slice(5), F = S.ind.off; S.ind = { ...S.ind, off: F.includes(k) ? F.filter((q) => q !== k) : [...F, k] }; fresh(k); if (!act().length) put(null); again(); };
  A.inPick = (b) => { const k = b.dataset.k; if (ids().includes(k)) X.del('pine:' + k); else if (!X.add(k)) return; changed(); };
  const old5 = (s) => { if (!/\/\/@version=[1-4]\b/.test(s)) return false; toast('Ce code est en ancienne version. Il faut la version 5 ou 6.', 6000); return true; }, keep = (o, id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)) => { Store.set('codes', id, { ...Store.c.codes[id], ...o }); return id; };
  A.inAdd = () => {
    const s = $('inS').value, n = $('inN').value.trim() || /\b(?:indicator|strategy|study)\s*\(\s*(?:title\s*=\s*)?["']([^"'\n]+)/.exec(s)?.[1] || 'Indicateur'; if (!s.trim()) { toast('Colle d’abord ton code Pine.'); return; } if (old5(s)) return;
    X.add(keep({ name: n.slice(0, 60), src: s, sym: S.sym, tf: MB.big(S.tf) && S.tf !== 'D' ? '60' : S.tf, per: '0', sp: null, com: 0, cfg: null, vals: null, ind: 1 })); closePop(); openPop('inds'); again(); toast(`« ${n.slice(0, 60)} » est ajouté.`);
  };
  // page Code Pine : « Mettre sur le chart »
  A.inPut = () => { const d = App.draft; if (!d.src.trim()) { toast('Colle d’abord ton code Pine.'); return; } if (old5(d.src)) return; const id = keep({ name: (d.name || 'Indicateur').slice(0, 60), src: d.src, sym: d.sym, tf: d.tf, per: d.per, sp: d.sp, com: d.com, cfg: d.cfg, vals: d.vals || null }, d.id || undefined); App.draft = { ...d, id }; if (!X.add(id)) return; fresh(id); App.page('chart'); again(); toast(`« ${name(id)} » est sur le chart.`); };

  // ---- réglages d'un code : ses inputs, et ce que je veux voir. Le code enregistré ne change pas
  let cur = null, tab = 'in', was = null, tm = 0; const later = () => { clearTimeout(tm); tm = setTimeout(() => { fresh(cur); again(); }, 450); };
  POPS.inset = () => {
    const c = Store.c.codes[cur]; if (!c || !ids().includes(cur)) return ['Réglages', '<p class="note">Ce code n’est plus sur le chart.</p>']; const P = MB.params(c.src).filter((p) => p.k === 'input'), T = [['in', 'Paramètres', P.length], ['st', 'Affichage', 1]].filter((q) => q[2]); if (!T.some((q) => q[0] === tab)) tab = T[0][0];
    const F = { in: P.map((p) => p.options ? [p.id, p.label, 's', p.val, p.options.map((v) => [v, String(v)])] : p.type === 'bool' ? [p.id, p.label, 'b', p.val] : p.type === 'string' ? [p.id, p.label, 't', p.val, { len: 400 }] : [p.id, p.label, 'n', p.val, { min: p.min ?? undefined, max: p.max ?? undefined, ...(p.type === 'float' ? { step: 'any' } : {}) }]), st: SHOW.map(([k, n]) => ['_' + k, n, 'b', true]) };
    const get = () => { const o = {}; for (const p of P) o[p.id] = S.ind.vals[cur]?.[p.id] ?? c.vals?.[p.id] ?? p.val; const v = show(cur); for (const [k] of SHOW) o['_' + k] = v[k]; return o; };
    App.fields.use({ defs: [...F.in, ...F.st], get, set: (k, v) => { const p = P.find((q) => q.id === k); if (!p) { S.ind.sh = { ...S.ind.sh, [cur]: { ...S.ind.sh[cur], [k.slice(1)]: v } }; App.saveSet(); if (X.T != null) put(have(X.T)); return; } S.ind.vals = { ...S.ind.vals, [cur]: { ...S.ind.vals[cur], [k]: p.type === 'int' || p.type === 'float' ? +v : v } }; later(); } });
    const v = get(); let g = ''; return [esc(name(cur)), `<div class="ixt">${T.map(([k, n]) => `<button type="button" data-act="inTab" data-k="${k}" aria-pressed="${tab === k}">${n}</button>`).join('')}</div><div class="ixg">${tab === 'in' ? F.in.map((f, i) => { const h = P[i].group && P[i].group !== g ? `<h3>${esc(P[i].group)}</h3>` : ''; g = P[i].group || g; return h + App.fields.html(f, v); }).join('') : F.st.map((f) => App.fields.html(f, v)).join('') + '<p class="note">Les couleurs se changent dans le code.</p>'}</div><div class="ixe"><button type="button" class="b" data-act="inDef">Par défaut</button><button type="button" class="b" data-act="calO" data-k="${cur}">Alerte</button><span class="grow"></span><button type="button" class="b line" data-act="inNo">Annuler</button><button type="button" class="b blue" data-close>OK</button></div>`];
  };
  X.set = (id) => { closePop(); const k = id.slice(5); if (cur !== k) tab = 'in'; cur = k; was = JSON.stringify([S.ind.vals[k] || null, S.ind.sh[k] || null]); openPop('inset'); };
  const back = (v, s) => { const V = { ...S.ind.vals }, H = { ...S.ind.sh }; if (v) V[cur] = v; else delete V[cur]; if (s) H[cur] = s; else delete H[cur]; S.ind.vals = V; S.ind.sh = H; clearTimeout(tm); fresh(cur); again(); };
  A.inTab = (b) => { tab = b.dataset.k; App.rePop(); }; A.inDef = () => { back(null, null); App.rePop(); toast('Réglages du code remis.'); }; A.inNo = () => { const [v, s] = JSON.parse(was); closePop(); back(v, s); };
  // un code changé ou supprimé ailleurs : le dessin suit
  let seen = ''; Store.on.push((c) => { if (c !== 'codes' && c !== '*') return; const k = act().map((i) => i + mark(i) + JSON.stringify(Store.c.codes[i].vals || 0)).join(); if (k !== seen) { seen = k; if (X.T != null || !act().length) { X.T = null; if (!act().length) put(null); } X.sync(); App.ixLegend?.(true); } });
}
