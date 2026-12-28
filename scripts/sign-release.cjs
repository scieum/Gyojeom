// Windows DPAPI protects the private signing key for this Windows account.
// Only the public key and signed release metadata belong in the repository.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.join(process.env.LOCALAPPDATA,'GyojeomPublisher');
const keyFile=path.join(root,'release-key.dpapi');
const publicFile=path.resolve('lib/release-key.js');
function protect(bytes,mode) {
  const code='Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd());'+
    '[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::'+mode+'($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))';
  const exe=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
  return Buffer.from(execFileSync(exe,['-NonInteractive','-NoProfile','-Command',code],
    {input:bytes.toString('base64'),windowsHide:true,encoding:'utf8'}).trim(),'base64');
}
if (process.argv[2]==='init') {
  if (fs.existsSync(publicFile) || fs.existsSync(keyFile)) throw Error('A release key already exists.');
  fs.mkdirSync(root,{recursive:true});
  const pair=crypto.generateKeyPairSync('ed25519');
  const key=pair.privateKey.export({format:'der',type:'pkcs8'});
  fs.writeFileSync(keyFile,protect(key,'Protect'),{flag:'wx'});
  const pem=pair.publicKey.export({format:'pem',type:'spki'});
  fs.writeFileSync(publicFile,'module.exports = '+JSON.stringify(pem)+';\n',{flag:'wx'});
} else {
  const file=path.resolve('website/downloads/Gyojeom-Setup.exe');
  const notes=process.argv[2];
  if (!notes) throw Error('Supply the release notes.');
  const version=require('../package.json').version;
  const key=crypto.createPrivateKey({key:protect(fs.readFileSync(keyFile),'Unprotect'),type:'pkcs8',format:'der'});
  const sha256=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const payload=JSON.stringify({product:'Gyojeom-win32-x64',version,bytes:fs.statSync(file).size,sha256,notes});
  const signature=crypto.sign(null,Buffer.from(payload),key).toString('base64');
  const info=require('../lib/update').verifyManifest({payload,signature});
  fs.writeFileSync('website/downloads/channel.json',JSON.stringify({payload,signature},null,2)+'\n');
  fs.writeFileSync('website/downloads/release.js','window.gyoRelease = '+JSON.stringify(info)+';\n');
  console.log(info);
}

