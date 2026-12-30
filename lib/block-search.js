const {parentPort,workerData}=require('node:worker_threads');
const schedule=require('./schedule');
function search(doc,total,onProgress=()=>{},minimum=0){
 let best=Infinity,winner,last=0;
 const seen=new Set();
 for(let i=0;i<total;i++){
  const trial={...doc,section:structuredClone(doc.section),assignment:[]};
  schedule.placeBlocks(trial,i>0,minimum);
  const key=trial.section.map(x=>x.block+':'+(x.half??'')+':'+JSON.stringify(x.times||[])).join('|');
  if(!seen.has(key)){
   seen.add(key);
   const blocked=schedule.blocksSummary(trial).groups.reduce((a,g)=>a+(g.blocked||0),0);
   if(blocked<best){best=blocked;winner=trial.section}
  }
  if(Date.now()-last>150||i+1===total){last=Date.now();onProgress({done:i+1,total,best,distinct:seen.size})}
 }
 return {section:winner,best,distinct:seen.size,total};
}
if(parentPort&&workerData?.moving){
 try {
  parentPort.postMessage({result:search(workerData.doc,workerData.total,p=>parentPort.postMessage(p),workerData.minimum)});
 } catch(e) {
  if(!(e instanceof schedule.BlockMinimumError))throw e;
  parentPort.postMessage({result:{error:e.message}});
 }
}
module.exports=search;
