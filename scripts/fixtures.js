// 시험용 엑셀 만들기. 이름은 실제처럼 보이는 가짜 이름(김민준…)이고 학번은 5자리(학년·반 2자리·번호 2자리)다 (사용자 결정 2026-12-28).
// 실제 학생 파일은 저장소에 두지 않는다.
const ExcelJS = require('exceljs');

// 같은 씨앗이면 늘 같은 결과가 나오는 난수
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// 기본: 8개 반, 201명(반마다 26명, 마지막 반 19명), 학기마다 12과목 중 6개 선택.
// 과목은 2개씩 짝(같은 시간 칸 후보)이고 학생은 짝마다 하나를 고른다 → 시간 묶음 6개로 미배정 없이 편성 가능.
// 가짜 이름: 성 20 × 이름 30을 차례로 짝지어 600명까지 겹치지 않는다
const SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍'];
const GIVEN = ['민준', '서연', '도윤', '하은', '지호', '서윤', '예준', '지우', '시우', '하린', '주원', '수아', '지훈', '지아', '건우', '채원', '우진', '다은', '현우', '예린', '선우', '유나', '연우', '소율', '정우', '윤서', '승현', '나은', '준서', '가은'];
const fakeName = (i) => SURNAMES[i % SURNAMES.length] + GIVEN[Math.floor(i / SURNAMES.length) % GIVEN.length];
const pad2 = (n) => String(n).padStart(2, '0');

function makeStudents(count = 201, classes = 8) {
  const per = Math.ceil(count / classes);
  return Array.from({ length: count }, (_, i) => {
    const cls = Math.floor(i / per) + 1;
    const num = (i % per) + 1;
    return { student_no: `2${pad2(cls)}${pad2(num)}`, name: fakeName(i), gender: i % 2 ? '여' : '남', cls, num };
  });
}

// 2022 개정 교육과정의 3학년 예시 편성. 학교가 올린 과목명은 그대로 사용한다.
// 부산광역시교육청 https://home.pen.go.kr/hscredit/cm/cntnts/cntntsView.do?cntntsId=3817&mi=17411
const GROUPS = [
  { label: '1학기 [택6]', subjects: ['역학과 에너지', '물질과 에너지', '세포와 물질대사', '지구시스템과학', '경제', '정치', '사회와 문화', '윤리와 사상', '심화 영어', '영어 독해와 작문', '미적분Ⅱ', '확률과 통계'] },
  { label: '2학기 [택6]', subjects: ['전자기와 양자', '화학 반응의 세계', '생물의 유전', '행성우주과학', '세계사', '동아시아 역사 기행', '여행지리', '사회문제 탐구', '직무 영어', '영미 문학 읽기', '기하', '경제 수학'] },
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
    ws.getRow(5 + i).values = [2, st.cls, st.num, st.name, 3, newCls, newNum, Number(st.student_no), st.name, Number(`3${pad2(newCls)}${pad2(newNum)}`)];
  });
  await wb.xlsx.writeFile(filePath);
}

// 나이스 '입학생 학교교육과정 조회' 편제표와 같은 모양 (S20). 과목은 2022 개정 과목명, 학교 이름 없음.
// 학교지정 9과목(교차 음악·미술 포함) + 학생선택 그룹 2개. 학기별 합계 줄과 창체 줄도 넣는다.
async function makeCurriculumXlsx(filePath) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('2025학년도 입학생편성표');
  ws.addRow(['과목구분', '교과(군)', '과목유형', '과목', '비고', '학점', '1-1', '1-2', '2-1', '2-2', '3-1', '3-2']);
  const rows = [
    ['학교지정', '국어', '공통과목', '공통국어1', '', 4, 4, 0, 0, 0, 0, 0],
    ['', '', '공통과목', '공통국어2', '', 4, 0, 4, 0, 0, 0, 0],
    ['', '수학', '공통과목', '공통수학1', '', 4, 4, 0, 0, 0, 0, 0],
    ['', '', '공통과목', '공통수학2', '', 4, 0, 4, 0, 0, 0, 0],
    ['', '영어', '공통과목', '공통영어1', '', 4, 4, 0, 0, 0, 0, 0],
    ['', '', '일반선택', '영어Ⅰ', '', 4, 0, 0, 4, 0, 0, 0],
    ['', '예술', '일반선택', '음악', '교차', 3, 3, 3, 0, 0, 0, 0],
    ['', '', '일반선택', '미술', '교차', 3, 3, 3, 0, 0, 0, 0],
    ['', '체육', '일반선택', '체육1', '', 2, 2, 0, 0, 0, 0, 0],
    ['학생선택A', '기하 등 3개 과목', '', '2-1 A그룹', '', '학기 별   과목수   최소선택 :  2  ~ 최대선택 :  2   ( 8학점 )'],
    ['학생선택A', '수학', '진로선택', '기하', '', 4, 0, 0, 4, 0, 0, 0],
    ['', '과학', '일반선택', '물리학', '', 4, 0, 0, 4, 0, 0, 0],
    ['', '', '일반선택', '화학', '', 4, 0, 0, 4, 0, 0, 0],
    ['학생선택B', '사회문제 탐구 등 2개 과목', '', '2-2 B그룹', '', '학기 별   과목수   최소선택 :  1  ~ 최대선택 :  1   ( 4학점 )'],
    ['학생선택B', '사회(역사/도덕 포함)', '융합선택', '사회문제 탐구', '무학기', 4, 0, 0, 4, 4, 0, 0],
    ['', '제2외국어/한문', '일반선택', '일본어', '', 4, 0, 0, 0, 4, 0, 0],
    ['학기별 총 이수 학점', '학기별 총 이수 학점', '학기별 총 이수 학점', '학기별 총 이수 학점', '학기별 총 이수 학점', 54, 17, 11, 12, 4, 0, 0],
    ['총 이수 학점', '총 이수 학점', '총 이수 학점', '총 이수 학점', '총 이수 학점', '총 이수 학점', 44, 44, 44, 44, 44, 44],
    [],
    ['창의적 체험활동', '', '', '자율·자치활동', '', 6, 1, 1, 1, 1, 1, 1],
    ['창의적 체험활동', '', '', '동아리활동', '', 6, 1, 1, 1, 1, 1, 1],
    ['창의적 체험활동', '', '', '진로활동', '', 6, 1, 1, 1, 1, 1, 1],
  ];
  for (const r of rows) ws.addRow(r);
  await wb.xlsx.writeFile(filePath);
}

module.exports = { makeStudents, makeEnrollXlsx, makePromoteXlsx, makeCurriculumXlsx, GROUPS };
