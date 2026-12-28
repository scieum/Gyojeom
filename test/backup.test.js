const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { createWorkFile } = require('../lib/work');
const { backup } = require('../lib/backup');

function setup(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gyo-backup-'));
  t.after(() => fs.rmSync(home, {recursive:true,force:true}));
  const file = createWorkFile(home, {schoolYear:2027,grade:2}).filePath;
  const source = path.join(home,'백업.gyojeom');
  const original = fs.readFileSync(file,'utf8');
  const dialog = {
    showSaveDialog:async () => ({filePath:source}),
    showOpenDialog:async () => ({filePaths:[source]}),
    showMessageBox:async () => ({response:1}),
  };
  const run = (action, index) => backup({home, dialog, validate:require('../lib/work').readDoc}, file, action, index);
  return {file,source,original,dialog,run,home};
}

test('저장·복원 취소와 원본·기존 백업 덮어쓰기 방지', async t => {
  const {file,source,original,dialog,run} = setup(t);
  dialog.showSaveDialog = async () => ({canceled:true});
  assert.ok((await run('export')).canceled);
  assert.ok(!fs.existsSync(source));
  dialog.showSaveDialog = async () => ({filePath:file});
  assert.match((await run('export')).error,/덮어쓰지/);
  fs.writeFileSync(source, original);
  dialog.showSaveDialog = async () => ({filePath:source});
  assert.match((await run('export')).error,/덮어쓰지/);
  dialog.showMessageBox = async () => ({response:0});
  assert.ok((await run('import')).canceled);
  dialog.showOpenDialog = async () => ({canceled:true});
  assert.ok((await run('import')).canceled);
  assert.deepEqual((await run('list')).rows,[]);
  assert.equal(fs.readFileSync(file,'utf8'),original);
});

test('잘못된 파일·다른 학년도·확정 상태 및 동기화 위치 차단', async t => {
  const {file,source,original,dialog,run,home} = setup(t);
  const doc = JSON.parse(original);
  for (const text of ['{', '{}', JSON.stringify({...doc,student:[null]}),original.replace('2027','2028')]) {
    fs.writeFileSync(source,text);
    assert.ok((await run('import')).error);
    assert.equal(fs.readFileSync(file,'utf8'), original);
  }
  fs.mkdirSync(path.join(home,'OneDrive'));
  dialog.showSaveDialog = async () => ({filePath:path.join(home,'OneDrive','복사.gyojeom')});
  assert.match((await run('export')).error,/동기화/);
  doc.work.confirmed_at='2026-12-29';
  fs.writeFileSync(file,JSON.stringify(doc));
  assert.match((await run('import')).error,/확정/);
});

test('확인 중 원본이 바뀌거나 복원 전 사본을 만들지 못하면 복원 중단', async t => {
  const {file,source,original,dialog,run,home} = setup(t);
  fs.writeFileSync(source,original);
  const changed = original + ' ';
  dialog.showMessageBox = async () => {fs.writeFileSync(file,changed);return {response:1};};
  assert.match((await run('import')).error,/바뀌었어요/);
  fs.writeFileSync(path.join(home,'교점 복원 전 기록'),'');
  assert.ok((await run('import')).error);
  assert.equal(fs.readFileSync(file,'utf8'),changed);
  assert.deepEqual((await run('list')).rows,[]);
});
