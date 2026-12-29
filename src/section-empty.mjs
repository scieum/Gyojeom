export function sectionEmpty(emptyState, kind, ready = false) {
  if (kind === 'headcount') return emptyState('headcount-empty', '시간 묶음을 정하면 인원표가 보여요',
    '배정 전에는 예상 인원을, 배정 후에는 실제 인원을 확인할 수 있어요.', [['#/work/blocks','시간 묶음으로 가기']]);
  return ready ? emptyState('blocks-empty', '분반을 시간 묶음에 놓아 주세요',
    '위의 자동 편성을 누르거나 손으로 놓기를 선택해 수업 시간을 정해요.')
    : emptyState('blocks-empty','먼저 분반 수를 정해 주세요',
      '과목마다 분반 수를 정하면 같은 시간에 열릴 수업을 묶을 수 있어요.', [['#/work/sections','분반 수 정하기']]);
}
