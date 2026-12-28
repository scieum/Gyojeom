// Build a standalone HTML mock-up. Run with --check to test it in an isolated window.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import art from '../src/brand/characters.js';

const dir = path.resolve('docs/design/installer');
const read = file => fs.readFileSync(file, 'utf8');
const uri = text => 'data:image/svg+xml;base64,' + Buffer.from(text).toString('base64');
const assets = {
  version: JSON.parse(read('package.json')).version,
  logo: uri(read('src/brand/logo.svg')),
};
for (const pose of ['hello','arrange','inspect','complete']) assets[pose] = art.draw(pose);
const preview = path.join(dir,'Gyojeom-Setup.html');
fs.writeFileSync(preview, read(path.join(dir,'preview.template.html'))
  .replace('/*MOTION*/',read('src/brand/motion.css'))
  .replace('/*ASSETS*/ {}',JSON.stringify(assets)));
if (process.argv.includes('--check') || process.argv.includes('--gallery')) {
  const { _electron } = await import('playwright-core');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'gyo-preview-'));
  // Only the mock-up runs, without the app's preload or access to school data.
  const entry = path.join(tmp,'preview.cjs');
  fs.writeFileSync(entry, `const {app,BrowserWindow}=require("electron");
    app.setPath('userData',__dirname);
    app.whenReady().then(()=>{const win=new BrowserWindow({show:false,useContentSize:true,width:900,height:600,webPreferences:{backgroundThrottling:false}});
      win.setMenu(null);win.loadURL(${JSON.stringify(pathToFileURL(preview).href)})});`);
  const run = await _electron.launch({args:[entry]});
  try {
    const page=await run.firstWindow();
    page.setDefaultTimeout(6000);
    await page.emulateMedia({reducedMotion:'no-preference'});
    const animations=()=>page.evaluate(()=>document.getAnimations().map(a=>a.animationName));
    await page.locator('.gj-wave').waitFor({state:'attached'});
    await page.evaluate(()=>show('start',false));
    assert((await animations()).includes('gj-wave'));
    const snap=async name=>{
      await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
      assert(await page.evaluate(()=>[...document.querySelectorAll('.content,.window,footer')].every(n=>n.scrollWidth<=n.clientWidth+1)));
      await page.locator('#view').screenshot({path:path.join(dir,name+'.png')});
    };
    const click=key=>page.click('[data-go="'+key+'"]:not(.close)');
    await snap('start');
    await page.uncheck('#desktop');
    await page.check('#associate');
    await click('running');
    await page.waitForFunction(()=>document.querySelector('progress')?.value>=42);
    await page.evaluate(()=>cancelAnimationFrame(timer));
    const seek=()=>page.evaluate(()=>document.getAnimations().find(a=>a.animationName==='gj-place')?.currentTime);
    assert(Math.abs(await seek() - await page.evaluate(()=>value*10))<1);
    await snap('running');
    await click('cancel');
    const paused=await page.evaluate(()=>value);
    await snap('cancel');
    assert.equal(await page.evaluate(()=>value),paused);
    await click('running');
    assert(await page.evaluate(()=>value)>=paused);
    await page.waitForFunction(()=>document.querySelector('#scene').value==='done',null,{timeout:12000});
    assert.match(await page.innerText('.note'),/시작 메뉴/);
    assert((await animations()).includes('gj-tick'));
    await page.waitForFunction(()=>document.getAnimations().every(a=>a.playState==='finished'));
    await snap('done');
    await click('launch');
    await click('start');
    assert(await page.isChecked('#associate'));
    await page.selectOption('#scene','error');
    await snap('error');
    await click('retry');
    await page.locator('progress').waitFor();
    await page.keyboard.press('Escape');
    await click('closed');
    await page.emulateMedia({reducedMotion:'reduce'});
    for(const step of ['start','running','cancel','done','error']){
      await page.selectOption('#scene',step);
      assert.deepEqual(await animations(),[]);
    }
    await page.selectOption('#scene','closed');
    await page.setViewportSize({width:375,height:740});
    await click('start');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('OK: setup preview states, checkboxes, progress, resume, retry, close and small viewport');
    if(process.argv.includes('--record')){
      await page.setViewportSize({width:900,height:600});
      await page.emulateMedia({reducedMotion:'no-preference'});
      const clip=await page.locator('#view').boundingBox();
      let frame=0;
      const fps=20;
      for(const [step,frames] of [['start',38],['running',86],['done',36]]){
        await page.evaluate(step=>{
          show(step,false);
          cancelAnimationFrame(timer);
          window.tracks=document.getAnimations().filter(a=>a.playState!=='paused');
          for(const a of window.tracks){a.pause();a.currentTime=0}
        },step);
        await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
        for(let i=0;i<frames;i++){
          await page.evaluate(([ms,percent])=>{
            for(const a of window.tracks)a.currentTime=ms;
            if(state==='running'){value=percent;update()}
          },[1000*i/fps,i*100/(frames-1)]);
          await page.screenshot({clip,path:path.join(tmp,`frame${frame++}.png`)});
        }
      }
      execFileSync('ffmpeg',['-loglevel','error','-y','-framerate',String(fps),'-i',path.join(tmp,'frame%d.png'),
        '-filter_complex','split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
        '-loop','0',path.join(dir,'Gyojeom-Setup.gif')]);
    }
    if(process.argv.includes('--gallery')){
      const labels=['첫 인사','파일 올리기','자동 편성','확인 필요','편성 완료','내보내기'];
      const cards=art.poses.map((pose,i)=>
        `<figure data-pose="${pose}">${art.draw(pose,Object.keys(art.colors)[i])}<figcaption>${labels[i]}</figcaption></figure>`
      ).join('');
      await page.setViewportSize({width:720,height:456});
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.setContent(`<!doctype html><meta charset="utf-8"><style>
        ${read('src/brand/motion.css')}
        body{margin:0;background:#f7f9ff;color:#25304a;display:grid;grid-template-columns:repeat(3,1fr);
          font:600 15px/24px Pretendard,"Malgun Gothic",sans-serif;text-align:center}
        figure{margin:0;padding-top:16px;height:212px}svg{width:200px;display:block;margin:auto}
      </style>${cards}`);
      await page.evaluate(()=>{
        window.tracks=document.getAnimations();
        for(const a of window.tracks){a.pause();a.currentTime=0}
      });
      for(let i=0;i<52;i++){
        await page.evaluate(ms=>{for(const a of window.tracks)a.currentTime=ms},i*50);
        await page.screenshot({path:path.join(tmp,`pose${i}.png`)});
      }
      execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','20','-i',path.join(tmp,'pose%d.png'),
        '-filter_complex','split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
        '-loop','0',path.join(dir,'../Gyojeom-motion.gif')]);
    }
  } finally { await run.close(); }
}
