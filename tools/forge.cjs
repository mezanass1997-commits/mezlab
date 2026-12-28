// Écrit app/data/forge.json : tous les trades des règles retenues (MB.FORGE_OK, app/js/forge.js) sur les 9 marchés, avec les dernières bougies.
// usage : node tools/forge.cjs app/data     Lancé à chaque mise en ligne (.github/workflows/pages.yml). Ce fichier ne va pas dans git : il se refait toujours.
const fs = require('fs'), path = require('path'), J = path.join(__dirname, '../app/js/'); globalThis.MB = require(J + 'data.js'); for (const f of ['fasttime', 'sources', 'engine', 'backtest', 'analysis', 'market', 'broker', 'report', 'firms', 'params', 'optim', 'idees', 'forge']) require(J + f + '.js'); // le même ordre que l'app
// read : donne le texte d'un fichier de bougies
async function build(read) {
  const o = await MB.forgeData(async (s) => MB.decode(JSON.parse(read(s + '_5.json'))), Object.keys(MB.MARKETS));
  for (const [i, x] of MB.FORGE_OK.entries()) { const n = Object.values(o.R[i].M).reduce((a, m) => a + m.L.length / 4, 0); if (n < 1000) throw new Error(`${x.id} : ${n} trades seulement`); } return o;
}
module.exports = { build };
if (require.main === module) (async () => {
  const D = process.argv[2] || path.join(__dirname, '../app/data'), t = JSON.stringify(await build((f) => fs.readFileSync(path.join(D, f), 'utf8'))); fs.writeFileSync(path.join(D, 'forge.json'), t); console.log(`forge.json : ${Math.round(t.length / 1024)} Ko`);
})().catch((e) => { console.error(e); process.exit(1); });
