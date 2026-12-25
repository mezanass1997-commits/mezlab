"""Fonctions communes : téléchargement, lecture et format compact des bougies.
Prix, spread et nombre de ticks : archives publiques Exness (ticks.ex2archive.com, compte Standard, heures UTC). Bougies du Bitcoin : fichiers publics Binance."""
import base64, datetime as dt, io, json, os, subprocess, tempfile, time, zipfile, zlib
import numpy as np
EX = {'US100': 'USTECm', 'SP500': 'US500m', 'XAUUSD': 'XAUUSDm', 'EURUSD': 'EURUSDm', 'GBPUSD': 'GBPUSDm', 'GBPJPY': 'GBPJPYm', 'USDCAD': 'USDCADm', 'USDCHF': 'USDCHFm', 'BTCUSD': 'BTCUSDm'}
BAR = np.dtype([('t', '<i4'), ('o', '<f8'), ('h', '<f8'), ('l', '<f8'), ('c', '<f8'), ('n', '<u4'), ('s', '<f4')])
DEBUT, CACHE1, CACHE5 = 26297280, 26252640, 26032320  # 1er janvier 2020 ; bougies cachées pour les indicateurs : 1 minute depuis décembre 2019, 5 minutes depuis juillet 2019
TICK = {'US100': .1, 'SP500': .1, 'XAUUSD': .01, 'BTCUSD': .1, 'EURUSD': .00001, 'GBPUSD': .00001, 'GBPJPY': .001, 'USDCAD': .00001, 'USDCHF': .00001}

def curl(*a, t=90):
    return subprocess.run(['curl', '-s', '-L', '--max-time', str(t), *a], capture_output=True)

def good(p):
    try:
        with zipfile.ZipFile(p) as z:
            return any(n.lower().endswith('.csv') for n in z.namelist())
    except Exception:
        return False

def exness(OUT, sym, y, m):
    """un mois de ticks Exness (bid et ask, compte Standard) -> bougies 1 minute .bin (voir agg.c)"""
    x = EX[sym]; out = f'{OUT}/{x}_{y}{m:02d}.bin'
    if os.path.exists(out) and os.path.getsize(out):
        return out
    exe = os.path.join(tempfile.gettempdir(), 'mez_agg')
    if not os.path.exists(exe):
        subprocess.run(['gcc', '-O3', '-o', exe, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'agg.c')], check=True)
    z = out + '.zip'
    for k in range(3):
        r = curl('-o', z, '-w', '%{http_code}', f'https://ticks.ex2archive.com/ticks/{x}/{y}/{m:02d}/Exness_{x}_{y}_{m:02d}.zip', t=300)
        if r.stdout.strip() == b'404':
            break
        a = subprocess.run(f'unzip -p "{z}" | "{exe}" > "{out}.tmp"', shell=True, stderr=subprocess.DEVNULL)
        if a.returncode == 0 and os.path.getsize(out + '.tmp'):
            os.replace(out + '.tmp', out); os.remove(z); return out
        time.sleep(3 * (k + 1))
    for f in (z, out + '.tmp'):
        if os.path.exists(f): os.remove(f)
    return None

def binance(OUT, kind, tag):
    out = f'{OUT}/BTCUSD_{tag.replace("-", "")}.zip'
    if good(out):
        return out
    url = f'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision/data/spot/{kind}/klines/BTCUSDT/1m/BTCUSDT-1m-{tag}.zip'
    curl('-o', out, url, t=180)
    if good(out):
        return out
    if os.path.exists(out):
        os.remove(out)
    return None

def read_bin(path):
    a = np.fromfile(path, BAR)
    return a['t'].astype(np.int64), np.column_stack([a[k] for k in 'ohlc']), a['n'].astype(float), a['s'].astype(float)

def read_btc(path):
    with zipfile.ZipFile(path) as z:
        n = next(x for x in z.namelist() if x.lower().endswith('.csv'))
        txt = z.read(n).decode()
    if not txt[:1].isdigit():
        txt = txt.split('\n', 1)[1]
    a = np.loadtxt(io.StringIO(txt), delimiter=',', usecols=(0, 1, 2, 3, 4, 5))
    t = a[:, 0].astype(np.int64)
    t = np.where(t > 10**14, t // 1000, t) // 60000
    return t, a[:, 1:5], a[:, 5], np.full(len(t), np.nan)

def varint(v):
    v = v.astype(np.uint64); n = np.ones(len(v), np.int64)
    for k in range(1, 6):
        n += v >= (1 << (7 * k))
    pos = np.concatenate(([0], np.cumsum(n)))
    b = np.zeros(pos[-1], np.uint8)
    for k in range(int(n.max())):
        s = n > k
        b[pos[:-1][s] + k] = ((v[s] >> np.uint64(7 * k)) & np.uint64(127)).astype(np.uint8) | np.where(n[s] > k + 1, 128, 0).astype(np.uint8)
    return b.tobytes()

zz = lambda v: np.where(v >= 0, v * 2, -v * 2 - 1)

def court(v):
    """volume gardé à 3 % près : le fichier est bien plus petit"""
    v = np.maximum(v, 0).astype(np.int64); k = np.maximum(0, np.floor(np.log2(np.maximum(v, 1))).astype(np.int64) - 4)
    return ((v + ((1 << k) >> 1)) >> k) << k

def pack(step, t, o, h, l, c, v, s):
    pc = np.concatenate(([o[0]], c[:-1]))
    cols = [varint(np.concatenate(([0], np.diff(t) // step - 1))), varint(zz(o - pc)), varint(zz(c - o)), varint(h - np.maximum(o, c)), varint(np.minimum(o, c) - l), varint(court(v)), varint(s)]
    raw = b''.join(cols)
    z = zlib.compressobj(9, zlib.DEFLATED, -15); z = z.compress(raw) + z.flush()
    return {'n': len(t), 't0': int(t[0]), 'step': step, 'o0': int(o[0]), 'len': [len(x) for x in cols], 'd': base64.b64encode(z).decode()}

def unvarint(b, n):
    a = np.frombuffer(b, np.uint8); e = np.nonzero(a < 128)[0]; s = np.concatenate(([0], e[:-1] + 1)); ln = e - s + 1; v = np.zeros(n, np.int64)
    for k in range(int(ln.max())):
        m = ln > k; v[m] |= (a[s[m] + k].astype(np.int64) & 127) << (7 * k)
    return v

def unpack(f):
    j = json.load(open(f)); raw = zlib.decompress(base64.b64decode(j['d']), -15); p = np.concatenate(([0], np.cumsum(j['len']))); C = [unvarint(raw[p[i]:p[i + 1]], j['n']) for i in range(len(j['len']))]
    un = lambda v: np.where(v & 1, -(v + 1) // 2, v // 2); d = (C[0] + 1) * j['step']; d[0] = 0; t = j['t0'] + np.cumsum(d); gap, body = un(C[1]), un(C[2])
    c = j['o0'] + np.cumsum(gap + body); o = c - body
    return t, o, np.maximum(o, c) + C[3], np.minimum(o, c) - C[4], c, C[5], C[6]

def agg(step, t, o, h, l, c, v, s):
    k = t // step; i = np.concatenate(([0], np.nonzero(np.diff(k))[0] + 1)); e = np.concatenate((i[1:], [len(t)])) - 1
    return k[i] * step, o[i], np.maximum.reduceat(h, i), np.minimum.reduceat(l, i), c[e], np.add.reduceat(v, i), np.rint(np.add.reduceat(s, i) / (e - i + 1)).astype(np.int64)

def clean(s, P, S=None):
    """morceaux [(t, prix, volume, spread)] -> t, o, h, l, c, v, s en ticks, sans doublon ; S = (minutes, spread) pris ailleurs (Bitcoin) ; et le nombre de bougies corrigées"""
    t, x, v, w = (np.concatenate([p[k] for p in P]) for k in range(4))
    t, i = np.unique(t, return_index=True); x, v, w = x[i], v[i], w[i]
    if S is not None:
        w = S[1][np.clip(np.searchsorted(S[0], t, side='right') - 1, 0, None)]
    q = np.rint(x / TICK[s]).astype(np.int64); o, h, l, c = q.T
    bad = (h < np.maximum(o, c)) | (l > np.minimum(o, c)) | (q <= 0).any(1)
    h = np.maximum(h, np.maximum(o, c)); l = np.minimum(l, np.minimum(o, c)); ok = ~(q <= 0).any(1)
    v = np.rint(v * VK(s)).astype(np.int64); w = np.rint(np.nan_to_num(w, nan=np.nanmedian(w)) / TICK[s]).astype(np.int64)
    return tuple(a[ok] for a in (t, o, h, l, c, v, w)), int(bad.sum())

VK = lambda s: 100 if s == 'BTCUSD' else 1  # Bitcoin : vrai volume Binance ; les autres : nombre de ticks

def holes(t5):
    """mois où il manque beaucoup de bougies"""
    mo = (t5 * 60).astype('datetime64[s]').astype('datetime64[M]'); u, k = np.unique(mo, return_counts=True)
    return [str(a) for a, b in zip(u[:-1], k[:-1]) if b < .82 * np.median(k)]

def write(DATA, s, one, years=None):
    """écrit les fichiers d'un marché et renvoie (fichiers, infos pour index.json)"""
    meta = {'s': s, 'tick': TICK[s], 'vk': VK(s)}; out = []; a = tuple(x[one[0] >= CACHE1] for x in one); yr = (a[0] * 60).astype('datetime64[s]').astype('datetime64[Y]').astype(int) + 1970
    def put(name, v):
        json.dump({**meta, **v}, open(f'{DATA}/{name}.tmp', 'w'), separators=(',', ':')); os.replace(f'{DATA}/{name}.tmp', f'{DATA}/{name}'); out.append(name)
    for y in np.unique(yr):
        if years is None or y in years:
            put(f'{s}_1_{y}.json', pack(1, *(x[yr == y] for x in a)))
    return out, put
