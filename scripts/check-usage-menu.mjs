import {launch,newWork,go} from './check-helpers.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
const ctx=await launch('usage-menu');
const {app,page,tmp}=ctx;
try{
  page.setDefaultTimeout(7000);
  await newWork(ctx);
  const keys=()=>page.locator('#side a[draggable=true]').evaluateAll(a=>a.map(b=>b.id.slice(4)));
  const start=['curriculum','students','sections','promote','assign','timetable','textbooks','operations','export','exam']; // 진급 적용은 진급반 다음 (피그마 509:22679)
  assert.deepEqual(await keys(),start);
  await page.locator('#nav-assign').press('Alt+ArrowDown'); // 학년별 업무의 맨 끝은 더 내려가지 않는다
  assert.deepEqual(await keys(),start);
  await page.dragAndDrop('#nav-textbooks','#nav-sections');
  assert.deepEqual(await keys(),start);
  await page.dragAndDrop('#nav-sections','#nav-curriculum',{targetPosition:{x:10,y:3}});
  assert.equal((await keys())[0],'sections');
  await go(page,'#/curriculum');
  await page.waitForSelector('#curriculum-empty');
  assert.equal((await keys())[0],'sections');
  await page.click('#nav-reset');
  assert.deepEqual(await keys(),start);
  await page.screenshot({path:path.join(tmp,'menu.png')});
  await app.evaluate(({ipcMain})=>{
    for(const key of ['usage','refresh','status'])ipcMain.removeHandler('ai:'+key);
    const resetsAt=Date.now()/1000+10980;
    const data=[{key:'claude',plan:'Max 5x',extra:'사용 안 함',windows:[{win:'5h',pct:32,resetsAt},{win:'wk',pct:37,resetsAt:resetsAt+345600},{win:'주간 · Fable',pct:0,resetsAt:resetsAt+345600}]},{key:'chatgpt',plan:'Pro',credits:0,windows:[{win:'wk',pct:7,resetsAt:resetsAt+518400}]}];
    ipcMain.handle('ai:usage',()=>data);
    ipcMain.handle('ai:status',()=>({online:false}));
    ipcMain.handle('ai:refresh',(_,id)=>{for(const d of data)if(!id||d.key===id){d.at=Date.now();d.windows[0].pct++}});
  });
  await page.evaluate(async()=>{const ai=await import('./ai.mjs');await ai.meter({fresh:true})});
  const dialog=page.locator('#usage-detail');
  const before=page.url();
  for(const part of ['img','[data-pct]','b']){
    for(const target of await page.locator('#ai-meter '+part).all()){
      await target.click();
      await dialog.waitFor({state:'visible'});
      assert.equal(page.url(),before);
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      assert.equal(page.url(),before);
    }
  }
  await page.click('#ai-meter');
  await dialog.waitFor({state:'visible'});
  assert.equal(page.url(),before);
  assert.equal(await dialog.locator('progress').count(),4);
  assert.match(await dialog.innerText(),/0 남음/);
  await page.screenshot({path:path.join(tmp,'usage.png')});
  await dialog.getByLabel('Codex 새로고침').click();
  await dialog.getByText('8% 사용됨').waitFor();
  await dialog.getByLabel('Claude 세션 하단 고정').click();
  await page.keyboard.press('Escape');
  assert.doesNotMatch(await page.innerText('#ai-meter'),/32%/);
  await page.click('#ai-meter');await dialog.getByLabel('AI 연결 설정').click();
  await page.waitForURL(/#\/settings\/ai$/);
  console.log('메뉴 그룹·드래그·키보드·저장, 사용량 창·고정·갱신·설정 확인',tmp);
}finally{await app.close()}
