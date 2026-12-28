import {launch,newWork,go} from './check-helpers.mjs';
import assert from 'node:assert/strict';
import work from '../lib/work.js';
import path from 'node:path';
const ctx=await launch('versions');
const {page,tmp}=ctx;
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(6000);
try{
 const file=await newWork(ctx);
 const doc=work.readDoc(file);
 doc.student=['20101','20102','20103','20104'].map((student_no,i)=>({student_no,name:'예시'+i}));
 doc.promotion={plan:{20101:1,20102:1,20103:2,20104:2},rules:{count:2,limits:{},pairs:[],together:[['20101','20102']]}};
 work.writeDoc(file,doc);
 await go(page,'#/work/versions');
 await page.fill('#v-name','균형안');
 await page.click('#v-save');
 await page.waitForFunction(()=>document.querySelector('#v-select')?.options.length===1);
 await page.click('#v-copy');
 await page.waitForFunction(()=>document.querySelector('#v-select')?.options.length===2);
 await go(page,'#/work');
 const modified=work.readDoc(file);
 modified.promotion.plan[20102]=2;
 work.writeDoc(file,modified);
 await go(page,'#/work/versions');
 await page.getByText('배정이 달라지는 학생 1명').waitFor();
 const metric=label=>page.locator('#v-stats tbody tr').filter({hasText:label}).locator('td').allTextContents();
 assert.deepEqual(await metric('조건 위반'),['조건 위반','0','0','0']);
 assert.deepEqual(await metric('반 인원 차'),['반 인원 차','2','0','-2']);
 assert.deepEqual(await metric('동일반 희망 반영'),['동일반 희망 반영','0','1','+1']);
 await page.screenshot({path:path.join(tmp,'versions.png')});
 await page.evaluate(()=>{window.confirm=()=>true});
 await page.click('#v-restore');
 await page.waitForFunction(()=>document.querySelector('#v-select')?.options.length===3);
 assert.equal(work.readDoc(file).promotion.plan[20102],1);
 for(const v of ['mobile','term1','term2']){
   await page.selectOption('#version-mode',v);
   await page.waitForFunction(()=>!document.querySelector('#version-mode').disabled);
   assert.equal(await page.locator('#v-select option').count(),0);
 }
 assert.deepEqual(errors,[]);
 console.log('버전 화면 검사 통과',tmp);
} finally {await ctx.app.close()}
