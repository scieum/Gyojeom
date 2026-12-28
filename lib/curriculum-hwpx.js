const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');
// 편집자P https://github.com/Canine89/hwpxskill 의 base 패키지와 report 서식을 편제표용으로 조정.
const { names, layout, escape: xml } = require('./curriculum-print');

function table({ rows: source, width: tableWidth }) {
  const rows = [];
  const preview = [];
  let id = 100;
  let height = 0;
  source.forEach(({ cells: entries, header, total, height: rowHeight }, index) => {
    const cells = [];
    const texts = [];
    for (const { c, width, span, text } of entries) {
      texts.push(text);
      const paras = text.split(/\r?\n/).map(line =>
        `<hp:p id="${id++}" paraPrIDRef="${width > 9000 && !header && !total ? 24 : 21}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${header || total ? 9 : 0}"><hp:t>${xml(line)}</hp:t></hp:run></hp:p>`
      ).join('');
      cells.push(`<hp:tc name="" header="${Number(header)}" hasMargin="1" protect="0" editable="0" dirty="1" borderFillIDRef="${header ? 4 : total ? 6 : 3}">
        <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${paras}</hp:subList>
        <hp:cellAddr colAddr="${c}" rowAddr="${index}"/><hp:cellSpan colSpan="${span}" rowSpan="1"/>
        <hp:cellSz width="${width}" height="${rowHeight}"/><hp:cellMargin left="180" right="180" top="140" bottom="140"/></hp:tc>`);
    }
    height += rowHeight;
    rows.push(`<hp:tr>${cells.join('')}</hp:tr>`);
    preview.push(texts.join('\t'));
  });
  const body = `<hp:p id="2" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0">
    <hp:tbl id="1" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rows.length}" colCnt="${source[0].cells.length}" cellSpacing="0" borderFillIDRef="3" noAdjust="0">
    <hp:sz width="${tableWidth}" widthRelTo="ABSOLUTE" height="${height}" heightRelTo="ABSOLUTE" protect="0"/>
    <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
    <hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="0" right="0" top="0" bottom="0"/>
    ${rows.join('\n')}</hp:tbl><hp:t/></hp:run></hp:p>`;
  return { body, preview: preview.join('\r\n') };
}

async function build(cur, kind) {
  const plan = layout(cur, kind);
  const { title } = plan;
  const { body, preview } = table(plan);
  const zip = new JSZip();
  const read = name => fs.readFileSync(path.join(__dirname, 'hwpx', name), 'utf8');
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });
  for (const name of ['version.xml', 'settings.xml', 'META-INF/container.xml', 'META-INF/container.rdf',
    'META-INF/manifest.xml', 'Contents/header.xml']) zip.file(name, read(name));
  zip.file('Contents/content.hpf', read('Contents/content.hpf').replace('<opf:title/>', () => `<opf:title>${xml(title)}</opf:title>`));
  let section = read('Contents/section0.xml');
  if (kind === 'horizontal') section = section.replace('landscape="WIDELY"', 'landscape="NARROWLY"');
  zip.file('Contents/section0.xml', section.replace('{{title}}', () => xml(title)).replace('{{body}}', () => body));
  zip.file('Preview/PrvText.txt', title + '\r\n' + preview);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = { names, build };
