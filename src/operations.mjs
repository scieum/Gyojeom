import {arrange,tableHTML} from './operations-layout.mjs';
import {topbar,comparison} from './operations-comparison.mjs';
import {studentCells} from './timetable-extra.mjs';
const tabs=['종합 점검','변경 자료','학생 조회','수강 변경','학적 변동','나이스 대조','폐강·증설','교사 부담','인수인계','책걸상'];
const types=['전입','전출','학급 변경','복학','위탁교육'];
const sum=list=>list.reduce((a,b)=>a+b,0);
export function workload(v,staff){
  if(!v.result||v.result.stale||v.result.hard?.length)return [];
  const lessons=new Map(v.lessons.map(l=>[l.id,l]));
  return v.data.teachers.map(t=>{
    const subjects=new Set(),week=v.periods.map(()=>new Set());
    for(const x of v.result.placed){
      const l=lessons.get(x.lesson);
      if(!l?.teachers.includes(t.id))continue;
      week[x.day].add(x.period);
      const names=l.sections?.filter(s=>s.teacher===t.id).map(s=>s.name.replace(/ \d+반$/,''))??[];
      for(const name of names.length?names:[l.name.replace(/ \d+-\d+$/,'')])subjects.add(name);
    }
    const count=fn=>sum(week.map(fn));
    return {name:t.name,hours:count(s=>s.size),subjects:subjects.size,
      run:count(s=>[...s].filter(p=>s.has(p+1)).length),first:count(s=>+s.has(0)),last:count((s,i)=>+s.has(v.periods[i]-1)),
      gaps:count(s=>s.size?Math.max(...s)-Math.min(...s)+1-s.size:0),
      days:week.map(s=>s.size),staff:staff.filter(j=>j.teacher===t.id).length};
  });
}
export {scenario} from './operations-comparison.mjs';
export async function mount(host,d,escape,refresh,confirmBox,initial={}){
  const api=window.gyojeom,file=d.filePath,call=op=>api.operations(file,{...op,revision:x?.revision});
  const esc=s=>escape(String(s??''));
  const button=(id,title)=>`<button type="button" id="op-${esc(id)}">${esc(title)}</button>`;
  const link=(hash,title)=>({hash,title});
  const select=(id,title,options)=>`<select aria-label="${title}" id="op-${id}">${options.map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('')}</select>`;
  const num=(id,val,min=1,max=99)=>`<input aria-label="${id}" id="op-${id}" type="number" min="${min}" max="${max}" value="${val}">`;
  const el=id=>host.querySelector('#op-'+id),val=id=>el(id)?.value;
  const w=d.work,ex=w.neis_export,students=d.students;
  const studentLabel=s=>[s.student_no,s.new_student_no,s.name].filter(Boolean).join(' ');
  let x,tab=initial.tab??0,no=initial.no??students[0]?.student_no,term=1,generation=0,rows=[],times={},deskGrade=Number(w.grade)||0;
  const message=text=>{el('message').textContent=text};
  function on(id,fn,event='click'){
    const node=el(id),gen=generation;
    node?.addEventListener(event,async()=>{
      if(event==='click')node.disabled=true;
      try{await fn()}catch(e){if(gen===generation)message(e.message)}
      finally{node.disabled=false}
    });
  }
  const paint=list=>{
    rows=list;
    el('list').innerHTML=tableHTML(tab,list,esc,button)||'<p>표시할 자료가 없어요.</p>';
  };
  const tools=(html,hint='')=>{el('tools').innerHTML=(html?'<div class="tools">'+html+'</div>':'')+(hint?'<p>'+esc(hint)+'</p>':'');arrange(host,tab,el)};
  const output=async(title,format='pdf',extra=[])=>{
    const data=rows.map(row=>row.map(c=>c?.title??c));
    const res=await api.studentOutput({title,format,rows:tab===7&&data[0]?.length>3?data:[tab===9?['교실','근거','필요 수']:['항목','내용','확인 사항'],...data,...extra]});
    if(!res.canceled)message(res.error||'저장했어요.');
  };
  const checks=()=>{
    const out=[
      ['편제표',d.curriculumIssues==null?'자료 없음':'확인 필요 '+d.curriculumIssues+'건',link('#/curriculum/check','편제표 열기')],
      ['학생 자료',students.length+'명 · '+(d.credits?'상한 초과 '+d.credits.over+'명':'학점 미점검'),link('#/work/credits','학점 확인')],
      ['이동반',d.blockers.join(' · ')||(w.confirmed_at?'확정':'확정 전'),link('#/work/confirm','배정 열기')],
      ['나이스',!ex?'저장 전':ex.stale?'다시 저장 필요':ex.done.length+'/'+ex.files.length+'개 올림',{action:'changes',title:'변경 자료 보기'}],
      ['학적 변동',x.records.filter(r=>!r.done).length+'건 미처리',{action:'records',title:'변동 확인'}],
      ['교과서',x.books.base?'주문 후 변경 '+x.books.changed.length+'명':'주문 기준 없음',link('#/work/textbooks/changed','주문 자료 열기')],
      ['고사',x.exams.some(e=>e.stale)?'재배정 필요':x.exams.filter(e=>e.schedules.length).length+'회 배정',link('#/exam/assign','고사 열기')]];
    for(const [k,v] of Object.entries(times))out.push([k+'학기 시간표',v.error||(v.result?.stale?'다시 만들기':!v.result?'미작성':'충돌 '+(v.result.hard?.length??0)+'건'),link('#/timetable/classes','시간표 열기')]);
    if(w.versionWarning)out.unshift(['자동 버전',w.versionWarning.slice(0,10)+' 저장 실패 이력',link('#/work/backup','백업 확인')]);
    if(ex?.removed?.length)out.push(['삭제한 분반',ex.removed.join(', '),'나이스에서 확인']);
    return out;
  };
  const sub=id=>x.subjects.find(s=>s.id===id);
  const section=id=>x.sections.find(s=>s.id===id);
  const subjectName=s=>s.group+' · '+s.name;
  const subjectOptions=list=>list.map(s=>[s.id,subjectName(s)]);
  const mine=()=>x.assign.filter(a=>a.student_no===no);
  const assigned=()=>x.enrollment.filter(e=>e.student_no===no).map(e=>{
    const a=mine().find(y=>y.subject_id===e.subject_id);
    if(!a)return [sub(e.subject_id)?.group,sub(e.subject_id)?.name,e.joint?'공동교육과정':'배정 내역 없음'];
    const s=section(a.section_id);
    return [sub(a.subject_id)?.group,sub(a.subject_id)?.name,s?s.index+'반 · '+(s.times?.map(t=>t.block)??[s.block]).map(b=>b?String.fromCharCode(64+b)+'타임':'미배치').join(', '):'미배정'];
  });
  function studentPicker(){
    return '<input id="op-search" type="search" placeholder="학번 또는 이름" aria-label="학번 또는 이름">'+select('student','학생',students.map(s=>[s.student_no,studentLabel(s)]));
  }
  function bindPicker(update){
    el('student').value=no;
    on('student',()=>{no=val('student');update()},'change');
    on('search',()=>{
      const found=students.filter(s=>studentLabel(s).includes(val('search').trim()));
      el('student').replaceChildren(...found.map(s=>new Option(studentLabel(s),s.student_no)));
      no=found[0]?.student_no;
      if(no){message('');update()}else{paint([]);message('일치하는 학생이 없어요.')}
    },'input');
  }
  function render(){
    generation++;
    const gen=generation;
    host.classList.toggle('comparing',tab===6);
    host.innerHTML=topbar(tabs,tab,button)+'<div id="op-tools"></div><div role="status" id="op-message"></div><div class="op-list" id="op-list"></div>';
    const menu=el('menu');
    menu.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.open=false;menu.querySelector('summary').focus()}});
    menu.addEventListener('toggle',()=>{
      if(!menu.open)return;
      const close=e=>{if(!menu.contains(e.target))menu.open=false};
      const controller=new AbortController();
      document.addEventListener('pointerdown',close,{signal:controller.signal});
      menu.addEventListener('toggle',()=>controller.abort(),{once:true});
    });
    on('export',()=>{location.hash='#/work/export'});
    const go=i=>{menu.open=false;tab=i;history.replaceState(null,'','#/work/ops/'+i);render();host.closest('main')?.scrollTo(0,0)};
    tabs.forEach((_,i)=>on('tab'+i,()=>go(i)));
    if(!no)no=students[0]?.student_no;
    if([2,3,4,5].includes(tab)&&!students.length)return paint([['학생 자료','등록된 학생이 없어요.',link('#/work/upload/enroll','학생 자료 열기')]]);
    if(tab===0){
      tools('','수정할 항목을 선택하면 해당 업무로 이동해요.');
      paint(checks());on('changes',()=>go(1));on('records',()=>go(4));
    }
    if(tab===1){
      const diff=x.changes;
      tools(`<input id="op-changed" readonly value="${!ex?'이전 저장본 없음':diff.length?'변경된 분반 '+diff.length+'개':'변경 없음'}">`+(diff.some(f=>f.name)&&w.confirmed_at?button('save','변경분 저장'):''),'마지막 나이스 저장본과 비교해요. 변경된 분반은 출석부와 개인 시간표도 확인하세요.');
      paint(!ex?[['나이스','이전 저장본 없음',link('#/work/export','전체 저장하러 가기')]]:[...diff.map(f=>[f.label,f.reason+(f.affected?.length?' · '+f.affected.length+'명':''),f.name?'다시 저장':'나이스에서 확인']),...(diff.some(f=>f.affected?.length)?[['개인 시간표 확인',[...new Set(diff.flatMap(f=>f.affected))].join(', '),link('#/timetable/student','학생별 보기')]]:[]),...(ex.removed??[]).map(n=>[n,'이전 분반 삭제','나이스에서 확인']),...(!diff.length?[['나이스','분반 변경 없음',w.confirmed_at?'저장본 유지':'확정 전']]:[])]);
      on('save',async()=>{const res=await api.exportNeis(file,{...w.neis,changedOnly:true});if(!res.canceled)await refresh(res)});
    }
    if(tab===2){
      tools(studentPicker()+button('pdf','개인 자료 PDF'));
      const show=()=>{
        const s=students.find(s=>s.student_no===no),c=d.credits?.rows.find(r=>r.student_no===no),b=x.books.students.find(r=>r.student_no===no);
        const list=[['기본 정보',studentLabel(s),s.new_class?s.new_class+'반 '+s.new_number+'번':'진급 전'],...assigned(),
          ['이수학점',c?c.total+'학점 · 미확인 '+c.unknown.length+'과목':'편제표 확인 필요',c?.over?'상한 초과':'신청 포함'],
          ['교과서',x.books.subjects.filter(z=>!z.none&&b?.picks.includes(z.key)).map(z=>z.name).join(', '),b?.ordered.length?'주문 후 변경':'수령 대상']];
        for(const t of [1,2]){
          const v=times[t],cls=s.new_class?d.work.grade+'-'+s.new_class:null;
          if(!v.result||v.result.stale||v.result.hard?.length){list.push([t+'학기 시간표',v.error||(v.result?'재계산 필요':'미작성'),'']);continue}
          const sections=mine().flatMap(a=>{
            const z=section(a.section_id),u=sub(a.subject_id);
            return !z||!u||u.semester&&u.semester!==t?[]:[{subject:u.name,name:u.name+' '+z.index+'반',blocks:z.times?.map(r=>r.block)??[z.block]}];
          });
          const cells=studentCells(v,{cls,sections,grade:w.grade});
          for(let i=0;i<5;i++)list.push([t+'학기 '+'월화수목금'[i]+'요일',cells.map((r,p)=>r[i]?(p+1)+'교시 '+r[i].title:'').filter(Boolean).join(' · '),cls?'':'기준반 미연결']);
        }
        for(const e of x.exams)for(const p of e.schedules.find(z=>z.id===no)?.periods??[])list.push([p.time,p.course||p.kind,p.room+' '+p.seat+'번']);
        for(const r of x.records.filter(r=>r.no===no))list.push([r.start,r.type+' '+r.note,r.done?'완료':'처리 대기']);
        for(const r of x.log.filter(r=>r.no===no))list.push([r.at.slice(0,10),r.subject,r.from+' → '+r.to]);
        paint(list);
      };
      bindPicker(show);show();on('pdf',()=>no&&output('개인 자료 '+no));
    }
    if(tab===3){
      const locked=w.confirmed_at||d.draftSealed;
      tools((x.last?.undo&&!locked?button('undo','최근 수강 변경 되돌리기'):'')+studentPicker()+'<span id="op-options"></span>'+button('try','검토'),
        locked?'확정 상태에서는 검토만 가능해요. 변경하려면 먼저 확정을 풀어 주세요.':'같은 선택 묶음에서 최대 3단계까지 이동을 검토해요. 적용 전에 현재 버전을 저장해요.');
      const edit=async(op,title,lines,ok)=>{
        if(!await confirmBox({id:'course-edit',title,lines,ok})||!host.isConnected||generation!==gen)return;
        const r=await call(op);
        if(r.error)return message(r.error);
        if(host.isConnected)await refresh(null,{tab:3,no,notice:ok+' 완료'});
      };
      on('undo',()=>edit({kind:'undoCourse',id:x.last.id},'최근 수강 변경을 되돌릴까요?',[x.last.title,'함께 이동한 학생과 분반 정원도 복원합니다.'],'되돌리기'));
      const targets=()=>{
        const from=sub(Number(val('from')));
        el('targets').innerHTML='희망 과목'+select('to','희망 과목',subjectOptions(x.subjects.filter(s=>!s.required&&s.group===from?.group&&!x.enrollment.some(a=>a.student_no===no&&a.subject_id===s.id))));
        paint([]);on('to',()=>paint([]),'change');
      };
      const show=()=>{
        el('options').innerHTML='<label>현재 과목'+select('from','기존 과목',subjectOptions(mine().map(a=>sub(a.subject_id)).filter(s=>s&&!s.required)))+'</label><label id="op-targets"></label>';
        on('from',targets,'change');targets();
      };
      bindPicker(show);show();
      if(initial.notice){message(initial.notice);initial.notice=''}
      if(x.last)paint([['최근 변경',x.last.title,x.last.undo?{action:'affected',title:'변경 자료 보기'}:link('#/work/versions','버전 열기')]]);
      on('affected',()=>go(1));
      on('try',async()=>{
        const from=Number(val('from')),to=Number(val('to')),student=no;
        const old=sub(from),next=sub(to);
        if(!student||!old||!next)return message('배정된 과목과 변경 가능한 희망 과목을 확인하세요.');
        const res=await call({kind:'simulate',no,from,to});
        if(gen!==generation||no!==student||from!==Number(val('from'))||to!==Number(val('to')))return;
        message(res.error||'');
        if(res.error)return paint([]);
        const books=x.books.subjects.filter(b=>b.name===next.name&&b.group===next.group);
        paint([['학점',old.credit&&next.credit?old.credit+' → '+next.credit+'학점':'편제표 확인 필요',books.some(b=>b.none)?'교과서 없음':next.name+' 교과서 확인'],
          ...res.plans.map((p,i)=>[p.title,p.detail+(p.moves?' · '+p.moves:''),p.count==null?'해결안 미발견':locked?p.count+'명 추가 이동':{action:'apply'+i,title:'추가 '+p.count+'명 · 적용 검토'}]),
          ...(!res.plans.length?[['희망 과목','분반 없음',link('#/work/sections','분반 열기')]]:[])]);
        res.plans.forEach((p,i)=>on('apply'+i,()=>edit({kind:'applyCourse',no:student,from,to,mode:p.mode,section:p.section},
          '수강 변경을 적용할까요?',[student+' '+old.name+' → '+p.title,p.detail+' · 추가 이동 '+p.count+'명',p.moves,
          '변경 전 버전을 저장합니다. 변경 후 시간표·출석부·교과서·나이스를 확인하세요.',d.hasDraft?'기존 모의안은 다시 계산해야 합니다.':''].filter(Boolean),'변경 적용')));
      });
    }
    if(tab===4){
      tools(studentPicker()+select('type','변동 유형',types.map(t=>[t,t]))+'시작 <input aria-label="시작일" type="date" id="op-start"> 종료 <input aria-label="종료일" type="date" id="op-end">'+select('cls','변경할 반',Array.from({length:Math.max(1,Number(d.school?.classes?.[w.grade-1])||Math.max(0,...students.map(s=>Number(s.new_class)||0)))},(_,i)=>[i+1,(i+1)+'반']))+'<input id="op-note" placeholder="사유" maxlength="500">'+button('record','기록'),'전출·위탁 기간의 고사는 응시 대상에서 빠지고, 학급 변경은 명단에 반영돼요. 반영 전 상태는 버전에 남아요.');
      const kind=()=>{const c=val('type')==='학급 변경';el('end').closest('label').style.display=c?'none':'';el('cls').closest('label').style.display=c?'':'none'};
      kind();el('type').addEventListener('change',kind);
      const save=async op=>{
        const res=await call(op);
        if(gen!==generation)return;
        if(res.error)return message(res.error);
        if(op.type==='학급 변경')return refresh(null,{tab:4,no}); // 바뀐 반·학번을 학생 목록에 다시 읽는다
        x=res;render();
      };
      const show=()=>{
        const records=x.records.filter(r=>r.no===no);
        const pending=x.records.filter(r=>r.no!==no&&!r.done);
        const detail=r=>[r.type==='학급 변경'&&r.to?r.start+' · '+r.from+' → '+r.to:r.start+(r.end?' ~ '+r.end:r.type==='전출'?'부터':''),['전출','위탁교육'].includes(r.type)?'고사 응시 제외':'',r.note].filter(Boolean).join(' · ');
        paint([...records.map(r=>[r.type+' · '+(r.done?'완료':'처리 대기'),detail(r),{action:'done'+r.id,title:r.done?'다시 열기':'처리 완료'}]),
          ['전입·복학','기존 이수학점과 선택 과목',link('#/work/incoming','전입생 관리')],
          ['학급 변경','바뀐 학번의 나이스 변경 자료',link('#/work/ops/1','변경 자료 보기')],
          ['전출·위탁','기간 안의 고사 응시 자동 제외',link('#/exam/roster','고사 확인')],
          ['교과서','주문 수량과 수령 대상',link('#/work/textbooks','교과서 확인')],...assigned(),
          ...pending.map(r=>[r.type+' · '+r.no,r.start+' '+r.note,{action:'open'+r.id,title:'학생 확인'}])]);
        for(const r of pending)on('open'+r.id,()=>{
          if(!students.some(s=>s.student_no===r.no))return message('현재 명단에 없는 학생이에요. 이전 버전의 학번을 확인하세요.');
          no=r.no;render();
        });
        for(const r of records)on('done'+r.id,()=>save({kind:'toggle',id:r.id}));
      };
      bindPicker(show);show();
      on('record',()=>save({kind:'record',no,type:val('type'),start:val('start'),end:val('type')==='학급 변경'?'':val('end'),cls:val('cls'),note:val('note')}));
    }
    if(tab===5){
      tools(select('section','분반',x.sections.map(z=>[z.id,subjectName(sub(z.subject_id))+' '+z.index+'반']))+button('compare','재조회 엑셀 열기')+button('batch','여러 분반 대조')+button('result','결과 엑셀 저장'),'분반별 재조회 .xlsx 첫 시트에 학번 또는 반·번호가 필요해요. 여러 분반은 현재 교점 출력 파일명과 같은 이름으로 맞춰 주세요. 최초 업로드 파일을 선택하면 실제 등록 여부를 확인할 수 없어요.');
      on('result',()=>rows.length?output('나이스 대조 결과','xlsx'):message('먼저 재조회 명단을 대조하세요.'));
      on('batch',async()=>{
        message('분반별 명단을 대조하고 있어요.');
        const r=await call({kind:'batch'});
        if(gen!==generation)return;
        message(r.error||'');
        if(!r.canceled)paint(r.rows??[]);
      });
      on('section',()=>{paint([]);message('')},'change');
      on('compare',async()=>{
        const id=Number(val('section'));
        if(!val('section'))return message('분반을 먼저 만들어 주세요.');
        const r=await call({kind:'compare',section:id});
        if(gen!==generation||id!==Number(val('section'))||r.canceled)return;
        if(r.error){paint([]);return message(r.error)}
        message('');paint([['대조 결과',r.count+'행',r.rows.length+'건 확인 필요'],...r.rows]);
      });
    }
    if(tab===6)return comparison({x,host,el,on,select,button,esc,message,api});
    if(tab===7){
      const key='gyojeom.workload.'+JSON.stringify([d.school?.name,w.school_year]);
      let limits=[18,4,6];
      try{const v=JSON.parse(localStorage.getItem(key));if(Array.isArray(v)&&v.length===3&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=50))limits=v}catch{}
      tools(select('term','학기',[[1,'1학기'],[2,'2학기']])+' 기준 시수 '+num('기준',limits[0],0,50)+' 연속 '+num('연속',limits[1],0,50)+' 공강 '+num('공강',limits[2],0,50)+'<label><input id="op-only" type="checkbox"> 초과만 보기</label>'+button('report','교사별 PDF'),'연속은 인접한 수업 쌍, 공강은 첫 수업과 마지막 수업 사이의 빈 교시예요. 감독은 같은 학년도 모든 학년의 유효한 고사 배정을 합쳐 세요.');
      el('term').value=term;
      const show=()=>{
        term=+val('term');
        if(['기준','연속','공강'].some(k=>!val(k)||!el(k).checkValidity())){paint([]);return message('0~50 사이 정수를 입력하세요.')}
        message('');
        try{localStorage.setItem(key,JSON.stringify(['기준','연속','공강'].map(k=>+val(k))))}catch{message('이 PC에 기준을 저장할 수 없어요.')}
        const flags=t=>[t.hours>+val('기준')?'시수':'',t.run>+val('연속')?'연속':'',t.gaps>+val('공강')?'공강':''].filter(Boolean);
        const v=times[term],list=workload(v,x.staff.filter(e=>e.term===term).flatMap(e=>e.rows));
        const displayed=list.filter(t=>!el('only').checked||flags(t).length);
        paint(!list.length?[['시간표',v.error||(v.result?'재계산 필요':'미작성'),link('#/timetable/classes','시간표 열기')]]:
          !displayed.length?[['교사 부담','기준을 초과한 교사가 없어요.','']]:[['교사','시수','과목','연속','첫 교시','끝 교시','공강','감독','월~금'],
            ...displayed.map(t=>[t.name+(flags(t).length?' · '+flags(t).join('·')+' 초과':''),t.hours,t.subjects,t.run,t.first,t.last,t.gaps,t.staff,t.days.join(' · ')])]);
      };
      on('term',show,'change');for(const k of ['기준','연속','공강','only'])on(k,show,'input');show();on('report',()=>output('교사별 수업 부담 '+term+'학기'));
    }
    if(tab===8){
      tools('<textarea id="op-memo" placeholder="예외 사유와 다음 담당자에게 전달할 내용" maxlength="4000"></textarea>'+button('handoff','인수인계 자료 저장'),'엑셀에 현재 점검 결과, 분반 기준, 교사 시수와 입력한 전달 사항을 담아요.');
      paint([['학교 설정',[d.school?.name,d.school?.kind,d.title].filter(Boolean).join(' · '),(d.school?.classes??[]).join(' / ')+'학급'],
        ['편성 자료','학생 '+students.length+'명 · 분반 '+x.sections.length+'개',w.confirmed_at||'확정 전'],...checks(),
        ...x.sections.map(s=>[subjectName(sub(s.subject_id)),s.index+'반','정원 '+(s.max_size??'미지정')]),
        ...x.records.filter(r=>!r.done).map(r=>[r.type,r.start+' '+r.note,r.no+' 처리 대기']),
        ...[1,2].flatMap(t=>workload(times[t],[]).map(r=>[t+'학기 교사',r.name,r.hours+'시수']))]);
      on('changes',()=>go(1));on('records',()=>go(4));
      on('handoff',()=>output(d.title+' 인수인계','xlsx',[['전달 사항',val('memo'),'']]));
    }
    if(tab===9){
      // 책걸상 필요 수 (피그마 584:23817, lib/desks.js). 학년 단추 0은 전체, 처음은 이 작업의 학년. 특별실은 고른 학년이 쓰는 것만 그 학년 인원으로
      const k=x.desks,g=deskGrade;
      tools(button('desks','엑셀 저장'),'일반 교실은 반 인원과 그 학년 이동반 분반 중 큰 수, 특별실은 그 실을 쓰는 분반 중 가장 큰 수예요.');
      el('tools').insertAdjacentHTML('afterbegin','<div class="ops-seg" role="group" aria-label="학년">'+['전체','1학년','2학년','3학년'].map((s,i)=>'<button type="button" data-grade="'+i+'" aria-pressed="'+(i===g)+'">'+s+'</button>').join('')+'</div>');
      const classes=k.classes.filter(c=>!g||c.grade===g);
      const rooms=k.rooms.map(r=>{const uses=r.uses.filter(u=>!g||u.grade===g);return {...r,uses,need:g?Math.max(0,...uses.map(u=>u.n)):r.need}}).filter(r=>!g||r.uses.length);
      const list=[...classes.map(c=>[c.name,'반 '+c.students+'명'+(c.mobile?' · 이동반 최대 '+c.mobile+'명':''),c.need+'개']),
        ...rooms.map(r=>[r.name+(r.count>1?' ('+r.count+'실)':''),r.uses.map(u=>u.text).join(' · ')||'쓰는 과목 없음 · 시간표 조건에서 과목별 특별실을 정해요',r.need?r.need+'개'+(r.count>1?' × '+r.count+'실':''):'–'])];
      const total=classes.reduce((a,c)=>a+c.need,0)+rooms.reduce((a,r)=>a+r.need*r.count,0);
      paint(list.length?[...list,['합계','일반 교실 '+classes.length+'실 · 특별실 '+rooms.reduce((a,r)=>a+r.count,0)+'실',total+'개']]:[['책걸상','학생 자료와 학급 수를 먼저 확인하세요','']]);
      for(const b of host.querySelectorAll('[data-grade]'))b.onclick=()=>{deskGrade=Number(b.dataset.grade);render()};
      on('desks',()=>output(d.title+' 책걸상 필요 수 '+(g?g+'학년':'전체'),'xlsx'));
    }
  }
  host.textContent='운영 자료를 확인하고 있어요.';
  try{
    [x,times[1],times[2]]=await Promise.all([call({}),...[1,2].map(term=>api.timetableTask(file,'get',{term}))]);
    if(x.error)throw Error(x.error);
    if(host.isConnected)render();
  }catch(e){host.textContent='운영 자료를 열지 못했어요. '+e.message}
}