const { app, BrowserWindow, ipcMain, dialog: nativeDialog, shell } = require('electron');
// 알림·확인 창은 교점 화면 안에 띄운다 (피그마 604:24279). 파일 고르기 창은 Windows 그대로
const dialog = require('./lib/ask-box').wrap(nativeDialog, ipcMain);
const fs = require('node:fs');
const path = require('node:path');
const manualName = 'Gyojeom-Teachers-Guide-v1.0.pdf';
const manualFile = path.join(__dirname, 'website', 'manual', manualName);
handle('manual:read', () => fs.promises.readFile(manualFile));
handle('manual:save', async event => {
  const owner = BrowserWindow.fromWebContents(event.sender);
  const choice = await nativeDialog.showSaveDialog(owner, {
    title: '교점 매뉴얼 내려받기',
    defaultPath: path.join(app.getPath('downloads'), manualName),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (choice.canceled) return { canceled: true };
  await fs.promises.copyFile(manualFile, choice.filePath);
  return { saved: true };
});
const w = require('./lib/work');
const enroll = require('./lib/enroll');
const promote = require('./lib/promote');
const sections = require('./lib/sections');
const schedule = require('./lib/schedule');
const curriculum = require('./lib/curriculum');
const blockplan = require('./lib/blockplan');
const intensive = require('./lib/intensive');
const planEnrollment = require('./lib/plan-enrollment');
const mobile = require('./lib/mobile');
const curriculumSave = require('./lib/curriculum-save');
const joint = require('./lib/joint');
const { studentCredits } = require('./lib/credits');
const exporter = require('./lib/export');
const operations = require('./lib/operations');
handle('work:operations',async(event,file,op={})=>{
  const doc=w.readDoc(file);
  try {
    if(op.kind==='simulate'){
      if(op.revision!==operations.revision(doc))throw Error('작업 자료가 바뀌었어요. 화면을 다시 열어 주세요.');
      return {plans:operations.simulation(doc,op)};
    }
    if(['applyCourse','undoCourse'].includes(op.kind)){
      operations.editCourse(doc,op);
      w.writeDoc(file,doc);
      return {ok:true};
    }
    if(op.kind==='batch'){
      const pick=await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender),{title:'재조회한 분반별 명단 선택',properties:['openFile','multiSelections'],filters:[{name:'엑셀',extensions:['xlsx']}]});
      if(pick.canceled)return {canceled:true};
      const rows=await operations.batch(doc,pick.filePaths);
      if(op.revision!==operations.revision(doc)||op.revision!==operations.revision(w.readDoc(file)))throw Error('명단이 바뀌었어요. 화면을 다시 열어 주세요.');
      return {rows};
    }
    if(op.kind==='compare'){
      const pick=await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender),{title:'선택한 분반의 나이스 재조회 명단',properties:['openFile'],filters:[{name:'엑셀',extensions:['xlsx']}]});
      if(pick.canceled)return {canceled:true};
      const rows=await operations.readRoster(pick.filePaths[0],doc.work.grade);
      if(op.revision!==operations.revision(doc)||op.revision!==operations.revision(w.readDoc(file)))return {error:'편성이 바뀌었어요. 다시 열어 주세요.'};
      return {rows:operations.compare(doc,op.section,rows),count:rows.length};
    }
    if(['record','toggle'].includes(op.kind)){
      operations.record(doc,op,schoolInfo.readSchool(schoolPath())?.classes?.[doc.work.grade-1]);
      w.writeDoc(file,doc);
    }
    const cur=readCurriculumSafe(file,doc), plan=cur&&curriculum.curriculumSummary(cur);
    const subjects=plan?[...plan.school,...plan.groups.flatMap(g=>g.subjects)]:[];
    const d=require('./lib/mobile-view')(doc);
    const exams=[];
    for(const [key,p] of Object.entries(doc.exam?.schedules??{})){
      const term=Number(key[0]), round=key.endsWith('-2')?2:1;
      const result=require('./lib/exam').exam({...doc,exam:{...doc.exam,term,round}},'get',{});
      exams.push({term,round,stale:result.stale,schedules:result.schedules,staff:result.stale?[]:p.staff?.rows??[]});
    }
    const tf=require('./lib/timetable-file'),others=[1,2,3].filter(g=>g!==doc.work.grade).map(g=>{try{return tf.readGrade(path.dirname(file),doc.work.school_year,g)}catch{return null}});
    // 책걸상: 같은 학년도 모든 학년 작업과 시간표 특별실로 센다 (lib/desks.js)
    const docs={[doc.work.grade]:doc};[1,2,3].filter(g=>g!==doc.work.grade).forEach((g,i)=>{if(others[i])docs[g]=others[i]});
    let yearData=null;try{yearData=tf.openYear(path.dirname(file),doc.work.school_year)}catch{}
    const deskInfo=require('./lib/desks').desks({docs,year:yearData,classCounts:schoolInfo.readSchool(schoolPath())?.classes??[]});
    const jointSet=joint.jointKeys(doc),names=new Map(d.subject.map(s=>[s.id,s.name]));
    const revision=operations.revision(doc);
    return {revision,last:doc.courseChange&&{...doc.courseChange,undo:doc.courseChange.after===revision},subjects:d.subject.map(s=>({...s,required:!doc.subject.some(z=>z.id===s.id),credit:subjects.find(x=>x.name===s.name)?.credit??s.credit})),
      sections:d.section,assign:d.assignment,enrollment:d.enrollment.map(e=>({...e,joint:jointSet.has(joint.keyOf(e.student_no,names.get(e.subject_id)))})),changes:operations.changes(doc),
      records:doc.operations??[],staff:operations.staff(doc,others),desks:deskInfo,log:doc.move_log??[],books:require('./lib/textbook').textbookView(doc,cur),exams};
  }catch(e){return {error:e.message}}
});

// 자동 확인(scripts/check-s1.mjs)이 실제 최근 작업 목록을 건드리지 않도록 저장 위치를 바꿀 수 있게 한다.
if (process.env.GYOJEOM_USER_DATA) app.setPath('userData', process.env.GYOJEOM_USER_DATA);
// 시안 맞추기 게이트(scripts/check-match.mjs)는 피그마 그림처럼 회색 글자 다듬기로 찍어 비교한다
if (process.env.GYOJEOM_MATCH) app.commandLine.appendSwitch('disable-lcd-text');

const recentPath = () => path.join(app.getPath('userData'), 'recent.json');
const schoolInfo = require('./lib/school-info');
const schoolPath = () => path.join(app.getPath('userData'), 'school.json');

const { fileMessage } = require('./lib/feedback');

function handle(channel, action) {
  ipcMain.handle(channel, async (...args) => {
    try {
      // 확정은 시간 묶음 배치만 잠근다. 학생 배정(assign:*)은 확정 뒤 진급 적용에서 한다 (사용자 2026-12-31)
      if(['sections:save','groups:save','blocks:place','blocks:set','blocks:extra','curriculum:release-plan','curriculum:apply-plan'].includes(channel)){
        const current=w.readDoc(args[1]);
        if(current.flowDraft?.sealedAt&&current.flowDraft.sig===flowStore.signature(current)){
          const error='이동반 편성의 확정 탭에서 먼저 확정을 풀어 주세요.';
          return channel.endsWith(':save')?{errors:[error]}:{error};
        }
      }
      return await action(...args);
    } catch (error) {
      const message = fileMessage(error, channel);
      if (channel === 'groups:save' || channel === 'sections:save') return { errors: [message] };
      if (channel === 'export:neis') return { error: message + ' 일부 파일만 저장됐을 수 있으니 새 폴더에 다시 내보내 주세요.' };
      return { error: message };
    }
  });
}

function toItem(filePath) {
  try {
    const work = w.readWork(filePath);
    return { filePath, title: w.workTitle(work), work, modified: fs.statSync(filePath).mtime.toISOString() };
  } catch (error) {
    return { filePath, title: path.basename(filePath), error: fileMessage(error) };
  }
}

const transfers = new WeakMap();
handle('transfer', (event, action, input) => {
  const sender = event.sender;
  if (!transfers.has(sender)) transfers.set(sender, require('./lib/transfer-controller')({
    home: app.getPath('userData'), folder: workDir(),
    dialog, win: BrowserWindow.fromWebContents(sender),
  }));
  return transfers.get(sender)(action, input);
});

handle('recent:list', () => w.loadRecent(recentPath()).map(toItem));
// Windows passes a quoted absolute path when opening a registered document.
const startupFile = process.argv.slice(app.isPackaged ? 1 : 2).find(arg =>
  path.isAbsolute(arg) && path.extname(arg).toLowerCase() === '.gyojeom');
handle('work:startup', () => startupFile || null);

// D2 다른 작업 파일 열기: .gyojeom 파일 고르기
handle('work:pick', async (event) => {
  const pick = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
    title: '작업 파일 열기', properties: ['openFile'], filters: [{ name: '교점 작업 파일', extensions: ['gyojeom'] }],
  });
  return pick.canceled || !pick.filePaths[0] ? { canceled: true } : { filePath: pick.filePaths[0] };
});

// 학교 정보: 이 PC에 한 번 (lib/school-info.js)
// 학교 유형에 따라 편제표 필수 이수 학점·점검이 달라진다 (lib/curriculum.js KIND_RULES, 피그마 379:20492)
const syncSchoolKind = (school = schoolInfo.readSchool(schoolPath())) => { curriculum.setSchoolKind(school?.kind); return school; };
handle('school:get', () => ({ school: syncSchoolKind(), kinds: schoolInfo.KINDS, offices: schoolInfo.OFFICES, neisDefault: schoolInfo.DEFAULT_NEIS, regionNames: schoolInfo.REGION_NAMES }));
handle('school:save', (event, input) => {
  const errors = schoolInfo.validateSchool(input);
  if (errors.length) return { errors };
  return { ok: true, school: syncSchoolKind(schoolInfo.writeSchool(schoolPath(), input)) };
});

const folderSetting=()=>path.join(app.getPath('userData'),'work-folder.json');
function workDir(){
  if(fs.existsSync(folderSetting()))return JSON.parse(fs.readFileSync(folderSetting(),'utf8')).folder;
  return process.env.GYOJEOM_WORK_DIR || path.join(app.getPath('documents'),'Gyojeom');
}
handle('work:folder',async(event,file)=>{
  const win=BrowserWindow.fromWebContents(event.sender),from=path.dirname(file);
  const selected=await dialog.showOpenDialog(win,{title:'작업을 저장할 폴더 지정',defaultPath:from,properties:['openDirectory','createDirectory']});
  if(selected.canceled||!selected.filePaths[0])return {canceled:true};
  const folder=selected.filePaths[0],work=w.readWork(file),target=path.join(folder,path.basename(file));
  if(path.relative(from,folder)!==''){
    const files=[curriculum.curriculumPath(file,work),path.join(from,work.school_year+'학년도_시간표.gyojeom'),file].filter(f=>fs.existsSync(f));
    const conflict=files.find(f=>fs.existsSync(path.join(folder,path.basename(f))));
    if(conflict)return {error:path.basename(conflict)+' 파일이 이미 있어요. 다른 폴더를 선택하세요.'};
    const answer=await dialog.showMessageBox(win,{type:'question',message:'이 폴더에서 계속 작업할까요?',detail:folder+'\n\n현재 작업과 연결된 편제표·시간표 파일을 복사하고 새 작업의 기본 폴더로 지정해요. 원본과 다른 학년 파일은 기존 폴더에 남아요.',buttons:['복사하고 지정','취소'],cancelId:1});
    if(answer.response!==0)return {canceled:true};
    for(const f of files)fs.copyFileSync(f,path.join(folder,path.basename(f)),fs.constants.COPYFILE_EXCL);
  }
  fs.writeFileSync(folderSetting(),JSON.stringify({folder}));
  transfers.delete(event.sender);
  w.addRecent(recentPath(),target);
  return {filePath:target,title:w.workTitle(work),work};
});

// 홈에 표시한 파일만 삭제한다. 확인 창이 열린 사이 파일이 바뀌면 다시 선택하도록 한다.
const homeFiles = new WeakMap();
function fileStamp(file) {
  const stat = fs.lstatSync(file, { bigint: true });
  return stat.isFile() ? [stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join('/') : null;
}
handle('home:list', ({ sender }, year) => {
  if (w.validateWork({ schoolYear: year, grade: 1 })) return { error: '학년도를 확인해 주세요.' };
  const files = new Map();
  homeFiles.set(sender, files);
  const mark = (file, title, kind) => {
    if (!path.isAbsolute(file) || path.extname(file).toLowerCase() !== '.gyojeom') return;
    const stamp = fileStamp(file);
    if (!stamp) return;
    const id = require('node:crypto').randomUUID();
    files.set(id, { file, stamp });
    return { id, title, kind, file };
  };
  const list = w.loadRecent(recentPath()).map(toItem);
  const curricula = {};
  for (const item of list) {
    if (!item.error) item.target = mark(item.filePath, w.workTitle(item.work), 'work');
  }
  for (const grade of [1, 2, 3]) {
    const item = list.find(x => !x.error && Number(x.work.school_year) === year && Number(x.work.grade) === grade);
    const base = item?.filePath ?? path.join(workDir(), w.workFileName({ schoolYear: year, grade }));
    const entry = year - grade + 1;
    const file = curriculum.curriculumPath(base, { school_year: year, grade });
    try {
      if (Number(curriculum.readCurriculum(file)?.entry_year) === entry)
        curricula[grade] = mark(file, entry + '학년도 입학 편제표', 'curriculum');
    } catch { /* 확인할 수 없는 파일은 삭제 대상으로 두지 않는다 */ }
  }
  return { list, curricula };
});
handle('home:trash', async ({ sender }, id) => {
  const files = homeFiles.get(sender);
  const item = files?.get(id);
  if (!item || fileStamp(item.file) !== item.stamp) return { error: '파일이 바뀌었어요. 첫 화면을 다시 열어 확인해 주세요.' };
  files.delete(id);
  try { await shell.trashItem(item.file); }
  catch {
    files.set(id, item);
    return { error: '휴지통으로 옮기지 못했어요. 파일 사용 여부와 폴더 권한을 확인해 주세요.' };
  }
  // 최근 작업은 실제로 남아 있는 경로만 다시 기록한다.
  try { fs.writeFileSync(recentPath(), JSON.stringify(w.loadRecent(recentPath()), null, 2)); }
  catch { /* 목록을 읽을 때도 사라진 경로를 제외한다 */ }
  return { ok: true };
});

handle('work:create', async (event, input) => {
  const error = w.validateWork(input);
  if (error) return { error };
  const folder = workDir();
  fs.mkdirSync(folder, { recursive: true });
  const target = path.join(folder, w.workFileName(input));
  // 같은 작업이 이미 있으면 덮어쓰지 않고 그 작업을 연다 (자료가 지워지지 않게)
  const filePath = fs.existsSync(target) ? target : w.createWorkFile(folder, input).filePath;
  const work = w.readWork(filePath);
  w.addRecent(recentPath(), filePath);
  return { filePath, title: w.workTitle(work), work };
});

// 화면이 작업 내용을 다시 그릴 때 쓰는 요약
// S28 편제표가 있으면 수강신청 과목과 맞춰 본다. 편제표 파일이 없거나 읽을 수 없으면 맞춰 보지 않는다.
function readCurriculumSafe(filePath, doc) {
  try { return curriculum.readCurriculum(curriculum.curriculumPath(filePath, doc.work)); } catch { return null; }
}

const moving=require('./lib/moving-term');
const jobs=require('./lib/block-jobs');
const flowStore=require('./lib/flow-store');
handle('flow:run',async (event,file,term,op)=>{
  const grade=Number(w.readDoc(file).work.grade);
  const min=Number(schoolInfo.readSchool(schoolPath())?.classes?.[grade-1])||0;
  const saving=op.kind==='saveArtsRoster';
  const action=saving?{kind:'artsRoster',revision:op.revision}:op;
  const cur=['semesters','checkArts','artsRoster','artsPolicy','confirmAssignments','seal','apply'].includes(action.kind)
    ?curriculum.readCurriculum(curriculum.curriculumPath(file,w.readDoc(file).work)):null;
  try{
    const data=await flowStore.execute(event.sender,file,term,action,min,cur);
    if(!saving||data.error)return data;
    if(data.token!==op.token)return {error:'검증 기준이나 명단이 바뀌었어요. 명단을 다시 열어 주세요.'};
    const pick=await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender),{
      title:'음악·미술 학생별 명단 저장',
      defaultPath:path.join(path.dirname(file),data.title+' 음악·미술 학생별 명단.xlsx'),
      filters:[{name:'엑셀',extensions:['xlsx']}]
    });
    if(pick.canceled||!pick.filePath)return {canceled:true};
    if(path.extname(pick.filePath).toLowerCase()!=='.xlsx')return {error:'엑셀 파일(.xlsx)로 저장해 주세요.'};
    await require('./lib/arts-roster').workbook(data).xlsx.writeFile(pick.filePath);
    return {ok:true};
  }
  catch(e){if(e.code||e instanceof TypeError)throw e;return {error:e.message}}
});
// S85 학생별 과목 타임표: 작업표가 보여 주는 편성(모의안이 있으면 모의안)을 학생과목선택내역 모양으로 저장
handle('flow:sheet',async (event,file,term)=>{
  const doc=flowStore.current(file,term);
  const pick=await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender),{title:'학생별 과목 타임표 저장',
    defaultPath:path.join(path.dirname(file),`${doc.work.school_year}학년도 ${doc.work.grade}학년 학생별 과목 타임표${term==='all'?'':' '+term+'학기'}.xlsx`),filters:[{name:'엑셀',extensions:['xlsx']}]});
  if(pick.canceled||!pick.filePath)return {canceled:true};
  try{await require('./lib/time-sheet').workbook(doc).xlsx.writeFile(pick.filePath);return {ok:true,path:pick.filePath}}
  catch(e){return {error:e.code?fileMessage(e):e.message}}
});
handle('blocks:status',(e,stop)=>jobs.status(e.sender,stop));
handle('blocks:extra',(_,file,group,n)=>{
 const doc=w.readDoc(file);w.assertEditable(doc);
 require('./lib/block-allowance')(doc,group,n);w.writeDoc(file,doc);return {ok:true};
});
function workSummary(filePath,term,previewBlocks=false) {
  const doc = w.readDoc(filePath);
  const part=moving.scope(doc,term).doc;
  const cur = readCurriculumSafe(filePath, doc);
  const school = schoolInfo.readSchool(schoolPath());
  const blocks=schedule.blocksSummary(part);
  let headcountDoc=part;
  if(previewBlocks&&blocks.placed){
    const checked=flowStore.previewAssignments(part,term);
    headcountDoc=checked.doc;
    blocks.pending=checked.pending;
    blocks.missing=schedule.assignSummary(headcountDoc).unassigned;
    blocks.revision=flowStore.revisionOf(doc,Number(school?.classes?.[Number(doc.work.grade)-1])||0);
  }
  return {
    movingTerm:term, filePath, title: w.workTitle(doc.work), work: {...doc.work,neis_export:operations.status(doc)}, students: doc.student,
    hasDraft:!!doc.flowDraft && doc.flowDraft.sig===flowStore.signature(doc),
    draftSealed:!!doc.flowDraft?.sealedAt,
    enroll: enroll.enrollSummary(doc), promote: promote.promoteSummary(doc), sections: sections.sectionsSummary(part),
    blocks,
    assign: schedule.assignSummary(part),
    unassigned: schedule.unassignedDetails(part),
    headcount: schedule.headcountTable(headcountDoc),
    blockers: moving.missing(doc)?["아직 학생 배정을 마치지 않은 학기가 있어요."]:flowStore.inspect(part),
    curriculumMatch: cur && doc.subject.length ? curriculum.matchEnrollment(cur, doc.subject, Number(doc.work.grade)) : null,
    joint: joint.jointSummary(doc, cur, schoolInfo.regionName(school)),
    school,
    curriculumIssues: cur ? curriculum.checkCurriculum(cur).filter((i) => i.status === 'fail' || i.status === 'guide').length : null,
    curriculumSubmit: cur ? curriculum.submitState(cur) : null, // 교육청 제출 파일: 점검 전이면 잠김 (피그마 161:16065)
    credits: studentCredits(doc, cur),
  };
}
handle('work:get', (_, file,term,previewBlocks) => workSummary(file,term,previewBlocks));
handle('work:backup', (event, file, action, index) => require('./lib/backup').backup({
  home: app.getPath('userData'), dialog, win: BrowserWindow.fromWebContents(event.sender), validate: workSummary,
}, file, action, index));
// 작업 파일 자동 버전: 목록·지금과 다른 점·이름 붙여 저장·되돌리기 (decisions 28)
handle('work:versions', (event, file, action, arg) => {
  try { return require('./lib/versions').versions(file, action, arg); }
  catch (e) { return { error: e.code ? fileMessage(e) : e.message }; }
});

// S9 편성안 확정 / 확정 풀기
handle('work:confirm', async (event, filePath, on) => {
  let doc = w.readDoc(filePath);
  const win = BrowserWindow.fromWebContents(event.sender);
  if (on) {
    if (doc.work.confirmed_at) return { ok: true };
    if(moving.missing(doc))return {error:"모든 학기의 학생 배정을 마쳐 주세요."};
    const a = schedule.assignSummary(doc);
    const blockers = flowStore.inspect(doc);
    const required=require('./lib/arts-check').required(doc,curriculum.readCurriculum(curriculum.curriculumPath(filePath,doc.work)));
    if(required?.error)blockers.push(required.error);
    if (blockers.length) return { error: `확정할 수 없어요: ${blockers.join(', ')}` };
    // 피그마 '확정 확인': 묻고 나서 확정하고, 확정한 순간의 편성을 버전으로 남긴다
    const answer = await dialog.showMessageBox(win, { type: 'question', buttons: ['확정하기', '취소'], defaultId: 0, cancelId: 1, message: '편성안을 확정할까요?',
      detail: `학생 ${doc.student.length}명 · 분반 ${doc.section.length}개 · 미배정 ${a.unassigned}명\n\n확정하면 학생 옮기기와 앞 단계 바꾸기가 잠겨요.\n\n확정한 순간은 버전으로 남아요.` });
    if (answer.response !== 0) return { canceled: true };
    const versions = require('./lib/plan-versions'), counts = schoolInfo.readSchool(schoolPath())?.classes ?? [];
    const state = versions(filePath, { mode: 'mobile' }, counts), name = `확정 ${new Date().toLocaleString('ko-KR')}`;
    if (state.filled && !state.rows.some((r) => r.name === name)) versions(filePath, { mode: 'mobile', action: 'save', token: state.token, name }, counts);
    doc = w.readDoc(filePath);
    const latest=require('./lib/arts-check').required(doc,curriculum.readCurriculum(curriculum.curriculumPath(filePath,doc.work)));
    if(latest?.error)return {error:latest.error};
  } else {
    const answer = await dialog.showMessageBox(win, { type: 'question', buttons: ['확정 풀기', '취소'], defaultId: 0, cancelId: 1, message: '확정을 풀까요?',
      detail: '학생 옮기기와 앞 단계를 다시 바꿀 수 있어요.\n\n이미 저장한 나이스 자료 파일은 그대로 남아요.\n\n확정한 상태는 버전으로 남아요.' });
    if (answer.response !== 0) return { canceled: true };
  }
  w.writeDoc(filePath, w.setConfirmed(doc, on));
  return { ok: true };
});

// S29 공동교육과정: 더하기·지우기는 배정을 바꾸므로 확정 뒤에는 막고, '성적·세특 받음' 표시는 확정 뒤에도 한다
handle('joint:add', (event, filePath, input) => {
  const doc = w.readDoc(filePath);
  try { w.assertEditable(doc); } catch (e) { return { errors: [e.message] }; }
  const errors = joint.validateJoint(doc, input);
  if (errors.length) return { errors };
  w.writeDoc(filePath, joint.addJoint(doc, input));
  return { ok: true };
});

handle('joint:remove', async (event, filePath, id) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const doc = w.readDoc(filePath);
  try { w.assertEditable(doc); } catch (e) { return { errors: [e.message] }; }
  const item = doc.joint.find((x) => x.id === id);
  if (!item) return { errors: ['그 공동교육과정 줄을 찾지 못했어요.'] };
  const answer = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['지우기', '취소'], defaultId: 1, cancelId: 1,
    message: `${item.student_no} 학생의 "${item.subject}"을(를) 공동교육과정에서 지울까요?`,
    detail: '수강신청에도 있는 과목이면 그 과목은 다시 이동반 배정 대상(미배정·다시 확인)이 돼요.',
  });
  if (answer.response !== 0) return { canceled: true };
  w.writeDoc(filePath, joint.removeJoint(doc, id));
  return { ok: true };
});

// D4 명단 파일: 읽어서 줄마다 문제를 보여 주고(저장 안 함), '명단 반영하기'에서 문제없는 줄만 더한다
handle('joint:template',async event=>{
  const pick=await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender),{defaultPath:'공동교육과정_공통양식.xlsx',filters:[{name:'Excel',extensions:['xlsx']}]});
  if(pick.canceled)return {canceled:true};
  try { await require('./lib/joint-template')().xlsx.writeFile(pick.filePath);return {ok:true}; }
  catch(e){return {error:fileMessage(e,'excel')}}
});
handle('curriculum:classes',(_,file,value,before)=>{
  const doc=w.readDoc(file);
  w.assertEditable(doc);
  const target=curriculum.curriculumPath(file,doc.work), cur=curriculum.readCurriculum(target);
  if(!cur || (cur.classes??null)!==before)return {error:'편제표가 변경됐어요. 다시 열어 주세요.'};
  if(value!==null && (!Number.isInteger(value)||value<1||value>30))return {error:'학급수는 1~30 사이 정수로 입력해 주세요.'};
  cur.classes=value;
  curriculum.writeCurriculum(target,cur);
  return {ok:true};
});
handle('credits:incoming',async(event,file,action,input={})=>{
  try {
    return await require('./lib/incoming').task({file,action,input,cur:readCurriculumSafe(file,w.readDoc(file)),
      win:BrowserWindow.fromWebContents(event.sender),dialog,pickExcel});
  } catch(e){if(e.code||e instanceof TypeError)throw e;return {error:e.message}}
});
handle('credits:manual',(_,file,no,rows)=>{
  const doc=w.readDoc(file);
  w.assertEditable(doc);
  const error=require('./lib/credits').saveManual(doc,no,rows);
  if(error)return {error};
  w.writeDoc(file,doc);
  return {ok:true};
});
handle('joint:read', async (event, filePath, opts = {}) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const doc = w.readDoc(filePath);
  const picked = await pickExcel(win, opts.path, '공동교육과정 명단 엑셀 고르기', ['xlsx']);
  if (!picked.file) return picked;
  try {
    const rows = joint.checkJointRows(doc, await joint.readJointFile(picked.file), readCurriculumSafe(filePath, doc), schoolInfo.readSchool(schoolPath())?.name);
    return { ok: true, file: path.basename(picked.file), at: new Date().toISOString(), rows };
  } catch (e) {
    if (e instanceof enroll.ParseError) return { error: e.message, file: path.basename(picked.file) };
    throw e;
  }
});

handle('joint:apply', (event, filePath, rows) => {
  const doc = w.readDoc(filePath);
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }
  const ok = joint.checkJointRows(doc, rows ?? [], readCurriculumSafe(filePath, doc), schoolInfo.readSchool(schoolPath())?.name).filter((r) => !r.problem && !r.other);
  for (const r of ok) joint.addJoint(doc, r);
  w.writeDoc(filePath, doc);
  return { ok: true, added: ok.length };
});

handle('joint:category', (event, filePath, id, category) => {
  const doc = w.readDoc(filePath);
  if (!doc.joint.some((x) => x.id === id)) return { error: '그 공동교육과정 줄을 찾지 못했어요.' };
  w.writeDoc(filePath, joint.setCategory(doc, id, category));
  return { ok: true };
});

handle('joint:received', (event, filePath, id, on) => {
  const doc = w.readDoc(filePath);
  if (!doc.joint.some((x) => x.id === id)) return { error: '그 공동교육과정 줄을 찾지 못했어요.' };
  w.writeDoc(filePath, joint.setReceived(doc, id, on));
  return { ok: true };
});

// S2 수강신청 결과 파일 올리기
// D4: 화면에 끌어다 놓은 파일은 경로로 받는다 (엑셀 파일만, 있는 파일만)
async function pickExcel(win, given, title, extensions) {
  if (given) {
    if (!extensions.includes(path.extname(given).slice(1).toLowerCase()) || !fs.existsSync(given)) return { error: `엑셀 파일(${extensions.map((x) => `.${x}`).join(', ')})을 놓아 주세요.` };
    return { file: given };
  }
  const pick = await dialog.showOpenDialog(win, { title, properties: ['openFile'], filters: [{ name: '엑셀', extensions }] });
  return pick.canceled || !pick.filePaths[0] ? { canceled: true } : { file: pick.filePaths[0] };
}

// 지난 학년도 수강신청 결과 (학생별 이수학점, 사용자 2026-12-29): 그 학년의 선택 과목만 이 작업 학생에게 이어 붙인다. remove면 지운다
handle('credits:prior', async (event, filePath, grade, remove, term=0) => {
  const doc = w.readDoc(filePath);
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }
  if (!(Number.isInteger(grade) && grade >= 1 && grade < Number(doc.work.grade))) return { error: '이 작업보다 앞 학년만 올릴 수 있어요.' };
  if(![0,1,2].includes(term))return {error:'학기를 확인해 주세요.'};
  const others = (doc.prior_enroll ?? []).filter((p) => p.grade !== grade || (p.term??0)!==term);
  if (remove) { doc.prior_enroll = others; w.writeDoc(filePath, doc); return { ok: true }; }
  const picked = await pickExcel(BrowserWindow.fromWebContents(event.sender), null, `${grade}학년 때 수강신청 결과 고르기`, ['xlsx']);
  if (!picked.file) return picked;
  try {
    const parsed = await enroll.readEnrollFile(picked.file);
    const m = require('./lib/credits').matchPrior(doc, parsed);
    if (!m.matched) return { error: '이 작업 학생과 이름이 같은 학생이 없어요. 같은 학년 학생들의 파일인지 확인해 주세요.' };
    doc.prior_enroll = [...others, { grade, term, file: path.basename(picked.file), at: new Date().toISOString(), ...m }].sort((a, b) => a.grade - b.grade);
    w.writeDoc(filePath, doc);
    return { ok: true };
  } catch (e) {
    if (e instanceof enroll.ParseError) return { error: e.message };
    throw e;
  }
});

// 교과서 (사용자 2026-12-29): 보기 · 교과서 없음 · 주문 기준 · 학생별 주문 때/지금 · 반별 수령 목록 · 학생별 수령 확인표 저장
handle('student:output', require('./lib/student-output'));
handle('textbook', async (event, filePath, action, arg = {}) => {
  const tb = require('./lib/textbook');
  const doc = w.readDoc(filePath);
  const view = () => tb.textbookView(doc, readCurriculumSafe(filePath, doc));
  if (action === 'get') return view();
  if (action === 'grade') { // 모든 학생 인쇄 (피그마 483:22397): 같은 학년도 다른 학년 작업 파일을 최근 목록 → 이 폴더 → 작업 폴더 순으로 찾는다
    const grade = Number(arg.grade), year = Number(doc.work.school_year);
    if (![1, 2, 3].includes(grade)) return { error: '학년을 확인해 주세요.' };
    if (grade === Number(doc.work.grade)) return view();
    const name = w.workFileName({ schoolYear: year, grade });
    const file = [w.loadRecent(recentPath()).map(toItem).find((x) => !x.error && Number(x.work.school_year) === year && Number(x.work.grade) === grade)?.filePath,
      path.join(path.dirname(filePath), name), path.join(workDir(), name)].find((f) => f && fs.existsSync(f));
    if (!file) return { error: `${year}학년도 ${grade}학년 작업 파일이 없어요.` };
    try { const other = w.readDoc(file); return tb.textbookView(other, readCurriculumSafe(file, other)); } catch (e) { return { error: fileMessage(e) }; }
  }
  if (action === 'save-classes' || action === 'save-slips') {
    const v = view();
    if (!v.students.length) return { error: '수강신청 결과를 먼저 올려 주세요.' };
    const kind = action === 'save-classes' ? '반별 교과서 수령 목록' : '학생별 교과서 수령 확인서';
    const pick = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), { title: kind + ' 저장', defaultPath: path.join(path.dirname(filePath), `${v.year}학년도 ${v.grade}학년 ${kind}.xlsx`), filters: [{ name: '엑셀', extensions: ['xlsx'] }] });
    if (pick.canceled || !pick.filePath) return { canceled: true };
    try { await (action === 'save-classes' ? tb.classBook(v) : tb.slipBook(v)).xlsx.writeFile(pick.filePath); } catch (e) { return { error: fileMessage(e, 'excel') }; }
    return { ok: true, file: path.basename(pick.filePath) };
  }
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }
  if (action === 'none') tb.setNone(doc, String(arg.key), !!arg.none);
  else if (action === 'use') tb.setUse(doc, String(arg.student_no), arg.use);
  else if (action === 'base') {
    if (arg.version) { const v = require('./lib/versions').docAt(doc, arg.version); tb.setBase(doc, v.doc, `‘${v.name}’ 버전`, v.at); }
    else tb.setBase(doc, doc, '지금 상태');
  } else if (action === 'base-file') { // 주문 때 받아 둔 수강신청 엑셀 (피그마 410:519): 수강신청 올리기와 같은 양식으로 읽는다
    const picked = await pickExcel(BrowserWindow.fromWebContents(event.sender), arg.path, '주문 때 수강신청 엑셀 고르기', ['xlsx', 'xls']);
    if (!picked.file) return picked;
    try {
      const parsed = await enroll.readEnrollFile(picked.file);
      if (parsed.grade && parsed.grade !== Number(doc.work.grade)) return { error: `이 파일은 ${parsed.grade}학년 수강신청이에요. 이 작업은 ${doc.work.grade}학년이에요.` };
      tb.baseFromFile(doc, parsed, `‘${path.basename(picked.file)}’ 파일`);
    } catch (e) { return { error: e instanceof enroll.ParseError ? e.message : fileMessage(e, 'excel') }; }
  } else return { error: '할 일을 확인해 주세요.' };
  w.writeDoc(filePath, doc);
  return view();
});

// 교점 수강신청 양식 저장 (사용자 2026-12-29)
handle('enroll:template', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const pick = await dialog.showSaveDialog(win, { title: '교점 수강신청 양식 저장', defaultPath: path.join(app.getPath('downloads'), '교점_수강신청_양식.xlsx'), filters: [{ name: '엑셀', extensions: ['xlsx'] }] });
  if (pick.canceled || !pick.filePath) return { canceled: true };
  try { await enroll.writeEnrollTemplate(pick.filePath); } catch (e) { return { error: fileMessage(e, 'excel') }; }
  shell.showItemInFolder(pick.filePath);
  return { ok: true, file: path.basename(pick.filePath) };
});

handle('enroll:pair',async(event,file)=>{
  const win=BrowserWindow.fromWebContents(event.sender);
  const selected=await dialog.showOpenDialog(win,{title:'1학기와 2학기 수강신청 파일을 함께 선택',properties:['openFile','multiSelections'],filters:[{name:'엑셀',extensions:['xlsx']}]});
  if(selected.canceled)return {canceled:true};
  const api=require('./lib/annual-enroll');
  try{
    const before=w.readDoc(file);
    w.assertEditable(before);
    const parsed=await api.readPair(selected.filePaths,before.work.grade);
    const doc=w.readDoc(file);
    w.assertEditable(doc);
    if(JSON.stringify(doc)!==JSON.stringify(before))return {error:'자료가 바뀌었어요. 다시 시도해 주세요.'};
    api.alignRoster(doc,parsed);
    delete doc.work.enroll_files; // 두 학기를 함께 바꿨으니 학기별 기록은 지운다
    enroll.applyEnroll(doc,parsed,selected.filePaths.map(f=>path.basename(f)).join(' · '));
    if(doc.promote_row.length)promote.matchPromote(doc);
    doc.work.enroll_at=new Date().toISOString();
    w.writeDoc(file,doc);
    return {ok:true};
  }catch(e){return {error:e instanceof enroll.ParseError?e.message:fileMessage(e,'excel')}}
});

handle('enroll:upload', async (event, filePath, opts = {}) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const doc = w.readDoc(filePath);
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }

  const picked = await pickExcel(win, opts.path, '수강신청 결과 엑셀 고르기', ['xlsx', 'xls']);
  if (!picked.file) return picked;
  const pick = { filePaths: [picked.file] };

  if (doc.enrollment.length > 0 && !opts.confirmed) { // 화면에서 이미 물었으면 다시 묻지 않는다
    const answer = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['다시 올리기', '취소'],
      defaultId: 1,
      cancelId: 1,
      message: '이미 올린 수강신청 결과가 있어요. 다시 올릴까요?',
      detail: '분반 수와 배정은 그대로 두고, 신청이 바뀐 학생만 "다시 확인 필요"로 미배정 목록에 보여 줘요.',
    });
    if (answer.response !== 0) return { canceled: true };
  }

  try {
    const name = path.basename(pick.filePaths[0]);
    let parsed = await enroll.readEnrollFile(pick.filePaths[0]);
    if (parsed.grade && parsed.grade !== Number(doc.work.grade)) throw new enroll.ParseError(`이 파일은 ${parsed.grade}학년 수강신청이에요. 이 작업은 ${doc.work.grade}학년이에요.`);
    const sem = [1, 2].includes(opts.semester) ? opts.semester : null; // 학기별로 나눠 올리기: 그 학기만 바꾼다
    if (sem) {
      parsed = require('./lib/annual-enroll').mergeSemester(doc, parsed, sem);
      doc.work.enroll_files = { ...doc.work.enroll_files, [sem]: { name, at: new Date().toISOString() } };
    } else delete doc.work.enroll_files;
    enroll.applyEnroll(doc, parsed, sem ? [1, 2].map((n) => doc.work.enroll_files[n] && `${n}학기 ${doc.work.enroll_files[n].name}`).filter(Boolean).join(' · ') : name);
    if (doc.promote_row.length) promote.matchPromote(doc); // 먼저 올려 둔 진급자료로 짝짓기 (S12)
    doc.work.enroll_at = new Date().toISOString();
    w.writeDoc(filePath, doc);
    return { ok: true };
  } catch (e) {
    if (e instanceof enroll.ParseError) return { error: e.message, context: e.context ?? null, file: path.basename(pick.filePaths[0]) };
    throw e;
  }
});

// S3 진급반 결과 파일 올리기
handle('promote:upload', async (event, filePath, opts = {}) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const doc = w.readDoc(filePath);
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }

  const picked = await pickExcel(win, opts.path, '진급반 결과(진급자료) 엑셀 고르기', ['xlsx', 'xls', 'xlsm']);
  if (!picked.file) return picked;
  const pick = { filePaths: [picked.file] };

  try {
    const rows = await promote.readPromoteFile(pick.filePaths[0]);
    doc.work.promote_at = new Date().toISOString();
    w.writeDoc(filePath, promote.applyPromote(doc, rows, path.basename(pick.filePaths[0])));
    return { ok: true };
  } catch (e) {
    if (e instanceof enroll.ParseError) return { error: e.message };
    throw e;
  }
});

// S4 시간 묶음 개수와 과목별 분반 수 저장
handle('sections:save', async (event, filePath, input) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const full=w.readDoc(filePath), snapshot=JSON.stringify(full);
  const {doc,merge}=moving.scope(full,input.term);
  try { w.assertEditable(doc); } catch (e) { return { errors: [e.message] }; }
  const errors = sections.validateSections(doc, input);
  if (errors.length) return { errors };
  if (sections.sectionsSummary(doc).hasResult) {
    const answer = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['저장하고 편성 결과 지우기', '취소'],
      defaultId: 1,
      cancelId: 1,
      message: '이미 자동 편성한 결과가 있어요. 바꿀까요?',
      detail: '저장하면 시간 묶음 배치와 학생 배정이 지워져요. 손으로 옮긴 결과도 사라져요.',
    });
    if (answer.response !== 0) return { canceled: true };
  }
  w.writeDoc(filePath, merge(sections.applySections(doc, input),true));
  return { ok: true };
});

// S18 선택 묶음 고치기
handle('groups:save', async (event, filePath, input) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const full=w.readDoc(filePath);
  const {doc,merge}=moving.scope(full,input.term);
  if(doc!==full){
    const other=new Set(full.subject.filter(s=>!doc.subject.some(x=>x.id===s.id)).map(s=>s.group));
    if(input.groups.some(g=>other.has(g.name.trim())))return {errors:['다른 학기와 같은 묶음 이름은 사용할 수 없어요.']};
  }
  try { w.assertEditable(doc); } catch (e) { return { errors: [e.message] }; }
  const errors = sections.validateGroups(doc, input);
  if (errors.length) return { errors };
  if (sections.sectionsSummary(doc).hasResult && !input.confirmed) { // 분반 화면은 앱 안 확인 창으로 먼저 묻는다
    const answer = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['저장하고 편성 결과 지우기', '취소'],
      defaultId: 1,
      cancelId: 1,
      message: '이미 편성한 결과가 있어요. 묶음을 바꿀까요?',
      detail: '묶음을 바꾸면 분반 수는 그대로 두고, 시간 묶음 배치와 학생 배정은 지워져요.',
    });
    if (answer.response !== 0) return { canceled: true };
  }
  if(doc!==full)for(const x of doc.subject)x.semester=Number(input.term);
  w.writeDoc(filePath, merge(sections.applyGroups(doc, input),false,true));
  return { ok: true };
});

// S5 분반을 시간 묶음에 놓기 (자동)
handle('blocks:place', async (event, filePath, attempts=1, term) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const full=w.readDoc(filePath), snapshot=JSON.stringify(full);
  const {doc,merge}=moving.scope(full,term);
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }
  if (doc.section.length === 0) return { error: '먼저 시간 묶음 개수와 분반 수를 넣어 주세요.' };
  if (sections.sectionsSummary(doc).subjects.some(x=>x.count && !x.sections))
    return { error: '아직 분반 수가 비어 있는 학기가 있어요. 분반 수를 먼저 저장해 주세요.' };
  if (doc.assignment.length > 0) {
    const answer = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['다시 편성', '취소'],
      defaultId: 1,
      cancelId: 1,
      message: '학생 배정 결과가 있어요. 다시 편성할까요?',
      detail: '시간 묶음 배치를 다시 하면 학생 배정과 손으로 옮긴 결과가 지워져요.',
    });
    if (answer.response !== 0) return { canceled: true };
  }
  if(!Number.isInteger(attempts)||attempts<1||attempts>10000)return {error:'편성 횟수는 1~10,000 사이로 입력하세요.'};
  let stats;
  const minimum=Number(schoolInfo.readSchool(schoolPath())?.classes?.[Number(doc.work.grade)-1])||0;
  if(attempts===1){
    try { schedule.placeBlocks(doc,false,minimum); }
    catch(e) {
      if(e instanceof schedule.BlockMinimumError)return {error:e.message};
      throw e;
    }
  }
  else {
    const result=await jobs.run(event.sender,doc,attempts,minimum);
    if(!result)return {canceled:true};
    if(result.error)return {error:result.error};
    const {section,...summary}=result;stats=summary;
    doc.section=section;doc.assignment=[];
  }
  if(JSON.stringify(w.readDoc(filePath))!==snapshot)return {error:'계산 중 작업 파일이 변경되어 결과를 저장하지 않았어요.'};
  w.writeDoc(filePath,merge(doc));
  // 결과 창(피그마 500:22466): 이 배치로 학생을 넣었을 때 미배정 수. 반복 편성은 이미 센 값을 쓴다
  const unassigned=stats?.best??require('./lib/block-search').unassigned(doc);
  return {ok:true,stats,unassigned};
});

// S17 분반 하나를 손으로 시간 묶음에 놓기
handle('blocks:set', async (event, filePath, sectionId, block, term) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const full=w.readDoc(filePath), snapshot=JSON.stringify(full);
  const {doc,merge}=moving.scope(full,term);
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }
  if (doc.assignment.length > 0) {
    const answer = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['바꾸기', '취소'],
      defaultId: 1,
      cancelId: 1,
      message: '학생 배정 결과가 있어요. 분반 시간을 바꿀까요?',
      detail: '분반 시간을 바꾸면 학생 배정과 손으로 옮긴 결과가 지워져요.',
    });
    if (answer.response !== 0) return { canceled: true };
  }
  const error = schedule.setBlock(doc, sectionId, block);
  if (error) return { error };
  w.writeDoc(filePath, merge(doc));
  return { ok: true };
});

// S6 학생을 분반에 배정하고 미배정 세기
handle('assign:run', async (event, filePath, term) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const full=w.readDoc(filePath), snapshot=JSON.stringify(full);
  const {doc,merge}=moving.scope(full,term);
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }
  if (!schedule.blocksSummary(doc).placed) return { error: '먼저 분반을 시간 묶음에 놓아 주세요.' };
  if (doc.assignment.some((a) => a.manual)) {
    const answer = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['다시 배정', '취소'],
      defaultId: 1,
      cancelId: 1,
      message: '손으로 옮긴 학생이 있어요. 다시 배정할까요?',
      detail: '다시 배정하면 손으로 옮긴 결과가 사라져요.',
    });
    if (answer.response !== 0) return { canceled: true };
  }
  w.writeDoc(filePath, merge(schedule.assignStudents(doc)));
  return { ok: true };
});

// S11 나이스 학생편성 자료 저장 (확정된 작업만)
handle('export:neis', async (event, filePath, opts) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const doc = w.readDoc(filePath);
  if (!doc.work.confirmed_at) return { error: '먼저 편성안을 확정해 주세요.' };
  const o = {
    course: String(opts.course ?? '').trim(), track: String(opts.track ?? '').trim(),
    dept: String(opts.dept ?? '').trim(), pad: Boolean(opts.pad),
  };
  const missing = Object.entries({ course: '과정', track: '계열', dept: '학과' }).filter(([key]) => !o[key]);
  if (missing.length) return { error: `비어 있는 칸에 값을 넣어 주세요. (${missing.map(([, label]) => label).join(' · ')})`, field: missing[0][0] };
  const pick = await dialog.showOpenDialog(win, { title: '나이스 자료를 저장할 폴더 고르기', properties: ['openDirectory', 'createDirectory'] });
  if (pick.canceled || !pick.filePaths[0]) return { canceled: true };
  if(opts.changedOnly&&(!doc.work.neis_export||!doc.work.neis||Object.keys(o).some(k=>doc.work.neis[k]!==o[k])))return {error:'저장 조건이 달라졌어요. 전체 자료를 저장하세요.'};
  const diff=operations.changes(doc);
  const selected=opts.changedOnly?new Set(diff.map(f=>f.name).filter(Boolean)):null;
  if(selected&&!selected.size)return {error:'다시 저장할 분반이 없어요. 삭제된 분반은 나이스에서 확인하세요.'};
  let folder = path.join(pick.filePaths[0], `나이스_학생편성_${doc.work.school_year}학년도_${doc.work.grade}학년`);
  if(selected)folder+='_변경_'+Date.now();
  if (fs.existsSync(folder) && fs.readdirSync(folder).length > 0) {
    const answer = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['덮어쓰기', '취소'], defaultId: 1, cancelId: 1,
      message: '같은 이름 파일이 있어요', detail: `${folder}에 파일 ${fs.readdirSync(folder).length}개가 있어요.\n\n덮어쓰면 같은 이름의 예전 파일은 지워져요. 이름이 다른 파일은 남아요.`,
    });
    if (answer.response !== 0) return { canceled: true };
  }
  if(fs.existsSync(folder)&&fs.readdirSync(folder).length){
    const expected=new Set(exporter.neisFiles(doc,o).map(f=>f.name).concat(exporter.LIST_FILE));
    if(fs.readdirSync(folder).some(name=>!expected.has(name)))folder+='_전체_'+Date.now();
  }
  // 학교마다 다른 과정·계열·학과는 다음에 또 쓰도록 작업 파일에 남긴다 (편성은 바꾸지 않음)
  doc.work.neis = o;
  let files;
  try { files = await exporter.writeNeis(doc, folder, o, selected); }
  catch (e) {
    // 피그마 '저장 실패'(161:15476): 제목에 짧은 이유, 아래에 고른 폴더와 할 일을 나눠 보인다
    const why = { EACCES: '이 폴더에 쓸 수 없어요', EPERM: '이 폴더에 쓸 수 없어요', EROFS: '이 폴더에 쓸 수 없어요', ENOSPC: '저장 공간이 부족해요',
      EBUSY: '다른 프로그램이 파일을 쓰고 있어요', ENAMETOOLONG: '폴더 경로가 너무 길어요', ENOENT: '폴더를 찾지 못했어요' }[e.code];
    if (!why) throw e;
    const todo = e.code === 'EBUSY' ? '열어 둔 파일을 닫고 다시 저장해 주세요' : e.code === 'ENOSPC' ? '여유 공간을 만들거나 다른 폴더를 골라 주세요' : '다른 폴더를 골라 주세요';
    return { error: fileMessage(e), reason: why, where: pick.filePaths[0], todo };
  }
  // 올리기 체크리스트: 새로 저장하면 '올렸어요' 표시는 처음부터
  const latest=w.readDoc(filePath);
  if(!latest.work.confirmed_at||JSON.stringify(operations.snapshot(latest,o))!==JSON.stringify(operations.snapshot(doc,o)))return {error:'저장 중 편성이 바뀌었어요. 새 자료로 다시 저장하세요.'};
  const previous=latest.work.neis_export;
  latest.work.neis=o;
  const all=operations.snapshot(doc,o);
  latest.work.neis_export={folder,at:new Date().toISOString(),files:all.map(f=>({...f,folder:selected&&!selected.has(f.name)?previous.files.find(x=>x.name===f.name)?.folder??previous.folder:folder})),
    done:selected?previous.done.filter(n=>!selected.has(n)&&all.some(f=>f.name===n)):[],
    removed:[...new Set([...(previous?.removed??[]),...diff.filter(x=>!x.name).map(x=>x.label)])]};
  w.writeDoc(filePath, latest);
  return {ok:true,folder,count:files.length};

});

// 나이스 올리기 체크리스트에서 파일 하나를 '올렸어요'로 표시하거나 풀기 (며칠에 걸쳐 올려도 이어서)
handle('export:neis-done', (event, filePath, name, on) => {
  const doc = w.readDoc(filePath);
  const ex = doc.work.neis_export;
  if (operations.status(doc)?.stale || !ex?.files.some((f) => f.name === name)) return { error: '그 파일을 목록에서 찾지 못했어요. 나이스 자료를 다시 저장해 주세요.' };
  ex.done = on ? [...new Set([...ex.done, name])] : ex.done.filter((x) => x !== name);
  w.writeDoc(filePath, doc);
  return { ok: true, done: ex.done.length };
});

handle('export:open-folder', async (event, filePath) => {
  const folder = w.readDoc(filePath).work.neis_export?.folder;
  if (!folder || !fs.existsSync(folder)) return { error: '저장한 폴더를 찾지 못했어요. 나이스 자료를 다시 저장해 주세요.' };
  const why = await shell.openPath(folder);
  return why ? { error: why } : { ok: true };
});

// S8 한 학생의 분반 보기 / 같은 과목의 다른 분반으로 옮기기
const manualAssign = require('./lib/manual-assign');
handle('assign:manual', (event, filePath, no, subjectId, targetId, changes) => {
  const doc = w.readDoc(filePath);
  try { manualAssign.apply(doc,no,subjectId,targetId,changes); }
  catch (e) { return { error:e.message }; }
  w.writeDoc(filePath,doc);
  return { ok:true };
});
handle('assign:student', (event, filePath, no,term) => {
  const {doc}=moving.scope(w.readDoc(filePath),term);
  let student;
  try { student = require('./lib/student-ids').findStudent(doc,no); }
  catch(e){ return {error:e.message}; }
  if(student)no=student.student_no;
  else return {error:'배정된 학생이 없어요. 이름, 구학번 또는 신학번을 확인하세요.'};
  const rows = schedule.studentPlan(doc, String(no).trim());
  for (const row of rows) if (row.section_id == null) {
    const targets = manualAssign.choices(doc,String(no).trim(),row.subject_id);
    for (const option of row.options) Object.assign(option,targets.find(t=>t.id===option.id));
  }
  if (!String(no).trim()) return { error: '수강신청 결과에 적힌 학번을 넣어 주세요.' };
  if (rows.length === 0) return { error: '그 학번으로 배정된 학생이 없어요. 수강신청 결과의 학번과 일치하는지 확인해 주세요.' };
  const st = doc.student.find((s) => s.student_no === String(no).trim());
  return { name: st.name, no:st.student_no, old:st.prev_no||st.student_no, next:st.new_student_no, rows };
});

handle('assign:move', (event, filePath, no, subjectId, sectionId) => {
  const doc = w.readDoc(filePath);
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }
  const from = doc.assignment.find((a) => a.student_no === String(no) && a.subject_id === Number(subjectId))?.section_id ?? null;
  const why = schedule.moveStudent(doc, String(no), Number(subjectId), Number(sectionId));
  if (why) return { error: why };
  if (from !== Number(sectionId)) later.logMove(doc, String(no), Number(subjectId), from, Number(sectionId)); // L4 옮긴 기록
  w.writeDoc(filePath, doc);
  return { ok: true };
});

// '나중' 기능 L3·L4·L6·L7 (lib/later.js, 피그마 '나중 기능 (12-29)')
const later = require('./lib/later');
handle('later:assignment-grid', (_, file,term) => {
  // 두 표는 동일한 배정 결과로 그린다. 예상 배정은 파일에 쓰지 않는다.
  const actual=moving.scope(w.readDoc(file),term).doc;
  const placed=actual.assignment.length?actual:flowStore.current(file,term);
  const {doc}=flowStore.previewAssignments(placed,term);
  const rows=doc.assignment.map(a=>[a.student_no,a.subject_id,a.section_id]);
  const covered=new Set(doc.assignment.map(a=>a.subject_id));
  for(const e of mobile.view(doc).enrollment){
    if(!covered.has(e.subject_id))rows.push([e.student_no,e.subject_id,null]);
  }
  return {rows,sections:schedule.assignSummary(doc).sections,
    saved:[...new Set(actual.assignment.map(a=>a.subject_id))],assigned:[...covered]};
});
handle('later:assign-view', (event, filePath,term) => later.assignView(moving.scope(w.readDoc(filePath),term).doc));
handle('later:move-many', (event, filePath, nos, subjectId, sectionId) => {
  const doc = w.readDoc(filePath);
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }
  const res = later.moveMany(doc, (nos ?? []).map(String), Number(subjectId), Number(sectionId));
  if (res.moved.length) w.writeDoc(filePath, doc);
  return res;
});
handle('later:balance', (event, filePath,term) => {
  const {doc,merge}=moving.scope(w.readDoc(filePath),term);
  try { w.assertEditable(doc); } catch (e) { return { error: e.message }; }
  if (!doc.assignment.length) return { error: '먼저 학생 배정을 해 주세요.' };
  let grades = new Map(); // 진급반 성적이 있으면 함께 고르게 (없으면 성별만)
  try {
    const { list } = require('./lib/promotion').roster(doc, require('./lib/ranking').ranking(doc.promotion ?? {}));
    grades = new Map(list.filter((s) => Number.isFinite(s.grade)).map((s) => [s.no, s.grade]));
  } catch { /* 성적 없음 */ }
  const res = later.balance(doc, grades);
  if (res.swaps) w.writeDoc(filePath, merge(doc));
  return res;
});
handle('later:summary', async (event, filePath) => {
  const doc = w.readDoc(filePath);
  if (!doc.assignment.length) return { error: '먼저 학생 배정을 해 주세요.' };
  const pick = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    defaultPath: `${doc.work.school_year}학년도_${doc.work.grade}학년_확인용_요약표.xlsx`, filters: [{ name: 'Excel', extensions: ['xlsx'] }],
  });
  if (pick.canceled || !pick.filePath) return { canceled: true };
  await later.summaryBook(doc).xlsx.writeFile(pick.filePath);
  return { ok: true, saved: pick.filePath };
});
handle('later:show-file', (event, filePath) => {
  if (!fs.existsSync(filePath)) return { error: '파일을 찾지 못했어요.' };
  shell.showItemInFolder(filePath);
  return { ok: true };
});

handle('work:open', (event, filePath) => {
  const work = w.readWork(filePath);
  const item = { filePath, title: w.workTitle(work), work };
  w.addRecent(recentPath(), filePath);
  return item;
});

// S20 편제표: 입학년도마다 작업 파일과 같은 폴더에 하나 (decisions 18)
// edited: S56 학기 집중이수 비교처럼 저장하지 않은 편제표 사본으로 계산할 때
// extra: S57 { together: 체육 동시 수업 반 수, options: 2+2 학교의 여러 안 비교, quick: 시험 배정 없이 (적용할 때),
//   swap: false면 과목명이 다른 두 학기 음악·미술을 꼭 바꿔 듣지 않아도 됨 }
function semesterPlans(doc, workFile, sem, weekly, enforceBase, annual=false, edited=null, extra={}) {
  const cur = edited ?? curriculum.readCurriculum(curriculum.curriculumPath(workFile, doc.work));
  if (!cur) return { empty: true };
  const s = curriculum.curriculumSummary(cur);
  const first = (Number(doc.work.grade) - 1) * 2;
  if (sem == null) sem = [first, first + 1, 0, 1, 2, 3, 4, 5].find((i) => s.groups.some((g) => g.sem === i)) ?? 0;
  if (!Number.isInteger(sem) || sem < 0 || sem > 5 || !Number.isSafeInteger(weekly) || weekly < 1) return { error: '주 교시는 1 이상의 정수로 넣어 주세요.' };
  const classes = s.classes ?? schoolInfo.readSchool(schoolPath())?.classes?.[Math.floor(sem / 2)];
  const groups = s.groups.filter((g) => g.sem === sem);
  const fixed = s.school.filter((x) => x.sems[sem] > 0).map((x) => ({
    name: x.name, classes: curriculum.autoClasses(x, classes), teachers: x.teachers, credit: x.sems[sem],
    periods: x.sems[sem] / (x.note.includes('교차') ? 2 : 1), cross: x.note.includes('교차'), explicit: x.classes,
    ...(Number.isInteger(extra.together) && extra.together > 0 && /체육|운동|스포츠/.test(x.name) ? { together: extra.together } : {}),
  }));
  const cca = s.ccaTotals[sem];
  const required = fixed.reduce((sum, x) => sum + x.periods, 0);
  const budget = weekly - cca - required;
  const info = { sem, classes, cca, required, budget, names: groups.map((g) => g.name), ...(extra.swap === false ? { swap: false } : {}) };
  if (!groups.length) return { ...info, message: '이 학기에 배정된 선택 그룹이 없어요.' };
  if (enforceBase && !classes) return { ...info, message: '기준반 규칙을 확인하려면 선택 그룹에서 학급 수를 입력해 주세요.' };
  const { links, size, note } = planEnrollment.connect(doc, s, sem, groups);
  const shared = mobile.recommend(groups, fixed, links, info, weekly, enforceBase, doc.student);
  if (shared) {
    if (note) shared.notes.push(note);
    const first = shared.update && mobile.view.partner(doc, shared.update.mobile);
    // 다른 학기 음악·미술도 학생별(2+2)이어야 반드시 바꿔 들을 수 있다
    const other = sem ^ 1, cross = (k) => s.school.filter((x) => x.sems[k] > 0 && x.note.includes('교차')).map((x) => mobile.norm(x.name)).sort().join();
    // 화면의 '음악·미술 두 학기 반드시 바꿔 듣기' 칸: 두 학기 모두 교차 예술이 있을 때만, 과목명이 같으면 잠금
    shared.arts = { shown: !!cross(other) && !!cross(sem), locked: cross(other) === cross(sem) };
    if (shared.update && cross(other) && !doc.block_group.some((g) => g.mobile?.sem === other) && (cross(other) === cross(sem) || extra.swap !== false))
      shared.notes.push((other % 2 + 1) + '학기 음악·미술도 통합 이동반(2+2)으로 적용해야 학생마다 반드시 바꿔 들어요.');
    if (first && mobile.view.pairing(first, shared.update.mobile).guessed) shared.notes.push('두 학기 음악·미술 과목을 이름으로 짝지을 수 없어 과목 순서대로 바꿔 듣게 했어요. 과목명에 음악·미술을 넣으면 정확히 맞춰요.');
    if (!annual && !extra.quick && links && shared.update && !shared.blocked) {
      shared.trial = planEnrollment.previewMobile(doc, shared.update);
      if (shared.trial.note) shared.notes.push(shared.trial.note);
      if (shared.trial.missingCaps) shared.notes.push('정원이 없는 ' + shared.trial.missingCaps + '개 분반은 인원 제한 없이 시험했어요.');
    }
    if (!annual && extra.options && links && shared.update && mobile.twoPlusTwo(shared.update.mobile))
      return require('./lib/plan-options').options(doc, shared, { groups, fixed, links, info, weekly, enforceBase, quick: extra.quick });
    return shared;
  }
  if (budget < 0) return { ...info, message: '창체와 학교 지정 수업만으로 주 교시를 초과해요.' };
  const inputs = links ? groups.map((g, i) => ({ ...g, actual: links[i].actual })) : groups;
  const r = blockplan.recommend(inputs, { budget, fixed, baseClasses: enforceBase ? classes : null });
  if (r.error) return { ...info, message: r.error };
  if (note) r.notes.push(note);
  if (links) info.students = size;
  if ([...fixed, ...groups.flatMap((g) => g.subjects)].some((x) => !x.classes || x.teachers == null))
    r.notes.push('교사 수나 개설반수가 비어 있는 과목은 교사 여유 계산에서 뺐어요.');
  const rejected = r.results.flatMap((result, i) => {
    const restored = new Set(result.restricted.map((x) => x.label));
    return result.rejected.filter((x) => !restored.has(x.label)).map((x) => ({
      name: groups[i].name, label: x.label, reason: x.reasons.join(' · '),
    }));
  });
  rejected.push(...r.fixedRejected);
  if (!r.picks.length && groups.length > 1 && r.results.every((x) => x.ok.length || x.restricted.length)) {
    const min = r.results.reduce((sum, x) => sum + Math.min(...[...x.ok, ...x.restricted].map((a) => a.total)), 0);
    if (min > budget) r.notes.push(`모든 그룹에 최소 ${min}교시가 필요해 ${min - budget}교시가 부족해요.`);
  }
  return { ...info, picks: r.picks, notes: r.notes, missing: r.missing, rejected, links };
}

handle('curriculum:annual', (event,file,opts={})=>{
  try{
    const doc=w.readDoc(file),first=(Number(doc.work.grade)-1)*2;
    const annual=require('./lib/annual'),tf=require('./lib/timetable-file');
    const dir=path.dirname(file),counts=schoolInfo.readSchool(schoolPath())?.classes??[];
    const weekly=opts.weekly;
    if(!Number.isInteger(weekly)||weekly<1||weekly>50)return {error:'주당 교시를 확인해 주세요.'};
    const updates=[];
    for(const sem of [first,first+1]){
      const r=semesterPlans(doc,file,sem,weekly,!!opts.base,true);
      const prefix=(sem%2+1)+'학기 · ';
      if(!r.update||!r.links||r.blocked)return {error:prefix+(r.message||r.notes?.find(x=>x.includes('연결')||x.includes('신청 결과'))||
        (r.blocked?'신청 개수를 확인할 학생이 '+r.blocked+'명 있어요.':'음악·미술 교차가 포함된 통합 이동반 편제와 수강신청을 확인해 주세요.'))};
      updates.push(r.update);
    }
    const year=tf.openYear(dir,doc.work.school_year);
    const {doc:trial,summary}=annual.optimize(doc,updates);
    const checks=annual.teacherChecks(dir,year,counts,trial);
    const inputs=[1,2].map(t=>tf.inputKey(tf.buildInput(dir,year,t,counts,trial)));
    const token=require('node:crypto').createHash('sha256').update(JSON.stringify([doc,updates,weekly,opts.base,inputs,year.terms[1].locks,year.terms[2].locks,trial.assignment])).digest('hex');
    if(!opts.apply)return {summary,checks,token};
    w.assertEditable(doc);
    if(opts.token!==token)return {error:'원본 또는 교사 조건이 바뀌었어요. 연간 계산을 다시 실행해 주세요.'};
    if(!summary.ready||checks.some(c=>c.blocked))return {error:'두 학기의 미배정 또는 시간표 충돌을 먼저 확인해 주세요.'};
    if(doc.section.length||doc.block_group.length){
      const versions=require('./lib/plan-versions');
      const state=versions(file,{mode:'mobile'},counts);
      versions(file,{mode:'mobile',action:'save',token:state.token,name:'연간 적용 전 '+new Date().toISOString()},counts);
      trial.planVersions=w.readDoc(file).planVersions;
    }
    w.writeDoc(file,trial);
    return {ok:true};
  }catch(e){return {error:e.code?fileMessage(e):e.message}}
});

handle('curriculum:plans', (event, file, sem, weekly, base, extra) => {
  const doc = w.readDoc(file);
  const { links, update, ...view } = semesterPlans(doc, file, sem, weekly, base, false, null, extra);
  const week = require('./lib/week');
  const fixed = doc.weekFixed?.[view.sem];
  view.weekFixed = week.validFixed(fixed) ? fixed : {};
  if (Number.isInteger(view.sem)) {
    const cur = curriculum.readCurriculum(curriculum.curriculumPath(file,doc.work));
    const summary = curriculum.curriculumSummary(cur);
    const groups = summary.groups.filter(g=>g.sem===view.sem);
    view.weekSubjects = [...summary.school.filter(x=>x.sems[view.sem]>0), ...groups.flatMap(g=>g.subjects)]
      .map(({id,name,teachers})=>({id,name,teachers:teachers??null}))
      .sort((a,b)=>Number(/음악|미술|체육/.test(b.name))-Number(/음악|미술|체육/.test(a.name)));
    for (const plan of view.picks ?? []) {
      plan.week = view.options ? plan.trial?.lessons ? plan.trial : week.preview(doc,groups,plan,links,plan.update) : view.trial || week.preview(doc,groups,plan,links,update);
      delete plan.update;
    }
  }
  return view;
});

// S56 학기 집중이수: 두 학기에 나눠 듣는 학교 지정 과목을 한 학기로 몰면 두 학기 A안이 어떻게 바뀌는지
handle('curriculum:intensive', (event, file, sem, weekly, base) => {
  const doc = w.readDoc(file);
  const cur = curriculum.readCurriculum(curriculum.curriculumPath(file, doc.work));
  if (!cur) return { empty: true };
  if (!Number.isInteger(sem) || sem < 0 || sem > 5 || !Number.isSafeInteger(weekly) || weekly < 1) return { error: '학기와 주 교시를 확인해 주세요.' };
  const first = sem - (sem % 2);
  const names = [first, first + 1].map((x) => `${Math.floor(x / 2) + 1}학년 ${(x % 2) + 1}학기`);
  return { first, names, ...intensive.compare(cur, first, (c, x) => semesterPlans(doc, file, x, weekly, !!base, true, c), names) };
});

handle('curriculum:intensive-apply', async (event, file, id, to) => {
  const doc = w.readDoc(file);
  const path_ = curriculum.curriculumPath(file, doc.work);
  const cur = curriculum.readCurriculum(path_);
  const s = cur?.subjects.find((x) => x.id === id);
  if (!Number.isInteger(to) || to < 0 || to > 5 || !s || !intensive.spread(cur, to - (to % 2)).includes(s)) return { error: '그 과목을 찾지 못했어요. 화면을 다시 열어 주세요.' };
  const first = to - (to % 2);
  const name = (x) => `${Math.floor(x / 2) + 1}학년 ${(x % 2) + 1}학기`;
  const answer = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
    type: 'question', buttons: ['편제표에 반영', '취소'], defaultId: 0, cancelId: 1,
    message: `${s.name}을 ${name(to)}에 몰아 들을까요?`,
    detail: `편제표에서 ${name(first)} ${s.sems[first]}학점 · ${name(first + 1)} ${s.sems[first + 1]}학점을 ${name(to)} ${s.sems[first] + s.sems[first + 1]}학점으로 바꿔요. 과목표에서 언제든 다시 나눌 수 있어요.`,
  });
  if (answer.response !== 0) return { canceled: true };
  curriculum.writeCurriculum(path_, intensive.move(cur, id, to));
  return { ok: true };
});

handle('curriculum:week-teachers', (_,file,changes) => {
  const doc=w.readDoc(file);
  w.assertEditable(doc);
  const target=curriculum.curriculumPath(file,doc.work);
  const cur=curriculum.readCurriculum(target);
  for (const {id,name,before,value} of changes) {
    const s=cur?.subjects.find(x=>x.id===id && x.name===name);
    if (!s || (s.teachers??null)!==before) return {error:'편제표가 바뀌었어요. 타임 추천 화면을 다시 열어 주세요.'};
    if (value!==null && (!Number.isInteger(value)||value<0||value>50)) return {error:'교사 수는 0~50 사이의 정수로 입력해 주세요.'};
    s.teachers=value;
  }
  curriculum.writeCurriculum(target,cur);
  return {ok:true};
});

handle('curriculum:week-fixed', (event,file,sem,fixed) => {
  const doc=w.readDoc(file);
  w.assertEditable(doc);
  if (!Number.isInteger(sem)||sem<0||sem>5||!require('./lib/week').validFixed(fixed))
    return { error:'학기와 고정 시간을 확인해 주세요.' };
  (doc.weekFixed ??= {})[sem]=fixed;
  w.writeDoc(file,doc);
  return {ok:true};
});

handle('curriculum:release-plan', async (event, file, sem) => {
  const doc = w.readDoc(file);
  w.assertEditable(doc);
  const bg = doc.block_group.find((g) => g.mobile?.sem === sem);
  if (!bg?.mobile) return { error: '통합 이동반을 찾을 수 없어요.' };
  const answer = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
    type: 'warning', buttons: ['통합 해제', '취소'], defaultId: 1, cancelId: 1,
    message: bg.group + '을 해제할까요?',
    detail: '이 학기 학교 지정 이동반과 통합 배치·배정을 지워요. 원래 선택 묶음과 선택 과목 분반 수는 유지해요.',
  });
  if (answer.response !== 0) return { canceled: true };
  if (JSON.stringify(w.readDoc(file)) !== JSON.stringify(doc)) return { error: '작업이 바뀌었어요. 다시 열어 주세요.' };
  mobile.release(doc, bg);
  w.writeDoc(file, doc);
  return { ok: true };
});

handle('curriculum:apply-plan', async (event, file, sem, weekly, base, rank, labels, extra = {}) => {
  const doc = w.readDoc(file);
  w.assertEditable(doc);
  // S57 여러 안 비교는 시험 배정 없이 다시 계산하므로 순위 대신 구성(label)으로 찾는다
  const result = semesterPlans(doc, file, sem, weekly, base, false, null, extra.options ? { ...extra, quick: true } : {});
  const plan = result.picks?.find((p) => result.options ? JSON.stringify(p.groups.map((g) => g.label)) === JSON.stringify(labels) : p.rank === rank);
  if (!result.links || !plan || plan.students || JSON.stringify(plan.groups.map((g) => g.label)) !== JSON.stringify(labels))
    return { error: '신청이나 추천 결과가 달라졌어요. 다시 계산한 뒤 골라 주세요.' };
  const existing = doc.block_group.find((g) => g.mobile?.sem === sem);
  const chosen = result.options ? plan.update : result.update;
  if (existing && !chosen) return { error: '이미 통합 이동반을 적용한 학기예요. 먼저 분반 화면에서 통합을 해제해 주세요.' };
  if (existing && JSON.stringify(existing.mobile) === JSON.stringify(chosen.mobile)) return { ok: true };
  const updates = chosen ? [chosen] : planEnrollment.changes(doc, result.links, plan);
  if (!updates.length) return { ok: true };
  const ids = new Set(mobile.view(doc).subject.filter((s) => updates.some((g) => g.group === s.group || g.mobile?.sources.includes(s.group))).map((s) => s.id));
  if (doc.section.some((x) => ids.has(x.subject_id) && x.block != null) || doc.assignment.some((a) => ids.has(a.subject_id))) {
    const answer = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
      type: 'warning', buttons: ['적용하고 다시 편성', '취소'], defaultId: 1, cancelId: 1,
      message: '기존 시간 묶음 배치와 학생 배정을 초기화할까요?',
      detail: `${updates.map((g) => g.group).join(', ')}의 수동 배치와 배정도 초기화해요. 다른 묶음과 분반 수, 정원은 유지해요.`,
    });
    if (answer.response !== 0) return { canceled: true };
    if (JSON.stringify(w.readDoc(file)) !== JSON.stringify(doc)) return { error: '작업이 바뀌었어요. 추천 화면을 다시 열어 주세요.' };
  }
  planEnrollment.apply(doc, updates);
  w.writeDoc(file, doc);
  return { ok: true };
});

handle('curriculum:get', (event, workFile) => {
  const doc = w.readDoc(workFile);
  const file = curriculum.curriculumPath(workFile, doc.work);
  const cur = curriculum.readCurriculum(file);
  return { entryYear: curriculum.entryYearOf(doc.work), file, summary: cur ? curriculum.curriculumSummary(cur) : null, check: cur ? curriculum.checkCurriculum(cur) : null, options: curriculum.OPTIONS };
});

// S27 한 학년도의 1~3학년 편제표 (같은 폴더의 입학년도별 편제표)
handle('curriculum:year', (event, workFile, year) => {
  const doc = w.readDoc(workFile);
  const schoolYear = Number(year) || doc.work.school_year; // 학년도 보기에서 다른 학년도를 고를 수 있다
  return { schoolYear, workYear: doc.work.school_year, grades: curriculum.yearView(path.dirname(workFile), schoolYear) };
});
// 학년도 보기 엑셀·PDF 저장 (피그마 635:24967)
handle('curriculum:year-save', async (event, workFile, year, kind) => {
  const doc = w.readDoc(workFile);
  const schoolYear = Number(year) || doc.work.school_year;
  const y = { schoolYear, grades: curriculum.yearView(path.dirname(workFile), schoolYear) };
  if (!y.grades.some((g) => g.found)) return { error: '저장할 편제표가 없어요.' };
  const ext = kind === 'pdf' ? 'pdf' : 'xlsx';
  const pick = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), { title: '학년도 편제표 저장',
    defaultPath: path.join(path.dirname(workFile), `${schoolYear}학년도 편제표.${ext}`), filters: [ext === 'pdf' ? { name: 'PDF', extensions: ['pdf'] } : { name: '엑셀', extensions: ['xlsx'] }] });
  if (pick.canceled || !pick.filePath) return { canceled: true };
  const out = require('./lib/curriculum-year-file');
  try {
    if (ext === 'pdf') fs.writeFileSync(pick.filePath, await out.pdf(y, schoolInfo.readSchool(schoolPath())?.name));
    else await out.xlsx(y).xlsx.writeFile(pick.filePath);
  } catch (e) { return { error: fileMessage(e, ext === 'pdf' ? undefined : 'excel') }; }
  return { ok: true, file: path.basename(pick.filePath) };
});

// S21 편제표 시작: 빈 표 / 다른 학년(같은 폴더의 앞뒤 입학년도, 가까운 해부터) 편제표 복사
handle('curriculum:start', (event, workFile, how, opts) => {
  const doc = w.readDoc(workFile);
  const file = curriculum.curriculumPath(workFile, doc.work);
  const entryYear = curriculum.entryYearOf(doc.work);
  if (how === 'replace') {
    if (!opts?.stamp || fileStamp(file) !== opts.stamp || Number(opts.target) !== entryYear)
      return { error: '현재 편제표가 바뀌었어요. 다시 확인해 주세요.' };
    const source = curriculum.listPreviousCurricula(path.dirname(workFile), entryYear, true)
      .find(x => x.year === opts.year && x.subjects && x.changed === opts.changed);
    if (!source) return { error: '가져올 편제표가 없거나 변경됐어요. 다시 골라 주세요.' };
    const copy = curriculum.copyCurriculum(curriculum.readCurriculum(source.file), entryYear, opts);
    const backup = file.replace(/\.gyojeom$/, ' (불러오기 전 ' + Date.now() + ').gyojeom');
    fs.copyFileSync(file, backup, fs.constants.COPYFILE_EXCL);
    curriculum.writeCurriculum(file, copy);
    return { ok: true, from: source.year, backup };
  }
  if (fs.existsSync(file)) return { error: '이미 편제표가 있어요. 과목표에서 고쳐 주세요.' };
  if (how === 'empty') { curriculum.writeCurriculum(file, curriculum.emptyCurriculum(entryYear)); return { ok: true }; }
  // 다른 학년 편제표 고르기 창(피그마 161:16719 · 370:19680)에서 고른 해와 함께 가져올 것. 고르지 않으면 가장 가까운 해를 모두. 뒤 해도 고를 수 있다
  const list = curriculum.listPreviousCurricula(path.dirname(workFile), entryYear, true).filter((x) => x.subjects);
  const prev = opts?.year ? list.find((x) => x.year === Number(opts.year)) : list[0];
  if (!prev) return { error: `작업 파일과 같은 폴더에 과목이 있는 다른 입학년도 편제표가 없어요. 나이스 파일이나 빈 표로 시작해 주세요.` };
  curriculum.writeCurriculum(file, curriculum.copyCurriculum(curriculum.readCurriculum(prev.file), entryYear, opts ?? {}));
  return { ok: true, from: prev.year };
});
handle('curriculum:previous', (event, workFile, includeLater = false) => {
  const doc = w.readDoc(workFile);
  const rows = curriculum.listPreviousCurricula(path.dirname(workFile), curriculum.entryYearOf(doc.work), true)
    .filter(x => x.subjects).map(({ year, subjects, changed }) => ({ year, subjects, changed })); // 앞뒤 해 모두, 가까운 해부터
  if (!includeLater) return rows;
  rows.sort((x, y) => y.year - x.year); // 있는 편제표 바꾸기(불러오기)는 예전처럼 최근 해부터
  return { rows, stamp: fileStamp(curriculum.curriculumPath(workFile, doc.work)) };
});

// 편제표를 읽어 fn(cur)로 고치고(오류 목록을 돌려줌) 오류가 없으면 저장한다
function editCurriculum(workFile, fn) {
  const file = curriculum.curriculumPath(workFile, w.readDoc(workFile).work);
  const cur = curriculum.readCurriculum(file);
  if (!cur) return { errors: ['먼저 편제표를 시작해 주세요.'] };
  const errors = fn(cur);
  if (errors.length) return { errors };
  curriculum.writeCurriculum(file, cur);
  return { ok: true };
}
// 나이스 파일을 읽은 뒤 학점이 애매한 과목 고르기 (피그마 136:2103)
handle('curriculum:resolve', (event, workFile, picks) => editCurriculum(workFile, (cur) => curriculum.resolveAmbiguous(cur, picks ?? [])));
// 과목표 아래 창체 칸에서 학기 합 고치기 (피그마 159:9239)
handle('curriculum:cca-total', (event, workFile, sem, value) => editCurriculum(workFile, (cur) => curriculum.setCcaTotal(cur, sem, value)));
// 과목 기준표 (피그마 136:4228)
handle('curriculum:rules', (event, workFile) => {
  const doc = w.readDoc(workFile);
  const cur = curriculum.readCurriculum(curriculum.curriculumPath(workFile, doc.work));
  return { entryYear: curriculum.entryYearOf(doc.work), rows: cur ? curriculum.ruleRows(cur) : null, standards: cur ? curriculum.standardsOf(cur) : null, areas: curriculum.areasOf(), major: (({ title, min } = {}) => (min ? { title, min } : null))(curriculum.KIND_RULES[curriculum.standardsOf({}).kind].major) };
});
handle('curriculum:rule', (event, workFile, input) => editCurriculum(workFile, (cur) => curriculum.setRule(cur, input ?? {})));
handle('curriculum:rules-reset', async (event, workFile) => {
  const answer = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
    type: 'warning', buttons: ['되돌리기', '취소'], defaultId: 1, cancelId: 1,
    message: '과목 기준표를 처음 값으로 되돌릴까요?',
    detail: '기준 학점·필수 이수 학점과 과목마다 넣은 기준·최소·최대 학점이 2022 개정 총론 기본값으로 돌아가요. 담당교과는 그대로 둬요.',
  });
  if (answer.response !== 0) return { canceled: true };
  return editCurriculum(workFile, (cur) => { curriculum.resetRules(cur); return []; });
});
// 점검 탭을 열면 점검표를 만든 것으로 본다 (교육청 제출 파일 잠김 풀림). 내용이 그대로면 다시 쓰지 않는다
handle('curriculum:checked', (event, workFile) => {
  const file = curriculum.curriculumPath(workFile, w.readDoc(workFile).work);
  const cur = curriculum.readCurriculum(file);
  if (cur && curriculum.markChecked(cur)) curriculum.writeCurriculum(file, cur);
  return { ok: true };
});
// 시수취합용 파일 미리보기 (피그마 161:9006): 저장할 엑셀과 같은 줄
handle('curriculum:hours-preview', (event, workFile) => {
  const cur = curriculum.readCurriculum(curriculum.curriculumPath(workFile, w.readDoc(workFile).work));
  return cur ? { entryYear: cur.entry_year, rows: require('./lib/curriculum-export').hoursRows(cur) } : { error: '먼저 편제표를 시작해 주세요.' };
});

// S21 과목 더하기·고치기
handle('curriculum:save-subject', (event, workFile, input) => {
  const doc = w.readDoc(workFile);
  const file = curriculum.curriculumPath(workFile, doc.work);
  const cur = curriculum.readCurriculum(file);
  if (!cur) return { errors: ['먼저 편제표를 시작해 주세요.'] };
  const errors = curriculum.validateSubject(cur, input);
  if (errors.length) return { errors };
  curriculum.writeCurriculum(file, curriculum.upsertSubject(cur, input));
  return { ok: true };
});

// S21 과목 지우기 (되돌릴 수 없으니 먼저 묻는다)
handle('curriculum:remove-subject', async (event, workFile, id) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const doc = w.readDoc(workFile);
  const file = curriculum.curriculumPath(workFile, doc.work);
  const cur = curriculum.readCurriculum(file);
  const subject = cur?.subjects.find((s) => s.id === id);
  if (!subject) return { error: '그 과목을 찾지 못했어요.' };
  const answer = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['지우기', '취소'], defaultId: 1, cancelId: 1,
    message: `"${subject.name}"을(를) 편제표에서 지울까요?`,
  });
  if (answer.response !== 0) return { canceled: true };
  curriculum.writeCurriculum(file, curriculum.removeSubject(cur, id));
  return { ok: true };
});

// 편제표 초기화 (사용자 2026-12-29): 먼저 묻고, 지금 파일은 같은 폴더에 '초기화 전' 이름으로 옮겨 둔다 (되살릴 수 있게)
handle('curriculum:reset', async (event, workFile) => {
  const doc = w.readDoc(workFile);
  const file = curriculum.curriculumPath(workFile, doc.work);
  const cur = curriculum.readCurriculum(file);
  if (!cur) return { error: '초기화할 편제표가 없어요.' };
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '');
  const backup = file.replace(/\.gyojeom$/, ` (초기화 전 ${stamp}).gyojeom`);
  const answer = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
    type: 'warning', buttons: ['초기화', '취소'], defaultId: 1, cancelId: 1,
    message: '편제표를 초기화할까요?',
    detail: `과목 ${cur.subjects.length}개와 선택 그룹 ${cur.groups.length}개, 창체 시수를 모두 지우고 처음부터 시작해요.
지금 편제표는 같은 폴더에 남겨 둬요: ${path.basename(backup)}`,
  });
  if (answer.response !== 0) return { canceled: true };
  fs.renameSync(file, backup);
  return { ok: true, backup };
});

// S22 선택 그룹 설정: 학급수, 그룹(이름·학기·택 n·학점), 과목별 개설반수·담당교과
handle('curriculum:save-groups', (event, workFile, input) => {
  const doc = w.readDoc(workFile);
  const file = curriculum.curriculumPath(workFile, doc.work);
  const cur = curriculum.readCurriculum(file);
  if (!cur) return { errors: ['먼저 편제표를 시작해 주세요.'] };
  const errors = curriculum.validateGroups(cur, input);
  if (errors.length) return { errors };
  curriculum.writeCurriculum(file, curriculum.applyGroups(cur, input));
  return { ok: true };
});

// S23 학점 기준: 총·교과·창체·국수영 상한, 교과(군)별 필수 이수 학점, 창체 학기별 시수, 과목별 기준·최소·최대 학점
handle('curriculum:save-standards', (event, workFile, input) => {
  const doc = w.readDoc(workFile);
  const file = curriculum.curriculumPath(workFile, doc.work);
  const cur = curriculum.readCurriculum(file);
  if (!cur) return { errors: ['먼저 편제표를 시작해 주세요.'] };
  const errors = curriculum.validateStandards(cur, input);
  if (errors.length) return { errors };
  curriculum.writeCurriculum(file, curriculum.applyStandards(cur, input));
  return { ok: true };
});

// 단건·일괄 저장 모두 같은 편제표 스냅샷과 출력 서식을 사용한다.
async function saveCurriculumFiles(event, workFile, kinds) {
  const win = BrowserWindow.fromWebContents(event.sender);
  const doc = w.readDoc(workFile);
  const file = curriculum.curriculumPath(workFile, doc.work);
  const cur = curriculum.readCurriculum(file);
  if (!cur) return { error: '먼저 편제표를 시작해 주세요.' };
  const submit = [kinds].flat().includes('submit');
  if (submit && !curriculum.submitState(cur).checked) return { error: '교육청 제출 파일(검토용)은 점검한 뒤에 저장할 수 있어요. 편제표의 점검 탭을 먼저 열어 주세요.' };
  const res = await curriculumSave.save(cur, kinds, schoolInfo.readSchool(schoolPath())?.name, win, dialog);
  if (submit && res.ok) { // 저장 완료 상태 (피그마 161:16280)
    const now = curriculum.readCurriculum(file);
    curriculum.markSubmitted(now, res.files.find((f) => f.endsWith('_검토용.xlsx')));
    curriculum.writeCurriculum(file, now);
  }
  return res;
}
handle('curriculum:pdf', (event, file, kind) => saveCurriculumFiles(event, file, kind + '-pdf'));
handle('curriculum:export', saveCurriculumFiles);
handle('curriculum:intake-preview', (_, workFile) => {
  const cur = curriculum.readCurriculum(curriculum.curriculumPath(workFile, w.readDoc(workFile).work));
  if (!cur) return { error: '먼저 편제표를 시작해 주세요.' };
  try { return { rows: require('./lib/curriculum-intake').preview(cur) }; }
  catch (e) { if (e instanceof enroll.ParseError) return { error: e.message }; throw e; }
});

// 학점 선택 중인 인쇄용 편성표는 창별로 한 건만 보관한다. 저장 경로는 화면에서 받지 않는다.
const reportImports = new WeakMap();
const curriculumStamp = file => fs.existsSync(file) ? fileStamp(file) : null;
handle('curriculum:import-credits', (event, id, picks) => {
  const pending = reportImports.get(event.sender);
  if (!pending || pending.id !== id) return { error: '편성표 파일을 다시 골라 주세요.' };
  reportImports.delete(event.sender);
  if (!picks) return { canceled: true };
  if (curriculumStamp(pending.file) !== pending.stamp)
    return { error: '학점을 고르는 동안 편제표가 바뀌었어요. 다시 확인하고 파일을 골라 주세요.' };
  try {
    const cur = require('./lib/curriculum-report').applyCredits(pending.cur, picks);
    curriculum.writeCurriculum(pending.file, cur);
    return { ok: true };
  } catch (e) {
    if (e instanceof enroll.ParseError) return { error: e.message };
    throw e;
  }
});

handle('curriculum:import', async (event, workFile) => {
  reportImports.delete(event.sender);
  const win = BrowserWindow.fromWebContents(event.sender);
  const doc = w.readDoc(workFile);
  const file = curriculum.curriculumPath(workFile, doc.work);
  const pick = await dialog.showOpenDialog(win, {
    title: '나이스 또는 교육과정 편제 점검시스템에서 내려받은 입학생 3개년 편제표 고르기',
    properties: ['openFile'],
    filters: [{ name: '편제표 (엑셀·PDF)', extensions: ['xlsx', 'pdf'] }],
  });
  if (pick.canceled || !pick.filePaths[0]) return { canceled: true };
  const stamp = curriculumStamp(file);
  if (fs.existsSync(file)) {
    const answer = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['새로 읽기', '취소'], defaultId: 1, cancelId: 1,
      message: '이미 만든 편제표가 있어요. 이 파일로 새로 읽을까요?',
      detail: '지금 편제표는 이 파일 내용으로 바뀌어요.',
    });
    if (answer.response !== 0) return { canceled: true };
  }
  try {
    const parsed = await curriculum.readCurriculumFile(pick.filePaths[0]);
    const cur = curriculum.newCurriculum(curriculum.entryYearOf(doc.work), parsed, path.basename(pick.filePaths[0]));
    if (parsed.creditChoices) {
      const id = require('node:crypto').randomUUID();
      reportImports.set(event.sender, { id, file, cur, stamp });
      return { id, creditChoices: parsed.creditChoices };
    }
    cur.ask = cur.subjects.filter((x) => curriculum.ambiguousOptions(x)).map((x) => x.id); // 학점이 애매한 과목만 묻는다 (136:2103)
    curriculum.writeCurriculum(file, cur);
    return { ok: true };
  } catch (e) {
    // 읽기 실패: 파일 이름·크기와 어느 단계에서 막혔는지 (161:16500)
    if (e instanceof enroll.ParseError) return { error: e.message, steps: e.steps, name: path.basename(pick.filePaths[0]), size: fs.statSync(pick.filePaths[0]).size };
    throw e;
  }
});

const characterColors = Object.keys(require('./src/brand/characters').colors);
ipcMain.on('character:color', (event, color) => {
  if (!characterColors.includes(color)) return;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) win.setIcon(path.join(__dirname, 'src', 'brand', 'icons', color + '.png'));
});

function createWindow() {
  try { syncSchoolKind(); } catch { /* 학교 정보가 아직 없거나 읽을 수 없으면 일반고 기준 */ }
  const win = new BrowserWindow({
    width: 1000,
    height: 720,
    title: 'Gyojeom',
    icon: path.join(__dirname, 'src', 'brand', 'favicon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  require('./lib/update-controller').attach(app,win,dialog,require('electron').net,ipcMain);
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

// 이동반 작업표 새 창 (피그마 514:22653). 하나만 띄우고, 다시 누르면 그 창을 지금 학기 자료로 다시 연다.
// 교점 창의 자식 창이라 교점 창 뒤로 숨지 않고, 다른 모니터로 옮길 수 있다
let gridWin;
handle('grid:open', (event, file, term) => {
  const owner = BrowserWindow.fromWebContents(event.sender);
  if (!owner) return { error: '교점 창을 찾지 못했어요.' };
  if (!gridWin || gridWin.isDestroyed()) {
    gridWin = new BrowserWindow({
      width: 1400, height: 860, minWidth: 900, minHeight: 560, parent: owner, title: '이동반 작업표',
      icon: path.join(__dirname, 'src', 'brand', 'favicon.ico'),
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
  }
  gridWin.loadFile(path.join(__dirname, 'src', 'grid.html'), { query: { file: String(file), term: String(term) } });
  gridWin.show();
  gridWin.focus();
  return { ok: true };
});
// 작업표 창에서 한 일(학생 옮김 · 미배정 해결 · 그룹 설정)을 교점 창에 알린다
ipcMain.on('grid:event', (event, message) => {
  const owner = BrowserWindow.fromWebContents(event.sender)?.getParentWindow();
  if (owner && !owner.isDestroyed()) owner.webContents.send('grid:event', message);
});

// 진급반과 고사 자료는 작업 파일에서만 처리한다.
handle('school:task', (event, ...args) =>
  require('./lib/school')(dialog, BrowserWindow.fromWebContents(event.sender), ...args));
ipcMain.on('school:stop', () => require('./lib/school').stop()); // 성적 읽는 중 [멈추기]
// 시간표는 학년도 시간표 파일과 같은 폴더의 학년 자료로 처리한다 (decisions 34).
handle('work:plan-versions', (event,file,request) => {
  try { return require('./lib/plan-versions')(file,request,schoolInfo.readSchool(schoolPath())?.classes??[]); }
  catch(e) { return {error:e.message}; }
});
handle('timetable:task', (event, ...args) => require('./lib/timetable-task')({ dialog, win: BrowserWindow.fromWebContents(event.sender), classCounts: schoolInfo.readSchool(schoolPath())?.classes ?? [] }, ...args));
handle('timetable:extra', (event, ...args) => require('./lib/timetable-extra')({ dialog, win: BrowserWindow.fromWebContents(event.sender), classCounts: schoolInfo.readSchool(schoolPath())?.classes ?? [] }, ...args));
handle('timetable:pdf', (event, opts) => require('./lib/timetable-print')(dialog, BrowserWindow.fromWebContents(event.sender), event.sender, opts));
// AI 연결 (decisions 29): 구독 프로그램의 로그인 상태만 보고, 쓸지 말지는 이 PC의 ai.json에 둔다
let aiLink;
const ai = () => (aiLink ??= require('./lib/ai').createAi({ file: path.join(app.getPath('userData'), 'ai.json') }));
handle('ai:status', async () => ({ online: require('electron').net.isOnline(), ...(await ai().status()) }));
handle('ai:set', (event, key, input) => { ai().set(key, input); return { ok: true }; });
handle('ai:login', (event, key) => ai().login(key));
handle('ai:cancel', () => ai().cancel());
// PDF는 방금 고른 그 파일만 붙일 수 있다 (화면이 다른 경로를 넘길 수 없게)
let pickedPdf = null;
handle('ai:ask', (event, text, opts) => ai().ask(String(text), opts?.pdf && pickedPdf ? { attach: pickedPdf } : {}));
handle('ai:ping', (event, key) => ai().ping(key));
handle('ai:usage', () => ai().usage());
handle('ai:refresh', (_,key) => ai().refresh(key));
// 다른 양식 편제표 읽기: 파일 고르기 → 보낼 글 → (화면이 AI에 보냄) → 초안 → 과목표에 저장. 초안은 저장 전까지 여기에만 둔다
const drafts = new Map();
handle('curriculum:ai-file', async (event) => {
  const pick = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), { title: '예전 양식 편제표 고르기', properties: ['openFile'], filters: [{ name: '편제표 (엑셀·PDF)', extensions: ['xlsx', 'xls', 'pdf'] }] });
  if (pick.canceled || !pick.filePaths[0]) return { canceled: true };
  const cd = require('./lib/curriculum-draft');
  const src = pick.filePaths[0];
  const name = path.basename(src);
  if (/\.pdf$/i.test(src)) { pickedPdf = src; return { name, pdf: true, size: fs.statSync(src).size }; }
  if (!/\.xls$/i.test(src)) return { name, text: await cd.workbookText(src) };
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'gyojeom-xls-'));
  try { return { name, text: await cd.workbookText(await cd.xlsToXlsx(src, path.join(dir, 'converted.xlsx'))) }; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
handle('curriculum:ai-prompt', (event, workFile) => require('./lib/curriculum-draft').PROMPT(curriculum.entryYearOf(w.readDoc(workFile).work)));
handle('curriculum:ai-draft', (event, workFile, answer, name) => {
  const result = require('./lib/curriculum-draft').draftFromAi(answer, curriculum.entryYearOf(w.readDoc(workFile).work), String(name));
  const old = readCurriculumSafe(workFile, w.readDoc(workFile)); // 지금 편제표의 학급수는 그대로 이어 쓴다 (과목표와 같은 위 칸)
  if (old?.classes != null) result.draft.classes = old.classes;
  drafts.set(workFile, result.draft);
  return { summary: curriculum.curriculumSummary(result.draft), unsure: result.unsure, skipped: result.skipped };
});
handle('curriculum:ai-discard', (event, workFile) => { drafts.delete(workFile); return { ok: true }; });
handle('curriculum:ai-save', async (event, workFile) => {
  const draft = drafts.get(workFile);
  if (!draft) return { error: '저장할 초안이 없어요. 다시 읽어 주세요.' };
  const file = curriculum.curriculumPath(workFile, w.readDoc(workFile).work);
  if (fs.existsSync(file)) {
    const answer = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
      type: 'warning', buttons: ['바꾸기', '취소'], defaultId: 1, cancelId: 1,
      message: '이미 만든 편제표가 있어요. AI가 읽은 편제표로 바꿀까요?', detail: '지금 편제표는 이 내용으로 바뀌어요.',
    });
    if (answer.response !== 0) return { canceled: true };
  }
  curriculum.writeCurriculum(file, draft);
  drafts.delete(workFile);
  return { ok: true };
});
handle('ai:install', (event, key) => { const url = ai().installUrl(key); if (url) shell.openExternal(url); });
handle('app:version', () => app.getVersion());
// The renderer cannot supply an arbitrary URL or protocol.
// 문의 화면(src/contact.mjs)의 링크. 화면은 이름만 넘기고 주소는 여기서 정한다
const LINKS = { form: 'https://docs.google.com/forms/d/e/1FAIpQLScH_TP1eU_88KiOni9Dflwqw4pJFrjmmYsRWKDsQxCA4uhtww/viewform', unavi: 'https://jinhak-gwe.vercel.app/', labstock: 'https://lab-stock-app.vercel.app/' };
handle('app:openLink', async (event, name) => {
  if (!Object.hasOwn(LINKS, name)) return { error: '열 수 없는 주소예요.' };
  await shell.openExternal(LINKS[name]);
  return { ok: true };
});
handle('app:openDetails', async () => {
  await shell.openExternal('https://gyojeom.vercel.app/');
  return { ok: true };
});
