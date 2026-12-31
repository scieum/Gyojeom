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

// 성적 탭의 파일별 표: 파일마다 반·학생 수·과목 수·학기별 과목 수·경고. 예전 작업은 파일 이름이 없어 반으로 묶는다
function filesOf(rows, notes = {}) {
  const files = new Map();
  for (const r of rows) {
    const name = r.file ?? `${r.no[0]}학년 ${+r.no.slice(1,-2)}반`;
    if (!files.has(name)) files.set(name, { name, grade:+r.no[0], room:+r.no.slice(1,-2), students:new Set(), terms:{} });
    const f = files.get(name), term = r.year+'-'+r.term;
    f.students.add(r.no);
    (f.terms[term] ??= new Set()).add(r.key);
  }
  return [...files.values()].map(f => ({ ...f, students:f.students.size, subjects:new Set(Object.values(f.terms).flatMap(v=>[...v])).size,
    warnings:notes[f.name] ?? [], terms:Object.fromEntries(Object.entries(f.terms).map(([k,v])=>[k,v.size])) }))
    .sort((a,b) => a.grade-b.grade || a.room-b.room || a.name.localeCompare(b.name,'ko'));
}

// 성적 읽기·순위 계산·자동 배정 중 화면에 보내는 진행 소식. [멈추기]는 stop()으로 다음 파일 앞에서 멈춘다
let stopping = false;
const tell = (win, step) => { if (win && !win.isDestroyed?.()) win.webContents.send('school:progress', step); };

async function schoolTask(dialog, win, path, mode, action, payload) {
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
        // 교실 불러오기의 '책걸상 수': 같은 학년도 모든 학년 작업으로 센 고사실 이름별 책걸상 수
        const docs={[grade]:doc};
        for(const g of [1,2,3])if(g!==grade)try{const d=tf.readGrade(dir,year,g);if(d)docs[g]=d}catch{}
        const counts=[];counts[grade-1]=result.classes;
        result.desks=require('./desks').desks({docs,year:annual,classCounts:counts}).byRoom;
        if(action==='policy'){
          annual.examPolicy=staff.policy(payload);
          tf.writeYear(dir,annual);
        }
        if(action==='leave')staff.changeLeave(annual,payload);
        if(action==='rules')staff.changeRules(annual,payload);
        result.staff=staff.staffView(dir,doc,annual,result,action,payload);
        if(action==='leave'||action==='rules')tf.writeYear(dir,annual);
        if(action==='report'&&['duty','teachers'].includes(payload.kind)&&result.staff.conflicts.length)
          throw new ParseError('복무와 겹치는 감독 배정을 먼저 수정하세요.');
      }else if(['policy','staff','manual','leave','rules'].includes(action)){
        throw new ParseError('학년도 시간표 파일을 확인하세요.');
      }
      if (action==='attendance'||action==='report'||action==='absent-book') {
        const {examTitle}=require('./exam-reports.mjs');
        const {book,filename}=action==='report'?require('./exam-export').reportBook(result,payload):action==='absent-book'?
          {book:require('./exam').absentBook(result.slots,result.absent),filename:examTitle(result)+' 결시생 명단.xlsx'}:{
          book:require('./exam').attendance(result.slots,payload),filename:examTitle(result)+' '+payload+' 출석부.xlsx'
        };
        const pick=await dialog.showSaveDialog(win,{defaultPath:filename,filters:[{name:'Excel',extensions:['xlsx']}]});
        if (pick.canceled) return {canceled:true};
        await book.xlsx.writeFile(pick.filePath);
        return {saved:pick.filePath};
      }
      if (!['get','policy','leave','rules'].includes(action)) writeDoc(path,doc);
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
    if (!['get','export','neis-pick','neis-save'].includes(action)) assertEditable(doc);
    if (action === 'import') {
      localGrades(path);
      // 끌어다 놓은 파일은 경로를 바로 받는다. add면 같은 학생의 성적만 새 파일로 바꾸고 나머지는 둔다 (파일 더 올리기)
      const pick = payload?.paths?.length ? { filePaths:payload.paths } : await dialog.showOpenDialog(win, { properties:['openFile','multiSelections'], filters:[{name:'성적', extensions:['xlsx']}] });
      if (pick.canceled) return { canceled:true };
      pick.filePaths.forEach(localGrades);
      stopping = false;
      const read = await importScores(pick.filePaths, doc.work.grade, (files, i) => { tell(win, { kind:'scores', files, index:i }); return !stopping; });
      if (!read) return { canceled:true };
      const { rows, files } = read;
      // 못 읽은 파일은 이유와 함께 남긴다. 다시 올린 파일(같은 이름이나 같은 반)의 예전 실패·경고는 지운다
      const names = new Set(files.map(f=>f.name)), rooms = new Set(rows.map(r=>+r.no.slice(1,-2)));
      state.failed = [...(payload?.add ? (state.failed??[]).filter(f=>!names.has(f.name) && !rooms.has(f.room)) : []),
        ...files.filter(f=>f.state==='failed').map(({ name, error }) => ({ name, error, room:+name.match(/(\d+)\s*반/)?.[1] || null }))];
      state.notes = Object.fromEntries([...Object.entries(payload?.add ? state.notes??{} : {}).filter(([n])=>!names.has(n)),
        ...files.filter(f=>f.warnings?.length).map(f=>[f.name, f.warnings])]);
      if (rows.length) {
        const nos = new Set(rows.map(r=>r.no)), keys = new Set((state.rows??[]).map(r=>r.key));
        state.rows = payload?.add ? [...(state.rows??[]).filter(r=>!nos.has(r.no)), ...rows] : rows;
        if (payload?.add && state.selected) state.selected.push(...new Set(rows.map(r=>r.key).filter(k=>!keys.has(k))));
        else delete state.selected;
      }
    } else if (action === 'remove-score') {
      if(payload.failed){
        const i=state.failed?.findIndex(f=>f.name===payload.name && f.error===payload.error);
        if (!(i>=0)) return {error:'삭제할 파일을 다시 확인해 주세요.'};
        state.failed.splice(i,1);
      } else {
        const remaining=(state.rows??[]).filter(r=>(r.file??`${r.no[0]}학년 ${+r.no.slice(1,-2)}반`)!==payload.name);
        if(remaining.length===state.rows?.length)return {error:'삭제할 파일을 다시 확인해 주세요.'};
        state.rows=remaining;
        if(state.notes)delete state.notes[payload.name];
        if(state.selected)state.selected=state.selected.filter(k=>remaining.some(r=>r.key===k));
        if(!remaining.length)delete state.selected;
      }
    } else if (action === 'settings') {
      const { selected, weights, conversions } = payload;
      Object.assign(state, { selected, weights, conversions });
    }
    const result = require('./promotion').promotion(doc,ranking(state,(step,done,total)=>tell(win,{kind:'rank',step,done,total})),state,action,payload,step=>tell(win,{kind:'assign',...step}));
    if (action === 'compare') return result;
    result.grade = doc.work.grade;
    result.files = filesOf(state.rows ?? [], state.notes);
    result.failed = state.failed ?? [];
    if (action==='neis-pick'||action==='neis-save') {
      if(!result.numbers||result.warning||result.review)throw new ParseError('진급반 배정과 변경된 학생 자료를 먼저 확인하세요.');
      return await require('./promotion-neis').handle(dialog,win,path,action,payload,result.numbers);
    }
    if (action === 'board-sheet') {
      if (!result.list.some(s=>s.room)) throw new ParseError('먼저 반을 배정해 주세요.');
      const book=require('./promotion').boardBook(result.list,result.classes);
      const pick=await dialog.showSaveDialog(win,{ title:'반 배정 저장',defaultPath:require('node:path').join(require('node:path').dirname(path),`${doc.work.grade}학년 진급반 배정.xlsx`),filters:[{name:'Excel',extensions:['xlsx']}] });
      if (pick.canceled) return {canceled:true};
      await book.xlsx.writeFile(pick.filePath);
      return {saved:pick.filePath};
    }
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
}
schoolTask.stop = () => { stopping = true; };
module.exports = schoolTask;
