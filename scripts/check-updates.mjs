import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, newWork, go } from './check-helpers.mjs';
import { releases } from '../src/updates.mjs';

const ctx = await launch('update-history');
const {app, page, tmp} = ctx;
try {
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  const current=await app.evaluate(({app,shell})=>{
    globalThis.urls=[];
    shell.openExternal=async url=>{globalThis.urls.push(url);};
    return app.getVersion();
  });
  await newWork(ctx);
  await go(page,'#/settings/help');
  await page.click('[data-topic="update"]');
  await page.waitForFunction(v=>document.querySelector('#help-version')?.textContent==='v'+v,current);
  assert.deepEqual(await page.locator('[data-version]').evaluateAll(rows=>rows.map(row=>row.dataset.version)),releases.map(r=>r.version));
  if(releases.some(r=>r.version===current)) assert.equal(await page.locator('[data-version][aria-current]').getAttribute('data-version'),current);
  const address='https://gyojeom.vercel.app/';
  assert.equal(await page.getAttribute('#product-page','href'),address);
  await page.click('#product-page');
  await page.click('#check-update');
  await page.waitForSelector('#check-update:enabled');
  assert.deepEqual(await app.evaluate(()=>globalThis.urls),[address]);
  assert.equal(await page.evaluate(()=>location.hash),'#/settings/help');
  const expected = await app.evaluate(({app})=>app.isPackaged) ? '최신 버전이에요' : '개발 환경에서는 업데이트를 받지 않습니다.';
  assert.ok((await ctx.asked()).includes(expected));
  for(const width of [1000,800,680]){
    await page.setViewportSize({width,height:720});
    if(width===680){
      await page.click('[data-topic="start"]');
      await page.click('[data-topic="update"]');
      await page.waitForFunction(v=>document.querySelector('#help-version')?.textContent==='v'+v,current);
      assert.ok(await page.locator('[data-topic="update"]').evaluate(el=>{
        const a=el.getBoundingClientRect(),b=el.parentElement.getBoundingClientRect();
        return a.left>=b.left && a.right<=b.right;
      }));
    }
    await page.mouse.move(0,0);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:path.join(tmp,'history-'+width+'.png')});
    assert.ok(await page.locator('.release-list').evaluate(el=>el.scrollWidth<=el.clientWidth+1),String(width));
  }
  await page.setViewportSize({width:1000,height:720});
  await page.click('[data-topic="start"]');
  await page.fill('#help-search','0.2.1');
  await page.waitForSelector('#product-page');
  await app.evaluate(({shell})=>{shell.openExternal=async()=>{throw Error('offline');};});
  await page.locator('#product-page').press('Enter');
  await page.waitForSelector('#details-error:visible');
  assert.deepEqual(errors,[]);
  console.log('Update history, help search, check, external link and error state passed.',tmp);
} finally { await app.close(); }
