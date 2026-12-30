const path=require('node:path');
const fs=require('node:fs');
const {promisify}=require('node:util');
const execFile=promisify(require('node:child_process').execFile);
const {FEED,DAY,LIMIT,policy,verifyManifest,download,compare}=require('./update');

// status(상태)는 사이드바 위쪽 [업데이트] 알약(피그마 348:22692)에 보낸다: available · downloading(percent) · ready
function createUpdater({current,root,request,notify,choose,install,status=()=>{},now=Date.now,verify=verifyManifest}) {
  const file=path.join(root,'state.json');
  let busy=false;
  function save(state) {
    fs.mkdirSync(root,{recursive:true});
    fs.writeFileSync(file+'.tmp',JSON.stringify(state));
    fs.renameSync(file+'.tmp',file);
  }
  // force: 알약을 눌렀을 때. 묻지 않고 바로 받는다
  async function check(manual=false,force=false) {
    if (busy) return;
    busy=true;
    let tmp, installing=false, info, stage='download';
    try {
      let saved={};
      if (fs.existsSync(file)) saved=JSON.parse(fs.readFileSync(file,'utf8'));
      if (saved.ready && compare(saved.ready,current)>0) {
        status({state:'ready',version:saved.ready});
        if (manual) await notify('ready',{version:saved.ready});
        return;
      }
      if (saved.version && compare(saved.version,current)<=0) save(saved={});
      const res=await request(FEED,{signal:AbortSignal.timeout(12000)});
      if (!res.ok) throw Error('No release feed');
      info=verify(await res.json());
      const state=policy(current,info.version,saved,now());
      if (!state) {
        if (manual) await notify('current',{version:current});
        return;
      }
      save({...state,last:saved.last});
      if (!state.automatic && !force) {
        status({state:'available',version:info.version});
        if (!manual && saved.last && now()-saved.last<DAY) return;
        const choice=await choose(info,state,current);
        if (choice==='later') {
          state.skips++;
          state.last=now();
          save(state);
          if (state.skips<LIMIT) return;
        } else if (choice!=='install') return;
      }
      installing=true;
      status({state:'downloading',version:info.version,percent:0});
      notify('starting',info);
      tmp=fs.mkdtempSync(path.join(root,'download-'));
      const exe=await download(info,tmp,request,percent=>{status({state:'downloading',version:info.version,percent});notify('progress',{percent});});
      stage='install';
      await install(exe,info);
      save({ready:info.version,version:info.version});
      status({state:'ready',version:info.version});
      await notify('ready',info);
    } catch {
      // 받다가/설치하다가 멈추면 교점 화면 안의 실패 창(피그마 382:20690)을 연다. 버전을 모르는 확인 실패는 짧은 알림
      if (installing) status({state:'available',version:info.version,fail:{stage,version:info.version,current,mb:Math.ceil(info.bytes/1e6)}});
      if (manual || installing) await notify('failed',installing?{stage}:{});
    } finally {
      if (tmp) fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3});
      busy=false;
    }
  }
  return check;
}

// 각 버전은 따로 폴더에 깔린다 (version은 서명된 정보·저장된 상태에서 온 숫자만)
const installed=version=>path.join(process.env.LOCALAPPDATA,'Programs','Gyojeom','app-'+version,'Gyojeom.exe');

function attach(app,win,dialog,net,ipcMain) {
  const current=app.getVersion();
  const enabled=app.isPackaged && process.platform==='win32' && process.arch==='x64';
  let last=null, answer=null;
  const status=s=>{last=s; if (!win.isDestroyed()) win.webContents.send('update:state',s);};
  const show=opts=>win.isDestroyed()?Promise.resolve({response:-1}):dialog.showMessageBox(win,{title:'교점 업데이트',...opts});
  const check=createUpdater({
    current,root:path.join(process.env.LOCALAPPDATA || app.getPath('userData'),'GyojeomUpdates'),
    status,
    request:(url,opts)=>net.fetch(url,{...opts,credentials:'omit',cache:'no-store',useSessionCookies:false}),
    // 묻는 창은 교점 화면 안에 띄운다 (피그마 366:19498). 화면이 update:answer로 고른 것을 돌려준다
    choose(info,state) {
      return new Promise(resolve=>{
        answer=resolve;
        status({state:'available',version:info.version,ask:{version:info.version,current,mb:Math.ceil(info.bytes/1e6),
          notes:info.notes,skips:state.skips,limit:LIMIT,last:state.skips===LIMIT-1}});
      });
    },
    async install(exe,info) {
      // 각 버전을 별도 폴더에 설치하므로 실행 중인 앱과 학교 파일은 열지 않는다.
      await execFile(exe,['/S'],{windowsHide:true,timeout:10*60*1000});
      if (!fs.existsSync(installed(info.version))) throw Error('Incomplete installation');
    },
    notify(event,info) {
      if (win.isDestroyed()) return;
      if (event==='starting') { win.setProgressBar(0.01); return; }
      if (event==='progress') { win.setProgressBar(info.percent/100); return; }
      win.setProgressBar(-1);
      if (event==='failed' && info.stage) return; // 화면 안 실패 창이 대신 알린다
      const message={
        current:'최신 버전이에요',
        ready:'교점 '+info.version+' 업데이트를 준비했어요.',
        failed:'업데이트를 완료하지 못했어요.'
      }[event];
      const detail=event==='ready'?'진행 중인 작업을 마친 뒤 사이드바 위쪽 [다시 열기]를 누르거나, 교점을 닫고 바로가기로 다시 열어 주세요.':
        event==='failed'?'현재 버전을 계속 쓸 수 있어요.\n인터넷과 저장 공간을 확인하고 다시 시도해 주세요.':'지금 쓰는 교점 '+current+'이 가장 새 버전이에요.';
      return show({message,detail,buttons:['확인']});
    }
  });
  ipcMain.handle('update:check',async event=>{
    if (event.sender!==win.webContents) return;
    if (!enabled) {await show({message:'개발 환경에서는 업데이트를 받지 않습니다.'});return;}
    await check(true);
  });
  ipcMain.handle('update:state',event=>event.sender===win.webContents?last:null);
  ipcMain.handle('update:answer',(event,choice)=>{
    if (event.sender!==win.webContents) return;
    if (!answer) { if (last?.fail) status({state:last.state,version:last.version}); return; } // 실패 창 [닫기]

    const done=answer; answer=null;
    status({state:'available',version:last.version}); // 창을 닫는다 (받기를 고르면 곧 '받는 중'으로 바뀐다)
    done(choice==='install'?'install':choice==='later'?'later':'cancel');
  });
  // 실패 창의 '다운로드 페이지' 링크. 화면이 주소를 넘기지 못하게 고정한다
  ipcMain.handle('update:download',event=>{
    if (event.sender===win.webContents) return require('electron').shell.openExternal('https://scieum.github.io/Gyojeom/');
  });
  ipcMain.handle('update:install',async event=>{
    if (event.sender!==win.webContents || !enabled) return;
    await check(false,true);
  });
  ipcMain.handle('update:restart',async event=>{
    if (event.sender!==win.webContents || last?.state!=='ready') return;
    const exe=installed(last.version);
    if (!fs.existsSync(exe)) {await show({message:'새 버전을 찾지 못했어요.',detail:'교점을 닫고 바로가기로 다시 열어 주세요.',buttons:['확인']});return;}
    const r=await show({message:'교점을 닫고 새 버전으로 다시 열어요.',detail:'고친 내용은 작업 파일에 이미 저장돼 있어요. 입력 중인 칸이 있으면 먼저 마쳐 주세요.',buttons:['다시 열기','취소'],defaultId:0,cancelId:1});
    if (r.response!==0) return;
    app.relaunch({execPath:exe,args:[]});
    app.quit();
  });
  if (!enabled) return;
  win.webContents.once('did-finish-load',()=>{
    void check();
    const timer=setInterval(()=>void check(),6*60*60*1000);
    win.once('closed',()=>clearInterval(timer));
  });
}
module.exports={attach,createUpdater};

