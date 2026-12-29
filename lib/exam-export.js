const {Workbook}=require('exceljs');
const {check}=require('./ranking');
const {reportNames,reportPages,examTitle}=require('./exam-reports.mjs');

function reportBook(data,{kind,id}){
  check(Object.hasOwn(reportNames,kind)&&data.slots.length,'먼저 실을 배정해 주세요.');
  const pages=reportPages(data,kind).filter(p=>id==null||p.id===id);
  check(pages.length>0,'출력할 명단과 배정을 다시 확인해 주세요.');
  const wb=new Workbook();
  const title=examTitle(data,kind)+' '+reportNames[kind];
  const ink='FF213960';
  function style(row,heading){
    row.height=heading?34:32;
    row.eachCell(cell=>{
      cell.font={name:'맑은 고딕',size:11,bold:heading,color:{argb:heading?'FFFFFFFF':ink}};
      cell.alignment={horizontal:'center',vertical:'middle',wrapText:true};
      cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:heading?ink:row.number%2?'FFF0F5FC':'FFFFFFFF'}};
      cell.border={bottom:{style:'thin',color:{argb:'FFD9E3F1'}}};
    });
  }
  let ws;
  for(const [i,page] of pages.entries()){
    const overview=page.id==='all'&&kind==='teachers';
    if(i===0||kind!=='student'){
      ws=wb.addWorksheet(overview?'교사별 전체 일정':kind==='student'?reportNames[kind]:page.label,{pageSetup:{
        paperSize:9,fitToPage:true,fitToWidth:overview?Math.max(1,Math.ceil((page.columns.length-1)/6)):1,fitToHeight:0,
        orientation:overview||page.columns.length>6?'landscape':'portrait',horizontalCentered:true,
        margins:{left:0.35,right:0.35,top:0.5,bottom:0.5,header:0.2,footer:0.2}
      }});
      ws.columns=page.widths.map(width=>({width}));
      ws.headerFooter.oddFooter='&C&P / &N';
      if(kind!=='student'){
        const top=page.groups?4:3; // 감독 일람표는 교시 줄 + 역할 줄, 머리글이 두 줄
        ws.pageSetup.printTitlesRow='1:'+top;
        ws.views=[{state:'frozen',xSplit:overview||page.groups?1:0,ySplit:top}];
        if(overview)ws.pageSetup.printTitlesColumn='A:A';
      }
    }
    const row=ws.addRow([overview?title:kind==='teachers'?examTitle(data,kind)+' 당일 감독표':title]);
    ws.mergeCells(row.number,1,row.number,page.columns.length);
    row.height=36;
    row.getCell(1).font={name:'맑은 고딕',bold:true,size:16,color:{argb:ink}};
    row.getCell(1).alignment={vertical:'middle'};
    const sub=ws.addRow([page.label]);
    ws.mergeCells(sub.number,1,sub.number,page.columns.length);
    sub.height=28;
    sub.getCell(1).font={name:'맑은 고딕',bold:true,size:13,color:{argb:'FF2859AD'}};
    if(page.groups){ // 교시(과목) 줄: 역할 칸 수만큼 합친다
      const cells=page.groups.flatMap(g=>[g.text,...Array(g.span-1).fill(null)]);
      const head=ws.addRow(cells);
      style(head,true);
      let col=1;
      for(const g of page.groups){if(g.span>1)ws.mergeCells(head.number,col,head.number,col+g.span-1);col+=g.span;}
    }
    style(ws.addRow(page.columns),true);
    const first=ws.rowCount+1;
    for(const values of page.rows)style(ws.addRow(values),false);
    for(const m of page.merges??[])if(m.rows>1)ws.mergeCells(first+m.row,m.col+1,first+m.row+m.rows-1,m.col+1); // 복도감독이 맡은 고사실들
    if(overview)ws.autoFilter={from:{row:3,column:1},to:{row:ws.rowCount,column:page.columns.length}};
    if(kind==='student'&&i<pages.length-1)ws.lastRow.addPageBreak();
  }
  return {book:wb,filename:title+(id==null?'':' '+(kind==='student'?'개인':pages[0].label))+'.xlsx'};
}
module.exports={reportBook};
