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
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1042 "ProductName" "교점(Gyojeom)"
VIAddVersionKey /LANG=1042 "FileDescription" "교점 Windows 설치 프로그램"
VIAddVersionKey /LANG=1042 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1042 "FileVersion" "${VERSION}.0"
Var VerifyOnly
Var DesktopChoice
Var FileChoice
!define PREFS "Software\Gyojeom\Setup"
!define EXT "Software\Classes\.gyojeom"
!define PROG "Software\Classes\Gyojeom.Work"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK "Windows 64비트에서 실행해 주세요." /SD IDOK
    Abort
  ${EndIf}
  IfSilent worker
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=SetupUI.exe "${SETUPUI}"
  ClearErrors
  ExecWait '"$PLUGINSDIR\SetupUI.exe" "$EXEPATH" "${VERSION}"' $0
  IfErrors uiFailed
  SetErrorLevel $0
  Quit
  uiFailed:
    MessageBox MB_ICONSTOP "설치 창을 열 수 없습니다. Windows의 .NET Framework 4.8을 확인해 주세요."
    SetErrorLevel 2
    Quit
  worker:
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/EXTRACTONLY" $1
  IfErrors standard
    StrCpy $VerifyOnly "1"
    Return
  standard:
    ${GetOptions} $0 "/DESKTOP=" $DesktopChoice
    IfErrors 0 +2
    ReadRegStr $DesktopChoice HKCU "${PREFS}" "Desktop"
    StrCmp $DesktopChoice "" 0 +2
    StrCpy $DesktopChoice "1"
    ClearErrors
    ${GetOptions} $0 "/FILES=" $FileChoice
    IfErrors 0 +2
    ReadRegStr $FileChoice HKCU "${PREFS}" "Files"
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
  ${If} $DesktopChoice == "1"
    CreateShortCut "$DESKTOP\교점(Gyojeom).lnk" "$INSTDIR\app-${VERSION}\Gyojeom.exe" "" "$INSTDIR\app-${VERSION}\resources\app\src\brand\favicon.ico"
    IfErrors failed
  ${Else}
    Delete "$DESKTOP\교점(Gyojeom).lnk"
  ${EndIf}
  ClearErrors
  WriteRegStr HKCU "${PREFS}" "Desktop" "$DesktopChoice"
  WriteRegStr HKCU "${PREFS}" "Files" "$FileChoice"
  ${If} $FileChoice == "1"
    WriteRegStr HKCU "${PROG}" "" "교점 작업 파일"
    WriteRegStr HKCU "${PROG}\DefaultIcon" "" '"$INSTDIR\app-${VERSION}\resources\app\src\brand\files\gyojeom.ico",0'
    WriteRegStr HKCU "${PROG}\shell\open\command" "" '"$INSTDIR\app-${VERSION}\Gyojeom.exe" "%1"'
    WriteRegStr HKCU "${EXT}" "" "Gyojeom.Work"
    IfErrors failed
  ${Else}
    ReadRegStr $1 HKCU "${EXT}" ""
    StrCmp $1 "Gyojeom.Work" 0 +2
    DeleteRegValue HKCU "${EXT}" ""
    DeleteRegKey HKCU "${PROG}"
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ClearErrors
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gyojeom" "DisplayName" "교점(Gyojeom)"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gyojeom" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gyojeom" "UninstallString" '"$INSTDIR\app-${VERSION}\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Gyojeom" "DisplayIcon" "$INSTDIR\app-${VERSION}\resources\app\src\brand\favicon.ico"
  IfErrors failed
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
    ReadRegStr $1 HKCU "${EXT}" ""
    StrCmp $1 "Gyojeom.Work" 0 +2
    DeleteRegValue HKCU "${EXT}" ""
    DeleteRegKey /ifempty HKCU "${EXT}"
    DeleteRegKey HKCU "${PROG}"
    DeleteRegKey HKCU "${PREFS}"
    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  keepLinks:
  !include "${CLEANUP}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
