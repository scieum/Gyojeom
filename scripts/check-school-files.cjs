// 학교 파일은 PC 안 지정 폴더에서만 읽고, 원문·경로·오류에 든 학생 정보는 출력하지 않는다.
const fs = require('node:fs');
const path = require('node:path');
const { readEnrollFile } = require('../lib/enroll');
const { importScores } = require('../lib/ranking');

async function check() {
  const [kind, ...args] = process.argv.slice(2);
  const grade = kind === '성적' ? Number(args.shift()) : null;
  if (!(kind === '수강신청' && args.length === 1 || [2, 3].includes(grade) && args.length)) {
    throw Error();
  }
  const root = path.join(process.env.LOCALAPPDATA, '교점학교확인');
  const files = args.map(name => {
    if (!/^[^\\/:]+\.xlsx$/i.test(name)) throw Error();
    const file = fs.realpathSync(path.join(root, name));
    if (path.relative(root, path.dirname(file)) || file.startsWith('\\\\')) throw Error();
    return file;
  });
  if (grade) {
    const rows = await importScores(files, grade);
    console.log('학생', new Set(rows.map(r => r.no)).size, '명 · 학기별 과목', new Set(rows.map(r => r.key)).size, '개 · 성적', rows.length, '건');
  } else {
    const { students, subjects, enrollments, warnings } = await readEnrollFile(files[0]);
    console.log('학생', students.length, '명 · 과목', subjects.length, '개 · 선택 묶음', new Set(subjects.map(s => s.group)).size, '개 · 신청', enrollments.length, '건 · 선택 수 경고', warnings.length, '건');
    const counts = new Map();
    for (const r of enrollments) counts.set(r.subject_id, (counts.get(r.subject_id) || 0) + 1);
    console.log('과목 칸 순서대로 신청 인원', subjects.map(s => counts.get(s.id) || 0).join(', '));
  }
}

check().catch(() => {
  console.error('읽지 못했어요. 지정 폴더와 파일 이름, 첫 시트의 제목 줄, 학년과 중복 자료를 확인해 주세요.');
  process.exitCode = 1;
});
