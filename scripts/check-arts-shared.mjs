import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { launch, newWork, go } from './check-helpers.mjs';
import tf from '../lib/timetable-file.js';
const ctx = await launch('arts-shared');
const {page, app, tmp} = ctx;
const errors=[];
page.on('pageerror', e=>{errors.push(e.message);console.error(e.message)});
page.setDefaultTimeout(9000);
console.log(tmp);
const snap = (selector,name)=>page.locator(selector).screenshot({path:path.join(tmp,name+'.png')});
try {
  const file=await newWork(ctx), dir=path.dirname(file);
  const doc=JSON.parse(fs.readFileSync(file));
  doc.student=Array.from({length:24},(_,i)=>({student_no:String(30101+i),name:'예시 '+(i+1)}));
  doc.subject=[];doc.block_group=[];doc.enrollment=[];doc.section=[];doc.assignment=[];
  for(const semester of [1,2]){
    const group=semester+'학기 예술';
    doc.block_group.push({group,blocks:1,pick:1});
    for(const [i,name] of ['음악과 미디어','미술과 매체'].entries()){
      const id=semester*10+i;
      doc.subject.push({id,name,semester,group,pick:1});
      doc.section.push({id,index:1,subject_id:id,block:1,max_size:24,base_size:24});
      doc.student.forEach(({student_no},j)=>{
        if((j+semester)%2===i)doc.enrollment.push({student_no,subject_id:id});
      });
    }
  }
  const check=async()=>{
    fs.writeFileSync(file,JSON.stringify(doc));
    await go(page,'#/work/semester-confirm');
    await page.click('#arts-check');
    await page.waitForSelector('#arts-result b');
    assert.deepEqual(JSON.parse(fs.readFileSync(file)),doc);
    return page.innerText('#arts-result');
  };
  assert.match(await check(),/예상 배정 · 24명 모두 교차 배정/);
  await snap('.sem-main','preview');
  await page.click('#arts-result button');
  await go(page,'#/timetable');
  doc.assignment=doc.enrollment.map(a=>({...a,section_id:a.subject_id}));
  doc.assignment[24].section_id=doc.assignment[24].subject_id=21;
  doc.assignment[25].section_id=null;
  assert.match(await check(),/저장된 배정 · 2명 확인 필요/);
  await snap('.sem-main','issues');
  await go(page,'#/timetable');
  doc.section=doc.section.slice(0,2);doc.assignment=doc.assignment.slice(0,12);
  assert.match(await check(),/검증 대기/);
  await snap('.sem-main','wait');
  fs.writeFileSync(path.join(dir,'2027학년도_입학_편제표.gyojeom'),JSON.stringify({
    format:'gyojeom-curriculum',version:1,entry_year:2027,classes:8,cca:[],groups:[],
    subjects:[{id:1,type:'일반선택',area:'학교지정',category:'국어',name:'공통국어1',note:'',credit:4,sems:[4,0,0,0,0,0]}]
  }));
  const tt=tf.newYear(2027);
  tt.teachers=['a','b','c'].map((id,i)=>({id,name:'국어 '+(i+1),category:'국어'}));
  tt.terms[1].takes={'1:공통국어1':{a:8,b:8}};
  tf.writeYear(dir,tt);
  await go(page,'#/timetable');
  await page.click('[data-pick="국어"]');
  await page.click('[data-share]');
  const fields=page.locator('.shared-editor input');
  await fields.nth(0).fill('2');await fields.nth(1).fill('1');
  assert.ok(await page.isDisabled('[data-apply]'));
  await snap('.tt-main','short');
  await fields.nth(2).fill('1');
  await snap('.tt-main','edit');
  await page.click('[data-apply]');
  await page.waitForSelector('.shared-value');
  assert.match(await page.innerText('#tt-takes'),/주 시수\s*16\s*8\s*8/);
  assert.doesNotMatch(await page.innerText('.tt-main'),/16개를 나눴어요/);
  await snap('.tt-main','applied');
  await page.click('[data-pick="반별 시수"]');
  await page.selectOption('#tt-allocation select','1:공통국어1');
  assert.equal(await page.locator('#tt-allocation tbody tr').count(),8);
  assert.equal(await page.locator('#tt-allocation tbody tr').getByText('일치').count(),8);
  await page.click('[data-pick="국어"]');
  await page.click('[data-share]');
  await fields.nth(1).fill('2');await fields.nth(2).fill('');
  await page.click('[data-apply]');
  await page.locator('.shared-editor').first().waitFor({state:'detached'});
  assert.match(await page.innerText('#tt-takes'),/주 시수\s*16\s*16\s*0/);
  assert.deepEqual(errors,[]);
  console.log('OK');
} finally { await app.close(); }
