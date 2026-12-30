import { chromium } from 'playwright-core';
const B=process.env.BASE_URL,out=process.argv[2];const b=await chromium.launch({channel:'chrome'});let f=0;const ok=(n,c,x='')=>{console.log(c?'PASS':'FAIL',n,c?'':x);if(!c)f++;};
const errs=[];const np=async()=>{const p=await(await b.newContext({viewport:{width:1440,height:900}})).newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errs.push(e.message));return p;};
const login=async(p,path,e,w)=>{await p.goto(B+path);await p.fill('[name=email]',e);await p.fill('[name=password]',w);await p.click('button.primary');};
const d=new Date(),mon=k=>new Date(Date.UTC(d.getFullYear(),d.getMonth()+k,1)).toISOString().slice(0,7),U=`${B}/payroll?month=${mon(-2)}`;
try{
 const c=await np();await login(c,'/admin/login','admin@suryodaya.example','demo-admin');await c.waitForURL('**/attendance');await c.goto(U);
 const row=p=>p.locator('table').first().locator('tbody tr',{hasText:'Vikas Jadhav'}).first();
 const net0=(await row(c).locator('td').nth(8).innerText());
 const pay=c.locator('details',{hasText:'Correct a pay rate'});await pay.locator('summary').click();await pay.locator('[name=item]').selectOption({label:'Vikas Jadhav'});await pay.locator('[name=amount]').fill('650');await pay.locator('[name=reason]').fill('Agreed rate was 650');await pay.locator('button').click();await pay.locator('.good').waitFor();
 ok('net pay corrected, original shown',(await row(c).innerText()).includes('was '+net0),await row(c).innerText());ok('shortfall appears',(await row(c).innerText()).includes('short'));
 const at=c.locator('details',{hasText:'Correct attendance or overtime'});await at.locator('summary').click();await at.locator('[name=item]').selectOption({label:'Ramesh Kale'});await at.locator('[name=mark]').selectOption('H');await at.locator('[name=day]').fill(mon(-2)+'-07');await at.locator('[name=reason]').fill('Left at noon');await at.locator('button').click();await at.locator('.good').waitFor();
 await c.locator('summary',{hasText:'Salary payments'}).click();const pr=c.locator('tr',{hasText:'DEMO-NEFT'}).nth(1);await pr.locator('summary').click();await pr.locator('[name=reason]').fill('Typed twice');await pr.locator('button').click();await pr.locator('text=Cancelled by').waitFor();ok('payment cancelled',true);
 const dep=c.locator('.deposits li').first();await dep.locator('summary').click();await dep.locator('[name=reason]').fill('Wrong challan');await dep.locator('button').click();await dep.locator('text=Cancelled by').waitFor();ok('deposit cancelled',true);
 await c.reload();await c.screenshot({path:out+'/fix-admin.png',fullPage:true});
 ok('register fits at 1440',await c.evaluate(()=>{const s=document.querySelector('.ledger').parentElement;return s.scrollWidth<=s.clientWidth}));
 await c.goto(`${B}/attendance?month=${mon(-2)}`);ok('corrected mark flagged on the register',await c.locator('.muster .fixed').count()===1);
 const q=await np();await login(q,'/login','auditor@suryodaya.example','demo-audit');await q.waitForURL('**/payroll');await q.goto(U);const h=await q.innerText('main');
 ok('auditor sees corrections and reasons',h.includes('Agreed rate was 650')&&h.includes('Left at noon')&&h.includes('Wrong challan'));ok('auditor has no forms',await q.locator('main form').count()===0);
 const href=await row(q).locator('a').getAttribute('href');const r=await q.request.get(B+href);ok('corrected payslip opens',r.status()===200);(await import('node:fs')).writeFileSync(out+'/fix.pdf',await r.body());
 ok('no page errors',!errs.length,errs.join());
}catch(e){f++;console.log('FAIL',e.message);}
await b.close();console.log('failures:',f);process.exit(f?1:0);
