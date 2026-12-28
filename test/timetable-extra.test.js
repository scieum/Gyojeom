const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const extra = require('../lib/timetable-extra');


test('학생별: 진급반과 들은 분반(과목 N반·타임)을 읽는다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyojeom-tx-'));
  fs.writeFileSync(path.join(dir, '2027학년도_2학년.gyojeom'), JSON.stringify({
    format: 'gyojeom-work', version: 1, work: { school_year: 2027, grade: 2 },
    student: [{ student_no: '10101', name: '학생1', new_class: 3, new_student_no: '20301' }],
    subject: [{ id: 11, name: '물리학', group: 'A', semester: 1 }, { id: 12, name: '화학', group: 'A', semester: 2 }],
    section: [{ id: 21, subject_id: 11, index: 2, block: 1 }, { id: 22, subject_id: 12, index: 1, block: 2 }],
    assignment: [{ student_no: '10101', subject_id: 11, section_id: 21 }, { student_no: '10101', subject_id: 12, section_id: 22 }],
  }));
  assert.deepEqual(extra.students(dir, 2027, 1), [{ no: '20301', name: '학생1', grade: 2, cls: '2-3', sections: [{ name: '물리학 2반', subject: '물리학', blocks: [1] }] }]);
});
