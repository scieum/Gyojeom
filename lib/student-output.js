const {BrowserWindow,dialog}=require('electron');
const fs=require('node:fs');
const ExcelJS=require('exceljs');
const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
module.exports=async function output(event,{title,rows,format,kind}) {
  const receipt=kind==='book-receipt' && format==='pdf';
  if(!receipt && (!['pdf','xlsx'].includes(format)||!Array.isArray(rows)||!rows.length))return {error:'표를 확인해 주세요.'};
  const name=String(title).replace(/[\\/:*?"<>|]/g,' ').slice(0,100);
  const pick=await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender),{defaultPath:name+'.'+format,filters:[{name:format.toUpperCase(),extensions:[format]}]});
  if(pick.canceled||!pick.filePath)return {canceled:true};
  if(receipt){
    const bytes=await event.sender.printToPDF({pageSize:'A4',preferCSSPageSize:true,printBackground:true});
    fs.writeFileSync(pick.filePath,bytes);
  }else if(format==='xlsx'){
    const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('전체',{views:[{state:'frozen',xSplit:2,ySplit:1}]});
    sheet.addRows(rows);
    sheet.getRow(1).font={bold:true};
    sheet.columns.forEach((c,i)=>{c.width=i<3?14:27;c.alignment={wrapText:true,vertical:'middle'}});
    sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:rows[0].length}};
    await book.xlsx.writeFile(pick.filePath);
  }else{
    const pdf=new BrowserWindow({show:false,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true}});
    try{
      const line=(r,tag)=>'<tr>'+r.map(c=>'<'+tag+'>'+escape(c)+'</'+tag+'>').join('')+'</tr>';
      const html='<!doctype html><meta charset="utf-8"><style>body{font:13px "Malgun Gothic";color:#172443}h1{font-size:21px;margin:20px 0}table{width:100%;border-collapse:collapse;table-layout:fixed}th{background:#edf2ff}td,th{border:1px solid #cbd5e1;text-align:center;white-space:pre-line;padding:9px 3px;overflow-wrap:anywhere}tr{break-inside:avoid}</style><h1>'+escape(title)+'</h1><table><thead>'+line(rows[0],'th')+'</thead><tbody>'+rows.slice(1).map(r=>line(r,'td')).join('')+'</tbody></table>';
      await pdf.loadURL('data:text/html;charset=UTF-8,'+encodeURIComponent(html));
      const bytes=await pdf.webContents.printToPDF({pageSize:'A4',printBackground:true});
      fs.writeFileSync(pick.filePath,bytes);
    }finally{pdf.destroy()}
  }
  return {ok:true};
};
