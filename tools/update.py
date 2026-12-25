"""Ajoute les nouvelles bougies aux fichiers de l'app sans tout retélécharger.
usage : python3 update.py app/data [marché ...]     (écrit la liste des fichiers changés sur la dernière ligne)"""
import datetime as dt, json, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from commun import *
from commun import BAR
DATA, WANT, TODAY = sys.argv[1], sys.argv[2:], dt.date.today()
ym = lambda m: dt.datetime(1970, 1, 1) + dt.timedelta(minutes=int(m))

def jobs(s, last):
    y, m = last.year, last.month
    while (y, m) <= (TODAY.year, TODAY.month):
        yield 'x', lambda tmp, y=y, m=m: exness(tmp, s, y, m)
        if s == 'BTCUSD':
            if dt.date(y, m, 1) < (TODAY - dt.timedelta(3)).replace(day=1):
                yield 'b', lambda tmp, y=y, m=m: binance(tmp, 'monthly', f'{y}-{m:02d}')
            else:
                d = dt.date(y, m, last.day if (y, m) == (last.year, last.month) else 1)
                while d.month == m and d < TODAY:
                    yield 'b', lambda tmp, d=d: binance(tmp, 'daily', str(d))
                    d += dt.timedelta(1)
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)

def main():
    index = json.load(open(f'{DATA}/index.json')); changed = []; tmp = tempfile.mkdtemp(); L = WANT or [*TICK]
    with ThreadPoolExecutor(5) as ex: got = {s: [(k, ex.submit(f, tmp)) for k, f in jobs(s, ym(index['m'][s]['to']))] for s in L}
    for s in L:
        M = index['m'][s]; last = ym(M['to']); F = [(k, f.result()) for k, f in got[s] if f.result()]; S = None; X = [p for k, p in F if k == 'x']
        if s == 'BTCUSD' and X:
            a = np.concatenate([np.fromfile(p, BAR) for p in X]); S = a['t'].astype(np.int64), a['s'].astype(float); new = [read_btc(p) for k, p in F if k == 'b']
        else:
            new = [read_bin(p) for p in X]
        if not new or not X:
            print(f'{s} : ATTENTION, téléchargement impossible, dernière bougie {last}', flush=True); continue
        x, _ = clean(s, new, S); old = unpack(f'{DATA}/{s}_1_{last.year}.json')
        # les bougies déjà connues doivent être les mêmes, sinon on s'arrête pour ce marché
        i = np.searchsorted(old[0], x[0]); ok = i < len(old[0]); ok[ok] = old[0][i[ok]] == x[0][ok]
        if ok.any() and np.mean(np.abs(old[4][i[ok]] - x[4][ok]) > 2) > .01:
            print(f'{s} : ATTENTION, les anciennes bougies ne correspondent plus, rien changé', flush=True); continue
        # la dernière bougie connue peut être incomplète (fichier du jour) : elle est remplacée
        k = old[0] < M['to']; m = x[0] >= M['to']; one = tuple(np.concatenate((a[k], b[m])) for a, b in zip(old, x)); n = int(m.sum()) - 1
        if n < 1:
            print(f'{s} : rien de nouveau, {int(ok.sum())} bougies relues et identiques, dernière {last}', flush=True); continue
        years = {last.year, *range(last.year, ym(one[0][-1]).year + 1)}; files, put = write(DATA, s, one, years)
        five = unpack(f'{DATA}/{s}_5.json'); cut = M['to'] // 5 * 5; k = five[0] < cut; tail = agg(5, *(a[one[0] >= cut] for a in one))
        five = tuple(np.concatenate((a[k], b)) for a, b in zip(five, tail)); put(f'{s}_5.json', pack(5, *five)); changed += files
        M.update({'to': int(one[0][-1]), 'n': M['n'] + n, 'years': sorted({*M['years'], *years}), 'holes': holes(five[0][five[0] >= DEBUT]), 'sp': round(float(np.mean(one[6][-60 * 24 * 60:])) * TICK[s], 7)})
        print(f'{s} : {n} bougies ajoutées, de {last} à {ym(M["to"])}', flush=True)
    if changed:
        index['built'] = str(TODAY); json.dump(index, open(f'{DATA}/index.json', 'w'), separators=(',', ':')); changed.append('index.json')
    print('CHANGES ' + ' '.join(changed))
main()
