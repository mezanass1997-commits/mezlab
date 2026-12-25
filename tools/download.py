"""Télécharge tout depuis 2019 : ticks Exness (9 marchés) et bougies Binance (Bitcoin). Environ 12 Go lus, 200 Mo gardés.
usage : python3 download.py DOSSIER [marché ...]"""
import datetime as dt, sys
from concurrent.futures import ThreadPoolExecutor
from commun import EX, binance, exness
OUT, WANT, TODAY = sys.argv[1], sys.argv[2:] or [*EX], dt.date.today()
months = [(y, m) for y in range(2019, TODAY.year + 1) for m in range(1, 13) if (2019, 8) <= (y, m) <= (TODAY.year, TODAY.month)]
jobs = [(f'{s} {y}-{m:02d}', exness, OUT, s, y, m) for s in WANT for y, m in months if s != 'BTCUSD' or y > 2019]
if 'BTCUSD' in WANT:
    jobs += [(f'BTCUSD {y}-{m:02d}', binance, OUT, 'monthly', f'{y}-{m:02d}') for y, m in months if dt.date(y, m, 1) < TODAY.replace(day=1)]
    jobs += [(f'BTCUSD {TODAY:%Y-%m}-{d:02d}', binance, OUT, 'daily', f'{TODAY:%Y-%m}-{d:02d}') for d in range(1, TODAY.day)]
with ThreadPoolExecutor(6) as ex:
    for j, f in [(j, ex.submit(j[1], *j[2:])) for j in jobs]:
        print(j[0], 'ok' if f.result() else 'ABSENT', flush=True)
