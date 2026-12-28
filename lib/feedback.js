const fs = require('node:fs/promises');
const ExcelJS = require('exceljs');

class ParseError extends Error {}

// 파일 경로, 학생 정보, 라이브러리 오류 원문은 화면에 보내지 않는다.
function fileMessage(error, channel) {
  const excel = channel === 'excel';
  const message = {
    ENOENT: excel
      ? '선택한 엑셀 파일을 찾지 못했어요. 저장 위치를 확인하고 파일을 다시 골라 주세요.'
      : '파일이나 폴더를 찾지 못했어요. 이동하거나 이름을 바꿨다면 원래 위치와 이름으로 되돌린 뒤 다시 시도해 주세요.',
    EBUSY: '다른 프로그램이 파일을 사용하고 있어요. 열어 둔 파일을 닫고 다시 시도해 주세요.',
    EROFS: '읽기 전용 위치예요. 쓰기 권한이 있는 폴더를 사용해 주세요.',
    ENOSPC: '저장 공간이 부족해요. 디스크에 여유 공간을 확보한 뒤 다시 시도해 주세요.',
    ENAMETOOLONG: '파일 경로가 너무 길어요. 폴더 이름을 줄이거나 상위 폴더를 선택해 주세요.',
  }[error.code];
  if (message) return message;
  if (['EACCES', 'EPERM'].includes(error.code)) {
    return '파일에 접근할 수 없어요. 열어 둔 파일을 닫고 파일과 폴더의 접근 권한을 확인해 주세요.';
  }
  if (excel) return '엑셀 파일을 열 수 없어요. 엑셀에서 열어 암호 없이 .xlsx로 다시 저장한 뒤 올려 주세요.';
  if (error instanceof SyntaxError || error.code === 'INVALID_DOCUMENT') {
    return '파일 내용을 읽을 수 없어요. 원본을 따로 보관하고 정상적으로 열리는 백업 파일을 원래 위치에 복사해 주세요.';
  }
  return '작업을 마치지 못했어요. 파일 위치와 접근 권한을 확인한 뒤 다시 시도해 주세요.';
}

async function readWorkbook(filePath) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(await fs.readFile(filePath));
  } catch (error) {
    throw new ParseError(fileMessage(error, 'excel'));
  }
  if (!wb.worksheets.length) throw new ParseError('읽을 시트가 없어요. 자료가 있는 시트를 포함해 다시 저장해 주세요.');
  return wb;
}

module.exports = { fileMessage, readWorkbook, ParseError };
