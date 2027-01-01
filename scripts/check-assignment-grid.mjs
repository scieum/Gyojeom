import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { launch, prepare, go } from './check-helpers.mjs';
const { makeEnrollXlsx } = createRequire(import.meta.url)('./fixtures.js');
const ctx = await launch('grid', { classes: [8, 8, 3] });
const {page, tmp} = ctx;
console.log(tmp);
page.on('pageerror', e=>console.error(e));
page.setDefaultTimeout(6000);
// 이동반 작업표는 새 창으로 열린다 (피그마 514:22653): 단추를 누르고 뜬 창을 돌려준다
async function openGrid(button = '#open-grid') {
  const [win] = await Promise.all([ctx.app.waitForEvent('window'), page.click(button)]);
  win.on('pageerror', e=>console.error(e));
  win.setDefaultTimeout(6000);
  await win.waitForSelector('#ag-left button');
  return win;
}
try {
  const enrollFile = path.join(tmp,'sample.xlsx');
  await makeEnrollXlsx(enrollFile);
  const file = await prepare(ctx,'blocks',{enrollFile});
  // 한 타임에 긴 수업과 전반·후반 분반이 섞인 표. 소스의 순서는 표시 순서와 다르다.
  const sample=JSON.parse(fs.readFileSync(file,'utf8'));
  const counts=new Map();
  for(const s of sample.section){
    const n=counts.get(s.block)||0;
    const [start,end]=[[0,2],[2,4],[0,4]][n%3];
    s.times=[{block:s.block,start,end}];
    counts.set(s.block,n+1);
  }
  fs.writeFileSync(file,JSON.stringify(sample));
  await go(page,'#/work/assign');
  let grid = await openGrid();
  async function checkTimes(expected){
    const table=await grid.locator('#ag-right table').evaluate(el=>Array.from(el.rows,r=>Array.from(r.cells,c=>c.textContent)));
    const [head,...rows]=table;
    assert.deepEqual(head.slice(2,8),['A타임 1~4교시','A타임 1~2교시','A타임 3~4교시','B타임 1~4교시','B타임 1~2교시','B타임 3~4교시']);
    assert.equal(head.at(-2),expected);
    const byStudent=await grid.locator('#ag-left button').evaluateAll(bs=>bs.map(b=>[Number(b.dataset.j),b.textContent]));
    assert.ok(byStudent.every(([,v])=>/^[A-Z]$/.test(v)));
    rows.forEach((row,i)=>{
      assert.equal(row.slice(2,-2).reduce((sum,n)=>sum+Number(n),0),Number(row.at(-2)));
      assert.ok(Number(row.at(-2))>0);
      for(const time of ['A','B']){
        const shown=row.reduce((sum,v,k)=>sum+(head[k].startsWith(time+'타임')?Number(v):0),0);
        assert.equal(shown,byStudent.filter(([j,t])=>j===i&&t===time).length);
      }
    });
    return rows;
  }
  const projected=await checkTimes('예상');
  assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')).assignment,[]);
  await grid.screenshot({path:path.join(tmp,'grid-preview.png')});
  assert.equal(await grid.title(), '이동반 작업표 — Gyojeom');
  assert.match(await grid.locator('#ag-left button').first().innerText(),/^[A-Z]$/); // 학생 배정 전에도 시간 묶음 배치로 본 예상 타임 글자
  await Promise.all([grid.waitForEvent('close'), grid.click('#ag-close')]); // 닫기는 창을 닫는다
  await page.click('#assign-run');
  await page.waitForSelector('#assign-unassigned');
  grid = await openGrid();
  assert.deepEqual(await checkTimes('배정'),projected);
  await grid.screenshot({path:path.join(tmp,'grid-window.png')});
  await grid.locator('#ag-left button').first().click();
  await grid.waitForSelector('#ag-detail b');
  await grid.screenshot({path:path.join(tmp,'grid.png')});
  await grid.fill('.ag input[type=search]','XXXXX');
  assert.equal(await grid.locator('#ag-left button').count(),0);
  await grid.fill('.ag input[type=search]','');
  await grid.check('.ag input[type=checkbox]');
  assert.equal(await grid.locator('#ag-left button').count(),0);
  await grid.uncheck('.ag input[type=checkbox]');
  await grid.selectOption('.ag select',{index:1});
  await grid.waitForSelector('#ag-left button');
  await grid.click('#ag-settings');
  await grid.screenshot({path:path.join(tmp,'groups.png')});
  await Promise.all([grid.waitForEvent('close'), grid.click('#ag-edit')]); // 그룹 편집은 교점 창의 분반 화면에서
  await page.waitForSelector('#group-save');
  const doc = JSON.parse(fs.readFileSync(file,'utf8'));
  const first = doc.assignment[0], original = first.section_id;
  first.section_id = null;
  fs.writeFileSync(file, JSON.stringify(doc));
  await go(page,'#/work/assign');
  grid = await openGrid();
  const group = doc.subject.find(s=>s.id===first.subject_id).group;
  await grid.selectOption('.ag select',{label:group});
  await grid.check('.ag input[type=checkbox]');
  await grid.click('.ag-miss');
  await grid.waitForSelector('#ag-fix');
  await grid.screenshot({path:path.join(tmp,'missing.png')});
  const k = doc.section.filter(s=>s.subject_id===first.subject_id).findIndex(s=>s.id===original);
  await grid.click('[data-k="'+k+'"]');
  await grid.click('#ag-detail output button');
  await grid.getByText(/반에 배정했어요/).waitFor(); // 옮긴 뒤 창 안에서 새 결과로 다시 그린다
  assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).assignment[0].section_id,original);
  assert.equal(await grid.locator('.ag-miss').count(),0);
  await grid.click('#ag-settings');
  await Promise.all([grid.waitForEvent('close'), grid.click('#ag-cap')]);
  await page.waitForSelector('#class-size');
  console.log('grid ok');
} finally { await ctx.app.close(); }
