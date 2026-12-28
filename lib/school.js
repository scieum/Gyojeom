const { ParseError } = require('./feedback');
const { importScores, ranking } = require('./ranking');
const { readDoc, writeDoc, assertEditable } = require('./work');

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
    if (action !== 'get') assertEditable(doc);
    if (action === 'import') {
      const pick = await dialog.showOpenDialog(win, { properties:['openFile','multiSelections'], filters:[{name:'성적', extensions:['xlsx']}] });
      if (pick.canceled) return { canceled:true };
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
