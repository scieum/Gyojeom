// 현재 학년의 작업 파일만 복사한다. 전체 암호화 백업은 transfer-controller에서 처리한다.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const work = require('./work');
const { ParseError, fileMessage } = require('./feedback');
const filters = [{ name: '교점 작업 파일', extensions: ['gyojeom'] }];
const invalid = '올바른 교점 작업 파일이 아니거나 자료가 손상됐어요.';
function ensure(value, message = invalid) {
  if (!value) throw new ParseError(message);
}
function local(file) {
  const dir = fs.realpathSync(path.dirname(file));
  const synced = ['OneDrive', 'OneDriveCommercial', 'OneDriveConsumer'].some(key => {
    if (!process.env[key]) return false;
    const rel = path.relative(process.env[key], dir);
    return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
  });
  ensure(!synced && !/^\\\\/.test(dir) && !/[\\/](OneDrive(?: - [^\\/]+)?|Dropbox|Google Drive|iCloudDrive)(?:[\\/]|$)/i.test(dir),
    '학생 자료가 밖으로 나가지 않도록 동기화하지 않는 이 PC의 폴더나 학교에서 허용한 USB를 골라 주세요.');
  ensure(path.extname(file).toLowerCase() === '.gyojeom', '교점 작업 파일(.gyojeom)을 골라 주세요.');
}
function read(file) {
  local(file);
  const stat = fs.lstatSync(file);
  ensure(stat.isFile() && stat.size <= 96 * 1024 * 1024, '96MB 이하의 교점 작업 파일을 선택해 주세요.');
  const bytes = fs.readFileSync(file);
  let doc;
  try { doc = JSON.parse(bytes.toString('utf8')); } catch { throw new ParseError(invalid); }
  const w = doc?.work;
  ensure(doc?.format === 'gyojeom-work' && doc.version === 1 && Number.isInteger(w?.school_year) &&
    Number.isInteger(w.grade) && !work.validateWork({schoolYear:w.school_year, grade:w.grade}) &&
    Number.isFinite(Date.parse(w.created_at)));
  for (const key of ['student','subject','enrollment','section','assignment','block_group','joint','promote_row']) {
    if (key in doc) ensure(Array.isArray(doc[key]) && doc[key].every(v => v && typeof v === 'object' && !Array.isArray(v)));
  }
  return { bytes, doc, stat };
}
function atomic(file, bytes, replace = false) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(tmp, bytes, { flag: 'wx', flush: true });
    if (!replace) ensure(!fs.existsSync(file), '같은 이름의 파일이 있어요. 새 이름으로 저장해 주세요.');
    fs.renameSync(tmp, file);
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}
function records(home, file) {
  const key = createHash('sha256').update(fs.realpathSync(file)).digest('hex');
  const index = path.join(home, 'backup-history', key + '.json');
  const list = () => {
    if (!fs.existsSync(index)) return [];
    const rows = JSON.parse(fs.readFileSync(index, 'utf8'));
    ensure(Array.isArray(rows) && rows.every(r => typeof r?.file === 'string' && Number.isFinite(Date.parse(r.at))), '백업 기록을 읽지 못했어요.');
    return rows;
  };
  return { list, add(target, automatic) {
    const rows = list();
    rows.unshift({file:target, at:new Date().toISOString(), automatic});
    fs.mkdirSync(path.dirname(index), {recursive:true});
    atomic(index, JSON.stringify(rows), true);
    return rows;
  }};
}
const busy = new Set();
async function backup({home, dialog, win, validate}, file, action, index) {
  if (busy.has(file)) return {error:'진행 중인 백업 작업을 마친 뒤 다시 시도해 주세요.'};
  busy.add(file);
  try {
    const history = records(home, file);
    if (action === 'list') return {rows:history.list()};
    const current = read(file);
    const w = current.doc.work;
    const title = work.workTitle(w);
    if (action === 'export') {
      const pick = await dialog.showSaveDialog(win, {title:'이 작업만 백업하기 · 학생 자료가 포함될 수 있어요', filters,
        defaultPath:path.join(path.dirname(file), (w.school_year - w.grade + 1) + '입학_' + w.grade + '학년_백업.gyojeom')});
      if (pick.canceled) return {canceled:true};
      const target = pick.filePath;
      local(target);
      ensure(!fs.existsSync(target), '원본과 기존 백업은 덮어쓰지 않아요. 다른 파일 이름을 넣어 주세요.');
      const latest = read(file);
      ensure(current.bytes.equals(latest.bytes), '작업이 바뀌었어요. 다시 백업해 주세요.');
      atomic(target, latest.bytes);
      try { return {saved:target, rows:history.add(target, false)}; }
      catch { return {saved:target, warning:'파일은 저장했지만 백업 기록은 남기지 못했어요.'}; }
    }
    ensure(action === 'import' || action === 'history');
    ensure(!w.confirmed_at, '확정한 작업이에요. 배정 → 확정에서 확정을 먼저 풀어 주세요.');
    let source;
    if (action === 'history') {
      ensure(Number.isInteger(index) && index >= 0);
      source = history.list()[index]?.file;
      ensure(source, '백업 기록을 다시 열어 주세요.');
    } else {
      const pick = await dialog.showOpenDialog(win, {title:'백업 파일 고르기', filters, properties:['openFile']});
      if (pick.canceled) return {canceled:true};
      source = pick.filePaths[0];
    }
    const incoming = read(source);
    ensure(current.stat.dev !== incoming.stat.dev || current.stat.ino !== incoming.stat.ino, '지금 열려 있는 작업이에요. 다른 백업 파일을 골라 주세요.');
    const next = incoming.doc.work;
    ensure(w.school_year === next.school_year && w.grade === next.grade, '학년도나 학년이 달라요. ' + title + ' 백업을 골라 주세요.');
    try { validate(source); } catch { throw new ParseError(invalid); }
    const answer = await dialog.showMessageBox(win, {type:'question', buttons:['취소','불러오기'], defaultId:0, cancelId:0,
      message:title + ' 작업을 이 백업으로 바꿀까요?',
      detail:source + '\n학생 ' + (incoming.doc.student?.length ?? 0) + '명 · ' + (next.confirmed_at ? '확정됨' : '확정 전') +
        '\n현재 작업은 먼저 별도 파일로 남겨요. 백업 기록에서 다시 불러올 수 있어요.\n편제표와 학년도 시간표 파일은 바뀌지 않아요.'});
    if (answer.response !== 1) return {canceled:true};
    ensure(current.bytes.equals(read(file).bytes) && incoming.bytes.equals(read(source).bytes), '확인하는 동안 파일이 바뀌었어요. 다시 골라 주세요.');
    const folder = path.join(path.dirname(file), '교점 복원 전 기록');
    fs.mkdirSync(folder, {recursive:true});
    ensure(!fs.lstatSync(folder).isSymbolicLink());
    const snapshot = path.join(folder, title + '_복원전_' + new Date().toISOString().replace(/[:.]/g, '-') + '.gyojeom');
    local(snapshot);
    atomic(snapshot, current.bytes);
    const rows = history.add(snapshot, true);
    atomic(file, incoming.bytes, true);
    return {restored:true, rows, work:next};
  } catch (e) {
    return {error:e instanceof ParseError ? e.message : fileMessage(e)};
  } finally { busy.delete(file); }
}
module.exports = { backup, records };
