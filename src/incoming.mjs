import {options,matches,courseLine} from './incoming-match.mjs';
import {reviewView} from './incoming-review.mjs';
const css=document.createElement('link');
css.rel='stylesheet';css.href=new URL('./incoming.css',import.meta.url);document.head.append(css);
let focusNo;
export function focusStudent(no){focusNo=no}
export async function openIncoming({app,file,esc,btn,btnGhost,workHeader,confirmBox}){
  let data,r,review,dirty=false,busy=false,query='';
  const active=()=>location.hash==='#/work/incoming';
  const $=s=>app.querySelector(s);
  const call=async(action,input={})=>{
    const result=await window.gyojeom.incoming(file,action,{...input,revision:data?.revision});
    if(result.error)throw Error(result.error);
    return result;
  };
  const saved=s=>data.list.find(x=>x.no===s.no&&x.studentName===s.name);
  const students=()=>data.students.filter(s=>(s.no+' '+s.name).includes(query.trim())).sort((a,b)=>Number(!!saved(b))-Number(!!saved(a)));
  const button=(k,label)=>'<button data-do="'+k+'">'+label+'</button>';
  function roster(){
    $('#inc-list').innerHTML=students().map(s=>'<button data-no="'+esc(s.no)+'" aria-pressed="'+(s.no===r.no)+'">'+esc(s.no+'　'+s.name)+(saved(s)?'<small>등록</small>':'')+'</button>').join('')||'<p>검색 결과가 없습니다.</p>';
  }
  function lines(){
    $('#inc-rows').innerHTML=r.rows.map((x,i)=>courseLine(data,x,i,esc)).join('')||'<tr><td colspan="8">과목을 추가하거나 엑셀에서 복사한 행을 붙여넣으세요.</td></tr>';
    $('#inc-count').textContent='인정 '+r.rows.filter(x=>x.status==='인정').reduce((n,x)=>n+x.credit,0)+'학점 · 검토 중 '+r.rows.filter(x=>x.status==='검토 중').length+'과목';
  }
  function form(){
    const field=(label,k,list)=>'<label>'+label+'<select data-field="'+k+'">'+options(list,r[k],esc)+'</select></label>';
    return '<div class="inc-bar"><h2>전적교 이수학점</h2><b>'+esc(r.no+'　'+r.studentName)+'</b></div>'+
      '<div class="inc-fields"><label>전적교<input data-field="school" maxlength="100" placeholder="학교명 입력" value="'+esc(r.school)+'"></label>'+
      field('전입 학년','grade',[1,2,3].slice(0,data.grade))+field('학기','term',[1,2])+field('교육과정','curriculum',['2022 개정','2015 개정','기타'])+'</div>'+
      '<div class="inc-bar"><h3>전적교 이수 과목</h3>'+button('template','양식 받기')+button('import','엑셀 불러오기')+button('paste','붙여넣기')+button('add','+ 과목 추가')+'</div>'+
      '<div id="inc-paste" hidden><textarea placeholder="학년 · 학기 · 교과군 · 과목명 · 학점 · 인정 상태 · 본교 인정 과목 순으로 엑셀에서 복사하세요."></textarea>'+button('append','행 추가')+'</div>'+
      '<div class="inc-grid"><table><thead><tr>'+['학년','학기','교과군','과목명','학점','인정 상태','본교 인정 과목',''].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody id="inc-rows"></tbody></table></div>'+
      '<div class="inc-bar"><b id="inc-count"></b><label>전적교 창체 학점 <input type="number" min="0" max="100" data-field="cca" value="'+r.cca+'"></label></div>'+
      '<p>인정 과목만 합산합니다. 이름이 다른 과목을 동일 과목으로 인정할 때만 본교 과목을 지정하세요.</p>'+
      '<h3>추가 이수 계획 및 검토 의견</h3><textarea data-field="note" maxlength="3000" placeholder="보충 이수 방법과 확인할 내용을 기록하세요.">'+esc(r.note)+'</textarea>'+
      (saved({no:r.no,name:r.studentName})?button('remove','전입생 등록 삭제'):'');
  }
  let dispose=()=>{};
  function draw(msg=''){
    dispose();
    if(!active())return;
    const action=(review&&!dirty?'<button class="'+btnGhost+'" data-do="export">검토표 저장</button>':'')+
      '<button class="'+btn+'" data-do="save">저장 후 검토</button>';
    app.innerHTML='<section class="gyo-full">'+workHeader('학생 자료',{action})+
      '<div class="inc"><aside><h3>학생 선택</h3><input id="inc-query" placeholder="이름 또는 학번 검색" value="'+esc(query)+'"><div id="inc-list"></div></aside>'+
      '<article><div role="alert">'+esc(msg)+'</div>'+(review?reviewView(review,r,esc):form())+'</article></div></section>';
    roster();if(!review)lines();
    const root=$('.inc').parentElement;
    const leave=async e=>{
      const a=e.target.closest('a[href^="#"]');
      if(!root.isConnected){document.removeEventListener('click',leave,true);return}
      if(!dirty||!a)return;
      e.preventDefault();e.stopPropagation();
      if(await confirmBox({title:'저장하지 않은 변경을 버릴까요?',ok:'이동'})){
        dirty=false;location.hash=a.hash;
      }
    };
    document.addEventListener('click',leave,true);
    dispose=()=>{document.removeEventListener('click',leave,true);window.removeEventListener('hashchange',dispose)};
    window.addEventListener('hashchange',dispose,{once:true});
    root.oninput=e=>{
      const x=e.target,k=x.dataset.key,f=x.dataset.field;
      if(x.id==='inc-query'){query=x.value;roster();return}
      if(f)r[f]=['grade','term','cca'].includes(f)?Number(x.value):x.value;
      if(k){
        const tr=x.closest('tr'),item=r.rows[tr.dataset.index];
        item[k]=['grade','term','credit'].includes(k)?Number(x.value):x.value;
        if(k==='category'){item.match='';tr.querySelector('[data-key=match]').innerHTML=matches(data,item,esc)}
        if(k==='status'||k==='credit')$('#inc-count').textContent='인정 '+r.rows.filter(y=>y.status==='인정').reduce((n,y)=>n+y.credit,0)+'학점 · 검토 중 '+r.rows.filter(y=>y.status==='검토 중').length+'과목';
      }
      if(x.hasAttribute('data-control')){
        const id=review.forecast.controls[x.dataset.control].id;
        r.skip=r.skip.filter(v=>v!==id);r.done=r.done.filter(v=>v!==id);
        if(x.value==='이수 확인')r.done.push(id);
        if(x.value==='제외')r.skip.push(id);
        $('[data-do=export]')?.remove();
        $('[role=alert]').textContent='저장 후 검토를 누르면 변경 사항을 반영합니다.';
      }
      dirty=true;
    };
    root.onclick=async e=>{
      const b=e.target.closest('button');if(!b||busy)return;
      const op=b.dataset.do;
      busy=true;root.inert=true;
      try{
        if(b.dataset.no){
          if(dirty&&!await confirmBox({title:'저장하지 않은 변경을 버릴까요?',ok:'학생 변경'}))return;
          await select(data.students.find(s=>s.no===b.dataset.no));return;
        }
        if(op==='edit'){review=null;draw();return}
        if(op==='paste'){$('#inc-paste').hidden=!$('#inc-paste').hidden;return}
        if(op==='remove'){
          if(!await confirmBox({title:'전입생 등록을 삭제할까요?',lines:['전적교 이수 내역과 검토 의견이 삭제됩니다. 학생 명단은 유지됩니다.'],ok:'등록 삭제'}))return;
        }
        if(op==='save'||op==='remove'){
          await call(op,r);data=await call('get');
          await select({no:r.no,name:r.studentName},op==='save'&&!data.year?'저장했습니다. 편제표를 등록하면 전망을 볼 수 있습니다.':'');return;
        }
        if(op==='template'||op==='export'){
          if((await call(op,r)).ok)$('[role=alert]').textContent='엑셀 파일을 저장했습니다.';return;
        }
        if(op==='add')r.rows.push({grade:1,term:1,category:data.categories[0],subject:'',credit:0,status:'검토 중',match:''});
        else if(b.hasAttribute('data-remove'))r.rows.splice(+b.dataset.remove,1);
        else if(op==='append'||op==='import'){
          const input=$('#inc-paste textarea');
          const result=await call(op==='append'?'paste':'import',{text:input.value});
          if(!result.rows)return;
          r.rows.push(...result.rows);input.value='';$('#inc-paste').hidden=true;
        }else return;
        dirty=true;lines();$('[role=alert]').textContent='';

      }catch(err){if(root.isConnected){$('[role=alert]').textContent=err.message;$('article').scrollTop=0}}
      finally{root.inert=false;busy=false;
        if(root.isConnected&&op==='add')$('#inc-rows tr:last-child [data-key=subject]')?.focus();
        if(root.isConnected&&op==='paste')$('#inc-paste textarea')?.focus();
      }
    };
  }
  async function select(s,msg){
    const old=saved(s);
    r=old?structuredClone(old):{no:s.no,studentName:s.name,grade:data.grade,term:1,school:'',curriculum:data.year<2025?'2015 개정':'2022 개정',rows:[],cca:0,note:'',done:[],skip:[]};
    review=old?(await call('review',r)).row:null;dirty=false;draw(msg);
  }
  try{
    data=await call('get');if(!active())return;
    const s=data.students.find(x=>x.no===focusNo)||students()[0];focusNo=null;
    if(s)await select(s);
    else app.innerHTML='<section class="gyo-full">'+workHeader('학생 자료')+appearance.empty('incoming-empty','학생 명단을 먼저 등록해 주세요','수강신청 결과를 올리면 학생을 선택해 전적교 이수학점을 입력할 수 있어요.','#/work/upload/enroll','수강신청 결과 올리기','upload')+'</section>';
  }catch(err){if(active())app.textContent=err.message}
}
