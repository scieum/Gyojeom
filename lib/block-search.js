const {parentPort,workerData}=require('node:worker_threads');
const schedule=require('./schedule');
// 이 배치로 학생을 넣었을 때 미배정 학생 수 (학생 배정 화면과 같은 계산)
const unassigned=doc=>new Set(schedule.assignStudents({...doc,section:structuredClone(doc.section),assignment:[]}).assignment.filter(a=>a.section_id==null).map(a=>a.student_no)).size;
function search(doc,total,onProgress=()=>{},minimum=0){
 let best=Infinity,winner,last=0;
 const seen=new Set();
 for(let i=0;i<total;i++){
  const trial={...doc,section:structuredClone(doc.section),assignment:[]};
  schedule.placeBlocks(trial,i>0,minimum);
  const key=trial.section.map(x=>x.block+':'+(x.half??'')+':'+JSON.stringify(x.times||[])).join('|');
  if(!seen.has(key)){
   seen.add(key);
   // 같은 학생이 여러 묶음에서 막힐 수 있으므로 묶음별 합으로 후보를 탈락시키지 않는다.
   const score=unassigned(trial);
   if(score<best){best=score;winner=trial.section}
  }
  const done=best===0;
  if(done||Date.now()-last>150||i+1===total){last=Date.now();onProgress({done:i+1,total,best,distinct:seen.size})}
  if(done)return {section:winner,best,distinct:seen.size,total:i+1};
 }
 return {section:winner,best,distinct:seen.size,total};
}
if(parentPort&&workerData?.moving){
 try {
  const run=workerData.flow ? require('./flow-search') : search;
  parentPort.postMessage({result:run(workerData.doc,workerData.total,p=>parentPort.postMessage(p),workerData.minimum,workerData.flow)});
 } catch(e) {
  if(!(e instanceof schedule.BlockMinimumError))throw e;
  parentPort.postMessage({result:{error:e.message}});
 }
}
module.exports=search;
search.unassigned=unassigned;
