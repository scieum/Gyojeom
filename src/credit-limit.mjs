import {showLimit} from './credit-dialog.mjs';
export function bindLimits(c,esc){
  document.querySelectorAll('.credit-limit').forEach((button,i)=>{
    const r=c.rows[i];
    button.title='공동교육과정 반영 전후 계산 보기';
    button.onclick=()=>showLimit(c,r,esc);
  });
}
