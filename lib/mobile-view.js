// 수강신청 원본을 변경하지 않고 통합 이동반 과목과 학생 명단을 합친다.
const norm = (s) => s.normalize('NFKC').replace(/\s+/g, '');
const kind = (s) => /음악/.test(s.name) ? '음악' : /미술/.test(s.name) ? '미술' : null;
const arts = (m) => m.required.filter((s) => s.side != null);

// 앞 학기 예술 side → 뒤 학기에서 '같은 과목'인 side. 두 학기 과목명이 달라도 되도록
// 같은 이름, 이름 속 음악·미술 차례로 짝짓고, 둘 다 안 되면 순서대로 맞추고 guessed로 알린다
function pairing(before, after) {
  const a = arts(before), b = arts(after);
  const byName = a.map((x) => b.find((y) => norm(y.name) === norm(x.name)));
  const match = a.map((x, i) => byName[i] ?? (kind(x) && b.find((y) => kind(y) === kind(x))));
  const guessed = a.length !== 2 || b.length !== 2 || !match.every(Boolean) || match[0] === match[1];
  // 두 학기 과목명이 같으면 같은 과목을 두 번 들을 수 없어 항상 바꿔 듣는다. 다르면 학교 설정(swap, 기본 켬)을 따른다
  const named = !guessed && byName.every(Boolean);
  return { guessed, named, must: named || (before.swap !== false && after.swap !== false), same: new Map(a.map((x, i) => [x.side, guessed ? x.side : match[i].side])) };
}

// 같은 학년도 다른 학기 2+2 (doc.artPartners: 한 학기만 떼어 낸 사본이 함께 넘기는 다른 학기 묶음). earlier면 앞 학기만
const partner = (doc, m, earlier = true) => [...doc.block_group, ...(doc.artPartners ?? [])].find((g) => g.mobile && arts(g.mobile).length &&
  Math.floor(g.mobile.sem / 2) === Math.floor(m.sem / 2) && (earlier ? g.mobile.sem < m.sem : g.mobile.sem !== m.sem))?.mobile;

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
    // 음악·미술을 반드시 바꿔 들으면(pairing.must) 앞 학기 2+2에서 듣지 않은 쪽. 아니면 학기마다 따로 번갈아 나눈다
    const pair = partner(doc, m) && pairing(partner(doc, m), m);
    const first = pair?.must && partner(doc, m), same = first && pair.same;
    const side = (no, i) => {
      const own = (x) => x.artByNo?.[no] ?? (i + x.sem) % 2;
      return first ? 1 - same.get(own(first)) : own(m);
    };
    for (const s of m.required) {
      subject.push({ ...s, ...common });
      roster.forEach((student_no, i) => {
        if (s.side == null || side(student_no, i) === s.side) enrollment.push({ student_no, subject_id: s.id });
      });
    }
  }
  return { ...doc, projected: true, subject, enrollment };
}
view.pairing = pairing;
view.partner = partner;
module.exports = view;
