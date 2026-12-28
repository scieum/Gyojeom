import { launch, newWork } from './check-helpers.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import Excel from 'exceljs';
import work from '../lib/work.js';

const ctx=await launch('school');
const {page,tmp,queue}=ctx;
page.setDefaultTimeout(7000);
page.on('pageerror',e=>console.error(e.message));
try {
  const file=await newWork(ctx,'2027','2');
  const doc=work.readDoc(file);
  doc.student=[17,18].map(n=>({student_no:String(10100+n),name:'학생0'+n,gender:n===17?'남':'여'}));
  doc.subject=[{id:1,name:'화학',semester:1,group:'1학기'}];
  doc.enrollment=[{student_no:'10117',subject_id:1}];
  doc.section=[{id:1,subject_id:1,index:1,block:1}];
  doc.assignment=[{...doc.enrollment[0],section_id:1}];
  work.writeDoc(file,doc);
  const book=new Excel.Workbook();
  book.addWorksheet('○○고등학교').addRows([['1학년 1반'],['번호','이름','학년','학기','교과','과목','단위','석차등급'],
    [17,'학생017',1,1,'수학','수학',3,2],[18,'학생018',1,1,'수학','수학',3,3]]);
  const grades=path.join(tmp,'fake.xlsx');
  await book.xlsx.writeFile(grades);
  await queue([grades]);
  await page.click('#nav-promote');
  await page.click('#pick-scores');
  await page.waitForSelector('#ranks');
  assert.match(await page.innerText('#ranks'),/학생017/);
  await page.click('#rules');
  await page.fill('#count','1');
  await page.click('#assign');
  await page.waitForFunction(()=>document.querySelector('#task-body')?.innerText.includes('미배정')===false);
  await page.click('#reports');
  await page.waitForSelector('#card svg');
  await page.evaluate(()=>{ window.print=()=>{window.printed=document.querySelectorAll('#school-print article').length;}; });
  await page.click('#whole');
  assert.equal(await page.evaluate(()=>window.printed),2);
  await page.click('#nav-exam');
  await page.fill('#room0','고사실1, 2');
  await page.fill('#room1','자습실1, 2');
  await page.click('#save-rooms');
  await page.waitForFunction(()=>document.querySelector('#room0')?.defaultValue.includes('고사실1'));
  await page.click('#add-date');
  await page.fill('#dates input','2027-10-01');
  await page.click('#allocate');
  await page.waitForSelector('#exam-book');
  await page.click('#print-all');
  assert.equal(await page.evaluate(()=>window.printed),2);
  assert.equal(work.readDoc(file).exam.schedules[1].slots.length,1);
  console.log('진급반·고사 화면과 인쇄용 명단 확인 완료');
} finally {
  await ctx.app.close();
}
