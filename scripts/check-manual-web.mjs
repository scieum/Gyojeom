// Serve only the checked-out static site in a fresh Edge context, without publishing anything.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

const root = path.resolve('website');
const mime = {
  '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
  '.mjs':'text/javascript', '.pdf':'application/pdf', '.woff2':'font/woff2',
  '.svg':'image/svg+xml', '.mp4':'video/mp4', '.png':'image/png',
};
let failPdf = true, requests = 0;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
  const type = mime[path.extname(file)];
  if (!type || !file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  if (/\.(pdf|mjs)$/.test(file)) requests++;
  if (failPdf && file.endsWith('.pdf')) return res.writeHead(503).end();
  res.writeHead(200, {'Content-Type':type, 'Content-Length':fs.statSync(file).size});
  fs.createReadStream(file).pipe(res);
});
const browser = await chromium.launch({channel:'msedge', headless:true});
try {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const page = await browser.newPage({acceptDownloads:true});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const open = page.locator('[data-manual]');
  const box = page.locator('#manual-viewer');
  const shown = n => box.locator('canvas[aria-label$=" '+n+'쪽"]').waitFor();
  assert.equal(requests,0);
  await open.click();
  await box.locator('[data-retry]').waitFor();
  assert.ok(await box.locator('.manual-save').isVisible());
  failPdf = false;
  await box.locator('[data-retry]').click();
  await shown(1);
  await page.keyboard.press('ArrowRight');
  await shown(2);
  await box.locator('a[href="#page=5"]').click();
  await shown(5);
  const download = page.waitForEvent('download');
  await box.locator('.manual-save').click();
  const file = await download;
  assert.equal(file.suggestedFilename(),'Gyojeom-Teachers-Guide-v1.0.pdf');
  assert.ok(fs.readFileSync(await file.path()).equals(fs.readFileSync('output/pdf/'+file.suggestedFilename())));
  await page.keyboard.press('Escape');
  await box.waitFor({state:'detached'});
  assert.ok(await open.evaluate(el => document.activeElement === el));
  for (const width of [320,390,781,860]) {
    await page.setViewportSize({width, height:720});
    await open.click();
    await shown(1);
    assert.ok(await box.locator('.manual-bar').evaluate(el => el.scrollWidth <= el.clientWidth));
    await box.locator('[data-close]').click();
    await box.waitFor({state:'detached'});
  }
  assert.deepEqual(errors,[]);
  console.log('OK web manual, deferred loading, retry, contents, download, focus and mobile layouts');
} finally {
  server.close();
  await browser.close();
}
