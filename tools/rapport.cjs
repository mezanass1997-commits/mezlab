// Contrôle le rapport du matin avant sa mise en ligne : node tools/rapport.cjs FICHIER [--jour]   (--jour : il doit dater d'aujourd'hui)
const fs = require('fs'), path = require('path'), J = path.join(__dirname, '../app/js/');
globalThis.MB = require(J + 'data.js'); require(J + 'market.js'); require(J + 'fonda.js');
let o = null; try { o = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); } catch (e) { console.error('Fichier illisible : ' + e.message); process.exit(1); }
const E = MB.FD.rapport(o); if (process.argv.includes('--jour') && o.day !== new Date().toISOString().slice(0, 10)) E.push('day : ce rapport n’est pas celui d’aujourd’hui');
if (E.length) { console.error(E.join('\n')); process.exit(1); } console.log(`Rapport du ${o.day} correct.`);
