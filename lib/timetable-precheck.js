// 계산 전에 안 되는 경우를 쉬운 말로 알린다 (S78).
// 이동반 타임과 공통 시간은 그 학급들이 모두 같은 칸을 쓰므로, 그 칸을 빼고 남은 칸 안에 교사의 반 수업이 들어가야 한다.
// 교사마다, 같은 학년에서 맡은 반들 전체에 걸친 타임·공통 칸을 뺀 칸 수보다 반 수업이 많으면 절대 짤 수 없다 (꼭 필요한 조건만 본다).
function precheck({ periods, teachers, lessons, fixed = [] }) {
  const total = periods.reduce((a, b) => a + b, 0);
  const shared = lessons.filter((l) => l.groups.length > 1);
  const msgs = [];
  for (const t of teachers) {
    const own = lessons.filter((l) => l.groups.length === 1 && l.teachers.includes(t.id));
    const byGrade = new Map();
    for (const l of own) {
      const g = String(l.groups[0]).split('-')[0];
      if (!byGrade.has(g)) byGrade.set(g, { hours: 0, classes: new Set() });
      byGrade.get(g).hours += l.hours;
      byGrade.get(g).classes.add(l.groups[0]);
    }
    for (const [g, { hours, classes }] of byGrade) {
      const all = [...classes];
      const busy = shared.filter((l) => all.every((c) => l.groups.includes(c))).reduce((a, l) => a + l.hours, 0)
        + fixed.filter((f) => !f.groups || all.every((c) => f.groups.includes(c))).length;
      const free = total - busy;
      if (hours > free) {
        msgs.push(`${t.name} 교사는 ${g}학년 반 수업이 주 ${hours}시간인데, 이동반 타임과 공통 시간을 빼면 남는 칸이 ${free}개예요. ` +
          `교사를 더하거나 맡은 반을 나눠 주세요 (한 교사가 맡을 수 있는 반 수업은 ${free}시간까지).`);
      }
    }
  }
  return msgs;
}

module.exports = { precheck };
