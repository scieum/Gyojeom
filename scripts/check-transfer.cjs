// Run from the repository root. TEST_EXE optionally points to an extracted build.
const { _electron }=require('playwright-core');
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert/strict');
const base=fs.mkdtempSync(path.join(os.tmpdir(),'gyo-exchange-'));
const from=path.join(base,'from'), to=path.join(base,'to'), work=path.join(base,'work'), restore=path.join(base,'restore');
for(const dir of [from,to,work,restore])fs.mkdirSync(dir);
const sh=path.join(base,'교점.gyoshare'), backup=path.join(base,'교점.gyobackup');
const school=require('../lib/school-info'),w=require('../lib/work');
school.writeSchool(path.join(from,'school.json'),{name:'가상고등학교',kind:school.KINDS[0],office:school.OFFICES[0],neis:school.DEFAULT_NEIS,classes:[5,5,5]});
w.createWorkFile(work,{schoolYear:2027,grade:2});
async function run(home,source,fn){
 const app=await _electron.launch({...(process.env.TEST_EXE?{executablePath:process.env.TEST_EXE}:{args:['.']}),env:{...process.env,GYOJEOM_USER_DATA:home,GYOJEOM_WORK_DIR:source}});
 const page=await app.firstWindow();page.setDefaultTimeout(15000);page.on('pageerror',e=>console.error(e));
 await app.evaluate(({dialog},files)=>{dialog.showSaveDialog=async()=>({filePath:files.shift()});dialog.showOpenDialog=async()=>({filePaths:[files.shift()]});},home===from?[sh,backup]:[sh,backup,restore]);
 const click=id=>page.locator('#transfer [data-do="'+id+'"]').first().click();
 try{await page.click('[data-transfer]');await fn(page,click);}
 catch(err){console.error((await page.locator('body').innerText()).slice(-750));throw err;}
 finally{await app.close()}
}
const pass='revision-2027-dummy';
(async()=>{
 await run(from,work,async(p,c)=>{
  for(const mode of ['share','backup']){
   await c(mode);
   if(mode==='share')await p.check('#transfer [name=item]');
   await p.fill('#transfer [name=author]','가상교사');
   await p.fill('#transfer [name=secret]',pass);
   await p.fill('#transfer [name=repeat]',pass);
   await p.click('#tr-write [type=submit]');
   await p.waitForSelector('text=저장 완료');
   await c('close');
   if(mode==='share')await p.click('[data-transfer]');
  }
 });
 await run(to,to,async(p,c)=>{
  for(const kind of ['share','backup']){
   await c('pick');
   await p.fill('#transfer [name=secret]',pass);
   await p.click('#tr-read button.primary');
   if(kind==='share'){
    await p.waitForSelector('#tr-table');
    assert.match(await p.locator('#tr-table').innerText(),/현황/);
    await c('apply');
    await p.waitForSelector('text=적용 중');
    await c('history');
    await p.fill('#transfer [name=secret]',pass);
    await p.click('#tr-read button.primary');
    await p.waitForSelector('#tr-table');
    await c('back');
   }else{
    await p.check('#transfer [name=school]');
    await c('restore');
    await p.getByRole('button',{name:'바꾸기',exact:true}).click();
    await p.waitForSelector('text=복원 완료');
    await c('close');
    await p.waitForSelector('#recent');
   }
  }
 });
 assert.equal(w.loadRecent(path.join(to,'recent.json')).length,1);
 console.log('PASS: export, backup, separate teacher first run, import, history, restore, recent');
})().catch(e=>{console.error(e);process.exitCode=1});
