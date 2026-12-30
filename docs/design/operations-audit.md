# 교점 시안 일관성 점검 · 2026-12-31

## 조사 범위

운영 관리 통일 시안을 추가하기 전 Figma의 최신 화면 140개, 이동반 15개, 학생 자료 15개, 디자인 시스템 6개를 조사했다. 최상위 프레임·섹션 176개 아래에 중첩된 글자와 인스턴스를 집계했다. 이전 버전 페이지는 제외했다. 아래 표에서 12px 미만 텍스트가 있는 13개와 인스턴스가 없는 91개는 수동 검토 후보로 본다. 윤곽선 글자와 혼합 크기는 글자 크기 집계에서 빠질 수 있다. 같은 화면의 과거 대안과 출력물이 포함되어 있어 후보 수를 결함 건수로 해석할 수 없다.

## 실제 Electron 화면 대조

가상 201명, 24과목, 48개 분반으로 `node scripts/audit-operations.mjs`를 실행했다. 운영 관리 화면은 9개 전체를 열었다. 기존 업무에서는 학생 자료, 이동반 편성, 시간표, 진급 적용, 고사, 교과서, 편제표, 진급반, 내보내기 각 1개 경로를 열었다. 176개 프레임과 섹션의 모든 상태를 캡처해 비교한 것은 아니다.

| 화면 | 발견한 차이 | 수정 기준 |
| --- | --- | --- |
| 종합 점검 | 링크와 상태가 섞이고 내부 스크롤이 생김 | 세 열 제목을 고정하고 한 화면에 업무 목록을 표시 |
| 변경 자료 | 저장 전 설명도 링크처럼 강조됨 | 실제 이동과 동작만 강조 |
| 학생 조회 | 학번 검색과 출력이 한 줄에 혼합 | 검색과 선택은 라벨을 붙이고 PDF는 제목 옆에 배치 |
| 수강 변경 | 정원 문구가 단어 중간에서 끊김 | 학생과 과목을 두 줄로 구분하고 정원을 별도 줄로 표시 |
| 학적 변동 | 종료일 라벨이 앞줄 끝으로 이동 | 시작일·종료일에 각각 라벨을 묶고 사유는 독립 행에 배치 |
| 나이스 대조 | 파일 열기와 결과 저장이 같은 위계 | 결과 저장을 제목 옆으로 이동 |
| 폐강·증설 | 시수와 인원이 한 문장에 섞임 | 숫자 열과 평균 막대 사용 |
| 교사 부담 | 여러 수치를 빗금으로 연결 | 지표별 열 분리 |
| 인수인계 | 메모가 작고 출력 버튼과 혼합 | 입력 영역 전체 폭 사용과 상단 저장 |
| 내보내기 | 운영 관리가 출력물을 아래로 밀어냄 | 별도 운영 관리 화면으로 이동 |

기존 경로에서 이동반 분반 수 표는 984px 창에서 가로 스크롤이 남았고 교과서 표는 우측 여백이 컸다. 진급 적용의 학생 찾기 상자는 테두리가 다른 패널보다 진했다. 기존 업무의 본문은 이번 수정 범위에 넣지 않았다.

[유아이볼 사례](operations-references.md) · [폐강·증설 기준 시안](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=551-22816)

## 조사 목록

화면 | 가로×세로 | 텍스트 | 빈도순 크기(px) | 12px 미만 | 인스턴스
---|---:|---:|---|---:|---:
[공통](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=134-422) | 17360×880 | 641 | 13, 12, 15 | 0 | 119
[학생 자료](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=134-423) | 15200×880 | 1113 | 13, 12, 18 | 0 | 148
[분반](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=134-424) | 11960×880 | 1000 | 13, 12, 15 | 0 | 135
[배정](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=134-425) | 11960×880 | 480 | 13, 12, 15 | 0 | 93
[내보내기](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=134-426) | 5480×880 | 357 | 13, 12, 15 | 0 | 90
[진급반](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=135-935) | 27080×880 | 3737 | 12, 13, 15 | 28 | 260
[고사](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=135-936) | 13040×880 | 1177 | 13, 12, 18 | 0 | 149
[편제표](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=135-955) | 27080×880 | 3952 | 13, 12, 15 | 0 | 244
[시간표](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=135-956) | 20600×880 | 1929 | 13, 12, 8 | 261 | 215
[Windows 설치 프로그램](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=174-13288) | 2180×1040 | 40 | 13, 14, 12 | 0 | 11
[진급반 · 자동 배정안 비교 (예시)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=212-14341) | 3340×1090 | 366 | 13, 12, 14 | 0 | 15
[AI 기능 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=227-15170) | 5480×936 | 587 | 13, 12, 15 | 0 | 39
[편제표 고치기 · AI 읽기 · 접힌 사이드바 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=261-15689) | 9800×1150 | 1598 | 13, 12, 18 | 0 | 102
[백업 · 작업별 저장과 복원](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=290-16074) | 3320×880 | 103 | 13, 12, 18 | 0 | 24
[나중 기능 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=299-17371) | 4460×880 | 263 | 13, 12, 15 | 0 | 54
[배정 · 미배정 학생 수동 배정](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=308-17122) | 4400×880 | 256 | 12, 13, 15 | 0 | 40
[빈 화면과 고사실 정리 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=348-21774) | 3320×1680 | 219 | 13, 12, 18 | 0 | 40
[교점 업데이트 · 위쪽 알림 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=348-22692) | 4352×1067 | 658 | 13, 12, 15 | 0 | 33
[최근 작업 · 파일 삭제와 편제표 복사](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=353-18799) | 3240×1668 | 605 | 13, 12, 15 | 0 | 65
[진급반 조건 · 학교 유형과 학생 쌍 한 번에 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=363-19297) | 2224×1300 | 176 | 13, 12, 15 | 0 | 18
[교점 업데이트 · 묻는 창 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=366-19498) | 2224×1040 | 253 | 15, 13, 12 | 0 | 20
[진급반 · 성취도 환산 기본값 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=369-19554) | 1160×1010 | 135 | 13, 12, 14 | 0 | 36
[편제표 비었을 때 · 다른 학년 복사 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=370-19680) | 1160×1000 | 62 | 13, 12, 14 | 0 | 10
[편제표 · 전문 교과 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=373-20101) | 2224×1068 | 499 | 13, 12, 11 | 2 | 20
[수강신청 학기별 올리기 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=377-19994) | 4400×2580 | 323 | 13, 12, 18 | 0 | 41
[학교 유형별 필수 이수 학점과 점검 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=379-20492) | 2224×1050 | 197 | 13, 12, 15 | 0 | 17
[업데이트 실패 창 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=382-20690) | 2224×1040 | 251 | 15, 13, 12 | 0 | 20
[고사 감독 일람표 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=389-20750) | 1160×880 | 62 | 12, 13, 14 | 0 | 0
[학생별 이수학점 · 지난 학년도 수강신청 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=395-521) | 1160×880 | 120 | 12, 13, 14 | 0 | 7
[교과서 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=401-20848) | 5274×1283 | 394 | 12, 13, 14 | 9 | 20
[고사 · 좌석 배치도 · 별도 고사실 · 교사별 감독 설정 (12-29)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=405-20896) | 5416×1040 | 429 | 13, 12, 18 | 0 | 61
[공통 · 캐릭터 색상 선택 창](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=415-21440) | 600×562 | 10 | 12, 14, 17 | 0 | 0
[진급반 · 학번 대조 · 나이스 양식 · 학생 상세](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=415-21441) | 4352×880 | 834 | 12, 13, 15 | 0 | 45
[배정 · 구학번과 신학번 대조](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=415-21442) | 1160×880 | 53 | 13, 12, 15 | 0 | 10
[고사 · 복무 등록 · 고사실 더하기](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=415-21443) | 3560×880 | 264 | 13, 12, 18 | 0 | 60
[설정 · 도움말과 AI 연결 표시](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=415-21444) | 1404×880 | 59 | 13, 12, 14 | 0 | 7
[상세페이지 · 다운로드 (웹사이트)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=415-21445) | 2130×3886 | 204 | 16, 12.2, 11.3 | 72 | 18
[이동반 작업표 · 전체](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=417-21321) | 1400×800 | 277 | 12, 13, 15 | 0 | 0
[이동반 작업표 · 미배정 선택](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=417-22100) | 1400×800 | 152 | 12, 13, 15 | 0 | 0
[이동반 작업표 · 그룹 설정](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=417-22501) | 1400×800 | 86 | 12, 13, 16 | 0 | 0
[교점 업데이트 · v0.6.8](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=419-21321) | 1000×720 | 59 | 13, 12, 14 | 0 | 5
[분반 · 1학기](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=423-21419) | 1000×720 | 134 | 13, 12, 14 | 0 | 4
[분반 · 2학기](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=423-21852) | 1000×720 | 86 | 13, 12, 14 | 0 | 4
[분반 · 두 줄로 나누기](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=423-22213) | 1000×720 | 140 | 13, 12, 14 | 0 | 4
[분반 · 인원표 안내](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=423-22656) | 1000×720 | 27 | 13, 12, 18 | 0 | 4
[분반 · 시간 묶음 안내](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=423-22943) | 1000×720 | 27 | 13, 12, 18 | 0 | 4
[편제표 · 저장 후 과목표](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=424-21899) | 1000×720 | 335 | 13, 12, 18 | 0 | 8
[보기 · 가로 편성표 · 학생 선택 전체 과목](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=424-22784) | 1320×680 | 92 | 13, 20 | 0 | 0
[주간 배치 · 일찍 끝나는 날](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=426-22001) | 1160×890 | 89 | 13, 14, 12 | 0 | 0
[주간 배치 · 교사 수 부족 확인](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=426-22148) | 1160×890 | 89 | 13, 14, 12 | 0 | 0
[시간표 · 반별 시수](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=429-22001) | 1120×720 | 71 | 13, 14, 15 | 0 | 0
[시간표 · 반별 시수](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=429-22123) | 1120×720 | 71 | 13, 14, 15 | 0 | 0
[시간표 · 최종 자료집](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=429-22245) | 1120×720 | 62 | 13, 14, 15 | 0 | 0
[교과서 · 수령 목록](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=429-22334) | 1120×720 | 95 | 13, 14, 15 | 0 | 0
[교과서 · 학생별](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=430-22001) | 1120×720 | 32 | 13, 14, 15 | 0 | 0
[시간표 · 학생별](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=430-22054) | 1120×720 | 56 | 13, 14, 15 | 0 | 0
[진급반 · 성적](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=430-22135) | 1120×720 | 24 | 13, 14, 15 | 0 | 0
[업무 메뉴 · 기본 순서](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=431-22001) | 200×630 | 25 | 14, 13, 12 | 0 | 0
[업무 메뉴 · 이동 중](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=431-22054) | 200×630 | 25 | 14, 13, 12 | 0 | 0
[분반 수 · 한 줄 추천과 빈칸 일괄 입력](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=432-22001) | 1200×780 | 110 | 13, 14, 12 | 0 | 0
[학생 자료 · 학생별 이수학점](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=433-22001) | 1120×720 | 19 | 13, 14, 15 | 0 | 0
[학생 자료 · 공동교육과정](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=433-22034) | 1120×720 | 28 | 13, 14, 15 | 0 | 0
[학생 자료 · 학생별 이수학점](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=433-22076) | 1120×720 | 33 | 13, 14, 15 | 0 | 0
[편제표 · 과목표](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=434-22001) | 1120×720 | 39 | 13, 14, 15 | 0 | 0
[버전 · 업데이트 내역](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=435-22001) | 1120×720 | 20 | 13, 14, 15 | 0 | 0
[사용량 · 하단 표시 고정과 새로고침](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=437-22001) | 760×700 | 32 | 12, 13, 16 | 0 | 0
[업무 메뉴 · 학년별 / 전교 · 이동 범위](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=438-22001) | 840×656 | 49 | 14, 12, 13 | 0 | 0
[업무 메뉴 · 편제표 우선 기본값](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=440-22001) | 840×656 | 49 | 14, 12, 13 | 0 | 0
[선택 그룹 · 교과(군)과 열 정렬](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=440-22068) | 1080×540 | 32 | 14, 13, 17 | 0 | 0
[과목 기준표 · 머리글 정렬 3단계](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=440-22109) | 1080×540 | 47 | 14, 13, 17 | 0 | 0
[연결 분반 · 표와 시간표 읽는 법](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=441-22001) | 960×680 | 42 | 13, 14, 15 | 0 | 0
[연결 분반 · AI 설명 결과](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=441-22071) | 960×680 | 42 | 13, 14, 15 | 0 | 0
[분반 · 두 줄 정원 평균 맞추기](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=442-22001) | 1200×480 | 34 | 14, 13, 12 | 0 | 0
[시간 묶음 · 그룹별 분반 정원 초과 허용](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=443-22001) | 1080×540 | 36 | 14, 13, 16 | 0 | 0
[반복 자동 편성 · 횟수 설정](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=444-22001) | 1080×540 | 39 | 14, 13, 16 | 0 | 0
[반복 자동 편성 · 계산 중](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=444-22064) | 1080×540 | 41 | 14, 13, 16 | 0 | 0
[반복 자동 편성 · 최선안](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=444-22133) | 1080×540 | 39 | 14, 13, 16 | 0 | 0
[이동반 편성 · 1학기 · 독립 저장](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=445-22001) | 1280×700 | 60 | 14, 13, 16 | 0 | 0
[이동반 편성 · 2학기 · 저장 대기와 이슈 표시](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=445-22097) | 1280×700 | 61 | 14, 13, 16 | 0 | 0
[교과서 · 학생별 인쇄](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=446-22001) | 1120×720 | 33 | 13, 14, 15 | 0 | 0
[인쇄 미리보기 · A4](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=446-22056) | 1120×720 | 11 | 13, 14, 17 | 0 | 0
[이동반 편성 · 신학번 적용](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=446-22130) | 1120×720 | 18 | 14, 18 | 0 | 0
[선택 그룹 · 제목 64px · 머리글 36px](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=446-22204) | 1400×480 | 36 | 14, 12, 15 | 0 | 0
[주간 배치 · 1인 교과 추가](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=448-22001) | 1160×825 | 75 | 14, 13, 17 | 0 | 0
[교과서 · 기존 수령 확인서 인쇄 미리보기](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=450-22009) | 1060×1240 | 63 | 12, 11, 13 | 9 | 0
[이동반 편성 · 학기별 총 분반 수](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=457-22001) | 1280×700 | 61 | 14, 13, 16 | 0 | 0
[시간표 · 전체 시수 · 학기별 1인 평균](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=458-22029) | 602×580 | 108 | 13, 12 | 0 | 0
[고사실 출석부 · 두 단 · 좌석순](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=459-25680) | 780×566 | 173 | 12, 15 | 0 | 0
[버전 · 0.7.0 이동반 편성과 출력](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=462-22001) | 1120×720 | 20 | 13, 14, 15 | 0 | 0
[작업 홈 · 폴더 지정과 진급반 7단계](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=465-22001) | 1120×515 | 31 | 15, 12, 17 | 0 | 0
[공통 · 스크롤 본문과 하단 고정 합계 · 사용량](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=466-22001) | 1120×702 | 68 | 14, 13, 17 | 0 | 0
[분반 · 자동 편성과 분반별 추가 허용 한 줄](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=471-22001) | 1240×209 | 20 | 13, 11 | 4 | 8
[고사 · 시간표 과목 목록](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=471-22046) | 860×538 | 34 | 13, 12 | 0 | 27
[시간 묶음 · 분반 인원만 표시](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=472-22036) | 1100×280 | 20 | 12, 13, 15 | 0 | 0
[시간 묶음 · 횟수 지정과 추가 허용 한 줄](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=472-22071) | 780×188 | 14 | 13 | 0 | 6
[시간 묶음 · 고정반 수 미달 안내](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=473-22042) | 880×300 | 16 | 13 | 0 | 6
[고사 · 높이가 작은 창의 시간표](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=473-22075) | 822×557 | 21 | 13, 12 | 0 | 4
[이동반 편성 · 분반 수와 시간 묶음 공통 헤더](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=474-22052) | 1180×156 | 26 | 13, 18 | 0 | 2
[교과서 수령 확인서 · 같은 반 2명 · A4](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=476-22054) | 794×1123 | 61 | 12, 11, 13 | 9 | 0
[교과서 수령 확인서 · 선택 학생 · 화면과 개인 PDF](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=476-22215) | 794×1123 | 32 | 12, 11, 13 | 5 | 0
[교점 업데이트 · v0.7.1 · 버전 기록](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=478-22256) | 1000×720 | 59 | 13, 12, 14 | 0 | 5
[교점 다운로드 · Windows v0.7.1](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=478-22329) | 1440×586 | 6 | 59, 14, 16 | 0 | 0
[고사 기간 · 응시 과목 접힘과 교시 추가](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=480-22152) | 1000×720 | 73 | 13, 12, 15 | 0 | 15
[고사 기간 · 4교시 추가 후 · 단축일 유지](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=480-22384) | 1000×720 | 79 | 13, 12, 15 | 0 | 17
[시간 묶음 · 위쪽 정리 (상태 한 줄 + 경계선)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=483-22368) | 1000×265 | 11 | 13, 12 | 0 | 0
[인쇄 미리보기 · A4 · 모든 학생 (학년 고르기)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=483-22397) | 1120×720 | 16 | 13, 12, 14 | 0 | 0
[인쇄 미리보기 · 반별 전체 (반 고르기)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=483-22432) | 1120×60 | 8 | 12, 13, 16 | 0 | 0
[진급반 반 배정 · 분리 필요/같은 이름 확인 단추](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=484-22368) | 1000×309 | 43 | 12, 13, 15 | 1 | 0
[교점 업데이트 · v0.7.2 · 버전 기록](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=494-22368) | 1000×720 | 59 | 13, 12, 14 | 0 | 5
[교점 다운로드 · Windows v0.7.2](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=494-22441) | 1440×586 | 6 | 59, 14, 16 | 0 | 0
[진급반 반 배정 · 분리 필요 학생 모두 표시](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=496-22466) | 1000×309 | 43 | 12, 13, 15 | 1 | 0
[진급반 조건 · 운동부·쌍둥이·같은 이름 기본 분리](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=499-22466) | 1000×447 | 16 | 13, 12, 15 | 0 | 0
[이동반 자동 편성 · 결과 창 (미배정 있음)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=500-22466) | 1000×560 | 15 | 13, 12, 18 | 0 | 1
[이동반 자동 편성 · 결과 창 (모두 배정)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=500-22507) | 1000×560 | 12 | 13, 12, 18 | 0 | 1
[교점 업데이트 · v0.7.3 · 버전 기록](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=503-22670) | 1000×720 | 59 | 13, 12, 14 | 0 | 5
[교점 다운로드 · Windows v0.7.3](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=503-22743) | 1440×586 | 6 | 59, 14, 16 | 0 | 0
[학생 자료 · 학생별 이수학점 · 지난 학년도 상자 (12-30)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=504-22566) | 1120×720 | 20 | 13, 12, 15 | 0 | 5
[/promote · 반 배정 · 반별 선택 과목 인원 · 선택 과목 줄 (12-30)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=508-23341) | 1000×720 | 388 | 12, 11, 13 | 88 | 8
[/work/unassigned (진급 적용 · 미배정 0명 · 빈 화면 가운데)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=509-22679) | 1000×720 | 37 | 13, 12, 17 | 0 | 5
[이동반 작업표 · 새 창 (12-30)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=514-22653) | 1402×836 | 281 | 12, 13, 15 | 0 | 0
[/promote · 반 배정 · 학생 찾기 · 반 목록 모두 펼침 (12-30)](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=528-22653) | 1000×720 | 462 | 12, 11, 13 | 88 | 8
[교점 업데이트 · v0.7.4 · 버전 기록](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=536-22718) | 1000×720 | 59 | 13, 12, 14 | 0 | 5
[교점 다운로드 · Windows v0.7.4](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=536-22889) | 1440×586 | 6 | 59, 14, 16 | 0 | 0
[중앙 빈 화면 · 이동반 편성 / 편성 작업표](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=538-22816) | 960×600 | 8 | 13, 17, 14 | 0 | 0
[중앙 빈 화면 · 진급 적용 / 모의안 검토](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=538-22845) | 960×600 | 5 | 14, 17, 13 | 0 | 0
[중앙 빈 화면 · 학생 자료 / 전입생 관리](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=538-22869) | 960×600 | 5 | 14, 17, 13 | 0 | 0
[중앙 빈 화면 · 편제표 / 점검표](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=538-22893) | 960×600 | 5 | 14, 17, 13 | 0 | 0
[중앙 빈 화면 · 시간표 / 특별실](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=538-22917) | 960×600 | 5 | 14, 17, 13 | 0 | 0
[중앙 빈 화면 · 이동반 편성 / 시수표](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=538-22941) | 960×600 | 8 | 13, 17, 14 | 0 | 0
[중앙 빈 화면 · 시간표 / 학급별](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=538-22970) | 960×600 | 5 | 14, 17, 13 | 0 | 0
[중앙 빈 화면 · 버전 / 버전 기록](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=538-22994) | 960×600 | 5 | 14, 17, 13 | 0 | 0
[중앙 빈 화면 · 고사 / 출석부](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=539-22816) | 960×600 | 5 | 14, 17, 13 | 0 | 0
[중앙 빈 화면 · 이동반 편성 / 확정](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=539-22840) | 960×600 | 8 | 13, 17, 14 | 0 | 0
[시간표 만들기 · 진행 중](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=540-22816) | 960×600 | 6 | 13, 14, 17 | 0 | 0
[중앙 빈 화면 · 내보내기 / 시수취합용 파일](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=541-22816) | 960×600 | 5 | 14, 17, 13 | 0 | 0
[중앙 빈 화면 · 고사 / 시간표](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=541-22840) | 960×600 | 5 | 14, 17, 13 | 0 | 0
[중앙 빈 화면 · 편제표 / 학년도 보기](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=541-22864) | 960×600 | 5 | 14, 17, 13 | 0 | 0
[내보내기 · 운영 관리 및 점검](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=544-22816) | 2040×2070 | 210 | 15, 20 | 0 | 0
[운영 관리 2차 · 적용과 대조](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=550-22816) | 2040×1664 | 168 | 15, 20 | 0 | 0
[운영 관리 · 유아이볼 조사 반영 · 730px](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=551-22816) | 1532×1392 | 230 | 14, 13, 18 | 0 | 0
[편성 조건](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=511-22656) | 1280×720 | 26 | 15, 14, 19 | 0 | 1
[시간 배치](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=511-22693) | 1280×720 | 54 | 15, 14, 19 | 0 | 2
[학생별 배정](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=511-22763) | 1280×720 | 49 | 15, 14, 19 | 0 | 2
[과목별 인원](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=511-22827) | 1280×720 | 49 | 15, 14, 19 | 0 | 2
[계산 중](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=511-22891) | 1280×720 | 23 | 14, 15, 22 | 0 | 2
[편성안 비교](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=511-22925) | 1280×720 | 27 | 15, 14, 22 | 0 | 3
[변경 미리보기](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=511-22966) | 1280×720 | 54 | 15, 14, 19 | 0 | 2
[검토 및 확정](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=511-23036) | 1280×720 | 27 | 15, 14, 19 | 0 | 1
[계산 시작 · 블록 준비](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=516-22668) | 1280×720 | 23 | 14, 15, 22 | 0 | 2
[편성안 탐색 · 블록 배치](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=516-22718) | 1280×720 | 23 | 14, 15, 22 | 0 | 2
[시수표 · 편성 전 미리보기](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=521-22672) | 1280×720 | 62 | 14, 15, 19 | 0 | 0
[확정 · 두 학기 검토](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=521-22804) | 1280×720 | 61 | 14, 15, 19 | 0 | 1
[확정 · 편성 완료](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=521-22936) | 1280×720 | 61 | 14, 15, 19 | 0 | 1
[확정 · 한 학기 미완료](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=521-23068) | 1280×720 | 61 | 14, 15, 19 | 0 | 1
[편성 작업표 · 새 메뉴](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=521-23200) | 1280×720 | 56 | 15, 14, 19 | 0 | 2
[전입생 등록](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=526-22654) | 1120×720 | 29 | 14, 15, 18 | 0 | 1
[전적교 과목 입력](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=526-22699) | 1120×720 | 43 | 14, 15, 18 | 0 | 1
[이수 검토](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=526-22760) | 1120×720 | 40 | 14, 15, 19 | 0 | 1
[학생별 이수학점](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=526-22812) | 1120×720 | 28 | 14, 15, 19 | 0 | 0
[공동교육과정 반영](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=526-22848) | 1120×720 | 32 | 14, 15, 16 | 0 | 0
[전입생 이수 검토표](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=526-22889) | 1120×720 | 34 | 14, 15, 22 | 0 | 0
[편제표 점검 · 상한](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=526-22929) | 1120×720 | 12 | 14, 15, 16 | 0 | 0
[입력 오류 및 중복](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=526-22946) | 1120×720 | 43 | 14, 15, 18 | 0 | 1
[필수 이수 전망 · 선택으로 충족](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=529-22722) | 1120×720 | 41 | 14, 15, 17 | 0 | 1
[필수 이수 전망 · 공통과목 누락](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=529-22814) | 1120×720 | 41 | 14, 15, 17 | 0 | 1
[필수 이수 전망 · 정보 부족](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=529-22906) | 1120×720 | 41 | 14, 15, 17 | 0 | 1
[전입 학기와 인정 과목 연결](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=529-22998) | 1120×720 | 27 | 14, 15, 19 | 0 | 1
[상한 상세 · 공동 이수 없음](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=532-22726) | 568×432 | 10 | 13, 16, 14 | 0 | 0
[상한 상세 · 초과](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=532-22743) | 568×552 | 17 | 13, 17, 14 | 0 | 0
[상한 상세 · 상한 도달](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=532-22770) | 568×552 | 17 | 13, 17, 14 | 0 | 0
[색](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=145-324) | 1520×624 | 41 | 13, 12 | 0 | 0
[글자](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=145-406) | 811×583 | 27 | 13, 12, 15 | 0 | 0
[간격·모서리](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=145-434) | 992×434 | 15 | 13, 12, 15 | 0 | 0
[2차 시안 부품](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=146-323) | 1830×996 | 121 | 12, 13, 15 | 0 | 2
[화면 틀](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=147-325) | 2910×958 | 321 | 13, 12 | 0 | 39
[기본 부품](https://www.figma.com/design/ZXUZuw1azAx294TSzg7aSj/Gyojeom?node-id=147-1618) | 2861×1610 | 97 | 13, 12, 18 | 0 | 21
