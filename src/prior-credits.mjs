export function priorBox(c,error,esc,btn){
  if(!c.prior.length)return '';
  return '<div id="credits-prior" class="mb-4"><h2>지난 학년도 수강신청</h2><p class="text-xs my-2">학교 지정 과목은 자동으로 포함해요. 같은 학년의 같은 과목은 한 번만 계산해요.</p>'+
    (error?'<p role="alert" id="credits-prior-error" class="text-red-700">'+esc(error)+'</p>':'')+
    c.prior.map(p=>'<div class="mb-2 rounded-xl border border-[#e0e0e0] bg-white px-4 py-3"><div class="flex flex-wrap gap-2 items-center"><b>'+p.grade+'학년 때 · '+p.year+'학년도</b>'+
    [1,2,0].filter(t=>!p.files.some(f=>(f.term??0)===t)).map(t=>'<button class="'+btn+'" data-prior="'+p.grade+'" data-term="'+t+'">'+(t?t+'학기':'통합')+(p.files.length?' 추가 올리기':' 파일 고르기')+'</button>').join('')+'</div>'+
    p.files.map(f=>'<div class="flex items-center gap-3 mt-2"><strong>'+(f.term?f.term+'학기':'통합')+'</strong><span class="truncate">'+esc(f.file)+'</span><span>학생 '+f.matched+'명 이어 붙임</span><button class="ml-auto" data-prior="'+p.grade+'" data-term="'+(f.term||0)+'">다시 올리기</button><button data-prior-remove="'+p.grade+'" data-term="'+(f.term||0)+'">지우기</button></div>'+
    (f.unmatched.length?'<details class="mt-1"><summary class="cursor-pointer text-orange-700">'+f.unmatched.length+'명 못 찾음 · 사유 보기</summary><p>전학·자퇴 여부는 학적에서 확인하세요.</p>'+f.unmatched.map((u,i)=>'<p>'+esc(u.no)+' '+esc(u.name)+' · '+esc(f.reasons?.[i]||'기존 자료 · 다시 올리면 사유를 확인할 수 있어요')+'</p>').join('')+'</details>':'')).join('')+'</div>').join('')+'</div>';
}