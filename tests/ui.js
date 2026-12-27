const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'}).catch(()=>chromium.launch());
const errs=[];
async function mk(w,h,scheme,mob){const c=await b.newContext({viewport:{width:w,height:h},colorScheme:scheme,isMobile:mob,hasTouch:mob});await c.route('**/*googleapis*/**',r=>r.abort());const p=await c.newPage();p.on('pageerror',e=>errs.push(w+' '+e.stack.slice(0,300)));p.on('console',m=>m.type()=='error'&&!/ERR_/.test(m.text())&&errs.push(m.text()));await p.goto('file://'+require('path').resolve(__dirname,'../index.html'));return p}
const ready=p=>p.waitForFunction(()=>document.querySelector('#verdict')&&document.getElementById('busy').style.display==='none',null,{timeout:60000});
const wide=async(p,n)=>{const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(o>0)errs.push('overflow '+n+' '+o)};
const p=await mk(1280,900,'light');let t=Date.now();await ready(p);console.log('first result',Date.now()-t,'ms');await p.screenshot({path:__dirname+'/shots/s1.png',fullPage:true});
await p.click('text=Test improvements');await p.waitForSelector('text=Use this',{timeout:90000});console.log(await p.$eval('#fixsec',e=>e.innerText));
for(const x of['build','conditions','library','saved','report']){await p.click(`nav a[href="#${x}"]`);await p.waitForTimeout(150);await p.screenshot({path:__dirname+`/shots/s_${x}.png`,fullPage:x!='library'});await wide(p,x)}
await p.click('text=Run the benchmark');await p.waitForSelector('text=reference values matched',{timeout:60000});await p.click('text=Check grid and time step');await p.waitForSelector('text=Compared with',{timeout:90000});console.log(await p.$$eval('.rep p',a=>a.map(e=>e.innerText).filter(t=>/matched|Compared/.test(t))));
// phone
const m=await mk(390,844,'dark',true);await ready(m);await m.screenshot({path:__dirname+'/shots/m1.png',fullPage:true});
for(const x of['results','build','conditions','library','saved','report']){await m.click(`nav a[href="#${x}"]`);await m.waitForTimeout(150);await wide(m,'m '+x);if(x=='build'||x=='conditions')await m.screenshot({path:__dirname+`/shots/m_${x}.png`,fullPage:true})}
// wizard on phone
await m.click('header >> text=Guided setup');const snap=async n=>{await m.waitForTimeout(100);await m.screenshot({path:__dirname+`/shots/w${n}.png`});const o=await m.evaluate(()=>{const e=document.querySelector('#wiz .mid');return e.scrollWidth-e.clientWidth});if(o>0)errs.push('wiz overflow '+n+' '+o)};
await snap(0);await m.click('[data-a=znext]');await snap(1);await m.click('[data-a=zel][data-i=wall]');await m.click('[data-a=znext]');await m.click('[data-a=zcon][data-i=w_solid9]');await m.selectOption('#zadd','in');await m.selectOption('#zins','pir_f');await snap(2);await m.click('[data-a=znext]');await m.selectOption('#clim','Glasgow');await m.selectOption('#rain','main');await snap(3);await m.click('[data-a=znext]');await m.selectOption('#room','household');await snap(4);await m.click('[data-a=znext]');await snap(5);await m.click('[data-a=znext]');await snap(6);await m.click('[data-a=znext]');await m.waitForTimeout(300);await ready(m);console.log('wizard ->',await m.$eval('#verdict',e=>e.innerText));
await m.click('header >> text=Save');await m.click('nav a[href="#saved"]');await m.waitForTimeout(200);console.log(await m.$eval('table',e=>e.innerText));
await m.reload();await m.click('nav a[href="#results"]');await ready(m);console.log('after reload:',await m.$eval('.head h2',e=>e.innerText));
// roundtrip export/import
const r=await m.evaluate(()=>{const j=JSON.parse(localStorage['dratmech.saved']);return JSON.stringify(j)});await m.click('nav a[href="#saved"]');await m.fill('#imp',r);await m.click('[data-a=imp]');await m.waitForTimeout(100);console.log('import:',await m.$eval('#impm',e=>e.innerText));await m.fill('#imp','{"layers":[{"id":"<img src=x onerror=alert(1)>"}],"el":"wall"}');await m.click('[data-a=imp]');console.log('bad import:',await m.$eval('#impm',e=>e.innerText));
console.log('ERRORS',errs);await b.close()})().catch(e=>{console.log('FAIL',e.message);process.exit(1)})
