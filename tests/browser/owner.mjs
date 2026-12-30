import { chromium } from 'playwright-core';
const B=process.env.BASE_URL,out=process.argv[2];const b=await chromium.launch({channel:'chrome'});let f=0;const ok=(n,c,x='')=>{console.log(c?'PASS':'FAIL',n,c?'':x);if(!c)f++;};
const errs=[];const np=async()=>{const p=await(await b.newContext({viewport:{width:1280,height:850}})).newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errs.push(e.message));return p;};
const login=async(p,path,e,w)=>{await p.goto(B+path);await p.fill('[name=email]',e);await p.fill('[name=password]',w);await p.click('button.primary');};
try{
 const o=await np();await o.goto(B+'/owner');ok('panel needs sign-in',o.url().endsWith('/owner/login'));
 await login(o,'/owner/login','admin@suryodaya.example','demo-admin');await o.waitForSelector('text=incorrect');ok('client admin refused at owner login',true);
 await login(o,'/owner/login','owner@haazri.example','demo-owner');await o.waitForSelector('h1:text("Companies")');
 await o.fill('[name=company]','Client Demo Works');await o.fill('[name=place]','Demo Road');await o.selectOption('[name=color]','#1e3a7b');await o.fill('[name=name]','Client Owner');await o.fill('[name=email]','client@demo.example');await o.click('button:text("Add company")');
 const temp=(await o.locator('text=temporary password').innerText()).match(/password (\S+) \(/)[1];
 await o.locator('summary').first().click();await o.screenshot({path:out+'/owner.png',fullPage:true});
 const c=await np();await c.goto(B+'/admin/login');ok('sign-in page names no companies',!/suryodaya|neelam/i.test(await c.content()));
 await login(c,'/admin/login','client@demo.example',temp);await c.waitForURL('**/password');await c.goto(B+'/payroll');ok('temporary password must be changed',c.url().endsWith('/password'));
 await c.fill('[name=current]',temp);await c.fill('[name=next]','my-own-password');await c.click('button.primary');await c.waitForURL('**/attendance');
 const h=await c.content();ok('client sees only their company',h.includes('Client Demo Works')&&!/Suryodaya|Neelam|Ramesh/.test(h));
 await c.goto(B+'/employees');await c.locator('[name=name]').fill('First Worker');await c.fill('[name=code]','W01');await c.fill('[name=trade]','Helper');await c.locator('[name=rate]').first().fill('600');await c.click('button:text("Add worker")');await c.waitForSelector('text=First Worker added.');
 await c.goto(B+'/settings');await c.click('summary');const a=c.locator('details');await a.locator('[name=name]').fill('New Auditor');await a.locator('[name=email]').fill('aud@demo.example');await a.locator('[name=from]').fill('2026-11-01');await a.locator('[name=to]').fill('2026-12-31');await a.locator('[name=expires_on]').fill('2030-01-31');await a.locator('button').click();
 await a.locator('text=temporary password').waitFor();ok('client can add an auditor',true);
 await c.goto(B+'/owner');ok('client cannot open the panel',c.url().endsWith('/owner/login'));
 await o.reload();const li=o.locator('.companies li').last();ok('worker count shown, not details',(await li.innerText()).includes('1 workers')&&!(await o.content()).includes('First Worker'));
 await li.locator('summary').click();await li.locator('button:text("Pause company")').click();await li.locator('.bad:text("Paused")').waitFor();
 await c.goto(B+'/attendance');ok('pausing signs the client out',c.url().endsWith('/login'),c.url());
 await login(c,'/admin/login','client@demo.example','my-own-password');await c.waitForSelector('text=paused');ok('paused client cannot sign in',true);
 await li.locator('button:text("Resume company")').click();await li.locator('.good:text("Active")').waitFor();
 await login(c,'/admin/login','client@demo.example','my-own-password');await c.waitForURL('**/attendance');ok('resumed client can sign in',true);
 await li.locator('button:text("Reset password")').first().click();await li.locator('text=Temporary password').waitFor();await c.goto(B+'/attendance');ok('reset signs the user out',c.url().endsWith('/login'),c.url());
 ok('no page errors',!errs.length,errs.join());
}catch(e){f++;console.log('FAIL',e.message);}
await b.close();console.log('failures:',f);process.exit(f?1:0);
