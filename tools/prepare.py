"""Transforme les fichiers téléchargés en fichiers compacts pour l'app.
usage : python3 prepare.py DOSSIER_BRUT DOSSIER_DATA [marché ...]"""
import datetime as dt, glob, json, sys
import numpy as np
import os
from commun import *
from commun import BAR
RAW, OUT, WANT = sys.argv[1], sys.argv[2], sys.argv[3:] or [*TICK]
os.makedirs(OUT, exist_ok=True)
for s in WANT:
    bins = sorted(glob.glob(f'{RAW}/{EX[s]}_*.bin')); S = None
    if s == 'BTCUSD':
        a = np.concatenate([np.fromfile(p, BAR) for p in bins]); S = a['t'].astype(np.int64), a['s'].astype(float)
        P = [read_btc(p) for p in sorted(glob.glob(f'{RAW}/BTCUSD_*.zip'))]
    else:
        P = [read_bin(p) for p in bins]
    one, bad = clean(s, P, S); one = tuple(x[one[0] >= CACHE5] for x in one); files, put = write(OUT, s, one); five = agg(5, *one); put(f'{s}_5.json', pack(5, *five)); t = one[0]
    json.dump({'s': s, 'first': int(t[0]), 'from': int(t[np.searchsorted(t, DEBUT)]), 'to': int(t[-1]), 'years': sorted(int(f[-9:-5]) for f in files if '_1_' in f), 'holes': holes(five[0][five[0] >= DEBUT]), 'n': int((t >= DEBUT).sum()), 'vol': 'binance' if s == 'BTCUSD' else 'ticks', 'sp': round(float(np.mean(one[6][-60 * 24 * 60:])) * TICK[s], 7)}, open(f'{OUT}/_{s}.part', 'w'))
    print(s, len(t), 'bougies 1m, corrigées', bad, sum(os.path.getsize(f'{OUT}/{f}') for f in files) // 1000, 'Ko', flush=True)
parts = {json.load(open(p))['s']: json.load(open(p)) for p in glob.glob(f'{OUT}/_*.part')}
json.dump({'built': str(dt.date.today()), 'src': 'Exness', 'm': {s: parts[s] for s in TICK if s in parts}}, open(f'{OUT}/index.json', 'w'), separators=(',', ':'))
