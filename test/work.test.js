const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const w = require('../lib/work');

test('학년도·학년 검사', () => {
  assert.equal(w.validateWork({ schoolYear: '2027', grade: '3' }), null);
  assert.match(w.validateWork({ schoolYear: '1999', grade: '3' }), /학년도/);
  assert.match(w.validateWork({ schoolYear: 'abc', grade: '3' }), /학년도/);
  assert.match(w.validateWork({ schoolYear: '2027', grade: '4' }), /학년/);
});

test('작업 파일 만들고 다시 읽기, 최근 목록', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-'));
  const { filePath, work } = w.createWorkFile(dir, { schoolYear: '2027', grade: '3' });
  assert.equal(path.basename(filePath), '2027학년도_3학년.gyojeom');
  assert.equal(w.workTitle(w.readWork(filePath)), '2027학년도 3학년');
  assert.equal(work.confirmed_at, null);

  const recent = path.join(dir, 'recent.json');
  w.addRecent(recent, filePath);
  w.addRecent(recent, filePath);
  assert.deepEqual(w.loadRecent(recent), [filePath]);
  fs.rmSync(filePath);
  assert.deepEqual(w.loadRecent(recent), []);
});
