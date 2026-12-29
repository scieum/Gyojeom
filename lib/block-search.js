const {parentPort,workerData}=require('node:worker_threads');
const schedule=require('./schedule');
function search(doc,total,onProgress=()=>{}){
 let best=Infinity,winner,last=0;
 const seen=new Set();
 for(let i=0;i<total;i++){
  const trial={...doc,section:structuredClone(doc.section),assignment:[]};
  schedule.placeBlocks(trial,i>0);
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
if(parentPort&&workerData?.moving)parentPort.postMessage({result:search(workerData.doc,workerData.total,p=>parentPort.postMessage(p))});
module.exports=search;
