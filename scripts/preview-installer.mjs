// Build a standalone HTML mock-up. Run with --check to test it in an isolated window.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import art from '../src/brand/characters.js';

const dir = path.resolve('docs/design/installer');
const read = file => fs.readFileSync(file, 'utf8');
const uri = text => 'data:image/svg+xml;base64,' + Buffer.from(text).toString('base64');
const assets = {
  version: JSON.parse(read('package.json')).version,
  logo: uri(read('src/brand/logo.svg')),
};
for (const pose of ['hello','arrange','inspect','complete']) assets[pose] = uri(art.draw(pose));
const preview = path.join(dir,'Gyojeom-Setup.html');
fs.writeFileSync(preview, read(path.join(dir,'preview.template.html')).replace('/*ASSETS*/ {}',JSON.stringify(assets)));
if (process.argv.includes('--check')) {
  const { _electron } = await import('playwright-core');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'gyo-preview-'));
  // Only the mock-up runs, without the app's preload or access to school data.
  const entry = path.join(tmp,'preview.cjs');
  fs.writeFileSync(entry, `const {app,BrowserWindow}=require("electron");
    app.setPath('userData',__dirname);
    app.whenReady().then(()=>{const win=new BrowserWindow({show:false,useContentSize:true,width:900,height:600});
      win.setMenu(null);win.loadURL(${JSON.stringify(pathToFileURL(preview).href)})});`);
  const run = await _electron.launch({args:[entry]});
  try {
    const page=await run.firstWindow();
    page.setDefaultTimeout(6000);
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
    await page.evaluate(()=>clearInterval(timer));
    await snap('running');
    await click('cancel');
    const paused=await page.evaluate(()=>value);
    await snap('cancel');
    await click('running');
    assert(await page.evaluate(()=>value)>=paused);
    await page.waitForFunction(()=>document.querySelector('#scene').value==='done',null,{timeout:12000});
    assert.match(await page.innerText('.note'),/시작 메뉴/);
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
    await page.setViewportSize({width:375,height:740});
    await click('start');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('OK: setup preview states, checkboxes, progress, resume, retry, close and small viewport');
  } finally { await run.close(); }
}
