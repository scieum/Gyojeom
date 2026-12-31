const fs = require('node:fs/promises');
const path = require('node:path');
const { writeHours } = require('./curriculum-export');
const { writeSubmission } = require('./curriculum-submit');
const { fillTemplate } = require('./curriculum-neis');
const { pdf, names } = require('./curriculum-print');
const hwpx = require('./curriculum-hwpx');
const { ParseError } = require('./feedback');
const { intakeWorkbook } = require('./curriculum-intake');

const suffixes = {
  intake: '입학생편성표.xlsx', submit: '검토용.xlsx', hours: '시수취합.xlsx', reference: '나이스_입력참고용.xlsx', template: '나이스_양식작성본.xlsx',
};
for (const [key, name] of Object.entries(names)) {
  suffixes[key] = name + '.hwpx';
  suffixes[key + '-pdf'] = name + '.pdf';
}

async function save(cur, request, school, win, dialog) {
  const keys = Array.isArray(request) ? [...new Set(request)] : [request];
  if (!keys.length || keys.some(k => typeof k !== 'string' || !Object.hasOwn(suffixes, k))) {
    return { error: '저장할 편제표 파일을 선택해 주세요.' };
  }
  const cancel = { canceled: true };
  if (!/^\d{4}$/.test(String(cur.entry_year))) return { error: '입학년도를 확인해 주세요.' };
  let intake;
  if (keys.includes('intake')) {
    try { intake = intakeWorkbook(cur); }
    catch (e) { if (e instanceof ParseError) return { error: e.message }; throw e; }
  }
  let template, original;
  if (keys.includes('template')) {
    const input = await dialog.showOpenDialog(win, { title: '빈 편제 입력 양식 고르기', properties: ['openFile'],
      filters: [{ name: '엑셀', extensions: ['xlsx'] }] });
    if (input.canceled || !input.filePaths[0]) return cancel;
    original = input.filePaths[0];
    try { template = await fillTemplate(cur, original); }
    catch (e) { if (e instanceof ParseError) return { error: e.message }; throw e; }
    const answer = await dialog.showMessageBox(win, { type: 'question', buttons: ['작성본 저장', '취소'], cancelId: 1,
      message: `‘${template.sheet}’ 시트에 ${template.count}행을 채울까요?`,
      detail: `${template.keys.join(' · ')}\n\n원본은 유지합니다. 나이스 업로드 호환성은 확인되지 않았으니 작성본을 검토해 주세요.` });
    if (answer.response !== 0) return cancel;
  }
  const pick = await dialog.showOpenDialog(win, { title: `편제표 파일 ${keys.length}개를 저장할 폴더 고르기`, properties: ['openDirectory', 'createDirectory'] });
  if (pick.canceled || !pick.filePaths[0]) return cancel;
  const folder = pick.filePaths[0];
  const schoolName = String(school || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim();
  const files = keys.map(k => path.join(folder, k === 'intake'
    ? `${cur.entry_year}학년도_${schoolName || '입학생'}_교육과정편제표.xlsx`
    : `${cur.entry_year}학년도_입학_편제표_${suffixes[k]}`));
  const existing = [];
  for (const file of files) {
    if (original && path.resolve(original).toLowerCase() === path.resolve(file).toLowerCase()) return { error: '원본 양식과 다른 폴더를 골라 주세요.' };
    const stat = await fs.lstat(file).catch(e => { if (e.code !== 'ENOENT') throw e; });
    if (stat && !stat.isFile()) return { error: '같은 이름의 폴더나 링크가 있어요. 다른 위치를 골라 주세요.' };
    if (stat) existing.push(file);
  }
  if (existing.length) {
    const answer = await dialog.showMessageBox(win, { type: 'warning', buttons: ['덮어쓰기', '취소'], defaultId: 1, cancelId: 1,
      message: `같은 이름의 파일 ${existing.length}개가 이미 있어요. 덮어쓸까요?`, detail: existing.join('\n') });
    if (answer.response !== 0) return cancel;
  }

  // 모든 문서를 먼저 완성한 다음 대상 폴더에 반영한다. 실패 시 기존 파일을 복구한다.
  const stage = await fs.mkdtemp(path.join(folder, '.gyojeom-'));
  const staged = files.map(f => path.join(stage, path.basename(f)));
  const backups = [], written = [];
  let retain = false;
  try {
    for (const [i, key] of keys.entries()) {
      const file = staged[i];
      if (key === 'intake') await intake.xlsx.writeFile(file);
      else if (key === 'submit') await writeSubmission(cur, file, new Date(), school);
      else if (key === 'hours') await writeHours(cur, file);
      else if (key === 'reference') await fs.writeFile(file, (await fillTemplate(cur)).data);
      else if (key === 'template') await fs.writeFile(file, template.data);
      else if (key.endsWith('-pdf')) await fs.writeFile(file, await pdf(cur, key.slice(0, -4), school));
      else await fs.writeFile(file, await hwpx.build(cur, key));
    }
    for (const [i, file] of files.entries()) {
      if (existing.includes(file)) {
        const backup = path.join(stage, 'old-' + i);
        await fs.rename(file, backup);
        backups.push([backup, file]);
      }
      await fs.copyFile(staged[i], file, fs.constants.COPYFILE_EXCL);
      written.push(file);
    }
    return { ok: true, file: files[0], files, folder };
  } catch (error) {
    try {
      for (const file of written) await fs.unlink(file);
      for (const [backup, file] of backups) await fs.copyFile(backup, file, fs.constants.COPYFILE_EXCL);
    } catch {
      retain = true;
      return { error: `일부 파일을 복구하지 못했어요. 원본 백업과 작성본을 확인해 주세요. ${stage}` };
    }
    throw error;
  } finally {
    if (!retain) await fs.rm(stage, { recursive: true, force: true }).catch(() => {});
  }
}
module.exports = { save };
