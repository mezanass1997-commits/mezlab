// Page cachée de l'application Android (service « Veille ») : elle garde les alertes en marche quand l'app est fermée. Pas d'écran : le téléphone appelle tick() toutes les 5 secondes et montre les notifications.
// Pas de connexion ouverte en continu, pour la batterie : on demande les bougies à la fermeture de chaque bougie (codes) et toutes les 30 secondes (prix).
(() => {
  'use strict';
  const MB = self.MB, now = () => Date.now() / 6e4, V = self.veille = { net: (...a) => fetch(...a) }, ser = {}, busy = new Set(), wait = new Map(); let N = null, C = null, E = null, wk = null, id = 0, good = 0, said = '';
  // ---- le code tourne dans le même worker que l'app
  const rpc = (m) => new Promise((ok, no) => { if (!wk) { wk = new Worker('js/worker.js'); wk.onmessage = (e) => { const q = e.data, p = wait.get(q.id); if (!p || !('ok' in q || 'err' in q)) return; wait.delete(q.id); if ('err' in q) p.no(new Error(q.err)); else p.ok(q.ok); }; wk.onerror = () => drop('worker'); } const n = ++id; wait.set(n, { ok, no, t: Date.now() }); wk.postMessage({ ...m, id: n }); });
  const drop = (s) => { wk?.terminate(); wk = null; for (const p of wait.values()) p.no(new Error(s)); wait.clear(); };
  const ask = async (sym, base, end, n) => { const q = MB.liveAsk(sym, base, end, n); if (!q) return []; const c = new AbortController(), t = setTimeout(() => c.abort(), 20000); try { const r = await V.net(q[0], { cache: 'no-store', referrerPolicy: 'no-referrer', signal: c.signal, ...q[1] }); if (!r.ok) throw new Error('réponse ' + r.status); return MB.liveRead(sym, await r.json()); } finally { clearTimeout(t); } };
  const load = async (sym, tf, deep) => { const k = sym + '|' + tf, base = MB.liveBase(sym, tf); let q = ser[k], miss = q?.n ? Math.ceil((now() - q.last[0]) / q.w) + 5 : 0; if (!q || miss > 600) { q = new MB.Serie(tf, base); q.merge(await ask(sym, base)); if (deep && q.n < 2500 && MB.LIVE[sym].src[0] === 'b') q.front(await ask(sym, base, q.a[0][0])); ser[k] = q; } else q.merge(await ask(sym, base, null, Math.max(10, miss))); good = Date.now(); return q.view(); };

  // ---- ce que l'app retrouvera à son retour : signaux déjà donnés, prix touchés, journal
  const save = () => N.garde(JSON.stringify(E)), ring = (h, m, sym, tf, t) => { N.alerte(h, m, sym + '|' + tf); E.j = [{ t, h, m, sym, tf, late: 1 }, ...E.j].slice(0, 60); };
  const code = async (a) => {
    const w = MB.tfMin(a.tf), t = now(), b = MB.barStart('BTCUSD', a.tf, t); if (t - b < .05 || t < (a.no || 0) || busy.has(a.k)) return; if (a.did === b && !(a.strat && t - a.at > 1)) return; // 3 secondes, pour que la source ferme la bougie ; une stratégie est relue chaque minute
    if (a.wk && a.done && !MB.openAt(a.sym, b - 1) && !MB.openAt(a.sym, b - w)) { a.did = b; return; } busy.add(a.k);
    try {
      const d = await load(a.sym, a.tf, true), n = MB.liveClosed(d, w, now() - .02); if (n < 30) throw new Error('pas assez de bougies'); const run = (all) => { const bars = MB.liveCut(d, all ? d.t.length : n, a.sym, a.tf, a.wk, 2500); return rpc({ op: 'sig', code: a.code, sym: a.sym, tf: a.tf, bars, T: Math.max(now(), bars.t.at(-1) + 1) }); }; let g = await run(a.strat); if (g.strat && !a.strat) { a.strat = true; g = await run(true); }
      const { nw, late } = MB.sigNew(a, g, d.t[n - 1], w, now()), h = `${a.n}, ${a.sym} ${MB.TFS.find((q) => q[0] === a.tf)[1]}`, e = E.codes[a.k] ??= { n: 0 }; for (const q of nw) { e.n++; ring(h, MB.sigText(q, (p) => MB.liveFmt(a.sym, p)), a.sym, a.tf, now()); } if (!a.done) for (const q of late) E.j = [{ t: q.t, h, m: MB.sigText(q, (p) => MB.liveFmt(a.sym, p)), sym: a.sym, tf: a.tf, late: 1 }, ...E.j].slice(0, 60);
      e.t0 = a.t0; e.seen = a.seen; a.done = true; a.did = b; a.at = now(); a.no = 0; a.bad = 0; save();
    } catch { a.bad = (a.bad || 0) + 1; a.no = now() + Math.min(5, .15 * 2 ** a.bad); } finally { busy.delete(a.k); }
  };
  // prix : touché si une bougie de 1 minute, commencée après la dernière visite dans l'app, passe dessus (mèche comprise)
  let pt = 0; const prices = async () => {
    const L = C.px.filter((q) => !E.px.includes(q.id)); if (!L.length || Date.now() - pt < 28000 || busy.has('px')) return; pt = Date.now(); busy.add('px');
    try { for (const sym of new Set(L.map((q) => q.sym))) { let d; try { d = await load(sym, '1'); } catch { continue; } const i0 = MB.find(d.t, C.at); for (const q of L) if (q.sym === sym) for (let i = Math.max(1, i0); i < d.t.length; i++) if (Math.min(d.l[i], d.c[i - 1]) <= q.p && Math.max(d.h[i], d.c[i - 1]) >= q.p) { E.px.push(q.id); ring('Alerte', `${sym} a touché ${MB.liveFmt(sym, q.p)}.`, sym, '', d.t[i]); save(); break; } } } finally { busy.delete('px'); }
  };
  const dit = (s) => { if (s !== said) { said = s; N.dit(s); } };
  self.tick = () => { // appelé par le téléphone
    if (!C) return; for (const p of wait.values()) if (Date.now() - p.t > 90000) { drop('trop long'); break; } for (const a of C.codes) code(a); prices(); const n = C.codes.length + C.px.length - E.px.length; dit(Date.now() - good > 240000 && Date.now() - V.t0 > 60000 && !C.codes.every((a) => a.wk && !MB.openAt(a.sym, now())) ? 'Pas de connexion, je réessaie' : `${n} alerte${n > 1 ? 's' : ''} en marche`);
  };
  V.start = (n) => { N = n; V.t0 = Date.now(); const q = JSON.parse(N.config() || '{}'); C = q.cfg || { codes: [], px: [], at: now() }; E = { codes: {}, px: [], j: [], ...q.etat }; for (const a of C.codes) { const e = E.codes[a.k]; if (e?.seen) { a.t0 = Math.max(a.t0, e.t0); a.seen = [...new Set([...e.seen, ...a.seen])].slice(0, 60); } } if (q.essai) N.alerte('MezLab', 'Essai réussi : je te préviens même quand l’app est fermée.', ''); self.tick(); };
  V.stop = () => { C = null; drop('fin'); for (const k in ser) delete ser[k]; good = 0; pt = 0; said = ''; };
  if (self.MezVeille) V.start(self.MezVeille);
})();
