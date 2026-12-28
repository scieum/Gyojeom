const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const x = require('./transfer');
const work = require('./work');
const school = require('./school-info');
const {check} = x;
const filters = [{name:'교점 백업 및 공유본',extensions:['gyobackup','gyoshare']}];
const summary = ({source,revision,date,author,school,kind,note})=>({source,revision,date,author,school,kind,note});
function atomic(file,value) {
  const tmp = file+'.'+randomUUID();
  fs.writeFileSync(tmp,JSON.stringify(value),{flag:'wx'});
  fs.renameSync(tmp,file);
}
function controller({home,folder,dialog,win}) {
  const recent = path.join(home,'recent.json'), settings = path.join(home,'school.json');
  const library = path.join(home,'shared');
  const index = path.join(library,'history.json'), publisher = path.join(library,'publisher.json');
  fs.mkdirSync(library,{recursive:true});
  const load = (file, fallback) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : fallback;
  const history = () => load(index,[]);
  const extras = new Set();
  let pending, busy = false;
  const fileFor = id => {
    check(/^[a-f0-9-]{36}$/.test(id));
    return path.join(library,id+'.gyoshare');
  };
  function list() {
    let items=[], warning='';
    try { items=x.inventory(folder,recent,extras); }
    catch { warning='일부 작업 파일을 읽을 수 없습니다. 파일 형식과 크기(총 96MB)를 확인한 후 다시 여세요. 받은 자료는 열 수 있습니다.'; }
    return {school:school.readSchool(settings)?.name || '',author:load(publisher,{}).author || '',
      warning,items:items.map(({title,group,file,doc})=>({title,group,file,id:x.hash([file,doc])})),
      history:history().map(h=>({...summary(h),id:h.id,active:h.active}))};
  }
  async function run(action, input) {
    if (action==='clear') { pending=null; extras.clear(); return {}; }
    if (action==='list') return list();
    if (action==='folder') {
      const pick=await dialog.showOpenDialog(win,{properties:['openDirectory'],title:'작업 파일이 있는 폴더 추가'});
      if (pick.canceled) return {canceled:true};
      extras.add(pick.filePaths[0]);
      return list();
    }
    if (action==='export') {
      const {kind,author,note,password,ids,fields}=input;
      check(['backup','share'].includes(kind) && Array.isArray(ids));
      check(typeof author==='string' && author.trim() && author.length<=40,'작성자를 입력하세요.');
      const fresh=x.inventory(folder,recent,extras);
      const selected=fresh.filter(f=>ids.includes(x.hash([f.file,f.doc])));
      check(selected.length===ids.length && (kind!=='backup'||selected.length===fresh.length),'자료가 변경됐어요. 창을 다시 열어 확인하세요.');
      const info=school.readSchool(settings);
      check(info && !school.validateSchool(info).length,'학교 정보를 먼저 저장해 주세요.');
      const state=load(publisher,{source:randomUUID(),revision:0});
      const data={schema:1,kind,author:author.trim(),school:info.name,note,date:new Date().toISOString(),
        source:state.source,revision:state.revision+1};
      if (kind==='backup') {
        data.settings=info;
        data.files=selected.map(({name,group,doc})=>({name,group,doc}));
      } else {
        check(selected.length,'공유할 자료를 선택하세요.');
        check(new Set(selected.map(f=>f.title)).size===selected.length,'같은 학년이나 편제표가 중복됩니다. 한 가지씩만 선택하세요.');
        data.tables=x.project(selected,fields);
      }
      x.validate(data);
      const ext=kind==='backup'?'gyobackup':'gyoshare';
      const pick=await dialog.showSaveDialog(win,{title:'암호화한 파일 저장',defaultPath:'교점_'+(kind==='backup'?'전체백업':'공유본')+'_v'+data.revision+'.'+ext,filters:[{name:'교점',extensions:[ext]}]});
      if (pick.canceled) return {canceled:true};
      check(path.extname(pick.filePath).toLowerCase()==='.'+ext,'파일 확장자를 확인하세요.');
      const bytes=await x.seal(data,password);
      // Reserve the sequence before publishing. Gaps are safe, reused numbers are not.
      check(load(publisher,{revision:0}).revision===state.revision,'다른 창에서 자료를 만들었습니다. 다시 시도하세요.');
      atomic(publisher,{source:state.source,revision:data.revision,author:data.author});
      fs.writeFileSync(pick.filePath,bytes,{flag:'wx'});
      return {saved:pick.filePath,revision:data.revision};
    }
    if (action==='pick') {
      pending=null;
      const pick=await dialog.showOpenDialog(win,{properties:['openFile'],filters});
      if (pick.canceled) return {canceled:true};
      pending={bytes:x.read(pick.filePaths[0])};
      return {name:path.basename(pick.filePaths[0])};
    }
    if (action==='open') {
      const entries=history();
      if (input.id) {
        const entry=entries.find(h=>h.id===input.id);
        check(entry);
        pending={bytes:x.read(fileFor(entry.id)),id:entry.id};
      }
      check(pending?.bytes,'파일을 다시 고르세요.');
      delete pending.data;
      const data=await x.unlock(pending.bytes,input.password);
      pending.data=data;
      const metadata=summary(data);
      if (data.kind==='backup') return {...metadata,files:data.files.map(f=>f.name),hasSchool:!!data.settings};
      const same=entries.filter(h=>h.source===data.source);
      const last=same.find(h=>h.active);
      const highest=Math.max(0,...same.map(h=>h.revision));
      const {changes}=x.diff(last?.rows,data);
      return {...metadata,tables:data.tables,changes,current:last?.revision,highest,
        canApply:pending.id ? !entries.find(h=>h.id===pending.id)?.active : data.revision>highest,
        saved:!!pending.id};
    }
    const data=pending?.data;
    check(data,'파일을 다시 여세요.');
    if (action==='apply' && data.kind==='share') {
      const entries=history();
      const same=entries.filter(h=>h.source===data.source);
      if (!pending.id) {
        check(same.every(h=>h.revision<data.revision),'같거나 더 최신인 자료가 이미 있습니다.');
        const id=randomUUID();
        fs.writeFileSync(fileFor(id),pending.bytes,{flag:'wx'});
        entries.unshift({...summary(data),id,rows:x.diff([],data).rows,active:true});
      } else {
        const old=same.find(h=>h.id===pending.id);
        check(old && old.revision===data.revision);
        old.active=true;
      }
      for (const h of same) if (h.id!==pending.id) h.active=false;
      atomic(index,entries);
      pending=null;
      return {ok:true};
    }
    if (action==='restore' && data.kind==='backup') {
      const pick=await dialog.showOpenDialog(win,{title:'복원할 새 폴더를 만들 위치 선택',properties:['openDirectory','createDirectory']});
      if (pick.canceled) return {canceled:true};
      const parent=pick.filePaths[0];
      const real=fs.realpathSync(parent);
      check(!/^\\\\/.test(real) && !/[\\/](OneDrive(?: - [^\\/]+)?|Dropbox|Google Drive|iCloudDrive)([\\/]|$)/i.test(real),
        '학생 자료를 보호하기 위해 동기화되지 않는 로컬 폴더를 선택하세요.');
      const result=x.restore(data,parent);
      if (input.school && data.settings) {
        if (fs.existsSync(settings)) fs.copyFileSync(settings,path.join(result.dir,'이전 학교 설정.json'),fs.constants.COPYFILE_EXCL);
        school.writeSchool(settings,data.settings);
      }
      for (const file of result.paths) work.addRecent(recent,file);
      pending=null;
      return {restored:result.dir};
    }
    throw new Error('요청한 작업을 처리할 수 없습니다.');
  }
  return async (action,input={})=>{
    if (busy) return {error:'진행 중인 작업이 끝나면 다시 시도하세요.'};
    busy=true;
    try { return await run(action,input); }
    catch (e) {
      return {error:e.code==='EEXIST'?'같은 이름의 파일이 있습니다. 새 이름으로 저장하세요.':
        e.code || e instanceof SyntaxError || e instanceof TypeError ? '자료 형식, 폴더 접근 권한과 저장 공간을 확인하세요.' : e.message};
    } finally { busy=false; }
  };
}
module.exports=controller;
