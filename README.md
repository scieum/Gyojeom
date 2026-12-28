# 교점 Gyojeom

고등학교 교육과정 담당 선생님을 위한 무료 Windows 프로그램입니다. 편제표 점검부터 진급반·이동반 편성, 고사실 배정과 출석부 작성까지 이어서 작업할 수 있습니다.

**[교점 소개와 사용 가이드](https://scieum.github.io/Gyojeom/)** · [Windows 64비트 시험판 내려받기](https://github.com/scieum/Gyojeom/releases/download/v0.1.0-preview.1/Gyojeom-Windows-x64.zip) · [배포 정보와 SHA-256 확인](https://github.com/scieum/Gyojeom/releases/tag/v0.1.0-preview.1)

## 시작하기

1. Windows x64 PC에서 ZIP 전체를 압축 해제합니다.
2. Gyojeom 폴더 안의 `Gyojeom.exe`를 실행합니다. 실행 파일만 옮기면 동작하지 않습니다.
3. 학년도와 학년을 고르고 동기화되지 않는 로컬 폴더에 작업을 저장합니다.

현재 코드 서명이 없는 시험판입니다. 학교의 프로그램 사용 지침을 확인하고 가상 자료로 먼저 시험해 주세요. 성적 가져오기와 고사 출석부에는 임시 양식을 사용합니다. 학생 자료를 GitHub 이슈에 첨부하지 마세요.

## 개발 및 배포

- Windows x64에서 `npm ci`, `npm start`로 실행하고 `npm test`로 검사합니다.
- 홈페이지 원본은 `website/`입니다. 루트에서 `python -m http.server 4187 --bind 127.0.0.1 --directory website`로 미리 볼 수 있습니다. GitHub Pages의 `gh-pages` 갈래에는 이 폴더의 내용만 게시합니다.
- 깨끗한 체크아웃에서 `npm run css` 후 `node scripts/build-windows.cjs`로 ZIP과 배포 정보를 생성합니다. 압축 해제 후 `node scripts/check-windows.mjs "실행 파일의 전체 경로"`로 가상 자료를 이용해 실행을 검사하고 홈페이지 화면 예시를 갱신합니다.
- 새 버전은 ZIP 내용 및 서명을 확인하고 GitHub Releases에 첨부한 뒤 README와 홈페이지의 배포 링크 및 용량을 함께 갱신합니다. ZIP 자체는 Git 기록에 포함하지 않습니다.
