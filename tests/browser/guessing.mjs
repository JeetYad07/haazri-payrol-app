import { chromium } from 'playwright-core';
const B=process.env.BASE_URL;const b=await chromium.launch({channel:'chrome'});let f=0;const ok=(n,c,x='')=>{console.log(c?'PASS':'FAIL',n,c?'':x);if(!c)f++;};
const attempt=async(p,path,e,w)=>{await p.goto(B+path);await p.fill('[name=email]',e);await p.fill('[name=password]',w);await p.click('button.primary');};
try{for(const [path,e,right] of [['/admin/login','admin@neelam.example','demo-admin'],['/owner/login','owner@haazri.example','demo-owner']]){
 const p=await b.newPage();p.setDefaultTimeout(20000);for(let i=0;i<5;i++){await attempt(p,path,e,'guess'+i);await p.waitForSelector('text=incorrect');}
 await attempt(p,path,e,right);await p.waitForSelector('text=Too many attempts');ok('blocked after 5 guesses: '+path,true);}
 const p=await b.newPage();const r=await p.goto(B+'/login');ok('pages cannot be framed or indexed',r.headers()['x-frame-options']==='DENY'&&r.headers()['x-robots-tag'].includes('noindex'));
}catch(e){f++;console.log('FAIL',e.message);}
await b.close();console.log('failures:',f);process.exit(f?1:0);
