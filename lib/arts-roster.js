const checkArts = require('./arts-check');
const {letter} = require('./time-sheet');

function courseLabel({name, section, width}) {
  if (!section) return name + ' (미배정)';
  const blocks = section.times ? section.times.map(t => t.block) : [section.block];
  const time = blocks.length && blocks.every(b => b >= 1 && b <= 26) ? letter(section, width) : '타임 미배치';
  return name + ' · ' + (section.index ? section.index + '반 ' : '') + time;
}

// 팝업과 파일에 동일한 순서, 과목, 검증 상태를 사용한다. 예상 배정은 작업 파일에 쓰지 않는다.
function roster({doc, pending}, policy, simulation) {
  const required = policy.decision === 'required';
  const {rows, report, available} = checkArts.details(doc, pending, required);
  if (!rows) return {error:report.wait};
  const sources = available.map((has, i) => !has ? '배정 전' : pending.includes(i+1) ? '예상' : simulation ? '모의안' : '저장');
  const status = required ? (report.wait ? '검증 대기' : '') : policy.decision === 'off' ? '검증 제외' : '기준 미정';
  const summary = '전체 ' + rows.length + '명 · ' + (status || [
    '음악 → 미술 ' + report.musicFirst + '명', '미술 → 음악 ' + report.artFirst + '명', '확인 필요 ' + report.issues.length + '명'
  ].join(' · '));
  const notes = [required ? report.wait : policy.reason];
  if (sources.includes('예상')) notes.push('예상 배정이 포함돼요. 배정을 저장한 뒤 다시 확인해 주세요.');
  if (sources.includes('모의안')) notes.push('모의안의 학생 배정이에요. 적용 후 다시 확인해 주세요.');
  return {
    title:policy.year+'학년도 '+policy.grade+'학년', sources, summary, note:notes.filter(Boolean).join(' '),
    verified:!status,
    rows:rows.map(({no, name, terms, reasons}) => ({
      no:String(no), name:name ?? '',
      terms:terms.map((classes,i) => classes.map(courseLabel).join('\n') ||
        (!available[i] ? '배정 전' : required ? '미배정' : '배정 없음')),
      issue:!!reasons.length, result:status || reasons.join(' · ') || '정상'
    })).sort((a,b) => a.no.localeCompare(b.no,'ko',{numeric:true}))
  };
}

function workbook(data) {
  const ExcelJS = require('exceljs');
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('음악·미술 학생별 명단', {
    views:[{state:'frozen',ySplit:3}], pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}
  });
  sheet.columns = [15,18,42,42,26].map(width => ({width}));
  const fill = argb => ({type:'pattern',pattern:'solid',fgColor:{argb}});
  sheet.mergeCells('A1:E1');
  sheet.getCell('A1').value = data.title + ' 음악·미술 학생별 명단';
  sheet.getCell('A1').font = {bold:true,size:14,color:{argb:'FFFFFFFF'}};
  sheet.getCell('A1').fill = fill('FF304895');
  sheet.getRow(1).height = 29;
  sheet.mergeCells('A2:E2');
  sheet.getCell('A2').value = [data.summary,data.note].filter(Boolean).join('\n');
  sheet.getCell('A2').alignment = {vertical:'middle',wrapText:true};
  sheet.getRow(2).height = data.note ? 48 : 24;
  const header = sheet.addRow(['학번','이름',...data.sources.map((s,i) => (i+1)+'학기 ('+s+')'),'검증 결과']);
  header.height = 24;
  header.eachCell(cell => {
    cell.font = {bold:true,color:{argb:'FF203866'}};
    cell.fill = fill('FFE5EDFF');
    cell.alignment = {vertical:'middle',horizontal:'center'};
  });
  for (const r of data.rows) {
    const row = sheet.addRow([r.no,r.name,...r.terms,r.result]);
    row.alignment = {vertical:'middle',wrapText:true};
    row.getCell(1).numFmt = '@';
    if (r.issue) {
      row.getCell(5).fill = fill('FFFFEDE7');
      row.getCell(5).font = {bold:true,color:{argb:'FFAB3625'}};
    }
  }
  sheet.autoFilter = 'A3:E'+sheet.rowCount;
  sheet.pageSetup.printTitlesRow = '1:3';
  return book;
}

module.exports = {roster, workbook};
