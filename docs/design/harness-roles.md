> **한 줄 요약:** 에이전트 5개가 각자 `docs/design/run/0N/` 폴더 하나만 고치고, 판정은 인터넷 없이 도는 스크립트 `check:design`이 한다. 승인 기록과 규칙 파일은 사람만 바꾼다.

# 하네스 역할 (R6)

- 작성일: 2026-12-16 · 상태: 확정
- 근거: [harness-pipeline.md](harness-pipeline.md), [harness-files.md](harness-files.md), [harness-gates.md](harness-gates.md)

## 에이전트

| 역할 | 단계 | 고칠 수 있는 폴더 (1개) | 쓰는 도구 |
|---|---|---|---|
| design-researcher | ① | `docs/design/run/01/` | 파일 읽기, uibowl 검색 |
| design-planner | ② | `docs/design/run/02/` | 파일 읽기 |
| design-concept | ③ | `docs/design/run/03/` | 파일 읽기, Figma 그리기 |
| design-builder | ④ | `docs/design/run/04/` | 파일 읽기, Figma 그리기 |
| design-reviewer | ⑤ | `docs/design/run/05/` | 파일 읽기, Figma **보기만** (그리기 도구 없음) |

## 판정자 (읽기 전용)

- `npm run check:design` 스크립트. `docs/design/run/state.json`만 쓰고 나머지는 읽기만 한다
- 인터넷에 접속하지 않는다
- 에이전트가 "통과했다"고 말해도 스크립트 숫자가 맞지 않으면 다음 단계로 넘어가지 않는다

## 넘으면 안 되는 선

| 무엇 | 어떻게 막나 |
|---|---|
| `ref/`(실제 학교 파일), `*.gyojeom`(작업 파일) 읽기 | `.claude/settings.json` 읽기 금지 |
| `docs/design/run/approval.md`, `docs/design/design.md` 고치기 | `.claude/settings.json` 쓰기 금지 (에이전트 모두). 바꾸는 사람은 본인뿐 |
| 자기 폴더 밖에 파일 만들기 | `check:design`이 폴더마다 정해진 파일 말고 다른 파일이 **0개**인지 센다 |

## 말로 시키기 (자연어 트리거)

| 이렇게 말하면 | 일어나는 일 |
|---|---|
| "디자인 하네스 시작" / "이어서 해" | `state.json`의 단계부터 이어서 돌린다 |
| "레퍼런스 모아줘" | ①만 |
| "화면 설계해줘" | ②만 |
| "컨셉 시안 그려줘" | ③만, 그리고 승인을 기다린다 |
| "시안 ○ 승인, 이유: …" | 메인 Claude가 이 말 그대로 `run/approval.md`를 쓴다 (에이전트는 못 씀) |
| "디자인 검사해줘" | `npm run check:design`만 |
