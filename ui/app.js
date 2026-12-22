const getInvoke = () => window.__TAURI__?.core?.invoke;
const getListen = () => window.__TAURI__?.event?.listen;

const PLATFORM_META = {
  instagram: { name: 'Instagram Reels', needsLogin: true },
  tiktok: { name: 'TikTok', needsLogin: false },
  youtube: { name: 'YouTube Shorts', needsLogin: false },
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
    statusConnected: 'Bağlı ✓',
    statusNotConnected: 'Bağlı değil',
    openPlayer: 'Oynatıcıyı Aç',
    openWatch: 'İzlemeye Aç',
    focusWatch: 'Öne Getir',
    btnHide: 'Gizle',
    tabPlayer: 'İzleme',
    tabAppearance: 'Görünüm',
    tabAiMode: 'AI Modu',
    modeFree: 'Serbest',
    modeAi: 'AI Modu',
    overlaySize: 'Sabit Boyut',
    platformsTitle: 'Platformlar & Sıralama',
    platformsHint: 'Üst çubuk sırası · hover ile + çoklu izle',
    hotkeyTitle: 'Gizle / Göster Kısayolu',
    hotkeySub: 'Oyun veya başka uygulamadayken anında gizler / geri getirir',
    hotkeyPress: 'Tuşlara bas…',
    hotkeyNone: 'Atanmadı',
    btnClear: 'Temizle',
    defaultVolume: 'Ses düzeyi',
    optGameMode: 'Oyun Modu (global tekerlek kontrolü)',
    optGameModeSub: 'Tekerlek her yerde videoyu kaydırır; videoyu durdurunca kaydırma da durur',
    optAlwaysOnTop: 'Her zaman üstte (oyun & uygulama üstü)',
    optAlwaysOnTopSub: 'Borderless oyunların ve pencerelerin önünde kalır',
    optAutoScroll: 'Otomatik kaydır',
    optAutoScrollSub: 'Video bitince sıradakine kendiliğinden geç',
    optUnmute: 'Açılınca sesi aç',
    optUnmuteSub: 'Gizlenince tüm akışları anında susturur ve durdurur',
    optFrameless: 'Çerçevesiz pencere',
    optFramelessSub: 'Sabit boyutlu, başlık çubuksuz temiz görünüm',
    language: 'Dil',
    surfaceTheme: 'Yüzey',
    surfDark: 'Koyu',
    surfMidnight: 'Gece',
    surfLight: 'Açık',
    accentColor: 'Tema rengi',
    multiTipTitle: 'Çoklu Ekran & Ses',
    multiTipBody:
      'Üstteki platform sekmesinin üzerine gelip + simgesine basarak aynı anda 2 veya 3 platform izleyebilirsin. Her ekran bağımsız akar ve kendi hoparlöründen sesini ayrı ayrı açıp kapatabilirsin.',
    reopenOnboarding: 'Hesap Bağlama Sihirbazını Aç',
    screenTitle: 'Ekran',
    screenHint: 'Oynatıcının açılacağı monitör',
    screenName: 'Ekran',
    screenMain: 'ana',
    perfTitle: 'Performans',
    perfSaver: 'Tasarruf',
    perfFull: 'Tam',
    perfSaverSub: 'Yalnız seçtiğin platform yüklenir. Çoklu izleme ve Arkadaşlar kapalıdır; en az RAM budur.',
    perfFullSub: 'Son platform 45 sn hazır bekler, sekmeler arası geçiş anında olur.',
    optMulti: 'Aynı anda birden fazla platform',
    optMultiSub: 'Her ek platform yaklaşık 300–450 MB RAM kullanır',
    optFriends: 'Arkadaşlar sekmesi',
    optFriendsSub: 'Instagram’dan gelen yeni videoları kendiliğinden kontrol eder, kırmızı bildirim gösterir',
    optGamepad: 'Oyun kolu ile kontrol',
    optGamepadSub: 'Tuşa bas: sonraki video · basılı tut: önceki video',
    gamepadHint: 'Oyunda kullanmadığın bir tuş seç; tuş oyuna da gider.',
    gamepadAssign: 'Tuş ata',
    gamepadPress: 'Kolda bir tuşa bas…',
    gamepadNone: 'Kol tuşu algılanmadı',
    gamepadButton: 'Tuş',
    makeShortcuts: 'Masaüstüne ve Başlat menüsüne kısayol ekle',
    shortcutsDone: 'Kısayollar eklendi',
    quitApp: 'Tamamen kapat',
    quitConfirm: 'Emin misin?',
    optAiMode: 'AI Coding Harness Modu (Opsiyonel)',
    optAiModeSub:
      'Açarsan VibeScroll yalnız Claude Code / OpenCode / Codex düşünürken otomatik açılır, cevap bitince kapanır.',
    optAlwaysOpen: 'Her zaman açık tut (kilit açık)',
    optAlwaysOpenSub: 'Kapatınca kilitlenir: yalnız AI çalışırken açılır',
    optPinHarness: 'Harness penceresine sabitle',
    optPinHarnessSub: 'Başka uygulamaya geçince otomatik gizlenir',
    waitBefore: 'Açılma gecikmesi',
    testSignal: 'Test sinyali',
    pinnedTo: 'Sabitli pencere',
    activeSessions: 'Aktif oturum',
    lastEvent: 'Son olay',
    installHooks: 'Hook kurulumu',
    copy: 'Kopyala',
    copied: 'Kopyalandı',
    ready: 'Hazır',
    applied: 'Kaydedildi',
    loginOpened: 'Giriş penceresi açıldı — giriş yapınca otomatik bağlanır',
    connectedToast: (name) => `${name} bağlandı ✓`,
    hideTip: 'Gizle / Göster',
    moveUp: 'Yukarı taşı',
    moveDown: 'Aşağı taşı',
    none: 'yok',
    widthSuffix: (p) => `%${p}`,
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
    statusConnected: 'Connected ✓',
    statusNotConnected: 'Not connected',
    openPlayer: 'Open Player',
    openWatch: 'Open Player',
    focusWatch: 'Focus Player',
    btnHide: 'Hide',
    tabPlayer: 'Player',
    tabAppearance: 'Appearance',
    tabAiMode: 'AI Mode',
    modeFree: 'Free',
    modeAi: 'AI Mode',
    overlaySize: 'Fixed Size',
    platformsTitle: 'Platforms & Order',
    platformsHint: 'Top bar order · hover + for multi-stream',
    hotkeyTitle: 'Hide / Show Shortcut',
    hotkeySub: 'Instantly hides/mutes or restores from any app or game',
    hotkeyPress: 'Press keys…',
    hotkeyNone: 'Not set',
    btnClear: 'Clear',
    defaultVolume: 'Volume',
    optGameMode: 'Game Mode (global scroll wheel)',
    optGameModeSub: 'The wheel scrolls videos from anywhere; pausing the video stops it too',
    optAlwaysOnTop: 'Always on top (over games & apps)',
    optAlwaysOnTopSub: 'Stays above borderless games and normal windows',
    optAutoScroll: 'Auto-scroll',
    optAutoScrollSub: 'Advance automatically when a video finishes',
    optUnmute: 'Unmute when shown',
    optUnmuteSub: 'Immediately mutes and pauses all streams when hidden',
    optFrameless: 'Frameless window',
    optFramelessSub: 'Fixed-resolution borderless player look',
    language: 'Language',
    surfaceTheme: 'Surface',
    surfDark: 'Obsidian',
    surfMidnight: 'Midnight',
    surfLight: 'Paper',
    accentColor: 'Accent color',
    multiTipTitle: 'Multi-Stream & Audio',
    multiTipBody:
      'Hover any inactive tab in the top bar and click + to open 2 or 3 platforms side-by-side. Each stream scrolls independently with its own volume/mute control.',
    reopenOnboarding: 'Open Account Setup Wizard',
    screenTitle: 'Screen',
    screenHint: 'Monitor the player opens on',
    screenName: 'Screen',
    screenMain: 'main',
    perfTitle: 'Performance',
    perfSaver: 'Saver',
    perfFull: 'Full',
    perfSaverSub: 'Loads only the platform you pick. Split view and Friends are off; this uses the least RAM.',
    perfFullSub: 'The last platform stays ready for 45 s, so switching tabs is instant.',
    optMulti: 'Several platforms at once',
    optMultiSub: 'Each extra platform uses about 300–450 MB of RAM',
    optFriends: 'Friends tab',
    optFriendsSub: 'Checks Instagram for new videos on its own and shows a red badge',
    optGamepad: 'Game controller',
    optGamepadSub: 'Press: next video · hold: previous video',
    gamepadHint: 'Pick a button your game does not use; the game receives it too.',
    gamepadAssign: 'Assign button',
    gamepadPress: 'Press a controller button…',
    gamepadNone: 'No controller button detected',
    gamepadButton: 'Button',
    makeShortcuts: 'Add Desktop and Start Menu shortcuts',
    shortcutsDone: 'Shortcuts added',
    quitApp: 'Quit completely',
    quitConfirm: 'Are you sure?',
    optAiMode: 'AI Coding Harness Mode (Optional)',
    optAiModeSub:
      'When enabled, VibeScroll pops up automatically while Claude Code / OpenCode / Codex thinks and hides when it replies.',
    optAlwaysOpen: 'Keep always open (unlocked)',
    optAlwaysOpenSub: 'Turn off to lock: opens only while your AI model works',
    optPinHarness: 'Pin to harness window',
    optPinHarnessSub: 'Auto-hide when switching to another app',
    waitBefore: 'Pop-up delay',
    testSignal: 'Test signal',
    pinnedTo: 'Pinned window',
    activeSessions: 'Active sessions',
    lastEvent: 'Last event',
    installHooks: 'Install harness hooks',
    copy: 'Copy',
    copied: 'Copied',
    ready: 'Ready',
    applied: 'Saved',
    loginOpened: 'Login window opened — connects automatically after sign-in',
    connectedToast: (name) => `${name} connected ✓`,
    hideTip: 'Show / Hide',
    moveUp: 'Move up',
    moveDown: 'Move down',
    none: 'none',
    widthSuffix: (p) => `${p}%`,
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
    statusConnected: 'Verbunden ✓',
    statusNotConnected: 'Nicht verbunden',
    openPlayer: 'Player öffnen',
    openWatch: 'Player öffnen',
    focusWatch: 'Nach vorn',
    btnHide: 'Ausblenden',
    tabPlayer: 'Player',
    tabAppearance: 'Design',
    tabAiMode: 'KI-Modus',
    modeFree: 'Frei',
    modeAi: 'KI-Modus',
    overlaySize: 'Feste Größe',
    platformsTitle: 'Plattformen & Reihenfolge',
    platformsHint: 'Tab-Reihenfolge · + für Multi-Stream',
    hotkeyTitle: 'Ausblenden-Tastenkürzel',
    hotkeySub: 'Blendet auch in Spielen sofort aus oder wieder ein',
    hotkeyPress: 'Tasten drücken…',
    hotkeyNone: 'Nicht gesetzt',
    btnClear: 'Löschen',
    defaultVolume: 'Lautstärke',
    optGameMode: 'Spielmodus (globales Mausrad)',
    optGameModeSub: 'Das Mausrad steuert Videos überall; pausierst du das Video, stoppt auch das Scrollen',
    optAlwaysOnTop: 'Immer im Vordergrund (über Spielen)',
    optAlwaysOnTopSub: 'Bleibt über Borderless-Spielen und Fenstern',
    optAutoScroll: 'Auto-Scroll',
    optAutoScrollSub: 'Nach Videoende automatisch weiterschalten',
    optUnmute: 'Beim Öffnen Ton an',
    optUnmuteSub: 'Stummt und pausiert alle Streams beim Ausblenden',
    optFrameless: 'Rahmenloses Fenster',
    optFramelessSub: 'Feste Auflösung ohne Titelleiste',
    language: 'Sprache',
    surfaceTheme: 'Oberfläche',
    surfDark: 'Dunkel',
    surfMidnight: 'Nacht',
    surfLight: 'Hell',
    accentColor: 'Akzentfarbe',
    multiTipTitle: 'Multi-Stream & Ton',
    multiTipBody:
      'Klicke beim Hovern auf + neben einer Plattform, um bis zu 3 Streams nebeneinander zu öffnen. Jeder Stream läuft unabhängig mit eigener Lautstärkeregelung.',
    reopenOnboarding: 'Konto-Assistent öffnen',
    screenTitle: 'Bildschirm',
    screenHint: 'Monitor, auf dem der Player öffnet',
    screenName: 'Bildschirm',
    screenMain: 'Haupt',
    perfTitle: 'Leistung',
    perfSaver: 'Sparen',
    perfFull: 'Voll',
    perfSaverSub: 'Lädt nur die gewählte Plattform. Mehrfachansicht und Freunde sind aus; so wird am wenigsten RAM genutzt.',
    perfFullSub: 'Die letzte Plattform bleibt 45 s bereit, der Wechsel ist sofort da.',
    optMulti: 'Mehrere Plattformen gleichzeitig',
    optMultiSub: 'Jede weitere Plattform braucht etwa 300–450 MB RAM',
    optFriends: 'Freunde-Tab',
    optFriendsSub: 'Prüft Instagram selbst auf neue Videos und zeigt ein rotes Abzeichen',
    optGamepad: 'Gamecontroller',
    optGamepadSub: 'Drücken: nächstes Video · halten: vorheriges',
    gamepadHint: 'Wähle eine Taste, die dein Spiel nicht nutzt; das Spiel empfängt sie auch.',
    gamepadAssign: 'Taste zuweisen',
    gamepadPress: 'Controllertaste drücken…',
    gamepadNone: 'Keine Controllertaste erkannt',
    gamepadButton: 'Taste',
    makeShortcuts: 'Verknüpfungen auf Desktop und im Startmenü anlegen',
    shortcutsDone: 'Verknüpfungen angelegt',
    quitApp: 'Ganz beenden',
    quitConfirm: 'Sicher?',
    optAiMode: 'KI-Coding-Harness-Modus (Optional)',
    optAiModeSub:
      'Öffnet VibeScroll automatisch während Claude Code / OpenCode / Codex arbeitet und blendet bei Antwort aus.',
    optAlwaysOpen: 'Immer offen lassen (entsperrt)',
    optAlwaysOpenSub: 'Gesperrt: öffnet nur wenn KI arbeitet',
    optPinHarness: 'An Harness-Fenster heften',
    optPinHarnessSub: 'Blendet bei App-Wechsel automatisch aus',
    waitBefore: 'Verzögerung',
    testSignal: 'Testsignal',
    pinnedTo: 'Angeheftet an',
    activeSessions: 'Aktive Sitzungen',
    lastEvent: 'Letztes Ereignis',
    installHooks: 'Hooks installieren',
    copy: 'Kopieren',
    copied: 'Kopiert',
    ready: 'Bereit',
    applied: 'Gespeichert',
    loginOpened: 'Anmeldefenster geöffnet — verbindet automatisch nach Login',
    connectedToast: (name) => `${name} verbunden ✓`,
    hideTip: 'Ein-/Ausblenden',
    moveUp: 'Nach oben',
    moveDown: 'Nach unten',
    none: 'keine',
    widthSuffix: (p) => `${p}%`,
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
    statusConnected: '接続済み ✓',
    statusNotConnected: '未接続',
    openPlayer: 'プレイヤーを開く',
    openWatch: 'プレイヤーを開く',
    focusWatch: '前面に表示',
    btnHide: '隠す',
    tabPlayer: 'プレイヤー',
    tabAppearance: '外観',
    tabAiMode: 'AIモード',
    modeFree: 'フリー',
    modeAi: 'AI連動',
    overlaySize: '固定サイズ',
    platformsTitle: 'プラットフォームと順序',
    platformsHint: '上部バー順・ホバーの + で同時視聴',
    hotkeyTitle: '表示 / 非表示ショートカット',
    hotkeySub: 'ゲームや別アプリ使用中でも瞬時に隠す・戻す',
    hotkeyPress: 'キーを押してください…',
    hotkeyNone: '未設定',
    btnClear: 'クリア',
    defaultVolume: '音量',
    optGameMode: 'ゲームモード（グローバルホイール操作）',
    optGameModeSub: 'どこでもホイールで動画を操作。動画を一時停止するとスクロールも止まります',
    optAlwaysOnTop: '常に最前面（ゲーム上にも表示）',
    optAlwaysOnTopSub: 'ボーダーレス画面やアプリの手前に固定',
    optAutoScroll: '自動スクロール',
    optAutoScrollSub: '動画が終わると自動で次へ進みます',
    optUnmute: '表示時に音声オン',
    optUnmuteSub: '非表示時は全画面を即ミュート・停止',
    optFrameless: 'フレームレス表示',
    optFramelessSub: '固定サイズの枠なしデザイン',
    language: '言語',
    surfaceTheme: 'テーマ',
    surfDark: 'ダーク',
    surfMidnight: 'ナイト',
    surfLight: 'ライト',
    accentColor: 'アクセント色',
    multiTipTitle: 'マルチ画面と音声',
    multiTipBody:
      '上部タブにマウスを乗せて + を押すと最大3プラットフォームを同時表示できます。各画面は独立して再生され、個別に音量を調整できます。',
    reopenOnboarding: 'アカウント接続ウィザードを開く',
    screenTitle: '画面',
    screenHint: 'プレーヤーを開くモニター',
    screenName: '画面',
    screenMain: 'メイン',
    perfTitle: 'パフォーマンス',
    perfSaver: '節約',
    perfFull: 'フル',
    perfSaverSub: '選んだプラットフォームだけを読み込みます。同時視聴と友達タブはオフになり、RAM使用量が最小です。',
    perfFullSub: '直前のプラットフォームを45秒保持し、すぐに切り替えられます。',
    optMulti: '複数プラットフォームの同時視聴',
    optMultiSub: '1つ追加するごとに約300〜450MBのRAMを使用',
    optFriends: '友達タブ',
    optFriendsSub: 'Instagramの新着動画を自動で確認し、赤いバッジで通知',
    optGamepad: 'ゲームコントローラー',
    optGamepadSub: '押す: 次の動画 · 長押し: 前の動画',
    gamepadHint: 'ゲームで使わないボタンを選んでください。入力はゲームにも届きます。',
    gamepadAssign: 'ボタンを割り当て',
    gamepadPress: 'コントローラーのボタンを押してください…',
    gamepadNone: 'ボタンが検出されませんでした',
    gamepadButton: 'ボタン',
    makeShortcuts: 'デスクトップとスタートメニューにショートカットを追加',
    shortcutsDone: 'ショートカットを追加しました',
    quitApp: '完全に終了',
    quitConfirm: '本当に終了しますか？',
    optAiMode: 'AIコーディング連動モード（任意）',
    optAiModeSub: 'オンにすると Claude Code / OpenCode / Codex の思考中だけ自動表示されます。',
    optAlwaysOpen: '常に表示する（ロック解除）',
    optAlwaysOpenSub: 'オフでロック：AI動作中のみ表示',
    optPinHarness: 'ハーネス画面に固定',
    optPinHarnessSub: '別アプリへ切り替えると自動非表示',
    waitBefore: '表示までの待機',
    testSignal: 'テスト信号',
    pinnedTo: '固定先',
    activeSessions: 'アクティブ',
    lastEvent: '最新イベント',
    installHooks: 'フックのインストール',
    copy: 'コピー',
    copied: 'コピー済み',
    ready: '待機中',
    applied: '保存しました',
    loginOpened: 'ログイン画面を開きました（完了すると自動接続します）',
    connectedToast: (name) => `${name} を接続しました ✓`,
    hideTip: '表示 / 非表示',
    moveUp: '上へ',
    moveDown: '下へ',
    none: 'なし',
    widthSuffix: (p) => `${p}%`,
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
  btnQuickShow: document.getElementById('btnQuickShow'),
  modeBadge: document.getElementById('modeBadge'),
  tabs: document.querySelectorAll('.tab'),
  panels: document.querySelectorAll('.panel'),
  cornerHits: document.querySelectorAll('.corner-hit'),
  overlayGhost: document.getElementById('overlayGhost'),
  cornerLabel: document.getElementById('cornerLabel'),
  scaleLabel: document.getElementById('scaleLabel'),
  btnOpenOverlay: document.getElementById('btnOpenOverlay'),
  btnOpenLabel: document.getElementById('btnOpenLabel'),
  btnHideOverlay: document.getElementById('btnHideOverlay'),
  scaleSlider: document.getElementById('scaleSlider'),
  scaleVal: document.getElementById('scaleVal'),
  platformList: document.getElementById('platformList'),
  hotkeyRecorder: document.getElementById('hotkeyRecorder'),
  btnClearHotkey: document.getElementById('btnClearHotkey'),
  volumeSlider: document.getElementById('volumeSlider'),
  gameMode: document.getElementById('gameMode'),
  alwaysOnTop: document.getElementById('alwaysOnTop'),
  autoScroll: document.getElementById('autoScroll'),
  unmuteOnShow: document.getElementById('unmuteOnShow'),
  frameless: document.getElementById('frameless'),
  screensBlock: document.getElementById('screensBlock'),
  screens: document.getElementById('screens'),
  perfBtns: document.querySelectorAll('#perfGroup .seg'),
  perfSub: document.getElementById('perfSub'),
  perfToggles: document.getElementById('perfToggles'),
  multiStream: document.getElementById('multiStream'),
  friendsEnabled: document.getElementById('friendsEnabled'),
  gamepadEnabled: document.getElementById('gamepadEnabled'),
  gamepadRow: document.getElementById('gamepadRow'),
  gamepadRecorder: document.getElementById('gamepadRecorder'),
  btnShortcuts: document.getElementById('btnShortcuts'),
  btnQuit: document.getElementById('btnQuit'),
  langSelect: document.getElementById('langSelect'),
  surfaceBtns: document.querySelectorAll('#surfaceGroup .surf-pill'),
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
  installSnippet: document.getElementById('installSnippet'),
  btnCopyInstall: document.getElementById('btnCopyInstall'),
  footerMsg: document.getElementById('footerMsg'),
  footerMeta: document.getElementById('footerMeta'),
};

let cfg = null;
let lastSnap = null;
let saveTimer = null;
let recordingHotkey = false;
let recordingGamepad = false;
let monitors = [];
let forceOnboarding = false;

function dict() {
  return I18N[cfg?.language || 'tr'] || I18N.tr;
}

function setFooter(text, kind = '') {
  if (!els.footerMsg) return;
  els.footerMsg.textContent = text;
  els.footerMsg.className = `footer-status ${kind}`.trim();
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
  updateMonitorPreview();
  renderScreens();
  renderPerformance();
  renderGamepadBox();
  renderOnboardingCards();
  renderPlatformList();
  renderHotkeyBox();
  if (lastSnap) renderStatus(lastSnap);
}

function updateMonitorPreview() {
  if (!cfg) return;
  const d = dict();
  const g = els.overlayGhost;
  const pad = 6;
  const taskbar = 10;
  g.style.width = `${Math.max(16, Math.min(34, cfg.scale_percent))}%`;
  g.style.top = cfg.corner.startsWith('top') ? `${pad}px` : 'auto';
  g.style.bottom = cfg.corner.startsWith('bottom') ? `${taskbar}px` : 'auto';
  g.style.left = cfg.corner.endsWith('left') ? `${pad}px` : 'auto';
  g.style.right = cfg.corner.endsWith('right') ? `${pad}px` : 'auto';

  els.cornerLabel.textContent = d.corners[cfg.corner] || cfg.corner;
  els.scaleLabel.textContent = d.widthSuffix(cfg.scale_percent);
}

/** Miniature of the real monitor arrangement; only shown when there is a choice to make. */
function renderScreens() {
  els.screensBlock.classList.toggle('hidden', monitors.length < 2);
  if (!cfg || monitors.length < 2) return;
  const d = dict();
  const left = Math.min(...monitors.map((m) => m.x));
  const top = Math.min(...monitors.map((m) => m.y));
  const width = Math.max(...monitors.map((m) => m.x + m.width)) - left;
  const height = Math.max(...monitors.map((m) => m.y + m.height)) - top;
  const scale = Math.min(420 / width, 92 / height);
  const chosen =
    monitors.find((m) => m.name === cfg.monitor) || monitors.find((m) => m.primary) || monitors[0];

  els.screens.style.width = `${width * scale}px`;
  els.screens.style.height = `${height * scale}px`;
  els.screens.replaceChildren(
    ...monitors.map((m, i) => {
      const number = (m.name.match(/\d+$/) || [i + 1])[0];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `screen${m === chosen ? ' active' : ''}`;
      btn.style.left = `${(m.x - left) * scale}px`;
      btn.style.top = `${(m.y - top) * scale}px`;
      btn.style.width = `${m.width * scale - 3}px`;
      btn.style.height = `${m.height * scale - 3}px`;
      btn.textContent = number;
      btn.title = `${d.screenName} ${number}${m.primary ? ` (${d.screenMain})` : ''} · ${m.width}×${m.height}`;
      btn.setAttribute('aria-label', btn.title);
      btn.setAttribute('aria-pressed', String(m === chosen));
      btn.addEventListener('click', () => {
        cfg.monitor = m.name;
        renderScreens();
        persistConfig(true);
      });
      return btn;
    })
  );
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
  list.forEach((entry, idx) => {
    const meta = PLATFORM_META[entry.id] || { name: entry.id, needsLogin: false };
    const row = document.createElement('div');
    row.className = `plat-row${!entry.connected || !entry.visible ? ' dim' : ''}`;

    const rank = document.createElement('span');
    rank.className = 'plat-rank';
    rank.textContent = `${idx + 1}.`;

    const metaDiv = document.createElement('div');
    metaDiv.className = 'plat-meta';
    const nameEl = document.createElement('span');
    nameEl.className = 'plat-name';
    nameEl.textContent = meta.name;
    const statusEl = document.createElement('span');
    statusEl.className = `plat-status${entry.connected ? ' ok' : ''}`;
    statusEl.textContent = entry.connected ? d.statusConnected : d.statusNotConnected;
    metaDiv.append(nameEl, statusEl);

    const btns = document.createElement('div');
    btns.className = 'plat-btns';

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'icon-btn';
    upBtn.textContent = '↑';
    upBtn.title = d.moveUp;
    upBtn.disabled = idx === 0;
    upBtn.addEventListener('click', () => {
      if (idx === 0) return;
      const copy = [...cfg.platforms];
      [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
      cfg.platforms = copy;
      persistConfig(true);
    });

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'icon-btn';
    downBtn.textContent = '↓';
    downBtn.title = d.moveDown;
    downBtn.disabled = idx === list.length - 1;
    downBtn.addEventListener('click', () => {
      if (idx >= cfg.platforms.length - 1) return;
      const copy = [...cfg.platforms];
      [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
      cfg.platforms = copy;
      persistConfig(true);
    });

    const visBtn = document.createElement('button');
    visBtn.type = 'button';
    visBtn.className = `icon-btn${entry.visible ? '' : ' vis-off'}`;
    visBtn.textContent = entry.visible ? '👁' : '✕';
    visBtn.title = d.hideTip;
    visBtn.disabled = !entry.connected;
    visBtn.addEventListener('click', () => {
      entry.visible = !entry.visible;
      persistConfig(true);
    });

    const connBtn = document.createElement('button');
    connBtn.type = 'button';
    connBtn.className = 'btn-mini';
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

    btns.append(upBtn, downBtn, visBtn, connBtn);
    row.append(rank, metaDiv, btns);
    els.platformList.appendChild(row);
  });
}

function renderHotkeyBox() {
  if (!cfg || !els.hotkeyRecorder) return;
  const d = dict();
  els.hotkeyRecorder.classList.toggle('recording', recordingHotkey);
  if (recordingHotkey) {
    els.hotkeyRecorder.textContent = d.hotkeyPress;
  } else {
    els.hotkeyRecorder.textContent = cfg.hotkey ? cfg.hotkey : d.hotkeyNone;
  }
}

function renderConfig() {
  if (!cfg) return;
  const showOnboarding = !cfg.onboarded || forceOnboarding;
  els.onboardingView.classList.toggle('hidden', !showOnboarding);
  els.mainView.classList.toggle('hidden', showOnboarding);

  els.scaleSlider.value = cfg.scale_percent;
  els.scaleVal.textContent = `${cfg.scale_percent}%`;

  els.debounceSlider.value = cfg.debounce_ms;
  els.debounceVal.textContent = `${(cfg.debounce_ms / 1000).toFixed(2).replace(/\.?0+$/, '')}s`;

  const volPct = Math.round((typeof cfg.volume === 'number' ? cfg.volume : 0.35) * 100);
  els.volumeSlider.value = volPct;

  els.langSelect.value = cfg.language || 'tr';
  els.onbLangSelect.value = cfg.language || 'tr';
  els.gameMode.checked = Boolean(cfg.game_mode);
  els.multiStream.checked = cfg.multi_stream !== false;
  els.friendsEnabled.checked = cfg.friends_enabled !== false;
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

  const d = dict();
  els.modeBadge.textContent = isAi ? d.modeAi : d.modeFree;
  els.modeBadge.classList.toggle('ai', isAi);

  els.installSnippet.textContent = [
    `python hooks/install-hooks.py --target claude`,
    `python hooks/install-hooks.py --target opencode`,
    `python hooks/install-hooks.py --target codex`,
    `python hooks/install-hooks.py --target antigravity`,
  ].join('\n');

  els.footerMeta.textContent = cfg.hotkey ? cfg.hotkey : `127.0.0.1:${cfg.port}`;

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

// Corner & Scale
els.cornerHits.forEach((hit) => {
  hit.addEventListener('click', () => {
    if (!cfg) return;
    cfg.corner = hit.dataset.corner;
    updateMonitorPreview();
    persistConfig(true);
  });
});

els.scaleSlider.addEventListener('input', () => {
  if (!cfg) return;
  cfg.scale_percent = Number(els.scaleSlider.value);
  els.scaleVal.textContent = `${cfg.scale_percent}%`;
  updateMonitorPreview();
  persistConfig(false);
});

els.volumeSlider.addEventListener('input', () => {
  if (!cfg) return;
  const pct = Number(els.volumeSlider.value);
  cfg.volume = pct / 100;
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
  ['friendsEnabled', 'friends_enabled'],
  ['gamepadEnabled', 'gamepad_enabled'],
  ['alwaysOnTop', 'always_on_top'],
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

  const ignore = ['Control', 'Alt', 'Shift', 'Meta', 'OS', 'Dead', 'Process'];
  if (ignore.includes(ev.key)) return null;
  if (mods.length === 0) return null;

  let keyName = ev.key;
  if (ev.code && ev.code.startsWith('Key')) keyName = ev.code.slice(3);
  else if (ev.code && ev.code.startsWith('Digit')) keyName = ev.code.slice(5);
  else if (/^F([1-9]|1[0-2])$/i.test(ev.key)) keyName = ev.key.toUpperCase();
  else if (ev.key === ' ') keyName = 'Space';
  else if (keyName.length === 1) keyName = keyName.toUpperCase();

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
    setFooter(`${dict().applied}: ${combo}`, 'ok');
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
const openPlayerHandler = async () => {
  const snap = await call('show_overlay', { focus: true });
  if (snap) renderStatus(snap);
};

els.btnOpenOverlay.addEventListener('click', openPlayerHandler);
els.btnQuickShow.addEventListener('click', openPlayerHandler);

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

els.btnCopyInstall.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(els.installSnippet.textContent);
    const d = dict();
    els.btnCopyInstall.textContent = d.copied;
    setTimeout(() => (els.btnCopyInstall.textContent = d.copy), 1100);
  } catch (_) {}
});

async function refreshStatus() {
  const snap = await call('get_status');
  if (snap) renderStatus(snap);
}

/** The player and the bubble also change settings, and monitors can be plugged in at any time. */
async function reloadConfig() {
  const [fresh, screens] = await Promise.all([call('get_config'), call('list_monitors')]);
  monitors = screens || [];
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
