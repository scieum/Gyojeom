import assert from 'node:assert/strict';
import path from 'node:path';
import ExcelJS from 'exceljs';
import c from '../lib/curriculum.js';
import w from '../lib/work.js';
import tf from '../lib/timetable-file.js';
import {launch,newWork,go} from './check-helpers.mjs';
const ctx=await launch('annual');
const {page,tmp}=ctx;
page.setDefaultTimeout(15000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  const file=await newWork(ctx),dir=path.dirname(file);
  const cur=c.emptyCurriculum(2025);
  cur.classes=8;
  cur.groups=[];
  cur.subjects=[];
  const files=[];
  for(const t of [1,2]){
    const key=t+'학기 선택';
    cur.groups.push({name:key,sem:t+3,min:6,max:6,credits:24});
    const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('신청');
    ws.addRow(['학생과목선택 내역(3학년 '+t+'학기)']);
    const names=Array.from({length:6},(_,i)=>'선택'+t+'-'+i);
    ws.addRow(['순번','학반','번호','성명',...names,'배정','신청']);
    for(let i=0;i<201;i++)ws.addRow([i+1,'2-'+(i%8+1),1+Math.floor(i/8),'가상'+i,...'ABCDEF',6,6]);
    const x=path.join(tmp,t+'.xlsx');
    await wb.xlsx.writeFile(x);files.push(x);
    for(const name of names)cur.subjects.push({name,id:cur.subjects.length+1,group:key,area:'학생선택',category:'과학',
      type:'일반선택',classes:8,teachers:2,credit:4,note:'',sems:[0,0,0,0,t===1?4:0,t===2?4:0]});
  }
  for(const name of ['체육','음악','미술'])cur.subjects.push({id:cur.subjects.length+1,name,category:name==='체육'?'체육':'예술',
    area:'학교지정',type:'일반선택',group:null,credit:2,classes:null,teachers:name==='체육'?2:1,note:name==='체육'?'':'교차',sems:[0,0,0,0,2,2]});
  c.writeCurriculum(path.join(dir,'2025학년도_입학_편제표.gyojeom'),cur);
  await go(page,'#/work/upload/enroll');
  await ctx.app.evaluate(({dialog},files)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:files})},files.reverse());
  await page.click('#enroll-pair');
  await page.waitForSelector('#enroll-summary');
  const doc=w.readDoc(file);
  assert.equal(doc.enrollment.length,2412);
  doc.student.forEach((s,i)=>{s.new_class=i%8+1});
  doc.block_group=cur.groups.map((_,i)=>({group:(i+1)+'학기 [택6]',blocks:6,pick:6}));
  w.writeDoc(file,doc);
  await go(page,'#/curriculum/plans');
  await page.setViewportSize({width:1000,height:720});
  await page.click('#plan-annual');
  await page.waitForSelector('#annual-apply');
  assert.deepEqual(w.readDoc(file).assignment,[]);
  const look=await page.locator('.gyo-annual').evaluate(root=>{
    const button=root.querySelector('#annual-apply');
    return {
      flat:[root,...root.querySelectorAll('*')].every(el=>getComputedStyle(el).boxShadow==='none'&&!getComputedStyle(el).backgroundImage.includes('gradient')),
      radius:getComputedStyle(button).borderRadius,
      fit:root.scrollWidth<=root.clientWidth&&button.getBoundingClientRect().bottom<=innerHeight
    };
  });
  assert.deepEqual(look,{flat:true,radius:'8px',fit:true});
  await page.screenshot({path:path.join(tmp,'annual.png'),animations:'disabled'});
  assert.ok(await page.getByRole('table',{name:'배정안 비교'}).isVisible());
  await page.locator('.gyo-annual summary').first().click();
  assert.ok(await page.locator('.gyo-annual details p').first().isVisible());
  await page.click('#annual-close');
  assert.ok(await page.locator('#plan-annual').isVisible());
  await page.click('#plan-annual');
  await page.click('#annual-apply');
  await page.waitForSelector('#assign-table');
  const result=w.readDoc(file);
  assert.deepEqual(result.student,doc.student);
  assert.deepEqual(result.enrollment,doc.enrollment);
  assert.equal(result.assignment.length,3216);
  assert.equal(result.planVersions.mobile.length,1);
  assert.equal(result.block_group.length,2);
  assert.equal(await page.locator('[data-mixed-audit]').count(),2);
  for(const t of [1,2]){
    const built=tf.buildInput(dir,tf.newYear(2027),t,[8,8,8]);
    assert.equal(built.input.lessons.reduce((a,l)=>a+l.hours,0),28);
  }
  assert.deepEqual(errors,[]);
  console.log('연간 두 파일·미리보기·버전·적용 통과',tmp);
}catch(e){
  console.log(errors,(await page.locator('#app').innerText()).slice(-520));
  throw e;
}finally{await ctx.app.close()}
