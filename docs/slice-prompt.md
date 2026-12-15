# 슬라이스 하나를 만들 때 쓰는 프롬프트

`[SN]`만 바꿔서 그대로 붙여 넣는다.

```
docs/slices.md의 [SN]만 구현해줘. 다른 슬라이스는 건드리지 마.

시작 전에:
- CLAUDE.md, docs/04_prd.md, docs/03_domain-story.md, docs/decisions.md, docs/slices.md를 읽어
- 무엇을 만들고 어떤 파일을 바꿀지 쉬운 말로 먼저 말해줘

만들 때:
- slices.md에 적힌 화면(주소·상태), PC 안 처리, 작업 파일의 표, 권한(확정 뒤 잠금 등)을 모두 포함해
- 화면은 기능만 확인할 수 있는 아주 단순한 Tailwind UI로
- 학생 자료는 PC 밖으로 보내지 마 (지킬 것 1). 서버·Supabase·로그인은 쓰지 않아 (decisions 11·13번)
- 실제 학생 파일은 저장소에 올리지 마. 시험용 파일은 가짜 이름으로 만들어
- slices.md와 다르게 해야 할 게 생기면 멈추고 먼저 물어봐

끝나면:
- npm test와 npm run check:sN으로 실제 프로그램을 띄워 "완료 조건"을 확인하고 결과를 알려줘
  (내가 직접 해야 하는 단계가 있으면 번호 붙여서)
- 통과하면 slices.md의 상태를 [O]로 바꾸고, 커밋한 뒤 main에 푸시해줘
```
