import { chromium } from 'playwright-core';
const B=process.env.BASE_URL, out=process.argv[2];
const b=await chromium.launch({channel:'chrome'});
let fails=0; const ok=(n,c,x='')=>{console.log(c?'PASS':'FAIL',n,c?'':x); if(!c)fails++;};
const d=new Date(), mon=k=>{const x=new Date(Date.UTC(d.getFullYear(),d.getMonth()+k,1));return x.toISOString().slice(0,7)};
async function login(path,email,pw,opts={}){const c=await b.newContext({viewport:{width:1440,height:900},...opts});const p=await c.newPage();p.setDefaultTimeout(20000);p.errs=[];p.on('response',r=>r.status()>=400&&p.errs.push(r.status()+' '+r.url()));p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>m.type()==='error'&&p.errs.push(m.text()));
 await p.goto(B+path);await p.fill('[name=email]',email);await p.fill('[name=password]',pw);await p.click('button.primary');return p;}
async function admin(){
 const p=await login('/admin/login','admin@suryodaya.example','demo-admin');await p.waitForURL('**/attendance');
 await p.waitForSelector('.day');ok('this month opens on today',await p.locator('.day li').count()===10);await p.fill('.filters .search','w03');ok('filter finds a worker',await p.locator('.day li').count()===1);await p.fill('.filters .search','');
 await p.click('text=Whole month');await p.waitForSelector('.muster');await p.screenshot({path:out+'/attendance.png'});
 // fill today, set overtime, save, reload
 const day=p.locator('.muster thead button:not(:disabled)').last();await day.click();
 await p.click('text=Save attendance');await p.waitForSelector('text=Attendance saved.');
 await p.click('text=One day');await p.locator('.day input').first().fill('2');await p.click('text=Save attendance');await p.waitForSelector('.savebar .good');
 await p.screenshot({path:out+'/day.png'});await p.reload();await p.click('text=Whole month');
 ok('attendance and overtime survive reload',(await p.locator('.muster tbody tr').first().locator('button:not(:disabled)').last().innerText()).replace(/\s/g,'')==='P2');
 await p.goto(`${B}/payroll?month=${mon(-1)}`);await p.screenshot({path:out+'/draft.png',fullPage:true});
 const foot=()=>p.locator('tfoot td').allInnerTexts(); const before=await foot();
 await p.click('text=Approve and lock payroll');await p.waitForSelector('text=These figures are locked');
 const after=await foot();ok('approved totals equal draft',before.slice(3,9).join()===after.slice(3,9).join(),before+' | '+after);
 ok('fresh month says not paid yet',/Not paid yet[\s\S]*Not deposited yet/.test(await p.innerText('.totals')));
 await p.click('.tabs a:text("PF and ESI")');const pf=p.locator('.funds section').first();await pf.locator('summary').click();const want=(await pf.locator('.line dd').innerText()).replace(/,/g,'');
 ok('deposit amount is filled in',await pf.locator('[name=amount]').inputValue()===want);await pf.locator('[name=reference]').fill('CH-1');await pf.locator('button').click();await pf.locator('text=PF deposit recorded.').waitFor();
 ok('PF shows as deposited',(await pf.innerText()).includes('Deposited')&&await pf.locator('.good').count()===2&&await pf.locator('[name=amount]').inputValue()==='');await p.screenshot({path:out+'/funds.png',fullPage:true});
 await p.click('.tabs a:text("Payments")');const each=p.locator('details',{hasText:'Separate payment for each worker'});await each.locator('summary').first().click();
 const refs=each.locator('[name^=reference-]');await refs.nth(0).fill('UPI-1');await refs.nth(1).fill('upi-1');await each.locator('button').click();await each.locator('text=have the same reference').waitFor();ok('repeated reference refused',true);
 await each.locator('[name^=reference-]').nth(0).fill('UPI-1');await each.locator('[name^=reference-]').nth(1).fill('UPI-2');await each.locator('button').click();await each.locator('text=2 payments recorded.').waitFor();ok('separate payments keep their own references',await p.locator('td:text-is("UPI-1")').count()===1&&await p.locator('td:text-is("UPI-2")').count()===1);
 const bulk=p.locator('details',{hasText:'One transfer for everyone'});await bulk.locator('summary').click();await bulk.locator('[name=reference]').fill('TEST-1');await bulk.locator('button').click();await p.waitForSelector('text=8 payments recorded.');
 ok('one transfer shows as one line',(await p.locator('.group > summary').innerText()).includes('8 workers'));ok('summary says paid in full',(await p.innerText('.totals')).includes('Paid in full'));await p.screenshot({path:out+'/payments.png',fullPage:true});
 await p.click('.tabs a:text("Wages")');await p.waitForSelector('tfoot');ok('net now matches paid',(await p.locator('tfoot .good').count())===1);
 await p.goto(`${B}/attendance?month=${mon(-1)}`);ok('approved month not editable',await p.locator('.muster tbody button:not(:disabled)').count()===0);
 await p.goto(`${B}/payroll?month=${mon(-2)}`);await p.screenshot({path:out+'/locked.png',fullPage:true});
 const href=await p.locator('a:text("PDF")').first().getAttribute('href');const r=await p.request.get(B+href);ok('payslip pdf',r.headers()['content-type']==='application/pdf');
 (await import('node:fs')).writeFileSync(out+'/payslip.pdf',await r.body());
 const adminFoot=await foot();
 for(const [n,u] of [['workers','/employees'],['settings','/settings']]){await p.goto(B+u);await p.screenshot({path:`${out}/${n}.png`,fullPage:true});}
 await p.goto(B+'/employees');const a=p.locator('section',{hasText:'Add a worker'}).last();
 await a.locator('[name=name]').fill('Test Person');await a.locator('[name=code]').fill('W99');await a.locator('[name=trade]').fill('Helper');await a.locator('[name=rate]').fill('600');await a.locator('button').click();
 await p.waitForSelector('text=Test Person added.');
 await p.goto(B+'/settings');await p.fill('[name=otMultiplier]','1.5');await p.click('text=Save settings');await p.waitForSelector('text=Settings saved');
 ok('no browser errors (admin)',!p.errs.length,p.errs.join('; '));
 const q=await login('/login','auditor@suryodaya.example','demo-audit');await q.waitForURL('**/payroll');
 await q.goto(`${B}/payroll?month=${mon(-2)}`);const af=await q.locator('tfoot td').allInnerTexts();ok('auditor sees the same totals',af.join()===adminFoot.join(),af+' | '+adminFoot);
 ok('auditor sees the unpaid salary',await q.locator('tbody .bad').count()>0);
 await q.click('.tabs a:text("Payments")');await q.waitForSelector('text=DEMO-NEFT-');ok('auditor sees payment references',await q.locator('text=DEMO-NEFT-').count()===8);
 ok('auditor has no forms',await q.locator('main form').count()===0);await q.screenshot({path:out+'/auditor.png'});
 for(const u of ['/employees','/settings']){await q.goto(B+u);ok('auditor refused '+u,q.url().endsWith('/payroll'),q.url());}
 await q.goto(`${B}/payroll?month=${mon(0)}`);ok('auditor cannot open other months',!(await q.locator('h1').innerText()).includes(new Intl.DateTimeFormat('en',{month:'long'}).format(d)));
 ok('payslip for auditor',(await q.request.get(B+href)).status()===200);
 return href;
}
async function other(){
 const p=await login('/admin/login','admin@neelam.example','demo-admin');await p.waitForURL('**/attendance');await p.screenshot({path:out+'/neelam.png'});
 ok('second company sees only its workers',!(await p.content()).includes('Ramesh Kale'));
 const w=await login('/admin/login','auditor@neelam.example','demo-audit');await w.waitForSelector('text=signs in on the auditor page');ok('auditor refused at admin login',true);
 const x=await login('/login','auditor@neelam.example','wrong');await x.waitForSelector('text=incorrect');ok('wrong password refused',true);
 const a=await b.newContext();const r=await a.request.get(B+'/payroll',{maxRedirects:0});ok('signed out is redirected',r.status()===307);
 return p;
}
async function mobile(){
 const c=await b.newContext();const l=await c.newPage();await l.setViewportSize({width:1440,height:900});await l.goto(B+'/login');await l.screenshot({path:out+'/login.png'});
 const p=await login('/admin/login','admin@neelam.example','demo-admin',{viewport:{width:390,height:844}});await p.waitForSelector('.day');await p.screenshot({path:out+'/mobile.png'});
 await p.setViewportSize({width:360,height:740});const wide=[],tiny=[];
 for(const u of ['/attendance','/payroll?month='+mon(-1),...['wages','payments','funds','corrections'].map(x=>`/payroll?month=${mon(-2)}&tab=${x}`),'/employees','/settings','/password']){await p.goto(B+u);await p.waitForLoadState('networkidle');
  const r=await p.evaluate(()=>{document.querySelectorAll('main details').forEach(d=>{d.removeAttribute('name');d.open=true;});const seen=e=>e.getBoundingClientRect().height>0;return{w:document.documentElement.scrollWidth>innerWidth||[...document.querySelectorAll('.scroll')].some(e=>e.scrollWidth>e.clientWidth+1),t:[...document.querySelectorAll('a,button,summary,select,input')].filter(e=>seen(e)&&e.getBoundingClientRect().height<40).map(e=>e.innerText||e.name)};});if(r.w)wide.push(u);if(r.t.length)tiny.push(u+' '+r.t[0]);}
 ok('no page scrolls sideways on a small phone',!wide.length,wide.join());ok('everything is easy to tap on a phone',!tiny.length,tiny.join());await p.setViewportSize({width:390,height:844});
 await p.goto(`${B}/payroll?month=${mon(-2)}`);await p.screenshot({path:out+'/mobile-wages.png'});ok('payroll fits a phone',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.cards').scrollWidth<=innerWidth));
 ok('no sideways overflow on phone',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}
const res=await Promise.allSettled([admin(),other(),mobile()]);
for(const r of res)if(r.status==='rejected'){fails++;console.log('FAIL',r.reason.message);}
if(res[0].value&&res[1].value)ok('other company cannot fetch the payslip',(await res[1].value.request.get(B+res[0].value)).status()===404);
await b.close();console.log('failures:',fails);process.exit(fails?1:0);
