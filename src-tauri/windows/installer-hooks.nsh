; Offers to connect AI coding tools after installing and removes those connections when uninstalling.
; The work itself is done by the app: see src/ai_tools.rs.

!macro NSIS_HOOK_POSTINSTALL
  ExecWait '"$INSTDIR\vibescroll.exe" --ai-detect' $0
  ${If} $0 = 10
  ${AndIf} $PassiveMode <> 1
    ${Select} $LANGUAGE
      ${Case} 1055
        StrCpy $1 "Bu bilgisayarda bir AI kodlama aracı bulundu (Claude Code, Codex, OpenCode ya da Antigravity).$\r$\n$\r$\nVibeScroll, araç düşünürken kendiliğinden açılıp cevap gelince kapansın mı?$\r$\n$\r$\nSonradan Ayarlar > AI modu bölümünden değiştirebilirsin."
      ${Case} 1031
        StrCpy $1 "Auf diesem Computer wurde ein KI-Coding-Werkzeug gefunden (Claude Code, Codex, OpenCode oder Antigravity).$\r$\n$\r$\nSoll sich VibeScroll öffnen, während es denkt, und bei der Antwort wieder schließen?$\r$\n$\r$\nDas lässt sich später unter Einstellungen > KI-Modus ändern."
      ${Case} 1041
        StrCpy $1 "AIコーディングツール（Claude Code、Codex、OpenCode、Antigravity）が見つかりました。$\r$\n$\r$\n思考中に VibeScroll を自動で開き、返答が来たら閉じますか？$\r$\n$\r$\nあとで 設定 > AIモード から変更できます。"
      ${Default}
        StrCpy $1 "An AI coding tool was found on this computer (Claude Code, Codex, OpenCode or Antigravity).$\r$\n$\r$\nShould VibeScroll open while it is thinking and close when it replies?$\r$\n$\r$\nYou can change this later in Settings > AI mode."
    ${EndSelect}
    MessageBox MB_YESNO|MB_ICONQUESTION "$1" /SD IDNO IDNO skip_ai_connect
      ExecWait '"$INSTDIR\vibescroll.exe" --ai-connect'
    skip_ai_connect:
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; An update removes the old version first; the connections point to the same path and stay valid
  ${If} $UpdateMode <> 1
    ExecWait '"$INSTDIR\vibescroll.exe" --ai-disconnect'
  ${EndIf}
!macroend
