// Analyse fondamentale du jour : biais bullish, bearish ou neutre par marché. Calcul seulement, le même pour le robot (tools/fonda.cjs) et pour la page (js/fondapage.js).
// La note réunit 3 parts : les moteurs (taux, dollar, peur, pétrole) pour moitié, le chart du marché, et le sens des nouvelles quand il est clair. Règles fixes, sans IA.
(function (g) {
  'use strict';
  const MB = g.MB, F = MB.FD = {};
  // moteurs : symboles TradingView, unité (pb = points de base, % = variation), mouvement habituel sur 2 séances et sur 1 semaine
  F.DRV = {
    us10: { n: 'Taux US 10 ans', s: ['TVC:US10Y'], u: 'pb', d: 8, w: 13 }, us2: { n: 'Taux US 2 ans', s: ['TVC:US02Y'], u: 'pb', d: 8, w: 13 },
    dxy: { n: 'Dollar (DXY)', s: ['TVC:DXY'], u: '%', d: .6, w: 1 }, vix: { n: 'Peur des marchés (VIX)', s: ['TVC:VIX'], u: '%', d: 9, w: 14 }, oil: { n: 'Pétrole (WTI)', s: ['TVC:USOIL'], u: '%', d: 3, w: 5 },
    eur: { n: 'Taux 2 ans, Allemagne moins US', s: ['TVC:DE02Y', 'TVC:US02Y'], u: 'pb', d: 7, w: 12 }, gbp: { n: 'Taux 2 ans, Royaume-Uni moins US', s: ['TVC:GB02Y', 'TVC:US02Y'], u: 'pb', d: 8, w: 13 },
    cad: { n: 'Taux 2 ans, US moins Canada', s: ['TVC:US02Y', 'TVC:CA02Y'], u: 'pb', d: 7, w: 11 }, chf: { n: 'Taux 2 ans, US moins Suisse', s: ['TVC:US02Y', 'TVC:CH02Y'], u: 'pb', d: 8, w: 13 }, jpy: { n: 'Taux 2 ans, Royaume-Uni moins Japon', s: ['TVC:GB02Y', 'TVC:JP02Y'], u: 'pb', d: 8, w: 13 }
  };
  // marché : prix de référence, puis [moteur, poids]. Poids positif : le moteur monte, le marché monte
  F.MK = {
    XAUUSD: ['OANDA:XAUUSD', [['us10', -3], ['dxy', -3], ['vix', 1.5]]], US100: ['PEPPERSTONE:NAS100', [['us10', -3], ['vix', -3], ['dxy', -1]]], SP500: ['SP:SPX', [['us10', -2], ['vix', -3.5], ['dxy', -1]]],
    BTCUSD: ['BITSTAMP:BTCUSD', [['vix', -2], ['dxy', -2], ['us10', -1.5]]], EURUSD: ['OANDA:EURUSD', [['eur', 4], ['vix', -1]]], GBPUSD: ['OANDA:GBPUSD', [['gbp', 4], ['vix', -1.5]]],
    GBPJPY: ['OANDA:GBPJPY', [['jpy', 3], ['vix', -2.5]]], USDCAD: ['OANDA:USDCAD', [['cad', 3], ['oil', -2], ['vix', 1]]], USDCHF: ['OANDA:USDCHF', [['chf', 3], ['vix', -1.5]]]
  };
  F.URL = 'https://scanner.tradingview.com/global/scan'; F.MIN = 20; F.FORT = 50;
  F.body = () => JSON.stringify({ symbols: { tickers: [...new Set([...Object.values(F.DRV).flatMap((d) => d.s), ...Object.values(F.MK).map((m) => m[0])])] }, columns: ['close', 'close[2]', 'Perf.W', 'EMA20', 'EMA50', 'high[1]', 'low[1]'] });
  const r2 = (x) => Math.round(x * 100) / 100, ok = Number.isFinite;
  // réponse de TradingView → { valeur, 2 séances, 1 semaine, force de -1 à 1 } pour chaque moteur
  F.read = (j) => {
    const Q = {}, C = {}; for (const x of j?.data || []) { const [c, b, w] = x.d; if (ok(c) && c > 0) Q[x.s] = [c, ok(b) ? b : null, ok(w) && w > -100 ? c / (1 + w / 100) : null]; }
    const D = {}, px = {};
    for (const [k, d] of Object.entries(F.DRV)) {
      const L = d.s.map((s) => Q[s]); if (L.some((q) => !q || q[1] == null || q[2] == null)) continue;
      const at = (i) => L.length > 1 ? L[0][i] - L[1][i] : L[0][i], mv = (i) => d.u === 'pb' ? (at(0) - at(i)) * 100 : (at(0) / at(i) - 1) * 100, a = mv(1), b = mv(2);
      D[k] = { v: r2(at(0)), p: r2(at(1)), d: r2(a), w: r2(b), s: r2(Math.tanh(.4 * a / d.d + .4 * b / d.w)) };
    }
    for (const [k, m] of Object.entries(F.MK)) if (Q[m[0]]) { px[k] = Q[m[0]][0]; const [e, f, h, l] = j.data.find((x) => x.s === m[0]).d.slice(3); if ([e, f, h, l].every((v) => ok(v) && v > 0) && h > l) C[k] = [px[k], e, f, h, l]; }
    return { D, px, C };
  };
  // part des moteurs, de -100 à 100. S'il manque plus d'un tiers du poids, pas de note
  F.fond = (sym, D) => { const W = F.MK[sym][1], all = W.reduce((a, x) => a + Math.abs(x[1]), 0), on = W.filter((x) => D[x[0]]), sum = on.reduce((a, x) => a + Math.abs(x[1]), 0); if (sum < all * .66) return null; return { n: Math.round(on.reduce((a, [k, w]) => a + w * D[k].s, 0) / sum * 100), P: on.map(([k, w]) => [k, Math.round(w * D[k].s / sum * 100)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])) }; };
  // part du chart en journée : prix contre EMA 20, EMA 20 contre EMA 50, et place dans la bougie d'hier (au-dessus du haut, dedans, sous le bas)
  F.chart = (c) => { if (!c) return null; const [p, e, f, h, l] = c, R = h - l; return Math.round((.35 * Math.tanh((p - e) / R) + .35 * Math.tanh((e - f) / R) + .3 * (p > h ? 1 : p < l ? -1 : (p - l) / R - .5)) * 100); };
  // part des nouvelles : somme des titres dont le sens est clair pour ce marché
  F.press = (L, sym) => { const V = (L || []).map((x) => x.e?.[sym]).filter(Boolean); return V.length < 2 ? null : Math.round(Math.tanh(V.reduce((a, b) => a + b, 0) / 4) * 100); };
  F.PART = { f: ['Taux, dollar, peur', .5], c: ['Chart', .3], n: ['Nouvelles', .2] };
  F.score = (sym, D, C, L) => {
    const f = F.fond(sym, D); if (!f) return null; const Z = { f: f.n, c: F.chart(C?.[sym]), n: F.press(L, sym) }, on = Object.entries(Z).filter((x) => x[1] != null), sum = on.reduce((a, [k]) => a + F.PART[k][1], 0), n = Math.round(on.reduce((a, [k, v]) => a + v * F.PART[k][1], 0) / sum), b = n >= F.MIN ? 1 : n <= -F.MIN ? -1 : 0;
    const same = on.every(([, v]) => v * b > 0), against = on.some(([, v]) => v * b <= -F.MIN); // confiance : force de la note et accord entre les parts
    return { n, b, P: f.P, Z, g: !b && on.every(([, v]) => Math.abs(v) < 25) ? 1 : 0, k: !b ? 0 : Math.abs(n) >= F.FORT && same && on.length > 1 ? 2 : Math.abs(n) >= 35 && !against ? 1 : 0 };
  };
  F.all = (D, C, L) => Object.fromEntries(Object.keys(F.MK).map((k) => [k, F.score(k, D, C, L)]).filter((x) => x[1]));
  // ---- rapport du robot, en arabe, dans l'ordre du modèle d'anass. Des phrases fixes remplies avec les chiffres du jour
  const lr = (x) => `\u2066${x}\u2069`, et = (L) => L.join(' و'), maj = (x) => x + '.', // lr : un nombre ou un nom latin garde son sens dans une phrase arabe
    AR = { us10: 'عوائد السندات الأمريكية لأجل 10 سنوات', us2: 'عوائد السندات الأمريكية لأجل سنتين', dxy: 'مؤشر الدولار ' + lr('DXY'), vix: 'مؤشر الخوف ' + lr('VIX'), oil: 'النفط ' + lr('WTI'), eur: 'فارق عوائد السنتين بين ألمانيا وأمريكا', gbp: 'فارق عوائد السنتين بين بريطانيا وأمريكا', cad: 'فارق عوائد السنتين بين أمريكا وكندا', chf: 'فارق عوائد السنتين بين أمريكا وسويسرا', jpy: 'فارق عوائد السنتين بين بريطانيا واليابان' };
  const DIR = { us10: ['العوائد الأمريكية ترتفع', 'العوائد الأمريكية تنخفض'], us2: ['العوائد الأمريكية ترتفع', 'العوائد الأمريكية تنخفض'], dxy: ['الدولار يرتفع', 'الدولار ينخفض'], vix: ['الخوف يرتفع في الأسواق', 'الأسواق أكثر هدوءاً'], oil: ['النفط يرتفع', 'النفط ينخفض'], eur: ['العوائد الألمانية تتقدم على الأمريكية', 'العوائد الأمريكية تتقدم على الألمانية'], gbp: ['العوائد البريطانية تتقدم على الأمريكية', 'العوائد الأمريكية تتقدم على البريطانية'], cad: ['العوائد الأمريكية تتقدم على الكندية', 'العوائد الكندية تتقدم على الأمريكية'], chf: ['العوائد الأمريكية تتقدم على السويسرية', 'العوائد السويسرية تتقدم على الأمريكية'], jpy: ['العوائد البريطانية تتقدم على اليابانية', 'العوائد اليابانية تتقدم على البريطانية'] };
  F.AR = AR; const say = (k, D) => Math.abs(D[k].s) < .15 ? null : DIR[k][D[k].s > 0 ? 0 : 1], sgn = (v, d, u) => lr((v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v).toFixed(d) + u), val = (k, v) => lr(v.toFixed(2) + (F.DRV[k].u === 'pb' && F.DRV[k].s.length === 1 ? '%' : ''));
  F.why = (r, D) => { const P = r.P.filter(([k, v]) => Math.abs(v) >= 5 && say(k, D)), T = (sg) => P.filter((x) => Math.sign(x[1]) === sg).map((x) => say(x[0], D)), a = T(1), b = T(-1); return !P.length ? ['العوائد والدولار والخوف: حركة ضعيفة، لا ضغط واضح.'] : [a.length && `داعم للصعود: ${maj(et(a))}`, b.length && `ضاغط نحو الهبوط: ${maj(et(b))}`].filter(Boolean); };
  F.nums = (r, D) => [...new Set([...(D.dxy ? ['dxy'] : []), ...(D.us10 ? ['us10'] : []), r.P[0][0]])].map((k) => { const q = D[k], pb = F.DRV[k].u === 'pb', f = (v) => pb ? sgn(v / 100, 2, '') + ' نقطة' : sgn(v, 1, '%'); return `${AR[k]} عند ${val(k, q.v)}: ${f(q.d)} في جلستين، ${f(q.w)} في أسبوع.`; });
  F.trend = (c) => { if (!c) return 'الشارت: غير متاح اليوم.'; const [p, e, f, h, l] = c, u = p > e, v = e > f; return `الشارت اليومي: ${u && v ? 'اتجاه صاعد' : !u && !v ? 'اتجاه هابط' : u ? 'ارتداد داخل اتجاه هابط' : 'تراجع داخل اتجاه صاعد'}، والسعر ${p > h ? 'فوق قمة أمس' : p < l ? 'تحت قاع أمس' : 'داخل نطاق أمس'}.`; };
  // politique : ce que disent les titres du jour pour ce marché, par sujet, avec les pays et les thèmes cités
  const LIEU = [[/iran|ormuz|hormuz/i, 'إيران'], [/chin|p[ée]kin/i, 'الصين'], [/canad/i, 'كندا'], [/ukrain/i, 'أوكرانيا'], [/russi/i, 'روسيا'], [/isra[eë]l|gaza/i, 'إسرائيل'], [/cuba/i, 'كوبا'], [/ta[iï]wan/i, 'تايوان'], [/mexi/i, 'المكسيك'], [/br[ée]sil/i, 'البرازيل'], [/union europ|\bue\b|zone euro/i, 'أوروبا'], [/japon/i, 'اليابان'], [/cuivre/i, 'النحاس'], [/puces|semi-?conduct/i, 'الرقائق'], [/automobile|voiture/i, 'السيارات'], [/p[ée]trole|\bopep\b/i, 'النفط'], [/\bfed\b|r[ée]serve f[ée]d[ée]rale/i, 'الفيدرالي'], [/trump|maison blanche/i, 'ترامب']], SAR = { Conflits: 'التوترات والحروب', Commerce: 'الرسوم والتجارة', 'Banques centrales': 'البنوك المركزية', Politique: 'السياسة' };
  const nb1 = (n) => n === 1 ? 'خبر واحد' : n === 2 ? 'خبران' : `${n} أخبار`;
  F.geo = (L, sym) => { const o = []; for (const [s, a] of Object.entries(SAR)) { const V = (L || []).filter((x) => x.s === s && x.m?.[sym]); if (!V.length) continue; const W = LIEU.filter((q) => V.some((x) => q[0].test(x.h))).map((q) => q[1]).slice(0, 4), e = V.reduce((z, x) => z + (x.e?.[sym] || 0), 0); o.push(`${a}: ${nb1(V.length)}${W.length ? ` (${W.join('، ')})` : ''}. ${e > 0 ? 'التأثير المحتمل: داعم للصعود.' : e < 0 ? 'التأثير المحتمل: ضاغط نحو الهبوط.' : 'التأثير: غير مؤكد.'}`); } return o.length ? o : ['لا يوجد خبر سياسي مهم مؤكد لهذا السوق اليوم.']; };
  // ce qui confirme le biais, ce qui l'annule : des niveaux et des faits à surveiller, jamais une entrée
  F.plan = (r, D, c, fx) => {
    const x = (v) => lr(fx(v)), P = r.P.find(([k, v]) => D[k] && v && (!r.b || Math.sign(v) === r.b)), q = P && D[P[0]], hi = q && q.v >= q.p, o = [], no = [];
    if (!r.b) return { ok: [c ? `فوق ${x(c[3])} (قمة أمس) يميل السوق للصعود، وتحت ${x(c[4])} (قاع أمس) يميل للهبوط.` : 'انتظار حركة واضحة.'], no: ['لا يوجد تحيز لإبطاله: الأفضل انتظار خروج واضح أو خبر قوي.'] };
    if (c) { if (r.b > 0) { o.push(`${c[0] < c[4] ? 'عودة السعر' : 'بقاء السعر'} فوق ${x(c[4])} (قاع أمس)، ثم تجاوز ${x(c[3])} (قمة أمس).`); no.push(`إغلاق يومي تحت ${x(Math.min(c[4], c[1]))}.`); } else { o.push(`${c[0] > c[3] ? 'عودة السعر' : 'بقاء السعر'} تحت ${x(c[3])} (قمة أمس)، ثم كسر ${x(c[4])} (قاع أمس).`); no.push(`إغلاق يومي فوق ${x(Math.max(c[3], c[1]))}.`); } }
    if (P) { o.push(`بقاء ${AR[P[0]]} ${hi ? 'فوق' : 'تحت'} ${val(P[0], q.p)}.`); no.push(`عودة ${AR[P[0]]} ${hi ? 'تحت' : 'فوق'} ${val(P[0], q.p)}، مستواه قبل جلستين.`); } return { ok: o, no };
  };
  F.day = (D) => { const L = ['dxy', 'us10', 'vix', 'oil'].filter((k) => D[k] && say(k, D)).map((k) => say(k, D)); if (!L.length) return 'يوم هادئ: الدولار والعوائد والخوف والنفط بحركة ضعيفة.'; const v = D.vix?.s || 0, u = D.us10?.s || 0, x = D.dxy?.s || 0; return maj(et(L)) + ' ' + (v > .3 ? 'أجواء حذر: الأصول الخطرة (المؤشرات والبيتكوين) تحت الضغط.' : v < -.3 ? 'أجواء ثقة: الأصول الخطرة (المؤشرات والبيتكوين) مدعومة.' : u > .3 && x > .3 ? 'العوائد والدولار يرتفعان معاً: ضغط على الذهب والمؤشرات.' : u < -.3 && x < -.3 ? 'العوائد والدولار ينخفضان معاً: دعم للذهب والمؤشرات.' : 'لا يوجد اتجاه قوي لكل الأسواق.'); };
  // ---- suivi : le premier biais de chaque jour est gardé, puis comparé au prix du premier passage suivant
  F.keep = (H, day, px, B) => { H = (H || []).map((x) => ({ ...x })); const last = H.at(-1); if (last?.d === day) return H; if (last && !last.q) last.q = Object.fromEntries(Object.entries(last.p).filter(([k]) => px[k]).map(([k]) => [k, px[k]])); H.push({ d: day, p: px, b: Object.fromEntries(Object.entries(B).map(([k, r]) => [k, r.b])) }); return H.slice(-120); };
  F.juste = (H, sym) => { let n = 0, w = 0; for (const x of H || []) if (x.q) for (const [k, b] of Object.entries(x.b)) { if (sym && k !== sym || !b || !x.q[k] || !x.p[k] || x.q[k] === x.p[k]) continue; n++; if (Math.sign(x.q[k] - x.p[k]) === b) w++; } return { n, w }; };
  // ---- titres de presse : sujet par mots-clés, le reste est laissé de côté
  const SUJ = [['Commerce', /droits? de douane|tari[f]fs?\b|sanctions?|embargo|surtaxes?|interdi\w* .{0,30}(vente|exportation)|guerre commerciale|trade (war|deal|talks)|exportations?|export (ban|control)/i], ['Conflits', /guerre|\bwar\b|missile|frappes?\b|\bstrikes?\b|(?<!cyber)attaque|\battack|g[ée]opolitique|geopolitical|cessez-le-feu|ceasefire|militaire|military|otan|\bnato\b|ukrain|russi|iran|cuba|isra[eë]l|gaza|ormuz|hormuz|ta[iï]wan|cor[ée]e du nord|north korea/i], ['Banques centrales', /\bfed\b|\bfomc\b|federal reserve|r[ée]serve f[ée]d[ée]rale|powell|\bbce\b|\becb\b|lagarde|banque d.angleterre|bank of england|\bboe\b|banque du japon|bank of japan|\bboj\b|taux directeurs?|(interest|policy) rates?|rate (cut|hike)/i], ['Politique', /trump|maison[ -]blanche|white house|congr[eè]s|congress|s[ée]nat|shutdown|(?<![a-zé])[ée]lections?\b|pr[ée]sidentielle|parlement|parliament|premier ministre|prime minister|budget/i], ['Économie', /inflation|\bcpi\b|\bipc\b|emploi|ch[oô]mage|payrolls|unemployment|\bpib\b|\bgdp\b|r[ée]cession|p[ée]trole|\bopec\b|\bopep\b|crude|dette|\bdebt\b|treasur(y|ies)|obligations?/i]];
  F.topic = (t) => /cyberattaque|piratage|hack/i.test(t) ? null : SUJ.find((x) => x[1].test(t))?.[0] || null;
  // marchés touchés par un titre : 2 = nommé dans le titre, 1 = touché par le sujet
  const NOM = { XAUUSD: /\bor\b|\bonce\b|\bgold\b|m[ée]taux pr[ée]cieux|bullion/i, US100: /nasdaq|nvidia|apple|microsoft|\btech|semi-?conducteurs?|chips?\b|intelligence artificielle|wall street/i, SP500: /s&p|wall street|dow jones|actions am[ée]ricaines|us stocks/i, BTCUSD: /bitcoin|\bbtc\b|crypto/i, EURUSD: /\beuro?\b(?!-?obligation)|zone euro|eurozone|\bbce\b|\becb\b|lagarde|eur\/usd|allemagne|allemande?s?\b/i, GBPUSD: /livre sterling|sterling|\bgbp\b|banque d.angleterre|bank of england|\bboe\b|royaume-uni|britannique/i, GBPJPY: /\byen\b|banque du japon|bank of japan|\bboj\b|japon|livre sterling|sterling|banque d.angleterre|bank of england|royaume-uni|britannique/i, USDCAD: /canad|\bcad\b|p[ée]trole|\bopep\b|\bopec\b|crude|\bbrent\b|\bwti\b/i, USDCHF: /suisse|\bchf\b|\bbns\b|\bsnb\b/i };
  const USA = /\bfed\b|\bfomc\b|federal reserve|r[ée]serve f[ée]d[ée]rale|powell|\ble dollar\b|dollar am[ée]ricain|treasur|(rendements?|inflation|emploi|ch[oô]mage) .{0,30}([ée]tats-unis|am[ée]ricain)|am[ée]ricaines?.{0,20}(emploi|inflation)|payrolls|^usa-/i, POL = /trump|maison[ -]blanche|white house|congr[eè]s am[ée]ricain/i, TOUS = Object.keys(F.MK), DOL = TOUS.filter((k) => k !== 'GBPJPY');
  F.touch = (h, s) => { const o = {}; if (USA.test(h)) for (const k of DOL) o[k] = 1; if (POL.test(h)) for (const k of ['XAUUSD', 'US100', 'SP500']) o[k] = 1; if (s === 'Conflits') for (const k of ['XAUUSD', 'US100', 'SP500', 'BTCUSD', 'USDCHF']) o[k] = 1; if (s === 'Commerce') for (const k of ['US100', 'SP500', 'XAUUSD']) o[k] = 1; for (const k of TOUS) if (NOM[k].test(h)) o[k] = 2; return o; };
  // sens d'un titre : 1 pousse le marché vers le haut, -1 vers le bas. Seulement des cas clairs ; dans le doute, rien
  const FEU = /guerre|\bwar\b|missile|frappes?\b|\bstrikes?\b|attaque(?! informatique)|attack|menace|riposte|bombarde|explosion|escalade|crainte|tensions?/i, PAIX = /cessez-le-feu|ceasefire|tr[êe]ve|accord de paix|peace|d[ée]sescalade|apais|[ée]carte|exclut de nouvelles frappes|rel[âa]ti/i, TAXE = /impose|rel[eè]v|renforce|hausse|augment|menace|interdi|riposte|nouveaux? droits|nouvelles? (taxes?|surtaxes?)|raise|threat/i, DOUX = /accord|suspend|all[eè]ge|baisse|r[ée]dui|report|exempt|supprime|tr[êe]ve|deal|pause/i;
  const DUR = /hausses? (des|de) taux|rel[eè]ve(ment)? (ses|des|de|les|son) taux|taux [ée]lev[ée]s|fed ferme|rate hikes?|hawkish|inflation (plus forte|acc[ée]l[eè]re|repart|remonte)|rendements? .{0,25}(hausse|montent|grimpe)|hausse des rendements/i, MOU = /baisses? (des|de) taux|(abaisse|r[ée]duit|baisse) (ses|les|son) taux|assouplissement|rate cuts?|dovish|inflation (ralentit|recule|plus faible|se calme)|baisse des rendements/i, PASSE = F.PASSE = /\ben 20\d\d\b|bilan|sur (toute )?l.ann[ée]e|(pertes?|hausses?|baisses?|performance) annuelles?|ann[ée]e 20\d\d|r[ée]capitulatif|pr[ée]vision/i;
  F.sens = (h, s) => {
    const o = {}, add = (v, L) => { for (const [k, w] of Object.entries(L)) o[k] = (o[k] || 0) + v * w; }; if (PASSE.test(h)) return o;
    const geo = /iran|isra[eë]l|ukrain|russi|cuba|ta[iï]wan|cor[ée]e du nord|ormuz|hormuz|moyen-orient|middle east|missile|g[ée]opolitique/i.test(h), fear = { XAUUSD: 1, US100: -1, SP500: -1, BTCUSD: -1, GBPJPY: -1, USDCHF: -1 }, x = FEU.test(h), y = PAIX.test(h); if (geo && x !== y) add(x ? 1 : -1, fear);
    if (s === 'Commerce' && /droits? de douane|surtaxe|tari[f]fs?\b|taxes?\b|interdi|puces|trade/i.test(h)) { const a = TAXE.test(h), b = DOUX.test(h); if (a !== b) add(a ? .5 : -.5, { US100: -1, SP500: -1, XAUUSD: 1, ...(/canad/i.test(h) ? { USDCAD: 1 } : {}) }); }
    const a = DUR.test(h), b = MOU.test(h); if (a !== b) { const v = a ? 1 : -1; if (/\bbce\b|\becb\b|lagarde|zone euro/i.test(h)) add(v, { EURUSD: 1 }); else if (/banque d.angleterre|bank of england|\bboe\b/i.test(h)) add(v, { GBPUSD: 1, GBPJPY: 1 }); else if (/banque du japon|bank of japan|\bboj\b/i.test(h)) add(v, { GBPJPY: -1 }); else if (USA.test(h)) add(v, { XAUUSD: -1, US100: -1, SP500: -1, BTCUSD: -1, EURUSD: -1, GBPUSD: -1, USDCAD: 1, USDCHF: 1 }); }
    for (const k in o) { o[k] = Math.max(-1, Math.min(1, o[k])); if (!o[k]) delete o[k]; } return o;
  };
  const poids = (x, k) => x.m[k] * 2 + (x.e?.[k] ? 2 : 0) + (/reuters|afp|fédérale/i.test(x.from) ? 1 : 0);
  F.newsOf = (L, sym, n = 4) => (L || []).filter((x) => x.m?.[sym]).sort((a, b) => poids(b, sym) - poids(a, sym) || b.t - a.t).slice(0, n);
  // risque du jour : annonce forte aujourd'hui, peur élevée, tension politique. 0 faible, 1 moyen, 2 élevé
  F.risk = (sym, D, E, L) => Math.min(2, (E.some((x) => x.i > 1) ? 1 : 0) + (D.vix?.v >= 22 || D.vix?.d > 10 ? 1 : 0) + ((L || []).filter((x) => x.m?.[sym] && x.e?.[sym] && (x.s === 'Conflits' || x.s === 'Commerce')).length >= 2 ? 1 : 0));
  // annonces du calendrier qui comptent pour un marché : ses monnaies, et les États-Unis pour l'or, les indices et le Bitcoin
  const PAYS = { EURUSD: ['UE', 'US'], GBPUSD: ['UK', 'US'], GBPJPY: ['UK', 'JP'], USDCAD: ['US', 'CA'], USDCHF: ['US', 'CH'] };
  F.evOf = (L, sym) => (L || []).filter((x) => (PAYS[sym] || ['US']).includes(x.c));
  // rapport écrit chaque matin par Claude (tâche planifiée) : forme contrôlée ici avant la mise en ligne et avant l'affichage. Rend la liste des erreurs
  F.RB = { bullish: 1, bearish: -1, neutral: 0, range: 0 };
  F.rapport = (o) => {
    const E = [], tx = (v, n, max) => { if (typeof v !== 'string' || !v.trim() || v.length > max) E.push(`${n} : texte de 1 à ${max} caractères attendu`); }, li = (L, n) => { if (!Array.isArray(L) || !L.length || L.length > 6) E.push(`${n} : liste de 1 à 6 textes attendue`); else L.forEach((x, i) => tx(x, `${n}[${i}]`, 400)); };
    if (!o || typeof o !== 'object') return ['fichier vide']; if (!/^20\d\d-\d\d-\d\d$/.test(o.day || '')) E.push('day : AAAA-MM-JJ attendu'); if (!Number.isInteger(o.at)) E.push('at : minutes depuis 1970 attendues'); if (o.note != null) tx(o.note, 'note', 400);
    for (const k of ['XAUUSD', 'US100']) { const m = o.m?.[k]; if (!m) { E.push(k + ' manque'); continue; } if (!Object.hasOwn(F.RB, m.b)) E.push(k + '.b : bullish, bearish, neutral ou range'); for (const q of ['k', 'risque']) if (![0, 1, 2].includes(m[q])) E.push(`${k}.${q} : 0, 1 ou 2`); for (const q of ['moteurs', 'geo', 'ok', 'no', 'heures']) li(m[q], `${k}.${q}`); tx(m.ny, k + '.ny', 200); }
    if (!Array.isArray(o.src) || o.src.length < 2 || o.src.length > 15) E.push('src : 2 à 15 sources attendues'); else o.src.forEach((x, i) => { tx(x?.n, `src[${i}].n`, 120); if (!/^https:\/\/[^\s"'<>]+$/.test(x?.u || '')) E.push(`src[${i}].u : lien https attendu`); }); return E;
  };
  // prochains rendez-vous connus par l'app (FOMC, NFP, CPI, BCE, BoE), sans Internet
  F.next = (t, days = 14) => MB.newsBetween(t, t + days * 1440);
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
