const getInvoke = () => window.__TAURI__?.core?.invoke;
const getListen = () => window.__TAURI__?.event?.listen;

const PLATFORM_META = {
  instagram: { name: 'Instagram Reels', needsLogin: true },
  tiktok: { name: 'TikTok', needsLogin: false },
  youtube: { name: 'YouTube Shorts', needsLogin: false },
  x: { name: 'X', needsLogin: true },
};

const I18N = {
  tr: {
    onbTitle: "VibeScroll'a Hoş Geldin",
    onbSub:
      'İzlemek istediğin platformlara giriş yap. Yalnızca bağladığın platformlar üst çubukta görünür.',
    onbTip:
      'İpucu: İzlerken üst sekmede başka bir platformun üzerine gelip + simgesine basarak 2 veya 3 platformu aynı anda yan yana izleyebilirsin.',
    btnStartWatching: 'İzlemeye Başla',
    btnConnect: 'Giriş Yap',
    btnReconnect: 'Tekrar Giriş',
    btnUseGuest: 'Hesapsız Ekle',
    btnRemove: 'Çıkar',
    statusConnected: 'Bağlı',
    statusNotConnected: 'Bağlı değil',
    openWatch: 'Oynatıcıyı aç',
    focusWatch: 'Öne getir',
    btnHide: 'Gizle',
    tabPlayer: 'Oynatıcı',
    tabAiMode: 'AI modu',
    overlaySize: 'Boyut',
    optGlass: 'Saydamlık',
    optSkipAds: 'Reklamları atla',
    optSkipAdsSub: 'Akıştaki sponsorlu videolar gösterilmez',
    optClickThrough: 'Tıklamayı geçir',
    optClickThroughSub: 'Tıklamalar arkadaki oyuna ya da pencereye gider. Oynatıcıya basamazsın; kapatmak için sağ alttaki simgeden Ayarları aç.',
    platformsTitle: 'Platformlar',
    platformsHint: 'Üst çubukta bu sırayla görünür.',
    hotkeyTitle: 'Gizle / göster kısayolu',
    hotkeySub: 'Oyunda ve başka uygulamalarda da çalışır',
    hotkeySingle: 'Tek tuş: {key} artık başka programlarda çalışmaz',
    hotkeyPress: 'Tuşa bas…',
    hotkeyNone: 'Atanmadı',
    btnClear: 'Temizle',
    defaultVolume: 'Ses',
    optGameMode: 'Oyun modu',
    optGameModeSub: 'Fare tekerleği her yerde videoyu kaydırır; video duruyorsa kaydırmaz',
    optAlwaysOnTop: 'Her zaman üstte',
    optAlwaysOnTopSub: 'Çerçevesiz modda çalışan oyunların da önünde kalır',
    optAutoScroll: 'Otomatik kaydır',
    optAutoScrollSub: 'Video bitince sıradakine geçer',
    optUnmute: 'Açılınca sesi aç',
    optUnmuteSub: 'Gizlenince ses her zaman kapanır',
    optFrameless: 'Çerçevesiz',
    optFramelessSub: 'Başlık çubuğunu gizler',
    language: 'Dil',
    surfaceTheme: 'Tema',
    surfDark: 'Koyu',
    surfMidnight: 'Gece',
    surfLight: 'Açık',
    accentColor: 'Vurgu rengi',
    reopenOnboarding: 'Kurulum sihirbazı',
    screenName: 'Ekran',
    screenMain: 'ana',
    perfTitle: 'Performans',
    perfSaver: 'Tasarruf',
    perfFull: 'Tam',
    perfSaverSub: 'Reels ve TikTok hafif oynatıcıda açılır: yaklaşık 280 MB RAM. Beğeni, kaydetme ve yorum yok, öneriler zamanla zayıflayabilir. Shorts ve X kendi sayfasında kalır.',
    perfFullSub: 'Son platform 45 sn hazır bekler, geçiş anında olur.',
    optMulti: 'Yan yana izleme',
    optMultiSub: 'Üst çubukta bir platformun üzerine gelip + işaretine bas. Her biri 300–450 MB RAM ekler.',
    optFriends: 'Arkadaşlar sekmesi',
    optFriendsSub: 'Arkadaşların mesajla gönderdiği videolar; yenisi gelince kırmızı bildirim',
    optLive: 'Anında bildirim',
    optLiveSub: 'Instagram gelen kutusunu arkada açık tutar: yaklaşık 100 MB RAM, seni çevrimiçi gösterebilir. Kapalıyken 5 dakikada bir bakar.',
    optGamepad: 'Kolla kaydır',
    optGamepadSub: 'Kısa basış sonraki, basılı tutma önceki video',
    gamepadHint: 'Oyunda kullanmadığın bir tuş seç; tuş oyuna da gider.',
    gamepadAssign: 'Tuş ata',
    gamepadPress: 'Kolda bir tuşa bas…',
    gamepadNone: 'Kol tuşu algılanmadı',
    gamepadButton: 'Tuş',
    makeShortcuts: 'Kısayol',
    shortcutsDone: 'Kısayollar eklendi',
    quitApp: 'Tamamen kapat',
    quitConfirm: 'Emin misin?',
    optAiMode: 'AI çalışırken otomatik aç',
    optAiModeSub: 'Claude Code, OpenCode, Codex ya da Antigravity düşünürken açılır, cevap gelince kapanır',
    optAlwaysOpen: 'Her zaman açık tut',
    optAlwaysOpenSub: 'Kapalıyken yalnız AI çalışırken açılır',
    optPinHarness: 'AI penceresine sabitle',
    optPinHarnessSub: 'Başka uygulamaya geçince gizlenir',
    waitBefore: 'Açılma gecikmesi',
    testSignal: 'Test sinyali',
    pinnedTo: 'Sabitli pencere',
    activeSessions: 'Aktif oturum',
    lastEvent: 'Son olay',
    applied: 'Kaydedildi',
    loginOpened: 'Giriş penceresi açıldı — giriş yapınca otomatik bağlanır',
    connectedToast: (name) => `${name} bağlandı ✓`,
    hideTip: 'Üst çubukta göster',
    moveUp: 'Yukarı taşı',
    moveDown: 'Aşağı taşı',
    none: 'yok',
    tabPlatforms: 'Platformlar',
    tabControls: 'Kontroller',
    tabGeneral: 'Genel',
    grpPosition: 'Konum ve boyut',
    positionHint: 'Oynatıcının duracağı köşeye tıkla.',
    grpPlayback: 'Oynatma',
    grpWindow: 'Pencere',
    grpKeyboard: 'Klavye ve fare',
    grpGamepad: 'Oyun kolu',
    grpBehavior: 'Davranış',
    grpConnection: 'Bağlantı',
    grpLook: 'Görünüm',
    grpApp: 'Uygulama',
    perfMode: 'Bellek kullanımı',
    gamepadKey: 'Atanan tuş',
    makeShortcutsSub: 'Masaüstüne ve Başlat menüsüne simge koyar',
    btnAdd: 'Ekle',
    btnOpen: 'Aç',
    reopenOnboardingSub: 'Hesapları ilk açılıştaki gibi yeniden bağla',
    testSignalSub: 'AI başlamış ya da bitmiş gibi dener',
    simBusy: 'Başladı',
    simIdle: 'Bitti',
    localAddress: 'Yerel adres',
    grpTools: 'Araçlar',
    toolsHint: 'Hangileri çalışırken açılacağını seç.',
    toolConnect: 'Bağla',
    toolRemove: 'Kaldır',
    toolMissing: 'Bu bilgisayarda bulunamadı',
    toolCodex: 'Bağlı. Codex içinde /hooks yazıp bir kez onayla.',
    version: 'Sürüm',
    updNone: 'En son sürümü kullanıyorsun',
    updIdle: 'GitHub’daki son sürümle karşılaştırır',
    updReady: 'Yeni sürüm hazır:',
    updChecking: 'Denetleniyor…',
    updLoading: 'İndiriliyor',
    updCheck: 'Denetle',
    updInstall: 'Güncelle',
    updFailed: 'Sürüm denetlenemedi. İnternetini kontrol et.',
    corners: {
      'bottom-right': 'Sağ alt',
      'bottom-left': 'Sol alt',
      'top-right': 'Sağ üst',
      'top-left': 'Sol üst',
    },
    phases: {
      idle: 'Hazır',
      debouncing: 'Bekliyor…',
      scrolling: 'Oynatılıyor',
      manual: 'Açık',
      hidden: 'Kısayolla gizli',
      background: 'Arka planda',
      paused: 'Duraklatıldı',
    },
    platDesc: {
      instagram: 'Giriş gerektirir — oturum yerel olarak saklanır',
      tiktok: 'Giriş yap veya hesapsız izle',
      youtube: 'Giriş yap veya hesapsız izle',
      x: 'Giriş gerektirir: akışını oku, beğen, repostla, yanıtla',
    },
  },
  en: {
    onbTitle: 'Welcome to VibeScroll',
    onbSub:
      'Connect the platforms you want to watch. Only connected platforms appear in the top bar.',
    onbTip:
      'Tip: Hover any other platform tab while watching and click + to stream 2 or 3 platforms side-by-side simultaneously.',
    btnStartWatching: 'Start Watching',
    btnConnect: 'Sign In',
    btnReconnect: 'Sign In Again',
    btnUseGuest: 'Add Without Account',
    btnRemove: 'Disconnect',
    statusConnected: 'Connected',
    statusNotConnected: 'Not connected',
    openWatch: 'Open player',
    focusWatch: 'Bring to front',
    btnHide: 'Hide',
    tabPlayer: 'Player',
    tabAiMode: 'AI mode',
    overlaySize: 'Size',
    optGlass: 'Transparency',
    optSkipAds: 'Skip ads',
    optSkipAdsSub: 'Sponsored videos in the feed are not shown',
    optClickThrough: 'Click through',
    optClickThroughSub: 'Clicks go to the game or window behind. The player cannot be clicked; open Settings from the tray icon to switch this off.',
    platformsTitle: 'Platforms',
    platformsHint: 'The top bar shows them in this order.',
    hotkeyTitle: 'Hide / show shortcut',
    hotkeySub: 'Works inside games and other apps too',
    hotkeySingle: 'Single key: {key} no longer works in other apps',
    hotkeyPress: 'Press a key…',
    hotkeyNone: 'Not set',
    btnClear: 'Clear',
    defaultVolume: 'Volume',
    optGameMode: 'Game mode',
    optGameModeSub: 'The mouse wheel scrolls videos from anywhere, except while the video is paused',
    optAlwaysOnTop: 'Always on top',
    optAlwaysOnTopSub: 'Also stays above games running in borderless mode',
    optAutoScroll: 'Auto-scroll',
    optAutoScrollSub: 'Moves on when a video ends',
    optUnmute: 'Unmute when shown',
    optUnmuteSub: 'Hiding always mutes the sound',
    optFrameless: 'Frameless',
    optFramelessSub: 'Hides the title bar',
    language: 'Language',
    surfaceTheme: 'Theme',
    surfDark: 'Obsidian',
    surfMidnight: 'Midnight',
    surfLight: 'Paper',
    accentColor: 'Accent color',
    reopenOnboarding: 'Setup wizard',
    screenName: 'Screen',
    screenMain: 'main',
    perfTitle: 'Performance',
    perfSaver: 'Saver',
    perfFull: 'Full',
    perfSaverSub: 'Reels and TikTok play in a light player: about 280 MB of RAM. No likes, saves or comments, and suggestions may get weaker over time. Shorts and X keep their own page.',
    perfFullSub: 'The last platform stays ready for 45 s, so switching is instant.',
    optMulti: 'Side-by-side viewing',
    optMultiSub: 'Hover a platform in the top bar and press +. Each one adds 300–450 MB of RAM.',
    optFriends: 'Friends tab',
    optFriendsSub: 'Videos friends sent you by message; a red badge shows new ones',
    optLive: 'Instant badge',
    optLiveSub: 'Keeps the Instagram inbox open in the background: about 100 MB of RAM, may show you as online. When off, it checks every 5 minutes.',
    optGamepad: 'Scroll with a controller',
    optGamepadSub: 'Short press for the next video, hold for the previous one',
    gamepadHint: 'Pick a button your game does not use; the game receives it too.',
    gamepadAssign: 'Assign button',
    gamepadPress: 'Press a controller button…',
    gamepadNone: 'No controller button detected',
    gamepadButton: 'Button',
    makeShortcuts: 'Shortcuts',
    shortcutsDone: 'Shortcuts added',
    quitApp: 'Quit completely',
    quitConfirm: 'Are you sure?',
    optAiMode: 'Open while AI is working',
    optAiModeSub: 'Opens while Claude Code, OpenCode, Codex or Antigravity is thinking and closes when it replies',
    optAlwaysOpen: 'Keep open at all times',
    optAlwaysOpenSub: 'When off, it opens only while AI is working',
    optPinHarness: 'Pin to the AI window',
    optPinHarnessSub: 'Hides when you switch to another app',
    waitBefore: 'Pop-up delay',
    testSignal: 'Test signal',
    pinnedTo: 'Pinned window',
    activeSessions: 'Active sessions',
    lastEvent: 'Last event',
    applied: 'Saved',
    loginOpened: 'Login window opened — connects automatically after sign-in',
    connectedToast: (name) => `${name} connected ✓`,
    hideTip: 'Show in the top bar',
    moveUp: 'Move up',
    moveDown: 'Move down',
    none: 'none',
    tabPlatforms: 'Platforms',
    tabControls: 'Controls',
    tabGeneral: 'General',
    grpPosition: 'Position and size',
    positionHint: 'Click the corner where the player should sit.',
    grpPlayback: 'Playback',
    grpWindow: 'Window',
    grpKeyboard: 'Keyboard and mouse',
    grpGamepad: 'Controller',
    grpBehavior: 'Behavior',
    grpConnection: 'Connection',
    grpLook: 'Appearance',
    grpApp: 'App',
    perfMode: 'Memory use',
    gamepadKey: 'Assigned button',
    makeShortcutsSub: 'Puts an icon on the Desktop and in the Start Menu',
    btnAdd: 'Add',
    btnOpen: 'Open',
    reopenOnboardingSub: 'Connect your accounts again as on first launch',
    testSignalSub: 'Acts as if AI had started or finished',
    simBusy: 'Started',
    simIdle: 'Finished',
    localAddress: 'Local address',
    grpTools: 'Tools',
    toolsHint: 'Choose which ones open the player while they work.',
    toolConnect: 'Connect',
    toolRemove: 'Remove',
    toolMissing: 'Not found on this computer',
    toolCodex: 'Connected. Type /hooks in Codex and approve it once.',
    version: 'Version',
    updNone: 'You have the latest version',
    updIdle: 'Compares with the latest version on GitHub',
    updReady: 'New version ready:',
    updChecking: 'Checking…',
    updLoading: 'Downloading',
    updCheck: 'Check',
    updInstall: 'Update',
    updFailed: 'Could not check for a new version. Check your connection.',
    corners: {
      'bottom-right': 'Bottom right',
      'bottom-left': 'Bottom left',
      'top-right': 'Top right',
      'top-left': 'Top left',
    },
    phases: {
      idle: 'Idle',
      debouncing: 'Waiting…',
      scrolling: 'Playing',
      manual: 'Open',
      hidden: 'Hidden (hotkey)',
      background: 'Background',
      paused: 'Paused',
    },
    platDesc: {
      instagram: 'Requires sign-in — session stays saved locally',
      tiktok: 'Sign in or watch without account',
      youtube: 'Sign in or watch without account',
      x: 'Requires sign-in: read your feed, like, repost, reply',
    },
  },
  de: {
    onbTitle: 'Willkommen bei VibeScroll',
    onbSub:
      'Verbinde deine gewünschten Plattformen. Nur verbundene Plattformen erscheinen in der oberen Leiste.',
    onbTip:
      'Tipp: Fahre oben über einen anderen Tab und klicke +, um 2 oder 3 Plattformen gleichzeitig nebeneinander anzusehen.',
    btnStartWatching: 'Loslegen',
    btnConnect: 'Anmelden',
    btnReconnect: 'Neu anmelden',
    btnUseGuest: 'Ohne Konto',
    btnRemove: 'Trennen',
    statusConnected: 'Verbunden',
    statusNotConnected: 'Nicht verbunden',
    openWatch: 'Player öffnen',
    focusWatch: 'Nach vorn holen',
    btnHide: 'Ausblenden',
    tabPlayer: 'Player',
    tabAiMode: 'KI-Modus',
    overlaySize: 'Größe',
    optGlass: 'Transparenz',
    optSkipAds: 'Werbung überspringen',
    optSkipAdsSub: 'Gesponserte Videos im Feed werden nicht gezeigt',
    optClickThrough: 'Klicks durchlassen',
    optClickThroughSub: 'Klicks gehen an das Spiel oder Fenster dahinter. Der Player reagiert nicht; zum Ausschalten die Einstellungen über das Symbol in der Taskleiste öffnen.',
    platformsTitle: 'Plattformen',
    platformsHint: 'In dieser Reihenfolge in der oberen Leiste.',
    hotkeyTitle: 'Tastenkürzel zum Ausblenden',
    hotkeySub: 'Funktioniert auch in Spielen und anderen Apps',
    hotkeySingle: 'Einzelne Taste: {key} funktioniert in anderen Apps nicht mehr',
    hotkeyPress: 'Taste drücken…',
    hotkeyNone: 'Nicht gesetzt',
    btnClear: 'Löschen',
    defaultVolume: 'Lautstärke',
    optGameMode: 'Spielmodus',
    optGameModeSub: 'Das Mausrad blättert überall durch Videos, außer wenn das Video pausiert ist',
    optAlwaysOnTop: 'Immer im Vordergrund',
    optAlwaysOnTopSub: 'Bleibt auch vor randlosen Spielen',
    optAutoScroll: 'Auto-Scroll',
    optAutoScrollSub: 'Springt nach dem Videoende weiter',
    optUnmute: 'Beim Öffnen Ton an',
    optUnmuteSub: 'Beim Ausblenden geht der Ton immer aus',
    optFrameless: 'Rahmenlos',
    optFramelessSub: 'Blendet die Titelleiste aus',
    language: 'Sprache',
    surfaceTheme: 'Design',
    surfDark: 'Dunkel',
    surfMidnight: 'Nacht',
    surfLight: 'Hell',
    accentColor: 'Akzentfarbe',
    reopenOnboarding: 'Einrichtungsassistent',
    screenName: 'Bildschirm',
    screenMain: 'Haupt',
    perfTitle: 'Leistung',
    perfSaver: 'Sparen',
    perfFull: 'Voll',
    perfSaverSub: 'Reels und TikTok laufen in einem leichten Player: etwa 280 MB RAM. Kein Liken, Speichern oder Kommentieren, Vorschläge können mit der Zeit schwächer werden. Shorts und X behalten ihre Seite.',
    perfFullSub: 'Die letzte Plattform bleibt 45 s bereit, der Wechsel ist sofort da.',
    optMulti: 'Nebeneinander ansehen',
    optMultiSub: 'In der oberen Leiste über eine Plattform fahren und + drücken. Jede braucht 300–450 MB RAM mehr.',
    optFriends: 'Freunde-Tab',
    optFriendsSub: 'Videos, die Freunde dir geschickt haben; neue zeigt ein rotes Abzeichen',
    optLive: 'Sofort anzeigen',
    optLiveSub: 'Hält den Instagram-Posteingang im Hintergrund offen: etwa 100 MB RAM, kann dich als online anzeigen. Ausgeschaltet wird alle 5 Minuten nachgesehen.',
    optGamepad: 'Mit Controller blättern',
    optGamepadSub: 'Kurz drücken: nächstes Video, halten: vorheriges',
    gamepadHint: 'Wähle eine Taste, die dein Spiel nicht nutzt; das Spiel empfängt sie auch.',
    gamepadAssign: 'Taste zuweisen',
    gamepadPress: 'Controllertaste drücken…',
    gamepadNone: 'Keine Controllertaste erkannt',
    gamepadButton: 'Taste',
    makeShortcuts: 'Verknüpfungen',
    shortcutsDone: 'Verknüpfungen angelegt',
    quitApp: 'Ganz beenden',
    quitConfirm: 'Sicher?',
    optAiMode: 'Öffnen, während die KI arbeitet',
    optAiModeSub: 'Öffnet sich, während Claude Code, OpenCode, Codex oder Antigravity denkt, und schließt bei der Antwort',
    optAlwaysOpen: 'Immer offen lassen',
    optAlwaysOpenSub: 'Wenn aus: öffnet nur, während die KI arbeitet',
    optPinHarness: 'An das KI-Fenster heften',
    optPinHarnessSub: 'Blendet sich beim App-Wechsel aus',
    waitBefore: 'Verzögerung',
    testSignal: 'Testsignal',
    pinnedTo: 'Angeheftet an',
    activeSessions: 'Aktive Sitzungen',
    lastEvent: 'Letztes Ereignis',
    applied: 'Gespeichert',
    loginOpened: 'Anmeldefenster geöffnet — verbindet automatisch nach Login',
    connectedToast: (name) => `${name} verbunden ✓`,
    hideTip: 'In der oberen Leiste zeigen',
    moveUp: 'Nach oben',
    moveDown: 'Nach unten',
    none: 'keine',
    tabPlatforms: 'Plattformen',
    tabControls: 'Steuerung',
    tabGeneral: 'Allgemein',
    grpPosition: 'Position und Größe',
    positionHint: 'Klicke auf die Ecke, in der der Player stehen soll.',
    grpPlayback: 'Wiedergabe',
    grpWindow: 'Fenster',
    grpKeyboard: 'Tastatur und Maus',
    grpGamepad: 'Controller',
    grpBehavior: 'Verhalten',
    grpConnection: 'Verbindung',
    grpLook: 'Darstellung',
    grpApp: 'App',
    perfMode: 'Speichernutzung',
    gamepadKey: 'Zugewiesene Taste',
    makeShortcutsSub: 'Legt ein Symbol auf den Desktop und ins Startmenü',
    btnAdd: 'Anlegen',
    btnOpen: 'Öffnen',
    reopenOnboardingSub: 'Konten wie beim ersten Start neu verbinden',
    testSignalSub: 'Tut so, als hätte die KI begonnen oder geendet',
    simBusy: 'Begonnen',
    simIdle: 'Beendet',
    localAddress: 'Lokale Adresse',
    grpTools: 'Werkzeuge',
    toolsHint: 'Wähle, bei welchen sich der Player öffnet.',
    toolConnect: 'Verbinden',
    toolRemove: 'Entfernen',
    toolMissing: 'Auf diesem Computer nicht gefunden',
    toolCodex: 'Verbunden. In Codex /hooks eingeben und einmal bestätigen.',
    version: 'Version',
    updNone: 'Du hast die neueste Version',
    updIdle: 'Vergleicht mit der neuesten Version auf GitHub',
    updReady: 'Neue Version bereit:',
    updChecking: 'Wird geprüft…',
    updLoading: 'Wird geladen',
    updCheck: 'Prüfen',
    updInstall: 'Aktualisieren',
    updFailed: 'Prüfung nicht möglich. Bitte die Internetverbindung prüfen.',
    corners: {
      'bottom-right': 'Unten rechts',
      'bottom-left': 'Unten links',
      'top-right': 'Oben rechts',
      'top-left': 'Oben links',
    },
    phases: {
      idle: 'Bereit',
      debouncing: 'Wartet…',
      scrolling: 'Läuft',
      manual: 'Offen',
      hidden: 'Versteckt',
      background: 'Hintergrund',
      paused: 'Pausiert',
    },
    platDesc: {
      instagram: 'Anmeldung erforderlich — lokal gespeichert',
      tiktok: 'Anmelden oder ohne Konto nutzen',
      youtube: 'Anmelden oder ohne Konto nutzen',
      x: 'Anmeldung erforderlich: Feed lesen, liken, reposten, antworten',
    },
  },
  ja: {
    onbTitle: 'VibeScroll へようこそ',
    onbSub: '視聴したいプラットフォームに接続してください。接続したものだけ上部バーに表示されます。',
    onbTip:
      'ヒント：視聴中に上部タブにカーソルを合わせて + を押すと、2〜3画面を同時に並べて視聴できます。',
    btnStartWatching: '視聴を始める',
    btnConnect: 'ログイン',
    btnReconnect: '再ログイン',
    btnUseGuest: 'ログインせず追加',
    btnRemove: '解除',
    statusConnected: '接続済み',
    statusNotConnected: '未接続',
    openWatch: 'プレイヤーを開く',
    focusWatch: '前面に表示',
    btnHide: '隠す',
    tabPlayer: 'プレイヤー',
    tabAiMode: 'AIモード',
    overlaySize: 'サイズ',
    optGlass: '透明度',
    optSkipAds: '広告をスキップ',
    optSkipAdsSub: 'フィード内のスポンサー動画を表示しません',
    optClickThrough: 'クリックを通す',
    optClickThroughSub: 'クリックは後ろのゲームやウィンドウに届きます。プレーヤーは操作できません。オフにするにはタスクトレイから設定を開いてください。',
    platformsTitle: 'プラットフォーム',
    platformsHint: '上部バーにこの順で表示されます。',
    hotkeyTitle: '表示 / 非表示ショートカット',
    hotkeySub: 'ゲームや他のアプリの使用中も使えます',
    hotkeySingle: '単独キー：{key} は他のアプリでは使えなくなります',
    hotkeyPress: 'キーを押してください…',
    hotkeyNone: '未設定',
    btnClear: 'クリア',
    defaultVolume: '音量',
    optGameMode: 'ゲームモード',
    optGameModeSub: 'どこでもホイールで動画を切り替えます（一時停止中は動きません）',
    optAlwaysOnTop: '常に最前面',
    optAlwaysOnTopSub: 'ボーダーレスのゲームよりも手前に表示します',
    optAutoScroll: '自動スクロール',
    optAutoScrollSub: '動画が終わると次へ進みます',
    optUnmute: '表示時に音声オン',
    optUnmuteSub: '非表示にすると必ず消音します',
    optFrameless: '枠なし',
    optFramelessSub: 'タイトルバーを隠します',
    language: '言語',
    surfaceTheme: 'テーマ',
    surfDark: 'ダーク',
    surfMidnight: 'ナイト',
    surfLight: 'ライト',
    accentColor: 'アクセント色',
    reopenOnboarding: 'セットアップ',
    screenName: '画面',
    screenMain: 'メイン',
    perfTitle: 'パフォーマンス',
    perfSaver: '節約',
    perfFull: 'フル',
    perfSaverSub: 'ReelsとTikTokは軽量プレーヤーで再生します（RAM約280 MB）。いいね・保存・コメントは使えず、おすすめの精度が下がることがあります。ShortsとXは通常のページのままです。',
    perfFullSub: '直前のプラットフォームを45秒保持し、すぐに切り替えられます。',
    optMulti: '並べて視聴',
    optMultiSub: '上部バーのプラットフォームに重ねて + を押します。1つごとに300〜450MBのRAMが増えます。',
    optFriends: '友達タブ',
    optFriendsSub: '友達がメッセージで送った動画。新着は赤いバッジで表示します',
    optLive: 'すぐに通知',
    optLiveSub: 'Instagramの受信箱を裏で開いたままにします。約100 MBのRAMを使い、オンラインと表示されることがあります。オフのときは5分ごとに確認します。',
    optGamepad: 'コントローラーで切り替え',
    optGamepadSub: '短く押すと次、長押しで前の動画',
    gamepadHint: 'ゲームで使わないボタンを選んでください。入力はゲームにも届きます。',
    gamepadAssign: 'ボタンを割り当て',
    gamepadPress: 'コントローラーのボタンを押してください…',
    gamepadNone: 'ボタンが検出されませんでした',
    gamepadButton: 'ボタン',
    makeShortcuts: 'ショートカット',
    shortcutsDone: 'ショートカットを追加しました',
    quitApp: '完全に終了',
    quitConfirm: '本当に終了しますか？',
    optAiMode: 'AIの作業中に自動で開く',
    optAiModeSub: 'Claude Code、OpenCode、Codex、Antigravity の思考中に開き、返答が来ると閉じます',
    optAlwaysOpen: '常に開いておく',
    optAlwaysOpenSub: 'オフのときはAIの作業中だけ開きます',
    optPinHarness: 'AIのウィンドウに固定',
    optPinHarnessSub: '別のアプリに切り替えると隠れます',
    waitBefore: '表示までの待機',
    testSignal: 'テスト信号',
    pinnedTo: '固定先',
    activeSessions: 'アクティブ',
    lastEvent: '最新イベント',
    applied: '保存しました',
    loginOpened: 'ログイン画面を開きました（完了すると自動接続します）',
    connectedToast: (name) => `${name} を接続しました ✓`,
    hideTip: '上部バーに表示',
    moveUp: '上へ',
    moveDown: '下へ',
    none: 'なし',
    tabPlatforms: 'プラットフォーム',
    tabControls: '操作',
    tabGeneral: '一般',
    grpPosition: '位置とサイズ',
    positionHint: 'プレイヤーを置く角をクリックしてください。',
    grpPlayback: '再生',
    grpWindow: 'ウィンドウ',
    grpKeyboard: 'キーボードとマウス',
    grpGamepad: 'コントローラー',
    grpBehavior: '動作',
    grpConnection: '接続',
    grpLook: '外観',
    grpApp: 'アプリ',
    perfMode: 'メモリ使用量',
    gamepadKey: '割り当てボタン',
    makeShortcutsSub: 'デスクトップとスタートメニューにアイコンを置きます',
    btnAdd: '追加',
    btnOpen: '開く',
    reopenOnboardingSub: '初回起動時のようにアカウントを接続し直します',
    testSignalSub: 'AIが開始・終了したものとして試します',
    simBusy: '開始',
    simIdle: '終了',
    localAddress: 'ローカルアドレス',
    grpTools: 'ツール',
    toolsHint: 'どのツールの作業中に開くかを選びます。',
    toolConnect: '接続',
    toolRemove: '解除',
    toolMissing: 'このパソコンに見つかりません',
    toolCodex: '接続済み。Codexで /hooks と入力し、一度承認してください。',
    version: 'バージョン',
    updNone: '最新バージョンを使用しています',
    updIdle: 'GitHubの最新版と比べます',
    updReady: '新しいバージョン:',
    updChecking: '確認中…',
    updLoading: 'ダウンロード中',
    updCheck: '確認',
    updInstall: '更新',
    updFailed: '確認できませんでした。インターネット接続を確認してください。',
    corners: {
      'bottom-right': '右下',
      'bottom-left': '左下',
      'top-right': '右上',
      'top-left': '左上',
    },
    phases: {
      idle: '待機中',
      debouncing: '待機…',
      scrolling: '再生中',
      manual: '表示中',
      hidden: '非表示中',
      background: '背面',
      paused: '一時停止',
    },
    platDesc: {
      instagram: 'ログインが必要（セッションはローカル保存）',
      tiktok: 'ログインまたはゲストで追加',
      youtube: 'ログインまたはゲストで追加',
      x: 'ログインが必要：フィードを読む、いいね、リポスト、返信',
    },
  },
};

const els = {
  onboardingView: document.getElementById('onboardingView'),
  mainView: document.getElementById('mainView'),
  onbLangSelect: document.getElementById('onbLangSelect'),
  onbPlatformCards: document.getElementById('onbPlatformCards'),
  btnStartWatching: document.getElementById('btnStartWatching'),
  liveDot: document.getElementById('liveDot'),
  phaseText: document.getElementById('phaseText'),
  tabs: document.querySelectorAll('.nav-item'),
  panels: document.querySelectorAll('.panel'),
  cornerLabel: document.getElementById('cornerLabel'),
  btnOpenOverlay: document.getElementById('btnOpenOverlay'),
  btnOpenLabel: document.getElementById('btnOpenLabel'),
  btnHideOverlay: document.getElementById('btnHideOverlay'),
  scaleSlider: document.getElementById('scaleSlider'),
  glassSlider: document.getElementById('glassSlider'),
  glassVal: document.getElementById('glassVal'),
  clickThrough: document.getElementById('clickThrough'),
  skipAds: document.getElementById('skipAds'),
  scaleVal: document.getElementById('scaleVal'),
  volumeVal: document.getElementById('volumeVal'),
  portVal: document.getElementById('portVal'),
  platformList: document.getElementById('platformList'),
  hotkeyRecorder: document.getElementById('hotkeyRecorder'),
  hotkeySub: document.getElementById('hotkeySub'),
  btnClearHotkey: document.getElementById('btnClearHotkey'),
  volumeSlider: document.getElementById('volumeSlider'),
  gameMode: document.getElementById('gameMode'),
  alwaysOnTop: document.getElementById('alwaysOnTop'),
  autoScroll: document.getElementById('autoScroll'),
  unmuteOnShow: document.getElementById('unmuteOnShow'),
  frameless: document.getElementById('frameless'),
  screens: document.getElementById('screens'),
  perfBtns: document.querySelectorAll('#perfGroup .seg'),
  perfSub: document.getElementById('perfSub'),
  perfToggles: document.getElementById('perfToggles'),
  multiStream: document.getElementById('multiStream'),
  friendsEnabled: document.getElementById('friendsEnabled'),
  friendsLive: document.getElementById('friendsLive'),
  gamepadEnabled: document.getElementById('gamepadEnabled'),
  gamepadRow: document.getElementById('gamepadRow'),
  gamepadRecorder: document.getElementById('gamepadRecorder'),
  btnShortcuts: document.getElementById('btnShortcuts'),
  btnQuit: document.getElementById('btnQuit'),
  langSelect: document.getElementById('langSelect'),
  surfaceBtns: document.querySelectorAll('#surfaceGroup .seg'),
  accentBtns: document.querySelectorAll('#accentGroup .swatch'),
  btnReopenOnboarding: document.getElementById('btnReopenOnboarding'),
  aiModeToggle: document.getElementById('aiModeToggle'),
  aiControlsWrap: document.getElementById('aiControlsWrap'),
  alwaysOpen: document.getElementById('alwaysOpen'),
  pinToHarness: document.getElementById('pinToHarness'),
  debounceSlider: document.getElementById('debounceSlider'),
  debounceVal: document.getElementById('debounceVal'),
  btnSimBusy: document.getElementById('btnSimBusy'),
  btnSimIdle: document.getElementById('btnSimIdle'),
  pinnedVal: document.getElementById('pinnedVal'),
  sessionsVal: document.getElementById('sessionsVal'),
  lastEventVal: document.getElementById('lastEventVal'),
  toolList: document.getElementById('toolList'),
  updateDot: document.getElementById('updateDot'),
  versionTitle: document.getElementById('versionTitle'),
  versionSub: document.getElementById('versionSub'),
  btnUpdate: document.getElementById('btnUpdate'),
  footerMsg: document.getElementById('footerMsg'),
};

let cfg = null;
let lastSnap = null;
let saveTimer = null;
let toastTimer = null;
let recordingHotkey = false;
let recordingGamepad = false;
let monitors = [];
let aiTools = [];
/** `phase`: idle, checking, checked, failed or loading */
let update = { current: '', available: null, phase: 'idle', percent: 0 };
let forceOnboarding = false;

function dict() {
  return I18N[cfg?.language || 'tr'] || I18N.tr;
}

function setFooter(text, kind = '') {
  if (!els.footerMsg) return;
  els.footerMsg.textContent = text;
  els.footerMsg.className = `toast show ${kind}`.trim();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.footerMsg.classList.remove('show'), kind === 'error' ? 7000 : 1800);
}

async function call(cmd, args = {}) {
  const invoke = getInvoke();
  if (!invoke) {
    setFooter('Tauri IPC bridge unavailable', 'error');
    return null;
  }
  try {
    return await invoke(cmd, args);
  } catch (err) {
    setFooter(String(err), 'error');
    return null;
  }
}

function applyThemes() {
  if (!cfg) return;
  document.documentElement.dataset.surface = cfg.surface_theme || 'obsidian';
  document.documentElement.dataset.accent = cfg.accent_theme || 'sakura';
  els.surfaceBtns.forEach((b) =>
    b.classList.toggle('active', b.dataset.surface === (cfg.surface_theme || 'obsidian'))
  );
  els.accentBtns.forEach((b) =>
    b.classList.toggle('active', b.dataset.accent === (cfg.accent_theme || 'sakura'))
  );
}

function applyTranslations() {
  const d = dict();
  document.documentElement.lang = cfg?.language || 'tr';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (typeof d[key] === 'string') {
      el.textContent = d[key];
    }
  });
  renderScreens();
  renderPerformance();
  renderGamepadBox();
  renderOnboardingCards();
  renderPlatformList();
  renderToolList();
  renderUpdate();
  renderHotkeyBox();
  if (lastSnap) renderStatus(lastSnap);
}

const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

/** The real monitor arrangement in miniature; every corner of every monitor is a place for the player. */
function renderScreens() {
  if (!cfg) return;
  const d = dict();
  const list = monitors.length
    ? monitors
    : [{ name: '', x: 0, y: 0, width: window.screen.width, height: window.screen.height, primary: true }];
  const left = Math.min(...list.map((m) => m.x));
  const top = Math.min(...list.map((m) => m.y));
  const width = Math.max(...list.map((m) => m.x + m.width)) - left;
  const height = Math.max(...list.map((m) => m.y + m.height)) - top;
  const scale = Math.min(440 / width, 150 / height);
  const chosen = list.find((m) => m.name === cfg.monitor) || list.find((m) => m.primary) || list[0];
  const label = (m, corner) =>
    list.length > 1
      ? `${d.screenName} ${screenNumber(m, list)}${m.primary ? ` (${d.screenMain})` : ''}, ${d.corners[corner].toLowerCase()}`
      : d.corners[corner];

  els.screens.style.width = `${width * scale}px`;
  els.screens.style.height = `${height * scale}px`;
  els.screens.replaceChildren(
    ...list.map((m) => {
      const box = document.createElement('div');
      box.className = `screen${m === chosen ? ' active' : ''}`;
      box.style.left = `${(m.x - left) * scale}px`;
      box.style.top = `${(m.y - top) * scale}px`;
      box.style.width = `${m.width * scale - 4}px`;
      box.style.height = `${m.height * scale - 4}px`;
      if (list.length > 1) {
        const number = document.createElement('span');
        number.className = 'screen-number';
        number.textContent = screenNumber(m, list);
        box.append(number);
      }
      for (const corner of CORNERS) {
        const active = m === chosen && corner === cfg.corner;
        const spot = document.createElement('button');
        spot.type = 'button';
        spot.className = `spot ${corner}${active ? ' active' : ''}`;
        spot.title = label(m, corner);
        spot.setAttribute('aria-label', spot.title);
        spot.setAttribute('aria-pressed', String(active));
        const player = document.createElement('span');
        const ratio = 16 / 9;
        const w = Math.min((m.width * cfg.scale_percent) / 100, (m.height * 0.8) / ratio) * scale;
        player.style.width = `${w}px`;
        player.style.height = `${w * ratio}px`;
        spot.append(player);
        spot.addEventListener('click', () => {
          cfg.corner = corner;
          // With one monitor the choice stays open, so plugging in a second one changes nothing
          if (list.length > 1) cfg.monitor = m.name;
          renderScreens();
          persistConfig(true);
        });
        box.append(spot);
      }
      return box;
    })
  );
  els.cornerLabel.textContent = label(chosen, cfg.corner);
}

function screenNumber(m, list) {
  return (m.name.match(/\d+$/) || [list.indexOf(m) + 1])[0];
}

function renderPerformance() {
  if (!cfg) return;
  const d = dict();
  els.perfBtns.forEach((b) => {
    const active = (b.dataset.saver === '1') === Boolean(cfg.saver_mode);
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  els.perfSub.textContent = cfg.saver_mode ? d.perfSaverSub : d.perfFullSub;
  els.perfToggles.classList.toggle('hidden', Boolean(cfg.saver_mode));
}

const XINPUT_BUTTONS = {
  1: 'D-pad ↑', 2: 'D-pad ↓', 4: 'D-pad ←', 8: 'D-pad →', 16: 'Start', 32: 'Back',
  64: 'L3', 128: 'R3', 256: 'LB', 512: 'RB', 4096: 'A', 8192: 'B', 16384: 'X', 32768: 'Y',
  65536: 'LT', 131072: 'RT',
};

function gamepadLabel(binding) {
  const [source, mask] = (binding || '').split(':');
  if (!mask) return '';
  return source === 'xinput'
    ? XINPUT_BUTTONS[mask] || mask
    : `${dict().gamepadButton} ${Math.log2(Number(mask)) + 1}`;
}

function renderGamepadBox() {
  if (!cfg) return;
  const d = dict();
  els.gamepadRow.classList.toggle('hidden', !cfg.gamepad_enabled);
  els.gamepadRecorder.classList.toggle('recording', recordingGamepad);
  els.gamepadRecorder.textContent = recordingGamepad
    ? d.gamepadPress
    : gamepadLabel(cfg.gamepad_button) || d.gamepadAssign;
}

function renderOnboardingCards() {
  if (!cfg || !els.onbPlatformCards) return;
  const d = dict();
  els.onbPlatformCards.innerHTML = '';

  for (const entry of cfg.platforms || []) {
    const meta = PLATFORM_META[entry.id] || { name: entry.id, needsLogin: false };
    const card = document.createElement('div');
    card.className = `onb-card${entry.connected ? ' connected' : ''}`;

    const info = document.createElement('div');
    info.className = 'onb-card-info';

    const title = document.createElement('div');
    title.className = 'onb-card-title';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = meta.name;
    const badge = document.createElement('span');
    badge.className = `onb-badge${entry.connected ? ' ok' : ''}`;
    badge.textContent = entry.connected ? d.statusConnected : d.statusNotConnected;
    title.append(nameSpan, badge);

    const sub = document.createElement('div');
    sub.className = 'onb-card-sub';
    sub.textContent = d.platDesc[entry.id] || '';
    info.append(title, sub);

    const actions = document.createElement('div');
    actions.className = 'onb-card-actions';

    if (!entry.connected && !meta.needsLogin) {
      const guestBtn = document.createElement('button');
      guestBtn.type = 'button';
      guestBtn.className = 'btn-mini';
      guestBtn.textContent = d.btnUseGuest;
      guestBtn.addEventListener('click', async () => {
        const updated = await call('set_platform_connected', {
          platform: entry.id,
          connected: true,
        });
        if (updated) {
          cfg = updated;
          renderConfig();
        }
      });
      actions.appendChild(guestBtn);
    }

    const loginBtn = document.createElement('button');
    loginBtn.type = 'button';
    loginBtn.className = entry.connected ? 'btn-ghost' : 'btn-mini-accent';
    loginBtn.textContent = entry.connected ? d.btnReconnect : d.btnConnect;
    loginBtn.addEventListener('click', async () => {
      await call('open_platform_login', { platform: entry.id });
      setFooter(d.loginOpened, 'ok');
    });
    actions.appendChild(loginBtn);

    card.append(info, actions);
    els.onbPlatformCards.appendChild(card);
  }
}

function renderPlatformList() {
  if (!cfg || !els.platformList) return;
  const d = dict();
  els.platformList.innerHTML = '';

  const list = cfg.platforms || [];
  const move = (from, to) => {
    const copy = [...cfg.platforms];
    [copy[from], copy[to]] = [copy[to], copy[from]];
    cfg.platforms = copy;
    persistConfig(true);
  };
  list.forEach((entry, idx) => {
    const name = PLATFORM_META[entry.id]?.name || entry.id;
    const row = document.createElement('div');
    row.className = 'row plat-row';

    const arrow = (label, target, path) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'icon-btn';
      btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
      btn.title = label;
      btn.setAttribute('aria-label', `${name}: ${label}`);
      btn.disabled = target < 0 || target >= list.length;
      btn.addEventListener('click', () => move(idx, target));
      return btn;
    };
    const order = document.createElement('span');
    order.className = 'plat-order';
    order.append(
      arrow(d.moveUp, idx - 1, 'M6 15l6-6 6 6'),
      arrow(d.moveDown, idx + 1, 'M6 9l6 6 6-6')
    );

    const text = document.createElement('span');
    text.className = 'row-text';
    const title = document.createElement('span');
    title.className = 'row-title';
    title.textContent = name;
    const status = document.createElement('span');
    status.className = `row-sub plat-status${entry.connected ? ' ok' : ''}`;
    status.textContent = entry.connected ? d.statusConnected : d.statusNotConnected;
    text.append(title, status);

    const connBtn = document.createElement('button');
    connBtn.type = 'button';
    connBtn.className = entry.connected ? 'btn-text' : 'btn-ghost';
    connBtn.textContent = entry.connected ? d.btnRemove : d.btnConnect;
    connBtn.addEventListener('click', async () => {
      if (entry.connected) {
        const updated = await call('set_platform_connected', {
          platform: entry.id,
          connected: false,
        });
        if (updated) {
          cfg = updated;
          renderConfig();
        }
      } else {
        await call('open_platform_login', { platform: entry.id });
        setFooter(d.loginOpened, 'ok');
      }
    });

    const visible = document.createElement('input');
    visible.type = 'checkbox';
    visible.className = 'ios-check';
    visible.checked = entry.connected && entry.visible;
    visible.disabled = !entry.connected;
    visible.title = d.hideTip;
    visible.setAttribute('aria-label', `${name}: ${d.hideTip}`);
    visible.addEventListener('change', () => {
      entry.visible = visible.checked;
      persistConfig(true);
    });

    row.append(order, text, connBtn, visible);
    els.platformList.appendChild(row);
  });
}

function renderToolList() {
  const d = dict();
  els.toolList.replaceChildren(
    ...aiTools.map((tool) => {
      const row = document.createElement('div');
      row.className = 'row';
      const text = document.createElement('span');
      text.className = 'row-text';
      const title = document.createElement('span');
      title.className = 'row-title';
      title.textContent = tool.name;
      const status = document.createElement('span');
      status.className = `row-sub plat-status${tool.connected ? ' ok' : ''}`;
      if (tool.connected) status.textContent = tool.id === 'codex' ? d.toolCodex : d.statusConnected;
      else status.textContent = tool.installed ? d.statusNotConnected : d.toolMissing;
      text.append(title, status);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = tool.connected ? 'btn-text' : 'btn-ghost';
      btn.textContent = tool.connected ? d.toolRemove : d.toolConnect;
      btn.setAttribute('aria-label', `${tool.name}: ${btn.textContent}`);
      btn.disabled = !tool.installed && !tool.connected;
      btn.addEventListener('click', async () => {
        const updated = await call('set_ai_tool', { id: tool.id, connect: !tool.connected });
        if (!updated) return;
        aiTools = updated;
        renderToolList();
        setFooter(d.applied, 'ok');
      });
      row.append(text, btn);
      return row;
    })
  );
}

function renderUpdate() {
  const d = dict();
  const { current, available, phase, percent } = update;
  els.updateDot.classList.toggle('hidden', !available);
  els.versionTitle.textContent = `${d.version} ${current}`;
  els.versionSub.textContent =
    phase === 'loading' ? `${d.updLoading} ${percent}%`
    : phase === 'checking' ? d.updChecking
    : phase === 'failed' ? d.updFailed
    : available ? `${d.updReady} ${available}`
    : phase === 'checked' ? d.updNone
    : d.updIdle;
  els.btnUpdate.textContent = available ? d.updInstall : d.updCheck;
  els.btnUpdate.className = available ? 'btn-primary' : 'btn-ghost';
  els.btnUpdate.disabled = phase === 'loading' || phase === 'checking';
}

async function loadUpdateStatus(refresh) {
  if (update.phase === 'loading' || update.phase === 'checking') return;
  if (refresh) {
    update.phase = 'checking';
    renderUpdate();
  }
  try {
    const status = await getInvoke()('update_status', { refresh });
    update = { ...update, ...status, phase: refresh ? 'checked' : update.phase };
  } catch (_) {
    update.phase = 'failed';
  }
  renderUpdate();
}

function hotkeyLabel(raw) {
  return raw.replace(/@\d+$/, '');
}

function renderHotkeyBox() {
  if (!cfg || !els.hotkeyRecorder) return;
  const d = dict();
  els.hotkeyRecorder.classList.toggle('recording', recordingHotkey);
  if (recordingHotkey) {
    els.hotkeyRecorder.textContent = d.hotkeyPress;
  } else {
    els.hotkeyRecorder.textContent = cfg.hotkey ? hotkeyLabel(cfg.hotkey) : d.hotkeyNone;
  }
  const single = cfg.hotkey && !cfg.hotkey.includes('+');
  els.hotkeySub.textContent = single ? d.hotkeySingle.replace('{key}', hotkeyLabel(cfg.hotkey)) : d.hotkeySub;
}

function renderConfig() {
  if (!cfg) return;
  const showOnboarding = !cfg.onboarded || forceOnboarding;
  els.onboardingView.classList.toggle('hidden', !showOnboarding);
  els.mainView.classList.toggle('hidden', showOnboarding);

  els.scaleSlider.value = cfg.scale_percent;
  els.glassSlider.value = 100 - cfg.opacity;
  els.glassVal.textContent = `${100 - cfg.opacity}%`;
  els.clickThrough.checked = Boolean(cfg.click_through);
  els.skipAds.checked = cfg.skip_ads !== false;
  els.scaleVal.textContent = `${cfg.scale_percent}%`;

  els.debounceSlider.value = cfg.debounce_ms;
  els.debounceVal.textContent = `${(cfg.debounce_ms / 1000).toFixed(2).replace(/\.?0+$/, '')}s`;

  const volPct = Math.round((typeof cfg.volume === 'number' ? cfg.volume : 0.35) * 100);
  els.volumeSlider.value = volPct;
  els.volumeVal.textContent = `${volPct}%`;

  els.langSelect.value = cfg.language || 'tr';
  els.onbLangSelect.value = cfg.language || 'tr';
  els.gameMode.checked = Boolean(cfg.game_mode);
  els.multiStream.checked = cfg.multi_stream !== false;
  els.friendsEnabled.checked = cfg.friends_enabled !== false;
  els.friendsLive.checked = cfg.friends_live !== false;
  els.friendsLive.closest('.row').classList.toggle('hidden', !els.friendsEnabled.checked);
  els.gamepadEnabled.checked = Boolean(cfg.gamepad_enabled);
  els.alwaysOnTop.checked = cfg.always_on_top !== false;
  els.autoScroll.checked = cfg.auto_scroll !== false;
  els.unmuteOnShow.checked = cfg.unmute_on_show !== false;
  els.frameless.checked = cfg.frameless !== false;

  const isAi = cfg.mode === 'ai-coding';
  els.aiModeToggle.checked = isAi;
  els.aiControlsWrap.classList.toggle('disabled', !isAi);
  els.alwaysOpen.checked = Boolean(cfg.always_open);
  els.pinToHarness.checked = cfg.pin_to_harness !== false;

  els.portVal.textContent = `127.0.0.1:${cfg.port}`;

  applyThemes();
  applyTranslations();
}

function renderStatus(snap) {
  if (!snap) return;
  lastSnap = snap;
  const d = dict();
  els.liveDot.dataset.phase = snap.phase;
  els.phaseText.textContent = d.phases[snap.phase] || snap.phase;
  els.btnOpenLabel.textContent = snap.overlay_visible ? d.focusWatch : d.openWatch;
  els.pinnedVal.textContent = snap.pinned_process || '—';
  els.sessionsVal.textContent = snap.active_sessions.length
    ? snap.active_sessions.join(', ')
    : d.none;
  els.lastEventVal.textContent = snap.last_event || 'ready';
  if (snap.last_error) {
    setFooter(snap.last_error, 'error');
  }
}

function persistConfig(immediate = false) {
  if (!cfg) return;
  clearTimeout(saveTimer);
  const run = async () => {
    saveTimer = null;
    const saved = await call('save_config', { config: cfg });
    if (saved) {
      cfg = saved;
      renderConfig();
      setFooter(dict().applied, 'ok');
    }
  };
  if (immediate) run();
  else saveTimer = setTimeout(run, 180);
}

// Tabs
els.tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    els.tabs.forEach((t) => {
      const active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    els.panels.forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
    document.querySelector('.content').scrollTop = 0;
  });
});

// Onboarding actions
els.onbLangSelect.addEventListener('change', () => {
  if (!cfg) return;
  cfg.language = els.onbLangSelect.value;
  persistConfig(true);
});

els.btnStartWatching.addEventListener('click', async () => {
  forceOnboarding = false;
  const updated = await call('complete_onboarding');
  if (updated) {
    cfg = updated;
    renderConfig();
  }
});

els.btnReopenOnboarding.addEventListener('click', () => {
  forceOnboarding = true;
  renderConfig();
});

// Size & volume
els.scaleSlider.addEventListener('input', () => {
  if (!cfg) return;
  cfg.scale_percent = Number(els.scaleSlider.value);
  els.scaleVal.textContent = `${cfg.scale_percent}%`;
  renderScreens();
  persistConfig(false);
});

els.glassSlider.addEventListener('input', () => {
  if (!cfg) return;
  cfg.opacity = 100 - Number(els.glassSlider.value);
  els.glassVal.textContent = `${els.glassSlider.value}%`;
  persistConfig(false);
});

els.volumeSlider.addEventListener('input', () => {
  if (!cfg) return;
  const pct = Number(els.volumeSlider.value);
  cfg.volume = pct / 100;
  els.volumeVal.textContent = `${pct}%`;
  persistConfig(false);
});

els.debounceSlider.addEventListener('input', () => {
  if (!cfg) return;
  cfg.debounce_ms = Number(els.debounceSlider.value);
  els.debounceVal.textContent = `${(cfg.debounce_ms / 1000).toFixed(2).replace(/\.?0+$/, '')}s`;
  persistConfig(false);
});

// Appearance
els.langSelect.addEventListener('change', () => {
  if (!cfg) return;
  cfg.language = els.langSelect.value;
  persistConfig(true);
});

els.surfaceBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!cfg) return;
    cfg.surface_theme = btn.dataset.surface;
    applyThemes();
    persistConfig(true);
  });
});

els.accentBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!cfg) return;
    cfg.accent_theme = btn.dataset.accent;
    applyThemes();
    persistConfig(true);
  });
});

// Toggles
[
  ['gameMode', 'game_mode'],
  ['multiStream', 'multi_stream'],
  ['friendsLive', 'friends_live'],
  ['gamepadEnabled', 'gamepad_enabled'],
  ['alwaysOnTop', 'always_on_top'],
  ['clickThrough', 'click_through'],
  ['skipAds', 'skip_ads'],
  ['autoScroll', 'auto_scroll'],
  ['unmuteOnShow', 'unmute_on_show'],
  ['frameless', 'frameless'],
  ['alwaysOpen', 'always_open'],
  ['pinToHarness', 'pin_to_harness'],
].forEach(([elKey, cfgKey]) => {
  els[elKey].addEventListener('change', () => {
    if (!cfg) return;
    cfg[cfgKey] = els[elKey].checked;
    persistConfig(true);
  });
});

// The instant badge belongs to the Friends tab: both go off and on together
els.friendsEnabled.addEventListener('change', () => {
  if (!cfg) return;
  cfg.friends_enabled = els.friendsEnabled.checked;
  cfg.friends_live = cfg.friends_enabled;
  renderConfig();
  persistConfig(true);
});

els.aiModeToggle.addEventListener('change', () => {
  if (!cfg) return;
  cfg.mode = els.aiModeToggle.checked ? 'ai-coding' : 'free';
  persistConfig(true);
});

els.perfBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!cfg) return;
    cfg.saver_mode = btn.dataset.saver === '1';
    renderPerformance();
    persistConfig(true);
  });
});

els.gamepadRecorder.addEventListener('click', async () => {
  if (recordingGamepad) return;
  recordingGamepad = true;
  renderGamepadBox();
  const binding = await call('capture_gamepad_button');
  recordingGamepad = false;
  if (binding) {
    cfg.gamepad_button = binding;
    persistConfig(true);
  } else {
    setFooter(dict().gamepadNone, 'error');
  }
  renderGamepadBox();
});

els.btnShortcuts.addEventListener('click', async () => {
  // `call` returns null both for success and for a reported error, so the error text must survive
  try {
    await getInvoke()('create_shortcuts');
    setFooter(dict().shortcutsDone, 'ok');
  } catch (err) {
    setFooter(String(err), 'error');
  }
});

els.btnUpdate.addEventListener('click', async () => {
  if (!update.available) {
    loadUpdateStatus(true);
    return;
  }
  update.phase = 'loading';
  update.percent = 0;
  renderUpdate();
  // On success the app closes here and the installer opens the new version
  await call('install_update');
  update.phase = 'idle';
  renderUpdate();
});

let quitArmed = null;
els.btnQuit.addEventListener('click', () => {
  if (quitArmed) {
    call('quit');
    return;
  }
  els.btnQuit.textContent = dict().quitConfirm;
  els.btnQuit.classList.add('armed');
  quitArmed = setTimeout(() => {
    quitArmed = null;
    els.btnQuit.textContent = dict().quitApp;
    els.btnQuit.classList.remove('armed');
  }, 2500);
});

// Hotkey Recorder
function formatKeyEvent(ev) {
  const mods = [];
  if (ev.ctrlKey) mods.push('Ctrl');
  if (ev.altKey) mods.push('Alt');
  if (ev.shiftKey) mods.push('Shift');
  if (ev.metaKey) mods.push('Win');

  const ignore = ['Control', 'Alt', 'Shift', 'Meta', 'OS', 'Process'];
  if (ignore.includes(ev.key)) return null;

  // On Windows keyCode is the virtual key of the active layout, ev.code is the US position
  let keyName = ev.key;
  if (/^[A-Z0-9]$/.test(String.fromCharCode(ev.keyCode))) keyName = String.fromCharCode(ev.keyCode);
  else if (ev.keyCode >= 96 && ev.keyCode <= 111) keyName = ev.code; // Numpad0, NumpadAdd…
  else if (ev.key === ' ') keyName = 'Space';
  else if (keyName.length === 1 || keyName === 'Dead') {
    // Symbols and letters like Ö: "label@keycode", because the label alone depends on the layout
    const label = { '+': 'Plus', i: 'İ', ß: 'ß', Dead: ev.code }[keyName] || keyName.toUpperCase();
    keyName = `${label}@${ev.keyCode}`;
  }

  return [...mods, keyName].join('+');
}

els.hotkeyRecorder.addEventListener('click', () => {
  recordingHotkey = !recordingHotkey;
  renderHotkeyBox();
});

window.addEventListener('keydown', async (ev) => {
  if (!recordingHotkey) return;
  ev.preventDefault();
  ev.stopPropagation();
  if (ev.key === 'Escape') {
    recordingHotkey = false;
    renderHotkeyBox();
    return;
  }
  const combo = formatKeyEvent(ev);
  if (!combo) return;
  recordingHotkey = false;
  const updated = await call('set_hotkey', { hotkeyStr: combo });
  if (updated) {
    cfg = updated;
    renderConfig();
    setFooter(`${dict().applied}: ${hotkeyLabel(combo)}`, 'ok');
  } else {
    renderHotkeyBox();
  }
});

els.btnClearHotkey.addEventListener('click', async () => {
  recordingHotkey = false;
  const updated = await call('set_hotkey', { hotkeyStr: '' });
  if (updated) {
    cfg = updated;
    renderConfig();
    setFooter(dict().applied, 'ok');
  }
});

// Actions
els.btnOpenOverlay.addEventListener('click', async () => {
  const snap = await call('show_overlay', { focus: true });
  if (snap) renderStatus(snap);
});

els.btnHideOverlay.addEventListener('click', async () => {
  const snap = await call('hide_overlay');
  if (snap) renderStatus(snap);
});

els.btnSimBusy.addEventListener('click', async () => {
  const snap = await call('simulate_busy');
  if (snap) renderStatus(snap);
});

els.btnSimIdle.addEventListener('click', async () => {
  const snap = await call('simulate_idle');
  if (snap) renderStatus(snap);
});

async function refreshStatus() {
  const snap = await call('get_status');
  if (snap) renderStatus(snap);
}

/** The player and the bubble also change settings, and monitors can be plugged in at any time. */
async function reloadConfig() {
  const [fresh, screens, tools] = await Promise.all([
    call('get_config'),
    call('list_monitors'),
    call('ai_tools_status'),
  ]);
  monitors = screens || [];
  aiTools = tools || [];
  loadUpdateStatus(false);
  // A slider change still waiting to be saved wins over the stored value
  if (fresh && !saveTimer) {
    cfg = fresh;
    renderConfig();
  }
}

async function boot() {
  await reloadConfig();
  await refreshStatus();
  window.addEventListener('focus', reloadConfig);

  const listen = getListen();
  if (listen) {
    listen('vibescroll:update-progress', (ev) => {
      update.percent = ev.payload;
      renderUpdate();
    });
    listen('vibescroll:platform-connected', async (ev) => {
      const id = ev.payload;
      const fresh = await call('get_config');
      if (fresh) {
        cfg = fresh;
        renderConfig();
        const name = PLATFORM_META[id]?.name || id;
        setFooter(dict().connectedToast(name), 'ok');
      }
    });
  }

  setInterval(() => {
    if (!document.hidden) refreshStatus();
  }, 1500);
}

boot();
