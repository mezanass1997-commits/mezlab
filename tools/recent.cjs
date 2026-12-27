// Prépare un petit fichier par marché avec les derniers mois, pour que le chart s'ouvre tout de suite : MARCHE_5r.json et MARCHE_1r.json.
// Et jours.json : une bougie par jour depuis le début, pour les 9 marchés (liste des marchés, détails, tableau).
// usage : node tools/recent.cjs app/data     Lancé à chaque mise en ligne (.github/workflows/pages.yml). Ces fichiers ne vont pas dans git : ils se refont toujours.
const MB = require('../app/js/data.js'), DAYS = { 5: 183, 1: 15 };
const varint = (a) => { const o = []; for (let v of a) { while (v > 127) { o.push(v % 128 + 128); v = Math.floor(v / 128); } o.push(v); } return o; }, zz = (v) => v < 0 ? -2 * v - 1 : 2 * v;
const deflate = async (u) => { if (typeof process !== 'undefined' && process.versions?.node) return require('zlib').deflateRawSync(Buffer.from(u), { level: 9 }).toString('base64'); const b = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
// j : fichier complet lu en JSON. Rend le même format, avec seulement les bougies des derniers jours
async function recent(j, days) {
  const d = await MB.decode(j), n0 = d.t.length, a = Math.max(0, MB.find(d.t, d.t[n0 - 1] - days * 1440)), n = n0 - a, inv = Math.round(1 / j.tick), I = (v, i) => Math.round(v[a + i] * inv), K = Array.from({ length: 7 }, () => new Array(n)), vk = j.vk ?? 100; let pc = I(d.o, 0);
  for (let i = 0; i < n; i++) { const o = I(d.o, i), h = I(d.h, i), l = I(d.l, i), c = I(d.c, i); K[0][i] = i ? (d.t[a + i] - d.t[a + i - 1]) / j.step - 1 : 0; K[1][i] = zz(o - pc); K[2][i] = zz(c - o); K[3][i] = h - Math.max(o, c); K[4][i] = Math.min(o, c) - l; K[5][i] = d.v ? Math.round(d.v[a + i] * vk) : 0; K[6][i] = d.s ? I(d.s, i) : 0; pc = c; }
  const C = K.slice(0, d.s ? 7 : d.v ? 6 : 5).map(varint), u = new Uint8Array(C.reduce((s, c) => s + c.length, 0)); let q = 0; for (const c of C) { u.set(c, q); q += c.length; } const r = { ...j, n, t0: d.t[a], o0: I(d.o, 0), len: C.map((c) => c.length), d: await deflate(u) };
  const x = await MB.decode(r); for (const k of ['t', 'o', 'h', 'l', 'c', 'v', 's']) if (d[k]) { if (x[k].length !== n) throw new Error('bougies perdues : ' + k); for (let i = 0; i < n; i++) if (x[k][i] !== d[k][a + i]) throw new Error(`${k} différent à la bougie ${i}`); } return r; // relu et comparé : rien n'a changé
}
// une bougie par jour. Les jours commencent à une heure pleine : le temps est compté en heures (step 60)
async function daily(j, sym) {
  const d = MB.aggregate(sym, await MB.decode(j), 'D'), n = d.t.length, inv = Math.round(1 / j.tick), I = (x) => Math.round(x * inv), K = Array.from({ length: 6 }, () => new Array(n)); let pc = I(d.o[0]);
  for (let i = 0; i < n; i++) { const o = I(d.o[i]), h = I(d.h[i]), l = I(d.l[i]), c = I(d.c[i]); K[0][i] = i ? (d.t[i] - d.t[i - 1]) / 60 - 1 : 0; K[1][i] = zz(o - pc); K[2][i] = zz(c - o); K[3][i] = h - Math.max(o, c); K[4][i] = Math.min(o, c) - l; K[5][i] = d.v ? Math.round(d.v[i]) : 0; pc = c; }
  const C = K.slice(0, d.v ? 6 : 5).map(varint), u = new Uint8Array(C.reduce((s, c) => s + c.length, 0)); let q = 0; for (const c of C) { u.set(c, q); q += c.length; } const r = { sym, tick: j.tick, step: 60, vk: 1, n, t0: d.t[0], o0: I(d.o[0]), len: C.map((c) => c.length), d: await deflate(u) };
  const x = await MB.decode(r); for (const k of ['t', 'o', 'h', 'l', 'c']) for (let i = 0; i < n; i++) if (x[k][i] !== d[k][i]) throw new Error(`jours : ${sym} ${k} différent au jour ${i}`); return r;
}
module.exports = { recent, daily, DAYS };
if (require.main === module) (async () => {
  const fs = require('fs'), path = require('path'), D = process.argv[2] || path.join(__dirname, '../app/data'), M = JSON.parse(fs.readFileSync(path.join(D, 'index.json'))).m; let total = 0;
  for (const s in M) for (const [step, f] of [[5, `${s}_5.json`], [1, `${s}_1_${M[s].years.at(-1)}.json`]]) { const t = JSON.stringify(await recent(JSON.parse(fs.readFileSync(path.join(D, f))), DAYS[step])); fs.writeFileSync(path.join(D, `${s}_${step}r.json`), t); total += t.length; }
  const J = { m: {} }; for (const s in M) J.m[s] = await daily(JSON.parse(fs.readFileSync(path.join(D, `${s}_5.json`))), s); const tj = JSON.stringify(J); fs.writeFileSync(path.join(D, 'jours.json'), tj); console.log(`jours.json : ${Math.round(tj.length / 1024)} Ko`);
  console.log(`${Object.keys(M).length * 2} petits fichiers prêts, ${Math.round(total / 1024)} Ko en tout`);
})().catch((e) => { console.error(e); process.exit(1); });
