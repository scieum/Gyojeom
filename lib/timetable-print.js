// 시간표 인쇄 화면을 PDF로 저장한다 (S73). 화면에 그려 둔 종이만 인쇄되도록 print CSS는 src/timetable.css에 있다.
const fs = require('node:fs');

module.exports = async function saveTimetablePdf(dialog, win, sender, opts = {}) {
  const name = typeof opts.name === 'string' ? opts.name.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80).trim() : '';
  const pageSize = opts.pageSize === 'A3' ? 'A3' : 'A4';
  if (!name) return { error: '파일 이름이 올바르지 않아요.' };
  try {
    const pick = await dialog.showSaveDialog(win, { defaultPath: `${name}.pdf`, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (pick.canceled) return { canceled: true };
    const pdf = await sender.printToPDF({ landscape: opts.landscape !== false, printBackground: true, pageSize, margins: { marginType: 'custom', top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 } });
    fs.writeFileSync(pick.filePath, pdf);
    return { saved: pick.filePath };
  } catch (e) {
    return { error: `PDF를 저장하지 못했어요: ${e.message}` };
  }
};
