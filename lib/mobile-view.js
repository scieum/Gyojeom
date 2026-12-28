// 수강신청 원본을 변경하지 않고 통합 이동반 과목과 학생 명단을 합친다.
function view(doc) {
  const shared = doc.block_group?.filter((g) => g.mobile);
  if (!shared?.length || doc.projected) return doc;
  const subject = doc.subject.slice();
  const enrollment = doc.enrollment.slice();
  const roster = doc.student.map((s) => s.student_no).sort();
  for (const bg of shared) {
    const m = bg.mobile;
    const common = { group: bg.group, pick: bg.pick, semester: m.sem % 2 + 1 };
    subject.forEach((s, i) => {
      if (m.sources.includes(s.group)) subject[i] = { ...s, ...common };
    });
    for (const s of m.required) {
      subject.push({ ...s, ...common });
      roster.forEach((student_no, i) => {
        if (s.side == null || (m.artByNo?.[student_no] ?? (i + m.sem) % 2) === s.side) enrollment.push({ student_no, subject_id: s.id });
      });
    }
  }
  return { ...doc, projected: true, subject, enrollment };
}
module.exports=view;
