// 설치된 같은 이름의 글꼴로 대신 그려져도 잡을 수 있게 실제 글자에 쓰인 글꼴을 확인한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launch } from './check-helpers.mjs';

const brand = new URL('../src/brand/', import.meta.url);
const license = fs.readFileSync(new URL('Pretendard-LICENSE.txt', brand), 'utf8');
assert.match(license, /Copyright .*Kil Hyung-jin/);
assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1/);
assert.match(license, /Reserved Font Name Pretendard/);
const { app, page } = await launch('pretendard');
try {
  const session = await page.context().newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.setCacheDisabled', { cacheDisabled: true });
  const urls = [];
  session.on('Network.responseReceived', e => { if (e.type === 'Font') urls.push(e.response.url); });
  await page.reload();
  await page.waitForSelector('#side-ai');
  await page.evaluate(() => document.fonts.ready);
  assert.ok(urls.includes(new URL('./brand/PretendardVariable.woff2', page.url()).href), '교점 글꼴 파일을 읽지 못했어요.');
  await session.send('DOM.enable');
  await session.send('CSS.enable');
  const { root } = await session.send('DOM.getDocument');
  const { nodeId } = await session.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#side-ai .gyo-nav-label' });
  const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId });
  assert.ok(fonts.length && fonts.every(f => f.isCustomFont && f.familyName.includes('Pretendard')),
    'AI 연결 메뉴에 프로그램에 넣은 Pretendard 외의 글꼴이 쓰였어요.');
  console.log('교점에 넣은 Pretendard로 한글과 영문을 표시하고 저작권 표시와 OFL 1.1을 함께 제공합니다.');
} finally {
  await app.close();
}
