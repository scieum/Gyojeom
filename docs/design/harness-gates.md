> **한 줄 요약:** 게이트는 G1~G5 다섯 개이고 모두 숫자로 판정한다. 사람 승인은 G3 한 곳뿐이다. ★ 두 개는 학생 자료가 PC 밖(Figma)으로 나가거나 손 수정 단계가 생기면 걸린다.

# 하네스 게이트 (R5)

- 작성일: 2026-12-16 · 상태: 확정
- 근거: [harness-pipeline.md](harness-pipeline.md), [harness-files.md](harness-files.md), [design.md](design.md), [../story-service.md](../story-service.md)

## 게이트

| 게이트 | 통과 조건 (모두 숫자로 셈) | 실패하면 |
|---|---|---|
| G1 리서치 | `01/references.md`: 화면 12개 모두 레퍼런스 기준 개수(harness-purpose.md) 이상, 각각 uibowl 링크 있음 | ①로 |
| G2 설계 | `02/screen-spec.md`: 화면 12개 모두 목적·요소·상태 3칸이 다 채워짐 + **★②** | ②로 |
| G3 시안 (**사람 승인**) | `03/concept.md`: 키스크린 3개 모두 Figma 링크, 크기 1000×720 + `approval.md`에 날짜·고른 시안·이유가 다 있음 | ③으로 (설계가 틀렸다고 하면 ②로) |
| G4 제작 | `04/screens.json`: 화면 12개, 모두 1000×720 / `04/tokens.json`·`04/components.json`·`04/screens.json` 모두 JSON으로 읽힘 + **★①** | ④로 |
| G5 검토 | `05/review.json`: design.md 규칙 11개의 위반 합계 **0** | ④로 |

- 화면 수(10)와 크기(1000×720)는 [harness-purpose.md](harness-purpose.md)의 입력에서 가져온다
- 같은 단계에서 3번 실패하면 멈추고 사람에게 묻는다 (`state.json`의 `fails`)

## ★ 어기면 안 되는 것과 연결된 조건 (story-service.md)

| ★ | 원래 기준 | 디자인 하네스에서 세는 것 |
|---|---|---|
| ① | 학생 자료가 PC 밖으로 나가지 않는다 | Figma 화면에 들어간 학번 중 `scripts/fixtures.js`의 가짜 학번이 아닌 것 **0개**. 판정 스크립트는 인터넷에 접속하지 않고 `docs/design/run/`의 파일만 읽는다 |
| ② | 손으로 고치는 단계가 0개 | `02/screen-spec.md`에서 프로그램 밖에서 손으로 고치는 단계("엑셀을 열어 고친다" 등) **0개** |

- ★①은 학번만 센다. 실제 이름은 못 잡으므로 R6에서 에이전트가 `ref/`(실제 학교 파일)를 읽지 못하게 막는다

## 사람 승인 지점

- **G3 한 곳뿐.** 승인자는 본인 ([harness-purpose.md](harness-purpose.md))
- story-service.md의 ③ "첫 시도에 오류 없이 올라감"은 디자인 하네스가 아니라 앱 S10·S11에서 확인한다

## 판정 스크립트

- `npm run check:design` 하나로 돌린다 (`check:sN`과 같은 방식)
- `state.json`의 지금 단계 게이트만 검사한다. 통과하면 `stage`를 올리고, 실패하면 그 단계 `fails`를 1 올린다
- Figma 값은 ④ 에이전트가 미리 JSON으로 꺼내 두고, 스크립트는 그 파일만 읽는다
