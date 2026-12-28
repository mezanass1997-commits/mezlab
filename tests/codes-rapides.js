// Codes d'essai pour engine.js : chacun doit donner exactement le même résultat avec et sans les raccourcis (slim).
// Ils sont écrits pour piéger les raccourcis : tableaux changés ailleurs, alias, objets, deux marchés, fonctions qui touchent au chart…
(function (g) {
  const H = (s, o = '') => `//@version=5\nindicator("essai", overlay=true${o})\n${s}\n`;
  const C = {
    'fonction pure, deux timeframes': H(`len = input.int(20, "L")
f() =>
    var float m = na
    m := na(m) ? close : m + (close - m) / len
    e = ta.ema(close, len)
    [m, e, ta.rsi(close, 14)]
[a, b, c] = request.security(syminfo.tickerid, "60", f(), lookahead=barmerge.lookahead_on)
d = request.security(syminfo.tickerid, "240", ta.atr(14))
up = ta.crossover(close, b)
plot(a), plot(b), plot(d)
plotshape(up, "BUY", shape.triangleup, location.belowbar)
if up
    alert("BUY SL " + str.tostring(low) + " TP " + str.tostring(high + d), alert.freq_once_per_bar)`),
    'fonction qui change un tableau du code': H(`var a = array.new_float()
f() =>
    array.push(a, close)
    array.size(a)
s = request.security(syminfo.tickerid, "60", f())
plot(s), plot(array.size(a))`),
    'tableau rempli avant la demande': H(`var b = array.new_float()
if close > open
    array.push(b, close)
if array.size(b) > 20
    array.shift(b)
s = request.security(syminfo.tickerid, "60", array.size(b) > 0 ? array.avg(b) : na)
t = request.security(syminfo.tickerid, "D", high)
plot(s), plot(t)`),
    'deux noms pour le même tableau': H(`var b = array.new_float(3, 1.0)
c = b
array.set(c, 0, close)
s = request.security(syminfo.tickerid, "30", array.get(b, 0))
plot(s), plot(array.get(b, 0))`),
    'objet et méthode': H(`type P
    float v = 0.0
    int n = 0
var P p = P.new()
method add(P this, float x) =>
    this.v += x
    this.n += 1
p.add(close - open)
q = p
q.v += 1
s = request.security(syminfo.tickerid, "60", p.v)
plot(s), plot(p.v), plot(p.n)`),
    'variable changée dans un if et une boucle': H(`var float x = 0.0
var int k = 0
if close > open
    x := x + (close - open)
    k += 1
else if close < open
    x := x - 1
s = 0.0
for i = 0 to 4
    s += close[i]
y = 0
while y < 3
    y += 1
z = request.security(syminfo.tickerid, "60", x + s + k + y)
plot(z), plot(x[1])`),
    'même fonction, plusieurs demandes et le chart': H(`f(int n) =>
    var float h = na
    h := na(h) ? high : math.max(h, high) - n * 0.01
    h + ta.sma(close, n)
a = request.security(syminfo.tickerid, "60", f(10))
b = request.security(syminfo.tickerid, "120", f(20))
c = f(10)
d = request.security(syminfo.tickerid, timeframe.period, f(5))
e = request.security("", "", f(6))
plot(a), plot(b), plot(c), plot(d), plot(e)`),
    'autre marché, gaps, lookahead et champ absent': H(`o = input.symbol("OANDA:SPX500USD", "S")
r = input.timeframe("60", "TF")
f() => ta.ema(close, 9)[1]
a = request.security(o, r, f())
b = request.security(o, timeframe.period, f())
c = request.security(syminfo.tickerid, r, f(), gaps=barmerge.gaps_on)
[h1, l1] = request.security(syminfo.tickerid, "D", [high[1], low[1]], lookahead=barmerge.lookahead_on)
plot(a), plot(b), plot(c, style=plot.style_circles), plot(h1), plot(l1)`),
    'timeframe et marché qui changent en route': H(`f() => ta.sma(close, 5)
a = request.security(syminfo.tickerid, bar_index % 2 == 0 ? "60" : "30", f())
plot(a)`),
    'réglages : source, options, groupes': H(`g1 = "Groupe"
src = input.source(hl2, "Source", group=g1)
s2 = input(close, "S2")
m = input.string("EMA", "Type", options=["EMA", "SMA"], group=g1, tooltip="a, b (c) 'd'")
n = input.int(12, "N", minval=2, group=g1)
q = input.float(1.5, "Q")
on = input.bool(false, "On")
t0 = input.time(timestamp("2026-01-01T00:00:00"), "T")
v = m == "EMA" ? ta.ema(src, n) : ta.sma(src, n)
w = request.security(syminfo.tickerid, "60", v * q)
plot(v), plot(w), plot(on ? na : s2[2]), plot(n[1]), plot(time > t0 ? 1 : 0)`),
    'dessins et tableau avec la valeur demandée': H(`f() =>
    a1 = ta.highest(high, 10)[1]
    b1 = ta.lowest(low, 10)[1]
    [a1, b1, time]
[hh, ll, tt] = request.security(syminfo.tickerid, "60", f(), lookahead=barmerge.lookahead_on)
var line L = na
var label B = na
if ta.change(hh) != 0
    L := line.new(bar_index, hh, bar_index + 5, hh, color=color.red)
    B := label.new(bar_index, hh, str.tostring(hh, "#.0"))
if not na(L)
    line.set_x2(L, bar_index)
var box bx = na
if barstate.islast
    bx := box.new(bar_index - 5, hh, bar_index, ll, bgcolor=color.new(color.blue, 80))
    var table T = table.new(position.top_right, 2, 2)
    table.cell(T, 0, 0, "HH")
    table.cell(T, 1, 0, str.tostring(hh))
bgcolor(close > hh ? color.new(color.green, 90) : na)
alertcondition(close > hh, "BUY", "BUY {{close}}")`, ', max_lines_count=100, max_labels_count=100'),
    'historique d’une valeur demandée': H(`a = request.security(syminfo.tickerid, "60", close)
b = request.security(syminfo.tickerid, "60", close[1])
c = a - a[1]
h = ta.highest(a, 5)
var int seen = 0
seen := c != 0 ? seen + 1 : seen
z = request.security(syminfo.tickerid, "240", ta.sma(close, 3) + seen)
plot(b), plot(c), plot(h), plot(z), plot(seen)`),
    'strategy avec filtre d’un autre timeframe': `//@version=5
strategy("essai", overlay=true, initial_capital=10000, default_qty_type=strategy.percent_of_equity, default_qty_value=10, pyramiding=1)
n = input.int(8, "N")
f() => ta.ema(close, 50)
e = request.security(syminfo.tickerid, "60", f())
k = request.security(syminfo.tickerid, "60", strategy.position_size + close)
u = ta.crossover(ta.ema(close, n), ta.ema(close, 21)) and close > e
d = ta.crossunder(ta.ema(close, n), ta.ema(close, 21)) and close < e
if u and strategy.position_size == 0
    strategy.entry("L", strategy.long)
    strategy.exit("XL", "L", stop=low - ta.atr(14), limit=close + 2 * ta.atr(14))
if d and strategy.position_size == 0
    strategy.entry("S", strategy.short)
    strategy.exit("XS", "S", stop=high + ta.atr(14), limit=close - 2 * ta.atr(14))
plot(k), plot(strategy.position_size)
`,
    'sans autre timeframe': H(`a = input.int(9, "a")
x = ta.ema(close, a)
var float m = na
m := math.max(nz(m), high)
switch
    close > x => m += 0.1
    => m -= 0.1
plot(x), plot(m)`),
    'version 6, bool et and paresseux': `//@version=6
indicator("essai 6", overlay=true)
n = input.int(10, "N")
f() =>
    bool up = close > open
    var int c = 0
    if up and close > nz(close[1])
        c += 1
    [up, c]
[up, c] = request.security(syminfo.tickerid, "60", f())
g = request.security(syminfo.tickerid, "D", close > open)
plotshape(up and not up[1], "BUY")
plot(c), plot(g ? 1 : 0), plot(ta.sma(close, n))
`
  };
  if (typeof module !== 'undefined') module.exports = C; else g.CODES_RAPIDES = C;
})(typeof self !== 'undefined' ? self : globalThis);
