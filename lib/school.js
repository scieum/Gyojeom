const { ParseError } = require('./feedback');
const { importScores, ranking } = require('./ranking');
const { readDoc, writeDoc, assertEditable } = require('./work');

// 알려진 동기화 폴더와 네트워크 공유는 성적 작업 위치에서 제외한다.
function localGrades(file) {
  const fs=require('node:fs'), path=require('node:path');
  const real=fs.realpathSync(file);
  const roots=['OneDrive','OneDriveCommercial','OneDriveConsumer'].map(k=>process.env[k]).filter(Boolean);
  const synced=roots.some(root=>{
    const relative=path.relative(root,real);
    return !path.isAbsolute(relative) && !relative.startsWith('..');
  });
  if (synced || /^\\\\/.test(real) || /[\\/](OneDrive(?: - [^\\/]+)?|Dropbox|Google Drive|iCloudDrive)[\\/]/i.test(real)) {
    throw new ParseError('성적과 작업 파일 모두 동기화되지 않는 PC 폴더에 두고 열어 주세요.');
  }
}

// 성적 탭의 파일별 표: 파일마다 반·학생 수·학기별 과목 수. 예전 작업은 파일 이름이 없어 반으로 묶는다
function filesOf(rows) {
  const files = new Map();
  for (const r of rows) {
    const name = r.file ?? `${r.no[0]}학년 ${+r.no.slice(1,-2)}반`;
    if (!files.has(name)) files.set(name, { name, grade:+r.no[0], room:+r.no.slice(1,-2), students:new Set(), terms:{} });
    const f = files.get(name), term = r.year+'-'+r.term;
    f.students.add(r.no);
    (f.terms[term] ??= new Set()).add(r.key);
  }
  return [...files.values()].map(f => ({ ...f, students:f.students.size, terms:Object.fromEntries(Object.entries(f.terms).map(([k,v])=>[k,v.size])) }))
    .sort((a,b) => a.grade-b.grade || a.room-b.room || a.name.localeCompare(b.name,'ko'));
}

module.exports = async function schoolTask(dialog, win, path, mode, action, payload) {
  try {
    const doc = readDoc(path);
    if (mode === 'exam') {
      const result=require('./exam').exam(doc,action,payload);
      const dir=require('node:path').dirname(path);
      const {school_year:year,grade}=doc.work;
      result.grade=grade;
      result.year=year;
      result.roomWarnings=[];
      try {
        const file=require('node:path').join(dir,(year-grade+1)+'학년도_입학_편제표.gyojeom');
        result.classes=require('./curriculum').readCurriculum(file)?.classes;
      } catch { result.roomWarnings.push('편제표 학급 수를 읽지 못했어요.'); }
      const tf=require('./timetable-file');
      const staff=require('./exam-staff');
      let annual;
      try { annual=tf.openYear(dir,year); }
      catch { result.roomWarnings.push('시간표 파일을 읽지 못해 특별실과 감독 설정을 사용할 수 없어요.'); }
      if(annual){
        result.specialRooms=annual.rooms;
        if(action==='policy'){
          annual.examPolicy=staff.policy(payload);
          tf.writeYear(dir,annual);
        }
        result.staff=staff.staffView(dir,doc,annual,result,action,payload);
      }else if(['policy','staff','manual'].includes(action)){
        throw new ParseError('학년도 시간표 파일을 확인하세요.');
      }
      if (action==='attendance'||action==='report') {
        const {examTitle}=require('./exam-reports.mjs');
        const {book,filename}=action==='report'?require('./exam-export').reportBook(result,payload):{
          book:require('./exam').attendance(result.slots,payload),filename:examTitle(result)+' '+payload+' 출석부.xlsx'
        };
        const pick=await dialog.showSaveDialog(win,{defaultPath:filename,filters:[{name:'Excel',extensions:['xlsx']}]});
        if (pick.canceled) return {canceled:true};
        await book.xlsx.writeFile(pick.filePath);
        return {saved:pick.filePath};
      }
      if (action!=='get'&&action!=='policy') writeDoc(path,doc);
      return result;
    }
    if (mode !== 'promote') throw new ParseError('메뉴를 확인해 주세요.');
    const state = doc.promotion ??= {};
    if (action==='template') {
      const pick=await dialog.showSaveDialog(win,{defaultPath:'반편성 고려 사항.xlsx',filters:[{name:'Excel',extensions:['xlsx']}]});
      if(pick.canceled)return {canceled:true};
      await require('./considerations').template().xlsx.writeFile(pick.filePath);
      return {ok:true};
    }
    if (action==='considerations') {
      assertEditable(doc);
      const pick=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'반편성 고려 사항',extensions:['xlsx']}]});
      if(pick.canceled)return {canceled:true};
      const {list}=require('./promotion').roster(doc,ranking(state));
      return require('./considerations').read(pick.filePaths[0],list);
    }
    if (action !== 'get' && action !== 'export') assertEditable(doc);
    if (action === 'import') {
      localGrades(path);
      // 끌어다 놓은 파일은 경로를 바로 받는다. add면 같은 학생의 성적만 새 파일로 바꾸고 나머지는 둔다 (파일 더 올리기)
      const pick = payload?.paths?.length ? { filePaths:payload.paths } : await dialog.showOpenDialog(win, { properties:['openFile','multiSelections'], filters:[{name:'성적', extensions:['xlsx']}] });
      if (pick.canceled) return { canceled:true };
      pick.filePaths.forEach(localGrades);
      const rows = await importScores(pick.filePaths, doc.work.grade);
      const nos = new Set(rows.map(r=>r.no)), keys = new Set((state.rows??[]).map(r=>r.key));
      state.rows = payload?.add ? [...(state.rows??[]).filter(r=>!nos.has(r.no)), ...rows] : rows;
      if (payload?.add && state.selected) state.selected.push(...new Set(rows.map(r=>r.key).filter(k=>!keys.has(k))));
      else delete state.selected;
    } else if (action === 'settings') {
      const { selected, weights, conversions } = payload;
      Object.assign(state, { selected, weights, conversions });
    }
    const result = require('./promotion').promotion(doc,ranking(state),state,action,payload);
    if (action === 'compare') return result;
    result.grade = doc.work.grade;
    result.files = filesOf(state.rows ?? []);
    if (action === 'export') {
      const { rowsFor, promoteBook } = require('./promotion');
      if (result.warning) throw new ParseError('조건을 다시 확인해 주세요.');
      const book=promoteBook(rowsFor(doc,result.list));
      const pick=await dialog.showSaveDialog(win,{ defaultPath:'진급자료.xlsx',filters:[{name:'Excel',extensions:['xlsx']}] });
      if (pick.canceled) return {canceled:true};
      await book.xlsx.writeFile(pick.filePath);
      return result;
    }
    if (action !== 'get') writeDoc(path, doc);
    return result;
  } catch (error) {
    if (error instanceof ParseError || error.message.startsWith('확정된 작업')) return { error:error.message };
    throw error;
  }
};
