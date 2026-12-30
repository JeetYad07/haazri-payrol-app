import { chromium } from 'playwright-core';
const B=process.env.BASE_URL,out=process.argv[2];const b=await chromium.launch({channel:'chrome'});let f=0;const ok=(n,c,x='')=>{console.log(c?'PASS':'FAIL',n,c?'':x);if(!c)f++;};
const errs=[];const np=async()=>{const p=await(await b.newContext({viewport:{width:1280,height:850}})).newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errs.push(e.message));return p;};
const login=async(p,path,e,w)=>{await p.goto(B+path);await p.fill('[name=email]',e);await p.fill('[name=password]',w);await p.click('button.primary');};
const d=new Date(),mon=k=>new Date(Date.UTC(d.getFullYear(),d.getMonth()+k,1)).toISOString().slice(0,7);
try{
 const o=await np();await login(o,'/owner/login','owner@haazri.example','demo-owner');await o.waitForSelector('h1:text("Companies")');await o.click('nav a:text("PF and ESI rates")');await o.waitForSelector('h1:text("PF and ESI rates")');
 const c=await np();await login(c,'/admin/login','admin@neelam.example','demo-admin');await c.waitForURL('**/attendance');
 const pf=async k=>{await c.goto(`${B}/payroll?month=${mon(k)}`);return (await c.locator('main .hint',{hasText:'Rules used'}).innerText()).match(/PF ([\d.]+)%/)[1];};
 const set=async(m,v)=>{await o.reload();await o.click('button:text("Add rates")');const s=o.locator('dialog[open]');await s.locator('[name=month]').fill(m);await s.locator('[name=pf]').fill(v);await s.locator('button.primary').click();await s.locator('text=Rates saved').waitFor();};
 await set(mon(-2),'11');await set(mon(0),'10');await set(mon(2),'9');
 ok('approved month keeps 12%',await pf(-2)==='12');ok('draft uses its own month rate',await pf(-1)==='11');ok('this month uses the newest started rate',await pf(0)==='10');
 await o.reload();await o.screenshot({path:out+'/rates-owner.png',fullPage:true});
 await c.goto(B+'/settings');ok('client cannot edit PF or ESI',await c.locator('[name=pf],[name=pfCeiling],[name=esiCeiling]').count()===0);
 ok('client sees current and scheduled rates',(await c.locator('.rates tbody tr').count())===2);await c.screenshot({path:out+'/rates-client.png',fullPage:true});
 await c.fill('[name=shiftHours]','8.5');await c.click('text=Save settings');await c.waitForSelector('text=Settings saved');ok('saving settings leaves rates alone',await pf(0)==='10');
 await o.click('button:text("Remove rates from")');await o.waitForFunction(()=>document.querySelectorAll('.rates tbody tr').length===3);ok('scheduled rate removed',true);
 ok('no page errors',!errs.length,errs.join());
}catch(e){f++;console.log('FAIL',e.message);}
await b.close();console.log('failures:',f);process.exit(f?1:0);
