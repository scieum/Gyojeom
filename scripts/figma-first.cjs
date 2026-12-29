// 기록을 한 번만 사용하도록 변경 전 Git 객체와 연결한다. 외부 통신은 하지 않는다.
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const folder='docs/design/figma-first';
const ui=p=>/^(?:src|website)\/.*\.(?:js|mjs|html|css)$/.test(p)&&p!=='src/app.css';
const valid=url=>/^https:\/\/www\.figma\.com\/design\/[\w-]+\/[^?]*\?.*\bnode-id=\d+[-:]\d+(?:&|$)/.test(url);
const files=(...args)=>git('diff','--name-only','--no-renames','-z',...args).split('\0').filter(Boolean);
const base=p=>git('ls-tree','HEAD','--',p).split(' ')[2]?.split('\t')[0]||null;
const stop=msg=>{console.error(msg);process.exit(1);};
const [mode,name,url,...paths]=process.argv.slice(2);
if(mode==='start'){
  if(!/^[a-z0-9-]+$/.test(name||'')||!valid(url)||!paths.length)stop('사용법: node scripts/figma-first.cjs start 작업명 피그마URL 파일경로 ...');
  const dirty=new Set(files('HEAD'));
  const before={};
  for(const p of paths){
    if(!ui(p)||p.includes('..'))stop('화면 파일 경로를 확인하세요. '+p);
    const hash=base(p);
    if(dirty.has(p)||(!hash&&fs.existsSync(p)))stop('이미 변경된 파일입니다. 원래 작업을 보존하고 깨끗한 작업 폴더에서 시작하세요. '+p);
    before[p]=hash;
  }
  fs.mkdirSync(folder,{recursive:true});
  const path=folder+'/'+name+'.json';
  fs.writeFileSync(path,JSON.stringify({url,before},null,2)+'\n',{flag:'wx'});
  console.log(path);
}else if(mode==='check'){
  const required=new Set(files('--cached').filter(ui));
  if(!required.size)process.exit(0);
  for(const path of files('--cached','--diff-filter=A')){
    if(!path.startsWith(folder+'/')||!path.endsWith('.json'))continue;
    const entry=JSON.parse(git('show',':'+path));
    if(!valid(entry.url))stop('피그마 시안 링크를 확인하세요. '+path);
    for(const p of required)if(entry.before?.[p]===base(p))required.delete(p);
  }
  if(required.size)stop('피그마 시안 기록 누락 또는 기준 변경. AGENTS.md를 확인하세요.\n'+[...required].join('\n'));
  console.log('피그마 시안 기록 확인 완료');
}else stop('start 또는 check를 지정하세요.');
