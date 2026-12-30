import {launch,newWork} from './check-helpers.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
const ctx=await launch('folder'),{tmp,page,queue}=ctx;
try{
 const src=await newWork(ctx),dir=fs.mkdtempSync(path.join(tmp,'folder-'));
 assert.equal(await page.locator('#work-steps li').nth(6).locator('a').getAttribute('id'),'go-promote');
 await queue([dir]);await page.click('#work-folder');
 await page.locator('#work-path',{hasText:dir}).waitFor();
 assert.deepEqual(fs.readFileSync(src),fs.readFileSync(path.join(dir,path.basename(src))));
 await page.screenshot({path:path.join(tmp,'folder.png')});
 await queue([path.dirname(src)]);await page.click('#work-folder');
 await page.locator('#folder-message',{hasText:'이미'}).waitFor();
 console.log('작업 폴더·원본 유지·충돌 방지·7단계 확인',tmp);
}finally{await ctx.app.close()}
