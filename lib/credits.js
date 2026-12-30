// S29 보강 (사용자 2026-12-28): 학생별 이수학점 — 교과(군)별 학점과 국·수·영 합 상한(기본 81) 초과.
// 세는 것: 편제표 학교 지정 과목(3년 전체) + 이번 학년도 수강신청 선택 과목(학점·교과는 편제표에서) + 공동교육과정 과목.
// 공동교육과정으로 대신 듣는 수강신청 과목은 두 번 세지 않는다.
// 지난 학년도 선택 과목: 그 학년도 수강신청 결과를 올려 doc.prior_enroll에 둔다(사용자 2026-12-29, 피그마 395:522). 학교 지정은 편제표에서 세므로 빼고 더한다.
const { requiredArea, areasOf, areaOf, kmeApplies, standardsOf, curriculumSummary } = require('./curriculum');
const KME = ['국어', '수학', '영어'];
const { jointKeys, keyOf } = require('./joint');

const normName = (n) => String(n).replace(/\s+/g, '').replace(/II$/, 'Ⅱ').replace(/I$/, 'Ⅰ');
const normPerson = (n) => String(n ?? '').replace(/\s+/g, '');
const canonNo = (no) => (/^\d{4}$/.test(no) ? no[0] + '0' + no.slice(1) : String(no ?? ''));

// 지난 학년도 수강신청 결과의 학생을 지금 학생과 잇는다: 이름이 한 명뿐이면 이름으로, 같은 이름이 여럿이면 진급자료의 지난 학번(prev_no)으로.
// 학번은 학년마다 바뀌어 그대로 비교할 수 없다. 못 찾은 학생은 이름과 그때 학번으로 남겨 화면에 보여 준다.
function matchPrior(doc, parsed) {
  const byName = new Map();
  for (const s of doc.student) byName.set(normPerson(s.name), [...(byName.get(normPerson(s.name)) ?? []), s]);
  const subjectName = new Map(parsed.subjects.map((x) => [x.id, x.name]));
  const picks = {}, unmatched = [], reasons=[];
  const counts=new Map();
  for(const x of parsed.students){const n=normPerson(x.name);counts.set(n,(counts.get(n)||0)+1)}
  for (const old of parsed.students) {
    const same = byName.get(normPerson(old.name)) ?? [];
    const no=canonNo(old.student_no);
    const eligible=doc.student.filter(x=>x.prev_no && String(x.prev_no)[0]===no[0] && canonNo(x.prev_no)===no);
    const exact=eligible.filter(x=>same.includes(x));
    const conflict=same.length===1 && same[0].prev_no && String(same[0].prev_no)[0]===no[0] && !exact.length;
    const hit=exact.length===1?exact[0]:!eligible.length && !conflict && same.length===1 && counts.get(normPerson(old.name))===1?same[0]:null;
    if(!hit || picks[hit.student_no]){
      unmatched.push({no:old.student_no,name:old.name});
      reasons.push(hit?'파일 내 중복 학번':eligible.length&&!exact.length?'이전 학번과 이름 불일치':conflict?'이전 학번 불일치':same.length>1||counts.get(normPerson(old.name))>1?'동명이인 · 이전 학번 확인':'현재 명단에 이름 없음 · 표기 또는 학적 확인');
      continue;
    }
    picks[hit.student_no] = parsed.enrollments.filter((e) => e.student_no === old.student_no).map((e) => subjectName.get(e.subject_id));
  }
  return { picks, matched: Object.keys(picks).length, unmatched, reasons };
}

function studentCredits(doc, cur, compare=true) {
  if (!cur || !doc.student.length) return null;
  const st = standardsOf(cur);
  const s = curriculumSummary(cur);
  const plan = new Map(); // 과목 이름 → { credit, category }
  [...s.school, ...s.groups.flatMap((g) => g.subjects)].forEach((x) => plan.set(normName(x.name), { name: x.name, credit: x.credit, category: x.category }));
  // 칸은 학교 유형에 맞춘 필수 이수 칸(특성화고는 국·수·영 합침), 국·수·영 합은 따로 센다
  const base = Object.fromEntries(areasOf().map((a) => [a, 0]));
  let baseKme = 0;
  for (const x of s.school) { const a = areaOf(x); if (a) base[a] += x.credit; if (KME.includes(requiredArea(x))) baseKme += x.credit; }
  const school = new Set(s.school.map((x) => normName(x.name)));
  const baseTotal=s.school.reduce((sum,x)=>sum+x.credit,0);
  const subjectName = new Map(doc.subject.map((x) => [x.id, x.name]));
  const joint = jointKeys(doc);
  const byStudent = new Map(doc.student.map((x) => [x.student_no, { student_no: x.student_no, name: x.name, areas: { ...base }, total:baseTotal, kme: baseKme, jointKme:0, joint: 0, prior: 0, unknown: [] }]));
  const add = (row, name, category, credit) => {
    row.total+=credit;
    const a = areaOf({ name, category });
    if (a) row.areas[a] += credit;
    if (KME.includes(requiredArea({ name, category }))) row.kme += credit;
  };
  for (const e of doc.enrollment) {
    const row = byStudent.get(e.student_no);
    const name = subjectName.get(e.subject_id);
    if (!row || school.has(normName(name)) || joint.has(keyOf(e.student_no, name))) continue;
    const p = plan.get(normName(name));
    if (p) add(row, p.name, p.category, p.credit); else row.unknown.push(name);
  }
  const seen=new Set();
  const key=(grade,no,name)=>JSON.stringify([grade,no,normName(name)]);
  for(const m of doc.manual_credits??[]){
    const row=byStudent.get(m.no);
    if(!row||row.name!==m.studentName)continue;
    if(m.grade===Number(doc.work.grade)&&(joint.has(keyOf(m.no,m.subject))||doc.enrollment.some(e=>e.student_no===m.no&&normName(subjectName.get(e.subject_id))===normName(m.subject))))continue;
    seen.add(key(m.grade,m.no,m.subject));
    if(!school.has(normName(m.subject))){add(row,m.subject,m.category,m.credit);row.prior+=m.credit}
  }
  for (const p of doc.prior_enroll ?? []) {
    for (const [no, names] of Object.entries(p.picks)) {
      const row = byStudent.get(no);
      if (!row) continue;
      for (const name of names) {
        const id=key(p.grade,no,name);
        if (school.has(normName(name)) || seen.has(id)) continue;
        seen.add(id); // 학교 지정은 이미 3년치를 셌다
        const q = plan.get(normName(name));
        if (q) { add(row, q.name, q.category, q.credit); row.prior += q.credit; } else row.unknown.push(name);
      }
    }
  }
  for (const j of doc.joint ?? []) {
    const row = byStudent.get(j.student_no);
    if (!row || !j.category || !j.credit) { if (row) row.unknown.push(j.subject); continue; }
    if(school.has(normName(j.subject))||seen.has(key(Number(doc.work.grade),j.student_no,j.subject)))continue;
    seen.add(key(Number(doc.work.grade),j.student_no,j.subject));
    add(row, j.subject, j.category, j.credit);
    if(KME.includes(requiredArea({name:j.subject,category:j.category})))row.jointKme+=j.credit;
    row.joint += j.credit;
  }
  const {forecast}=require('./credit-forecast');
  const {kmeLimit}=require('./curriculum');
  const active=kmeApplies();
  const before=compare&&doc.joint?.length?new Map(studentCredits({...doc,joint:[]},cur,false).rows.map(r=>[r.student_no,r])):null;
  const jointStudents=new Set((doc.joint||[]).map(j=>j.student_no));
  const rows = [...byStudent.values()].map((r) => {
    const incoming=(doc.incoming||[]).find(x=>x.no===r.student_no&&x.studentName===r.name);
    if(incoming)r=forecast(doc,cur,incoming,false);
    const total = r.total;
    const limit=active?kmeLimit(st,total,s.entryYear):null;
    const prev=before?.get(r.student_no);
    return { ...r,total,limit,hasJoint:jointStudents.has(r.student_no),over:active&&r.kme>limit,
      before:prev?{total:prev.total,kme:prev.kme,limit:prev.limit}:{total,kme:r.kme,limit} };
  });
  // 지난 학년도 칸: 이 작업 학년보다 앞 학년마다 (그 학년도 = 입학년도 + 학년 - 1)
  const prior = Array.from({ length: Math.max(0, Number(doc.work.grade) - 1) }, (_, i) => {
    const p = (doc.prior_enroll ?? []).find((x) => x.grade === i + 1);
    return { files:(doc.prior_enroll??[]).filter(x=>x.grade===i+1).map(({picks,...rest})=>rest), grade: i + 1, year: s.entryYear + i, ...(p ? { file: p.file, at: p.at, matched: p.matched, unmatched: p.unmatched } : {}) };
  });
  return { manual:doc.manual_credits??[], categories:require('./curriculum').OPTIONS.category, kmeMax: st.kme_max, subjectBase:st.subject,active,entryYear: s.entryYear, areas: areasOf(), over: rows.filter((r) => r.over).length, rows, prior };
}

function saveManual(doc,no,rows){
  const student=doc.student.find(x=>x.student_no===no);
  if(!student||!Array.isArray(rows))return '학생을 다시 선택해 주세요.';
  const seen=new Set(),list=[];
  for(const r of rows){
    if(typeof r.subject!=='string'||!r.subject.trim()||r.subject.length>60||!Number.isInteger(r.grade)||r.grade<1||r.grade>Number(doc.work.grade)||![1,2].includes(r.term)||!Number.isInteger(r.credit)||r.credit<1||r.credit>20||!require('./curriculum').OPTIONS.category.includes(r.category))return '과목, 교과, 학년, 학기와 학점(1~20)을 확인해 주세요.';
    const key=r.grade+'|'+normName(r.subject);
    if(seen.has(key))return '같은 학년의 같은 과목은 한 번만 입력해 주세요.';
    seen.add(key);
    list.push({no,studentName:student.name,grade:r.grade,term:r.term,subject:r.subject.trim(),category:r.category,credit:r.credit});
  }
  doc.manual_credits=[...(doc.manual_credits??[]).filter(x=>x.no!==no),...list];
}
module.exports = { studentCredits, matchPrior, saveManual };
