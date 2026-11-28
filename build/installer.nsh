!macro customCheckAppRunning
  nsExec::Exec 'taskkill.exe /f /t /im Sundial.exe'
  Sleep 800
!macroend

!macro customInstall
  nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\install-task.ps1" -Exe "$INSTDIR\Sundial.exe"'
!macroend

!macro customUnInstall
  nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\install-task.ps1" -Remove'
  nsExec::Exec 'taskkill.exe /f /t /im Sundial.exe'
!macroend
