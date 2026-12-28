"""Dit si les données vont jusqu'à la fin du mois dernier.
usage : python3 etat.py app/data              affiche oui (il manque quelque chose) ou non
        python3 etat.py app/data --jours 3    oui aussi quand les bougies ont plus de 3 jours
        python3 etat.py app/data --fin        s'arrête en erreur s'il manque encore un marché"""
import datetime as dt, json, sys
M = json.load(open(f'{sys.argv[1]}/index.json'))['m']; need = dt.date.today().replace(day=1) - dt.timedelta(4)  # 4 jours : week-end et jours fériés
if '--jours' in sys.argv: need = max(need, dt.date.today() - dt.timedelta(int(sys.argv[sys.argv.index('--jours') + 1])))
last = {s: (dt.datetime(1970, 1, 1) + dt.timedelta(minutes=v['to'])).date() for s, v in M.items()}; late = [f'{s} ({d:%d/%m/%Y})' for s, d in last.items() if d < need]
if '--fin' in sys.argv:
    if len(M) != 9 or late: sys.exit('Données incomplètes : ' + ', '.join(late or ['marché absent']))
    print(f'{min(last.values()):%d/%m/%Y}')
else:
    print('oui' if late else 'non')
