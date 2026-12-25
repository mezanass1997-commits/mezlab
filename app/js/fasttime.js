// Le moteur Pine recrée un formateur de date à chaque appel de hour(), dayofweek()... C'est très lent.
// Ici : même résultat, avec un calcul direct et une mémoire par heure. À charger dans le worker seulement.
(function (g) {
  'use strict';
  const Real = Intl.DateTimeFormat, offs = {}, cache = {}, WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const NUM = ['year', 'month', 'day', 'hour', 'minute', 'second'], p2 = (x) => (x < 10 ? '0' : '') + x;
  function offset(tz, ms) { // en minutes, mémorisé par quart d'heure pour les fuseaux rares, par heure sinon
    if (tz === 'UTC' || tz === 'Etc/UTC' || tz === 'GMT') return 0;
    const m = Math.floor(ms / 6e4);
    if (tz === 'America/New_York' && m > 23668740 && m < 34712640) return g.MB.nyOffset(m);
    const z = offs[tz] ??= { f: new Real('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }), m: new Map() };
    const k = Math.floor(ms / 9e5);
    let v = z.m.get(k);
    if (v === undefined) {
      const o = {};
      for (const p of z.f.formatToParts(k * 9e5)) o[p.type] = +p.value;
      v = (Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute) - k * 9e5) / 6e4;
      z.m.set(k, v);
    }
    return v;
  }
  function make(loc, opt) {
    const real = new Real(loc, opt), keys = Object.keys(opt || {}).filter((k) => opt[k] !== undefined);
    const easy = opt?.timeZone && (loc === 'en-US' || loc === 'en-CA') && keys.every((k) => ['timeZone', 'hour12', 'hourCycle', 'weekday', ...NUM].includes(k)) && opt.hour12 !== true && (opt.hour === undefined || opt.hour12 === false || opt.hourCycle === 'h23') && (opt.weekday === undefined || opt.weekday === 'short') && keys.every((k) => !NUM.includes(k) || opt[k] === 'numeric' || opt[k] === '2-digit') && opt.year !== '2-digit';
    if (!easy) return real;
    const parts = (d) => {
      const ms = d === undefined ? Date.now() : +d;
      if (!Number.isFinite(ms)) throw new RangeError('Invalid time value');
      const x = new Date(ms + offset(opt.timeZone, ms) * 6e4), out = [];
      const val = { year: x.getUTCFullYear(), month: x.getUTCMonth() + 1, day: x.getUTCDate(), hour: x.getUTCHours(), minute: x.getUTCMinutes(), second: x.getUTCSeconds() };
      if (opt.weekday) out.push({ type: 'weekday', value: WD[x.getUTCDay()] });
      for (const k of NUM) if (opt[k]) out.push({ type: k, value: opt[k] === '2-digit' || k === 'minute' || k === 'second' ? p2(val[k]) : String(val[k]) });
      return out;
    };
    const iso = loc === 'en-CA' && opt.year && opt.month === '2-digit' && opt.day === '2-digit' && !opt.hour && !opt.weekday;
    return { formatToParts: parts, format: iso ? (d) => { const [y, m, dd] = parts(d); return y.value + '-' + m.value + '-' + dd.value; } : (d) => real.format(d), resolvedOptions: () => real.resolvedOptions() };
  }
  function DTF(loc, opt) {
    const k = JSON.stringify([loc, opt]);
    return cache[k] ??= make(loc, opt);
  }
  DTF.supportedLocalesOf = Real.supportedLocalesOf; DTF.prototype = Real.prototype; DTF.real = Real;
  Intl.DateTimeFormat = DTF;
})(typeof self !== 'undefined' ? self : globalThis);
