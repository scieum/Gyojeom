// 시간 묶음 → 한 학기 학생 배정 → 두 학기 편성안. 임시 폴더의 가상 학교만 사용한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {launch,go,prepare} from './check-helpers.mjs';
import {makeEnrollXlsx} from './fixtures.js';

const ctx=await launch('blocks-confirm',{classes:[8,8,3]});
const {page,app,tmp}=ctx;
const snap=name=>page.screenshot({path:path.join(tmp,name+'.png')});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(14000);
console.log(tmp);
try{
  const enrollFile=path.join(tmp,'가상 수강신청.xlsx');
  await makeEnrollXlsx(enrollFile);
  const file=await prepare(ctx,'blocks',{enrollFile,blocks:['7','6']});
  const read=()=>JSON.parse(fs.readFileSync(file,'utf8'));
  const initial=read();
  const second=new Set(initial.subject.filter(s=>s.semester===2||s.group.includes('2학기')).map(s=>s.id));
  assert.ok(second.size);
  // 정원을 줄여 반복 탐색이 첫 회에 끝나지 않도록 한다.
  const tight=structuredClone(initial);
  for(const s of tight.section)if(second.has(s.subject_id))s.max_size=1;
  fs.writeFileSync(file,JSON.stringify(tight));
  await go(page,'#/work/blocks');
  await page.selectOption('#moving-term','2');
  await page.waitForFunction(()=>document.querySelectorAll('.blk-group').length===1);
  assert.ok(await page.isDisabled('#blocks-confirm'));
  await page.fill('#blocks-trials','100');
  await page.click('#blocks-run');
  const mascot=page.locator('#blocks-busy [data-pose="arrange"] svg');
  await mascot.waitFor();
  const motion=()=>mascot.evaluate(n=>n.getAnimations({subtree:true}).filter(a=>a.playState==='running'&&a.effect.getTiming().iterations===Infinity).map(a=>a.currentTime));
  const before=await motion();
  const phases=await page.locator('.trial-dots').evaluate(el=>{
    const animations=el.getAnimations({subtree:true});
    const samples=[100,500,900].map(ms=>{
      for(const a of animations){a.pause();a.currentTime=ms}
      return [...el.children].filter(i=>getComputedStyle(i).opacity==='1').length;
    });
    for(const a of animations)a.play();
    return samples;
  });
  assert.deepEqual(phases,[1,2,3]);
  await page.waitForFunction(()=>document.querySelector('#blocks-busy progress')?.value>0);
  const after=await motion();
  assert.ok(before.length>=4&&after[0]>before[0]);
  await snap('mascot');
  await page.click('#blocks-busy button');
  await page.waitForSelector('#blocks-run:enabled');
  assert.deepEqual(read(),tight);
  await go(page,'#/work/semester-confirm');
  await page.locator('#sem-seal').waitFor();
  assert.ok(await page.isDisabled('#sem-seal'));
  fs.writeFileSync(file,JSON.stringify(initial));
  await go(page,'#/work/blocks');
  await page.selectOption('#moving-term','1');
  await page.waitForFunction(()=>document.querySelector('.blk-group h2')?.textContent.includes('1학기'));
  await page.click('#blocks-confirm');
  await page.click('#blocks-choice-ok');
  await page.getByText('두 학기 확인',{exact:true}).waitFor();
  const first=read().assignment;
  assert.ok(first.length&&!first.some(a=>second.has(a.subject_id)));
  await go(page,'#/work/semester-confirm');
  await page.locator('#sem-seal').waitFor();
  const heads=page.locator('.sem-panes section header');
  assert.doesNotMatch(await heads.nth(0).innerText(),/예상/);
  assert.match(await heads.nth(1).innerText(),/예상 학생 .*미배정 0명/);
  assert.ok(await page.isEnabled('#sem-seal'));
  await snap('mixed');
  await page.click('[data-open="2"]');
  await page.waitForSelector('#blocks-confirm:enabled');
  assert.equal(await page.inputValue('#moving-term'),'2');
  await snap('before');
  await page.click('#blocks-confirm');
  await snap('choice');
  await page.click('#blocks-choice-cancel');
  assert.deepEqual(read().assignment,first);
  await page.click('#blocks-confirm');
  await page.click('#blocks-choice-ok');
  await page.getByText('두 학기 확인',{exact:true}).waitFor();
  assert.deepEqual(read().assignment.filter(a=>!second.has(a.subject_id)),first);
  assert.ok(read().assignment.some(a=>second.has(a.subject_id)));
  await snap('after');
  await page.getByText('두 학기 확인',{exact:true}).click();
  await page.waitForSelector('#sem-seal:enabled');
  for(const width of [1000,1720]){
    await page.setViewportSize({width,height:760});
    const numbers=await page.locator('.sem-panes tbody td:nth-child(2)').evaluateAll(nodes=>nodes.map(td=>{
      const range=document.createRange();range.selectNodeContents(td);
      return [td.textContent,range.getClientRects().length,td.scrollWidth<=td.clientWidth+1];
    }));
    assert.ok(numbers.some(([v])=>v.length>=3));
    assert.ok(numbers.every(([,lines,fits])=>lines===1&&fits));
  }
  assert.doesNotMatch(await page.locator('.sem-panes').innerText(),/배정 전|예상/);
  await snap('both');
  await page.click('#sem-seal');
  await page.click('#semester-choice-ok');
  await page.getByText('확정 풀기',{exact:true}).waitFor();
  assert.ok(read().flowDraft.sealedAt);
  assert.deepEqual(errors,[]);
  console.log('캐릭터 반복 동작, 100회 진행률·중단, 학기별 배정·취소·보존, 두 학기 확정 통과');
}catch(e){await snap('failure');console.error(errors);throw e}
finally{await app.close()}
