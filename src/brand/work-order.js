// 기본 순서로 복원했던 기존 설정은 새 기본값을 따라간다.
const workMenuDefault = ['curriculum','students','sections','promote','timetable','textbooks','export','exam'];
function savedWorkOrder(value) {
  const previous=['students','sections','assign','curriculum','promote','timetable','textbooks','export','exam'];
  return Array.isArray(value)&&value.join()!==previous.join()?value:[];
}
