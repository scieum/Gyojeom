const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {DAY,FEED,compare,verifyManifest,policy}=require('../lib/update');
const {createUpdater}=require('../lib/update-controller');

const sample=Buffer.from('test fixture only');
const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');
function signed(version='0.3.0') {
  const payload=JSON.stringify({product:'Gyojeom-win32-x64',version,notes:'가상 배포',bytes:sample.length,
    sha256:crypto.createHash('sha256').update(sample).digest('hex')});
  return {payload,signature:crypto.sign(null,Buffer.from(payload),privateKey).toString('base64')};
}
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'gyo-updates-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const state={day:1,asks:0,installs:0,choice:'later',body:sample,feed:signed(),events:[]};
  const opts={current:'0.2.0',root,now:()=>state.day*DAY,
    verify:env=>verifyManifest(env,publicKey),
    async request(url){
      if(state.offline) throw Error('offline');
      if(url===FEED)return Response.json(state.feed);
      assert.match(url,/^https:\/\/github\.com\/scieum\/Gyojeom\/releases\/download\/v[\d.]+\/Gyojeom-Setup.exe$/);
      return new Response(state.body); // Electron net.fetch처럼 response.url은 빈 값
    },
    async choose(){state.asks++;return state.choice;},
    async install(file){assert.deepEqual(fs.readFileSync(file),sample);state.installs++;},
    notify:event=>state.events.push(event),
    status:x=>{state.last=x;state.pill.push(x.state+(x.state==='downloading'?x.percent:''));}
  };
  state.pill=[];
  state.opts=opts;
  state.run=(...args)=>createUpdater(opts)(...args);
  return state;
}
test('버전 비교와 서명 검증',()=>{
  assert.ok(compare('0.10.0','0.9.9')>0);
  assert.equal(policy('1.0.0','0.2.0'),null);
  assert.equal(verifyManifest(signed(),publicKey).version,'0.3.0');
  assert.throws(()=>verifyManifest({...signed(),payload:'{}'},publicKey));
  assert.throws(()=>verifyManifest(signed('../bad'),publicKey));
});
test('다시 실행해도 하루 한 번, 새 버전이 나와도 다섯 번째 미루기에 설치',async t=>{
  const s=fixture(t);
  for (s.day=1;s.day<=4;s.day++){await s.run();await s.run();}
  assert.equal(s.asks,4);
  assert.equal(s.installs,0);
  s.feed=signed('0.4.0');
  await s.run();
  await s.run();
  assert.equal(s.asks,5);
  assert.equal(s.installs,1);
});
test('첫 알림 후 정확히 14일, 오프라인 복구 후 재시도',async t=>{
  const s=fixture(t);
  await s.run();
  s.day=14.99;
  await s.run();
  assert.equal(s.installs,0);
  s.day=15;
  s.offline=true;
  await s.run();
  s.offline=false;
  await s.run();
  assert.equal(s.asks,2);
  assert.equal(s.installs,1);
});
test('잘못된 서명, 손상 또는 잘린 설치 파일은 실행하지 않는다',async t=>{
  const s=fixture(t);
  s.choice='install';
  s.feed.signature='bad';
  await s.run();
  assert.equal(s.asks,0);
  s.feed=signed();
  for(const bytes of [Buffer.alloc(sample.length),sample.subarray(1),Buffer.alloc(99)]) {
    s.body=bytes;
    await s.run();
    assert.equal(s.installs,0);
  }
  s.body=sample;
  await s.run();
  assert.equal(s.installs,1);
});
test('위쪽 [업데이트] 알약: 미뤄도 알약은 남고, 누르면 묻지 않고 받아 준비됨까지 알린다',async t=>{
  const s=fixture(t);
  await s.run();
  assert.deepEqual([s.asks,s.installs,s.pill],[1,0,['available']]);
  s.pill=[];
  await s.run(false,true);
  assert.deepEqual([s.asks,s.installs],[1,1]);
  assert.deepEqual([s.pill[0],s.pill.at(-2),s.pill.at(-1)],['downloading0','downloading100','ready']);
  // 다시 켜도 준비됨을 알린다 (다시 열기)
  s.pill=[];
  await s.run();
  assert.deepEqual(s.pill,['ready']);
});
test('알약으로 받다가 실패하면 알약은 다시 [업데이트]',async t=>{
  const s=fixture(t);
  s.body=Buffer.alloc(99);
  await s.run(false,true);
  assert.equal(s.installs,0);
  assert.equal(s.pill.at(-1),'available');
  assert.ok(s.events.includes('failed'));
  assert.deepEqual(s.last.fail,{stage:'download',version:'0.3.0',current:'0.2.0',mb:1}); // 화면 안 실패 창: 받다가 멈춤
});
test('설치에서 멈추면 실패 창은 설치가 안 됨',async t=>{
  const s=fixture(t);
  s.opts.install=async()=>{throw Error('blocked');};
  await s.run(false,true);
  assert.equal(s.last.fail.stage,'install');
});
