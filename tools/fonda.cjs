// Robot de l'analyse du jour : lit les marchés, le calendrier économique et les titres politiques, puis écrit app/fonda/jour.json.
// Usage : node tools/fonda.cjs        Sans les marchés, rien n'est écrit. Sans le calendrier ou les titres, l'analyse sort quand même et la page le dit.
const fs = require('fs'), path = require('path'), J = path.join(__dirname, '../app/js/'), OUT = path.join(__dirname, '../app/fonda/jour.json');
globalThis.MB = require(J + 'data.js'); require(J + 'market.js'); require(J + 'fonda.js'); const F = MB.FD;
const get = async (u, o = {}) => { for (let i = 0; ; i++) try { const r = await fetch(u, { signal: AbortSignal.timeout(25000), ...o }); if (!r.ok) throw new Error(r.status + ' ' + new URL(u).host); return await r.text(); } catch (e) { if (i === 2) throw e; await new Promise((k) => setTimeout(k, 3000 * (i + 1))); } };
const CAL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json', NEWS = 'https://news-headlines.tradingview.com/v2/headlines?client=web&lang=fr&category=', FED = 'https://www.federalreserve.gov/feeds/press_monetary.xml';
const txt = (s) => String(s ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&#x27;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const web = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
const CUR = { USD: 'US', EUR: 'UE', GBP: 'UK', JPY: 'JP', CAD: 'CA', CHF: 'CH' };

// calendrier : annonces fortes et moyennes des monnaies de l'app
const calendar = (j) => j.filter((x) => CUR[x.country] && ['High', 'Medium', 'Holiday'].includes(x.impact)).map((x) => ({ t: Math.round(Date.parse(x.date) / 6e4), c: CUR[x.country], n: x.impact === 'Holiday' ? 'Jour férié' : txt(x.title).slice(0, 90), i: { High: 2, Medium: 1, Holiday: 0 }[x.impact], f: txt(x.forecast).slice(0, 16), p: txt(x.previous).slice(0, 16) })).filter((x) => Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
// titres, la même histoire une seule fois : ceux des dernières 24 heures (60 le lundi) qui touchent au moins un marché de l'app
const heads = (L, now) => { const o = [], W = (h) => new Set(h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z]{5,}|\d+/g) || []), same = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n >= 3 && n >= .5 * Math.min(a.size, b.size); }, max = (new Date(now * 6e4).getUTCDay() === 1 ? 60 : 24) * 60; for (const x of L.sort((a, b) => b.t - a.t)) { const w = W(x.h); if (!x.h || !x.u || x.t > now + 10 || now - x.t > max || F.PASSE.test(x.h) || o.some((y) => same(w, y.w))) continue; const s = F.topic(x.h), m = F.touch(x.h, s), e = F.sens(x.h, s); for (const q in e) m[q] ||= 1; if (!Object.keys(m).length) continue; o.push({ ...x, w, s: s || 'Marchés', m, e }); } 
  const keep = new Set([...Object.keys(F.MK).flatMap((k) => F.newsOf(o, k, 5)), ...['Conflits', 'Commerce', 'Banques centrales', 'Politique', 'Économie'].flatMap((s) => o.filter((x) => x.s === s).slice(0, 4))]); return o.filter((x) => keep.has(x)).map(({ w, ...x }) => x); }; // les plus utiles à chaque marché et à chaque sujet
const tv = (j) => (j.items || []).map((x) => ({ t: Math.floor(x.published / 60), h: txt(x.title).slice(0, 200), u: web(x.link || (x.storyPath ? 'https://fr.tradingview.com' + x.storyPath : '')), from: txt(x.source).slice(0, 40) }));
const rss = (x, from) => [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => { const f = (k) => txt(m[1].match(new RegExp(`<${k}[^>]*>([\\s\\S]*?)</${k}>`))?.[1]); return { t: Math.floor(Date.parse(f('pubDate')) / 6e4), h: f('title').slice(0, 200), u: web(f('link')), from }; }).filter((y) => Number.isFinite(y.t));

async function run() {
  const now = Math.floor(Date.now() / 6e4), day = new Date(now * 6e4).toISOString().slice(0, 10), { D, px, C } = F.read(JSON.parse(await get(F.URL, { method: 'POST', body: F.body() })));
  if (Object.keys(F.all(D, C)).length < 6) throw new Error('Trop peu de marchés lisibles : ' + Object.keys(D).join(', '));
  const miss = [], tr = async (n, f) => { try { const v = await f(); if (!v.length) throw new Error('vide'); return v; } catch (e) { miss.push(n); console.log(`Pas de ${n} : ${e.message}`); return []; } };
  const ev = await tr('calendrier', async () => calendar(JSON.parse(await get(CAL)))), L = (await Promise.all([...['economic', 'forex', 'index', 'crypto'].map((c) => tr('titres ' + c, async () => tv(JSON.parse(await get(NEWS + c))))), tr('titres Fed', async () => rss(await get(FED), 'Réserve fédérale'))])).flat();
  let old = {}; try { old = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { /* premier passage */ }
  const nw = heads(L, now), B = F.all(D, C, nw), H = F.keep(old.H, day, px, B), o = { v: 1, at: now, day, D, C, B, ev, nw, miss, H };
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(o)); console.log(`${day} : ` + Object.entries(B).map(([k, r]) => `${k} ${r.b > 0 ? 'bullish' : r.b < 0 ? 'bearish' : 'neutre'} (${r.n})`).join(', ') + ` ; ${ev.length} annonces, ${nw.length} titres`);
}
module.exports = { calendar, heads, tv, rss };
if (require.main === module) run().catch((e) => { console.error(e.message); process.exit(1); });
