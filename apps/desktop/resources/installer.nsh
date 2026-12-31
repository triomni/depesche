!include "StrFunc.nsh"
!ifdef BUILD_UNINSTALLER
  ${UnStrRep}
  !define T3StrRep '${UnStrRep}'
!else
  ${StrRep}
  !define T3StrRep '${StrRep}'
  Var t3AppWasRunning
!endif

!macro customAppRunningMessages
  !ifndef BUILD_UNINSTALLER
    StrCpy $t3AppWasRunning 1
  !endif
  Push $0
  Push $1
  ${If} $IsPowerShellAvailable == 0
    System::Call 'kernel32::SetEnvironmentVariable(t "T3CODE_INSTALL_DIR", t "$INSTDIR")'
    nsExec::ExecToStack /TIMEOUT=${POWERSHELL_TIMEOUT_MS} `"$PowerShellPath" -NoProfile -NonInteractive -C "Get-CimInstance -ClassName Win32_Process | Where-Object { $$_.ExecutablePath -and [IO.Path]::GetDirectoryName($$_.ExecutablePath) -eq $$env:T3CODE_INSTALL_DIR } | ForEach-Object { [IO.Path]::GetFileNameWithoutExtension($$_.ExecutablePath) } | Where-Object { $$_ -in 'Depesche (Alpha)', 'Depesche (Beta)', 'Depesche (Nightly)' } | Select-Object -First 1 | ForEach-Object { [Console]::Write($$_) }"`
    Pop $0
    Pop $1
    System::Call 'kernel32::SetEnvironmentVariable(t "T3CODE_INSTALL_DIR", p 0)'
    ${If} $0 == 0
      ${If} $1 == "Depesche (Alpha)"
      ${OrIf} $1 == "Depesche (Beta)"
      ${OrIf} $1 == "Depesche (Nightly)"
        ${T3StrRep} $appRunningMessage $appRunningMessage "${PRODUCT_NAME}" $1
        ${T3StrRep} $appClosingMessage $appClosingMessage "${PRODUCT_NAME}" $1
        ${T3StrRep} $appCannotBeClosedMessage $appCannotBeClosedMessage "${PRODUCT_NAME}" $1
      ${EndIf}
    ${EndIf}
  ${EndIf}
  Pop $1
  Pop $0
!macroend

# CreateShortCut takes the working directory from $OUTDIR and builds the file from scratch, which
# also drops the app id.
!macro rewriteShortcut LINK
  ${If} ${FileExists} "${LINK}"
    SetOutPath "$INSTDIR"
    CreateShortCut "${LINK}" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "${LINK}" "${APP_ID}"
    # SHCNE_UPDATEITEM with SHCNF_PATHW | SHCNF_FLUSH
    System::Call 'shell32::SHChangeNotify(i 0x2000, i 0x1005, w "${LINK}", p 0)'
  ${EndIf}
!macroend

# An update keeps the shortcuts it finds, and those from 0.1.18 and older have a broken icon path:
# their description was longer than a .lnk can hold. A removed desktop shortcut stays removed.
!macro repairShortcuts
  ${If} $keepShortcuts == "true"
    !ifndef DO_NOT_CREATE_START_MENU_SHORTCUT
      !insertmacro rewriteShortcut "$newStartMenuLink"
    !endif
    !ifndef DO_NOT_CREATE_DESKTOP_SHORTCUT
      !insertmacro rewriteShortcut "$newDesktopLink"
    !endif
    # A pin is a copy of the shortcut it was made from. Rewriting that file in place keeps the pin.
    # Pins belong to one user, so an all-users install leaves them alone.
    ${If} $installMode != "all"
      !insertmacro rewriteShortcut "$APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\${SHORTCUT_NAME}.lnk"
    ${EndIf}
    # SHCNE_ASSOCCHANGED makes Explorer read its icons again.
    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ${EndIf}
!macroend

!macro customInstall
  !insertmacro repairShortcuts

  !ifndef DO_NOT_CREATE_START_MENU_SHORTCUT
    ${IfNot} ${FileExists} "$newStartMenuLink"
      !insertmacro createMenuDirectory
      CreateShortCut "$newStartMenuLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
      ClearErrors
      WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"
    ${EndIf}
  !endif

  # The template relaunches after a silent install only with --force-run, which WinGet does not pass.
  ${If} ${Silent}
  ${AndIfNot} ${isForceRun}
  ${AndIf} $t3AppWasRunning == 1
    HideWindow
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
  ${EndIf}
!macroend
