// 나이스 A4 세로 3개년 편성표 전용. PDF의 글자 순서는 병합 칸의 첫 행부터이며
// 세로 위치는 병합 칸 가운데다. 행을 y순으로 정렬하면 과목과 선택 묶음이 뒤섞인다.
const fs = require('node:fs/promises');
const { ParseError } = require('./feedback');
const { parseRows } = require('./curriculum-report');
const compact = s => s.replace(/\s/g, '');
const unsupported = '글자를 선택할 수 있는 나이스 3개년 편성표 PDF나 엑셀(.xlsx)을 올려 주세요.';

function pageRows(items, pageNo, step, rules) {
  const head = items.find(t => t.s === '과목명');
  if (!head || !items.some(t => compact(t.s).includes('3개년교육과정편성표')))
    throw new ParseError(unsupported);
  step(2);
  const terms = items.filter(t => /^[12]학기$/.test(t.s) && t.y > head.y && t.y < head.y + 20);
  const gap = terms[1]?.x - terms[0]?.x;
  if (terms.length !== 6 || gap < 35 || gap > 45 || terms.some((t, i) =>
    t.s !== (1 + i % 2) + '학기' || Math.abs(t.x - terms[0].x - gap * i) > 2))
    throw new ParseError(pageNo + '쪽의 학기 칸을 읽지 못했어요.');
  step(3);
  const at = pageNo + '쪽';
  const rows = [];
  let area, label, typeCell, row, group, lastNameY;
  // 각 열의 경계를 학기 머리글 사이 간격으로 잡는다. 인쇄자 정보·날짜·쪽 번호는 제외한다.
  for (const { s, x, y } of items) {
    if (y <= terms[0].y + 3 || y >= head.y + 16.5 * gap) continue;
    const col = (x - terms[0].x) / gap;
    if (s.endsWith('소계')) {
      if (s.startsWith('학년별')) break;
      row = { at, area: compact(s), values: Array(6).fill('') };
      rows.push(row);
    } else if (col < -5.8) {
      if (s === '학교' || s === '학생') {
        area = s === '학교' ? '학교지정' : '학생선택';
        label = typeCell = '';
      }
    } else if (col < -4.6) {
      continue; // 교과영역
    } else if (col < -3.1) {
      if (area === '학생선택') {
        // 좁은 칸에서 '선택과목군'과 번호 또는 학년과 학기가 두 줄로 나뉜다.
        if (group && row?.values !== group.values) label += compact(s);
        else {
          label = compact(s);
          group = { values: Array(6).fill('') };
        }
      } else {
        label = rules.OPTIONS.category.some(c => compact(c).startsWith(compact(s))) ? compact(s) : label + compact(s);
      }
    } else if (col < -2.3) {
      typeCell = s === '선택' ? typeCell + s : compact(s);
    } else if (col < -0.3) {
      if (row && y >= lastNameY && y - lastNameY < gap * 0.42) {
        row.name += s; // 두 줄짜리 과목명
      } else {
        row = { at, area, label, typeCell, name: s, ...(area === '학생선택' ? group : { values: Array(6).fill('') }) };
        rows.push(row);
      }
      lastNameY = y;
    } else if (row) {
      const i = Math.round(col);
      if (i === 6) {
        row.total = Number(s);
        if (row.area === '학생선택') group.total = row.total;
      } else if (i >= 0 && i < 6) row.values[i] += compact(s);
    }
  }
  if (!rows.length) throw new ParseError(at + '의 과목을 읽지 못했어요.');
  for (const r of rows) {
    if (!r.name) continue;
    const known = rules.OPTIONS.subjects.find(x => compact(x.name) === compact(r.name));
    if (known) r.name = known.name; // 줄이 바뀌며 사라진 띄어쓰기
  }
  return rows;
}

async function readReportPdf(file, step, rules) {
  const { getDocument } = await import('unpdf/pdfjs');
  const task = getDocument({ data: new Uint8Array(await fs.readFile(file)), useSystemFonts: false, isEvalSupported: false });
  try {
    const doc = await task.promise;
    step(1);
    const rows = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent({ disableNormalization: true });
      const items = content.items.filter(t => t.str?.trim()).map(t => ({
        s: t.str.trim(), x: t.transform[4], y: page.view[3] - t.transform[5],
      }));
      const slash = items.find(t => t.s === '/' && t.y > page.view[3] * 0.9);
      if (slash) {
        const numbers = items.filter(t => Math.abs(t.y - slash.y) < 2 && /^\d+$/.test(t.s)).sort((a, b) => a.x - b.x);
        if (numbers.length !== 2 || Number(numbers[0].s) !== i || Number(numbers[1].s) !== doc.numPages)
          throw new ParseError('편성표 쪽 번호가 맞지 않아요. 모든 쪽이 있는 PDF를 골라 주세요.');
      }
      rows.push(...pageRows(items, i, step, rules));
      page.cleanup();
    }
    return parseRows(rows, rules);
  } catch (e) {
    if (e instanceof ParseError) throw e;
    throw new ParseError('PDF를 읽지 못했어요. ' + unsupported);
  } finally {
    await task.destroy();
  }
}

module.exports = { readReportPdf, pageRows };
