#!/usr/bin/env python3
"""Fabrique l'app en UN fichier HTML, qui s'ouvre par double-clic, sans serveur et sans Internet.
usage : python3 tools/html.py FONTS_DIR SORTIE_DIR
  MezLab.html          bougies 5 minutes depuis 2020 (timeframes 5m à 1D)
  MezLab-complet.html  avec aussi les bougies 1 minute (timeframes 1m et 3m en plus)"""
import base64, gzip, json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app')
rd = lambda p: open(os.path.join(A, p), encoding='utf-8').read()
b64 = lambda b: base64.b64encode(b).decode()
def pack(n): return n, b64(gzip.compress(open(os.path.join(A, 'data', n), 'rb').read(), 9, mtime=0))
def rep(s, a, b):
    assert s.count(a) == 1, (s.count(a), a[:80]); return s.replace(a, b)

WORKER_HEAD = "self.__file = (n) => new Promise((ok, no) => { const c = new MessageChannel(); c.port1.onmessage = (e) => { c.port1.close(); if (!e.data) return no(new Error('données introuvables : ' + n)); new Response(e.data.stream().pipeThrough(new DecompressionStream('gzip'))).json().then(ok, no); }; postMessage({ __f: n }, [c.port2]); });\n"
MAIN_HEAD = """// version en un seul fichier : les données et les workers sont dans la page
(() => {
  const bytes = (s) => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }, blobs = {}, W = self.Worker; let src = null;
  const ready = new Promise((ok) => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', ok) : ok());
  const file = (n) => blobs[n] ??= (async () => { let x = document.getElementById('f:' + n); if (!x || !x.nextSibling) { await ready; x = document.getElementById('f:' + n); } if (!x) return null; const b = new Blob([bytes(x.textContent)]); x.remove(); return b; })();
  self.Worker = function () { src ??= URL.createObjectURL(new Blob([bytes(document.getElementById('worker').textContent)], { type: 'text/javascript' })); const w = new W(src); w.addEventListener('message', (e) => { if (!e.data?.__f) return; e.stopImmediatePropagation(); const p = e.ports[0]; file(e.data.__f).then((b) => p.postMessage(b), () => p.postMessage(null)); }); return w; };
})();
"""

def worker():
    w = rd('js/worker.js'); names = re.search(r"^importScripts\((.*)\);$", w, re.M); w = w.replace(names[0], '')
    w = rep(w, ", base = new URL('../data/', self.location.href).href", '')
    w = rep(w, "const r = await fetch(base + name); if (!r.ok) throw new Error('données introuvables : ' + name);\n  return MB.decode(await r.json());", 'return MB.decode(await self.__file(name));')
    w = w.replace("importScripts('../vendor/pinets.min.browser.js'); ", ''); assert 'pinets.min' not in w
    return b64('\n;\n'.join([WORKER_HEAD] + [rd('js/' + n) for n in re.findall(r"'([^']+)'", names[1])] + [rd('vendor/pinets.min.browser.js'), w]).encode())

def page(files, full, fonts):
    s = rd('index.html'); idx = json.loads(rd('data/index.json')); css = rd('style.css'); assert not re.search(r'url\((?!["\']?data:)', css)
    f = lambda n: b64(open(os.path.join(fonts, n), 'rb').read())
    face = ''.join(f"@font-face{{font-family:'{n}';font-weight:{w};font-display:swap;src:url(data:font/woff2;base64,{f(p)}) format('woff2')}}" for n, w, p in [('Red Hat Text', '300 700', 'red-hat-text-latin-wght-normal.woff2'), ('Red Hat Display', '300 900', 'red-hat-display-latin-wght-normal.woff2'), ('Red Hat Mono', '300 700', 'red-hat-mono-latin-wght-normal.woff2')])
    s = re.sub(r'<link rel="preconnect"[^>]*>\n|<link rel="stylesheet" href="https[^>]*>\n|<link rel="apple-touch-icon"[^>]*>\n', '', s)
    s = rep(s, '<link rel="stylesheet" href="style.css">', '<style>' + face + '\n' + css + '</style>')
    s = rep(s, 'href="icon.svg"', 'href="data:image/svg+xml;base64,' + b64(rd('icon.svg').encode()) + '"')
    def js(m):
        if m[1] in ('js/cloud.js', 'js/device.js'): return ''  # ni compte, ni Firebase, ni APK dans la version fichier
        c = rd(m[1])
        if m[1] == 'js/app.js':
            c = rep(c, "fetch('data/index.json').then((r) => { if (!r.ok) throw 0; return r.json(); })", 'Promise.resolve(' + json.dumps(idx, ensure_ascii=False, separators=(',', ':')) + ')')
        if m[1] == 'js/data.js' and not full: c += "\n;MB.TFS = MB.TFS.filter(([k]) => k !== '1' && k !== '3');"
        assert '<!--' not in c, m[1]
        return '<script>\n' + re.sub(r'</(script)', r'<\\/\1', c, flags=re.I) + '\n</script>'
    s = re.sub(r'<script src="([^"]+)"></script>', js, s); assert '<script src' not in s
    assert 'firebase' not in s.lower() and 'AIza' not in s
    i = s.index('<script>'); s = s[:i] + '<script type="text/plain" id="worker">' + worker() + '</script>\n<script>\n' + MAIN_HEAD + '</script>\n' + s[i:]
    data = ''.join(f'<script type="text/plain" id="f:{n}">{t}</script>\n' for n, t in files)
    lic = rd('vendor/pinets-LICENSE.txt').replace('--', '- -')
    return rep(s, '</body>', data + '</body>') + f'\n<!-- Moteur Pine : PineTS 0.13.2, licence AGPL-3.0.\n{lic}\n-->\n'

if __name__ == '__main__':
    fonts, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); L = sorted(n for n in os.listdir(os.path.join(A, 'data')) if n != 'index.json')
    with ProcessPoolExecutor() as ex: P = dict(ex.map(pack, L, chunksize=1))
    five = sorted((n for n in L if n.endswith('_5.json')), key=lambda n: n != 'US100_5.json')
    for name, F in [('MezLab.html', five), ('MezLab-complet.html', five + [n for n in L if n not in five])]:
        t = page([(n, P[n]) for n in F], len(F) > len(five), fonts)
        with open(os.path.join(out, name), 'w', encoding='utf-8') as h: h.write(t)
        print(name, round(len(t.encode()) / 1e6, 1), 'Mo')
