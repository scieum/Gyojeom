import {sendBox,send} from './ai.mjs';
export async function explain(r,ctx,out){
 const list=await window.gyojeom.ai('usage');
 const key=(list.find(x=>!x.limit)||list[0])?.key;
 if(!key){out.innerHTML='<a href="#/settings/ai">AI 연결하기</a>';return}
 const text='교사에게 다음 이동반 표의 분반별 수업 순서, 주간 시간표에 넣는 방법, 교사 동시 수업 확인 방법을 한국어로 설명해 주세요. 타임 안의 순번과 실제 교시를 구분하고 가상 예시는 예시로 표시하세요. '+JSON.stringify({연결과목:r.pe,분반:r.preview.map(({course,left,right})=>({course,left,right}))});
 if(!await sendBox({...ctx,key,text,purpose:'이동반 시간표 설명',count:r.preview.length+'개 분반 · 과목과 타임만 전송'}))return;
 out.textContent='시간표를 설명하고 있어요…';
 const a=await send(text);
 out.textContent=a.answer||a.error||'사용 한도를 확인한 뒤 다시 시도해 주세요.';
}
