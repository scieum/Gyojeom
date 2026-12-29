<p align="center">
  <img src="website/assets/icon.svg" width="96" alt="교점 Gyojeom">
</p>

<h1 align="center">교점 Gyojeom</h1>

<p align="center">
  고등학교 교육과정 담당 선생님을 위한 무료 Windows 프로그램<br>
  편제표 · 반 편성 · 시간표 · 고사 업무를 다시 옮겨 적지 않고 한곳에서
</p>

<p align="center">
  <a href="https://gyojeom.vercel.app/"><b>교점 소개와 사용 가이드</b></a> ·
  <a href="https://github.com/scieum/Gyojeom/releases/latest/download/Gyojeom-Setup.exe"><b>Windows 설치 파일 내려받기</b></a> ·
  <a href="https://github.com/scieum/Gyojeom/releases/latest">배포 정보와 SHA-256</a>
</p>

---

## 무엇을 할 수 있나요

| | 기능 | 설명 |
|---|---|---|
| 01 | **편제표** | 학년도별 편제표를 만들고 점검해요. 다른 양식의 엑셀(.xlsx·.xls)·PDF 편제표도 읽어 와요. |
| 02 | **진급반 편성** | 성적 순위로 반을 배정하고 학생별 그래프로 확인해요. |
| 03 | **이동반 편성** | 수강신청 결과를 한 번 불러와 과목별 분반을 만들고 학기별로 비교해요. |
| 04 | **시간표** | 교사 조건·담임·특별실·연강을 반영해 시간표를 계산하고 학급·교사·학생별로 인쇄해요. |
| 05 | **고사 업무** | 이동반 명단으로 고사실 좌석 배치, 감독표, 출석부를 만들어요. |
| 06 | **내보내기** | 나이스 학생편성 자료와 각종 엑셀·PDF를 한 화면에서 내보내요. |
| 07 | **백업과 자료 공유** | 학교 자료를 암호화해 백업하고, 다른 선생님에게 공유본을 보내요. |
| 08 | **AI에게 묻기** | 점검 결과 풀어 보기, 도움말 질문을 PC에 로그인된 Claude Code·Codex로 해요. 학번은 보내지 않아요. |

## 버전 기록

| 버전 | 배포일 | 개선 내용 |
|---|---|---|
| v0.6.0 | 2026-12-29 | **진급반 학번 연동과 고사 감독 일정** — 구·신학번 대조, 나이스 양식 사본 저장, 이동반 수동 배정, 고사실 더하기, 감독교사 복무 일정 반영 |
| v0.5.0 | 2026-12-29 | **작업 버전 복원과 고사 관리** — 여러 양식의 수강신청 결과 읽기, 시간표 전체 시수, 결시생·따로 시험 명단, 이전 작업으로 되돌리기 |
| v0.4.0 | 2026-12-29 | **시간표와 AI에게 묻기** — 교사 조건을 반영한 시간표 계산·인쇄, 다른 양식 편제표(.xls·PDF) 읽기, 입학생 3개년 편성표와 저장 전 엑셀 미리보기, 점검 결과를 AI에게 묻기 |
| v0.3.0 | 2026-12-29 | **백업과 자료 공유** — 학교 자료를 암호화해 백업하고, 받은 공유본을 읽기 전용으로 비교 |
| v0.2.1 | 2026-12-28 | **설치 옵션과 파일 연결** — 바탕 화면 바로가기 선택, `.gyojeom` 파일 더블클릭으로 열기 |
| v0.2.0 | 2026-12-28 | **Windows 설치와 자동 업데이트** — 설치 파일 한 번 실행, 이후 새 버전 자동 확인 |
| v0.1.0-preview.1 | 2026-12-28 | **첫 Windows 시험판** — ZIP을 풀어 실행, PC에 작업 저장 |

프로그램 안에서는 **도움말 → 교점 업데이트**에서 같은 기록을 볼 수 있어요.

## 사용 방법

1. [설치 파일](https://github.com/scieum/Gyojeom/releases/latest/download/Gyojeom-Setup.exe)을 Windows 10·11 x64 PC에서 실행해요.
2. 설치 창에서 바탕 화면 바로가기와 `.gyojeom` 파일 연결 여부를 골라요. 다른 기본 앱이 지정돼 있으면 ‘연결 프로그램’에서 교점을 선택해요.
3. 학년도와 학년을 고르면 `문서\Gyojeom` 폴더에 작업이 저장돼요. 먼저 가상 자료로 결과를 확인해 보세요.

새 버전은 교점을 켤 때 확인해요. 5회 미루거나 첫 안내 후 14일이 지나면 자동으로 받고, 교점을 닫았다 다시 열면 적용돼요.

**백업과 자료 공유** — 최근 작업 화면의 **백업과 자료 공유**에서 써요.

- **공유본 만들기**(`.gyoshare`): 학년별 작업과 편제표를 골라요. 명단·이동반 배정·고사 좌석·성적은 따로 선택해야 들어가요.
- **공유본 적용**: 받은 파일을 읽기 전용 보관함에 저장해요. 내 작업 파일과 합쳐지지 않아요. 새 내용은 새 파일을 다시 받아야 보여요.
- **전체 백업**(`.gyobackup`): 학교 설정과 작업·편제표를 저장해요. 원본 엑셀, 출력물, 받은 공유본, 개인 앱 설정은 빠져요(최대 96MB).
- **백업 복원**: 새 폴더에 복원해 원본 파일을 덮어쓰지 않아요.

## 개인정보

- 서버·로그인이 없어요. 작업은 **선생님 PC의 작업 파일(`.gyojeom`)에만** 저장돼요.
- 업데이트를 확인할 때 학생 자료와 작업 파일은 보내지 않아요.
- 백업과 공유본은 10자 이상 비밀번호로 암호화해요. **비밀번호를 잊으면 복구할 수 없어요.** 비밀번호는 파일과 따로 알려 주세요.
- 복원한 자료는 암호 없이 저장되니, 클라우드 동기화가 되지 않는 보호된 폴더를 고르세요.

## 알아 두세요

- Windows 게시자 서명이 없는 시험판이에요. 보안 경고가 뜨면 학교 전산 담당자에게 확인하세요.
- 학교의 프로그램 사용 지침을 확인하고 가상 자료로 먼저 시험해 주세요.
- 성적 가져오기와 고사 출석부는 임시 양식을 써요.
- 학생 자료를 GitHub 이슈에 첨부하지 마세요.

## 개발

Windows x64에서 검증해요.

```powershell
npm ci
npm start
```

| 명령 | 하는 일 |
|---|---|
| `npm test` | 자동 테스트 |
| `npm run check:sN` | 조각(슬라이스)별 완료 조건 확인 |
| `npm run check:match` | 화면이 피그마 시안과 같은지 픽셀 비교 |
| `npm run css` | Tailwind 화면 스타일 만들기 |
| `node scripts/build-windows.cjs --local` | 시험용 설치 파일(`outputs/setup-test/`) |

**스택** — Electron · HTML · Tailwind · NSIS

### 폴더

```
main.js, lib/  파일 처리
src/           화면 (HTML + Tailwind)
scripts/       검사·빌드·배포 스크립트
website/       홈페이지 (GitHub Pages·Vercel에 이 폴더만 게시)
docs/          기획 문서, 결정 기록, 디자인 하네스
```

### 배포

1. `package.json` 버전을 올리고 소스를 커밋해요. 빌드에는 .NET Framework 4.8(WPF·C# 컴파일러)과 NSIS 3의 `makensis.exe`(PATH 또는 `MAKENSIS` 환경 변수)가 필요해요.
2. `npm run css` 후 `node scripts/build-windows.cjs`로 설치 파일을 만들어요.
3. 확인은 새 임시 폴더에 `/S /EXTRACTONLY /D=임시폴더의절대경로`로 풀고 `node scripts/check-windows.mjs "풀린 Gyojeom.exe 경로"`를 돌려요.
4. `node scripts/sign-release.cjs "변경 사항"`으로 업데이트 정보에 서명해요. 개인 키는 배포 PC의 `%LOCALAPPDATA%\GyojeomPublisher`에만 두고 저장소에 넣지 않아요. 키를 바꾸면 이전 버전이 새 서명을 믿지 않아요.
5. GitHub Releases 태그 `v메이저.마이너.패치`에 `Gyojeom-Setup.exe`를 올리고, 공개 파일의 SHA-256·크기를 비교한 뒤 `website/downloads/channel.json`, `release.js`, 상세페이지, `src/updates.mjs`, 이 README의 버전 기록을 고쳐요. 설치 파일은 Git에 넣지 않아요.

홈페이지 미리보기: `python -m http.server 4187 --bind 127.0.0.1 --directory website` · 시연 영상 재녹화(FFmpeg 필요): `node scripts/record-demo.mjs`
