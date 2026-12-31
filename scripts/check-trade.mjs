import assert from 'node:assert/strict';
import { launch,newWork } from './check-helpers.mjs';
import work from '../lib/work.js';
import path from 'node:path';
const ctx=await launch('trade');
const {page,tmp}=ctx;
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(8000);
try{
  const file=await newWork(ctx);
  const doc=work.readDoc(file);
  const rows=[],plan={};
  for(let i=0;i<208;i++){
    const no='2'+String(1+Math.floor(i/26)).padStart(2,'0')+String(i%26+1).padStart(2,'0');
    const name=['김민지','박민지','김민지'][i]??'학생'+String(i+1).padStart(3,'0');
    doc.student.push({student_no:no,name,gender:i%2?'남':'여'});
    rows.push({no,name,year:2,term:1,group:'수학',subject:'수학',units:3,key:'2-1',grade:i===26?1.25:1+i%5,raw:100-i%60,mean:70,sd:16});
    plan[no]=1+Math.floor(i/26);
  }
  const rules={count:8,limits:{},pairs:[['20101','20201']],sports:[['20101'],['20201'],['20301'],['20601']],together:[['20102','20103'],['20105','20306'],['20402','20502']]};
  doc.promotion={rows,plan,rules,pins:{20301:3}};
  work.writeDoc(file,doc);
  await page.click('#nav-promote');
  await page.waitForSelector('#pm-board');
  // 같은 이름 단추: 누르면 눌린 모양, 같은 반 김민지 두 명이 '+N명' 안에 숨지 않고 표시된다 (피그마 484:22368)
  await page.click('#pm-same');
  await page.waitForSelector('#pm-same[aria-pressed="true"]');
  for(const no of ['20101','20103'])assert.ok(await page.locator(`.pm-st.same[data-no="${no}"]`).isVisible(),no);
  await page.screenshot({path:path.join(tmp,'same-name.png')});
  await page.click('#pm-same');
  await page.waitForSelector('#pm-same[aria-pressed="false"]');
  assert.equal(await page.locator('.pm-st.same').count(),0);
  // 분리 필요 단추: 같은 반이 아니어도 분리 필요 학생을 모두 음영으로 표시하고 오른쪽에 쌍을 모두 보여 준다 (피그마 496:22466)
  await page.click('#pm-sep');
  await page.waitForSelector('#pm-sep[aria-pressed="true"]');
  for(const no of ['20101','20201'])assert.ok(await page.locator(`.pm-st.sep[data-no="${no}"]`).isVisible(),no);
  const sepPairs=await page.locator('.pm-side .pm-people').count();
  assert.ok(sepPairs>=1);
  assert.match(await page.innerText('.pm-side h2'),new RegExp('분리 필요 학생 '+sepPairs+'쌍'));
  assert.equal(await page.locator('.pm-st.sep').count(),new Set(await page.locator('.pm-side .pm-person span').allTextContents()).size);
  await page.screenshot({path:path.join(tmp,'separate.png')});
  await page.click('#pm-sep');
  await page.evaluate(()=>{location.hash='#/promote/rules';}); // 진급반 조건 탭
  await page.waitForSelector('#pm-rules');
  // 운동부·쌍둥이 기본은 분리, 이름 같음도 나눈다는 안내 (피그마 499:22466)
  assert.equal(await page.inputValue('#sportMode'),'apart');
  assert.equal(await page.inputValue('#twinMode'),'apart');
  assert.match(await page.innerText('#rule-apart-note'),/이름이 같은 학생/);
  await page.locator('#rule-apart-note').scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(tmp,'rules.png')});
  await page.click('#assign');
  await page.waitForSelector('#pc-cards button');
  await page.screenshot({path:path.join(tmp,'desktop.png')});
  await ctx.app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1480,960));
  await page.waitForFunction(()=>innerWidth>1300);
  await page.locator('.promotion-compare').screenshot({path:path.join(tmp,'plans.png')});
  await page.click('[data-rank="1"]');
  await page.locator('#pc-board button:not(:disabled)').first().click();
  await page.locator('#pc-board .possible').first().click();
  await page.click('#pc-confirm');
  await page.click('[data-rank="0"]');
  await page.click('[data-rank="1"]');
  assert.equal(await page.isEnabled('#pc-undo'),true);
  await page.click('#pc-undo');
  await page.click('#pc-back');
  await page.click('.pm-st[data-no="20101"]'); // 반 배정 카드에서 학생을 고르면 오른쪽 칸에 '맞바꿀 학생 찾기'
  await page.click('#trade');
  await page.check('#pc-duplicates');
  assert.equal(await page.locator('#pc-board button').count(),3);
  await page.click('[data-no="20101"]');
  assert.equal(await page.locator('#pc-board .best').count(),3);
  assert.ok(await page.isDisabled('[data-no="20301"]'));
  assert.ok(await page.isDisabled('[data-no="20202"]'));
  assert.ok(await page.isDisabled('[data-no="20302"]'));
  assert.ok(await page.isEnabled('[data-no="20201"]'));
  await page.selectOption('#pc-grade','0.2');
  assert.ok(await page.isDisabled('[data-no="20201"]'));
  await page.selectOption('#pc-grade','0.3');
  await page.check('#pc-eligible');
  assert.equal(await page.locator('#pc-board button:disabled').count(),0);
  assert.equal(await page.locator('#pc-board .chosen').count(),1);
  assert.equal(await page.locator('[data-no="20301"]').count(),0);
  await page.click('[data-no="20201"]');
  assert.match(await page.innerText('.pc-preview'),/3 → 1쌍/);
  await page.locator('#pc-guide').evaluate(el=>el.scrollIntoView({block:'start'}));
  await page.screenshot({path:path.join(tmp,'trade.png')});
  await page.click('#pc-confirm');
  await page.click('#pc-undo');
  assert.equal(await page.locator('#pc-board .duplicate').count(),3);
  await page.click('[data-no="20101"]');
  await page.click('[data-no="20201"]');
  await page.click('#pc-confirm');
  await page.click('[data-no="20104"]');
  await page.selectOption('#pc-move',{label:'4반으로 이동'});
  await page.click('#pc-confirm');
  // 남은 박민지·김민지(같은 반 희망 쌍)는 이름 같음이 필수라 한 명을 옮겨야 적용할 수 있다 (사용자 2026-12-30)
  assert.ok(await page.isDisabled('#pc-apply'));
  await page.click('[data-no="20103"]');
  await page.selectOption('#pc-move',{index:1});
  await page.click('#pc-confirm');
  assert.deepEqual(work.readDoc(file).promotion.plan,plan);
  await page.evaluate(()=>{window.confirm=()=>true});
  await page.click('#pc-apply');
  await page.click('dialog.ask .ask-primary');
  await page.waitForSelector('#pm-board');
  const saved=work.readDoc(file).promotion.plan;
  assert.equal(saved['20101'],2);
  assert.equal(saved['20201'],1);
  assert.equal(saved['20104'],4);
  assert.notEqual(saved['20103'],saved['20102']);
  assert.equal(await page.locator('#pm-board .pm-st').count(),208); // 반 학생을 접지 않고 모두 보인다
  await page.fill('#pm-find','김민지'); // 학생 찾기: 찾은 학생 표시와 반 안내
  assert.equal(await page.locator('.pm-st.found').count(),2);
  const rooms=[...new Set(['20101','20103'].map(no=>saved[no]))].sort().map(r=>r+'반').join(', ');
  assert.equal(await page.textContent('#pm-find-hint'),`2명 · ${rooms}`);
  await page.screenshot({path:path.join(tmp,'find.png')});
  await page.press('#pm-find','Enter'); // Enter는 첫 학생 상세를 연다
  await page.waitForSelector('.pm-side h2:has-text("김민지")');
  assert.equal(await page.locator('.pm-st.found').count(),2); // 다시 그려도 찾기는 남는다
  await page.fill('#pm-find','없는학생');
  assert.equal(await page.textContent('#pm-find-hint'),'없어요');
  await page.fill('#pm-find','');
  await page.click('.pm-st[data-no="20104"]');
  await page.check('[data-pin="20104"]');
  await page.waitForSelector('.pm-st[data-no="20104"][draggable="false"]'); // 고정하면 끌어 옮길 수 없고
  assert.equal(await page.locator('#move-go').count(),0); // 옮기기 버튼도 없다
  assert.equal(work.readDoc(file).promotion.pins['20104'],4);
  assert.deepEqual(errors,[]);
  console.log(tmp);
}finally{await ctx.app.close()}
