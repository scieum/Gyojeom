Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"
Name "교점(Gyojeom)"
OutFile "${OUTPUT}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Gyojeom"
SetCompressor /SOLID lzma
SetCompressorDictSize 16
ShowInstDetails nevershow
!define MUI_ICON "..\src\brand\favicon.ico"
!define MUI_WELCOMEPAGE_TITLE "교점 ${VERSION} 설치"
!define MUI_WELCOMEPAGE_TEXT "고등학교 교육과정 업무 프로그램 교점을 이 Windows 계정에 설치합니다.$\r$\n$\r$\n기존 작업 파일은 그대로 유지됩니다. 새 버전을 5회 미루거나 14일이 지나면 자동으로 설치하며, 다음에 바로가기를 열 때 적용됩니다."
!define MUI_FINISHPAGE_RUN "$INSTDIR\app-${VERSION}\Gyojeom.exe"
!define MUI_FINISHPAGE_RUN_TEXT "교점 시작하기"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"
Var VerifyOnly
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK "Windows 64비트에서 실행해 주세요." /SD IDOK
    Abort
  ${EndIf}
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/EXTRACTONLY" $1
  IfErrors standard
    StrCpy $VerifyOnly "1"
    Return
  standard:
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Gyojeom"
FunctionEnd
Section
  SetShellVarContext current
  SetOutPath "$INSTDIR\app-${VERSION}"
  ClearErrors
  File /r "${STAGE}\*.*"
  IfErrors failed
  StrCmp $VerifyOnly "1" done
  WriteUninstaller "$INSTDIR\app-${VERSION}\Uninstall.exe"
  IfErrors failed
  ; 예전 이름(교점) 바로가기는 지우고 "교점(Gyojeom)"으로 만든다
  Delete "$SMPROGRAMS\교점.lnk"
  Delete "$DESKTOP\교점.lnk"
  ClearErrors ; 예전 바로가기가 없어도 설치 실패로 보지 않게
  CreateShortCut "$SMPROGRAMS\교점(Gyojeom).lnk" "$INSTDIR\app-${VERSION}\Gyojeom.exe" "" "$INSTDIR\app-${VERSION}\resources\app\src\brand\favicon.ico"
  IfErrors failed
  CreateShortCut "$DESKTOP\교점(Gyojeom).lnk" "$INSTDIR\app-${VERSION}\Gyojeom.exe" "" "$INSTDIR\app-${VERSION}\resources\app\src\brand\favicon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gyojeom" "DisplayName" "교점(Gyojeom)"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gyojeom" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gyojeom" "UninstallString" '"$INSTDIR\app-${VERSION}\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gyojeom" "DisplayIcon" "$INSTDIR\app-${VERSION}\resources\app\src\brand\favicon.ico"
  Goto done
  failed:
    SetErrorLevel 1
    Abort
  done:
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gyojeom" "DisplayVersion"
  StrCmp $0 "${VERSION}" 0 keepLinks
    Delete "$DESKTOP\교점(Gyojeom).lnk"
    Delete "$SMPROGRAMS\교점(Gyojeom).lnk"
    Delete "$DESKTOP\교점.lnk"
    Delete "$SMPROGRAMS\교점.lnk"
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gyojeom"
  keepLinks:
  !include "${CLEANUP}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
