// Mémoire de l'app : sur cet appareil (IndexedDB) et en ligne quand c'est possible, pour avoir la même chose sur le PC et le téléphone.
(function (g) {
  'use strict';
  const MB = g.MB, COLS = ['codes', 'sessions', 'rules', 'notes', 'draws'], PART = 2800;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const S = MB.Store = { c: Object.fromEntries(COLS.map((k) => [k, {}])), online: false, on: [], fail: null };
  let idb = null, db = null; const wait = {};
  const tx = (mode, f) => new Promise((ok, no) => { if (!idb) return ok(null); try { const t = idb.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r?.result ?? null); t.onerror = t.onabort = () => no(t.error); } catch (e) { no(e); } });
  const put = (k, v) => tx('readwrite', (s) => s.put(v, k)).catch(() => {}), del = (k) => tx('readwrite', (s) => s.delete(k)).catch(() => {});
  const tell = (col, id) => { for (const f of S.on) try { f(col, id); } catch (e) { console.error(e); } };
  // une écriture à la fois par document ; la dernière version gagne
  async function push(col, id) {
    const k = col + '/' + id; if (!db) return; if (wait[k]) { wait[k] = 2; return; }
    do { wait[k] = 1; const v = S.c[col][id]; try { if (v) { const { _s, ...d } = v; await db.doc(k).set(clone(d)); if (S.c[col][id] === v) { S.c[col][id] = { ...v, _s: 1 }; put(k, S.c[col][id]); } } else await db.doc(k).delete(); } catch (e) { if (e?.code === 'quota_exceeded' || e?.code === 'invalid_argument') S.fail?.(col, e); } } while (wait[k] === 2);
    delete wait[k];
  }
  S.set = (col, id, data) => { const v = { ...clone(data), at: Date.now() }; delete v._s; S.c[col] = { ...S.c[col], [id]: v }; put(col + '/' + id, v); push(col, id); tell(col, id); return v; };
  S.del = (col, id) => { const o = { ...S.c[col] }; delete o[id]; S.c[col] = o; del(col + '/' + id); push(col, id); tell(col, id); };
  // ---- trades d'un backtest : trop longs pour un seul document, donc en plusieurs parties
  const HOW = ['ouvert', 'SL', 'TP', 'BE', 'code', 'signal inverse', 'week-end', 'fermé', 'trailing'], r3 = (x, n = 1e3) => Number.isFinite(x) ? Math.round(x * n) / n : null;
  S.pack = (T) => { const o = []; for (const t of T) o.push(Math.round(t.t0), t.t1 == null ? null : Math.round(t.t1 - t.t0), t.d, r3(t.e, 1e6), r3(t.sl, 1e6), r3(t.tp, 1e6), t.x == null ? null : r3(t.x, 1e6), r3(t.r), r3(t.pc, 1e4), Math.max(0, HOW.indexOf(t.how)), r3(t.usd, 100)); return o; };
  S.unpack = (o) => { const T = []; for (let i = 0; i + 10 < o.length; i += 11) { const [t0, du, d, e, sl, tp, x, r, pc, h, usd] = o.slice(i, i + 11); T.push({ t0, t1: du == null ? null : t0 + du, d, e, sl: sl ?? NaN, tp: tp ?? NaN, x, r: r ?? NaN, pc, how: HOW[h], p: x == null ? undefined : Number.isFinite(r) && Number.isFinite(sl) ? r * Math.abs(e - sl) : (x - e) * d, usd }); } return T; };
  S.setRun = async (id, meta, trades) => {
    const n = Math.max(1, Math.ceil(trades.length / PART)), at = Date.now(), run = { ...clone(meta), at, parts: n, t: S.pack(trades) }; await put('runs/' + id, run); if (!db) return;
    try { for (let i = n - 1; i >= 0; i--) { const t = run.t.slice(i * PART * 11, (i + 1) * PART * 11); await db.doc('runs/' + (i ? id + '~' + i : id)).set(i ? { at, t } : { ...run, t }); } } catch (e) { if (e?.code === 'quota_exceeded') S.fail?.('runs', e); }
  };
  S.getRun = async (id, minAt = 0) => {
    const loc = await tx('readonly', (s) => s.get('runs/' + id)).catch(() => null); if (loc && (!db || loc.at >= minAt - 4000)) return { ...loc, trades: S.unpack(loc.t) };
    if (db) try { const s = await db.doc('runs/' + id).get(); if (s.exists) { const r = clone(s.data()); for (let i = 1; i < (r.parts || 1); i++) { const q = await db.doc('runs/' + id + '~' + i).get(); if (q.exists && q.data().at === r.at) r.t = r.t.concat(q.data().t); } put('runs/' + id, r); return { ...r, trades: S.unpack(r.t) }; } } catch { /* hors ligne : on garde la version locale */ }
    return loc ? { ...loc, trades: S.unpack(loc.t) } : null;
  };
  S.delRun = (id) => { del('runs/' + id); if (db) for (let i = 0; i < 6; i++) db.doc('runs/' + (i ? id + '~' + i : id)).delete().catch(() => {}); };
  // ---- sauvegarde complète : tout ce qui est enregistré, dans un seul objet
  S.dump = async () => { const o = { app: 'MezLab', v: 1, at: Date.now(), c: {}, runs: {} }; for (const k of COLS) { o.c[k] = {}; for (const id in S.c[k]) { const { _s, ...d } = S.c[k][id]; o.c[k][id] = d; } } for (const id in S.c.codes) { const r = S.c.codes[id].last && await S.getRun(id, S.c.codes[id].last.at || 0).catch(() => null); if (r) { const { trades, ...m } = r; o.runs[id] = m; } } return o; };
  // null si ce n'est pas une sauvegarde MezLab ; sinon ce qu'elle contient et ce qui est plus récent que l'app
  const okId = (k) => /^[\w.~:-]{1,80}$/.test(k), obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  S.look = (o) => { if (!obj(o) || o.app !== 'MezLab' || !obj(o.c)) return null; const todo = [], n = {}; for (const k of COLS) { n[k] = 0; for (const [id, v] of Object.entries(obj(o.c[k]) ? o.c[k] : {})) { if (!okId(id) || !obj(v)) continue; n[k]++; if ((S.c[k][id]?.at || 0) < (+v.at || 0) || !S.c[k][id]) todo.push([k, id, v]); } } return { n, todo, at: +o.at || 0, runs: obj(o.runs) ? o.runs : {} }; };
  S.load = async (q) => { let runs = 0; for (const [k, id, v] of q.todo) { const w = clone(v); delete w._s; w.at = +w.at || Date.now(); S.c[k] = { ...S.c[k], [id]: w }; await put(k + '/' + id, w); push(k, id); } for (const [, id] of q.todo.filter((x) => x[0] === 'codes')) { const r = q.runs[id]; if (!obj(r) || !Array.isArray(r.t)) continue; const { t, at, parts, ...m } = r; await S.setRun(id, m, S.unpack(t)); runs++; } for (const k of new Set(q.todo.map((x) => x[0]))) tell(k, '*'); return runs; };
  // ---- démarrage
  S.init = async () => {
    try { idb = await new Promise((ok, no) => { const q = indexedDB.open('mezbacktest', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); setTimeout(() => no(new Error('lent')), 4000); }); } catch { idb = null; }
    if (idb) { const keys = await tx('readonly', (s) => s.getAllKeys()).catch(() => []) || []; for (const k of keys) { const [col, id] = String(k).split('/'); if (!COLS.includes(col)) continue; const v = await tx('readonly', (s) => s.get(k)).catch(() => null); if (v) S.c[col][id] = v; } }
    try { const old = JSON.parse(localStorage.getItem('mb.codes') || '{}'); for (const k in old) if (!S.c.codes[k]) { const { sent, ...v } = old[k]; S.c.codes[k] = sent ? { ...v, _s: 1 } : v; put('codes/' + k, S.c.codes[k]); } localStorage.removeItem('mb.codes'); } catch { /* rien à reprendre */ }
    tell('*'); online();
  };
  async function online() {
    try { db = await g.claude?.use?.('db') || null; } catch { db = null; } if (!db) return; S.online = true;
    for (const col of COLS) db.collection(col).onSnapshot((s) => {
      if (s.metadata.fromCache) return; const seen = new Set(), o = { ...S.c[col] };
      for (const d of s.docs) { const v = d.data(), l = o[d.id]; seen.add(d.id); if (!l || (v.at || 0) >= (l.at || 0) || l._s) { o[d.id] = { ...clone(v), _s: 1 }; put(col + '/' + d.id, o[d.id]); } else push(col, d.id); }
      for (const k in o) if (!seen.has(k)) { if (o[k]._s) { delete o[k]; del(col + '/' + k); if (col === 'codes') del('runs/' + k); } else push(col, k); }
      S.c[col] = o; tell(col, '*');
    }, () => { S.online = false; });
  }
})(self);
