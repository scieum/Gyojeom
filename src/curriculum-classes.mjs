export function bindClasses(file,before){
  const input=document.querySelector('#cur-classes'), save=document.querySelector('#cur-save');
  if(!input||!save)return;
  const status=document.querySelector('#cur-save-state');
  input.oninput=()=>{status.textContent='변경 사항 있음';input.setCustomValidity('')};
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save.click()}};
  save.onclick=async()=>{
    const value=input.value.trim();
    if(value && !/^(?:[1-9]|[12][0-9]|30)$/.test(value)){
      input.setCustomValidity('학급수는 1~30 사이 정수로 넣거나 비워 주세요.');input.reportValidity();return;
    }
    input.disabled=save.disabled=true;
    try{
      const n=value?Number(value):null;
      const res=await window.gyojeom.saveClasses(file,n,before);
      if(!res.error)before=n;
      status.textContent=res.error||'저장 완료';
    }catch(e){status.textContent=e.message}
    finally{input.disabled=save.disabled=false}
  };
}