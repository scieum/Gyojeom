// 기본 순서로 복원했던 기존 설정은 새 기본값을 따라간다.
const workMenuDefault = ['curriculum','students','sections','promote','assign','timetable','textbooks','export','exam'];
const workMenuGrade = 5; // 앞 5개는 '학년별 업무', 나머지는 '전교 업무'
function savedWorkOrder(value) {
  const previous=['students','sections','assign','curriculum','promote','timetable','textbooks','export','exam'];
  return Array.isArray(value)&&value.join()!==previous.join()?value:[];
}
