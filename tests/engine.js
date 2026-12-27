const HX=require('../src/engine.js');const b=HX.benchmark();console.log('benchmark',b.filter(x=>x.ok).length+'/'+b.length,'max dev w%',Math.max(...b.filter(x=>x.q=='w').map(x=>Math.abs(x.v/x.r-1)*100)).toFixed(2),'T K',Math.max(...b.filter(x=>x.q=='T').map(x=>Math.abs(x.v-x.r))).toFixed(3));
// weather preserves means
const C=require('./constructions.js').CLIM;
let mT=0,mp=0,mg=0,mr=0,mw=0;for(const c of C){const W=HX.makeWeather(c);const T=HX.monthly(W,W.T),p=HX.monthly(W,W.p),g=HX.monthly(W,W.ghi),r=HX.monthly(W,W.rain),v=HX.monthly(W,W.v);for(let m=0;m<12;m++){mT=Math.max(mT,Math.abs(T[m]-c.T[m]));mp=Math.max(mp,Math.abs(p[m]/c.e[m]-1));if(c.so[m]>5)mg=Math.max(mg,Math.abs(g[m]/c.so[m]-1));if(c.pr[m]>.3)mr=Math.max(mr,Math.abs(r[m]*24/c.pr[m]-1));mw=Math.max(mw,Math.abs(v[m]/c.w[m]-1))}for(const k of['T','p','v','rain','ghi'])if(W[k].some(x=>!(x===x)))console.log('NaN',c.n,k)}
console.log('worst month dev T',mT.toFixed(3),'p%',(mp*100).toFixed(2),'ghi%',(mg*100).toFixed(2),'rain%',(mr*100).toFixed(2),'wind%',(mw*100).toFixed(2));
const W=HX.makeWeather(C[0]);console.log('max/min T London',Math.max(...W.T).toFixed(1),Math.min(...W.T).toFixed(1));
for(const[az,n]of[[0,'S'],[90,'W'],[180,'N'],[-90,'E']]){const s=HX.planeSun(W,90,az);console.log(n,Math.round(s.reduce((a,b)=>a+b)/1000),'kWh/m2')}console.log('horiz',Math.round(W.ghi.reduce((a,b)=>a+b)/1000));

// bracket heat loss against the URSA rainscreen tables: 150 mm concrete, 0.032 wool, plasterboard on dabs, 2 brackets per m2 at 0.036 W/K
{const {MAT}=require('./constructions.js'),L=(id,d,vent)=>({id,d,vent,m:MAT[id]}),ref={100:.35,120:.31,140:.28,160:.25,180:.23,200:.22};let w=0;for(const t in ref){const s=HX.steady({layers:[L('fcb',8),L('air',50,50),L('mw32',+t),L('conc',150),L('air',15),L('gyp',12.5)],flow:'side',bk:{chi:.036,n:2}});w=Math.max(w,Math.abs(s.U-ref[t]))}console.log('bracket U-values, worst difference',w.toFixed(3),w<=.01?'ok':'FAIL')}
