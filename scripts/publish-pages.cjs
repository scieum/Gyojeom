// 배포 마지막 단계: origin/main의 website/ 폴더를 GitHub Pages(gh-pages 브랜치)에 그대로 올린다.
// 자동 업데이트는 gh-pages의 downloads/channel.json을 읽으므로, 이 단계를 빼면 아무에게도 새 버전 안내가 가지 않는다.
// 올리기 전에: 서명된 업데이트 정보를 검증하고, Release에 올라간 설치 파일의 크기·SHA-256이 그 정보와 같은지 확인한다.
// 사용: node scripts/publish-pages.cjs [--dry-run]   (이미 같으면 아무것도 하지 않는다)
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { verifyManifest } = require('../lib/update');

const git = (args, input) => execFileSync('git', args, { encoding: 'utf8', input }).trim();
const dry = process.argv.includes('--dry-run');

async function download(url) {
  try {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) throw Error(res.status + ' ' + url);
    return Buffer.from(await res.arrayBuffer());
  } catch (error) {
    // 학교·관공서 PC는 인증서 폐기 확인이 막혀 Node fetch가 실패할 때가 있다. 그때는 Windows curl로 받는다
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gyo-pages-')), 'Gyojeom-Setup.exe');
    try {
      execFileSync('curl', ['-sSfL', '--ssl-no-revoke', '-o', file, url], { stdio: 'inherit' });
      return fs.readFileSync(file);
    } catch { throw error; } finally { fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
  }
}

(async () => {
  git(['fetch', '-q', 'origin', 'main', 'gh-pages']);
  const info = verifyManifest(JSON.parse(git(['show', 'origin/main:website/downloads/channel.json'])));
  const pages = JSON.parse(git(['show', 'origin/gh-pages:downloads/channel.json']));
  console.log(`main의 업데이트 정보 v${info.version} · 지금 공개된 정보 v${verifyManifest(pages).version}`);

  // website/ 폴더 그대로 (.nojekyll이 website/에 없으면 gh-pages의 것을 남긴다)
  const entries = git(['ls-tree', 'origin/main:website']).split('\n');
  const jekyll = git(['ls-tree', 'origin/gh-pages', '.nojekyll']);
  if (jekyll && !entries.some((e) => e.endsWith('\t.nojekyll'))) entries.push(jekyll);
  const tree = git(['mktree'], entries.join('\n') + '\n');
  if (tree === git(['rev-parse', 'origin/gh-pages^{tree}'])) { console.log('이미 공개돼 있어요. 할 일이 없어요.'); return; }
  console.log(git(['diff', '--stat', 'origin/gh-pages', tree]));

  const url = `https://github.com/scieum/Gyojeom/releases/download/v${info.version}/Gyojeom-Setup.exe`;
  const exe = await download(url);
  const sha = crypto.createHash('sha256').update(exe).digest('hex');
  if (exe.length !== info.bytes || sha !== info.sha256) throw Error(`Release 설치 파일이 업데이트 정보와 달라요 (${exe.length} ${sha}). 공개하지 않았어요.`);
  console.log(`Release 설치 파일 확인: ${exe.length}바이트 · ${sha.slice(0, 12)}`);
  if (dry) { console.log('--dry-run: 올리지 않았어요.'); return; }

  const commit = git(['commit-tree', tree, '-p', 'origin/gh-pages', '-m', `교점 v${info.version} 다운로드 페이지와 자동 업데이트 배포`]);
  execFileSync('git', ['push', 'origin', `${commit}:refs/heads/gh-pages`], { stdio: 'inherit' });
  console.log(`gh-pages에 올렸어요 (${commit.slice(0, 7)}). 1~2분 뒤 https://scieum.github.io/Gyojeom/downloads/channel.json 이 v${info.version}이 되는지 확인해요.`);
})().catch((error) => { console.error(error.message); process.exit(1); });
