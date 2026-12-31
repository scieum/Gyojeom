// 도움말 (피그마 '/help'): 왼쪽 주제 목록, 오른쪽 번호 단계 + 회색 안내 + 관련 바로 가기. 맨 끝은 교점 업데이트 (decisions 28)
import { releaseSearch, showUpdates } from './updates.mjs';
import { helpAsk } from './ai.mjs';

const TOPICS = [
  { id: 'start', title: '처음 시작하기', steps: [
    '처음 켜면 학교 정보(학교 이름, 시·도 교육청, 학년별 학급 수)부터 넣어요.',
    '"새 작업 만들기"에서 입학년도와 학년을 고르면 작업 파일이 생겨요.',
    '왼쪽 메뉴는 순서 없이 아무거나 열 수 있어요. 맨 아래 "다음:"이 남은 일을 알려 줘요.'],
    note: '작업은 이 PC의 작업 파일에만 저장돼요. 고칠 때마다 바로 저장돼요.', links: [['학교 정보', '#/settings/school'], ['새 작업', '#/work/new']] },
  { id: 'curriculum', title: '편제표', steps: [
    '편제표 > 과목표에서 나이스에서 내려받은 편제 파일을 올리거나, 빈 표나 지난해 편제표로 시작해요.',
    '선택 그룹에서 그룹마다 학기, 고를 과목 수(택 n), 학점을 정해요. 비고에 "교차"라고 적은 과목은 그 학기 학점을 반으로 세요.',
    '점검에서 총 192학점, 교과(군) 필수 학점 같은 기준을 지켰는지 봐요.',
    '세로·가로·학생용 편제표는 PDF 또는 한글(HWPX)로 저장해요. 교육과정 편제 점검시스템의 ‘NEIS 엑셀 가져오기’에는 입학생 3개년 편성표를 사용해요. 검토용 엑셀은 세로·가로·점검표 세 시트로 구성돼요.'],
    note: '편제표는 입학년도마다 하나예요. 같은 입학년도의 학년 작업들이 함께 써요.', links: [['과목표', '#/curriculum'], ['점검', '#/curriculum/check']] },
  { id: 'students', title: '학생 자료 올리기', steps: [
    '학생 자료 > 수강신청 결과에 받은 파일을 그대로 끌어다 놓아요. 열을 지우거나 고칠 필요 없어요.',
    '진급반 자료에 진급자료를 올리면 학번으로 학생마다 새 반·번호가 붙어요. 수강신청보다 먼저 올려도 돼요.',
    '짝이 안 맞는 학생은 따로 보여요.'],
    note: '수강신청 결과를 다시 올려도 분반 수와 배정은 남고, 바뀐 학생만 "다시 확인 필요"로 보여요.', links: [['수강신청 결과', '#/work/upload/enroll'], ['진급반 자료', '#/work/upload/promote']] },
  { id: 'promote', title: '진급반 편성', steps: [
    '진급반에서 "반별 성적 엑셀 고르기"로 반마다 받은 성적 파일을 한꺼번에 올려요.',
    '"성적과 순위"에서 반영할 과목과 학년 비율을 정해요.',
    '"조건과 배정"에서 진급반 수, 성별, 따로 떼어 놓을 학생 같은 조건을 넣고 배정해요.',
    '"학생별 성적표"에서 그래프를 보고 성적표를 인쇄해요.'],
    note: '성적은 이 PC 밖으로 나가지 않아요. AI에도 보내지 않아요.', links: [['진급반', '#/promote']] },
  { id: 'sections', title: '분반 수와 시간 묶음', steps: [
    '이동반 편성 > 편성 조건에서 원하는 반 인원을 고르면 과목마다 분반 수가 채워져요. 직접 고칠 수 있어요.',
    '선택 묶음마다 시간 묶음(A타임 등) 개수를 넣어요.',
    '시간 묶음에서 횟수와 분반별 추가 허용을 정하고 자동 편성을 누르면 분반이 시간 묶음에 놓여요. 손으로 놓은 분반은 그대로 둬요.',
    '다 되면 확정 탭에서 두 학기 편성안을 확정해요. 학생 배정은 진급 적용에서 해요.'],
    note: '편성 조건을 바꿔 저장하면 시간 묶음 배치는 지워져요. 확정한 뒤에는 확정을 풀어야 고칠 수 있어요.', links: [['편성 조건', '#/work/sections'], ['시간 묶음', '#/work/blocks']] },
  { id: 'assign', title: '학생 배정과 옮기기', steps: [
    '배정 탭에서 "다시 배정"을 누르면 학생이 시간이 겹치지 않는 분반에 들어가요.',
    '미배정 학생을 누르면 오른쪽에 옮길 수 있는 분반이 보여요.',
    '분반을 고르고 "옮기기"를 누르면 두 분반 인원이 바로 바뀌어요.',
    '옮길 수 없으면 이유가 빨간 한 줄로 보여요. 시간 겹침이면 다른 반을, 정원이 다 찼으면 분반별 정원을 고쳐요.'],
    note: '"다시 배정"을 누르면 손으로 옮긴 학생도 새로 배정돼요. 그 전 상태는 버전으로 남아요.', links: [['미배정 이유 보기', '#/work/unassigned'], ['확정하기', '#/work/confirm']] },
  { id: 'timetable', title: '시간표', steps: [
    '시간표 > 교과 담당에서 교과마다 교사를 더하고 맡을 분반 수를 넣어요. 학급 담임도 정해요.',
    '교사·시수에서 교사마다 오는 요일, 육아시간, 안 되는 시간, 원하지 않는 시간을 넣어요.',
    '조건에서 요일별 교시, 전교 공통 시간, 특별실을 정해요.',
    '"시간표 만들기"를 누르면 학급별·교사별 시간표가 나와요. 지키지 못한 조건은 목록으로 보여요.'],
    note: '시간표는 AI 없이 교점이 계산해요. 같은 자료면 늘 같은 시간표가 나와요.', links: [['교과 담당', '#/timetable'], ['조건', '#/timetable/rules']] },
  { id: 'exam', title: '고사 기간 업무', steps: [
    '연간 고사 설정에서 고3 별도 실시 여부와 감독 점수를 저장한 뒤 학기와 회차를 고르세요. 학기 미지정 과목은 두 학기에 모두 보여요.',
    '학년 교실이나 특별실을 골라 고사실과 자습실로 추가해요. 정원을 일괄 변경한 뒤 “실 목록 저장”을 눌러요.',
    '날짜를 추가하고 과목을 원하는 교시로 끌어 놓아요. 동시 응시가 겹치면 다른 칸으로 옮겨요.',
    '"실 배정"으로 학생을 나눈 뒤 교시와 실을 선택하면 출석부를 보거나 해당 실만 인쇄할 수 있어요.',
    '좌석 배치도에서 두 학생을 누르면 자리가 바뀌어요. 실마다 가로 열과 세로 행을 지정하고 “이 실에 적용”을 누르세요. 4열 × 7행은 정원 28명이고, 학번순으로 배치한 뒤 남는 자리는 비워 둡니다.',
    '시간표에 교사를 등록하고 추가 감독 불가 시간을 고른 뒤 감독 자동 배정을 누르세요. 같은 교시의 교사를 선택하면 역할을 맞바꿔요.',
    '고사 출력물에서 날짜별 감독표를 인쇄하거나 교사별 감독 일정에서 전 교사 배포용 엑셀을 저장하세요. 같은 폴더의 같은 회차에 배정된 학년을 모아요.',
    '개인별 시험 시간표에는 매 교시 시험·자습 장소와 좌석이 나와요. 한 명씩 또는 전원을 인쇄할 수 있어요. 게시용 고사실 배치표에서는 학번과 이름을 제외해요.',
    '"시험 시간표와 고사실 출석부 저장", "자습실 출석부 저장"으로 엑셀을 받아요.'],
    note: '명단이나 일정이 달라지면 다시 확인하라고 알려 줘요.', links: [['고사', '#/exam']] },
  { id: 'export', title: '확정과 내보내기', steps: [
    '배정 > 확정에서 편성안을 확정해요. 확정을 풀고 다시 고칠 수도 있어요.',
    '내보내기에서 나이스 자료를 저장하면 이동반마다 파일이 하나씩, 올릴 순서 번호가 붙어 생겨요.',
    '올린 파일마다 "올렸어요"를 눌러 두면 며칠에 걸쳐 이어서 올릴 수 있어요.'],
    note: '확정하기 전에는 내보낼 수 없어요.', links: [['확정하기', '#/work/confirm'], ['내보내기', '#/work/export']] },
  { id: 'backup', title: '버전과 백업', steps: [
    '작업을 열고 백업 → 백업하기에서 새 이름으로 저장해요. 이 학년 작업만 복사해요. 별도 편제표와 학년도 시간표는 포함되지 않아요.',
    '이 파일에는 암호가 없어요. 동기화하지 않는 PC 폴더나 학교에서 허용한 USB에 보관하세요.',
    '백업 파일 고르기나 백업 기록을 눌러 불러와요. 바꾸기 전 작업도 기록에 남아요. 확정된 작업은 확정을 먼저 풀어 주세요.',
    '처음 화면의 "백업과 자료 공유"에서 작업을 암호를 건 백업 파일 하나로 저장하고 되살려요.',
    '작업을 고칠 때마다 그때 상태가 버전으로 저절로 남아요. 버전에서 줄을 고르면 지금과 다른 점을 보고 "이 버전으로 되돌리기"로 되돌려요. "이름 붙여 저장"으로 남긴 버전은 지워지지 않아요.'],
    note: '백업 파일에는 학생 자료가 들어 있어요. 학교 밖으로 보내지 마세요.', links: [['버전', '#/work/versions'], ['처음 화면', '#/']] },
  { id: 'ai', title: 'AI 연결', steps: [
    'AI 연결에서 Claude나 ChatGPT의 "로그인"을 누르면 브라우저에 로그인 화면이 열려요.',
    '로그인을 마치면 바로 연결돼요. 선생님이 이미 쓰는 구독으로 쓰고, 따로 결제되지 않아요.',
    'Claude는 Claude Code가, ChatGPT는 Codex 프로그램이 이 PC에 깔려 있어야 해요. 없으면 "설치 방법 보기"를 눌러요.',
    '"연결 끊기"는 교점에서만 끊어요. 그 프로그램의 로그인은 그대로예요.'],
    note: 'AI에는 학생 이름·학번·성적을 보내지 않아요. AI를 연결하지 않아도 교점의 모든 기능을 쓸 수 있어요.', links: [['AI 연결', '#/settings/ai']] },
  { id: 'update', title: '교점 업데이트', steps: [releaseSearch],
    note: '', links: [] },
];

export function openHelp({ app, esc, btn, btnGhost, workHeader, checkUpdate }) {
  let pick = TOPICS[0].id;
  const flat = (s) => s.replace(/\s+/g, '').toLowerCase();
  app.innerHTML = `<section class="gyo-full">${workHeader('도움말', { action: '<button type="button" class="tr-trigger" data-manual aria-haspopup="dialog">매뉴얼 보기</button><label class="relative ml-auto block"><svg class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#707070]" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M10.6 10.6 14 14"/></svg><input id="help-search" type="search" aria-label="도움말 찾기" placeholder="도움말 찾기" class="h-8 w-[240px] pl-8!"></label>' })}
    <div class="help-layout grid min-h-0 flex-1 grid-cols-[220px_minmax(0,1fr)] overflow-auto"><nav id="help-topics" aria-label="도움말 주제" class="border-r border-[#e0e0e0] px-2 py-4"></nav>
    <article id="help-body" class="max-w-[590px] px-10 py-8"></article></div></section>`;
  const nav = document.getElementById('help-topics');
  const body = document.getElementById('help-body');
  const search = document.getElementById('help-search');

  function show() {
    const t = TOPICS.find((x) => x.id === pick);
    body.classList.toggle('has-updates', t.id === 'update');
    body.parentElement.scrollTop = 0;
    if (t.id === 'update') return showUpdates(body, checkUpdate);
    const min = Math.max(1, Math.round(t.steps.join('').length / 300));
    body.innerHTML = `<h2 class="text-[18px]!">${t.title}</h2><p class="mb-5 mt-1 text-[12px] text-[#707070]">${min}분이면 읽어요</p>
      <ol class="flex flex-col gap-3">${t.steps.map((s, i) => `<li class="flex gap-3"><span class="flex h-7 w-7 flex-none items-center justify-center rounded-md bg-[#f3f3f3] text-[13px] font-semibold">${i + 1}</span><span class="pt-0.5 text-[15px]">${esc(s)}</span></li>`).join('')}</ol>
      ${t.note ? `<p class="mt-5 rounded-lg bg-[#f3f3f3] px-4 py-3 text-[#505768]">${esc(t.note)}</p>` : ''}
      ${t.links.length ? `<p class="mt-5 flex gap-4 text-[13px]"><span class="text-[#707070]">관련:</span>${t.links.map(([n, h]) => `<a href="${h}" class="font-semibold">${n}</a>`).join('')}</p>` : ''}`;
    helpAsk(body, { esc, btn, btnGhost, context: TOPICS.filter((x) => x.steps.length).map((x) => `${x.title}: ${x.steps.join(' ')} ${x.note}`).join('\n') });
  }
  function list() {
    const q = flat(search.value);
    const hits = TOPICS.filter((t) => !q || flat(t.title + t.steps.join('') + t.note).includes(q));
    if (hits.length && !hits.some((t) => t.id === pick)) { pick = hits[0].id; show(); }
    nav.innerHTML = hits.map((t) => `<button type="button" data-topic="${t.id}" ${t.id === pick ? 'aria-current="true"' : ''} class="block h-9 w-full rounded-lg px-3 text-left ${t.id === pick ? 'bg-[#f3f3f3] font-semibold' : 'hover:bg-[#f8f8f8]'}">${t.title}</button>`).join('')
      || '<p id="help-none" class="px-3 py-2 text-[#707070]">찾는 도움말이 없어요.</p>';
    const selected = nav.querySelector('[aria-current]');
    if (selected && nav.scrollWidth > nav.clientWidth) {
      selected.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant', container: 'nearest' });
    }
  }
  nav.addEventListener('click', (e) => { const b = e.target.closest('[data-topic]'); if (!b) return; pick = b.dataset.topic; show(); list(); });
  search.addEventListener('input', list);
  list();
  show();
}
