const ExcelJS=require('exceljs');
const {TYPES}=require('./joint');
const {OPTIONS}=require('./curriculum');
module.exports=function template(){
  const book=new ExcelJS.Workbook(), sheet=book.addWorksheet('공동교육과정 입력',{views:[{state:'frozen',ySplit:1,xSplit:2}]}), help=book.addWorksheet('작성 안내');
  const fields=['학번','이름','과목','종류','교과(군)','학점','개설(거점)학교','요일','교시'];
  sheet.columns=fields.map((header,i)=>({header,width:[14,16,28,28,30,10,25,12,24][i]}));
  sheet.getColumn(1).numFmt='@';
  sheet.autoFilter='A1:I1';
  help.columns=[{header:'항목',width:23},{header:'작성 방법',width:90}];
  help.addRows([['입력 위치','첫 시트 2행부터 학생 한 명의 한 과목을 한 줄씩 입력하세요.'],['필수 항목','학번, 이름, 과목, 종류, 교과(군), 학점을 입력하세요. 학번은 숫자 4~6자리입니다.'],['선택 항목','개설(거점)학교, 요일, 교시를 적을 수 있습니다. 예시  수 / 7~8교시'],['업로드','학생 자료 → 공동교육과정에서 파일을 선택하고 확인 후 반영하세요.'],['중복','같은 학번과 과목이 이미 있으면 추가하지 않습니다.']]);
  for(const [col,options] of [['D',TYPES],['E',OPTIONS.category],['H',['월','화','수','목','금','토','일']]]){
    const formulae=['"'+options.join(',')+'"'];
    sheet.dataValidations.add(col+'2:'+col+'2001',{type:'list',allowBlank:true,formulae,showErrorMessage:true,error:'목록에서 선택하세요.'});
  }
  sheet.dataValidations.add('F2:F2001',{type:'whole',operator:'between',formulae:[1,20],showErrorMessage:true,error:'1~20 사이 정수를 입력하세요.'});
  for(const ws of [sheet,help]){
    ws.getRow(1).height=28;
    ws.getRow(1).eachCell(c=>{c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF354E99'}};c.font={bold:true,color:{argb:'FFFFFFFF'}};c.alignment={vertical:'middle',horizontal:'center'}});
  }
  return book;
};