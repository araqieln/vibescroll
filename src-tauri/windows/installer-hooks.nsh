; Offers to connect AI coding tools after installing and removes those connections when uninstalling.
; The work itself is done by the app: see src/ai_tools.rs.

!macro NSIS_HOOK_POSTINSTALL
  ExecWait '"$INSTDIR\vibescroll.exe" --ai-detect' $0
  ${If} $0 = 10
  ${AndIf} $PassiveMode <> 1
    ${Select} $LANGUAGE
      ${Case} 1055
        StrCpy $1 "Bu bilgisayarda bir AI kodlama aracı bulundu (Claude Code, Codex, OpenCode ya da Antigravity).$\r$\n$\r$\nVibeScroll'a bağlansın mı?$\r$\n$\r$\nAI modu kapalı başlar. Oynatıcının araç düşünürken kendiliğinden açılmasını istersen Ayarlar > AI modu bölümünden açarsın."
      ${Case} 1031
        StrCpy $1 "Auf diesem Computer wurde ein KI-Coding-Werkzeug gefunden (Claude Code, Codex, OpenCode oder Antigravity).$\r$\n$\r$\nSoll es mit VibeScroll verbunden werden?$\r$\n$\r$\nDer KI-Modus ist zunächst aus. Unter Einstellungen > KI-Modus schaltest du ein, dass sich der Player öffnet, während das Werkzeug denkt."
      ${Case} 1041
        StrCpy $1 "AIコーディングツール（Claude Code、Codex、OpenCode、Antigravity）が見つかりました。$\r$\n$\r$\nVibeScroll と接続しますか？$\r$\n$\r$\nAIモードは最初はオフです。思考中に自動で開くようにするには、設定 > AIモード でオンにしてください。"
      ${Default}
        StrCpy $1 "An AI coding tool was found on this computer (Claude Code, Codex, OpenCode or Antigravity).$\r$\n$\r$\nConnect it to VibeScroll?$\r$\n$\r$\nAI mode starts switched off. Turn it on in Settings > AI mode if the player should open while the tool is thinking."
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
