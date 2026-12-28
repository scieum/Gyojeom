// 학교 정보 (사용자 2026-12-28: "맨 처음에 학교 만드는 것부터", 피그마 '/settings/school').
// 이 PC에 한 번만 저장한다 (프로그램 설정 폴더의 school.json). 작업 파일마다 다시 넣지 않는다.
// 나이스 과정·계열·학과, 공동교육과정 이름은 여기서 정한 값을 다른 화면이 이어 쓴다.
const fs = require('node:fs');

const KINDS = ['일반고', '자율형 공립고', '자율형 사립고', '특수목적고', '특성화고', '마이스터고', '기타'];
const OFFICES = ['서울특별시교육청', '부산광역시교육청', '대구광역시교육청', '인천광역시교육청', '광주광역시교육청', '대전광역시교육청', '울산광역시교육청',
  '세종특별자치시교육청', '경기도교육청', '강원특별자치도교육청', '충청북도교육청', '충청남도교육청', '전북특별자치도교육청', '전라남도교육청',
  '경상북도교육청', '경상남도교육청', '제주특별자치도교육청'];
const DEFAULT_NEIS = { course: '주간', track: '일반계', dept: '일반학과' };
// 시·도마다 공동교육과정을 부르는 이름 (decisions 27 조사, 2026-12-28 — 자료 시기가 2019~2025로 섞여 있어 지금 이름과 다를 수 있음).
// 사용자 2026-12-28: 교육청을 고르면 이 이름이 저절로 채워진다. 찾지 못한 곳(부산·광주·대전·울산)은 비워 둔다
const REGION_NAMES = {
  서울특별시교육청: '거점형·연합형 선택 교육과정', 경기도교육청: '경기도 공동교육과정', 인천광역시교육청: '꿈두레 공동교육과정',
  세종특별자치시교육청: '캠퍼스형 공동교육과정', 강원특별자치도교육청: '꿈 더하기 공동교육과정', 충청북도교육청: '학교 간 공동교육과정',
  충청남도교육청: '참학력 공동교육과정', 전북특별자치도교육청: '오순도순 공동교육과정', 전라남도교육청: '학교 간 공동교육과정',
  경상북도교육청: '학교 간 공동교육과정', 경상남도교육청: '참(CHARM) 공동교육과정', 대구광역시교육청: '꿈키움 스쿨', 제주특별자치도교육청: '제주 공동교육과정',
};
const regionName = (school) => (school ? school.joint_region || REGION_NAMES[school.office] || '' : '');

function readSchool(file) {
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

const clean = (v) => String(v ?? '').trim();
// input: { name, kind, office, classes: ['8','8','8'], joint_region, neis: { course, track, dept } }
function validateSchool(input) {
  const errors = [];
  const name = clean(input.name);
  if (!name) errors.push('학교 이름을 넣어 주세요.');
  else if (name.length > 30) errors.push('학교 이름은 30자 안으로 넣어 주세요.');
  if (!KINDS.includes(input.kind)) errors.push('학교 종류를 골라 주세요.');
  if (!OFFICES.includes(input.office)) errors.push('시·도 교육청을 골라 주세요.');
  (input.classes ?? []).forEach((v, i) => {
    const n = clean(v);
    if (n && !(Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= 30)) errors.push(`${i + 1}학년 학급 수는 비우거나 1~30 사이 숫자로 넣어 주세요.`);
  });
  if (clean(input.joint_region).length > 30) errors.push('공동교육과정 이름은 30자 안으로 넣어 주세요.');
  for (const [k, label] of [['course', '과정'], ['track', '계열'], ['dept', '학과']]) {
    const v = clean(input.neis?.[k]);
    if (!v) errors.push(`나이스 ${label}을(를) 넣어 주세요. 나이스 '학생명렬(양식파일)'에 적힌 값과 같게 적어요.`);
    else if (v.length > 20) errors.push(`나이스 ${label}은(는) 20자 안으로 넣어 주세요.`);
  }
  return errors;
}

function writeSchool(file, input) {
  const data = {
    name: clean(input.name), kind: input.kind, office: input.office,
    classes: [0, 1, 2].map((i) => (clean(input.classes?.[i]) ? Number(input.classes[i]) : null)),
    joint_region: clean(input.joint_region) || REGION_NAMES[input.office] || '',
    neis: { course: clean(input.neis.course), track: clean(input.neis.track), dept: clean(input.neis.dept) },
    updated_at: new Date().toISOString(),
  };
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
  return data;
}

module.exports = { KINDS, OFFICES, DEFAULT_NEIS, REGION_NAMES, regionName, readSchool, validateSchool, writeSchool };
