const test = require('node:test');
const assert = require('node:assert/strict');
const Excel = require('exceljs');
const { parseScores, ranking, importScores } = require('../lib/ranking');
const fs = require('node:fs');
const path = require('node:path');
function sheet(room=1) {
  const wb = new Excel.Workbook();
  const ws = wb.addWorksheet('○○고등학교');
  ws.addRows([['1학년 '+room+'반'],['번호','이름','학년','학기','교과','과목','단위','석차등급','성취도','원점수','평균','표준편차'],
    [17,'학생017',1,1,'수학','수학',2,2,'',80,70,10]]);
  return ws;
}
const mark = parseScores(sheet())[0];
test('S30 여러 반과 중복 검사',async t=>{
  const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'fake-grades-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true}));
  const files=[1,2].map(n=>path.join(tmp,n+'.xlsx'));
  for (const [i,file] of files.entries()) await sheet(i+1).workbook.xlsx.writeFile(file);
  assert.equal((await importScores(files,2)).length,2);
  await assert.rejects(importScores([files[0],files[0]],2),/중복/);
});
test('S31 과목 선택, 환산, 비율',()=>{
  const rows=[mark,{...mark,key:'과학',year:2,grade:null,level:'A',raw:null}];
  const conversions=[{level:'A',grade:1,raw:90}];
  const s=ranking({rows,weights:[1,3],conversions}).students[0];
  assert.equal(s.grade,1.25);
  assert.equal(s.z,1.75);
  assert.equal(ranking({rows,selected:[]}).students[0].grade,null);
  assert.throws(()=>ranking({rows,weights:[-1,1]}));
});
test('S32 동점, 표준편차 0',()=>{
  const list=ranking({rows:[mark,{...mark,no:'10118'},{...mark,no:'10119',grade:3,sd:0}]}).students;
  assert.deepEqual(list.map(s=>s.gradeRank),[1,1,3]);
  assert.deepEqual(list.map(s=>s.zRank),[1,1,undefined]);
});
