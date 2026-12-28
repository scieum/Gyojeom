import assert from 'node:assert/strict';
import path from 'node:path';
import c from '../lib/curriculum.js';
import w from '../lib/work.js';
import sample from './mixed-school.cjs';
import {launch,newWork,go} from './check-helpers.mjs';
const ctx=await launch('mixed');
const {page,tmp}=ctx;
page.setDefaultTimeout(12000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  const file=await newWork(ctx),doc=w.readDoc(file);
  const {doc:src,plan}=sample.school({mode:'diverse'});
  const cur=c.emptyCurriculum(2025);
  cur.classes=8;
  cur.groups=[4,3,2].map(k=>({name:k+'학점',sem:4,min:k===4?4:2,max:k===4?4:2,credits:k*(k===4?4:2)}));
  cur.subjects=plan.update.mobile.specs.map(({name,credit,classes,teachers},i)=>{
    const selected=i<src.subject.length;
    return {id:i+1,name,credit,classes,teachers,category:selected?'과학':credit===1?'체육':'예술',
      type:'일반선택',area:selected?'학생선택':'학교지정',group:selected?credit+'학점':null,
      sems:[0,0,0,0,credit,0],note:!selected&&credit===2?'교차':''};
  });
  c.writeCurriculum(path.join(path.dirname(file),'2025학년도_입학_편제표.gyojeom'),cur);
  doc.subject=src.subject;doc.student=src.student.map((s,i)=>({...s,name:'가상'+i}));
  doc.enrollment=src.enrollment;
  doc.block_group=cur.groups.map(g=>({group:g.name,pick:g.min,blocks:g.min}));
  doc.section=src.section.filter(x=>x.subject_id<1000000);
  w.writeDoc(file,doc);
  await go(page,'#/curriculum/plans');
  await page.locator('#mobile-preview').waitFor();
  await page.check('#plan-base');
  await page.locator('.plan-card',{hasText:'201 / 201명'}).waitFor();
  assert.equal(await page.locator('#week-grid [data-slot]').count(),29);
  await page.screenshot({path:path.join(tmp,'mixed.png'),fullPage:true,animations:'disabled'});
  await page.click('[data-plan="A"]');
  await page.locator('[data-release]').waitFor();
  for(const x of plan.update.mobile.required)await page.fill('#max-'+x.id,'26');
  await page.click('#sections-save');
  await page.locator('#sections-saved').waitFor();
  await go(page,'#/work/blocks');
  await page.click('#blocks-run');
  await page.locator('#blocks-result h2').first().waitFor();
  await go(page,'#/work/assign');
  await page.click('#assign-run');
  await page.locator('[data-mixed-audit]',{hasText:'201/201명'}).waitFor();
  assert.equal(w.readDoc(file).assignment.length,2010);
  assert.ok(w.readDoc(file).section.every(x=>x.max_size===26));
  assert.deepEqual(errors,[]);
  await page.screenshot({path:path.join(tmp,'assigned.png'),animations:'disabled'});
  console.log('혼합 이동반 201명 · 29교시 통과',tmp);
}catch(e){
  console.log(errors,(await page.locator('#app').innerText()).slice(0,500));
  throw e;
}finally{await ctx.app.close()}
