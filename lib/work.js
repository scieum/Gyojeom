// 작업 파일(.gyojeom) 규칙. 화면·Electron과 무관한 순수 로직이라 테스트에서 바로 부른다.
const fs = require('node:fs');
const path = require('node:path');

const EXT = '.gyojeom';
const RECENT_MAX = 10;

function validateWork({ schoolYear, grade }) {
  const y = Number(schoolYear);
  const g = Number(grade);
  if (!Number.isInteger(y) || y < 2000 || y > 2100) return '학년도는 2000~2100 사이의 숫자로 넣어 주세요.';
  if (![1, 2, 3].includes(g)) return '학년은 1, 2, 3 중 하나로 골라 주세요.';
  return null;
}

function workFileName({ schoolYear, grade }) {
  return `${Number(schoolYear)}학년도_${Number(grade)}학년${EXT}`;
}

function workTitle(work) {
  return `${work.school_year}학년도 ${work.grade}학년`;
}

// shortcut: 작업 파일은 JSON 한 개. 표가 커지거나 부분 저장이 필요해지면 SQLite로 바꾼다.
function createWorkFile(folder, { schoolYear, grade }) {
  const filePath = path.join(folder, workFileName({ schoolYear, grade }));
  const data = {
    format: 'gyojeom-work',
    version: 1,
    work: {
      school_year: Number(schoolYear),
      grade: Number(grade),
      created_at: new Date().toISOString(),
      enroll_file: null,
      promote_file: null,
      confirmed_at: null,
    },
  };
  writeDoc(filePath, data); // 첫 버전 '처음 만든 상태'도 함께 남는다
  return { filePath, work: data.work };
}

function readDoc(filePath) {
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (data?.format !== 'gyojeom-work' || !data.work) throw Object.assign(new Error('교점 작업 파일이 아닙니다.'), { code: 'INVALID_DOCUMENT' });
  for (const t of ['student', 'subject', 'enrollment', 'block_group', 'section', 'assignment', 'promote_row', 'joint']) data[t] ??= [];
  return data;
}

// 임시 파일에 쓰고 바꿔 끼워서, 쓰는 도중 꺼져도 작업 파일이 깨지지 않게 한다.
function writeDoc(filePath, data) {
  try { require('./versions').record(filePath, data); }
  catch { data.work.versionWarning = new Date().toISOString(); }
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function readWork(filePath) {
  return readDoc(filePath).work;
}

// 확정된 작업은 바꿀 수 없다 (slices S9 권한).
function assertEditable(doc) {
  if (doc.work.confirmed_at) throw new Error('확정된 작업이라 바꿀 수 없어요. 먼저 확정을 풀어 주세요.');
}

// S9: 확정을 막는 이유들. 빈 배열이면 확정할 수 있다.
function confirmBlockers({ assign, promote }) {
  const out = [];
  if (!assign.done) out.push('학생 배정을 아직 안 했어요');
  else if (assign.unassigned) out.push(`미배정 ${assign.unassigned}명`);
  for(const r of assign.coverage||[])if(r.complete!==r.total||r.over)
    out.push(r.group+' 이수 시간 확인 필요 '+(r.total-r.complete)+'명 · 정원 초과 '+r.over+'분반');
  if (promote.file == null) out.push('진급반 결과를 아직 안 올렸어요');
  else {
    const n = promote.enrollOnly.length + promote.promoteOnly.length;
    if (n) out.push(`진급자료와 짝 안 맞음 ${n}명`);
  }
  return out;
}

// 확정한 날은 교사 PC의 날짜(YYYY-MM-DD)로 적는다
function setConfirmed(doc, on, now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  doc.work.confirmed_at = on ? `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}` : null;
  doc.work.confirmed_ts = on ? now.toISOString() : null; // 확정 화면에 시각까지 보인다
  return doc;
}

// 최근 작업 목록: 파일 경로만 저장한다(학생 정보 없음). 지워진 파일은 목록에서 뺀다.
function loadRecent(recentPath) {
  try {
    const list = JSON.parse(fs.readFileSync(recentPath, 'utf8'));
    return list.filter((p) => fs.existsSync(p));
  } catch {
    return [];
  }
}

function addRecent(recentPath, filePath) {
  const list = [filePath, ...loadRecent(recentPath).filter((p) => p !== filePath)].slice(0, RECENT_MAX);
  fs.mkdirSync(path.dirname(recentPath), { recursive: true });
  fs.writeFileSync(recentPath, JSON.stringify(list, null, 2), 'utf8');
  return list;
}

module.exports = {
  validateWork, workFileName, workTitle, createWorkFile, readDoc, writeDoc, readWork, assertEditable, loadRecent, addRecent, confirmBlockers, setConfirmed,
};
