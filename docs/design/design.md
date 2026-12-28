> **한 줄 요약:** 교점 화면은 옅은 회색 바탕 위 흰 작업 판 하나에, 겹치는 정보 없이 중간 정도 여백으로 담는다(Linear식 밝은 화면). 왼쪽 사이드바(폭 180, 접으면 48)에 주제별 메뉴 8개를 두고, 오른쪽 상세 판은 무언가를 골랐을 때만 연다. 색은 숫자·상태·주요 버튼에만 쓰고 키컬러는 인디고(#4c6ef5). 그림자 없이 1px 선으로 구분하고, 누르는 것은 모서리 8, 알약 모양은 쓰지 않는다. 맨 끝의 규칙 묶음이 ⑤ 검토의 유일한 기준이다.

# 교점 디자인 가이드 (design.md)

- 작성일: 2026-12-16 · 상태: **출발값** (사용자가 준 예시 design.md의 값을 그대로 가져왔다. ③ 컨셉 시안 승인 때 바꿀 수 있다)
- 바꾼 것: 화면 크기를 390×844에서 **1000×720**(`main.js` 창 크기)으로 바꿨다. 교점 화면에는 사진이 없어서 사진·초상화·아이콘 구름·스크롤 띠 관련 내용은 뺐다
- 이 파일이 디자인 규칙의 유일한 기준(SSOT)이다. 숫자는 여기서만 고친다
- 2026-12-26 사용자 결정으로 바꿈: 사이드 메뉴 → 위 단계표 + 오른쪽 요약 칸(뮤즈바이식), 색을 더 써서 밝게, 키컬러 #0066ff → 인디고 #4c6ef5, 주요 버튼을 키컬러로 채움, 노랑 "확인 필요" 색 추가
- 2026-12-28 사용자 결정(시안 I 승인)으로 바꿈: 하늘빛 바탕 → 옅은 회색 바탕 + 흰 작업 판, 64px 머리줄·단계표 → 40px 한 줄 + 접히는 단계 표시, 오른쪽 요약 칸 → 오른쪽 상세 판(320, 뒤에 280으로 바꿈), 글자 크기 축소(본문 15→13, 화면 제목 28→18), 누르는 것 높이 44→32(표 안 28), 표 줄 높이 32–40, 상태 점·단축키 표시·거르기 버튼·정원 대비 막대 추가, 간격 0 허용
- 2026-12-28 사용자 결정으로 바꿈: 맨 위 40px 한 줄 없앰 → 왼쪽 사이드바(Linear식, 폭 200, 접으면 48). 8단계는 사이드바 세로 목록으로 옮김
- 2026-12-28 사용자 결정: 입학 표기는 "2026학년도 입학"으로 쓴다 ("2026 입학", "2026년 입학" 아님)
- 2026-12-28 사용자 결정으로 바꿈: 가운데 목록이 좁아 글자가 잘려서 사이드바 200→180, 상세 판 320→280. 표 글자는 자르지 않고 두 줄로 쓰며, 제목 옆 숫자는 가장 중요한 한두 개만 둔다
- 2026-12-28 사용자 결정(2차 시안, Figma 페이지 "2차 시안 (12-28)")으로 바꿈: 8단계 목록 → 주제별 메뉴 8개(decisions 17), "촘촘하게" → 중간 여백(너무 빽빽해도 너무 비어도 싫다는 의견), 15px 보통 굵기 글자 추가, 상세 판은 고를 때만, 학생이 적은 목록 줄 높이 64까지, 새 부품 8개(화면 안 탭·고르기 카드·성별 점·체크박스·그래프·시간표 격자·인쇄 미리보기·다른 서비스 로고), 색 예외 3가지(다른 서비스 로고·교점 로고·교과별 옅은 색), 인쇄 미리보기 예외, 로고는 영어 "Gyojeom"

## Overview

교점은 실무 담당 교사가 수강신청 결과를 올리고, 이동반을 편성하고, 자료를 내보내는 Windows 데스크톱 프로그램이다. 화면의 주인공은 학생·과목·분반 표와 숫자(미배정 N명 등)이고, 화면 틀은 눈에 띄지 않아야 한다.

- 화면 바탕은 옅은 회색(`{colors.page}` #f3f3f3), 그 위 흰 작업 판(`{colors.canvas}`) 하나, 글자는 거의 검정(`{colors.ink}` #141414). 검정 바탕·진한 띠는 쓰지 않는다 (눈 피로, 2026-12-28 사용자 의견)
- 구분은 그림자가 아니라 바탕색 차이와 1px 선으로 한다
- **중간 여백:** 같은 정보를 두 번 보여 주지 않고, 긴 안내 문단은 한 줄로 줄인다. 남은 내용은 작업 판 폭에 맞게 넓고 크게(표·설명 15px) 배치해서, 너무 빽빽하지도 텅 비지도 않게 한다 (2026-12-28 2차 시안)
- 누를 수 있는 것(버튼, 배지, 토글, 입력칸, 거르기 버튼)은 모두 모서리 8(`{rounded.sm}`), 작업 판·카드는 12(`{rounded.md}`). 알약 모양은 쓰지 않는다 (2026-12-26 사용자 결정)
- 키컬러는 인디고(`{colors.accent}` #4c6ef5) 하나. 주요 버튼, 진행 막대의 지금 칸, 고른 항목에 쓴다. 상태색(빨강·초록·노랑)은 상태를 알리는 글자·배지·점·막대에만 쓴다
- 왼쪽 사이드바가 주제별 메뉴(아무 메뉴나 바로 열림, 할 일이 남은 곳에만 숫자)를, 오른쪽 상세 판이 고른 항목의 자세한 내용과 동작을 보여 준다. 상세 판은 무언가를 골랐을 때만 연다. 사이드바 바탕은 화면 바탕과 같은 옅은 회색이다 (진한 색 사이드바는 쓰지 않는다)
- 글꼴은 Pretendard 하나. 제목 700, 본문 400, 안내 문장 300으로 굵기 차이를 둔다

## Colors

### 기본·강조

| 토큰 | 값 | 쓰는 곳 |
|---|---|---|
| `{colors.primary}` / `{colors.accent}` | #4c6ef5 | 키컬러 인디고. 주요 버튼 채움, 진행 막대 지금 칸, 고른 후보 테두리 |
| `{colors.on-primary}` | #ffffff | 주요 버튼 위 글자 |

### 바탕

| 토큰 | 값 | 쓰는 곳 |
|---|---|---|
| `{colors.page}` | #f3f3f3 | 화면 전체 바탕 (옅은 회색), 사이드바 바탕 |
| `{colors.canvas}` | #ffffff | 작업 판, 카드, 표 |
| `{colors.canvas-soft}` | #f3f3f3 | 강조 영역, 토글 바탕, 표 머리줄, 보조 버튼 |
| `{colors.field}` | #f0f0f0 | 입력칸 채움 |
| `{colors.hairline-soft}` | #f0f0f0 | 카드 1px 테두리 |
| `{colors.hairline}` | #e0e0e0 | 테두리 버튼, 표 줄 구분 |

### 글자

| 토큰 | 값 | 쓰는 곳 |
|---|---|---|
| `{colors.ink}` | #141414 | 제목, 본문 |
| `{colors.ink-soft}` | #262626 | 보조 제목 |
| `{colors.text-muted}` | #707070 | 설명, 보조 숫자 |
| `{colors.text-faint}` | #adadad | 입력 안내 글자, 덜 중요한 정보 |

### 상태색 (2026-12-26 추가)

| 토큰 | 값 | 쓰는 곳 |
|---|---|---|
| `{colors.accent-soft}` | #edf2ff | 표에서 고른 줄 바탕 |
| `{colors.warning}` | #f59f00 | 확인 필요(짝 안 맞음 등)의 글자·숫자 |
| `{colors.warning-soft}` | #fff8e6 | 위 상태의 배지·알림 바탕 |
| `{colors.danger}` | #e03131 | 미배정 있음, 막힌 이유 등 고쳐야 할 것의 글자·숫자 |
| `{colors.danger-soft}` | #fff0f0 | 위 상태의 배지·알림 바탕 |
| `{colors.success}` | #2f9e44 | 미배정 0명, 짝 안 맞음 0명 등 다 된 것의 글자·숫자 |
| `{colors.success-soft}` | #ebfbee | 위 상태의 배지·알림 바탕 |

- 빨강·초록·노랑은 상태를 알리는 글자와 배지에만 쓴다. 버튼 채움에는 쓰지 않는다
- slices.md S6의 "미배정 0명(초록) / 미배정 있음(빨강)"을 이 색으로 따른다

### 예외 색 (2026-12-28 2차 시안)

| 값 | 쓰는 곳 | 왜 |
|---|---|---|
| #d97757 | Claude 로고 | 다른 서비스 로고는 그 회사 색 그대로 쓴다. ChatGPT 로고는 `{colors.ink}` |
| #10132c | 교점 로고("Gyojeom") 그림 | 원래 로고 부품의 색 |
| 상태색의 옅은 색(`-soft`)·`{colors.accent-soft}`·`{colors.canvas-soft}` | 학생용 편제표·시간표 격자의 교과별 옅은 바탕, 편제표의 학생 선택 그룹별 바탕 | 상태가 아니라 교과·그룹 구분. 이 세 곳에서만 허용 |

## Typography

**Pretendard** 하나만 쓴다 (2026-12-29 사용자 결정으로 IBM Plex Sans KR에서 바꿈: 앱 안에 넣어 교사 PC에 따로 설치하지 않아도 되고, 앱과 시안이 같은 글꼴이 되게. 그 전 2026-12-26에는 Pretendard → IBM Plex Sans KR) (Light 300 · Regular 400 · SemiBold 600 · Bold 700). 대체 글꼴: `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`

| 토큰 | 크기 | 굵기 | 줄 간격 | 쓰는 곳 |
|---|---|---|---|---|
| `{typography.display}` | 20 | 700 | 1.3 | 숫자 카드의 핵심 숫자 |
| `{typography.heading-1}` | 18 | 700 | 1.35 | 화면 제목, 상세 판 제목 |
| `{typography.heading-2}` | 15 | 700 | 1.4 | 구역 제목 (막힌 학생, 분반별 인원 등) |
| `{typography.title}` | 13 | 600 | 1.4 | 강조 줄, 표의 학생 이름 |
| `{typography.body-lg}` | 15 | 400 | 1.5 | 넓은 표 칸, 카드 설명 (2026-12-28 2차 시안 추가) |
| `{typography.body}` | 13 | 400 | 1.5 | 기본 본문, 표 칸 |
| `{typography.link}` | 13 | 600 | 1.4 | 버튼 글자, 링크 |
| `{typography.label}` | 12 | 600 | 1.4 | 배지 글자, 표 머리줄 |
| `{typography.caption}` | 12 | 400 | 1.4 | 보조 설명, 학번, 단축키 표시 |

- 자간은 모두 0. 대문자 변환은 쓰지 않는다
- 2026-12-28 시안 I에 맞춰 줄였다 (본문 15→13, 화면 제목 28→18). 2차 시안에서 여백이 많아지자 넓은 표·설명에는 `{typography.body-lg}` 15px을 다시 쓴다

## Layout

- **간격 단위:** 8px, 반 단계 4px
- **간격 토큰:** `{spacing.none}` 0 (표 줄·막대처럼 붙어 있어야 하는 것) · `{spacing.xxs}` 4 · `{spacing.xs}` 8 · `{spacing.sm}` 12 · `{spacing.md}` 16 · `{spacing.lg}` 24 · `{spacing.xl}` 32 · `{spacing.section}` 48 · `{spacing.section-lg}` 64
- **화면 크기:** 1000 × 720 (Figma 기준 틀). 태블릿·휴대폰은 다루지 않는다
- 작업 판 안쪽 좌우 여백 `{spacing.md}`, 구역 사이는 1px `{colors.hairline}` 선으로 나눈다
- **공통 화면 틀 (2026-12-28, 2차 시안):** 맨 위 한 줄 없음
  - 왼쪽 사이드바(폭 180, 접으면 48, `{colors.page}` 바탕, 오른쪽 선 없음). 위에서부터: 로고 "Gyojeom"(원래 로고 부품, 한글로 바꾸지 않음) + 접기 버튼 / "2026학년도 입학 · 2학년 ▾" 고르기 / 찾기 "Ctrl K" / **주제별 메뉴 8개**: 편제표 · 학생 자료 · 진급반 · 분반 · 배정 · 시간표 · 고사 · 내보내기(번호·체크·자물쇠 없음, 아무 메뉴나 바로 열림, 할 일이 남은 곳에만 오른쪽 작은 숫자 — 확인 필요 `{colors.warning}`, 고쳐야 할 것 `{colors.danger}`, 지금 메뉴는 `{colors.canvas}` 흰 바탕) / 1px `{colors.hairline}` 구분선 / 버전 · 백업 · AI 연결 / 맨 아래 "다음: …" 한 줄(권장 순서 안내, decisions 17)과 상태 점 "저장됨"
  - 접으면 아이콘만 남는다 (반이 많은 진급반 배정처럼 폭이 필요한 화면)
  - 작업 판(`{colors.canvas}`, 1px `{colors.hairline}`, `{rounded.md}`): 사이드바 오른쪽에 붙여 위·오른쪽·아래 `{spacing.xs}` 여백에 하나만 둔다. 맨 위 제목 줄(화면 제목 + 화면 안 탭 + 오른쪽 끝 버튼 하나)
  - 한 메뉴 안의 화면 여러 개는 제목 옆 **화면 안 탭**으로 오간다 (예: 편제표 — 과목표 / 선택 그룹 / 점검 / 학년도 보기 / 기준표)
  - 제목 줄 아래: 목록·표 영역. 무언가를 고르면 오른쪽에 상세 판(폭 280, 왼쪽 1px `{colors.hairline}`)이 열리고, 맨 아래에 그 항목의 주요 버튼이 있다. 고른 것이 없으면 상세 판 없이 목록이 작업 판 폭을 다 쓴다
  - 처음 화면·새 작업 화면은 사이드바의 주제 메뉴 자리에 "새 작업 · 작업 열기 · AI 연결"만 두고, 상세 판 없이 작업 판 하나로 쓴다
- 버튼은 높이가 고정된 모서리 8 네모이고 좌우 안쪽 여백은 `{spacing.sm}`. 입력칸 안쪽 여백은 `{spacing.xs} {spacing.sm}`
- 누르는 것의 높이는 32px 이상. 표 줄 안의 버튼·거르기 버튼만 28px까지 허용한다
- 표 줄 높이는 32–40. 두 줄이 필요한 칸(이름 아래 학번, 과목 아래 막힌 이유)은 줄 높이 48까지 허용하고, 글자를 말줄임이나 잘림으로 끊지 않는다. 줄이 몇 개 안 되는 목록(미배정 학생 등)은 64까지 허용한다 (2차 시안)
- **인쇄 미리보기 예외:** 출석부·학생용 편제표처럼 종이를 보여 주는 미리보기 안에서는 모서리 0, 줄 높이 24를 허용한다 (인쇄물 모양)
- 제목 줄 옆 숫자는 가장 중요한 한두 개만 둔다. 나머지 숫자는 거르기 버튼 개수로 보여 준다

## Elevation & Depth

| 단계 | 처리 | 쓰는 곳 |
|---|---|---|
| 바탕 | `{colors.page}` | 화면 전체 바탕, 사이드바 |
| 0 | `{colors.canvas}` 위에 그대로 | 작업 판·표 안 대부분 |
| 1 | `{colors.canvas-soft}` 채움, 테두리 없음 | 고른 거르기 버튼, 찾기 칸, 토글 바탕 |
| 2 | 1px `{colors.hairline}` 테두리 | 작업 판, 후보 카드, 버튼 |
| 키컬러 | `{colors.primary}` 채움 + `{colors.on-primary}` 글자 | 주요 버튼 |

- 그림자는 쓰지 않는다. 예외는 토글에서 선택된 칸(`segmented-control-active`) 하나뿐이다

## Shapes

| 토큰 | 값 | 쓰는 곳 |
|---|---|---|
| `{rounded.none}` | 0 | 표 칸, 체크박스, 인쇄 미리보기 종이 |
| `{rounded.sm}` | 8 | 버튼, 배지, 토글, 입력칸, 거르기 버튼, 후보 카드, 단축키 표시 |
| `{rounded.md}` | 12 | 작업 판, 카드 |

- 알약 모양(모서리 9999)은 쓰지 않는다. 2026-12-26 16·24·9999에서 바꿈

## Components

- **`button-primary`**: `{colors.primary}` 채움, `{colors.on-primary}` 글자(`{typography.link}`), `{rounded.sm}`. 화면마다 가장 중요한 동작 하나 (확정, 저장 등)
- **`button-outline`**: `{colors.canvas}` 채움, 1px `{colors.hairline}` 테두리, `{rounded.sm}`. 두 번째 동작
- **`button-soft`**: `{colors.canvas-soft}` 채움, 테두리 없음, `{rounded.sm}`. 보조 동작
- **`text-input`**: `{colors.field}` 채움, 테두리 없음, `{rounded.sm}`, 안쪽 여백 `{spacing.sm} {spacing.md}`. 누르면 2px `{colors.ink}` 테두리
- **`segmented-control`**: `{colors.canvas-soft}` 바탕(`{rounded.sm}`) + 선택된 칸은 `{colors.canvas}` 흰 칸(`{rounded.sm}`)
- **`badge`**: `{rounded.sm}`, `{typography.label}`
- **`card`**: `{colors.canvas}` 채움, 1px `{colors.hairline}`, `{rounded.md}`, 안쪽 여백 `{spacing.md}`
- **`data-table`**: 머리줄 글자 `{typography.caption}` `{colors.text-muted}`, 칸 글자 `{typography.body}`, 줄 높이 32–40, 줄 구분 1px `{colors.hairline}`. 고른 줄은 `{colors.accent-soft}` 바탕
- **`sidebar`**: 왼쪽 사이드바. 폭 180(접으면 48), `{colors.page}` 바탕, 안쪽 여백 `{spacing.xs}`, 그림자·오른쪽 선 없음. 로고는 "Gyojeom" 부품, 메뉴는 주제별 8개 + 버전·백업·AI 연결
- **`nav-item`**: 사이드바 한 줄. 높이 32, `{rounded.sm}`, 안쪽 좌우 `{spacing.xs}`, 글자 `{typography.body}`. 고른 것은 `{colors.canvas}` 흰 바탕 + `{typography.title}`
- **`detail-panel`**: 오른쪽 상세 판. 폭 280, `{colors.canvas}`, 왼쪽 1px `{colors.hairline}`, 안쪽 여백 `{spacing.md}`. 제목 `{typography.heading-1}`, 맨 아래 `button-primary`
- **`filter-chip`**: 거르기 버튼. 높이 28, `{rounded.sm}`, 평소 1px `{colors.hairline}` 테두리, 고른 것은 `{colors.canvas-soft}` 채움. "시간 겹침 2"처럼 개수를 붙인다
- **`status-dot`**: 지름 6 점 + `{typography.caption}` 글자. 상태색(초록 저장됨, 빨강 막힘, 노랑 확인 필요, 회색 꺼짐)
- **`key-hint`**: 단축키 표시("Ctrl K", "Ctrl F"). 1px `{colors.hairline}`, `{rounded.sm}`, `{typography.caption}` `{colors.text-muted}`
- **`capacity-bar`**: 정원 대비 막대. 높이 3, 바탕 `{colors.hairline-soft}`, 채움 `{colors.text-muted}`, 가득 차면 `{colors.warning}`, 넘으면 `{colors.danger}`

### 2차 시안에서 더한 부품 (2026-12-28)

- **`page-tabs`**: 화면 안 탭. 제목 옆에 두고 `segmented-control`과 같은 모양(`{colors.canvas-soft}` 바탕 + 고른 칸 흰색). 한 메뉴 안의 화면을 오간다
- **`choice-card`**: 고르기 카드. `card`에 아이콘 또는 로고(40) · 이름(`{typography.heading-2}`) · 설명 한 줄(`{typography.body-lg}` `{colors.text-muted}`) · 아래쪽 상태 점 + 버튼 하나. 2~3장 나란히 (시작 방법, AI 연결)
- **`gender-dot`**: 성별 표시. 지름 6, 남 `{colors.text-muted}` 채운 점 / 여 `{colors.text-muted}` 1px 빈 점. 색으로 나누지 않는다
- **`checkbox`**: 16×16, 모서리 0, 평소 1px `{colors.hairline}`, 고르면 `{colors.ink}` 채움 + 흰 체크 (키컬러 개수를 아끼려고 인디고를 쓰지 않음)
- **`chart`**: 방사형(과목군별 등급)·꺾은선(학기별 등급) 그래프. 선·점은 `{colors.accent}`, 비교선(반 평균)은 `{colors.text-muted}` 점선, 눈금은 `{colors.hairline}`, 글자 `{typography.caption}`. 그래프 안 선·점은 키컬러 개수에 세지 않는다
- **`timetable-grid`**: 요일×교시 격자. 칸 1px `{colors.hairline}`, 이동반 칸 `{colors.accent-soft}` 바탕, 겹친 칸만 1px `{colors.danger}` 테두리
- **`print-preview`**: 종이 미리보기(출석부·학생용 편제표). 흰 종이 1px `{colors.hairline}`, 모서리 0, 표 줄 24 (인쇄 미리보기 예외)
- **`brand-logo`**: 다른 서비스 로고(Claude·ChatGPT). 40×40, 바탕 없음, 그 회사 색(예외 색)

## Do's and Don'ts

### Do

- 화면 바탕은 `{colors.page}` 옅은 회색, 작업 판·표는 `{colors.canvas}` 흰색으로 둔다
- 한 화면에서 찾기·원인 보기·고치기가 다 되게 하되, 상세 판은 무언가를 골랐을 때만 연다
- 편제표는 모든 과목을 한 줄씩 **한 표에 길게** 둔다. 열은 구분 · 그룹 · 교과(군) · 유형 · 과목 · 학점 · 학기. 구분 칸은 "학교 지정"·"학생 선택" 두 칸만 위아래로 합친다. 학생 선택은 그룹 칸을 그룹마다 합쳐("2-1 A그룹 / 택2 · 8학점") 같은 그룹끼리 묶고, 그룹마다 옅은 색을 칠한다. 교과(군)도 같은 교과끼리 합친다. 그룹 머리 줄로 표를 끊지 않는다 (2026-12-28 사용자 결정)
- 누를 수 있는 것은 모두 `{rounded.sm}`(8)로 만든다
- 주요 버튼은 `{colors.primary}` 인디고로 채운다. 한 화면에 주요 버튼은 하나
- `{colors.accent}`는 한 화면에 4개 이하로 쓴다
- 제목은 Pretendard 700으로 쓴다

### Don't

- 그림자를 넣지 않는다
- 진한 색 사이드바를 쓰지 않는다
- 검정 바탕이나 진한 띠로 대비를 세게 주지 않는다
- 메뉴에 번호·체크·자물쇠를 달아 순서를 강제하지 않는다 (decisions 17)
- 같은 정보를 두 번 보여 주거나 긴 안내 문단을 넣지 않는다. 그렇다고 화면 대부분을 비워 두지도 않는다
- 로고 글자를 한글 "교점"으로 바꾸지 않는다
- 시간 묶음과 선택 그룹을 둘 다 "A"로만 부르지 않는다. 시간 묶음은 "A타임", 선택 그룹은 "A그룹"으로 쓴다 (2026-12-28 사용자 결정)
- 캐릭터 색상 고르기를 처음 화면이나 사이드바에 두지 않는다. 사이드바 아래 "프로필" 화면에서 고른다 (2026-12-28 사용자 결정)
- 표 글자를 칸 폭에서 잘리게 두지 않는다
- 인디고 말고 다른 키컬러, 그라데이션을 넣지 않는다
- 자간을 조정하거나 전부 대문자로 쓰지 않는다
- 평소 상태의 입력칸에 테두리를 넣지 않는다
- 알약 모양(모서리 9999)을 쓰지 않는다

## 규칙 묶음 (⑤ 검토 스크립트가 읽는 부분)

아래 JSON이 판정 기준이다. 위 설명과 숫자가 다르면 이 JSON이 맞다.

```json
{
  "frame": { "width": 1000, "height": 720 },
  "colors": ["#141414", "#ffffff", "#f5f7ff", "#f3f3f3", "#f0f0f0", "#e0e0e0", "#262626", "#707070", "#adadad", "#4c6ef5", "#edf2ff", "#e03131", "#fff0f0", "#2f9e44", "#ebfbee", "#f59f00", "#fff8e6", "#d97757", "#10132c"],
  "accent": { "color": "#4c6ef5", "maxPerScreen": 4, "allowAsButtonFill": true },
  "shadow": { "max": 0, "allowedComponents": ["segmented-control-active"] },
  "radius": { "allowed": [0, 8, 12], "controlRadius": 8, "controlComponents": ["button", "badge", "segmented-control", "text-input"] },
  "font": { "families": ["Pretendard"], "sizes": [12, 13, 15, 18, 20], "weights": [300, 400, 600, 700], "headingWeight": 700 },
  "letterSpacing": { "allowed": [0] },
  "textCase": { "uppercase": false },
  "spacing": { "allowed": [0, 4, 8, 12, 16, 24, 32, 48, 64] },
  "input": { "restingBorder": false }
}
```

| # | 규칙 | 셀 수 있는 형태 |
|---|---|---|
| 1 | 색 | `colors`에 없는 색 0개 |
| 2 | 강조색 | accent 사용 화면당 4개 이하 (주요 버튼 채움은 허용) |
| 3 | 그림자 | 그림자 0개 (`segmented-control-active` 예외) |
| 4 | 모서리 | `radius.allowed` 밖의 값 0개 |
| 5 | 누르는 것 모서리 | 버튼·배지·토글·입력칸 중 모서리 8이 아닌 것 0개 |
| 6 | 글꼴 | Pretendard가 아닌 글꼴 0개 |
| 7 | 글자 크기·굵기 | 허용 밖 크기·굵기 0개, 굵기가 700이 아닌 제목 0개 |
| 8 | 자간·대문자 | 자간 0이 아닌 글자 0개, 전부 대문자 0개 |
| 9 | 간격 | `spacing.allowed` 밖의 값 0개 |
| 10 | 입력칸 | 평소 상태 테두리 0개 |
| 11 | 화면 크기 | `frame`과 다른 화면 0개 |
