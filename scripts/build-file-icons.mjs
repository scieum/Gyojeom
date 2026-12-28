// Regenerate the local SVG assets from the same character used by the app.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import art from '../src/brand/characters.js';
const root = new URL('../src/brand/', import.meta.url);
mkdirSync(new URL('files/', root), { recursive: true });
const mark = art.draw('icon').split('aria-hidden="true">')[1].split('</svg>')[0];
const entries = {
  gyojeom: ['#4865eb', '#e6eeff', `<g transform="translate(26 39) scale(.56)">${mark}</g>`],
  neis: ['#405edb', '#eaf0ff', '<circle cx="64" cy="58" r="11"/><path d="M42 91v-5c0-18 44-18 44 0v5"/>'],
  timetable: ['#8352cd', '#f2ebff', '<rect x="36" y="47" width="56" height="48" rx="6"/><path d="M36 63h56M51 41v12M77 41v12M51 78h6M71 78h6"/>'],
  excel: ['#128560', '#dff7ed', '<rect x="35" y="45" width="58" height="50" rx="5"/><path d="M35 61h58M35 78h58M55 61v34M74 61v34"/>'],
  report: ['#52617e', '#eef1f8', '<path d="M38 50h50M38 68h50M38 86h30"/>'],
  roster: ['#af5d13', '#fff2d9', '<path d="M36 55l7 7 12-15M67 55h23M36 83l7 7 12-15M67 83h23"/>'],
};
for (const [key,[ink,tint,symbol]] of Object.entries(entries)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <path d="M25 5H77L111 39V111Q111 123 99 123H25Q13 123 13 111V17Q13 5 25 5Z" fill="${tint}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>
  <path fill="${ink}" d="M75 5V30Q75 41 86 41H111Z"/>
  ${key === 'gyojeom' ? symbol : `<g fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${symbol}</g>`}
</svg>\n`;
  writeFileSync(new URL('files/' + key + '.svg', root), svg);
}
const logo = readFileSync(new URL('logo.svg', root), 'utf8');
writeFileSync(new URL('logo-dark.svg', root), logo.replace('fill="#141414"', 'fill="#f7f8fc"'));
