// outils de dessin, menus du chart, plusieurs charts et indicateurs. Usage : node charts-et-outils.cjs [pc|tel]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), tel = process.argv[2] === 'tel';
(async () => {
  const b = await chromium.launch(); for (const f of ['page-outils.js', 'page-charts.js', 'page-indicateurs.js', 'page-chargement.js', 'page-codes.js', 'page-editeur.js', 'page-dessins.js', 'page-panneau.js', 'page-live.js', 'page-alertes.js']) {
    const c = await b.newContext(tel ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } }), p = await c.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto('http://localhost:8123/'); await p.waitForFunction(() => window.App && App.bars && !document.getElementById('splash')); console.log(await p.evaluate(fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/^[\s\S]*?setTimeout\(r, ms\)\);\n/, 'window.__w = (ms) => new Promise((r) => setTimeout(r, ms));\n'))); await c.close();
  } await b.close();
})().catch((e) => { console.log('FAIL', e.message.slice(0, 400)); process.exit(1); });