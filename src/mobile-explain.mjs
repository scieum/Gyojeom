import { explain } from './mobile-ai.mjs';
export function mount(root,r,ctx){
 const a=r.preview[0], b=r.preview.at(-1);
 const note=document.createElement('p');
 note.textContent='한 행은 같은 학생들이 이동하는 순서예요. 1반은 '+a.course+'('+a.left+')와 '+r.pe+'('+a.right+')를 들어요. '+(a.right!==b.right?r.preview.length+'반은 '+r.pe+' 수업이 '+b.right+'에 배치돼요. ':'')+'교시는 각 타임 안에서의 순서예요. 예를 들어 A타임이 월요일 2~3교시와 목요일 5~6교시라면 앞 두 시간은 월요일, 뒤 두 시간은 목요일에 진행해요. 실제 요일은 주간 배치에서 확인하세요.';
 root.querySelector('table').before(note);
 const ask=document.createElement('button'),answer=document.createElement('output');
 ask.type='button';ask.className=ctx.btnGhost;ask.textContent='AI로 시간표 설명 보기';
 root.append(ask,answer);
 ask.onclick=async()=>{ask.disabled=true;try{await explain(r,ctx,answer)}catch(e){answer.textContent=e.message}finally{ask.disabled=false}};
}
