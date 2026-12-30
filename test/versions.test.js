const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const work = require('../lib/work');
const { versions } = require('../lib/versions');

test('고칠 때마다 버전이 쌓이고, 지금과 다른 점을 보고, 되돌린다', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyo-versions-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { filePath: file } = work.createWorkFile(dir, { schoolYear: 2027, grade: 2 });
  assert.deepEqual(versions(file).rows.map((v) => v.name), ['처음 만든 상태']);

  const edit = (fn) => { const d = work.readDoc(file); fn(d); work.writeDoc(file, d); };
  edit((d) => { d.student = [1, 2, 3].map((n) => ({ student_no: String(n), name: '학생' + n })); d.subject = [{ id: 1, name: '물리학' }]; d.enrollment = [1, 2, 3].map((n) => ({ student_no: String(n), subject_id: 1 })); });
  edit((d) => { d.section = [{ id: 1, subject_id: 1, index: 1, max_size: null }, { id: 2, subject_id: 1, index: 2, max_size: null }]; });
  edit((d) => { d.section[0].block = 1; d.section[1].block = 2; });
  edit((d) => { d.assignment = [{ student_no: '1', subject_id: 1, section_id: 1 }, { student_no: '2', subject_id: 1, section_id: 2 }, { student_no: '3', subject_id: 1, section_id: null }]; });
  edit((d) => { d.assignment[2].section_id = 1; });
  edit((d) => { d.assignment[0].section_id = 2; }); // 10분 안 이어 옮기기는 한 버전으로
  edit((d) => { d.work.neis_export = { at: 'x' }; }); // 나이스 저장 기록만 바뀌면 버전을 만들지 않음
  let list = versions(file).rows;
  assert.deepEqual(list.map((v) => v.name), ['학생 옮기기 (자동)', '학생 배정 (자동)', '시간 묶음 편성 (자동)', '분반 수 저장 (자동)', '수강신청 올리기 (자동)', '처음 만든 상태']);
  assert.deepEqual(list.map((v) => v.stage), ['학생 옮기기', '학생 배정', '시간 묶음', '분반 수', '학생 자료', '새 작업']);
  assert.ok(list[0].current);

  assert.equal(versions(file, 'save', '반편성안 1차').saved, '반편성안 1차');
  assert.throws(() => versions(file, 'save', '반편성안 1차'), /이미 있는 이름/);
  list = versions(file).rows;
  assert.equal(list[0].named, true);
  assert.equal(list[0].stage, '학생 옮기기');

  const assigned = list.find((v) => v.name === '학생 배정 (자동)');
  assert.deepEqual(versions(file, 'diff', assigned.id).diff, [['배정이 바뀐 학생', '2명'], ['미배정', '1명 → 지금 0명']]);
  const blocks = list.find((v) => v.name === '분반 수 저장 (자동)');
  assert.deepEqual(versions(file, 'diff', blocks.id).diff, [['배정이 바뀐 학생', '3명'], ['미배정', '배정 전 → 지금 0명']]);

  const r = versions(file, 'restore', assigned.id);
  assert.equal(r.kept, '반편성안 1차'); // 지금 상태가 이미 남은 버전 이름
  const doc = work.readDoc(file);
  assert.equal(doc.assignment[2].section_id, null);
  assert.equal(doc.versions.length, list.length); // 되돌려도 버전 목록은 그대로
  assert.ok(versions(file).rows.find((v) => v.id === assigned.id).current);
  edit((d) => { d.assignment[2].section_id = 2; }); // 되돌린 뒤 고치면 새 버전 (예전 버전을 덮지 않음)
  assert.equal(versions(file).rows.length, list.length + 1);
});

test('버전 기능 전에 만든 작업은 처음 고칠 때 그 전 상태를 남긴다', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyo-versions-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, '2027학년도_2학년.gyojeom');
  fs.writeFileSync(file, JSON.stringify({ format: 'gyojeom-work', version: 1, work: { school_year: 2027, grade: 2, created_at: new Date().toISOString(), confirmed_at: null } }));
  const d = work.readDoc(file);
  d.work.confirmed_at = '2027-01-02';
  work.writeDoc(file, d);
  assert.deepEqual(versions(file).rows.map((v) => v.name), ['확정 (자동)', '버전 기록 전 상태']);
});

test('자동 버전 기록이 실패해도 작업은 저장되고 실패한 때를 남긴다', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyo-versions-'));
  const v = require('../lib/versions'), original = v.record;
  t.after(() => { v.record = original; fs.rmSync(dir, { recursive: true, force: true }); });
  const { filePath: file } = work.createWorkFile(dir, { schoolYear: 2027, grade: 2 });
  v.record = () => { throw new Error('주입한 실패'); };
  const d = work.readDoc(file);
  d.student = [{ student_no: '1', name: '학생1' }];
  work.writeDoc(file, d);
  const saved = work.readDoc(file);
  assert.deepEqual(saved.student, d.student);
  assert.ok(Date.parse(saved.work.versionWarning));
  assert.deepEqual(versions(file).rows.map((r) => r.name), ['처음 만든 상태']); // 실패한 버전은 없고 이전 버전은 그대로
  assert.ok(!fs.existsSync(file + '.tmp'));
});
