const path=require('node:path');
const crypto=require('node:crypto');
const work=require('./work');
const tf=require('./timetable-file');
const hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pick=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,obj[k]??null]));
const ensure=(ok,msg)=>{if(!ok)throw new Error(msg)};
const fields={promotion:['rules','plan','pins','basis'],mobile:['section','assignment','block_group','weekFixed']};

function metrics(mode,value,doc){
  if(mode==='promotion'){
    const state={...doc.promotion,...value,pins:value.pins??{}};
    const r=require('./promotion').promotion(doc,require('./ranking').ranking(state),state,'get');
    const sizes=r.summary.rooms.map(x=>x.total);
    return {'배정 인원':r.list.filter(s=>s.room).length,'미배정':r.summary.unassigned,'조건 위반':r.summary.violations,
      '반 인원 차':sizes.length?Math.max(...sizes)-Math.min(...sizes):null,
      '등급 차':r.summary.spread==null?null:Number(r.summary.spread.toFixed(3)),'동일반 희망 반영':r.preferred-r.unmet.length};
  }
  if(mode==='mobile'){
    const r=require('./schedule').assignSummary({...doc,...value});
    return {'분반 수':value.section.length,'타임 배치 분반':value.section.filter(x=>x.block).length,
      '배정 건수':value.assignment.filter(a=>a.section_id!=null).length,'미배정 학생':r.done?r.unassigned:null,
      '정원 초과 분반':r.sections.filter(x=>x.max!=null&&x.load>x.max).length};
  }
  return {'배치 교시':value?.placed?.length??0,'필수 조건 위반':value?.hard?.length??0,'조정 권장':value?.soft?.length??0};
}

function versions(file,{mode,action='list',name,id,token},counts){
  const doc=work.readDoc(file);
  const term=mode==='term1'?1:mode==='term2'?2:null;
  ensure(term||Object.hasOwn(fields,mode),'저장 대상을 확인해 주세요.');
  const dir=path.dirname(file);
  const target=term?tf.openYear(dir,doc.work.school_year):doc;
  const source=term?tf.buildInput(dir,target,term,counts):
    [doc.student.map(s=>[s.student_no,s.name,s.gender]),doc.subject,doc.enrollment,doc.joint,
      mode==='promotion'?pick(doc.promotion||{},['rows','selected','weights','conversions']):null];
  const basis=term?tf.inputKey(source):hash(source);
  const value=term?target.terms[term].result:pick(mode==='promotion'?doc.promotion||{}:doc,fields[mode]);
  const records=(target.planVersions??={})[mode]??=[];
  const current=metrics(mode,value,doc);
  const filled=term?!!value?.placed?.length:mode==='promotion'?!!Object.keys(value.plan||{}).length:!!(value.section.length||value.block_group.length);
  const valid=!term||(!value?.stale&&(!value?.inputKey||value.inputKey===basis));
  const revision=hash([basis,value,records.map(r=>r.id)]);
  const entry=(title,sourceValue=value,stats=current,signature=basis)=>({
    id:crypto.randomUUID(),name:title,at:new Date().toISOString(),basis:signature,stats,value:structuredClone(sourceValue)
  });
  if(action!=='list'){
    work.assertEditable(doc);
    ensure(revision===token,'작업이 변경됐어요. 목록을 새로 열어 주세요.');
    const row=records.find(r=>r.id===id);
    if(action==='save'||action==='copy'){
      ensure(typeof name==='string'&&name.trim()&&name.trim().length<=60,'이름을 1~60자로 입력해 주세요.');
      ensure(!records.some(r=>r.name===name.trim()),'이미 있는 이름이에요. 다른 이름을 입력해 주세요.');
      if(action==='save'){
        ensure(filled&&valid,'먼저 현재 조건으로 배정안을 만들어 주세요.');
        records.unshift(entry(name.trim()));
      }else{
        ensure(row,'복제할 버전을 선택해 주세요.');
        records.unshift(entry(name.trim(),row.value,row.stats,row.basis));
      }
    }else if(action==='restore'){
      ensure(row&&row.basis===basis,'학생·수강신청 또는 시간표 조건이 달라 복원할 수 없어요.');
      if(filled)records.unshift(entry('복원 전 · '+new Date().toLocaleString('ko-KR'),value,current,valid?basis:value?.inputKey??'stale'));
      if(term)target.terms[term].result=structuredClone(row.value);
      else{
        const out=mode==='promotion'?(doc.promotion??={}):doc;
        for(const k of fields[mode]){
          if(row.value[k]==null)delete out[k];
          else out[k]=structuredClone(row.value[k]);
        }
      }
    }else throw new Error('작업 종류를 확인해 주세요.');
    if(term)tf.writeYear(dir,target);else work.writeDoc(file,doc);
    return versions(file,{mode},counts);
  }
  return {current,filled:filled&&valid,token:revision,rows:records.map(({id,name,at,basis:key,stats,value:saved})=>({
    id,name,at,stats,compatible:key===basis,same:key===basis&&hash(saved)===hash(value),
    changed:mode==='promotion'&&key===basis?[...new Set([...Object.keys(saved.plan||{}),...Object.keys(value.plan||{})])].filter(no=>saved.plan?.[no]!==value.plan?.[no]).length:null
  }))};
}
module.exports=versions;
