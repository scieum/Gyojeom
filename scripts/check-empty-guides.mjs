import {launch,newWork,go} from './check-helpers.mjs';
import fixtures from './fixtures.js';
import path from 'node:path';
import assert from 'node:assert/strict';
const ctx=await launch('empty-guides'),{page,tmp,app}=ctx;
console.log(tmp);
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
page.setDefaultTimeout(4000);
const shot=name=>page.screenshot({path:path.join(tmp,name+'.png')});
try{
  await newWork(ctx);
  const checks=[
    ['work/blocks','flow-empty'],['work/flow-review','review-empty'],['work/incoming','incoming-empty'],
    ['work/semester-hours','hours-empty'],['work/semester-confirm','semester-empty'],
    ['curriculum/year','year-view'],['curriculum/hours','hours-error'],['exam/schedule','ex-empty'],
    ...['groups','standards','check','view','rules'].map(k=>['curriculum/'+k,k+'-empty']),
    ['timetable','tt-subjects-empty'],['timetable/teachers','tt-teachers-empty'],['timetable/classes','tt-empty'],
    ['timetable/teacher','tt-empty'],['timetable/rooms','tt-rooms-empty'],['exam/assign',''],['exam/roster','']
  ];
  for(const [route,id] of checks){
    await go(page,'#/'+route);
    const guide=page.locator((id?'#'+id:'.gyo-empty-guide')+':visible').first();
    try{
      await guide.waitFor();
      await guide.locator('.gyo-art svg').waitFor();
      assert.ok(await guide.locator('.gyo-empty-act :is(button,a)').count());
      assert.equal(await guide.locator('.gyo-art svg').evaluate(el=>getComputedStyle(el).animationName),'gyo-float');
      await page.waitForTimeout(660);
      assert.ok(await guide.evaluate(el=>{
        const art=el.querySelector('svg').getBoundingClientRect(),body=document.querySelector('#app').getBoundingClientRect();
        return Math.abs(art.x+art.width/2-body.x-body.width/2)<24;
      }),route+' center');
      await shot(route.replaceAll('/','-'));console.log('PASS',route);
    }catch(e){errors.push(route+': '+e.message.slice(0,120));console.log(route,(await page.innerText('#app')).slice(0,140))}
  }
  await go(page,'#/work/upload/enroll');
  const file=path.join(tmp,'enroll.xlsx');
  await fixtures.makeEnrollXlsx(file);await ctx.queue([file]);await page.click('#enroll-pick');await page.waitForSelector('#enroll-summary');
  await page.setViewportSize({width:1900,height:630});
  await go(page,'#/work/blocks');
  await page.waitForSelector('#flow-empty');
  await page.waitForTimeout(750);
  await shot('flow-wide');
  assert.equal(await page.getAttribute('#flow-empty a','href'),'#/work/sections');
  const center=await page.locator('#flow-empty').evaluate(el=>{
    const rect=el.getBoundingClientRect(),art=el.querySelector('.gyo-art').getBoundingClientRect(),btn=el.querySelector('a').getBoundingClientRect();
    return [art.x+art.width/2-rect.x-rect.width/2,(art.top+btn.bottom)/2-rect.y-rect.height/2];
  });
  assert.ok(center.every(x=>Math.abs(x)<12),JSON.stringify(center));
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('#flow-empty svg').evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.click('#flow-empty a');await page.waitForSelector('input[id^="sec-"]');
  assert.deepEqual(errors,[]);
  console.log('PASS wide, motion, reduced motion, CTA');
}finally{await app.close()}
