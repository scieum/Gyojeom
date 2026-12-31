// Capture only a temporary, synthetic school. No imported school data or desktop capture.
import {launch,prepare,go} from './check-helpers.mjs';
import {makeEnrollXlsx,makePromoteXlsx,makeCurriculumXlsx} from './fixtures.js';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
const ctx=await launch('demo');
const {page,tmp,queue}=ctx;
page.setDefaultTimeout(8000);
const wait=ms=>page.waitForTimeout(ms);
const out=path.resolve('website/assets');
let last={x:430,y:375};
async function move(locator) {
  const box=await locator.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  for(let i=1;i<=16;i++){
    const t=(1-Math.cos(Math.PI*i/16))/2;
    await page.mouse.move(last.x+(x-last.x)*t,last.y+(y-last.y)*t);
    await wait(22);
  }
  last={x,y};
}
async function click(selector) {
  const locator=page.locator(selector).first();
  await locator.scrollIntoViewIfNeeded();
  await move(locator);
  await wait(180);
  await locator.click();
  await wait(680);
}
async function clip(name,act) {
  await page.evaluate(()=>window.scrollTo(0,0));
  await wait(450);
  const folder=path.join(tmp,name);
  fs.mkdirSync(folder);
  let active=true, count=0;
  const capture=(async()=>{
    const start=Date.now();
    while(active){
      await page.screenshot({path:path.join(folder,String(count++).padStart(4,'0')+'.png')});
      await wait(Math.max(1,start+count*1000/12-Date.now()));
    }
    return count*1000/(Date.now()-start);
  })();
  try {await wait(900);await act();await wait(1900);}
  finally {active=false;}
  // 대표 사진은 결과가 보이는 끝 화면, 영상용 화살표는 빼고
  await page.evaluate(()=>{document.getElementById('demo-cursor').style.visibility='hidden'});
  await page.screenshot({path:path.join(out,name+'.png')});
  await page.evaluate(()=>{document.getElementById('demo-cursor').style.visibility=''});
  const fps=await capture;
  const result=spawnSync('ffmpeg',['-loglevel','error','-y','-framerate',String(fps),'-i',path.join(folder,'%04d.png'),
    '-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2:0:0:white','-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-movflags','+faststart',path.join(out,name+'.mp4')],{windowsHide:true});
  if(result.status!==0) throw Error(String(result.stderr));
  console.log(name,count,'frames');
}
try{
  await page.setViewportSize({width:1080,height:736});
  const enrollFile=path.join(tmp,'수강신청.xlsx'),promoteFile=path.join(tmp,'진급자료.xlsx'),curr=path.join(tmp,'편제표.xlsx');
  await makeEnrollXlsx(enrollFile);
  await makePromoteXlsx(promoteFile);
  await makeCurriculumXlsx(curr);
  await prepare(ctx,'blocks',{ sections: '5', enrollFile,promoteFile,blocks:['6','6']});
  await page.evaluate(async()=>{
    await document.fonts.ready;
    if (!document.fonts.check('16px "Pretendard Variable"')) throw Error('Font not ready');
    const cursor=document.createElement('div');
    cursor.id='demo-cursor';
    document.body.append(cursor);
    cursor.innerHTML='<svg viewBox="0 0 24 28" width="22" height="26"><path fill="#142346" stroke="white" stroke-width="1.6" d="M2 2 L2 22 L8 17 L13 26 L17 24 L12 15 L21 15Z"/></svg>';
    Object.assign(cursor.style,{position:'fixed',zIndex:99999,pointerEvents:'none',left:'430px',top:'375px'});
    document.addEventListener('mousemove',e=>{cursor.style.left=(e.clientX-2)+'px';cursor.style.top=(e.clientY-2)+'px';});
    document.addEventListener('mousedown',()=>cursor.animate([{transform:'scale(.75)'},{transform:'scale(1)'}],{duration:300}));
  });
  await go(page,'#/work/assign');
  await page.waitForSelector('#assign-run');
  await clip('assignment',async()=>{
    await click('#assign-run');
    await page.waitForSelector('#assign-unassigned');
    await click('#move-no');
    await page.locator('#move-no').pressSequentially('2101',{delay:150});
    await click('#move-form button');
    await page.waitForSelector('#move-table');
    await page.locator('#move-table').evaluate(el=>el.scrollIntoView({behavior:'smooth',block:'center'}));
  });
  await go(page,'#/work/headcount');
  await page.waitForSelector('#headcount-kind');
  await clip('headcount',async()=>{
    await move(page.locator('#headcount-0 tr').nth(4));
    await wait(900);
    await click('.sec-chip[data-tab="1"]'); // 묶음은 칩으로 하나씩 본다
    await move(page.locator('#headcount-1 tr').nth(5));
  });
  await go(page,'#/curriculum');
  await queue([curr]);
  await page.click('#curriculum-import');
  await page.waitForSelector('#curriculum-table');
  await clip('curriculum',async()=>{
    await click('.subject-edit');
    await click('#f-credit');
    await page.fill('#f-credit','3');
    await wait(400);
    await click('#f-sem-0');
    await page.fill('#f-sem-0','3');
    await click('#subject-save');
    await page.waitForSelector('#subject-form',{state:'hidden'});
    await click('#sort-semester');
  });
  await go(page,'#/promote/rules'); // 진급반 조건 탭
  await page.waitForSelector('#count');
  await clip('rooms',async()=>{
    await click('#count');
    await page.fill('#count','8');
    await page.locator('#count').dispatchEvent('change');
    await click('#assign');
    await page.waitForSelector('#pc-cards button');
    await wait(950);
    await page.evaluate(()=>{window.confirm=()=>true;window.confirmAsk=async()=>true;});
    await click('#pc-apply');
    await page.waitForSelector('#pm-board');
  });
} finally {await ctx.app.close();}

