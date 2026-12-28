# 교점 Gyojeom

고등학교 교육과정 담당 선생님을 위한 무료 Windows 프로그램입니다. 편제표 점검부터 진급반·이동반 편성, 고사실 배정과 출석부 작성까지 이어서 작업할 수 있습니다.

**[교점 소개와 사용 가이드](https://gyojeom.vercel.app/)** · [Windows 64비트 시험판 내려받기](https://github.com/scieum/Gyojeom/releases/download/v0.2.1/Gyojeom-Setup.exe) · [배포 정보와 SHA-256 확인](https://github.com/scieum/Gyojeom/releases/tag/v0.2.1)

## 시작하기

1. Windows x64 PC에서 Gyojeom-Setup.exe를 실행합니다. 기존 ZIP 사용자는 이번에 한 번 설치해야 합니다.
2. 설치 창에서 바탕 화면 바로가기와 `.gyojeom` 파일 연결 여부를 고릅니다. 설치 후 시작 메뉴에서 교점을 열 수 있습니다. Windows에 다른 기본 앱이 지정돼 있으면 ‘연결 프로그램’에서 교점을 선택하세요.
3. 학년도와 학년을 고르면 문서 폴더 아래 Gyojeom에 작업이 저장됩니다. 학교 자료를 사용하기 전 이 폴더의 클라우드 동기화 설정을 확인하세요.

현재 Windows 게시자 서명이 없는 시험판입니다. 앱은 GitHub Pages에서 교점 배포 서명을 확인하고 GitHub Releases에서 설치 파일을 받습니다. 학생 자료와 작업 파일은 전송하지 않습니다. 업데이트를 5회 미루거나 첫 알림 후 14일이 지나면 자동으로 받습니다. 기존 작업을 닫은 다음 바로가기로 다시 열면 적용됩니다. 학교의 프로그램 사용 지침을 확인하고 가상 자료로 먼저 시험해 주세요. 성적 가져오기와 고사 출석부에는 임시 양식을 사용합니다. 학생 자료를 GitHub 이슈에 첨부하지 마세요.

## 개발 및 배포

- Windows x64에서 `npm ci`, `npm start`로 실행하고 `npm test`로 검사합니다.
- 홈페이지 원본은 `website/`입니다. 루트에서 `python -m http.server 4187 --bind 127.0.0.1 --directory website`로 미리 볼 수 있습니다. GitHub Pages의 `gh-pages` 갈래에는 이 폴더의 내용만 게시합니다.
- 시연 영상은 FFmpeg가 있는 PC에서 `node scripts/record-demo.mjs`로 재녹화합니다. 임시 작업 폴더와 가상 학생만 사용합니다.
- 버전을 올리고 소스를 커밋합니다. Windows x64에서 .NET Framework 4.8의 WPF와 C# 컴파일러를 사용합니다. NSIS 3의 makensis.exe를 PATH 또는 MAKENSIS 환경 변수로 지정합니다. `npm run css`와 `node scripts/build-windows.cjs`를 실행합니다.
- 현재 작업 중인 소스로 시험하려면 `node scripts/build-windows.cjs --local`을 실행합니다. 결과는 `outputs/setup-test/Gyojeom-Setup.exe`이며 공개 배포용 파일과 분리됩니다. 실행하면 설치 화면이 표시되고, 자동 업데이트용 `/S` 실행은 창을 생략하고 기존 옵션을 유지합니다.
- 검증할 때는 새 임시 폴더를 만들고 설치 파일 인수로 `/S /EXTRACTONLY /D=임시폴더의절대경로`를 지정합니다. `node scripts/check-windows.mjs "추출한 Gyojeom.exe의 전체 경로"`로 확인합니다.
- 배포 전 `node scripts/sign-release.cjs "변경 사항"`으로 업데이트 정보에 서명합니다. 개인 키는 배포 PC의 Windows 계정에서만 열리는 %LOCALAPPDATA%\GyojeomPublisher에 보관합니다. 개인 키를 저장소에 넣지 마세요. 새 키로 바꾸면 이전 버전이 새 서명을 신뢰하지 않습니다.
- GitHub Releases 태그 v메이저.마이너.패치에 Gyojeom-Setup.exe를 먼저 올립니다. 공개 파일의 SHA-256과 크기를 비교한 후 website/downloads/channel.json, release.js, 상세페이지 및 README 링크를 갱신합니다. 설치 파일은 Git에 포함하지 않습니다. GitHub Pages에는 website 폴더만 반영하고 공개 channel.json을 확인합니다.
