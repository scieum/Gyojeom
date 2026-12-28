const { ParseError } = require('./feedback');
const { importScores, ranking } = require('./ranking');
const { readDoc, writeDoc, assertEditable } = require('./work');

// 알려진 동기화 폴더와 네트워크 공유는 성적 작업 위치에서 제외한다.
function localGrades(file) {
  const fs=require('node:fs'), path=require('node:path');
  const real=fs.realpathSync(file);
  const roots=['OneDrive','OneDriveCommercial','OneDriveConsumer'].map(k=>process.env[k]).filter(Boolean);
  const synced=roots.some(root=>{
    const relative=path.relative(root,real);
    return !path.isAbsolute(relative) && !relative.startsWith('..');
  });
  if (synced || /^\\\\/.test(real) || /[\\/](OneDrive(?: - [^\\/]+)?|Dropbox|Google Drive|iCloudDrive)[\\/]/i.test(real)) {
    throw new ParseError('성적과 작업 파일 모두 동기화되지 않는 PC 폴더에 두고 열어 주세요.');
  }
}

module.exports = async function schoolTask(dialog, win, path, mode, action, payload) {
  try {
    const doc = readDoc(path);
    if (mode === 'exam') {
      const result=require('./exam').exam(doc,action,payload);
      if (action==='attendance') {
        const book=require('./exam').attendance(result.slots,payload);
        const pick=await dialog.showSaveDialog(win,{defaultPath:payload+' 출석부.xlsx',filters:[{name:'Excel',extensions:['xlsx']}]});
        if (pick.canceled) return {canceled:true};
        await book.xlsx.writeFile(pick.filePath);
        return result;
      }
      if (action!=='get') writeDoc(path,doc);
      return result;
    }
    if (mode !== 'promote') throw new ParseError('메뉴를 확인해 주세요.');
    const state = doc.promotion ??= {};
    if (action !== 'get' && action !== 'export') assertEditable(doc);
    if (action === 'import') {
      localGrades(path);
      const pick = await dialog.showOpenDialog(win, { properties:['openFile','multiSelections'], filters:[{name:'성적', extensions:['xlsx']}] });
      if (pick.canceled) return { canceled:true };
      pick.filePaths.forEach(localGrades);
      state.rows = await importScores(pick.filePaths, doc.work.grade);
      delete state.selected;
    } else if (action === 'settings') {
      const { selected, weights, conversions } = payload;
      Object.assign(state, { selected, weights, conversions });
    }
    const result = require('./promotion').promotion(doc,ranking(state),state,action,payload);
    if (action === 'export') {
      const { rowsFor, promoteBook } = require('./promotion');
      if (result.warning) throw new ParseError('조건을 다시 확인해 주세요.');
      const book=promoteBook(rowsFor(doc,result.list));
      const pick=await dialog.showSaveDialog(win,{ defaultPath:'진급자료.xlsx',filters:[{name:'Excel',extensions:['xlsx']}] });
      if (pick.canceled) return {canceled:true};
      await book.xlsx.writeFile(pick.filePath);
      return result;
    }
    if (action !== 'get') writeDoc(path, doc);
    return result;
  } catch (error) {
    if (error instanceof ParseError || error.message.startsWith('확정된 작업')) return { error:error.message };
    throw error;
  }
};
