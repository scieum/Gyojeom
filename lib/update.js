const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const DAY = 86400000;
const LIMIT = 5;
const GRACE = 14 * DAY;
const FEED = 'https://scieum.github.io/Gyojeom/downloads/channel.json';
const VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
function compare(a,b) {
  if (!VERSION.test(a) || !VERSION.test(b)) throw Error('Invalid version');
  const left=a.split('.').map(Number), right=b.split('.').map(Number);
  return left[0]-right[0] || left[1]-right[1] || left[2]-right[2];
}

function verifyManifest(envelope, publicKey = require('./release-key')) {
  const { payload, signature } = envelope;
  if (typeof payload!=='string' || payload.length>4096 ||
      !crypto.verify(null,Buffer.from(payload),publicKey,Buffer.from(signature,'base64'))) throw Error('Invalid signature');
  const info=JSON.parse(payload);
  if (info.product!=='Gyojeom-win32-x64' || typeof info.version!=='string' || !VERSION.test(info.version) ||
      !Number.isSafeInteger(info.bytes) || info.bytes<=0 || info.bytes>512*1024*1024 ||
      !/^[a-f0-9]{64}$/.test(info.sha256) || typeof info.notes!=='string' || info.notes.length>600)
    throw Error('Invalid release');
  return info;
}

// 미해결 업데이트가 있는 동안 새 배포가 나와도 유예 기간과 횟수는 이어진다.
function policy(current, version, saved={}, now=Date.now()) {
  if (compare(version,current)<=0) return null;
  const pending=VERSION.test(saved.version) && compare(saved.version,current)>0;
  if (pending && compare(version,saved.version)<0) return null;
  const since=pending && Number.isSafeInteger(saved.since)?Math.min(saved.since,now):now;
  const skips=pending && Number.isInteger(saved.skips)?Math.max(0,Math.min(LIMIT,saved.skips)):0;
  return {version,since,skips,automatic:skips>=LIMIT || now-since>=GRACE,
    days:Math.max(0,Math.ceil((since+GRACE-now)/DAY))};
}

async function download(info,dir,request,progress) {
  const url='https://github.com/scieum/Gyojeom/releases/download/v'+info.version+'/Gyojeom-Setup.exe';
  const response=await request(url,{signal:AbortSignal.timeout(15*60*1000)});
  // Electron net.fetch는 response.url을 빈 값으로 준다. 주소는 위에서 https로 고정하고, 받은 파일은 서명된 크기·해시로 확인한다
  if (!response.ok || !response.body) throw Error('Download failed');
  const hash=crypto.createHash('sha256');
  const dest=path.join(dir,'Gyojeom-Setup.exe');
  let bytes=0, last=-1;
  const meter=new Transform({transform(chunk,_,done) {
    bytes+=chunk.length;
    if (bytes>info.bytes) return done(Error('Unexpected download length'));
    hash.update(chunk);
    const percent=Math.floor(bytes*100/info.bytes);
    if (percent!==last) progress(last=percent);
    done(null,chunk);
  }});
  try {
    await pipeline(Readable.fromWeb(response.body),meter,fs.createWriteStream(dest+'.part',{flags:'wx'}));
    if (bytes!==info.bytes || hash.digest('hex')!==info.sha256) throw Error('Update verification failed');
    fs.renameSync(dest+'.part',dest);
    return dest;
  } finally { fs.rmSync(dest+'.part',{force:true}); }
}
module.exports={DAY,LIMIT,GRACE,FEED,compare,verifyManifest,policy,download};

