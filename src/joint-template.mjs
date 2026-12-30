export function bindTemplate(){
  const button=document.querySelector('#joint-template');
  button.onclick=async()=>{
    const r=await window.gyojeom.jointTemplate();
    if(r.error)window.ask({message:r.error});
  };
}