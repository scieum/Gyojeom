// 개인 식별 정보는 출력하거나 파일에 남기지 않는다. 체육 2, 음악·미술 2, 선택 4×6을 가정한다.
const {readPair}=require('../lib/annual-enroll');
const mobile=require('../lib/mobile');
const annual=require('../lib/annual');
async function main(){
  const p=await readPair(process.argv.slice(2),3);
  const doc={work:{grade:3},student:p.students,subject:p.subjects,enrollment:p.enrollments,assignment:[],section:[],block_group:[]};
  const updates=[1,2].map(term=>{
    const list=p.subjects.filter(s=>s.semester===term);
    const specs=list.map(s=>{
      const classes=new Set(p.enrollments.filter(e=>e.subject_id===s.id).map(e=>e.sourceColumn+':'+e.sourceBlock)).size;
      return {name:s.name,credit:4,classes,teachers:null};
    });
    const fixed=['체육','음악','미술'].map((name,i)=>({name,classes:8,teachers:i?1:2,credit:2,cross:i>0}));
    const result=mobile.recommend([{subjects:specs,min:6,max:6,credits:24}],fixed,
      [{name:list[0].group,actual:new Map(p.students.map(s=>[s.student_no,Array(6).fill(4)]))}],
      {classes:8,sem:3+term,cca:3},34,true,p.students);
    if(!result.update)throw Error(result.message);
    console.log(term,list.length,specs.reduce((n,x)=>n+x.classes,0));
    return result.update;
  });
  if(process.env.ANNUAL_LIMITS){
    for(const g of updates){
      for(const s of [...doc.subject.filter(s=>g.mobile.sources.includes(s.group)),...g.mobile.required]){
        const src=p.enrollments.filter(e=>e.subject_id===s.id);
        const counts=new Map();
        for(const e of src){
          const k=e.sourceColumn+':'+e.sourceBlock;
          counts.set(k,(counts.get(k)||0)+1);
        }
        const count=counts.size||s.classes;
        for(let i=0;i<count;i++)doc.section.push({id:doc.section.length+1,subject_id:s.id,index:i+1,
          max_size:counts.size?Math.max(Number(process.env.MIN_CAP||0),...counts.values()):26,block:null});
      }
    }
  }
  const {summary,doc:out}=annual.optimize(doc,updates);
  const loads=require('../lib/schedule').assignSummary(out).sections;
  for(const g of out.block_group){
    const sizes=loads.filter(x=>x.group===g.group).map(x=>x.load);
    console.log('min/max/empty',Math.min(...sizes),Math.max(...sizes),sizes.filter(x=>!x).length);
  }
  console.log(JSON.stringify(summary));
}
main().catch(e=>{console.log(e.message.slice(0,120));process.exitCode=1});
