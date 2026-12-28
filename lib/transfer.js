// Encrypted local archives. A share contains display tables only, never editable documents.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const work = require('./work');
const school = require('./school-info');
const curriculum = require('./curriculum');
const derive = require('node:util').promisify(crypto.scrypt);
const magic = Buffer.from('GYOARCH1');
const limit = 96 * 1024 * 1024;
const invalid = '지원하지 않거나 손상된 교점 자료입니다.';
function check(ok, message = invalid) { if (!ok) throw new Error(message); }
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const uuid = s => typeof s === 'string' && /^[a-f0-9-]{36}$/.test(s);
const options = {N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024};

async function seal(data, password) {
  check(typeof password === 'string' && password.trim().length >= 10 && password.length <= 256, '비밀번호는 10~256자로 입력하세요.');
  const raw = Buffer.from(JSON.stringify(data));
  check(raw.length + 52 <= limit, '자료가 96MB를 넘습니다. 폴더나 학년을 나눠 주세요.');
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = await derive(password, salt, 32, options);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(raw), cipher.final()]);
  return Buffer.concat([magic, salt, iv, cipher.getAuthTag(), body]);
}
async function unlock(buf, password) {
  check(buf.length > 52 && buf.length <= limit && buf.subarray(0,8).equals(magic));
  check(typeof password === 'string' && password.length <= 256, '비밀번호를 확인하세요.');
  let data;
  try {
    const key = await derive(password, buf.subarray(8,24), 32, options);
    const cipher = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(24,36));
    cipher.setAuthTag(buf.subarray(36,52));
    data = JSON.parse(Buffer.concat([cipher.update(buf.subarray(52)), cipher.final()]).toString('utf8'));
  } catch { throw new Error('비밀번호가 다르거나 파일이 손상됐습니다.'); }
  validate(data);
  return data;
}
function describe(doc) {
  check(doc?.version === 1);
  if (doc.format === 'gyojeom-work') {
    const year = doc.work?.school_year, grade = doc.work?.grade;
    check(Number.isInteger(year) && Number.isInteger(grade) && !work.validateWork({schoolYear:year, grade}));
    return {title:work.workTitle(doc.work), grade, year};
  }
  check(doc.format === 'gyojeom-curriculum' && Number.isInteger(+doc.entry_year) &&
    +doc.entry_year >= 1998 && +doc.entry_year <= 2100 && Array.isArray(doc.subjects) && Array.isArray(doc.groups));
  return {title: +doc.entry_year + '학년도 입학 편제표', year:+doc.entry_year};
}
function validate(data) {
  check(data?.schema === 1 && uuid(data.source) && Number.isSafeInteger(data.revision) && data.revision > 0);
  check(typeof data.date === 'string' && Number.isFinite(Date.parse(data.date)) &&
    ['author','school','note'].every(k=>typeof data[k] === 'string' && data[k].length <= 300));
  if (data.kind === 'backup') {
    check(Array.isArray(data.files) && data.files.length <= 2000 && (data.files.length || data.settings));
    if (data.settings) check(!school.validateSchool(data.settings).length);
    const seen = new Set();
    for (const {group,name,doc} of data.files) {
      check(Number.isInteger(group) && group >= 0 && group < 2000 && typeof name === 'string' &&
        /^[^<>:"/\\|?*\x00-\x1f]{1,180}\.gyojeom$/i.test(name) && !/^(con|prn|aux|nul|com\d|lpt\d)\./i.test(name));
      const id = group+'/'+name.toLowerCase();
      check(!seen.has(id)); seen.add(id);
      describe(doc);
    }
  } else {
    check(data.kind === 'share' && Array.isArray(data.tables) && data.tables.length && data.tables.length <= 1000);
    for (const t of data.tables) {
      check(typeof t.title === 'string' && t.title.length <= 160 && Array.isArray(t.head) && t.head.length > 0 &&
        t.head.length <= 24 && t.head.every(x=>typeof x === 'string') && Array.isArray(t.rows));
      check(t.rows.every(r=>Array.isArray(r) && r.length === t.head.length && r.every(x=>typeof x === 'string')));
    }
  }
}
function read(file) {
  const stat = fs.lstatSync(file);
  check(stat.isFile() && stat.size <= limit, '일반 파일만 열 수 있으며 최대 크기는 96MB입니다.');
  return fs.readFileSync(file);
}
function inventory(folder, recent, extra = []) {
  const files = new Set();
  for (const dir of [folder,...extra]) if (fs.existsSync(dir)) {
    for (const item of fs.readdirSync(dir,{withFileTypes:true})) {
      if (item.isFile() && /\.gyojeom$/i.test(item.name)) files.add(path.resolve(dir,item.name));
    }
  }
  for (const name of work.loadRecent(recent)) if (/\.gyojeom$/i.test(name)) files.add(path.resolve(name));
  const list = [], dirs = new Map();
  let bytes = 0;
  for (const file of files) {
    const raw = read(file);
    bytes += raw.length;
    check(bytes <= limit, '자료가 96MB를 넘습니다. 폴더를 나눠 주세요.');
    const doc = JSON.parse(raw.toString('utf8'));
    const info = describe(doc);
    const dir = path.dirname(file);
    if (!dirs.has(dir)) dirs.set(dir,dirs.size);
    list.push({...info, file, name:path.basename(file), group:dirs.get(dir), doc});
    if (info.grade) {
      const cur = curriculum.curriculumPath(file,doc.work);
      if (fs.existsSync(cur)) files.add(cur);
    }
  }
  return list;
}
function project(items, fields) {
  const tables = [];
  for (const {title,doc,grade} of items) {
    const add = (label,head,rows) => tables.push({title:title+' · '+label,head:head.split('|'),
      rows:rows.map(row=>row.map(x=>String(x ?? '')))});
    if (!grade) {
      add('편제표','영역|교과|과목|학점|1-1|1-2|2-1|2-2|3-1|3-2',doc.subjects.map(s=>
        [s.area,s.category,s.name,s.credit,...Array.from({length:6},(_,i)=>s.sems?.[i])]));
      continue;
    }
    const students = doc.student || [], subjects = doc.subject || [], sections = doc.section || [];
    const names = new Map(students.map(s=>[s.student_no,s.name]));
    const courses = new Map(subjects.map(s=>[s.id,s.name]));
    const byId = new Map(sections.map(s=>[s.id,s]));
    const count = new Map();
    for (const a of doc.assignment || []) count.set(a.section_id,(count.get(a.section_id)||0)+1);
    add('현황','학생 수|과목 수|분반 수|확정 여부',[[students.length,subjects.length,sections.length,doc.work.confirmed_at?'확정':'작업 중']]);
    add('분반','과목|분반|배정 인원',sections.map(s=>[courses.get(s.subject_id),s.index,count.get(s.id)||0]));
    if (fields.roster) {
      add('학생 명단','학번|이름|진급 반|번호',students.map(s=>[s.student_no,s.name,s.new_class,s.new_number]));
      add('이동반 배정','학번|이름|과목|분반',(doc.assignment || []).map(a=>{
        const s = byId.get(a.section_id);
        return [a.student_no,names.get(a.student_no),courses.get(s?.subject_id),s?.index];
      }));
    }
    if (fields.exam && doc.exam) {
      for (const term of [1,2]) {
        if (!doc.exam.schedules?.[term]?.slots) continue;
        const result = require('./exam').exam({...doc,exam:{...doc.exam,term}},'get');
        check(!result.stale,title+' 고사 배정이 바뀌었습니다. 재배정 후 공유하세요.');
        add(term+'학기 고사','학번|이름|일시|장소|구분|과목|좌석',result.schedules.flatMap(s=>
          s.periods.map(p=>[s.no,s.name,p.time,p.room,p.kind,p.course,p.seat])));
      }
    }
    if (fields.scores && doc.promotion?.rows?.length) {
      add('성적','학번|이름|학년도|학기|과목|원점수|등급',doc.promotion.rows.map(r=>[r.no,r.name,r.year,r.term,r.subject,r.raw,r.grade]));
    }
  }
  return tables;
}
function diff(previous, data) {
  const rows = data.tables.map(t=>({label:t.title, digest:hash([t.head,t.rows])}));
  const old = new Map((previous || []).map(t=>[t.label,t.digest]));
  const changes = rows.map(t=>({label:t.label,status:!old.has(t.label)?'추가':old.get(t.label)===t.digest?'동일':'변경'}));
  for (const label of old.keys()) if (!rows.some(t=>t.label===label)) changes.push({label,status:'제외'});
  return {rows,changes};
}
function restore(data, parent) {
  validate(data);
  check(data.kind === 'backup');
  const dir = fs.mkdtempSync(path.join(parent,'교점 복원-'));
  const paths = [];
  try {
    for (const {name,group,doc} of data.files) {
      const dest = path.join(dir,'자료 '+(group+1));
      fs.mkdirSync(dest,{recursive:true});
      const file = path.join(dest,name);
      fs.writeFileSync(file,JSON.stringify(doc,null,2),{flag:'wx'});
      if (doc.format === 'gyojeom-work') paths.push(file);
    }
    if (data.settings) fs.writeFileSync(path.join(dir,'school.json'),JSON.stringify(data.settings,null,2),{flag:'wx'});
    return {dir,paths};
  } catch (e) {
    // Only the newly created, private restoration directory can be removed.
    fs.rmSync(dir,{recursive:true,force:true});
    throw e;
  }
}
module.exports={seal,unlock,validate,inventory,project,diff,restore,read,hash,check};
