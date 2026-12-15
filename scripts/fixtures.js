// 시험용 엑셀 만들기. 이름은 모두 가짜(학생001…)다. 실제 학생 파일은 저장소에 두지 않는다.
const ExcelJS = require('exceljs');

// 같은 씨앗이면 늘 같은 결과가 나오는 난수
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// 기본: 8개 반, 201명(반마다 26명, 마지막 반 19명), 학기마다 12과목 중 6개 선택.
// 과목은 2개씩 짝(같은 시간 칸 후보)이고 학생은 짝마다 하나를 고른다 → 시간 묶음 6개로 미배정 없이 편성 가능.
function makeStudents(count = 201, classes = 8) {
  const per = Math.ceil(count / classes);
  return Array.from({ length: count }, (_, i) => {
    const cls = Math.floor(i / per) + 1;
    const num = (i % per) + 1;
    return { student_no: `2${cls}${String(num).padStart(2, '0')}`, name: `학생${String(i + 1).padStart(3, '0')}`, gender: i % 2 ? '여' : '남', cls, num };
  });
}

const GROUPS = [
  { label: '1학기 [택6]', subjects: ['물리학Ⅱ', '화학Ⅱ', '생명과학Ⅱ', '지구과학Ⅱ', '경제', '정치와 법', '사회·문화', '윤리와 사상', '심화 영어', '영어 독해', '미적분', '확률과 통계'] },
  { label: '2학기 [택6]', subjects: ['고급 물리학', '고급 화학', '생활과 과학', '융합과학', '세계사', '동아시아사', '여행지리', '사회문제 탐구', '진로 영어', '영미 문학', '기하', '경제 수학'] },
];

function choices(students, seed = 1) {
  const r = rng(seed);
  const out = new Map();
  for (const st of students) {
    const picks = [];
    GROUPS.forEach((g, gi) => {
      for (let pair = 0; pair < 6; pair++) picks.push(`${gi}:${pair * 2 + (r() < 0.5 ? 0 : 1)}`);
    });
    out.set(st.student_no, new Set(picks));
  }
  return out;
}

async function makeEnrollXlsx(filePath, { students = makeStudents(), seed = 1, edit } = {}) {
  const picks = choices(students, seed);
  edit?.(picks); // 시험마다 신청을 일부러 바꿀 때
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('수강신청');
  const meta = ['순번', '학번', '이름', '성별', '과정', '메모', '과목수'];
  ws.getRow(1).getCell(1).value = '2027학년도 3학년 선택과목 수강신청';
  let c = meta.length + 1;
  GROUPS.forEach((g) => {
    ws.getRow(2).getCell(c).value = g.label;
    ws.mergeCells(2, c, 2, c + g.subjects.length - 1);
    c += g.subjects.length;
  });
  const head = [...meta, ...GROUPS.flatMap((g) => g.subjects)];
  ws.getRow(3).values = head;
  students.forEach((st, i) => {
    const p = picks.get(st.student_no);
    const cells = GROUPS.flatMap((g, gi) => g.subjects.map((_, si) => (p.has(`${gi}:${si}`) ? 1 : null)));
    ws.getRow(4 + i).values = [i + 1, Number(st.student_no), st.name, st.gender, '일반', `25-1${st.student_no}`, cells.filter(Boolean).length, ...cells];
  });
  ws.getRow(4 + students.length).values = ['', '합계'];
  await wb.xlsx.writeFile(filePath);
  return { students, picks };
}

// 리로스쿨 진급자료 양식 (남궁연 반배정 프로그램 '진급자료' 시트와 같은 칸, 4번째 줄이 제목)
async function makePromoteXlsx(filePath, { students = makeStudents(), drop = [] } = {}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('진급자료');
  ws.getRow(2).values = ['', '진급자료', '리로스쿨-진급자료양식'];
  ws.getRow(4).values = ['학년', '반', '번호', '이름', '진급학년', '진급반', '진급번호', '이전학번', '이름', '진급학번'];
  const list = students.filter((s) => !drop.includes(s.student_no));
  list.forEach((st, i) => {
    const newCls = (i % 8) + 1;
    const newNum = Math.floor(i / 8) + 1;
    ws.getRow(5 + i).values = [2, st.cls, st.num, st.name, 3, newCls, newNum, Number(st.student_no), st.name, Number(`3${newCls}${String(newNum).padStart(2, '0')}`)];
  });
  await wb.xlsx.writeFile(filePath);
}

module.exports = { makeStudents, makeEnrollXlsx, makePromoteXlsx, GROUPS };
