import {launch,prepare,go} from './check-helpers.mjs';
import fx from './fixtures.js';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const ctx=await launch('ui-review',{classes:[8,8,3]});
const {page,app,tmp}=ctx, errors=[];
console.log(tmp);
page.setDefaultTimeout(7000);
page.on('pageerror',e=>errors.push(e.message));
try{
 const enrollFile=path.join(tmp,'enroll.xlsx'),promoteFile=path.join(tmp,'promote.xlsx');
 await fx.makeEnrollXlsx(enrollFile);await fx.makePromoteXlsx(promoteFile);
 await prepare(ctx,'assign',{enrollFile,promoteFile});
 await app.evaluate(({BrowserWindow})=>{const win=BrowserWindow.getAllWindows()[0];win.setSize(win.getSize()[0],1080)});
 const audit=[];
 for(const route of ['work/upload/enroll','work/sections','timetable/teachers','work/assign','exam','work/textbooks','curriculum','promote','work/export']){
  await go(page,'#/'+route);await page.waitForTimeout(520);
  await page.screenshot({path:path.join(tmp,route.replaceAll('/','-')+'.png'),animations:'disabled'});
  console.log(route,await page.locator('h1').first().textContent({timeout:500}).catch(()=>''));
 }
 await page.click('#nav-operations');
 const panel=page.locator('#operations');
 await page.waitForSelector('#op-menu summary');
 for(let i=0;i<9;i++){
  await page.click('#op-menu summary');await page.click('#op-tab'+i);
  if(i===3){await page.click('#op-try');await page.locator('[id^=op-apply]').first().waitFor()}
  if(i===6){await page.fill('#op-시수','3');await page.click('#op-add')}
  await panel.evaluate(n=>n.scrollIntoView({block:'center'}));
  await page.waitForTimeout(300);
  await panel.screenshot({path:path.join(tmp,'op'+i+'.png'),animations:'disabled'});
  if(i===0||i===6)await page.screenshot({path:path.join(tmp,'screen'+i+'.png'),animations:'disabled'});
  assert.equal(await page.locator('#nav-operations').getAttribute('aria-current'),'page');
  const result=await panel.evaluate(n=>({title:n.querySelector('summary').textContent,width:n.clientWidth,height:n.clientHeight,overflow:n.scrollWidth-n.clientWidth,
   tooWide:[...n.querySelectorAll('input,select,button')].filter(e=>e.offsetWidth&&e.getBoundingClientRect().right>n.getBoundingClientRect().right+1).map(e=>e.id)}));
  audit.push(result);
 }
 console.log(JSON.stringify(audit));fs.writeFileSync(path.join(tmp,'audit.json'),JSON.stringify(audit,null,2));
 assert.deepEqual(errors,[]);assert.ok(audit.every(r=>r.overflow<2&&!r.tooWide.length));
}finally{await app.close()}