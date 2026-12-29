import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const browser=await chromium.launch({channel:'msedge',headless:true});
try {
 for(const width of [320,390,851,1440]){
  const page=await browser.newPage({viewport:{width,height:850}});
  await page.route('https://**/*',r=>r.abort());
  await page.goto(pathToFileURL('website/index.html').href);
  await page.evaluate(()=>document.fonts.ready);
  const lines=await page.locator('.headline h1,.headline .lead').evaluateAll(nodes=>nodes.map(n=>Math.round(n.offsetHeight/parseFloat(getComputedStyle(n).lineHeight))));
  const github=page.locator('footer .github');
  assert.ok(await github.isVisible());
  assert.equal(await github.getAttribute('href'),'https://github.com/scieum/Gyojeom');
  const bounds=await page.locator('footer img,footer .github,footer span').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return [r.left,r.right,r.top+r.height/2]}));
  assert.equal(bounds.length,3);
  for(const [i,[left,right,y]] of bounds.entries()){
    assert.ok(Math.abs(y-bounds[0][2])<3&&left>=0&&right<=width&&(!i||left>=bounds[i-1][1]),JSON.stringify(bounds));
  }
  await page.locator('footer').screenshot({path:'outputs/footer-'+width+'.png'});
  console.log(width,lines);
  await page.locator('#download').screenshot({path:'outputs/hero-'+width+'.png'});
  assert.deepEqual(lines,[2,3]);
 }
} finally {await browser.close()}
