// Public releases, newest first. Dates use Korea Standard Time. Keep history available offline.
export const releases = [
  { version: '1.0.3', date: '2027-01-01', title: '학기별 배정 확정과 음악·미술 검증, 횡수업',
    detail: '학기별로 배정을 확정하고 타임별 인원과 음악·미술 교차 배정을 확인해요. 횡수업은 교사별 시수를 나눠 모든 반에 적용해요.' },
  { version: '1.0.2', date: '2026-12-31', title: '선택과목군 읽기와 시간표 교사 배분',
    detail: '선택과목군별로 2·3·4학점을 확인하고 같은 타임의 교사 중복을 줄였어요. 매뉴얼도 열어 볼 수 있어요.' },
  { version: '1.0.1', date: '2026-12-31', title: '나이스 3개년 편성표 엑셀·PDF 읽기',
    detail: '나이스 인쇄용 편성표를 PC에서 바로 읽어요. 선택 묶음의 총학점만 있으면 학기별로 3학점이나 4학점을 골라요.' },
  { version: '1.0.0', date: '2026-12-31', title: '정식 버전, 세부 전공과 교차 과목 듣는 반',
    detail: '사회·과학 교사의 세부 전공으로 교과 담당을 자동으로 나눠요. 교차 과목은 그 학기에 듣는 반에만 시수를 넣어요.' },
  { version: '0.9.0', date: '2026-12-31', title: '이동반 강의실 배정과 선택교과 운영 계획표',
    detail: '시간표를 만들면 분반마다 학급 교실을 정하고 같은 과목은 다른 교실에 둬요. 타임×반 표를 엑셀로 저장하고, 시간 묶음에서 횟수와 추가 허용을 바로 정해요.' },
  { version: '0.8.3', date: '2026-12-31', title: '시간 묶음 한 화면과 진급반 엑셀 저장',
    detail: '편성 작업표를 시간 묶음으로 합쳐 자동 편성부터 배정 확정까지 한 화면에서 해요. 진급반 반 배정을 엑셀로 저장해요.' },
  { version: '0.8.2', date: '2026-12-31', title: '진급반 통반 안 찾기와 화면 안 알림창',
    detail: '진급반 통반 안을 수강신청 결과로 찾아 줘요. 묻는 창을 교점 화면 안에 띄우고, 문의 메뉴를 더했어요.' },
  { version: '0.8.1', date: '2026-12-31', title: '두 줄 분반 배치와 책걸상 필요 수',
    detail: '두 줄로 나눈 분반을 줄마다 한 타임에 놓고, 2+2 이동반 미배정을 줄였어요. 학년별 책걸상 필요 수로 고사실 정원을 채워요.' },
  { version: '0.8.0', date: '2026-12-31', title: '운영 관리와 학적 변동 자동 반영',
    detail: '운영 관리에서 종합 점검부터 인수인계까지 9개 업무를 해요. 전출·위탁 기간의 시험은 응시 대상에서 빠지고, 학급 변경은 명단에 반영돼요.' },
  { version: '0.7.4', date: '2026-12-31', title: '이동반 모의 편성과 전입생 이수학점 검토',
    detail: '이동반을 모의 편성하고 학기별 시수와 확정안을 확인해요. 전입생은 전적교 학점과 본교 편제표를 비교해 부족한 필수 학점과 공통과목을 찾아요.' },
  { version: '0.7.3', date: '2026-12-30', title: '이동반 미배정 줄이기와 편성 결과 창',
    detail: '이동반 자동 편성이 분반 자리와 정원을 함께 따져 미배정을 줄이고, 끝나면 결과를 창으로 알려 줘요. 진급반은 운동부·쌍둥이를 기본으로 다른 반에 나눠요.' },
  { version: '0.7.2', date: '2026-12-30', title: '인쇄 범위, 일찍 끝나는 날, 같은 이름 자동 분리',
    detail: '교과서 확인서를 반별·학년 전체로 인쇄해요. 주간 배치에서 일찍 끝나는 날을 정하고, 진급반 자동 배정은 같은 반 이름 중복을 피해요.' },
  { version: '0.7.1', date: '2026-12-30', title: '교과서 수령 확인서와 이동반 편성 개선',
    detail: '교과서 수령 확인서를 A4 한 장에 두 명씩 인쇄해요. 이동반은 타임마다 고정반 수 이상으로 편성하고, 편성 횟수를 직접 입력해요.' },
  { version: '0.7.0', date: '2026-12-30', title: '이동반 편성과 출력 개선',
    detail: '분반과 배정을 이동반 편성으로 통합했어요. 학기별로 저장하고 자동 편성을 여러 번 실행할 수 있어요. 교과서 수령 확인서 미리보기, 학기별 평균 시수, 세로 좌석 배치와 두 단 출석부도 추가했어요.' },
  { version: '0.6.9', date: '2026-12-30', title: '학기별 분반과 이수학점 관리',
    detail: '편제표에서 학급수를 저장하고, 학기별로 분반과 지난 수강신청을 관리해요. 공동교육과정 엑셀 양식, 전학생 학점 입력, 반별 시수 분담과 최종 자료집을 추가했어요.' },
  { version: '0.6.8', date: '2026-12-30', title: '이동반 작업표와 교과서·고사 관리 개선',
    detail: '학생별 선택 과목과 타임별 인원을 보며 분반을 옮겨요. 교과서 수령, 고사 감독 배정과 지난 학년도 이수학점 확인을 개선했어요.' },
  { version: '0.6.7', date: '2026-12-29', title: '고사 감독 일람표',
    detail: '고사 출력물에 날짜마다 한 장씩 감독 일람표가 생겼어요. 고사실마다 교시별 정감독·자습감독·부감독을 보여 주고, 복도감독은 맡은 고사실에 걸쳐 칸을 합쳐요. 화면에서 인쇄하거나 엑셀로 저장할 수 있어요.' },
  { version: '0.6.6', date: '2026-12-29', title: '여러 양식의 수강신청 결과 읽기와 교점 양식',
    detail: '이름 칸이 성명·이름·name, 학점 줄이 학점·단위여도, 학년·반·번호로 나뉘어 있어도 수강신청 결과를 읽어요. 압핀 내보내기와 학생과목선택 내역도 그대로 읽고, 수강신청 결과 화면에서 교점 양식을 받을 수 있어요.' },
  { version: '0.6.5', date: '2026-12-29', title: '자동 업데이트 고침과 실패 안내 창',
    detail: '교점 안에서 새 버전을 받을 때 늘 실패하던 문제를 고쳤어요. 업데이트가 멈추면 받다가 멈췄는지 설치가 안 됐는지와 해 볼 일을 교점 화면 안의 창으로 알려 줘요. 0.6.4 이하에서는 이번 한 번만 다운로드 페이지에서 받아 설치해 주세요.' },
  { version: '0.6.4', date: '2026-12-29', title: '수강신청 학기별 올리기와 학교 유형별 기준 학점',
    detail: '수강신청 결과를 1학기·2학기로 나눠 올리고 두 학기를 나란히 볼 수 있어요. 학생과목선택 내역 양식도 파일 하나로 읽어요. 자율고·특목고·특성화고·마이스터고 필수 이수 학점으로 점검하고, 2022 개정 전문 교과 과목을 쓸 수 있어요.' },
  { version: '0.6.3', date: '2026-12-29', title: '새 업데이트 안내 창과 성취도 환산 기본값',
    detail: '업데이트 안내를 교점 화면 안의 창으로 바꾸고 주요 내용을 목록으로 보여 줘요. 진급반 성취도 환산표에 기본값이 들어가고, 편제표가 없을 때 앞뒤 입학년도 편제표를 복사할 수 있어요.' },
  { version: '0.6.2', date: '2026-12-29', title: '학교 유형과 학생 쌍 한 번에 올리기',
    detail: '진급반 조건에서 남녀공학·남고·여고를 고르고, 분리 필요 학생·운동부·쌍둥이·같은 반 희망을 한 구역에서 엑셀 한 번으로 올릴 수 있어요. 빈 화면에는 바로 가는 버튼을 두었어요.' },
  { version: '0.6.1', date: '2026-12-29', title: '위쪽 업데이트 버튼과 나이스 성적 파일 읽기',
    detail: '새 버전이 나오면 사이드바 위쪽 [업데이트] 버튼으로 바로 받고 다시 열 수 있어요. 지금 나이스 교과학습발달상황 엑셀을 읽고, 교사 이름 입력·홈 파일 삭제·다른 학년 편제표 복사를 더했어요.' },
  { version: '0.6.0', date: '2026-12-29', title: '진급반 학번 연동과 고사 감독 일정',
    detail: '구·신학번을 대조하고 나이스 양식 사본을 저장해요. 이동반 수동 배정, 고사실 더하기, 감독교사 복무 일정 반영을 더했어요.' },
  { version: '0.5.0', date: '2026-12-29', title: '작업 버전 복원과 고사 관리',
    detail: '저장한 작업을 이전 버전으로 되돌리고, 여러 양식의 수강신청 결과를 읽을 수 있어요. 시간표 전체 시수와 고사별 결시생·따로 시험 명단도 확인할 수 있어요.' },
  { version: '0.4.0', date: '2026-12-29', title: '시간표와 AI에게 묻기',
    detail: '교사 조건을 반영해 시간표를 계산·인쇄하고, 다른 양식 편제표(.xls·PDF)를 읽고, 점검 결과를 AI에게 물을 수 있어요.' },
  { version: '0.3.0', date: '2026-12-29', title: '백업과 자료 공유',
    detail: '학교 자료를 암호화해 백업하고, 받은 공유본을 읽기 전용으로 비교할 수 있어요.' },
  { version: '0.2.1', date: '2026-12-28', title: '설치 옵션과 파일 연결',
    detail: '바탕 화면 바로가기를 선택하고, 연결한 .gyojeom 작업 파일을 더블클릭해 열 수 있어요.' },
  { version: '0.2.0', date: '2026-12-28', title: 'Windows 설치와 자동 업데이트',
    detail: '설치 파일을 한 번 실행하면 교점에서 새 버전을 확인하고 받을 수 있어요.' },
  { version: '0.1.0-preview.1', date: '2026-12-28', title: '첫 Windows 시험판',
    detail: 'ZIP 파일을 풀고 교점을 실행해 PC에 작업을 저장할 수 있어요.' },
];

const policy = ['새 버전을 5회 미루거나 첫 안내 후 14일이 지나면 자동으로 받아요.',
  '작업을 마친 뒤 교점을 닫고 바로가기로 다시 열면 적용돼요.'];
export const releaseSearch = ['교점 상세페이지 홈페이지 버전 기록 업데이트 확인 배포일 개선 내용', ...policy,
  ...releases.map(r => 'v' + r.version + ' ' + r.date.replaceAll('-', '.') + ' ' + r.title + ' ' + r.detail)].join(' ');

export async function showUpdates(body, checkUpdate) {
  body.innerHTML = `
    <div class="updates-heading">
      <h2>교점 업데이트</h2>
      <a id="product-page" href="https://gyojeom.vercel.app/" title="기본 브라우저에서 열기">교점 상세페이지 <span aria-hidden="true">↗</span></a>
    </div>
    <p role="alert" id="details-error" hidden>브라우저를 열지 못했어요. 주소를 복사해 열어 주세요. https://gyojeom.vercel.app/</p>
    <div class="updates-panel">
      <div class="updates-heading">
        <p>현재 버전 <strong id="help-version">…</strong></p>
        <button type="button" id="check-update">업데이트 확인</button>
      </div>
      <p class="updates-policy">${policy.join('<br>')}</p>
    </div>
    <h3 id="release-title">버전 기록</h3>
    <div class="release-list">
      <table aria-labelledby="release-title">
        <thead><tr><th scope="col">버전 · 배포일</th><th scope="col">개선 내용</th></tr></thead>
        <tbody>${releases.map(r => `<tr data-version="${r.version}">
          <th scope="row">v${r.version}<time datetime="${r.date}">${r.date.replaceAll('-', '.')}</time></th>
          <td><strong>${r.title}</strong><p>${r.detail}</p></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>`;
  const version = body.querySelector('#help-version');
  const link = body.querySelector('#product-page');
  const error = body.querySelector('#details-error');
  body.querySelector('#check-update').onclick = checkUpdate;
  link.onauxclick = e => e.preventDefault();
  link.onclick = async e => {
    e.preventDefault();
    error.hidden = true;
    try { error.hidden = !!(await window.gyojeom.openDetails())?.ok; }
    catch { error.hidden = false; }
  };
  try {
    const current = await window.gyojeom.appVersion();
    if (!version.isConnected || typeof current !== 'string') throw Error();
    version.textContent = 'v' + current;
    for (const row of body.querySelectorAll('[data-version]')) {
      if (row.dataset.version === current) row.setAttribute('aria-current', 'true');
    }
  } catch { version.textContent = '확인 불가'; }
}
