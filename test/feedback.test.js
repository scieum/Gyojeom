const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { fileMessage } = require('../lib/feedback');
const { parseEnrollSheet } = require('../lib/enroll');
const { parsePromoteSheet } = require('../lib/promote');

test('파일 오류 안내는 경로를 노출하지 않고 원인별 조치를 알려 준다', () => {
  for (const [code, hint] of Object.entries({
    ENOENT: /위치/, EACCES: /권한/, EPERM: /권한/, EROFS: /읽기 전용/,
    ENOSPC: /저장 공간/, EBUSY: /닫고/, ENAMETOOLONG: /경로/, UNKNOWN: /다시 시도/,
  })) {
    const message = fileMessage({ code, message: 'private.xlsx' });
    assert.match(message, hint);
    assert.doesNotMatch(message, /private/);
  }
  assert.match(fileMessage(new SyntaxError('private')), /백업/);
});

test('중복된 학번과 이전학번 모두 처음 나온 줄과 중복된 줄을 안내한다', () => {
  for (const [parse, header] of [
    [parseEnrollSheet, ['학번', '이름', '공통수학1']],
    [parsePromoteSheet, ['이전학번', '진급반', '진급번호']],
  ]) {
    const sheet = new ExcelJS.Workbook().addWorksheet();
    sheet.addRows([header, [2101, 1, 1], [], [2101, 1, 1]]);
    assert.throws(() => parse(sheet), /2번째 줄과 4번째 줄/);
  }
});
