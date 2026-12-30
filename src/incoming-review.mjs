import {term,verdict,forecastView} from './incoming-forecast.mjs';
import {options} from './incoming-match.mjs';
export function reviewView(row,r,esc){
  const f=row.forecast;
  return '<div class="inc-bar"><h2>이수 검토 · '+esc(r.no+' '+r.studentName)+'</h2><button data-do="edit">전적교 자료 수정</button></div>'+
    '<div class="inc-summary"><b>졸업 학점 전망　'+verdict(f.possible)+'</b><div>교과 '+f.finalTotal+' / '+f.required+'　 창체 '+f.cca+' / '+f.ccaRequired+'　 국·수·영 '+f.finalKme+(f.limit==null?' · 상한 미적용':' / '+f.limit+(f.finalKme>f.limit?' · '+(f.finalKme-f.limit)+' 초과':''))+'　 총 '+(f.finalTotal+f.cca)+'학점'+(f.totalGap?' · '+f.totalGap+' 부족':'')+'</div></div>'+
    '<p>편제표와 수강신청을 기준으로 한 예상치입니다. 실제 개설과 시간표, 학점 인정 여부는 별도로 확인하세요.</p>'+
    (f.missed.length?'<p class="inc-warn">공통과목 확인 '+f.missed.length+'건 · '+f.missed.map(x=>esc(x.name)).join(', ')+'</p>':'')+
    [...f.uncertain,...row.warnings].map(n=>'<p class="inc-warn">'+esc(n)+'</p>').join('')+
    forecastView(f,esc)+'<details><summary>본교 과목별 이수 확인 ('+f.controls.length+')</summary><p>직접 확인한 과목만 현재 이수학점에 들어갑니다. 변경 후 저장하면 다시 계산합니다.</p>'+
    f.controls.map((x,i)=>'<label class="inc-line">'+term(x.sem)+' · '+esc(x.source)+' · '+esc(x.name)+' '+x.credit+'학점<select data-control="'+i+'">'+
      options(['예정','이수 확인','제외'],r.done.includes(x.id)?'이수 확인':r.skip.includes(x.id)?'제외':'예정',esc)+'</select></label>').join('')+'</details>'+
    (r.note?'<h3>추가 이수 계획 및 검토 의견</h3><p>'+esc(r.note)+'</p>':'');
}
