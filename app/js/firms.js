// Prop firms : règles et prix lus le 25 décembre 2026, et simulation de tes vrais trades sur chaque plan. Calcul seulement.
(function (g) {
  'use strict';
  const MB = g.MB, D = '25/12/2026';
  // ma : le Maroc. 'list' = la firme publie une liste de pays refusés et le Maroc n'y est pas ; 'none' = pas de liste publiée. me : dans la liste envoyée par l'utilisateur. via : règles et prix lus sur propanalyse.com, le site de la firme refuse la lecture automatique ou n'a pas été lu
  MB.FIRMS = {
    ftmo: { n: 'FTMO', me: 1, ma: 'none', url: 'https://ftmo.com/en/comparison-table/', from: 2015 },
    fnext: { n: 'FundedNext', me: 1, ma: 'list', url: 'https://help.fundednext.com/en/', from: 2022 },
    fpips: { n: 'FundingPips', me: 1, ma: 'list', url: 'https://fundingpips.com/', from: 2022, via: 1 },
    the5: { n: 'The5ers', ma: 'list', url: 'https://the5ers.com/high-stakes/', from: 2016 },
    e8: { n: 'E8 Markets', me: 1, ma: 'list', url: 'https://help.e8markets.com/en/', from: 2021 },
    alpha: { n: 'Alpha Capital', me: 1, ma: 'list', url: 'https://help.alphacapitalgroup.uk/en/', from: 2021 },
    blue: { n: 'Blue Guardian', me: 1, ma: 'list', url: 'https://blueguardian.com/faq', from: 2021 },
    bright: { n: 'BrightFunded', ma: 'list', url: 'https://brightfunded.com/', from: 2023 },
    cti: { n: 'City Traders Imperium', ma: 'list', url: 'https://citytradersimperium.com/', from: 2018 },
    fxify: { n: 'FXIFY', ma: 'list', url: 'https://fxify.com/', from: 2023, via: 1 },
    pit: { n: 'The Trading Pit', me: 1, ma: 'list', url: 'https://propanalyse.com/firms/the-trading-pit/', from: 2022, via: 1 },
    hola: { n: 'Hola Prime', me: 1, ma: 'list', url: 'https://propanalyse.com/firms/hola-prime/', from: 2024, via: 1 },
    moneta: { n: 'Moneta Funded', me: 1, ma: 'list', url: 'https://propanalyse.com/firms/moneta-funded/', from: 2026, via: 1 },
    fpro: { n: 'FunderPro', me: 1, ma: 'none', url: 'https://propanalyse.com/firms/funderpro/', from: 2023, via: 1, warn: 'Des traders signalent des paiements refusés (Trustpilot, PropAnalyse). Vérifie bien avant de payer.' }
  };
  // st : objectifs de chaque phase en % (vide = compte financé tout de suite). day / max : pertes max en % ; ref : base de la perte du jour (b = solde, m = le plus haut entre solde et équité)
  // dd : s = fixe, b = suit le plus haut solde, e = suit le solde de fin de journée, q = suit l'équité ; lock : s'arrête au solde de départ ; clo : seules les pertes fermées comptent
  // dn / dp : jours minimum (dp = jours gagnants d'au moins 0,5 %) ; best : meilleur jour max en % du profit (éval) ; fbest : idem en financé ; we : week-end permis en financé ; sp : part des gains ; p1 / cyc : jours avant le 1er paiement / entre deux
  const P = (f, n, st, day, max, dd, o, c) => ({ id: f + ':' + n, f, n, st, day, max, dd, ref: 'b', we: true, sp: 80, p1: 14, cyc: 14, dn: 0, ...o, c });
  MB.PLANS = [
    P('ftmo', '2-Step', [10, 5], 5, 10, 's', { dn: 4, refund: 1, note: 'Choisis le type « Swing » pour garder tes trades le week-end.', cur: '€' }, { 10: 89, 25: 250, 50: 345, 100: 540, 200: 1080 }),
    P('ftmo', '1-Step', [10], 3, 10, 'e', { best: 50, fbest: 50, sp: 90, we: false, cur: '€' }, { 10: 79, 25: 199, 50: 319, 100: 499, 200: 999 }),
    P('ftmo', 'Instant', [], 3, 10, 'b', { fbest: 30, sp: 90, we: false, cur: '€' }, { 5: 169, 10: 339, 25: 749, 50: 1499, 100: 2999 }),
    P('fnext', 'Stellar 2-Step', [8, 5], 5, 10, 's', { dn: 5, p1: 21, refund: 3, news: 1 }, { 6: 59.99, 15: 119.99, 25: 199.99, 50: 299.99, 100: 549.99, 200: 999.99 }),
    P('fnext', 'Stellar Lite', [8, 4], 4, 8, 's', { dn: 2, p1: 21, refund: 3, news: 1 }, { 5: 32.99, 10: 59.99, 25: 139.99, 50: 229.99, 100: 399.99, 200: 798.99 }),
    P('fnext', 'Stellar 1-Step', [10], 3, 6, 's', { dn: 2, p1: 7, cyc: 7, refund: 3, news: 1 }, { 6: 65.99, 15: 129.99, 25: 219.99, 50: 329.99, 100: 569.99, 200: 1099.99 }),
    P('fnext', 'Stellar Instant', [], 0, 6, 'b', { lock: 1 }, { 2: 59.99, 5: 149.99, 10: 299.99, 20: 599.99 }),
    P('fpips', '2 Step Standard', [8, 5], 5, 10, 's', { dn: 3, ref: 'm', we: false, note: 'Week-end et nuits : option à payer en plus sur le compte financé.' }, { 5: 39, 10: 72, 25: 195, 50: 349, 100: 652 }),
    P('fpips', '1 Step Flex', [12], 3, 12, 's', { ref: 'm', we: false, note: 'Week-end et nuits : option à payer en plus sur le compte financé.' }, { 5: 74, 10: 111, 25: 255, 50: 353, 100: 666 }),
    P('fpips', 'Zero', [], 3, 5, 'b', { lock: 1, ref: 'm', dn: 7, fbest: 15, sp: 95, we: false }, { 5: 60, 10: 88, 25: 188, 50: 244, 100: 444 }),
    P('the5', 'High Stakes', [10, 5], 5, 10, 's', { dp: 3, ref: 'm' }, { 2.5: 19, 5: 35, 10: 69, 25: 176, 50: 249, 100: 405 }),
    P('the5', 'Hyper Growth', [10], 3, 6, 's', { dp: 3, ref: 'm', sp: 75 }, { 5: 52, 10: 98, 20: 189, 50: 329 }),
    P('the5', 'Winter Plan', [10, 5], 3, 10, 's', { ref: 'm', fbest: 50, cap: 3, note: 'Offre d’hiver. Paiement limité à 1 500 $ à la fois sur 50K.' }, { 50: 89 }),
    P('e8', 'E8 One', [9], 4, 6, 'b', { lock: 1, dn: 1, fbest: 40, p1: 3, cyc: 7, note: 'Objectif et pertes modifiables à l’achat, le prix change.' }, { 5: 48, 10: 88, 25: 188, 50: 288, 100: 488, 200: 798 }),
    P('e8', 'E8 Pro', [6], 2.5, 6, 's', { dcap: 2, p1: 1, cyc: 7, note: 'Seulement 2 % de gain par jour sont comptés.' }, { 5: 28, 10: 59, 25: 138, 50: 218, 100: 468, 200: 949 }),
    P('e8', 'E8 Classic', [8], 2, 4, 's', { ref: 'm', p1: 1, cyc: 7 }, { 5: 59, 10: 119, 25: 229, 50: 449 }),
    P('e8', 'E8 Classic, sans perte du jour', [8], 0, 4, 's', { p1: 1, cyc: 7 }, { 5: 69, 10: 129, 25: 319, 50: 629 }),
    P('alpha', 'Alpha Pro 6 %', [6, 6], 3, 6, 's', { dn: 3, ref: 'm', we: false }, { 5: 27, 10: 47, 25: 117, 50: 217, 100: 397, 200: 797 }),
    P('alpha', 'Alpha Swing', [10, 5], 5, 10, 's', { dn: 3, note: 'Je n’ai trouvé que le prix du compte 100K.' }, { 100: 577 }),
    P('alpha', 'Alpha One 6 %', [6], 3, 4, 'b', { lock: 1, dn: 1, ref: 'm' }, { 5: 37, 10: 67, 25: 157, 50: 237, 100: 397, 200: 647 }),
    P('alpha', 'Alpha One 10 %', [10], 4, 6, 'b', { lock: 1, dn: 1, ref: 'm' }, { 5: 47, 10: 87, 25: 187, 50: 277, 100: 477, 200: 947 }),
    P('alpha', 'Alpha One 12 %', [12], 5, 8, 'b', { lock: 1, dn: 1, ref: 'm' }, { 5: 57, 10: 107, 25: 217, 50: 347, 100: 587 }),
    P('alpha', 'Alpha Direct', [], 3, 5, 'b', { lock: 1, ref: 'm', fbest: 15, sp: 90, we: false }, { 2.5: 30, 5: 67, 10: 97, 25: 197, 50: 257, 100: 457, 200: 897 }),
    P('blue', '2 Step Standard', [8, 4], 4, 8, 's', { dp: 3, ref: 'm', sp: 85, flo: 2, note: 'En financé, tout se ferme à 2 % de perte en cours.' }, { 5: 37.33, 10: 87.5, 25: 179.67, 50: 270.67, 100: 540.17, 200: 1084 }),
    P('blue', '1 Step Standard', [9], 4, 6, 'b', { lock: 1, dp: 3, ref: 'm', sp: 85, flo: 2, note: 'En financé, tout se ferme à 2 % de perte en cours.' }, { 5: 46.67, 10: 77, 25: 156.33, 50: 233.33, 100: 464.33, 200: 858.67 }),
    P('blue', 'Instant Standard', [], 3, 6, 'b', { lock: 1, ref: 'm', fbest: 20, flo: 2 }, { 5: 84, 10: 116.67, 25: 242.67, 50: 378, 100: 726.83, 200: 1213.33 }),
    P('bright', '2-Step Bright', [8, 5], 4, 8, 's', { dp: 3, ref: 'm', cur: '€' }, { 5: 47, 10: 87, 25: 187, 50: 277, 100: 477, 200: 947 }),
    P('bright', '1-Step Daily', [10], 3, 6, 'q', { lock: 1, ref: 'm', p1: 1, cyc: 7, cur: '€' }, { 5: 49, 10: 97, 25: 197, 50: 297, 100: 497, 200: 997 }),
    P('cti', '2-Step', [10, 5], 5, 10, 's', { dp: 3, clo: 1, p1: 7 }, { 2.5: 39, 5: 59, 10: 99, 25: 199, 50: 329, 100: 549 }),
    P('cti', '1-Step', [8], 0, 5, 'b', { drop: 1, dp: 3, clo: 1, p1: 7 }, { 2.5: 29, 5: 49, 10: 79, 25: 159, 50: 299, 100: 449 }),
    P('cti', 'Instant Funding', [], 0, 6, 's', { clo: 1, sp: 50, p1: 7 }, { 2.5: 79, 5: 139, 10: 259, 20: 449, 40: 849, 80: 1599 }),
    P('fxify', 'One Phase', [10], 3, 6, 'b', { lock: 1, dn: 5, refund: 1, p1: 5, cyc: 30 }, { 5: 59, 10: 89, 15: 119, 25: 199, 50: 379, 100: 549, 200: 1049 }),
    P('fxify', 'Two Phase Standard', [10, 5], 4, 10, 'b', { lock: 1, dn: 5, refund: 1, p1: 5, cyc: 30 }, { 5: 59, 10: 89, 15: 119, 25: 199, 50: 379, 100: 549, 200: 1049 }),
    P('fxify', 'Three Phase', [5, 5, 5], 5, 5, 's', { dn: 5, refund: 1, p1: 5, cyc: 30 }, { 5: 39, 10: 59, 15: 79, 25: 149, 50: 249, 100: 399, 200: 799 }),
    P('fxify', 'Lightning', [5], 3, 4, 'b', { lock: 1, dn: 3, best: 30, fbest: 30, p1: 5, cyc: 30 }, { 10: 59, 25: 149, 50: 249, 100: 399 })
    , P('pit', 'CFD Prime 1-Phase', [10], 3, 6, 's', { dn: 3, refund: 3, we: false }, { 5: 32, 10: 75, 25: 189, 50: 303 }),
    P('pit', 'CFD Prime 1-Phase, gros compte', [10], 3, 10, 'e', { lock: 1, dn: 3, best: 50, refund: 3, we: false }, { 100: 474, 200: 949 }),
    P('pit', 'CFD Prime 2-Phase', [10, 5], 5, 10, 's', { dn: 3, refund: 3, we: false, note: 'Sur 100K la perte max suit le solde de fin de journée.' }, { 5: 36, 10: 85, 25: 238, 50: 328, 100: 513 }),
    P('pit', 'CFD Instant', [], 0, 6, 'b', { lock: 1, fbest: 30, we: false }, { 5: 112, 10: 224, 20: 440, 50: 800, 100: 1440 }),
    P('hola', '1-Step Prime', [10], 3, 6, 's', { dn: 2 }, { 2: 19, 5: 49, 10: 89, 25: 199, 50: 329 }),
    P('hola', '2-Step Prime', [8, 5], 5, 10, 's', { dn: 3 }, { 2: 9, 5: 35, 10: 69, 25: 159, 50: 289 }),
    P('hola', '2-Step Lite', [8, 4], 3, 8, 's', { dn: 3 }, { 10: 59, 25: 129, 50: 229 }),
    P('hola', 'Direct Account', [], 3, 7, 'e', { fbest: 20, sp: 90 }, { 2: 49, 5: 109, 10: 199, 25: 439, 50: 829 }),
    P('moneta', '1-Step Challenge', [10], 3, 5, 'b', { sp: 88, refund: 4 }, { 5: 69, 10: 137, 25: 295, 50: 549, 100: 1098 }),
    P('moneta', '2-Step, perte max 10 %', [5, 10], 5, 10, 's', { dn: 3, sp: 88, refund: 4 }, { 5: 45, 10: 86, 25: 229, 50: 469, 100: 855 }),
    P('moneta', '2-Step, perte max 8 %', [5, 10], 4, 8, 's', { dn: 3, sp: 88, refund: 4 }, { 5: 33, 10: 71, 25: 169, 50: 365, 100: 660 }),
    P('moneta', '1-Step Daily', [3], 1, 2, 's', { sp: 88, p1: 1, cyc: 7 }, { 50: 142, 100: 284, 200: 568 }),
    P('moneta', 'Instant Funding', [], 3, 5, 'b', { sp: 88, fbest: 20 }, { 5: 55, 10: 109, 25: 245, 50: 388, 100: 665 }),
    P('fpro', 'Classic', [10, 5], 5, 10, 's', { dn: 4, refund: 1, we: false }, { 5: 69, 10: 109, 25: 219, 50: 319, 100: 539, 200: 989 }),
    P('fpro', 'One Phase', [10], 3, 6, 's', { best: 40, refund: 1, we: false }, { 5: 69, 10: 109, 25: 219, 50: 319, 100: 539, 200: 989 }),
    P('fpro', 'Pro', [10, 8], 5, 10, 's', { best: 45, sp: 90, p1: 7, cyc: 7, we: false }, { 5: 75, 10: 129, 25: 239, 50: 419, 100: 659, 200: 1300 })
  ];
  // vus dans la liste de l'utilisateur mais laissés de côté, avec la raison
  MB.LEFTOUT = [['Funding Traders', 'le Maroc est écrit dans sa liste de pays refusés (PropAnalyse, 9 décembre 2026)'], ['ForAxis, PropXP, IQ Capital, Funded Trader Markets', 'je n’ai pas trouvé de règles et de prix sûrs'], ['WeMasterTrade', 'prix différents d’un site à l’autre, et des traders signalent des retraits non payés']];
  MB.FIRMDATE = D; MB.EURUSD = 1.07;
  MB.RISKS = [.25, .5, .75, 1, 1.25, 1.5, 2, 2.5, 3];
  MB.planSize = (p, k) => { const S = Object.keys(p.c).map(Number).sort((a, b) => a - b); let b = S[0]; for (const s of S) if (Math.abs(s - k) < Math.abs(b - k)) b = s; return b; };

  // ---- marques de chaque trade : par journée (17:00 New York), le pire, le meilleur et le dernier résultat en cours, en R
  MB.marks = (base, trades, cost) => {
    const T = base.t, spr = cost?.spread === 'real' && base.s ? (k) => base.s[k] : () => (cost?.spread === 'real' ? cost.def || 0 : cost?.spread || 0), out = [];
    for (const t of trades) {
      if (t.x == null || !Number.isFinite(t.r) || !Number.isFinite(t.sl)) continue; const k = Math.abs(t.e - t.sl); if (!(k > 0)) continue;
      const M = []; let i = MB.find(T, t.t0), day = null, end = 0, m = null, mae = 0, mfe = 0;
      for (; i < T.length && T[i] <= t.t1; i++) {
        if (T[i] >= end) { const L = T[i] + MB.nyOffset(T[i]) + 420; day = Math.floor(L / 1440); end = T[i] + 1440 - (((L % 1440) + 1440) % 1440); m = [day, 0, 0, 0]; M.push(m); }
        const s = t.d < 0 ? spr(i) : 0, w = t.d > 0 ? (base.l[i] - t.e) / k : (t.e - base.h[i] - s) / k, b = t.d > 0 ? (base.h[i] - t.e) / k : (t.e - base.l[i] - s) / k, c = (base.c[i] + s - t.e) * t.d / k;
        const f = t.pt && T[i] > t.pt[0] ? (v) => t.pt[2] * Math.abs(t.pt[1] - t.e) / k + (1 - t.pt[2]) * v : (v) => v, w2 = f(w), b2 = f(b); if (w2 < m[1]) m[1] = w2; if (b2 > m[2]) m[2] = b2; m[3] = f(c);
      }
      if (!M.length) continue; const z = M[M.length - 1];
      for (const q of M) { q[1] = Math.max(q[1], Math.min(-1, t.r)); if (t.r > 0) q[2] = Math.min(q[2], t.r); mae = Math.min(mae, q[1]); mfe = Math.max(mfe, q[2]); }
      z[3] = t.r; let wk = null; for (let j = 0; j < M.length - 1; j++) if (((M[j][0] + 4) % 7) === 5) { wk = j; break; }
      out.push({ t0: t.t0, t1: t.t1, r: t.r, d: t.d, M, mae, mfe, wk });
    }
    return out.sort((a, b) => a.t0 - b.t0);
  };
  // les mêmes trades avec un avantage réduit (scénario prudent) : chaque résultat perd la même petite part
  MB.weaken = (K, f) => { if (!f) return K; const m = K.reduce((a, t) => a + t.r, 0) / (K.length || 1), x = m > 0 ? m * f : 0; return K.map((t) => ({ ...t, r: t.r - x, M: t.M.map((q, i) => i === t.M.length - 1 ? [q[0], q[1], q[2], q[3] - x] : q) })); };

  // un compte, à partir du trade i : target en % ou null (compte financé). Renvoie { ok, i, day, out[] }
  const account = (K, i0, p, rk, target, o) => {
    const N = K.length, day = p.day, max = p.max, funded = target == null; let bal = 0, hw = 0, i = i0, open = [], D = null, ref = 0, dayP = 0, best = 0, pos = 0, nd = 0, np = 0, first = null, lastPay = null, tot = 0; const base = 0; const pays = [];
    const floor = () => { let f = p.dd === 's' ? base - max : hw - max; if (p.lock && f > base) f = base; return f; };
    const endDay = () => { if (dayP > best) best = dayP; if (dayP > 0) pos += dayP; if (dayP >= .5 - 1e-9) np++; if (p.dd === 'e') hw = Math.max(hw, bal); dayP = 0; };
    const kDay = (d) => { // début d'une journée : base de la perte du jour
      if (D != null) endDay(); D = d; let fl = 0; for (const x of open) fl += x.f; ref = p.ref === 'm' ? Math.max(bal, bal + fl) : bal; };
    const dead = (eq) => (day && eq <= ref - day + 1e-9) || eq <= floor() + 1e-9;
    const endT = o?.end ?? Infinity;
    while (i < N || open.length) {
      // prochaine journée à traiter
      const nx = Math.min(i < N ? K[i].M[0][0] : Infinity, ...open.map((x) => x.t.M[x.j][0])); if (nx === Infinity) break;
      const now = nx * 1440; if (now > endT) return { ok: null, i, pays, bal, tot, alive: true };
      kDay(nx); let any = false;
      const today = []; for (const x of open) if (x.t.M[x.j][0] === nx) today.push(x); while (i < N && K[i].M[0][0] === nx) { const x = { t: K[i], j: 0, f: 0 }; open.push(x); today.push(x); i++; any = true; }
      if (any) nd++; today.sort((a, b) => (a.j === a.t.M.length - 1 ? a.t.t1 : Infinity) - (b.j === b.t.M.length - 1 ? b.t.t1 : Infinity));
      for (const x of today) {
        const q = x.t.M[x.j]; let oth = 0; for (const y of open) if (y !== x) oth += y.f; const wkx = !p.we && funded && x.t.wk === x.j, lastM = x.j === x.t.M.length - 1 || wkx, lo = q[1] * rk, hi = q[2] * rk;
        if (!p.clo && dead(bal + oth + (funded && p.flo ? Math.max(lo, -p.flo) : lo))) return { ok: false, i, why: day && bal + oth + lo <= ref - day + 1e-9 ? 'day' : 'max', pays, tot, t: x.t.t1 };
        if (p.dd === 'q') hw = Math.max(hw, bal + oth + hi);
        if (lastM) { let r = q[3] * rk; if (funded && p.flo) r = Math.max(r, -p.flo); if (p.dcap) r = Math.min(r, Math.max(0, p.dcap - dayP) || Math.min(0, r)); bal += r; dayP += r; open = open.filter((y) => y !== x); if (p.dd === 'b' || p.dd === 'q') hw = Math.max(hw, bal); if (dead(bal + oth)) return { ok: false, i, why: day && bal + oth <= ref - day + 1e-9 ? 'day' : 'max', pays, tot, t: x.t.t1 }; if (first == null) first = x.t.t1; if (lastPay == null) lastPay = first - (p.cyc - p.p1) * 1440; } else { x.f = q[3] * rk; x.j++; }
        if (!funded && lastM && bal >= target - 1e-9 && (!p.dp || np + (dayP >= .5 ? 1 : 0) >= p.dp)) { const b = Math.max(best, dayP), g2 = pos + Math.max(0, dayP); if (!p.best || b <= g2 * p.best / 100 + 1e-9) return { ok: true, i, t: x.t.t1 + Math.max(0, p.dn - nd) * 1440, pays }; }
      }
      if (funded && !open.length && lastPay != null && now + 1020 >= lastPay + p.cyc * 1440) { // paiement
        const keep = p.lock ? max : 0, b = Math.max(best, dayP), okB = !p.fbest || b <= (pos + Math.max(0, dayP)) * p.fbest / 100 + 1e-9; let w = bal - base - keep; if (p.cap) w = Math.min(w, p.cap);
        if (w >= .5 && okB) { bal -= w; if (p.drop || p.dd === 'e' || (p.dd === 'b' && !p.lock)) hw = Math.max(base, hw - w); pays.push(w * p.sp / 100); tot += w * p.sp / 100; lastPay = now + 1020; best = 0; pos = 0; dayP = Math.min(0, dayP); }
      }
    }
    return { ok: null, i, pays, bal, tot, alive: true };
  };
  const med = (a) => { if (!a.length) return NaN; const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
  // évaluation : un départ chaque semaine de l'historique
  MB.evalPlan = (K, p, rk) => {
    if (!p.st.length) return { pass: 100, days: 0, n: 0, ok: 0, ko: 0, why: { day: 0, max: 0 } };
    let ok = 0, ko = 0, open = 0; const days = [], why = { day: 0, max: 0 }, S0 = K.map((t) => t.t0);
    for (let s = S0[0]; s < S0[S0.length - 1]; s += 10080) {
      let i = MB.find(S0, s), res = true, t = s;
      for (const g2 of p.st) { if (i >= K.length) { res = null; break; } const a = account(K, i, p, rk, g2); if (a.ok !== true) { res = a.ok; if (a.ok === false) why[a.why]++; break; } t = a.t; i = MB.find(S0, a.t + 1440); }
      if (res === true) { ok++; days.push((t - s) / 1440); } else if (res === false) ko++; else open++;
    }
    const n = ok + ko; return { pass: n && open <= (n + open) * .3 ? ok / n * 100 : NaN, days: med(days), n, ok, ko, open, why }; // trop de départs pas finis : on ne peut rien dire
  };
  // compte financé pendant 12 mois : survie et paiements reçus (en % du compte)
  MB.fundPlan = (K, p, rk) => {
    const S0 = K.map((t) => t.t0), last = S0[S0.length - 1], Y = 365 * 1440; let live = 0, n = 0, paid = 0; const tot = [];
    for (let s = S0[0]; s + Y <= last + 20160; s += 20160) { const i = MB.find(S0, s); if (i >= K.length) break; const a = account(K, i, p, rk, null, { end: s + Y }); n++; if (a.ok !== false) live++; if (a.tot > 0) paid++; tot.push(a.tot); }
    return { n, live: n ? live / n * 100 : NaN, paid: n ? paid / n * 100 : NaN, mean: tot.reduce((a, b) => a + b, 0) / (n || 1), med: med(tot) };
  };
  // meilleur risque pour chaque plan, et gain net attendu 12 mois après l'achat du challenge (la durée de l'examen est retirée)
  MB.rankPlans = (K, { size = 10, goal = 'eq', cut = 0, max = 3 } = {}, say) => {
    const W = MB.weaken(K, cut), rks = MB.RISKS.filter((r) => r <= max), out = [];
    MB.PLANS.forEach((p, z) => {
      const k = MB.planSize(p, size); if (k > size * 2 || k < size * .5) return; const fee = p.c[k] * (p.cur === '€' ? MB.EURUSD : 1), F = rks.filter((r) => !p.flo || r < p.flo).map((r) => ({ r, ...MB.fundPlan(W, p, r) })), E = p.st.length ? rks.map((r) => ({ r, ...MB.evalPlan(W, p, r) })) : [{ r: null, pass: 100, days: 0 }];
      const safe = F.filter((f) => f.live >= 60), fb = (safe.length ? safe : F).reduce((a, f) => !a || f.mean > a.mean ? f : a, null), val = (e) => goal === 'pass' ? e.pass - (e.days || 0) / 1e4 : goal === 'fast' ? (e.pass >= 45 ? 1e4 - e.days : e.pass - 100) : e.pass / 100 * Math.max(.02, 1 - (e.days || 0) / 365) - (e.days || 0) / 1e6;
      const eb = E.filter((e) => Number.isFinite(e.pass)).reduce((a, e) => !a || val(e) > val(a) ? e : a, null); if (!eb || !fb) return;
      const left = Math.max(0, 1 - (eb.days || 0) / 365), gain = eb.pass / 100 * left * (fb.mean / 100 * k * 1000 + (p.refund ? fee * fb.paid / 100 : 0)) - fee, tries = eb.pass > 0 ? 100 / eb.pass : Infinity;
      out.push({ id: p.id, k, fee, ev: eb, fu: fb, gain, cost: fee * tries, E, F }); say?.((z + 1) / MB.PLANS.length);
    });
    const key = goal === 'pass' ? (x) => (MB.PLANS.find((p) => p.id === x.id).st.length ? x.ev.pass : -1) : goal === 'fast' ? (x) => (x.ev.pass >= 45 && MB.PLANS.find((p) => p.id === x.id).st.length ? 1e5 - x.ev.days : x.ev.pass - 1e3) : (x) => { const g2 = x.gain; return g2 > 0 && x.fu.live < 50 ? g2 * x.fu.live / 100 : g2; }; // un compte qui meurt vite n'est pas un bon plan, même s'il paie un peu
    return out.sort((a, b) => key(b) - key(a));
  };
  MB.account = account;
  if (typeof module !== 'undefined') module.exports = MB;
})(typeof self !== 'undefined' ? self : globalThis);
