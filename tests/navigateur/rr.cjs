// RR : recalcul rapide = vrai backtest complet ? pour un indicateur et une strategy()
const {chromium}=require('playwright'),fs=require('fs');const IND=fs.readFileSync('pine/meztest.pine','utf8'),STR=`//@version=5
strategy("Croisement", overlay=true)
rr = input.float(2.0, "RR")
a = ta.atr(14)
f = ta.ema(close, 20)
s = ta.ema(close, 50)
if ta.crossover(f, s) and strategy.position_size == 0
    strategy.entry("L", strategy.long)
    strategy.exit("XL", "L", stop=close - 2*a, limit=close + rr*2*a)
if ta.crossunder(f, s) and strategy.position_size == 0
    strategy.entry("S", strategy.short)
    strategy.exit("XS", "S", stop=close + 2*a, limit=close - rr*2*a)`;
(async()=>{const b=await chromium.launch(),c=await b.newContext({viewport:{width:1366,height:860}}),p=await c.newPage();p.setDefaultTimeout(60000);p.on('pageerror',e=>console.log('PAGEERR',e.stack.slice(0,400)));await p.goto('http://localhost:8123/');await p.waitForFunction(()=>App.bars&&!document.getElementById('splash'));await p.evaluate(([I,T])=>{const m=(id,name,src,sym)=>MB.Store.set('codes',id,{name,src,sym,tf:'60',per:'36',sp:null,com:0,cfg:null,vals:null});m('ind','Mez Test',I,'XAUUSD');m('str','Croisement',T,'US100')},[IND,STR]);
const full=(id)=>p.evaluate(async(id)=>{App.openCode(id);await new Promise(r=>App.run({stay:1,done:r}));await new Promise(r=>setTimeout(r,1500));const s=App.R.sim.stats;return [s.n,+s.net.toFixed(2),+s.dd.toFixed(2),JSON.stringify(App.R.cfg.rr||App.R.cfg.tpK),App.R.sim.trades.length]},id),last=(id)=>p.evaluate((id)=>{const c=MB.Store.c.codes[id],l=c.last;return [l.n,l.net,l.dd,l.rr||'code',App.rrOf(c),c.cfg&&JSON.stringify(c.cfg).slice(0,170)].join(' ')},id);
for(const id of ['ind','str']){console.log(id,'code',await full(id));await p.evaluate((o)=>App.openCode(o),id==='ind'?'str':'ind');for(const v of [1,3,2.5]){const t=Date.now();await p.evaluate(([i,v])=>App.setSet(i,{rr:v}),[id,v]);const ms=Date.now()-t,q=await last(id);const f=await full(id);await p.evaluate((o)=>App.openCode(o),id==='ind'?'str':'ind');console.log(' ',id,'RR',v,'rapide',ms+' ms',q,'| complet',f.join(' '))}await p.evaluate((i)=>App.setSet(i,{rr:0}),id);console.log('  retour code',await last(id))}
await b.close()})().catch(e=>{console.log('FAIL',e.message.slice(0,500));process.exit(1)})
