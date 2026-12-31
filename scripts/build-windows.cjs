// Run from a clean Windows checkout after npm ci and npm run css.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const os=require('node:os');

async function build() {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Use Windows x64.');
  const git = (...args) => execFileSync('git', args, {encoding:'utf8'});
  const appFiles = ['main.js','preload.js','lib','src','website/manual','package.json','package-lock.json'];
  const local=process.argv.includes('--local');
  if (!local && git('status','--porcelain','--',...appFiles).trim()) throw Error('Commit app changes before packaging.');
  const pkg = require('../package.json');
  const lock = require('../package-lock.json');
  const out = path.resolve(local?'outputs/setup-test':'website/downloads');
  fs.mkdirSync(out,{recursive:true});
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gyo-build-'));
  const stage=path.join(tmp,'Gyojeom');
  const files=[],dirs=new Set();
  function target(dest) {
    const name=path.join(stage,dest);
    fs.mkdirSync(path.dirname(name),{recursive:true});
    files.push(dest);
    for(let folder=path.dirname(dest);folder!=='.';folder=path.dirname(folder)) dirs.add(folder);
    return name;
  }
  function add(file,dest) {
    if (!fs.lstatSync(file).isFile() || /\.(gyojeom|xlsx?|xlsm|csv|env)$/i.test(file)) throw Error('Unexpected file: '+file);
    fs.copyFileSync(file,target(dest));
  }
  function walk(folder,prefix,skip) {
    for(const item of fs.readdirSync(folder,{withFileTypes:true})) {
      const full=path.join(folder,item.name);
      if(skip(item.name)) continue;
      if(item.isDirectory()) walk(full,prefix+item.name+'/',skip);
      else add(full,prefix+(item.name==='electron.exe'?'Gyojeom.exe':item.name));
    }
  }
  walk('node_modules/electron/dist','',n=>n==='default_app.asar');
  const base='resources/app/';
  // Only the shared offline reader, its license and the published manual belong in the installer.
  for (const file of ['preview.js','preview.css','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs',
    'vendor/LICENSE.txt','Gyojeom-Teachers-Guide-v1.0.pdf']) {
    add('website/manual/'+file,base+'website/manual/'+file);
  }
  fs.writeFileSync(target(base+'package.json'),JSON.stringify({name:pkg.name,productName:'Gyojeom',version:pkg.version,main:pkg.main}));
  const sources=git('ls-files','-z',...(local?['--cached','--others','--exclude-standard']:[]),'--','main.js','preload.js','src','lib');
  for(const file of sources.split('\0').filter(Boolean).concat('src/app.css')) {
    if (!/\.(css|js|mjs|ico|png|svg|html|woff2|txt)$|^lib\/hwpx\/(.+\.(xml|hpf|rdf)|mimetype)$/.test(file)) throw Error('Review '+file);
    add(file,base+file);
  }
  for(const [dir,dep] of Object.entries(lock.packages)) {
    if(!dir || dep.dev) continue;
    if(!dir.startsWith('node_modules/') || dir.includes('..')) throw Error(dir);
    const installed=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'));
    if(installed.version!==dep.version) throw Error('Run npm ci for '+dir);
    walk(dir,base+dir+'/',n=>['node_modules','.git','.bin','test','tests','__tests__','example','examples'].includes(n));
  }
  const cleanup=path.join(tmp,'uninstall.nsh');
  const line=(op,file)=>op+' "$INSTDIR\\'+file.replaceAll('/','\\').replaceAll('$','$$$$')+'"';
  fs.writeFileSync(cleanup,files.map(f=>line('Delete',f)).concat([...dirs].sort((a,b)=>b.length-a.length).map(f=>line('RMDir',f))).join('\r\n')+'\r\n');
  const nsis=process.env.MAKENSIS||'makensis.exe';
  const ui=path.join(tmp,'SetupUI.exe');
  const framework=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319');
  execFileSync(require('electron'),[path.resolve('scripts/setup-art.cjs'),tmp],{stdio:'inherit',windowsHide:true});
  execFileSync(path.join(framework,'csc.exe'),[
    '/nologo','/target:winexe','/platform:x64','/out:'+ui,'/win32icon:src\\brand\\favicon.ico',
    '/lib:'+path.join(framework,'WPF'),'/r:PresentationCore.dll,PresentationFramework.dll,WindowsBase.dll,System.Xaml.dll',
    '/resource:scripts\\Setup.xaml,Setup.xaml',
    ...['hello','complete','arrange','inspect','logo'].map(n=>'/resource:'+path.join(tmp,n+'.png')+','+n+'.png'),
    path.resolve('scripts/Setup.cs')
  ],{stdio:'inherit',windowsHide:true});
  const output=path.join(out,'Gyojeom-Setup.exe');
  execFileSync(nsis,['/INPUTCHARSET','UTF8','/V2','/DVERSION='+pkg.version,'/DSTAGE='+stage,'/DOUTPUT='+output,
    '/DSETUPUI='+ui,'/DCLEANUP='+cleanup,path.resolve('scripts/installer.nsi')],{stdio:'inherit',windowsHide:true});
  console.log('Built',output,fs.statSync(output).size);
  fs.rmSync(tmp,{recursive:true,force:true});
}
build().catch(error=>{console.error(error);process.exitCode=1;});
