const {Worker}=require('node:worker_threads');
const jobs=new Map();
function status(sender,stop){
 const job=jobs.get(sender.id);
 if(stop==='use'&&job?.control)Atomics.store(job.control,0,1);
 else if(stop)job?.cancel();
 return job?.progress;
}
function run(sender,doc,total,minimum,mode){
 if(jobs.has(sender.id))throw Error('자동 편성이 진행 중이에요.');
 return new Promise((resolve,reject)=>{
  const control=mode?new Int32Array(new SharedArrayBuffer(4)):null;
  const worker=new Worker(require.resolve('./block-search'),{workerData:{moving:true,doc,total,minimum,flow:mode&&{mode,control}}});
  const id=sender.id;
  const cancel=()=>{finish(null);worker.terminate()};
  function finish(value,error){
   if(jobs.get(id)?.cancel!==cancel)return;
   jobs.delete(id);sender.removeListener('destroyed',cancel);
   if(error)reject(error);else resolve(value);
  }
  const job={cancel,control,progress:{done:0,total}};
  jobs.set(id,job);sender.once('destroyed',cancel);
  worker.on('message',m=>{if(m.result)finish(m.result);else job.progress=m});
  worker.once('error',e=>finish(null,e));
  worker.once('exit',()=>finish(null,Error('자동 편성이 중단됐어요.')));
 });
}
module.exports={run,status};
