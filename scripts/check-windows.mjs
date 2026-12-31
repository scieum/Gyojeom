import { _electron as electron } from 'playwright-core';
import {prepare,go} from './check-helpers.mjs';
import {makeEnrollXlsx,makeCurriculumXlsx,makePromoteXlsx} from './fixtures.js';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import assert from 'node:assert/strict';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gyojeom-preview-'));
fs.mkdirSync(path.join(tmp,'userdata'));
fs.writeFileSync(path.join(tmp,'userdata','school.json'),JSON.stringify({name:'○○고등학교',kind:'일반고',office:'강원특별자치도교육청',classes:[8,8,8],neis:{course:'주간',track:'일반계',dept:'일반학과'}}));
const app=await electron.launch({executablePath:path.resolve(process.argv[2]),env:{...process.env,GYOJEOM_USER_DATA:path.join(tmp,'userdata'),GYOJEOM_WORK_DIR:path.join(tmp,'works')}});
try {
  const page=await app.firstWindow();
  page.setDefaultTimeout(10000);
  // Acknowledge the automatic placement result before interacting with the next screen.
  const result=page.locator('dialog.br-dialog[open]');
  await page.addLocatorHandler(result,async()=>{
    await result.locator('#br-title').waitFor();
    await result.locator('button').click();
  });
  page.on('pageerror',err=>console.error(err.message));
  assert.ok(await app.evaluate(({app})=>app.isPackaged));
  await app.evaluate(({dialog})=>{
    globalThis.files=[];
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[globalThis.files.shift()]});
  });
  const queue=paths=>app.evaluate((_,items)=>globalThis.files.push(...items),paths);
  const enrollFile=path.join(tmp,'수강신청.xlsx'),promoteFile=path.join(tmp,'진급자료.xlsx'),curr=path.join(tmp,'편제표.xlsx');
  await makeEnrollXlsx(enrollFile);
  await makePromoteXlsx(promoteFile);
  await makeCurriculumXlsx(curr);
  const snap=async name=>{
    await page.mouse.move(1,1);
    await page.waitForTimeout(420);
    await page.screenshot({path:path.join(tmp,name+'.png')});
  };
  await prepare({page,tmp,queue},'assign',{ sections: '5', enrollFile,promoteFile,blocks:['6','6']});
  await snap('assignment');
  await go(page,'#/work/headcount');
  await page.waitForSelector('#headcount-kind');
  await snap('headcount');
  await page.click('#nav-curriculum');
  await queue([curr]);
  await page.click('#curriculum-import');
  await page.waitForSelector('#curriculum-table');
  await snap('curriculum');
  await go(page,'#/promote/rules'); // 진급반 조건 탭
  await page.waitForSelector('#pm-rules');
  await page.fill('#count','8');
  await page.locator('#count').dispatchEvent('change');
  await page.click('#assign');
  await page.waitForSelector('#pc-cards button');
  await page.click('#pc-cards button');
  await page.click('#pc-apply');
  await page.click('dialog.ask .ask-primary'); // 적용할까요? 교점 화면 안 알림창 (src/ask.js)
  await page.waitForSelector('#pm-board');
  await snap('rooms');
  await page.click('#nav-exam');
  await page.waitForSelector('.ex-tab-period');
  await go(page,'#/exam/rooms');
  await page.waitForSelector('#ex-room-add');
  if (!await page.isVisible('#ex-room-edit')) await page.click('#ex-room-list-edit, #ex-rooms-import'); // 고사실이 없으면 빈 화면의 불러오기
  await page.waitForSelector('#save-rooms');
  console.log('Packaged app checked using 201 generated students.');
}finally{await app.close();}
