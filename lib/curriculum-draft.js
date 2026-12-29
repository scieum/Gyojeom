const c = require('./curriculum');

// 다른 양식 편제표 읽기 (decisions 29 ④, 피그마 'AI 기능 (12-29)' 4번)
// AI 답(JSON)을 교점 편제표 초안으로 바꾼다. 과목마다 교점의 과목 검사(validateSubject)를 그대로 거친다.
// 목록에 없는 값은 과목 목록에서 찾아 고치고, 고친 칸과 AI가 자신 없다고 한 칸은 '확인할 칸'으로 남긴다.
const FIELDS = ['category', 'type', 'name', 'credit', 'sems'];
const int = (v) => (Number.isInteger(Number(v)) ? Number(v) : NaN);

function draftFromAi(answer, entryYear, fileName) {
  let json;
  try { json = JSON.parse(String(answer).match(/\{[\s\S]*\}/)?.[0] ?? ''); } catch { json = null; }
  if (!json || !Array.isArray(json.subjects)) throw new Error('AI 답을 편제표로 읽지 못했어요. 다시 해 주세요.');
  const draft = { ...c.emptyCurriculum(entryYear), source_file: `${fileName} (AI가 읽음)`, groups: [], subjects: [] };
  const skipped = [];
  for (const g of Array.isArray(json.groups) ? json.groups : []) {
    const name = String(g?.name ?? '').trim();
    const [sem, min, max, credits] = [g.sem, g.min, g.max, g.credits].map(int);
    if (!name || draft.groups.some((x) => x.name === name)) continue;
    if (!(sem >= 0 && sem <= 5) || !(min >= 1) || !(max >= min) || !(credits >= 1)) { skipped.push(`${name}: 그룹의 학기·택·학점을 읽지 못했어요`); continue; }
    draft.groups.push({ name, label: '학생선택', min, max, credits, sem });
  }
  const unsure = {};
  for (const s of json.subjects) {
    const name = String(s?.name ?? '').trim();
    const marks = new Set((Array.isArray(s?.unsure) ? s.unsure : []).filter((f) => FIELDS.includes(f)));
    const known = c.OPTIONS.subjects.find((x) => x.name === name);
    let { category, type } = s ?? {};
    if (![...c.OPTIONS.category, ...c.OPTIONS.specialCategory].includes(category)) { category = known?.category; marks.add('category'); } // 전문 교과(계열·직업 교과(군))도 받는다
    if (![...c.OPTIONS.type, ...c.OPTIONS.specialType].includes(type)) { type = known?.type ?? '일반선택'; marks.add('type'); }
    const sems = Array.isArray(s?.sems) && s.sems.length === 6 ? s.sems.map((v) => (int(v) >= 0 ? int(v) : 0)) : [0, 0, 0, 0, 0, 0];
    let credit = int(s?.credit);
    if (!(credit >= 1 && credit <= 10)) { credit = Math.max(1, ...sems); marks.add('credit'); }
    const area = s?.area === '학생선택' ? '학생선택' : '학교지정';
    const input = { area, group: area === '학생선택' ? String(s.group ?? '').trim() : null, category, type, kind: '', name, note: String(s?.note ?? ''), credit, sems };
    const errors = c.validateSubject(draft, input);
    if (errors.length) { skipped.push(`${name || '이름 없는 과목'}: ${errors[0]}`); continue; }
    c.upsertSubject(draft, input);
    if (marks.size) unsure[draft.subjects.at(-1).id] = [...marks];
  }
  if (!draft.subjects.length) throw new Error('AI가 읽은 과목이 하나도 없어요. 편제표 파일이 맞는지 확인해 주세요.');
  return { draft, unsure, skipped };
}

// 엑셀 → 보낼 글. 칸은 탭, 줄은 줄바꿈. 5자리 넘는 숫자(날짜·학교 코드 등)는 가린다
async function workbookText(file, max = 30000) {
  const book = new (require('exceljs').Workbook)();
  await book.xlsx.readFile(file);
  const out = [];
  book.eachSheet((sheet) => {
    out.push(`[시트] ${sheet.name}`);
    sheet.eachRow((row) => {
      const cells = [];
      row.eachCell({ includeEmpty: true }, (cell) => cells.push(String(cell.text ?? '').replace(/\s+/g, ' ').trim()));
      while (cells.length && !cells.at(-1)) cells.pop();
      if (cells.length) out.push(cells.join('\t'));
    });
  });
  const text = out.join('\n').replace(/\d{5,}/g, '#####');
  return text.length > max ? `${text.slice(0, max)}\n(파일이 길어 여기까지만 보냈어요)` : text;
}

// 예전 엑셀(.xls)은 이 PC의 엑셀로 xlsx로 바꿔 읽는다. 매크로는 끄고(AutomationSecurity 3), 읽기 전용으로 연다
// 경로는 환경 변수로 넘긴다: -Command 뒤 인자는 띄어쓰기에서 갈라져서 '옛 편제.xls' 같은 이름이 깨진다
function xlsToXlsx(src, dst) {
  const script = '$x = New-Object -ComObject Excel.Application; try { $x.DisplayAlerts = $false; $x.AutomationSecurity = 3; '
    + '$w = $x.Workbooks.Open($env:GY_SRC, 0, $true); $w.SaveAs($env:GY_DST, 51); $w.Close($false) } finally { $x.Quit() }';
  return new Promise((resolve, reject) => require('node:child_process').execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', script],
    { windowsHide: true, timeout: 120000, env: { ...process.env, GY_SRC: src, GY_DST: dst } }, (err) => (err || !require('node:fs').existsSync(dst)
      ? reject(new Error('예전 엑셀(.xls)은 이 PC의 엑셀로 바꿔서 읽어요. 엑셀이 없으면 엑셀이나 한셀에서 xlsx로 저장해 올려 주세요.'))
      : resolve(dst))));
}

const PROMPT = (entryYear) => [
  `아래는 한 고등학교의 ${entryYear}학년도 입학생 편제표(예전 양식 엑셀)예요. 교점 편제표 JSON으로 바꿔 주세요. 답은 JSON 하나만 주세요.`,
  '모양: {"groups":[{"name":"2-1 A그룹","sem":2,"min":2,"max":2,"credits":8}],"subjects":[{"area":"학교지정","group":null,"category":"국어","type":"공통과목","name":"공통국어1","credit":4,"sems":[4,0,0,0,0,0],"note":"","unsure":[]}]}',
  'sem과 sems의 순서는 1-1, 1-2, 2-1, 2-2, 3-1, 3-2 (0~5). sems는 그 학기 학점, 안 들으면 0. 학생 선택 과목은 area "학생선택"에 group을 groups의 name과 같게.',
  `category는 보통 교과면 ${c.OPTIONS.category.join(', ')} 중 하나, 전문 교과면 ${c.OPTIONS.specialCategory.join(', ')} 중 하나. type은 ${c.OPTIONS.type.join(', ')}, ${c.OPTIONS.specialType.join(', ')} 중 하나 (특목고 계열 과목은 진로선택·융합선택).`,
  'note에는 "교차"·"무학기"가 있으면 적어요. 확실하지 않은 칸은 unsure에 category, type, name, credit, sems 중에서 적어요. 창의적 체험활동은 넣지 마세요.',
  '[파일 내용]',
].join('\n');

module.exports = { draftFromAi, workbookText, xlsToXlsx, PROMPT };
