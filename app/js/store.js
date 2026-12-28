// Mémoire de l'app : sur cet appareil (IndexedDB) et en ligne quand c'est possible, pour avoir la même chose sur le PC et le téléphone.
(function (g) {
  'use strict';
  const MB = g.MB, COLS = ['codes', 'sessions', 'rules', 'notes', 'draws'], PART = 2800;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const S = MB.Store = { c: Object.fromEntries(COLS.map((k) => [k, {}])), online: false, on: [], fail: null };
  S.skew = 0; S.now = () => Date.now() + S.skew; // heure corrigée : l'horloge d'un téléphone peut être fausse, et « le plus récent gagne »
  let idb = null, db = null, subs = [], isReady; const wait = {}, gone = {}; S.ready = new Promise((ok) => { isReady = ok; }); // gone : supprimé ici, pas encore confirmé en ligne
  const tx = (mode, f) => new Promise((ok, no) => { if (!idb) return ok(null); try { const t = idb.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r?.result ?? null); t.onerror = t.onabort = () => no(t.error); } catch (e) { no(e); } });
  const put = (k, v) => tx('readwrite', (s) => s.put(v, k)).catch(() => {}), del = (k) => tx('readwrite', (s) => s.delete(k)).catch(() => {});
  const tell = (col, id) => { for (const f of S.on) try { f(col, id); } catch (e) { console.error(e); } };
  // une écriture à la fois par document ; la dernière version gagne
  async function push(col, id) {
    const k = col + '/' + id; if (!db) return; if (wait[k]) { wait[k] = 2; return; }
    do { wait[k] = 1; const v = S.c[col][id]; try { if (v) { const { _s, ...d } = v; await db.doc(k).set(clone(d)); if (S.c[col][id] === v) { S.c[col][id] = { ...v, _s: 1 }; put(k, S.c[col][id]); S.err = null; tell('état'); } } else { await db.doc(k).delete(); if (gone[k]) { delete gone[k]; del('gone/' + k); } } } catch (e) { S.err = e?.code || 'erreur'; tell('état'); if (e?.code === 'quota_exceeded' || e?.code === 'invalid_argument') S.fail?.(col, e); } } while (wait[k] === 2);
    delete wait[k];
  }
  S.set = (col, id, data) => { const v = { ...clone(data), at: S.now() }; delete v._s; S.c[col] = { ...S.c[col], [id]: v }; put(col + '/' + id, v); if (gone[col + '/' + id]) { delete gone[col + '/' + id]; del('gone/' + col + '/' + id); } push(col, id); tell(col, id); return v; };
  S.del = (col, id) => { const o = { ...S.c[col] }; delete o[id]; S.c[col] = o; const k = col + '/' + id; del(k); if (S.cloud || db) { gone[k] = S.now(); put('gone/' + k, gone[k]); } push(col, id); tell(col, id); };
  // ---- trades d'un backtest : trop longs pour un seul document, donc en plusieurs parties
  const HOW = ['ouvert', 'SL', 'TP', 'BE', 'code', 'signal inverse', 'week-end', 'fermé', 'trailing', 'partiel'], r3 = (x, n = 1e3) => Number.isFinite(x) ? Math.round(x * n) / n : null;
  S.pack = (T) => { const o = []; for (const t of T) o.push(Math.round(t.t0), t.t1 == null ? null : Math.round(t.t1 - t.t0), t.d, r3(t.e, 1e6), r3(t.sl, 1e6), r3(t.tp, 1e6), t.x == null ? null : r3(t.x, 1e6), r3(t.r), r3(t.pc, 1e4), Math.max(0, HOW.indexOf(t.how)), r3(t.usd, 100)); return o; };
  S.unpack = (o) => { const T = []; for (let i = 0; i + 10 < o.length; i += 11) { const [t0, du, d, e, sl, tp, x, r, pc, h, usd] = o.slice(i, i + 11); T.push({ t0, t1: du == null ? null : t0 + du, d, e, sl: sl ?? NaN, tp: tp ?? NaN, x, r: r ?? NaN, pc, how: HOW[h], p: x == null ? undefined : Number.isFinite(r) && Number.isFinite(sl) ? r * Math.abs(e - sl) : (x - e) * d, usd }); } return T; };
  // meta.sg : les signaux du backtest, dans un document à part, pour changer le RR sans relancer le code
  S.setRun = async (id, meta, trades, at = S.now()) => {
    const n = Math.max(1, Math.ceil(trades.length / PART)), run = { ...clone(meta), at, parts: n, t: S.pack(trades) }; await put('runs/' + id, run); await sendRun(id, run);
  };
  async function sendRun(id, run) {
    if (!db) return; const { _s, sg, ...m } = run;
    try { for (let i = run.parts - 1; i >= 0; i--) { const t = run.t.slice(i * PART * 11, (i + 1) * PART * 11); await db.doc('runs/' + (i ? id + '~' + i : id)).set(i ? { at: run.at, t } : { ...m, t }); } if (sg) await db.doc('runs/' + id + '~s').set({ at: run.at, sg }).catch(() => {}); await put('runs/' + id, { ...run, _s: 1 }); } catch (e) { if (e?.code === 'quota_exceeded') S.fail?.('runs', e); }
  }
  S.getRun = async (id, minAt = 0) => {
    const loc = await tx('readonly', (s) => s.get('runs/' + id)).catch(() => null); if (loc && (!db || loc.at >= minAt)) return { ...loc, trades: S.unpack(loc.t) };
    if (db) try { let s = await db.doc('runs/' + id).get(); for (let i = 0; i < 5 && db && S.online && (!s.exists || s.data().at < minAt); i++) { await new Promise((r) => setTimeout(r, 600)); s = await db.doc('runs/' + id).get(); } /* l'autre appareil est peut-être en train de l'envoyer */ if (s.exists) { const r = clone(s.data()); for (let i = 1; i < (r.parts || 1); i++) { const q = await db.doc('runs/' + id + '~' + i).get(); if (q.exists && q.data().at === r.at) r.t = r.t.concat(q.data().t); } put('runs/' + id, { ...r, _s: 1 }); return { ...r, trades: S.unpack(r.t) }; } } catch { /* hors ligne : on garde la version locale */ }
    return loc ? { ...loc, trades: S.unpack(loc.t) } : null;
  };
  S.getSig = async (id, at) => { const loc = await tx('readonly', (s) => s.get('runs/' + id)).catch(() => null); if (loc?.sg && loc.at === at) return loc.sg; if (db) try { const s = await db.doc('runs/' + id + '~s').get(), v = s.exists && s.data(); if (v?.sg && v.at === at) { if (loc?.at === at) put('runs/' + id, { ...loc, sg: v.sg }); return v.sg; } } catch { /* hors ligne */ } return null; };
  S.delRun = (id) => { del('runs/' + id); if (db) db.doc('runs/' + id + '~s').delete().catch(() => {}); if (db) for (let i = 0; i < 6; i++) db.doc('runs/' + (i ? id + '~' + i : id)).delete().catch(() => {}); };
  // ---- sauvegarde complète : tout ce qui est enregistré, dans un seul objet
  S.dump = async () => { const o = { app: 'MezLab', v: 1, at: S.now(), c: {}, runs: {} }; for (const k of COLS) { o.c[k] = {}; for (const id in S.c[k]) { const { _s, ...d } = S.c[k][id]; o.c[k][id] = d; } } for (const id in S.c.codes) { const r = S.c.codes[id].last && await S.getRun(id, S.c.codes[id].last.at || 0).catch(() => null); if (r) { const { trades, _s, ...m } = r; o.runs[id] = m; } } return o; };
  // null si ce n'est pas une sauvegarde MezLab ; sinon ce qu'elle contient et ce qui est plus récent que l'app
  const okId = (k) => /^[\w.~:-]{1,80}$/.test(k), obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  S.look = (o) => { if (!obj(o) || o.app !== 'MezLab' || !obj(o.c)) return null; const todo = [], n = {}; for (const k of COLS) { n[k] = 0; for (const [id, v] of Object.entries(obj(o.c[k]) ? o.c[k] : {})) { if (!okId(id) || !obj(v)) continue; n[k]++; if ((S.c[k][id]?.at || 0) < (+v.at || 0) || !S.c[k][id]) todo.push([k, id, v]); } } return { n, todo, at: +o.at || 0, runs: obj(o.runs) ? o.runs : {} }; };
  S.load = async (q) => { let runs = 0; for (const [k, id, v] of q.todo) { const w = clone(v); delete w._s; w.at = +w.at || S.now(); S.c[k] = { ...S.c[k], [id]: w }; await put(k + '/' + id, w); push(k, id); } for (const [, id] of q.todo.filter((x) => x[0] === 'codes')) { const r = q.runs[id]; if (!obj(r) || !Array.isArray(r.t)) continue; const { t, at, parts, ...m } = r; await S.setRun(id, m, S.unpack(t)); runs++; } for (const k of new Set(q.todo.map((x) => x[0]))) tell(k, '*'); return runs; };
  // ---- démarrage
  S.init = async () => {
    try { idb = await new Promise((ok, no) => { const q = indexedDB.open('mezbacktest', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); setTimeout(() => no(new Error('lent')), 4000); }); } catch { idb = null; }
    if (idb) { const keys = await tx('readonly', (s) => s.getAllKeys()).catch(() => []) || []; for (const k of keys) { const [col, id, id2] = String(k).split('/'); if (col === 'gone' && id2) { gone[id + '/' + id2] = await tx('readonly', (s) => s.get(k)).catch(() => 0) || 1; continue; } if (!COLS.includes(col)) continue; const v = await tx('readonly', (s) => s.get(k)).catch(() => null); if (v) S.c[col][id] = v; } }
    try { const old = JSON.parse(localStorage.getItem('mb.codes') || '{}'); for (const k in old) if (!S.c.codes[k]) { const { sent, ...v } = old[k]; S.c.codes[k] = sent ? { ...v, _s: 1 } : v; put('codes/' + k, S.c.codes[k]); } localStorage.removeItem('mb.codes'); } catch { /* rien à reprendre */ }
    tell('*'); isReady(); online();
  };
  async function online() { let x = null; try { x = await g.claude?.use?.('db') || null; } catch { x = null; } if (x) S.attach(x); }
  // relie l'app à une base en ligne : ce qui est plus récent gagne, ce qui n'est pas encore envoyé part
  S.attach = async (x) => {
    await S.ready; S.detach(); db = x; S.online = true; S.err = null; const first = new Set();
    for (const col of COLS) subs.push(x.collection(col).onSnapshot((s) => {
      if (db !== x || s.metadata.fromCache) return; const seen = new Set(), o = { ...S.c[col] };
      for (const d of s.docs) { const v = d.data(), l = o[d.id], k = col + '/' + d.id; seen.add(d.id); if (gone[k] && !l) { if ((v.at || 0) <= gone[k]) { push(col, d.id); if (col === 'codes') S.delRun(d.id); continue; } delete gone[k]; del('gone/' + k); } if (!l || (v.at || 0) >= (l.at || 0) || l._s) { o[d.id] = { ...clone(v), _s: 1 }; put(k, o[d.id]); } else push(col, d.id); }
      for (const k in o) if (!seen.has(k)) { if (o[k]._s) { delete o[k]; del(col + '/' + k); if (col === 'codes') del('runs/' + k); } else push(col, k); }
      for (const k in gone) if (k.startsWith(col + '/') && !seen.has(k.slice(col.length + 1))) { delete gone[k]; del('gone/' + k); }
      S.c[col] = o; first.add(col); S.synced = first.size === COLS.length; tell(col, '*'); if (S.synced) tell('état');
      if (col === 'codes' && first.size <= COLS.length) for (const id in o) if (o[id].last) tx('readonly', (q) => q.get('runs/' + id)).then((run) => { if (run?.t && !run._s && db === x) sendRun(id, run); }).catch(() => {});
    }, (e) => { if (db !== x) return; S.online = false; S.err = e?.code || 'erreur'; tell('état'); }));
  };
  S.detach = () => { for (const f of subs) try { f?.(); } catch { /* déjà coupé */ } subs = []; db = null; S.online = S.synced = false; };
  S.pending = () => COLS.reduce((a, k) => a + Object.values(S.c[k]).filter((v) => !v._s).length, 0) + Object.keys(gone).length;
  // petites choses gardées sur cet appareil seulement, jamais envoyées (dernier dessin des codes)
  S.tmp = { get: (k) => tx('readonly', (s) => s.get('tmp/' + k)).catch(() => null), put: (k, v) => put('tmp/' + k, v), del: (k) => del('tmp/' + k), keys: async (p) => (await tx('readonly', (s) => s.getAllKeys()).catch(() => []) || []).filter((k) => String(k).startsWith('tmp/' + p)).map((k) => k.slice(4)) };
  // quitter le compte : rien ne reste sur cet appareil
  S.leave = async () => { S.detach(); for (const k of await tx('readonly', (s) => s.getAllKeys()).catch(() => []) || []) await del(k); for (const k in gone) delete gone[k]; for (const k of COLS) S.c[k] = {}; for (const k of COLS) tell(k, '*'); };
})(self);
