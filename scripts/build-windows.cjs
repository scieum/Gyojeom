// Run from a clean Windows checkout after npm ci and npm run css.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const archiver = require('archiver');

async function build() {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Use Windows x64.');
  const git = (...args) => execFileSync('git', args, {encoding:'utf8'});
  const appFiles = ['main.js','preload.js','lib','src','package.json','package-lock.json'];
  if (git('status','--porcelain','--',...appFiles).trim()) throw Error('Commit app changes before packaging.');
  const pkg = require('../package.json');
  const lock = require('../package-lock.json');
  const out = path.resolve('website/downloads');
  fs.mkdirSync(out,{recursive:true});
  const name = 'Gyojeom-Windows-x64.zip';
  const zip = archiver('zip',{zlib:{level:6}});
  const stream = fs.createWriteStream(path.join(out,name+'.part'));
  const done = new Promise((resolve,reject)=>{
    stream.on('close',resolve).on('error',reject);
    zip.on('warning',reject).on('error',reject);
  });
  zip.pipe(stream);
  function add(file,dest) {
    if (!fs.lstatSync(file).isFile() || /\.(gyojeom|xlsx?|xlsm|csv|env)$/i.test(file)) throw Error('Unexpected file: '+file);
    zip.file(file,{name:'Gyojeom/'+dest});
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
  zip.append(JSON.stringify({name:pkg.name,productName:'Gyojeom',version:pkg.version,main:pkg.main}),{name:'Gyojeom/'+base+'package.json'});
  for(const file of git('ls-files','-z','--','main.js','preload.js','src','lib').split('\0').filter(Boolean).concat('src/app.css')) {
    if (!/\.(css|js|mjs|ico|png|svg|html)$/.test(file)) throw Error('Review '+file);
    add(file,base+file);
  }
  for(const [dir,dep] of Object.entries(lock.packages)) {
    if(!dir || dep.dev) continue;
    if(!dir.startsWith('node_modules/') || dir.includes('..')) throw Error(dir);
    const installed=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'));
    if(installed.version!==dep.version) throw Error('Run npm ci for '+dir);
    walk(dir,base+dir+'/',n=>['node_modules','.git','.bin','test','tests','__tests__','example','examples'].includes(n));
  }
  await zip.finalize();
  await done;
  const file=path.join(out,name);
  fs.renameSync(file+'.part',file);
  const hash=createHash('sha256');
  for await(const chunk of fs.createReadStream(file)) hash.update(chunk);
  const meta={version:pkg.version,bytes:fs.statSync(file).size,sha256:hash.digest('hex'),file:name};
  fs.writeFileSync(path.join(out,'release.js'),'window.gyoRelease = '+JSON.stringify(meta)+';\n');
  console.log(meta);
}
build().catch(error=>{console.error(error);process.exitCode=1;});
