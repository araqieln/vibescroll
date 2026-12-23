(() => {
  if (window.__VIBESCROLL__) return;
  if (window.top !== window.self) return;

  const init = window.__VIBESCROLL_INIT__ || {};
  const initVol = typeof init.volume === 'number' ? Math.max(0, Math.min(1, init.volume)) : 0.35;

  const HUD_I18N = {
    tr: {
      like: 'Beğen',
      save: 'Kaydet',
      repost: 'Yeniden yayınla',
      share: 'Paylaş',
      copyLink: 'Linki kopyala',
      copied: 'Kopyalandı ✓',
      sendDm: 'DM ile gönder',
      openShare: 'Paylaşım menüsü',
      speed1: 'Hız: 1x (2x için tıkla)',
      speed2: 'Hız: 2x (1x için tıkla)',
      autoOn: 'Oto-kaydırma: AÇIK',
      autoOff: 'Oto-kaydırma: KAPALI',
      lockAuto: 'Kilitli: yalnız AI çalışırken açılır (açık tutmak için tıkla)',
      lockOpen: 'Kilit açık: her zaman açık (AI moduna kilitlemek için tıkla)',
      settings: 'VibeScroll ayarları',
      hide: 'Gizle',
      mute: 'Sesi kapat / aç',
      addStream: 'Yanına ekle (çoklu izleme)',
      removeStream: 'Bu ekranı kapat',
      claimAudio: 'Sesi bu ekrana al',
      openComments: 'Yorumları aç',
      backToVideo: 'Videoya dön',
      friendsTitle: 'Arkadaşlardan gelen DM videoları',
      markWatched: 'İzledim',
      watched: 'İzlendi',
      minimize: 'Küçült (yüzen simge)',
      settingsUpdate: 'Ayarlar: yeni sürüm hazır',
      refreshFeed: 'Akışı yenile',
      quit: 'Tamamen kapat',
      quitConfirm: 'Kapatmak için tekrar bas',
    },
    en: {
      like: 'Like',
      save: 'Save / Bookmark',
      repost: 'Repost',
      share: 'Share reel',
      copyLink: 'Copy link',
      copied: 'Link copied ✓',
      sendDm: 'Send via DM',
      openShare: 'Share menu',
      speed1: 'Speed: 1x (click for 2x)',
      speed2: 'Speed: 2x (click for 1x)',
      autoOn: 'Auto-scroll: ON',
      autoOff: 'Auto-scroll: OFF',
      lockAuto: 'Locked to AI: opens only while model works (click to keep open)',
      lockOpen: 'Unlocked: stays open (click to lock to AI activity)',
      settings: 'VibeScroll settings',
      hide: 'Hide overlay',
      mute: 'Mute / Unmute',
      addStream: 'Open side-by-side',
      removeStream: 'Close this stream',
      claimAudio: 'Switch audio here',
      openComments: 'Open comments',
      backToVideo: 'Back to video',
      friendsTitle: 'Videos sent by friends via DM',
      markWatched: 'Mark watched',
      watched: 'Watched',
      minimize: 'Shrink to floating icon',
      settingsUpdate: 'Settings: new version ready',
      refreshFeed: 'Refresh feed',
      quit: 'Quit completely',
      quitConfirm: 'Click again to quit',
    },
    de: {
      like: 'Gefällt mir',
      save: 'Speichern',
      repost: 'Reposten',
      share: 'Teilen',
      copyLink: 'Link kopieren',
      copied: 'Kopiert ✓',
      sendDm: 'Per DM senden',
      openShare: 'Teilen-Menü',
      speed1: 'Tempo: 1x (für 2x klicken)',
      speed2: 'Tempo: 2x (für 1x klicken)',
      autoOn: 'Auto-Scroll: AN',
      autoOff: 'Auto-Scroll: AUS',
      lockAuto: 'Gesperrt: öffnet nur wenn KI arbeitet (klicken für dauerhaft offen)',
      lockOpen: 'Entsperrt: bleibt offen (klicken für KI-Modus)',
      settings: 'VibeScroll-Einstellungen',
      hide: 'Ausblenden',
      mute: 'Ton an / aus',
      addStream: 'Nebeneinander öffnen',
      removeStream: 'Stream schließen',
      claimAudio: 'Ton hierhin wechseln',
      openComments: 'Kommentare öffnen',
      backToVideo: 'Zurück zum Video',
      friendsTitle: 'DM-Videos von Freunden',
      markWatched: 'Gesehen',
      watched: 'Angesehen',
      minimize: 'Zum schwebenden Symbol verkleinern',
      settingsUpdate: 'Einstellungen: neue Version bereit',
      refreshFeed: 'Feed neu laden',
      quit: 'Ganz beenden',
      quitConfirm: 'Zum Beenden erneut klicken',
    },
    ja: {
      like: 'いいね',
      save: '保存',
      repost: '再投稿',
      share: '共有',
      copyLink: 'リンクをコピー',
      copied: 'コピー済み ✓',
      sendDm: 'DMで送る',
      openShare: '共有メニュー',
      speed1: '速度: 1x (クリックで2x)',
      speed2: '速度: 2x (クリックで1x)',
      autoOn: '自動スクロール: ON',
      autoOff: '自動スクロール: OFF',
      lockAuto: 'AI連動ロック中: 思考中のみ表示（クリックで常時表示）',
      lockOpen: 'ロック解除中: 常時表示（クリックでAI連動にロック）',
      settings: 'VibeScroll設定',
      hide: '隠す',
      mute: 'ミュート切替',
      addStream: '並べて同時視聴',
      removeStream: 'この画面を閉じる',
      claimAudio: '音声をこちらに切替',
      openComments: 'コメントを開く',
      backToVideo: '動画に戻る',
      friendsTitle: '友達からDMで届いた動画',
      markWatched: '視聴済みにする',
      watched: '視聴済み',
      minimize: 'アイコンに縮小',
      settingsUpdate: '設定：新しいバージョンがあります',
      refreshFeed: 'フィードを更新',
      quit: '完全に終了',
      quitConfirm: 'もう一度押すと終了',
    },
  };

  const state = {
    hidden: Boolean(init.startHidden),
    userPaused: false,
    navigating: false,
    panePlatform: typeof init.panePlatform === 'string' ? init.panePlatform : '',
    friendsMode: Boolean(init.friendsMode),
    friendsMeta: init.friendsMeta && typeof init.friendsMeta === 'object' ? init.friendsMeta : null,
    friendsUnread: typeof init.friendsUnread === 'number' ? init.friendsUnread : 0,
    freshUnread: false,
    visiblePlatforms: Array.isArray(init.visiblePlatforms)
      ? init.visiblePlatforms
      : [
          { id: 'instagram', label: 'Reels', url: 'https://www.instagram.com/reels/' },
          { id: 'tiktok', label: 'TikTok', url: 'https://www.tiktok.com/foryou' },
          { id: 'youtube', label: 'Shorts', url: 'https://www.youtube.com/shorts' },
        ],
    activePanes: Array.isArray(init.activePanes) && init.activePanes.length
      ? init.activePanes
      : [typeof init.panePlatform === 'string' && init.panePlatform ? init.panePlatform : 'instagram'],
    isAudioOwner: typeof init.isAudioOwner === 'boolean' ? init.isAudioOwner : true,
    aiMode: Boolean(init.aiMode),
    updateReady: Boolean(init.updateReady),
    saverMode: Boolean(init.saverMode),
    // Close to the limit: loading the page leaves the first pile behind
    videosSinceTrim: 5,
    multiStream: init.multiStream !== false,
    friendsEnabled: init.friendsEnabled !== false,
    autoScroll: typeof init.autoScroll === 'boolean' ? init.autoScroll : true,
    unmuteOnShow: typeof init.unmuteOnShow === 'boolean' ? init.unmuteOnShow : true,
    alwaysOpen: typeof init.alwaysOpen === 'boolean' ? init.alwaysOpen : false,
    volume: initVol,
    userMuted: initVol <= 0.001,
    lastNonZeroVolume: initVol > 0.02 ? initVol : 0.35,
    playbackRate:
      typeof init.playbackRate === 'number' && init.playbackRate >= 1.75 ? 2.0 : 1.0,
    accentHex: typeof init.accentHex === 'string' && init.accentHex ? init.accentHex : '#f472b6',
    language: typeof init.language === 'string' && HUD_I18N[init.language] ? init.language : 'tr',
    logoDataUri: typeof init.logoDataUri === 'string' ? init.logoDataUri : '',
    topPill: null,
    menuHost: null,
    splashVisible: false,
    splashShownAt: 0,
    splashFailsafeTimer: null,
    splashConfirmTimer: null,
    domObserver: null,
    domMarkTimer: null,
    windowDragBound: false,
    seeking: false,
    seekFromEvent: null,
    bootAt: Date.now(),
    lastYtPath: '',
    wheelAccum: 0,
    wheelLastAt: 0,
    lastAdvanceAt: 0,
    stageVideo: null,
    leavingVideo: null,
    activeAnims: [],
    animating: false,
    pendingDirection: 1,
    lastTime: 0,
    stallTicks: 0,
    lastRecoverAt: 0,
    switchingUntil: 0,
    dmGraceUntil: 0,
    dialogWasOpen: false,
    playTimer: null,
    volumeSaveTimer: null,
    statsCloseTimer: null,
    shareOpen: false,
    hudEls: null,
    markedPath: new Set(),
    markedAway: new Set(),
    markedDialog: new Set(),
    markedSheet: new Set(),
    markedSheetPath: new Set(),
    commentsMode: false,
    navToken: 0,
  };

  function hostKind() {
    const h = location.hostname.toLowerCase();
    if (h.includes('instagram.com')) return 'ig';
    if (h.includes('tiktok.com')) return 'tt';
    if (h.includes('youtube.com')) return 'yt';
    return 'other';
  }

  function isAuthOrGatePage() {
    const h = location.hostname.toLowerCase();
    if (
      h.includes('accounts.google.') ||
      h.includes('consent.youtube.') ||
      h.includes('consent.google.')
    ) {
      return true;
    }
    const p = location.pathname.toLowerCase();
    if (
      p.includes('/accounts/') ||
      p.includes('/login') ||
      p.includes('/challenge') ||
      p.includes('/two_factor') ||
      p.includes('/signup') ||
      p.includes('/checkpoint') ||
      p.includes('/consent')
    ) {
      return true;
    }
    if (hostKind() === 'yt') {
      const consent = document.querySelector('ytd-consent-bump-v2-lightbox');
      if (consent) {
        const r = consent.getBoundingClientRect();
        if (r.width > 120 && r.height > 100) return true;
      }
    }
    const pwd = document.querySelector('input[type="password"]');
    if (pwd && pwd.offsetParent !== null) return true;
    return false;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function domEl(tag, attrs, children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        if (k === 'text') el.textContent = String(v);
        else el.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const ch of children) {
        if (ch === undefined || ch === null) continue;
        el.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch);
      }
    }
    return el;
  }

  function svgEl(tag, attrs, children) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) el.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const ch of children) {
        if (ch) el.appendChild(ch);
      }
    }
    return el;
  }

  function appendStyle(shadow, cssText) {
    const st = document.createElement('style');
    st.textContent = cssText;
    shadow.appendChild(st);
  }

  function getDialogSelector() {
    const kind = hostKind();
    if (kind === 'yt') {
      return 'tp-yt-paper-dialog[opened], ytd-unified-share-panel-renderer, ytd-add-to-playlist-renderer, ytd-menu-popup-renderer, yt-sheet-view-model, ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]';
    }
    if (kind === 'tt') {
      return '[role="dialog"], [aria-modal="true"], [role="menu"], [data-e2e="share-group"], [class*="DivShareWrapper"], [class*="DivShareList"], [class*="SharePopup"], [class*="TUXModal"], [class*="ModalContainer"]';
    }
    return '[role="dialog"], [aria-modal="true"], [role="menu"]';
  }

  function isTikTokPermalinkPage() {
    return hostKind() === 'tt' && /\/(video|photo)\/\d+/.test(location.pathname);
  }

  function hasOpenSiteDialog() {
    if (Date.now() < state.dmGraceUntil) return true;
    if (state.commentsMode && findOpenCommentSheet()) return true;

    const modals = document.querySelectorAll(getDialogSelector());
    for (const modal of modals) {
      if (modal.getAttribute('aria-hidden') === 'true') continue;
      const cs = getComputedStyle(modal);
      if (cs.display === 'none') continue;
      const isYtExpanded =
        modal.tagName === 'YTD-ENGAGEMENT-PANEL-SECTION-LIST-RENDERER' &&
        modal.getAttribute('visibility') === 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED';
      if (isYtExpanded) return true;
      if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
      const r = modal.getBoundingClientRect();
      if (r.width > 120 && r.height > 90) return true;
    }

    if (hostKind() === 'tt' && !isTikTokPermalinkPage()) {
      const ttSidebar = document.querySelector('[class*="DivCommentSidebar"], [class*="DivCommentContainer"]');
      if (ttSidebar && ttSidebar.getAttribute('aria-hidden') !== 'true') {
        const cs = getComputedStyle(ttSidebar);
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0') {
          const r = ttSidebar.getBoundingClientRect();
          if (r.width > 120 && r.height > 120) return true;
        }
      }
    }

    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.getAttribute('contenteditable') === 'true')
    ) {
      return true;
    }

    if (state.dialogWasOpen) {
      const inputs = document.querySelectorAll(
        'input[type="text"], input[type="search"], textarea, [contenteditable="true"]'
      );
      for (const inp of inputs) {
        const r = inp.getBoundingClientRect();
        if (r.width > 80 && r.height > 18 && r.bottom > 0 && r.top < window.innerHeight) {
          return true;
        }
      }
    }
    return false;
  }

  const STAGE_CSS = `
    html.vs-boot-veil, html.vs-boot-veil body {
      background: #0b0b0e !important;
      overflow: hidden !important;
    }
    html.vs-boot-veil #vibescroll-hud-host,
    html.vs-boot-veil #vibescroll-menu-host,
    html.vs-dialog-open #vibescroll-menu-host,
    #vibescroll-menu-host[hidden] {
      display: none !important;
    }
    html.vs-stage-active, html.vs-stage-active body {
      background: #000 !important;
      overflow-x: hidden !important;
      scrollbar-width: none !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    html.vs-stage-active ::-webkit-scrollbar {
      display: none !important;
      width: 0 !important;
      height: 0 !important;
    }
    html.vs-stage-active [data-vs-path="1"] {
      transform: none !important;
      translate: none !important;
      scale: none !important;
      rotate: none !important;
      will-change: auto !important;
      container-type: normal !important;
      filter: none !important;
      backdrop-filter: none !important;
      perspective: none !important;
      contain: none !important;
      isolation: auto !important;
      clip-path: none !important;
      mask: none !important;
      z-index: auto !important;
    }
    html.vs-stage-active [data-vs-away="1"],
    html.vs-stage-active video:not(.vs-stage-video) {
      visibility: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
    video.vs-stage-video:not(.vs-stage-animating) {
      transform: translate3d(0, 0, 0) !important;
      translate: none !important;
      scale: none !important;
    }
    video.vs-stage-video {
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      max-width: 100vw !important;
      max-height: 100vh !important;
      min-width: 100vw !important;
      min-height: 100vh !important;
      margin: 0 !important;
      padding: 0 !important;
      border-radius: 0 !important;
      object-fit: cover !important;
      background: #000 !important;
      z-index: 2147483630 !important;
      visibility: visible !important;
      opacity: 1 !important;
      pointer-events: auto !important;
      cursor: pointer !important;
      will-change: transform;
      backface-visibility: hidden !important;
    }
    video.vs-stage-top {
      z-index: 2147483632 !important;
    }
    video.vs-stage-leaving {
      pointer-events: none !important;
    }
    html.vs-dialog-open video.vs-stage-video {
      z-index: 1 !important;
      pointer-events: none !important;
    }
    html.vs-dialog-open [data-vs-dialog-host="1"] {
      visibility: visible !important;
      opacity: 1 !important;
      pointer-events: auto !important;
      z-index: 2147483642 !important;
    }
    html.vs-comment-open video.vs-stage-video {
      z-index: 1 !important;
      filter: brightness(0.65) !important;
      pointer-events: auto !important;
      transition: filter 0.16s ease !important;
    }
    html.vs-comment-open [data-vs-sheet-path="1"] {
      transform: none !important;
      translate: none !important;
      filter: none !important;
      contain: none !important;
      will-change: auto !important;
      z-index: auto !important;
      isolation: auto !important;
      clip-path: none !important;
      overflow: visible !important;
      visibility: visible !important;
      opacity: 1 !important;
    }
    html.vs-comment-open [data-vs-comment-sheet="1"] {
      position: fixed !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      top: 18vh !important;
      width: 100vw !important;
      max-width: 100vw !important;
      min-width: 0 !important;
      height: 82vh !important;
      max-height: 82vh !important;
      margin: 0 !important;
      padding: 0 !important;
      border-radius: 16px 16px 0 0 !important;
      background: #121216 !important;
      border-top: 1px solid rgba(255, 255, 255, 0.14) !important;
      box-shadow: 0 -14px 36px rgba(0, 0, 0, 0.78) !important;
      overflow-y: auto !important;
      overflow-x: hidden !important;
      box-sizing: border-box !important;
      z-index: 2147483645 !important;
      visibility: visible !important;
      opacity: 0 !important;
      transform: translate3d(0, 28px, 0) !important;
      transition: opacity 0.16s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1) !important;
      pointer-events: auto !important;
    }
    html.vs-comment-open [data-vs-comment-sheet="1"][data-vs-sheet-visible="1"] {
      opacity: 1 !important;
      transform: translate3d(0, 0, 0) !important;
    }
    /* TikTok: force inner narrow sidebar/main wrappers to fill 100% width with zero right gap */
    html.vs-comment-open [data-vs-comment-sheet="1"] > div,
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivCommentSidebar"],
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivCommentMain"],
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivCommentContainer"],
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivCommentListContainer"],
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivCommentContentContainer"],
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivBottomCommentContainer"] {
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      left: 0 !important;
      right: 0 !important;
      margin-left: 0 !important;
      margin-right: 0 !important;
      box-sizing: border-box !important;
    }
    /* Instagram: remove modal outer offset/400px card overflow so hearts never clip */
    html.vs-comment-open [role="dialog"][data-vs-comment-sheet="1"] {
      display: flex !important;
      flex-direction: column !important;
      align-items: stretch !important;
      justify-content: flex-start !important;
    }
    html.vs-comment-open [role="dialog"][data-vs-comment-sheet="1"] > div,
    html.vs-comment-open [role="dialog"][data-vs-comment-sheet="1"] > div > div,
    html.vs-comment-open [role="dialog"][data-vs-comment-sheet="1"] > div > div > div {
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      margin-left: 0 !important;
      margin-right: 0 !important;
      left: 0 !important;
      right: 0 !important;
      transform: none !important;
      border-radius: 0 !important;
      box-sizing: border-box !important;
    }
    /* Instagram & TikTok: every box between the panel and its scrolling list grows with the panel */
    html.vs-comment-open [data-vs-comment-sheet="1"][data-vs-fill="box"] {
      overflow: hidden !important;
    }
    html.vs-comment-open [data-vs-fill="box"] {
      display: flex !important;
      flex-direction: column !important;
      align-items: stretch !important;
      justify-content: flex-start !important;
    }
    html.vs-comment-open [data-vs-fill="box"] > * {
      flex-shrink: 0 !important;
    }
    html.vs-comment-open [data-vs-comment-sheet="1"] [data-vs-fill] {
      position: relative !important;
      inset: auto !important;
      flex: 1 1 0 !important;
      width: 100% !important;
      min-width: 0 !important;
      max-width: none !important;
      height: auto !important;
      min-height: 0 !important;
      max-height: none !important;
      margin: 0 !important;
      transform: none !important;
      border-radius: 0 !important;
      box-sizing: border-box !important;
    }
    html.vs-comment-open [data-vs-comment-sheet="1"] [data-vs-fill="scroll"] {
      overflow-y: auto !important;
      overflow-x: hidden !important;
    }
    /* YouTube Shorts: fit engagement panel cleanly inside 100vw with zero left/right clipping */
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] {
      padding: 8px 12px 12px 12px !important;
      display: flex !important;
      flex-direction: column !important;
    }
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] #header,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] #body,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] #content,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] #contents,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-engagement-panel-title-header-renderer,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-section-list-renderer,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-comments,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-item-section-renderer,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-comment-thread-renderer,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-comment-view-model {
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      margin-left: 0 !important;
      margin-right: 0 !important;
      padding-left: 0 !important;
      padding-right: 0 !important;
      left: 0 !important;
      transform: none !important;
      box-sizing: border-box !important;
    }
    #vibescroll-loader {
      position: fixed !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      height: 2px !important;
      z-index: 2147483646 !important;
      pointer-events: none !important;
      opacity: 0;
      transition: opacity 0.16s ease;
      background: linear-gradient(90deg, transparent 0%, var(--vs-accent, #f472b6) 50%, transparent 100%);
      background-size: 55% 100%;
      background-repeat: no-repeat;
    }
    #vibescroll-loader.active {
      opacity: 0.95;
      animation: vs-load-sweep 0.95s ease-in-out infinite;
    }
    @keyframes vs-load-sweep {
      0% { background-position: -60% 0; }
      100% { background-position: 160% 0; }
    }
  `;

  function ensureStageStyle() {
    const target = document.head || document.documentElement;
    if (target && !document.getElementById('vibescroll-stage-style')) {
      const style = document.createElement('style');
      style.id = 'vibescroll-stage-style';
      style.textContent = STAGE_CSS;
      target.appendChild(style);
    }
    if (document.body && !document.getElementById('vibescroll-loader')) {
      const bar = document.createElement('div');
      bar.id = 'vibescroll-loader';
      document.body.appendChild(bar);
    }
  }

  function ensureSplashCurtain() {
    const root = document.documentElement;
    if (!root) return null;
    let host = document.getElementById('vibescroll-splash-host');
    if (host) {
      if (!host.isConnected) root.appendChild(host);
      return host;
    }

    host = document.createElement('div');
    host.id = 'vibescroll-splash-host';
    host.style.position = 'fixed';
    host.style.inset = '0';
    host.style.zIndex = '2147483645';
    host.style.pointerEvents = 'auto';
    host.style.opacity = '1';

    const shadow = host.attachShadow({ mode: 'open' });
    appendStyle(
      shadow,
      `
        .veil {
          position: fixed;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 18px;
          background: rgba(11, 11, 14, 0.98);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          user-select: none;
          transition: opacity 0.24s ease;
        }
        .veil.leaving {
          opacity: 0;
          pointer-events: none;
        }
        .logo {
          width: 84px;
          height: 84px;
          object-fit: contain;
          display: block;
          filter: drop-shadow(0 6px 16px rgba(0, 0, 0, 0.42));
        }
        .beads {
          display: flex;
          align-items: center;
          gap: 7px;
        }
        .bead {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.18);
          animation: vs-bead 1.25s ease-in-out infinite;
        }
        .bead:nth-child(1) { animation-delay: 0.00s; }
        .bead:nth-child(2) { animation-delay: 0.16s; }
        .bead:nth-child(3) { animation-delay: 0.32s; }
        .bead:nth-child(4) { animation-delay: 0.48s; }
        .bead:nth-child(5) { animation-delay: 0.64s; }
        @keyframes vs-bead {
          0%, 100% {
            background: rgba(255, 255, 255, 0.18);
            transform: scale(0.92);
          }
          35%, 55% {
            background: rgba(255, 255, 255, 0.95);
            transform: scale(1.16);
          }
        }
      `
    );

    const veilChildren = [];
    if (state.logoDataUri) {
      veilChildren.push(domEl('img', { class: 'logo', src: state.logoDataUri, alt: '' }));
    }
    veilChildren.push(
      domEl('div', { class: 'beads', 'aria-label': 'Loading' }, [
        domEl('span', { class: 'bead' }),
        domEl('span', { class: 'bead' }),
        domEl('span', { class: 'bead' }),
        domEl('span', { class: 'bead' }),
        domEl('span', { class: 'bead' }),
      ])
    );
    shadow.appendChild(domEl('div', { class: 'veil', id: 'veil' }, veilChildren));

    root.appendChild(host);
    return host;
  }

  function mountSplashIfNeeded() {
    if (!state.splashVisible) return;
    if (!document.documentElement) return;
    ensureStageStyle();
    document.documentElement.classList.add('vs-boot-veil');
    const host = ensureSplashCurtain();
    if (!host) return;
    host.style.display = 'block';
    host.style.opacity = '1';
    host.style.pointerEvents = 'auto';
    const veil = host.shadowRoot?.getElementById('veil');
    if (veil) veil.classList.remove('leaving');
  }

  function showSplash() {
    clearTimeout(state.splashFailsafeTimer);
    clearTimeout(state.splashConfirmTimer);
    state.splashConfirmTimer = null;
    state.splashVisible = true;
    state.splashShownAt = Date.now();
    mountSplashIfNeeded();
    // Safety valve: never trap the user behind the splash if a site shows captcha or fails to load
    state.splashFailsafeTimer = setTimeout(() => {
      dismissSplash(true);
    }, 12000);
  }

  function isVideoTrulyPlaying(v) {
    return Boolean(
      v &&
        v.isConnected &&
        v.videoWidth > 0 &&
        v.videoHeight > 0 &&
        v.readyState >= 2 &&
        !v.paused &&
        (v.currentTime || 0) > 0.08
    );
  }

  function tryDismissSplashIfReady() {
    if (!state.splashVisible) return;
    if (isAuthOrGatePage()) {
      dismissSplash(true);
      return;
    }
    const v = state.stageVideo;
    if (!document.documentElement?.classList.contains('vs-stage-active')) return;
    if (!isVideoTrulyPlaying(v)) return;

    // Re-lock stage and hide any late-mounted React chrome before lifting the veil
    markPathForVideos([v]);
    lockVideoOrigin(v);

    if (state.splashConfirmTimer) return;
    state.splashConfirmTimer = setTimeout(() => {
      state.splashConfirmTimer = null;
      if (!state.splashVisible) return;
      const cur = state.stageVideo;
      if (!cur || !isVideoTrulyPlaying(cur)) return;
      markPathForVideos([cur]);
      lockVideoOrigin(cur);
      dismissSplash(false);
    }, 180);
  }

  function dismissSplash(immediate) {
    if (!state.splashVisible) return;
    clearTimeout(state.splashFailsafeTimer);
    clearTimeout(state.splashConfirmTimer);
    state.splashConfirmTimer = null;

    if (!immediate && state.stageVideo && state.stageVideo.isConnected) {
      markPathForVideos([state.stageVideo]);
      lockVideoOrigin(state.stageVideo);
    }

    state.splashVisible = false;
    if (document.documentElement) {
      document.documentElement.classList.remove('vs-boot-veil');
    }
    const host = document.getElementById('vibescroll-splash-host');
    if (!host) return;
    host.style.pointerEvents = 'none';
    const veil = host.shadowRoot?.getElementById('veil');
    if (veil) veil.classList.add('leaving');
    setTimeout(() => {
      if (!state.splashVisible && host.isConnected) {
        host.style.display = 'none';
      }
    }, 260);
  }

  function ensureDomObserver() {
    if (state.domObserver || !document.body) return;
    state.domObserver = new MutationObserver(() => {
      if (state.hidden || state.navigating) return;
      if (!state.stageVideo || !state.stageVideo.isConnected) return;
      if (!document.documentElement?.classList.contains('vs-stage-active')) return;
      if (state.animating || hasOpenSiteDialog()) return;
      if (state.domMarkTimer) return;
      state.domMarkTimer = setTimeout(() => {
        state.domMarkTimer = null;
        if (!state.hidden && !state.navigating && state.stageVideo && state.stageVideo.isConnected && !state.animating && !hasOpenSiteDialog()) {
          markPathForVideos([state.stageVideo]);
        }
      }, 120);
    });
    // Observe direct children of body only (avoid deep subtree mutation storms on rapid feed scrolling)
    state.domObserver.observe(document.body, { childList: true, subtree: false });
  }

  function setLoadingIndicator(active) {
    const bar = document.getElementById('vibescroll-loader');
    if (bar) {
      bar.classList.toggle('active', Boolean(active));
    }
  }

  function applyDiff(prevSet, nextSet, attrName) {
    for (const el of prevSet) {
      if (!nextSet.has(el) && el.isConnected) {
        el.removeAttribute(attrName);
      }
    }
    for (const el of nextSet) {
      if (!prevSet.has(el) && el.isConnected) {
        el.setAttribute(attrName, '1');
      }
    }
    return nextSet;
  }

  function clearPathMarks() {
    state.markedPath = applyDiff(state.markedPath, new Set(), 'data-vs-path');
    state.markedAway = applyDiff(state.markedAway, new Set(), 'data-vs-away');
    state.markedDialog = applyDiff(state.markedDialog, new Set(), 'data-vs-dialog-host');
  }

  function cancelActiveAnims() {
    for (const anim of state.activeAnims) {
      try {
        anim.cancel();
      } catch (_) {}
    }
    state.activeAnims = [];
    state.animating = false;
  }

  function lockVideoOrigin(v) {
    if (!v) return;
    // Override TikTok xgplayer inline left:50%/top:50%/translate(-50%,-50%) so GPU slide never shifts right
    v.style.setProperty('left', '0px', 'important');
    v.style.setProperty('top', '0px', 'important');
    v.style.setProperty('transform', 'translate3d(0, 0, 0)', 'important');
  }

  function stripVideoClasses(v) {
    if (!v) return;
    v.classList.remove('vs-stage-video', 'vs-stage-top', 'vs-stage-leaving', 'vs-stage-animating');
    v.style.removeProperty('left');
    v.style.removeProperty('top');
    v.style.removeProperty('transform');
  }

  function clearStage() {
    clearTimeout(state.playTimer);
    cancelActiveAnims();
    stripVideoClasses(state.stageVideo);
    stripVideoClasses(state.leavingVideo);
    state.stageVideo = null;
    state.leavingVideo = null;
    setLoadingIndicator(false);
    clearPathMarks();
    if (document.documentElement) {
      document.documentElement.classList.remove('vs-stage-active', 'vs-dialog-open');
    }
  }

  function hasRenderableVideo(v) {
    return v && v.isConnected && (v.videoWidth > 0 || v.readyState >= 2);
  }

  // Keep Instagram/TikTok's IntersectionObserver locked onto the exact staged video
  // by centering its non-fixed parent reel card in the underlying feed viewport.
  function syncSiteViewportToVideo(video) {
    if (!video || !video.isConnected || hostKind() === 'yt') return;
    let anchor = video.parentElement;
    for (let i = 0; i < 8 && anchor && anchor !== document.body; i++) {
      const cs = getComputedStyle(anchor);
      const r = anchor.getBoundingClientRect();
      if (cs.position !== 'fixed' && r.height >= 200) {
        try {
          anchor.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        } catch (_) {
          try {
            anchor.scrollIntoView(true);
          } catch (_) {}
        }
        // Prevent TikTok horizontal offset from shifting the viewport left/right
        if (document.documentElement) document.documentElement.scrollLeft = 0;
        if (document.body) document.body.scrollLeft = 0;
        return;
      }
      anchor = anchor.parentElement;
    }
  }

  function markPathForVideos(activeVideos) {
    const keepNodes = new Set();
    const hudHost = document.getElementById('vibescroll-hud-host');
    const topHost = document.getElementById('vibescroll-top-host');
    const splashHost = document.getElementById('vibescroll-splash-host');
    const friendsBadge = document.getElementById('vibescroll-friends-badge');
    const backHost = document.getElementById('vibescroll-back-host');
    const playFx = document.getElementById('vibescroll-play-fx');
    const loader = document.getElementById('vibescroll-loader');
    if (hudHost) keepNodes.add(hudHost);
    if (topHost) keepNodes.add(topHost);
    if (state.menuHost) keepNodes.add(state.menuHost);
    if (splashHost) keepNodes.add(splashHost);
    if (friendsBadge) keepNodes.add(friendsBadge);
    if (backHost) keepNodes.add(backHost);
    if (playFx) keepNodes.add(playFx);
    if (loader) keepNodes.add(loader);

    for (const v of activeVideos) {
      if (!v || !v.isConnected) continue;
      let cur = v;
      while (cur && cur !== document.documentElement) {
        keepNodes.add(cur);
        cur = cur.parentElement;
      }
    }

    const nextPath = new Set();
    const nextAway = new Set();
    const nextDialog = new Set();
    const openDialogs = Array.from(document.querySelectorAll(getDialogSelector()));

    for (const node of keepNodes) {
      if (
        node === document.body ||
        node === document.documentElement ||
        node === hudHost ||
        node === topHost ||
        node === splashHost ||
        node === friendsBadge ||
        node === backHost ||
        node === playFx ||
        node === loader
      ) {
        continue;
      }
      const parent = node.parentElement;
      if (!parent || parent === document.documentElement) continue;
      nextPath.add(parent);
      for (const ch of parent.children) {
        if (keepNodes.has(ch)) continue;
        if (ch.tagName === 'SCRIPT' || ch.tagName === 'STYLE' || ch.tagName === 'LINK') continue;
        if (openDialogs.length && openDialogs.some((d) => ch === d || ch.contains(d))) {
          nextDialog.add(ch);
          continue;
        }
        nextAway.add(ch);
      }
    }

    state.markedPath = applyDiff(state.markedPath, nextPath, 'data-vs-path');
    state.markedAway = applyDiff(state.markedAway, nextAway, 'data-vs-away');
    state.markedDialog = applyDiff(state.markedDialog, nextDialog, 'data-vs-dialog-host');
  }

  function preloadNeighborVideos(current) {
    const videos = Array.from(document.querySelectorAll('video'));
    const idx = videos.indexOf(current);
    if (idx < 0) return;
    // Preload only the immediate next video so we don't starve current MSE bandwidth
    const nv = videos[idx + 1];
    if (nv && nv.isConnected && nv.preload !== 'auto') {
      try {
        nv.preload = 'auto';
      } catch (_) {}
    }
  }

  function pickBestVideo() {
    if (hostKind() === 'yt') {
      const ytActive =
        document.querySelector('ytd-reel-video-renderer[is-active] video.html5-main-video') ||
        document.querySelector('#shorts-player video.html5-main-video') ||
        document.querySelector('ytd-shorts video');
      if (ytActive && hasRenderableVideo(ytActive)) {
        return ytActive;
      }
    }

    const videos = Array.from(document.querySelectorAll('video')).filter(
      (v) => v.isConnected
    );
    if (!videos.length) return null;

    if (state.animating && state.stageVideo && state.stageVideo.isConnected) {
      return state.stageVideo;
    }

    const playing = videos.filter((v) => !v.paused && !v.ended && hasRenderableVideo(v));
    if (playing.length === 1) return playing[0];
    if (playing.length > 1) {
      const unmuted = playing.find((v) => !v.muted);
      return unmuted || playing[playing.length - 1];
    }

    if (
      state.stageVideo &&
      hasRenderableVideo(state.stageVideo) &&
      Date.now() > state.switchingUntil
    ) {
      return state.stageVideo;
    }

    const cy = window.innerHeight / 2;
    let best = null;
    let bestDist = Infinity;
    for (const v of videos) {
      if (!hasRenderableVideo(v)) continue;
      const r = v.getBoundingClientRect();
      if (r.width < 60 || r.height < 60) continue;
      const dist = Math.abs(r.top + r.height / 2 - cy);
      if (dist < bestDist) {
        bestDist = dist;
        best = v;
      }
    }
    return best || videos.find(hasRenderableVideo) || null;
  }

  function desiredMuted() {
    return state.hidden || state.userMuted || state.volume <= 0.001 || !state.unmuteOnShow;
  }

  // Perceptual loudness curve: linear HTML5 volume sounds way too loud at 30-70%
  function perceptualVolume(sliderLevel) {
    const x = Math.max(0, Math.min(1, Number(sliderLevel) || 0));
    return x <= 0.001 ? 0 : Math.pow(x, 1.9);
  }

  function applyMediaPrefs(v) {
    if (!v || state.hidden) return;
    try {
      const wantMuted = desiredMuted();
      const targetVol = perceptualVolume(state.volume);
      if (Math.abs(v.volume - targetVol) > 0.01) {
        v.volume = targetVol;
      }
      if (v.muted !== wantMuted) {
        v.muted = wantMuted;
      }
      if (Math.abs(v.playbackRate - state.playbackRate) > 0.05) {
        v.playbackRate = state.playbackRate;
      }
    } catch (_) {}
  }

  function safePlayVideo(v) {
    if (!v || state.hidden || state.userPaused) return;
    applyMediaPrefs(v);
    try {
      const p = v.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          if (err && err.name === 'NotAllowedError') {
            try {
              v.muted = true;
              v.play().catch(() => {});
            } catch (_) {}
          }
        });
      }
    } catch (_) {}
  }

  // Activate playback + sync site IntersectionObserver (immediate on single swipe, debounced on rapid flicking)
  function scheduleVideoActivation(video, deferPlay) {
    clearTimeout(state.playTimer);
    const run = () => {
      if (state.stageVideo !== video || !video.isConnected || state.hidden) return;
      syncSiteViewportToVideo(video);
      if (video.readyState < 3) {
        setLoadingIndicator(true);
      }
      safePlayVideo(video);
      preloadNeighborVideos(video);
    };

    if (deferPlay) {
      state.playTimer = setTimeout(run, 120);
    } else {
      run();
    }
  }

  function ensureDialogBackButton() {
    if (!document.body) return null;
    let host = document.getElementById('vibescroll-back-host');
    if (host) return host;
    host = document.createElement('div');
    host.id = 'vibescroll-back-host';
    host.style.position = 'fixed';
    host.style.top = '12px';
    host.style.right = '12px';
    host.style.zIndex = '2147483647';
    host.style.display = 'none';

    const shadow = host.attachShadow({ mode: 'open' });
    appendStyle(
      shadow,
      `
        button {
          all: unset;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          background: rgba(14, 14, 18, 0.88);
          border: 1px solid rgba(255, 255, 255, 0.18);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          box-shadow: 0 6px 20px rgba(0, 0, 0, 0.55);
          color: #f4f4f5;
          font-family: "Segoe UI", system-ui, sans-serif;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.14s ease, transform 0.08s ease;
        }
        button:hover {
          background: var(--vs-accent, #f472b6);
          border-color: transparent;
          color: #fff;
        }
        button:active {
          transform: scale(0.95);
        }
      `
    );
    const btn = domEl('button', { id: 'backBtn', type: 'button', text: `✕ ${tHud('backToVideo')}` });
    btn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      closeOpenSiteDialogs();
    });
    shadow.appendChild(btn);
    document.body.appendChild(host);
    return host;
  }

  function clearCommentSheetMarks() {
    if (state.markedSheet.size) clearSheetFill();
    for (const el of state.markedSheet) {
      if (el.isConnected) el.removeAttribute('data-vs-sheet-visible');
    }
    state.markedSheet = applyDiff(state.markedSheet, new Set(), 'data-vs-comment-sheet');
    state.markedSheetPath = applyDiff(state.markedSheetPath, new Set(), 'data-vs-sheet-path');
    document.documentElement?.classList.remove('vs-comment-open');
    if (state.stageVideo && state.stageVideo.isConnected) {
      markPathForVideos([state.stageVideo]);
    }
  }

  /** Marks the boxes from the sheet down to its scrolling comment list, whatever the site calls them. */
  function fillCommentSheet(sheet) {
    if (hostKind() === 'yt') return;
    if (sheet.querySelector('[data-vs-fill="scroll"]')) return;
    let list = null;
    for (const el of sheet.querySelectorAll('div, ul, section')) {
      if (el.clientHeight < 120 || el.clientHeight <= (list?.clientHeight || 0)) continue;
      if (/auto|scroll/.test(getComputedStyle(el).overflowY)) list = el;
    }
    clearSheetFill();
    if (!list) return;
    list.setAttribute('data-vs-fill', 'scroll');
    for (let el = list.parentElement; el; el = el.parentElement) {
      el.setAttribute('data-vs-fill', 'box');
      if (el === sheet) break;
    }
  }

  function clearSheetFill() {
    document.querySelectorAll('[data-vs-fill]').forEach((el) => el.removeAttribute('data-vs-fill'));
  }

  function applyCommentSheetNow(sheet) {
    if (!sheet || !document.documentElement) return false;
    document.documentElement.classList.add('vs-comment-open');
    // Unmask the sheet itself and any descendants that were hidden by data-vs-away
    sheet.removeAttribute('data-vs-away');
    state.markedAway.delete(sheet);
    sheet.querySelectorAll('[data-vs-away]').forEach((child) => {
      child.removeAttribute('data-vs-away');
      state.markedAway.delete(child);
    });
    const nextSheet = new Set([sheet]);
    const nextPath = new Set();
    let cur = sheet.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      cur.removeAttribute('data-vs-away');
      state.markedAway.delete(cur);
      nextPath.add(cur);
      cur = cur.parentElement;
    }
    state.markedSheet = applyDiff(state.markedSheet, nextSheet, 'data-vs-comment-sheet');
    state.markedSheetPath = applyDiff(state.markedSheetPath, nextPath, 'data-vs-sheet-path');
    fillCommentSheet(sheet);
    requestAnimationFrame(() => {
      if (state.commentsMode && sheet.isConnected) {
        sheet.setAttribute('data-vs-sheet-visible', '1');
      }
    });
    return true;
  }

  function closeOpenSiteDialogs() {
    state.dmGraceUntil = 0;
    const activeSheet = Array.from(state.markedSheet)[0];
    if (activeSheet && activeSheet.isConnected) {
      activeSheet.removeAttribute('data-vs-sheet-visible');
    }
    const doNativeClose = () => {
      const kind = hostKind();
      // On TikTok single-video permalinks (Friends tab), comments are inline in DOM—do not click browse-close (which navigates away)
      if (!(kind === 'tt' && isTikTokPermalinkPage() && state.commentsMode)) {
        const closeSelectors =
          kind === 'yt'
            ? [
                'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"] #visibility-button button',
                'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"] button[aria-label*="Close" i]',
                'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"] button[aria-label*="Kapat" i]',
              ]
            : kind === 'tt'
              ? [
                  '[data-e2e="browse-close"]',
                  '[class*="DivComment"] button[aria-label*="Close" i]',
                  '[class*="DivComment"] button[aria-label*="Kapat" i]',
                  '[class*="CloseIcon"]',
                  '[data-e2e="comment-icon"]',
                ]
              : [
                  '[role="dialog"] button[aria-label*="Close" i]',
                  '[role="dialog"] button[aria-label*="Kapat" i]',
                  '[role="dialog"] svg[aria-label*="Close" i]',
                  '[role="dialog"] svg[aria-label*="Kapat" i]',
                ];

        let closed = false;
        for (const sel of closeSelectors) {
          const el = document.querySelector(sel);
          if (!el) continue;
          const target = el.closest('button, [role="button"]') || el;
          const r = target.getBoundingClientRect();
          if (r.width > 4 && r.height > 4) {
            if (kind === 'tt') clickTikTokTarget(target);
            else if (kind === 'yt') {
              const prevPe = target.style.pointerEvents;
              target.style.pointerEvents = 'auto';
              try { target.click(); } catch (_) {}
              target.style.pointerEvents = prevPe;
            } else clickNativeSafely(target);
            closed = true;
            break;
          }
        }
        if (!closed) {
          try {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
          } catch (_) {}
        }
      }
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        try {
          document.activeElement.blur();
        } catch (_) {}
      }
      state.commentsMode = false;
      clearCommentSheetMarks();
      setTimeout(syncDialogVisibility, 60);
      setTimeout(syncDialogVisibility, 220);
    };

    if (activeSheet) {
      // Slide sheet out smoothly before triggering native close so the site's clipped exit animation never flashes
      setTimeout(doNativeClose, 150);
    } else {
      doNativeClose();
    }
  }

  function findOpenCommentSheet() {
    const kind = hostKind();
    const selectors =
      kind === 'yt'
        ? [
            'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-comments-section"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]',
            'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]',
          ]
        : kind === 'tt'
          ? [
              '[class*="DivCommentSidebar"]',
              '[class*="DivCommentMain"]',
              '[class*="DivCommentContainer"]',
              '[class*="DivCommentListContainer"]',
              '[data-e2e="comment-list"]',
            ]
          : ['[role="dialog"]'];

    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const el of nodes) {
        if (el.getAttribute('aria-hidden') === 'true') continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none') continue;
        // YouTube Shorts expanded panel may have 0 width while masked/collapsed in narrow viewport until promoted
        if (kind === 'yt') {
          return el;
        }
        const maskedByUs = Boolean(el.closest('[data-vs-away="1"]'));
        if (!state.commentsMode && !maskedByUs && (cs.visibility === 'hidden' || cs.opacity === '0')) continue;
        if (!state.commentsMode && maskedByUs) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 80 && r.height > 80) {
          return el;
        }
      }
    }
    return null;
  }

  function syncDialogVisibility() {
    if (!document.documentElement) return;
    const dialogOpen = hasOpenSiteDialog();
    const backHost = ensureDialogBackButton();
    if (backHost) {
      // Comments close with their own ✕ or a click on the video above them
      backHost.style.display = dialogOpen && !state.commentsMode ? 'block' : 'none';
      const b = backHost.shadowRoot?.getElementById('backBtn');
      if (b) b.textContent = `✕ ${tHud('backToVideo')}`;
    }
    if (!dialogOpen) {
      state.commentsMode = false;
      clearCommentSheetMarks();
    }
    if (dialogOpen === state.dialogWasOpen && !dialogOpen) {
      return;
    }
    state.dialogWasOpen = dialogOpen;
    document.documentElement.classList.toggle('vs-dialog-open', dialogOpen);

    const hudHost = document.getElementById('vibescroll-hud-host');
    if (hudHost) {
      hudHost.style.display = dialogOpen ? 'none' : 'block';
    }
    const topHost = document.getElementById('vibescroll-top-host');
    if (topHost) {
      topHost.style.display = dialogOpen ? 'none' : 'block';
    }
    const friendsBadge = document.getElementById('vibescroll-friends-badge');
    if (friendsBadge && state.friendsMode) {
      friendsBadge.style.display = dialogOpen ? 'none' : 'block';
    }

    if (dialogOpen) {
      document.querySelectorAll(getDialogSelector()).forEach((d) => {
        let cur = d;
        while (cur && cur !== document.body) {
          cur.removeAttribute('data-vs-away');
          state.markedAway.delete(cur);
          if (cur.parentElement === document.body) {
            cur.setAttribute('data-vs-dialog-host', '1');
            state.markedDialog.add(cur);
          }
          cur = cur.parentElement;
        }
      });

      const sheet = state.commentsMode ? findOpenCommentSheet() : null;
      if (sheet) {
        applyCommentSheetNow(sheet);
      } else if (!state.commentsMode) {
        clearCommentSheetMarks();
      }
    }
  }

  function finishTransition(prevVideo, nextVideo) {
    state.activeAnims = [];
    state.animating = false;
    if (prevVideo && prevVideo !== state.stageVideo) {
      stripVideoClasses(prevVideo);
      try {
        prevVideo.pause();
        prevVideo.preload = 'none';
      } catch (_) {}
    }
    if (nextVideo && nextVideo === state.stageVideo) {
      nextVideo.classList.remove('vs-stage-top', 'vs-stage-animating');
      lockVideoOrigin(nextVideo);
      applyMediaPrefs(nextVideo);
      markPathForVideos([nextVideo]);
    }
    state.leavingVideo = null;
    syncHudIcons();
    setTimeout(() => {
      syncInstagramActionStates();
      syncTikTokActionStates();
      syncYtLikeState();
    }, 150);
  }

  function transitionToVideo(nextVideo, direction, animate, rapidSwipe) {
    if (!nextVideo || !nextVideo.isConnected || isAuthOrGatePage()) {
      clearStage();
      return;
    }
    ensureStageStyle();

    const prevVideo = state.stageVideo;
    if (prevVideo === nextVideo && document.documentElement.classList.contains('vs-stage-active')) {
      applyMediaPrefs(nextVideo);
      return;
    }

    if (state.animating) {
      const staleLeaving = state.leavingVideo;
      cancelActiveAnims();
      if (staleLeaving && staleLeaving !== nextVideo && staleLeaving !== prevVideo) {
        stripVideoClasses(staleLeaving);
        try {
          staleLeaving.pause();
        } catch (_) {}
      }
      state.leavingVideo = null;
    }

    state.stageVideo = nextVideo;
    state.userPaused = false;
    state.lastTime = nextVideo.currentTime || 0;
    state.stallTicks = 0;
    if (state.hudEls) {
      state.hudEls.likeBtn.classList.remove('liked');
      state.hudEls.saveBtn.classList.remove('saved');
      state.hudEls.repostBtn?.classList.remove('reposted');
    }
    setShareOpen(false);

    const canAnimate =
      animate &&
      prevVideo &&
      prevVideo !== nextVideo &&
      prevVideo.isConnected &&
      typeof nextVideo.animate === 'function';

    if (!canAnimate) {
      if (prevVideo && prevVideo !== nextVideo) {
        stripVideoClasses(prevVideo);
        try {
          prevVideo.pause();
        } catch (_) {}
      }
      markPathForVideos([nextVideo]);
      nextVideo.classList.add('vs-stage-video');
      lockVideoOrigin(nextVideo);
      document.documentElement.classList.add('vs-stage-active');
      scheduleVideoActivation(nextVideo, Boolean(rapidSwipe));
      syncDialogVisibility();
      syncHudIcons();
      tryDismissSplashIfReady();
      setTimeout(() => {
        syncInstagramActionStates();
        syncTikTokActionStates();
        syncYtLikeState();
      }, 220);
      return;
    }

    state.animating = true;
    state.leavingVideo = prevVideo;

    markPathForVideos([prevVideo, nextVideo]);
    document.documentElement.classList.add('vs-stage-active');

    prevVideo.classList.add('vs-stage-video', 'vs-stage-leaving', 'vs-stage-animating');
    prevVideo.classList.remove('vs-stage-top');
    lockVideoOrigin(prevVideo);
    nextVideo.classList.add('vs-stage-video', 'vs-stage-top', 'vs-stage-animating');
    nextVideo.classList.remove('vs-stage-leaving');
    lockVideoOrigin(nextVideo);

    try {
      prevVideo.pause();
    } catch (_) {}

    // On rapid flicking, skip decoding intermediate videos and only play once scrolling settles
    scheduleVideoActivation(nextVideo, Boolean(rapidSwipe));

    const enterFrom = direction >= 0 ? 'translate3d(0, 100%, 0)' : 'translate3d(0, -100%, 0)';
    const leaveTo = direction >= 0 ? 'translate3d(0, -100%, 0)' : 'translate3d(0, 100%, 0)';
    const timing = {
      duration: 210,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'none',
    };

    const aOut = prevVideo.animate(
      [{ transform: 'translate3d(0, 0, 0)' }, { transform: leaveTo }],
      timing
    );
    const aIn = nextVideo.animate(
      [{ transform: enterFrom }, { transform: 'translate3d(0, 0, 0)' }],
      timing
    );
    state.activeAnims = [aOut, aIn];

    aIn.onfinish = () => {
      if (state.stageVideo === nextVideo && state.leavingVideo === prevVideo) {
        finishTransition(prevVideo, nextVideo);
      }
    };
  }

  function refreshStageIfNeeded() {
    if (isAuthOrGatePage()) {
      clearStage();
      dismissSplash(true);
      return;
    }
    if (state.animating) return;
    if (
      state.stageVideo &&
      state.stageVideo.isConnected &&
      document.documentElement.classList.contains('vs-stage-active') &&
      Date.now() > state.switchingUntil
    ) {
      return;
    }
    const v = pickBestVideo();
    if (v) {
      transitionToVideo(
        v,
        state.pendingDirection,
        Boolean(state.stageVideo && state.stageVideo !== v),
        false
      );
    } else {
      clearStage();
    }
  }

  function findSingleVideoCard(v) {
    if (!v || !v.isConnected) return null;
    let cur = v.parentElement;
    let card = null;
    for (let depth = 0; depth < 16 && cur && cur !== document.body; depth++) {
      if (cur.querySelectorAll('video').length === 1) {
        card = cur;
      } else {
        break;
      }
      cur = cur.parentElement;
    }
    return card;
  }

  function findTikTokCard(v) {
    if (!v) return null;
    return (
      findSingleVideoCard(v) ||
      v.closest(
        'article, [data-e2e="recommend-list-item-container"], [class*="DivItemContainer"], [class*="DivContentContainer"]'
      ) ||
      v.parentElement?.parentElement?.parentElement?.parentElement
    );
  }

  function findTikTokAction(kind) {
    const selectorMap = {
      like: [
        '[data-e2e="like-icon"]',
        '[data-e2e="browse-like-icon"]',
        '[aria-label*="Videoyu beğen" i]',
        'button[aria-label*="Like" i]',
        'button[aria-label*="Beğen" i]',
        'button[aria-label*="Gefällt" i]',
      ],
      save: [
        '[data-e2e="favorite-icon"]',
        '[data-e2e="bookmark-icon"]',
        '[data-e2e="collect-icon"]',
        '[data-e2e="undefined-icon"]',
        '[aria-label*="Favorilere ekle" i]',
        '[aria-label*="Add to Favorites" i]',
        'button[aria-label*="Favorite" i]',
        'button[aria-label*="Favori" i]',
        'button[aria-label*="Bookmark" i]',
        'button[aria-label*="Save" i]',
        'button[aria-label*="Kaydet" i]',
      ],
      share: [
        '[data-e2e="share-icon"]',
        '[data-e2e="browse-share-icon"]',
        '[aria-label*="Video paylaş" i]',
        'button[aria-label*="Share" i]',
        'button[aria-label*="Paylaş" i]',
        'button[aria-label*="Teilen" i]',
      ],
    };

    const selectors = selectorMap[kind] || [];

    // 1. TikTok 2026 anchoring-chrome architecture mounts active action buttons outside <article>
    //    inside [data-e2e="anchoring-engagement-vertical"] / [data-e2e="anchoring-chrome-host"].
    const chromeRoots = [
      document.querySelector('[data-e2e="anchoring-engagement-vertical"]'),
      document.querySelector('[data-e2e="anchoring-chrome-host"]'),
    ].filter(Boolean);

    for (const root of chromeRoots) {
      for (const sel of selectors) {
        const hit = root.querySelector(sel);
        if (hit) {
          return hit.closest('button, [role="button"]') || hit;
        }
      }
    }

    // 2. Fallback: active video card or full document
    const card = findTikTokCard(state.stageVideo || pickBestVideo());
    for (const root of [card, document]) {
      if (!root) continue;
      for (const sel of selectors) {
        const hit = root.querySelector(sel);
        if (hit) {
          return hit.closest('button, [role="button"]') || hit;
        }
      }
    }
    return null;
  }

  function clickTikTokTarget(target) {
    if (!target) return;
    // TikTok wraps an inner <button> inside <div role="button" data-e2e="*-icon">;
    // clicking the inner button (or target itself) triggers React's handler reliably.
    const innerBtn = target.tagName === 'BUTTON' ? target : target.querySelector('button');
    clickNativeSafely(innerBtn || target);
    if (innerBtn && innerBtn !== target) {
      // Some TikTok handlers attach to the outer role="button" container instead
      const before = target.getAttribute('aria-pressed');
      setTimeout(() => {
        if (before !== null && target.getAttribute('aria-pressed') === before) {
          clickNativeSafely(target);
        }
      }, 45);
    }
  }

  function syncTikTokActionStates() {
    if (hostKind() !== 'tt' || !state.hudEls) return;
    const likeEl = findTikTokAction('like');
    if (likeEl) {
      const p = likeEl.getAttribute('aria-pressed');
      if (p === 'true' || p === 'false') {
        state.hudEls.likeBtn.classList.toggle('liked', p === 'true');
      }
    }
    const saveEl = findTikTokAction('save');
    if (saveEl) {
      const p = saveEl.getAttribute('aria-pressed');
      if (p === 'true' || p === 'false') {
        state.hudEls.saveBtn.classList.toggle('saved', p === 'true');
      }
    }
  }

  function triggerTikTokLike(likeBtnEl) {
    const target = findTikTokAction('like');
    const beforePressed = target?.getAttribute('aria-pressed');
    if (target) {
      clickTikTokTarget(target);
    }

    setTimeout(() => {
      const afterPressed = target?.getAttribute('aria-pressed');
      if (target && (afterPressed === 'true' || afterPressed === 'false') && afterPressed !== beforePressed) {
        likeBtnEl.classList.toggle('liked', afterPressed === 'true');
        return;
      }
      // Fallback: TikTok's built-in 'L' shortcut likes the active focused feed item
      if (!target || (beforePressed !== null && afterPressed === beforePressed)) {
        try {
          document.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: 'l',
              code: 'KeyL',
              keyCode: 76,
              which: 76,
              bubbles: true,
              cancelable: true,
            })
          );
        } catch (_) {}
      }
      setTimeout(() => {
        const finalPressed = target?.getAttribute('aria-pressed');
        if (finalPressed === 'true' || finalPressed === 'false') {
          likeBtnEl.classList.toggle('liked', finalPressed === 'true');
        } else {
          likeBtnEl.classList.toggle('liked');
        }
      }, 120);
    }, 110);
  }

  function triggerTikTokSave(saveBtnEl) {
    const target = findTikTokAction('save');
    if (!target) return;
    const beforePressed = target.getAttribute('aria-pressed');
    clickTikTokTarget(target);
    setTimeout(() => {
      const afterPressed = target.getAttribute('aria-pressed');
      if (afterPressed === 'true' || afterPressed === 'false') {
        saveBtnEl.classList.toggle('saved', afterPressed === 'true');
      } else if (beforePressed === null) {
        saveBtnEl.classList.toggle('saved');
      }
    }, 120);
  }

  function findTikTokRepostItem() {
    const direct = document.querySelector(
      '[data-e2e="repost-icon"], [data-e2e="share-repost"], [data-e2e*="repost" i]'
    );
    if (direct) return direct.closest('button, [role="button"], a') || direct;

    const pattern = /(yeniden yayınla|yeniden paylaş|repost|reposten|再投稿)/i;
    const candidates = document.querySelectorAll(
      '[data-e2e="share-group"] *, [class*="Share"] button, [class*="Share"] a, [class*="Share"] [role="button"], [role="menu"] [role="menuitem"], [role="dialog"] button, [role="dialog"] [role="button"]'
    );
    for (const el of candidates) {
      if (el.children.length > 4) continue;
      const txt = (el.textContent || el.getAttribute('aria-label') || '').trim();
      if (txt && txt.length < 48 && pattern.test(txt)) {
        return el.closest('button, [role="button"], a') || el;
      }
    }
    return null;
  }

  function triggerTikTokRepost(repostBtnEl) {
    const immediate = findTikTokRepostItem();
    if (immediate) {
      clickNativeSafely(immediate);
      repostBtnEl.classList.toggle('reposted');
      return;
    }

    const shareTarget = findTikTokAction('share');
    if (!shareTarget) return;
    try {
      shareTarget.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      shareTarget.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    } catch (_) {}
    clickTikTokTarget(shareTarget);

    let done = false;
    const tryClick = (attempt) => {
      if (done) return;
      const item = findTikTokRepostItem();
      if (item) {
        done = true;
        const txt = (item.textContent || item.getAttribute('aria-label') || '').toLowerCase();
        const removing = /(kaldır|remove|entfernen|取消|削除)/i.test(txt);
        clickNativeSafely(item);
        repostBtnEl.classList.toggle('reposted', !removing);
        setTimeout(() => {
          try {
            document.dispatchEvent(
              new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })
            );
          } catch (_) {}
        }, 120);
        return;
      }
      if (attempt < 5) {
        setTimeout(() => tryClick(attempt + 1), 90);
      }
    };
    setTimeout(() => tryClick(0), 110);
  }

  function findActionButtonNearActiveReel(matchLabels, extraSelectors) {
    const v = state.stageVideo || pickBestVideo();

    function searchRoot(root) {
      if (!root) return null;
      const svgs = root.querySelectorAll('svg[aria-label]');
      for (const svg of svgs) {
        const lbl = (svg.getAttribute('aria-label') || '').toLocaleLowerCase('tr');
        if (matchLabels.some((m) => lbl === m || lbl.startsWith(m))) {
          return svg.closest('[role="button"], button') || svg.parentElement;
        }
      }
      const titles = root.querySelectorAll('svg title');
      for (const t of titles) {
        const lbl = (t.textContent || '').trim().toLocaleLowerCase('tr');
        if (matchLabels.some((m) => lbl === m || lbl.startsWith(m))) {
          return t.closest('[role="button"], button') || t.parentElement?.parentElement;
        }
      }
      for (const sel of extraSelectors) {
        const el = root.querySelector(sel);
        if (el) return el.closest('button, [role="button"]') || el;
      }
      return null;
    }

    // Strictly scope to the single-video reel card first so we never click another reel's bookmark/like
    const card = findSingleVideoCard(v);
    if (card) {
      const hit = searchRoot(card);
      if (hit) return hit;
    }
    return searchRoot(document);
  }

  function syncInstagramActionStates() {
    if (hostKind() !== 'ig' || !state.hudEls) return;
    const likeTarget = findLikeButton();
    if (likeTarget) {
      const lbl = (
        likeTarget.querySelector('svg[aria-label]')?.getAttribute('aria-label') || ''
      ).toLocaleLowerCase('tr');
      if (lbl) {
        const isLiked =
          lbl.startsWith('unlike') ||
          lbl.includes('vazgeç') ||
          lbl.includes('beğenme') ||
          lbl.includes('nicht mehr');
        state.hudEls.likeBtn.classList.toggle('liked', isLiked);
      }
    }
    const saveTarget = findSaveButton();
    if (saveTarget) {
      const lbl = (
        saveTarget.querySelector('svg[aria-label]')?.getAttribute('aria-label') || ''
      ).toLocaleLowerCase('tr');
      if (lbl) {
        const isSaved =
          lbl.startsWith('remove') ||
          lbl.startsWith('kaldır') ||
          lbl.startsWith('entfernen') ||
          lbl.startsWith('kaydedildi');
        state.hudEls.saveBtn.classList.toggle('saved', isSaved);
      }
    }
  }

  function findYtActiveRenderer() {
    return (
      document.querySelector('ytd-reel-video-renderer[is-active]') ||
      document.querySelector('ytd-shorts') ||
      document
    );
  }

  function clickNativeSafely(el) {
    if (!el) return;
    const prevPe = el.style.pointerEvents;
    el.style.pointerEvents = 'auto';
    try {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      el.click();
    } catch (_) {
      try {
        el.click();
      } catch (_) {}
    }
    el.style.pointerEvents = prevPe;
  }

  function findYtAction(kind) {
    const root = findYtActiveRenderer();
    const selectorMap = {
      like: [
        '#like-button button',
        'like-button-view-model button',
        'button[aria-label*="like this video" i]',
        'button[aria-label*=" likes" i]',
        'button[aria-label*="Bu videoyu beğen" i]',
        'button[aria-label*="beğeni" i]',
        'button[aria-label*="Mag ich" i]',
        'button[aria-label*="高評価" i]',
      ],
      share: [
        '#share-button button',
        'button[aria-label*="Share" i]',
        'button[aria-label*="Paylaş" i]',
        'button[aria-label*="Teilen" i]',
        'button[aria-label*="共有" i]',
      ],
      menu: [
        '#menu-button button',
        'button[aria-label*="More actions" i]',
        'button[aria-label*="Diğer işlemler" i]',
        'button[aria-label*="Weitere Aktionen" i]',
        'button[aria-label*="その他の操作" i]',
      ],
    };
    const sels = selectorMap[kind] || [];
    for (const sel of sels) {
      const hit = root.querySelector(sel);
      if (hit) return hit.closest('button, [role="button"]') || hit;
    }
    return null;
  }

  function syncYtLikeState() {
    if (hostKind() !== 'yt' || !state.hudEls) return;
    const target = findYtAction('like');
    if (!target) return;
    const pressed = target.getAttribute('aria-pressed');
    if (pressed === 'true' || pressed === 'false') {
      state.hudEls.likeBtn.classList.toggle('liked', pressed === 'true');
    }
  }

  function triggerYtLike(likeBtnEl) {
    const target = findYtAction('like');
    if (!target) return;
    // Use a single native .click() on YouTube (extra pointerdown+mousedown can double-toggle unlike)
    const prevPe = target.style.pointerEvents;
    target.style.pointerEvents = 'auto';
    try {
      target.click();
    } catch (_) {}
    target.style.pointerEvents = prevPe;

    const refresh = () => {
      const fresh = findYtAction('like') || target;
      const pressed = fresh?.getAttribute('aria-pressed');
      if (pressed === 'true' || pressed === 'false') {
        likeBtnEl.classList.toggle('liked', pressed === 'true');
      } else {
        likeBtnEl.classList.toggle('liked');
      }
      updateHoverStats();
    };
    setTimeout(refresh, 130);
    setTimeout(refresh, 420);
  }

  function triggerYtSave(saveBtnEl, host) {
    const menuBtn = findYtAction('menu');
    if (!menuBtn) return;
    state.dmGraceUntil = Date.now() + 1100;
    state.dialogWasOpen = true;
    host.style.display = 'none';
    clickNativeSafely(menuBtn);

    setTimeout(() => {
      const items = document.querySelectorAll(
        'ytd-menu-service-item-renderer, yt-list-item-view-model, tp-yt-paper-item'
      );
      const savePattern = /(save|kaydet|playlist|speichern|later|daha sonra|保存)/i;
      let clickedSave = false;
      for (const item of items) {
        const text = (item.textContent || '').trim();
        const r = item.getBoundingClientRect();
        if (r.width > 40 && r.height > 16 && savePattern.test(text)) {
          clickNativeSafely(item);
          clickedSave = true;
          break;
        }
      }
      if (clickedSave) {
        saveBtnEl.classList.add('saved');
      }
      syncDialogVisibility();
      setTimeout(syncDialogVisibility, 240);
      setTimeout(syncDialogVisibility, 520);
    }, 160);
  }

  function navigateYtShorts(direction) {
    const navSels =
      direction >= 0
        ? [
            '#navigation-button-down button',
            'ytd-shorts button[aria-label*="Next video" i]',
            'ytd-shorts button[aria-label*="Sonraki video" i]',
            'ytd-shorts button[aria-label*="Nächstes Video" i]',
            'ytd-shorts button[aria-label*="次の動画" i]',
          ]
        : [
            '#navigation-button-up button',
            'ytd-shorts button[aria-label*="Previous video" i]',
            'ytd-shorts button[aria-label*="Önceki video" i]',
            'ytd-shorts button[aria-label*="Vorheriges Video" i]',
            'ytd-shorts button[aria-label*="前の動画" i]',
          ];

    let navBtn = null;
    for (const sel of navSels) {
      const el = document.querySelector(sel);
      if (el && !el.disabled) {
        navBtn = el;
        break;
      }
    }

    if (navBtn) {
      clickNativeSafely(navBtn);
    } else {
      requestMoreReelsFromSite(state.stageVideo, direction);
    }

    const v = state.stageVideo;
    if (v && typeof v.animate === 'function') {
      const enterFrom = direction >= 0 ? 'translate3d(0, 14%, 0)' : 'translate3d(0, -14%, 0)';
      try {
        v.animate(
          [
            { transform: enterFrom, opacity: 0.72 },
            { transform: 'translate3d(0, 0, 0)', opacity: 1 },
          ],
          { duration: 190, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'none' }
        );
      } catch (_) {}
    }

    if (state.hudEls) {
      state.hudEls.likeBtn.classList.remove('liked');
      state.hudEls.saveBtn.classList.remove('saved');
      state.hudEls.repostBtn?.classList.remove('reposted');
    }

    setTimeout(() => {
      const fresh = pickBestVideo();
      if (fresh && fresh !== state.stageVideo) {
        transitionToVideo(fresh, direction, false, false);
      } else if (state.stageVideo) {
        lockVideoOrigin(state.stageVideo);
        markPathForVideos([state.stageVideo]);
        applyMediaPrefs(state.stageVideo);
        safePlayVideo(state.stageVideo);
      }
      syncYtLikeState();
    }, 180);
    setTimeout(syncYtLikeState, 420);
  }

  function findCommentButton() {
    const kind = hostKind();
    if (kind === 'tt') {
      const ttBtn =
        document.querySelector('[data-e2e="anchoring-chrome-host"] [data-e2e="comment-icon"]') ||
        document.querySelector('[data-e2e="comment-icon"]') ||
        document.querySelector('[data-e2e="browse-comment-icon"]') ||
        document.querySelector('button[aria-label*="comment" i], button[aria-label*="yorum" i]');
      if (ttBtn) return ttBtn.closest('button, [role="button"]') || ttBtn;
      return null;
    }
    if (kind === 'yt') {
      const roots = [findYtActiveRenderer(), document];
      const ytSels = [
        '#comments-button button',
        '#comments-button [role="button"]',
        'button[aria-label*="comment" i]',
        'button[aria-label*="yorum" i]',
        'button[aria-label*="kommentar" i]',
        'button[aria-label*="コメント" i]',
      ];
      for (const root of roots) {
        if (!root) continue;
        for (const sel of ytSels) {
          const hit = root.querySelector(sel);
          if (hit) return hit.closest('button, [role="button"]') || hit;
        }
      }
      return null;
    }
    return findActionButtonNearActiveReel(
      ['yorum', 'comment', 'kommentar', 'コメント'],
      ['svg[aria-label*="Yorum" i]', 'svg[aria-label*="Comment" i]']
    );
  }

  function openCommentsDrawer() {
    const kind = hostKind();
    const target = findCommentButton();
    const existingInlineTt = kind === 'tt' && isTikTokPermalinkPage();
    if (!target && !existingInlineTt) return;
    if (state.hudEls?.statsPop) {
      state.hudEls.statsPop.classList.remove('open');
    }
    state.dmGraceUntil = Date.now() + 1100;
    state.dialogWasOpen = true;
    state.commentsMode = true;
    document.documentElement?.classList.add('vs-dialog-open', 'vs-comment-open');
    const hudHost = document.getElementById('vibescroll-hud-host');
    if (hudHost) hudHost.style.display = 'none';
    const topHost = document.getElementById('vibescroll-top-host');
    if (topHost) topHost.style.display = 'none';
    const friendsBadge = document.getElementById('vibescroll-friends-badge');
    if (friendsBadge) friendsBadge.style.display = 'none';

    // TikTok single-video permalinks already render the comment list inline in DOM — promote it directly
    if (existingInlineTt) {
      const inlineSheet = findOpenCommentSheet();
      if (inlineSheet) {
        applyCommentSheetNow(inlineSheet);
        return;
      }
    }

    // Catch the newly mounted comment drawer on the exact mutation frame (zero jump)
    let sheetObs = null;
    if (document.body) {
      sheetObs = new MutationObserver(() => {
        if (!state.commentsMode) {
          sheetObs?.disconnect();
          return;
        }
        const sheet = findOpenCommentSheet();
        if (sheet) {
          applyCommentSheetNow(sheet);
          sheetObs?.disconnect();
        }
      });
      sheetObs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['visibility', 'class', 'style'] });
      setTimeout(() => sheetObs?.disconnect(), 1800);
    }

    if (target) {
      if (kind === 'tt') {
        clickTikTokTarget(target);
      } else if (kind === 'yt') {
        // Unmask button ancestors briefly so YouTube's Polymer/Wiz visibility checks accept the click
        const unmasked = [];
        let cur = target;
        while (cur && cur !== document.body) {
          if (cur.getAttribute('data-vs-away') === '1') {
            cur.removeAttribute('data-vs-away');
            unmasked.push(cur);
          }
          cur = cur.parentElement;
        }
        const prevPe = target.style.pointerEvents;
        target.style.pointerEvents = 'auto';
        try {
          target.focus?.();
          target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window }));
        } catch (_) {
          try { target.click(); } catch (_) {}
        }
        target.style.pointerEvents = prevPe;
        setTimeout(() => {
          for (const el of unmasked) {
            if (el.isConnected && !el.closest('[data-vs-comment-sheet="1"]')) {
              el.setAttribute('data-vs-away', '1');
            }
          }
        }, 120);
      } else {
        clickNativeSafely(target);
      }
    }
    setTimeout(() => {
      const s = findOpenCommentSheet();
      if (s && state.commentsMode) applyCommentSheetNow(s);
      syncDialogVisibility();
    }, 80);
    setTimeout(() => {
      const s = findOpenCommentSheet();
      if (s && state.commentsMode) applyCommentSheetNow(s);
      syncDialogVisibility();
    }, 280);
  }

  function findLikeButton() {
    if (hostKind() === 'tt') return findTikTokAction('like');
    if (hostKind() === 'yt') return findYtAction('like');
    return findActionButtonNearActiveReel(
      ['like', 'unlike', 'beğen', 'beğenmekten vazgeç', 'gefällt mir'],
      ['#like-button button']
    );
  }

  function findSaveButton() {
    if (hostKind() === 'tt') return findTikTokAction('save');
    if (hostKind() === 'yt') return findYtAction('menu');
    return findActionButtonNearActiveReel(
      ['save', 'remove', 'kaydet', 'kaldır', 'speichern', 'entfernen', 'bookmark'],
      []
    );
  }

  function findShareButton() {
    if (hostKind() === 'tt') return findTikTokAction('share');
    if (hostKind() === 'yt') return findYtAction('share');
    return findActionButtonNearActiveReel(
      ['share', 'paylaş', 'send', 'gönder', 'teilen', 'direct'],
      ['#share-button button']
    );
  }

  function getActiveReelUrl() {
    if (hostKind() === 'yt') {
      return location.href.split('?')[0];
    }
    const v = state.stageVideo || pickBestVideo();
    if (hostKind() === 'tt' && v) {
      const card = findTikTokCard(v);
      const direct = card?.querySelector('a[href*="/video/"], a[href*="/photo/"]');
      if (direct && direct.href) return direct.href;

      // Reconstruct real TikTok video URL from @author link (card or anchoring-chrome) + xgwrapper-<n>-<videoId>
      const authorLink =
        card?.querySelector('a[href*="/@"]') ||
        document.querySelector('[data-e2e="video-author-avatar"][href*="/@"], [data-e2e="cinema-creator-identity"] a[href*="/@"]');
      const xg = v.closest('[id^="xgwrapper-"]') || card?.querySelector('[id^="xgwrapper-"]');
      const idMatch = xg?.id?.match(/(\d{15,22})$/);
      if (authorLink && idMatch) {
        const base = authorLink.href.split('?')[0].replace(/\/$/, '');
        return `${base}/video/${idMatch[1]}`;
      }
      if (authorLink && authorLink.href) return authorLink.href;
    }
    if (v) {
      let cur = v.parentElement;
      for (let i = 0; i < 12 && cur && cur !== document.body; i++) {
        const link = cur.querySelector('a[href*="/reel/"], a[href*="/reels/"], a[href*="/video/"]');
        if (link && link.href) return link.href;
        cur = cur.parentElement;
      }
    }
    return location.href;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    fallbackCopy(text);
    return Promise.resolve();
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch (_) {}
  }

  function persistVolume(level) {
    clearTimeout(state.volumeSaveTimer);
    state.volumeSaveTimer = setTimeout(() => {
      window.location.href = `https://vibescroll.internal/set-volume?level=${level.toFixed(2)}`;
    }, 180);
  }

  function extractCountFromText(raw) {
    if (!raw) return '';
    const cleaned = String(raw).replace(/[\u00a0\u202f]/g, ' ').trim();
    if (!cleaned) return '';
    // Match short localized counts like 40, 1.044, 25.6K, 10,3 B, 1.2M, 37K, 509
    const compact = cleaned.match(/(\d+(?:[.,]\d+)?(?:\s*(?:[KMB]|bin|mn|b|m|tsd|mio|万|億))?)/i);
    if (!compact) return '';
    let val = compact[1].replace(/\s+/g, ' ').trim();
    // Convert verbose aria-label words like "37 thousand" / "1.2 million" into compact display
    if (/thousand/i.test(cleaned) && !/[KMB]/i.test(val)) val = `${val}K`;
    else if (/million/i.test(cleaned) && !/[KMB]/i.test(val)) val = `${val}M`;
    else if (/billion/i.test(cleaned) && !/[KMB]/i.test(val)) val = `${val}B`;
    return val;
  }

  function extractCountFromNode(node) {
    if (!node) return '';
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const parts = [];
    let n;
    while ((n = walker.nextNode())) {
      const p = n.parentElement;
      if (!p) continue;
      if (p.closest('svg, style, script')) continue;
      const txt = (n.nodeValue || '').replace(/[\u00a0\u202f]/g, ' ').trim();
      if (!txt) continue;
      if (/^\d[\d.,\s]*(?:[KMB]|bin|mn|b|m|tsd|mio|万|億)?$/i.test(txt)) {
        return txt.replace(/\s+/g, ' ');
      }
      parts.push(txt);
    }
    const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (joined && joined.length <= 28) {
      return extractCountFromText(joined);
    }
    return '';
  }

  function getActiveVideoStats() {
    const kind = hostKind();
    let likes = '';
    let comments = '';

    if (kind === 'tt') {
      likes = (
        document.querySelector('[data-e2e="like-count"], [data-e2e="browse-like-count"]')?.textContent || ''
      ).trim();
      comments = (
        document.querySelector('[data-e2e="comment-count"], [data-e2e="browse-comment-count"]')?.textContent || ''
      ).trim();
    } else if (kind === 'yt') {
      const root = findYtActiveRenderer();
      const likeWrap = root.querySelector('#like-button, like-button-view-model');
      const likeBtn = findYtAction('like');
      likes =
        extractCountFromNode(likeWrap) ||
        extractCountFromText(likeBtn?.getAttribute('aria-label') || '');

      const commentWrap = root.querySelector('#comments-button');
      const commentBtn =
        root.querySelector('#comments-button button') ||
        root.querySelector(
          'button[aria-label*="comment" i], button[aria-label*="yorum" i], button[aria-label*="kommentar" i], button[aria-label*="コメント" i]'
        );
      comments =
        extractCountFromNode(commentWrap || commentBtn?.closest('button-view-model') || commentBtn?.parentElement) ||
        extractCountFromText(commentBtn?.getAttribute('aria-label') || '');
    } else if (kind === 'ig') {
      const card = findSingleVideoCard(state.stageVideo || pickBestVideo()) || document;
      const findIgCounter = (matchLabels) => {
        const svgs = card.querySelectorAll('svg[aria-label]');
        for (const svg of svgs) {
          const lbl = (svg.getAttribute('aria-label') || '').toLocaleLowerCase('tr');
          if (!matchLabels.some((m) => lbl === m || lbl.startsWith(m))) continue;
          const btn = svg.closest('[role="button"], button') || svg.parentElement;
          if (!btn) continue;
          // Climb to the outermost ancestor that still contains only this single action SVG
          let group = btn;
          let cur = btn.parentElement;
          for (let up = 0; up < 6 && cur && cur !== card; up++) {
            if (cur.querySelectorAll('svg').length === 1) {
              group = cur;
              cur = cur.parentElement;
            } else {
              break;
            }
          }
          // Try group itself, its immediate next sibling, and the parent's sibling span/div
          const candidates = [
            group,
            group.nextElementSibling,
            btn.nextElementSibling,
            group.parentElement?.nextElementSibling,
          ];
          for (const cand of candidates) {
            const hit = extractCountFromNode(cand);
            if (hit) return hit;
          }
          // Fallback: check aria-label on button or link siblings
          const btnAria = extractCountFromText(btn.getAttribute('aria-label') || '');
          if (btnAria) return btnAria;
        }
        return '';
      };
      likes = findIgCounter(['beğen', 'beğenmekten vazgeç', 'like', 'unlike', 'gefällt mir']);
      comments = findIgCounter(['yorum', 'comment', 'kommentar']);
      // Extra fallback for Instagram Reels where Like count is rendered in a sibling link/span below Like SVG
      if (!likes) {
        const likeLinks = card.querySelectorAll('a[href*="/liked_by/"], span[dir="auto"]');
        for (const el of likeLinks) {
          const txt = (el.textContent || '').replace(/[\u00a0\u202f]/g, ' ').trim();
          if (/^\d+(?:[.,]\d+)?(?:\s*(?:[KMB]|bin|mn|b|m|tsd|mio|万|億))?$/i.test(txt)) {
            likes = txt;
            break;
          }
        }
      }
    }

    return {
      kind,
      likes: likes || '—',
      comments: comments || '—',
    };
  }

  function updateHoverStats() {
    if (!state.hudEls || !state.hudEls.statsPop) return;
    const stats = getActiveVideoStats();
    state.hudEls.statsPop.dataset.plat = stats.kind;
    state.hudEls.statLikes.textContent = stats.likes;
    state.hudEls.statComments.textContent = stats.comments;
  }

  function setShareOpen(open) {
    state.shareOpen = Boolean(open);
    if (!state.hudEls) return;
    state.hudEls.sharePop.classList.toggle('open', state.shareOpen);
    state.hudEls.shareBtn.classList.toggle('active', state.shareOpen);
    if (state.shareOpen && state.hudEls.statsPop) {
      state.hudEls.statsPop.classList.remove('open');
    }
    if (state.shareOpen) {
      const url = getActiveReelUrl();
      const shortUrl = url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 38);
      state.hudEls.shareUrlPreview.textContent = shortUrl;
    }
  }

  function tHud(key) {
    const dict = HUD_I18N[state.language] || HUD_I18N.en;
    return dict[key] || HUD_I18N.en[key] || key;
  }

  function applyThemeToDom() {
    if (document.documentElement) {
      document.documentElement.style.setProperty('--vs-accent', state.accentHex);
    }
    const host = document.getElementById('vibescroll-hud-host');
    if (host) {
      host.style.setProperty('--vs-accent', state.accentHex);
    }
    const topHost = document.getElementById('vibescroll-top-host');
    if (topHost) {
      topHost.style.setProperty('--vs-accent', state.accentHex);
    }
    const splashHost = document.getElementById('vibescroll-splash-host');
    if (splashHost) {
      splashHost.style.setProperty('--vs-accent', state.accentHex);
    }
  }

  function formatSeconds(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function updateProgressBar() {
    if (!state.hudEls || !state.hudEls.progFill) return;
    const v = state.stageVideo;
    if (!v || !v.isConnected || !Number.isFinite(v.duration) || v.duration <= 0) {
      state.hudEls.progWrap.style.opacity = '0';
      return;
    }
    state.hudEls.progWrap.style.opacity = '';
    const ratio = Math.max(0, Math.min(1, (v.currentTime || 0) / v.duration));
    state.hudEls.progFill.style.transform = `scaleX(${ratio})`;
    state.hudEls.timeCur.textContent = formatSeconds(v.currentTime || 0);
    state.hudEls.timeDur.textContent = formatSeconds(v.duration);
  }

  function currentPlatformKey() {
    if (state.panePlatform) return state.panePlatform;
    const kind = hostKind();
    return kind === 'tt' ? 'tiktok' : kind === 'yt' ? 'youtube' : 'instagram';
  }

  function renderTopSwitcher() {
    const pill = state.topPill;
    if (!pill) return;
    while (pill.firstChild) pill.removeChild(pill.firstChild);

    const me = currentPlatformKey();
    const list =
      Array.isArray(state.visiblePlatforms) && state.visiblePlatforms.length
        ? state.visiblePlatforms
        : [{ id: me, label: me === 'tiktok' ? 'TikTok' : me === 'youtube' ? 'Shorts' : 'Reels' }];
    const activeSet = new Set(
      Array.isArray(state.activePanes) && state.activePanes.length ? state.activePanes : [me]
    );
    const isMulti = activeSet.size > 1;

    list.forEach((item) => {
      const isMe = item.id === me;
      const isOpen = activeSet.has(item.id);

      const wrap = domEl('div', {
        class: `tab-wrap${isMe ? ' is-me' : ''}${isOpen && !isMe ? ' is-peer' : ''}`,
      });

      const mainBtn = domEl('button', {
        class: `tab-btn${isMe ? ' active' : ''}${isOpen && !isMe ? ' peer' : ''}`,
        'data-p': item.id,
        type: 'button',
        text: item.label,
      });

      mainBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (state.navigating) return;
        if (isMe) {
          if (!state.isAudioOwner) {
            state.isAudioOwner = true;
            const v = state.stageVideo || pickBestVideo();
            if (v) applyMediaPrefs(v);
            syncHudIcons();
            window.location.href = 'https://vibescroll.internal/claim-audio';
          }
          return;
        }
        if (isOpen) {
          // Already visible in another split pane: focus single view on it
          window.location.href = `https://vibescroll.internal/set-platform?p=${item.id}`;
          return;
        }
        // Switch single view to target platform via Rust pane coordinator (warm panes swap instantly)
        pauseAndMute();
        window.location.href = `https://vibescroll.internal/set-platform?p=${item.id}`;
      });
      wrap.appendChild(mainBtn);

      // Hover '+' to add platform side-by-side, or '−' to close when >1 stream open
      if (state.multiStream && !isOpen && activeSet.size < 3) {
        const addBtn = domEl('button', {
          class: 'split-btn add',
          type: 'button',
          title: tHud('addStream'),
          text: '+',
        });
        addBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          window.location.href = `https://vibescroll.internal/add-pane?p=${item.id}`;
        });
        wrap.appendChild(addBtn);
      } else if (isOpen && isMulti) {
        const rmBtn = domEl('button', {
          class: 'split-btn remove',
          type: 'button',
          title: tHud('removeStream'),
          text: '−',
        });
        rmBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          window.location.href = `https://vibescroll.internal/remove-pane?p=${item.id}`;
        });
        wrap.appendChild(rmBtn);
      }

      pill.appendChild(wrap);
    });

    // Green Friends DM feed button (for Instagram & TikTok) with red unread badge + hover +/−
    const hasSocial = list.some((it) => it.id === 'instagram' || it.id === 'tiktok');
    if (state.friendsEnabled && (hasSocial || state.friendsMode)) {
      pill.appendChild(domEl('span', { class: 'pill-sep' }));
      const isFriendsMe = me === 'friends';
      const isFriendsOpen = activeSet.has('friends');
      const fWrap = domEl('div', {
        class: `tab-wrap friends-wrap${isFriendsMe ? ' is-friends-me' : ''}${isFriendsOpen && !isFriendsMe ? ' is-friends-peer' : ''}`,
      });

      const fBtn = domEl(
        'button',
        {
          class: `tab-btn friends-btn${isFriendsMe ? ' active' : ''}`,
          type: 'button',
          title: tHud('friendsTitle'),
        },
        [
          svgEl(
            'svg',
            { class: 'friends-ico', viewBox: '0 0 24 24' },
            [
              svgEl('path', { d: 'M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2' }),
              svgEl('circle', { cx: 8.5, cy: 7, r: 4 }),
              svgEl('line', { x1: 20, y1: 8, x2: 20, y2: 14 }),
              svgEl('line', { x1: 23, y1: 11, x2: 17, y2: 11 }),
            ]
          ),
        ]
      );

      if (state.friendsUnread > 0) {
        const badgeText = state.friendsUnread > 9 ? '9+' : String(state.friendsUnread);
        fBtn.appendChild(
          domEl('span', { class: `unread-dot${state.freshUnread ? ' fresh' : ''}`, text: badgeText })
        );
      }

      fBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (state.navigating) return;
        if (isFriendsMe) {
          window.location.href = 'https://vibescroll.internal/friends-refresh';
          return;
        }
        pauseAndMute();
        window.location.href = 'https://vibescroll.internal/set-platform?p=friends';
      });
      fWrap.appendChild(fBtn);

      if (state.multiStream && !isFriendsOpen && activeSet.size < 3) {
        const addF = domEl('button', {
          class: 'split-btn add-friends',
          type: 'button',
          title: tHud('addStream'),
          text: '+',
        });
        addF.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          window.location.href = 'https://vibescroll.internal/add-pane?p=friends';
        });
        fWrap.appendChild(addF);
      } else if (isFriendsOpen && isMulti) {
        const rmF = domEl('button', {
          class: 'split-btn remove',
          type: 'button',
          title: tHud('removeStream'),
          text: '−',
        });
        rmF.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          window.location.href = 'https://vibescroll.internal/remove-pane?p=friends';
        });
        fWrap.appendChild(rmF);
      }

      pill.appendChild(fWrap);
    }
  }

  function ensureTopSwitcher() {
    if (!document.body) return;
    if (document.getElementById('vibescroll-top-host')) return;

    const host = document.createElement('div');
    host.id = 'vibescroll-top-host';
    host.style.position = 'fixed';
    host.style.top = '10px';
    host.style.left = '50%';
    host.style.transform = 'translateX(-50%)';
    host.style.zIndex = '2147483644';
    host.style.display = 'block';

    const shadow = host.attachShadow({ mode: 'open' });
    appendStyle(
      shadow,
      `
        .pill {
          display: flex;
          align-items: center;
          gap: 3px;
          padding: 3px;
          border-radius: 999px;
          background: rgba(14, 14, 17, 0.56);
          border: 1px solid rgba(255, 255, 255, 0.13);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.42);
          opacity: 0.48;
          transition: opacity 0.16s ease, background 0.16s ease;
          font-family: "Segoe UI", system-ui, sans-serif;
        }
        .pill:hover {
          opacity: 1;
          background: rgba(14, 14, 17, 0.92);
        }
        .tab-wrap {
          display: inline-flex;
          align-items: center;
          border-radius: 999px;
          transition: background 0.14s ease;
        }
        .tab-wrap:hover {
          background: rgba(255, 255, 255, 0.08);
        }
        .tab-wrap.is-me {
          background: var(--vs-accent, #f472b6);
        }
        .tab-wrap.is-peer {
          background: rgba(255, 255, 255, 0.14);
          box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.22);
        }
        .tab-btn {
          all: unset;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 600;
          color: #d4d4d8;
          cursor: pointer;
          transition: color 0.12s ease;
          white-space: nowrap;
        }
        .tab-btn:hover,
        .tab-btn.active,
        .tab-btn.peer {
          color: #ffffff;
        }
        .split-btn {
          all: unset;
          width: 0;
          height: 18px;
          margin-right: 0;
          overflow: hidden;
          opacity: 0;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 13px;
          font-weight: 700;
          line-height: 1;
          color: #ffffff;
          cursor: pointer;
          transition: width 0.16s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease, margin 0.14s ease, background 0.12s ease;
        }
        .tab-wrap:hover .split-btn {
          width: 18px;
          margin-right: 3px;
          opacity: 1;
        }
        .split-btn.add {
          background: rgba(255, 255, 255, 0.22);
        }
        .split-btn.add:hover {
          background: var(--vs-accent, #f472b6);
        }
        .split-btn.remove {
          background: rgba(0, 0, 0, 0.34);
        }
        .split-btn.remove:hover {
          background: #ef4444;
        }
        .pill-sep {
          width: 1px;
          height: 14px;
          background: rgba(255, 255, 255, 0.16);
          margin: 0 2px;
        }
        .friends-wrap {
          background: rgba(34, 197, 94, 0.16);
          box-shadow: inset 0 0 0 1px rgba(34, 197, 94, 0.38);
        }
        .friends-wrap:hover {
          background: rgba(34, 197, 94, 0.28);
        }
        .friends-wrap.is-friends-me {
          background: #22c55e;
          box-shadow: 0 0 12px rgba(34, 197, 94, 0.55);
        }
        .friends-wrap.is-friends-peer {
          background: rgba(34, 197, 94, 0.32);
          box-shadow: inset 0 0 0 1px rgba(74, 222, 128, 0.7);
        }
        .friends-btn {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 4px 8px;
          color: #4ade80;
        }
        .friends-wrap.is-friends-me .friends-btn {
          color: #052e16;
        }
        .friends-ico {
          width: 14px;
          height: 14px;
          stroke: currentColor;
          fill: none;
          stroke-width: 2.1;
          stroke-linecap: round;
          stroke-linejoin: round;
        }
        .unread-dot {
          position: absolute;
          top: -4px;
          right: -4px;
          min-width: 14px;
          height: 14px;
          padding: 0 3px;
          border-radius: 999px;
          background: #ef4444;
          color: #ffffff;
          font-size: 9px;
          font-weight: 700;
          line-height: 14px;
          text-align: center;
          box-shadow: 0 0 0 1.5px rgba(14, 14, 17, 0.95), 0 2px 6px rgba(239, 68, 68, 0.7);
        }
        .unread-dot.fresh {
          animation: vs-unread 0.7s ease-in-out 4;
        }
        @keyframes vs-unread {
          50% { transform: scale(1.45); }
        }
        .split-btn.add-friends {
          background: rgba(34, 197, 94, 0.32);
          color: #bbf7d0;
        }
        .split-btn.add-friends:hover {
          background: #22c55e;
          color: #052e16;
        }
      `
    );

    const pill = domEl('div', { class: 'pill' });
    pill.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    shadow.appendChild(pill);
    state.topPill = pill;
    renderTopSwitcher();

    document.body.appendChild(host);
    applyThemeToDom();
  }

  function syncHudIcons() {
    applyThemeToDom();
    if (!state.hudEls) return;
    const isMuted = state.userMuted || state.volume <= 0.001;
    const displayVol = isMuted ? 0 : Math.round(state.volume * 100);

    state.hudEls.likeBtn.title = tHud('like');
    state.hudEls.saveBtn.title = tHud('save');
    state.hudEls.repostBtn.title = tHud('repost');
    state.hudEls.shareBtn.title = tHud('share');
    state.hudEls.gearBtn.title = tHud(state.updateReady ? 'settingsUpdate' : 'settings');
    state.hudEls.hideBtn.title = tHud('hide');
    state.hudEls.refreshBtn.title = tHud('refreshFeed');
    syncMascotMenu();
    state.hudEls.muteBtn.title = tHud('mute');
    if (!state.hudEls.shareCopyBtn.classList.contains('done')) {
      state.hudEls.shareCopyLabel.textContent = tHud('copyLink');
    }
    state.hudEls.shareDmLabel.textContent =
      hostKind() === 'yt' ? tHud('openShare') : tHud('sendDm');

    const isYt = hostKind() === 'yt';
    const isTt = hostKind() === 'tt';
    state.hudEls.saveBtn.style.display = isYt ? 'none' : '';
    state.hudEls.repostBtn.style.display = isTt ? '' : 'none';
    state.hudEls.shareBtn.style.display = isYt ? 'none' : '';
    if (isYt) {
      setShareOpen(false);
    }

    state.hudEls.muteBtn.dataset.muted = isMuted ? '1' : '0';
    state.hudEls.volSlider.value = String(displayVol);

    const isFast = state.playbackRate >= 1.75;
    state.hudEls.speedBtn.textContent = isFast ? '2x' : '1x';
    state.hudEls.speedBtn.dataset.fast = isFast ? '1' : '0';
    state.hudEls.speedBtn.title = isFast ? tHud('speed2') : tHud('speed1');

    state.hudEls.autoBtn.dataset.on = state.autoScroll ? '1' : '0';
    state.hudEls.autoBtn.title = state.autoScroll ? tHud('autoOn') : tHud('autoOff');

    if (state.hudEls.lockBtn) {
      const isLocked = !state.alwaysOpen;
      state.hudEls.lockBtn.style.display = state.aiMode ? '' : 'none';
      state.hudEls.lockBtn.dataset.locked = isLocked ? '1' : '0';
      state.hudEls.lockBtn.title = isLocked ? tHud('lockAuto') : tHud('lockOpen');
    }
  }

  function ensureFriendsSenderBadge() {
    if (!document.body) return;
    let host = document.getElementById('vibescroll-friends-badge');
    if (!state.friendsMode || !state.friendsMeta) {
      if (host) host.style.display = 'none';
      return;
    }
    if (!host) {
      host = document.createElement('div');
      host.id = 'vibescroll-friends-badge';
      host.style.position = 'fixed';
      host.style.left = '12px';
      host.style.bottom = '86px';
      host.style.zIndex = '2147483644';
      host.style.pointerEvents = 'auto';

      const shadow = host.attachShadow({ mode: 'open' });
      appendStyle(
        shadow,
        `
          .card {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 5px 6px 5px 6px;
            border-radius: 999px;
            background: rgba(14, 14, 18, 0.84);
            border: 1px solid rgba(255, 255, 255, 0.14);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
            font-family: "Segoe UI", system-ui, sans-serif;
            color: #ffffff;
          }
          .avatar-wrap {
            position: relative;
            width: 30px;
            height: 30px;
            flex-shrink: 0;
          }
          .avatar-img,
          .avatar-fallback {
            width: 30px;
            height: 30px;
            border-radius: 50%;
            object-fit: cover;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #27272a;
            border: 1px solid rgba(255, 255, 255, 0.22);
            color: #f4f4f5;
            font-size: 12px;
            font-weight: 700;
            text-transform: uppercase;
          }
          .plat-dot {
            position: absolute;
            right: -2px;
            bottom: -2px;
            width: 15px;
            height: 15px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            border: 1.5px solid #101014;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.65);
          }
          .plat-dot.ig {
            background: linear-gradient(135deg, #f58529, #dd2a7b 55%, #8134af);
          }
          .plat-dot.tt {
            background: #09090b;
          }
          .plat-dot svg {
            width: 9px;
            height: 9px;
            stroke: #ffffff;
            fill: none;
            stroke-width: 2.3;
            stroke-linecap: round;
            stroke-linejoin: round;
          }
          .txt {
            display: flex;
            flex-direction: column;
            line-height: 1.18;
            padding-right: 2px;
          }
          .via {
            font-size: 11.5px;
            font-weight: 700;
            color: #f4f4f5;
            max-width: 132px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .sub {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-size: 10px;
            color: #a1a1aa;
            font-weight: 600;
          }
          .sub .cnt {
            color: #4ade80;
          }
          .watched-btn {
            all: unset;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 5px 10px;
            border-radius: 999px;
            background: rgba(34, 197, 94, 0.22);
            border: 1px solid rgba(74, 222, 128, 0.45);
            color: #86efac;
            font-size: 11px;
            font-weight: 700;
            cursor: pointer;
            transition: background 0.14s ease, color 0.14s ease, transform 0.08s ease;
            flex-shrink: 0;
          }
          .watched-btn:disabled {
            background: none;
            border-color: transparent;
            cursor: default;
          }
          .watched-btn:not(:disabled):hover {
            background: #22c55e;
            border-color: #22c55e;
            color: #052e16;
          }
          .watched-btn:active {
            transform: scale(0.94);
          }
          .watched-btn svg {
            width: 12px;
            height: 12px;
            stroke: currentColor;
            fill: none;
            stroke-width: 2.6;
            stroke-linecap: round;
            stroke-linejoin: round;
          }
        `
      );
      shadow.appendChild(domEl('div', { class: 'card', id: 'fCard' }));
      document.body.appendChild(host);
    }

    host.style.display = state.dialogWasOpen ? 'none' : 'block';
    const card = host.shadowRoot?.getElementById('fCard');
    if (!card) return;
    while (card.firstChild) card.removeChild(card.firstChild);

    const isTt = state.friendsMeta.platform === 'tiktok';
    const senderName = String(state.friendsMeta.sender || 'friend').replace(/^@/, '');
    const initial = (senderName.match(/[A-Za-z0-9\u00C0-\u024F]/) || ['?'])[0];
    const avatarUrl = String(state.friendsMeta.avatar || '');

    const avatarWrap = domEl('div', { class: 'avatar-wrap' });
    if (avatarUrl && avatarUrl.startsWith('https://')) {
      const img = domEl('img', { class: 'avatar-img', src: avatarUrl, alt: senderName, referrerpolicy: 'no-referrer' });
      img.addEventListener('error', () => {
        img.replaceWith(domEl('div', { class: 'avatar-fallback', text: initial }));
      });
      avatarWrap.appendChild(img);
    } else {
      avatarWrap.appendChild(domEl('div', { class: 'avatar-fallback', text: initial }));
    }

    const platDot = domEl('div', { class: `plat-dot ${isTt ? 'tt' : 'ig'}`, title: isTt ? 'TikTok' : 'Instagram' }, [
      isTt
        ? svgEl('svg', { viewBox: '0 0 24 24' }, [
            svgEl('path', { d: 'M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5' }),
          ])
        : svgEl('svg', { viewBox: '0 0 24 24' }, [
            svgEl('rect', { x: 2, y: 2, width: 20, height: 20, rx: 5, ry: 5 }),
            svgEl('circle', { cx: 12, cy: 12, r: 4 }),
            svgEl('circle', { cx: 17.5, cy: 6.5, r: 0.9 }),
          ]),
    ]);
    avatarWrap.appendChild(platDot);

    const senderLabel = /\s/.test(senderName) ? senderName : `@${senderName}`;
    const txt = domEl('div', { class: 'txt' }, [
      domEl('span', { class: 'via', text: `via ${senderLabel}` }),
      domEl('span', { class: 'sub' }, [
        domEl('span', { text: isTt ? 'TikTok' : 'Instagram' }),
        domEl('span', { text: '·' }),
        domEl('span', {
          class: 'cnt',
          text: `${state.friendsMeta.index || 1} / ${state.friendsMeta.total || 1}`,
        }),
      ]),
    ]);

    const watchedBtn = domEl('button', { class: 'watched-btn', type: 'button', title: tHud('markWatched') }, [
      svgEl('svg', { viewBox: '0 0 24 24' }, [
        svgEl('polyline', { points: '20 6 9 17 4 12' }),
      ]),
      domEl('span', { text: tHud('markWatched') }),
    ]);
    watchedBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    watchedBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      if (state.navigating) return;
      state.navigating = true;
      setLoadingIndicator(true);
      pauseAndMute();
      window.location.href = 'https://vibescroll.internal/friends-mark-watched';
    });

    if (state.friendsMeta.watched) {
      watchedBtn.disabled = true;
      watchedBtn.title = '';
      watchedBtn.lastChild.textContent = tHud('watched');
    }

    card.append(avatarWrap, txt, watchedBtn);
  }

  // Top right: only the mascot is visible. Clicking it shrinks the player to the bubble,
  // hovering it unfolds the window buttons underneath.
  function createMascotMenu() {
    state.menuHost?.remove();
    const host = document.createElement('div');
    host.id = 'vibescroll-menu-host';
    host.style.cssText = 'position:fixed;right:8px;top:6px;z-index:2147483645';
    const shadow = host.attachShadow({ mode: 'open' });
    appendStyle(
      shadow,
      `
        .menu {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 3px;
          border-radius: 999px;
          background: rgba(14, 14, 17, 0.5);
          border: 1px solid rgba(255, 255, 255, 0.13);
          opacity: 0.6;
          transition: opacity 0.16s ease, background 0.16s ease;
        }
        .menu:hover, .menu:focus-within {
          opacity: 1;
          background: rgba(14, 14, 17, 0.92);
        }
        .more {
          display: grid;
          grid-template-rows: 0fr;
          transition: grid-template-rows 0.26s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .menu:hover .more, .menu:focus-within .more { grid-template-rows: 1fr; }
        .items {
          min-height: 0;
          overflow: hidden;
          visibility: hidden;
          display: flex;
          flex-direction: column;
          transition: visibility 0.26s;
        }
        .menu:hover .items, .menu:focus-within .items { visibility: visible; }
        .items button {
          margin-top: 4px;
          opacity: 0;
          transform: translateY(-8px) scale(0.8);
          transition: opacity 0.16s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), background 0.12s ease;
        }
        .menu:hover .items button, .menu:focus-within .items button { opacity: 1; transform: none; }
        .menu:hover .items button:nth-child(n + 2) { transition-delay: 0.03s, 0.03s, 0s; }
        .menu:hover .items button:nth-child(n + 4) { transition-delay: 0.07s, 0.07s, 0s; }
        button {
          all: unset;
          box-sizing: border-box;
          width: 28px;
          height: 28px;
          flex-shrink: 0;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #f4f4f5;
          cursor: pointer;
        }
        button:hover { background: rgba(255, 255, 255, 0.16); }
        button:focus-visible { outline: 2px solid var(--vs-accent, #f472b6); outline-offset: -2px; }
        #miniBtn { border: 1.5px solid var(--vs-accent, #f472b6); overflow: hidden; }
        #miniBtn img { width: 100%; height: 100%; object-fit: cover; display: block; }
        #quitBtn.armed { background: #ef4444; color: #ffffff; }
        /* A newer version is waiting in Settings */
        .menu[data-update="1"]::before,
        .menu[data-update="1"] #gearBtn::after {
          content: "";
          position: absolute;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--vs-accent, #f472b6);
        }
        .menu[data-update="1"]::before { top: 1px; right: 1px; z-index: 1; }
        #gearBtn { position: relative; }
        .menu[data-update="1"] #gearBtn::after { top: 2px; right: 2px; }
        svg {
          width: 15px;
          height: 15px;
          fill: none;
          stroke: currentColor;
          stroke-width: 1.95;
          stroke-linecap: round;
          stroke-linejoin: round;
        }
        @media (prefers-reduced-motion: reduce) {
          * { transition: none !important; }
        }
        #autoBtn[data-on="1"] {
          color: #22c55e;
          background: rgba(34, 197, 94, 0.16);
        }
        #autoBtn[data-on="0"] {
          color: #a1a1aa;
        }
        #lockBtn .lock-shackle {
          transform-box: fill-box;
          transform-origin: 20% 100%;
          transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        #lockBtn[data-locked="1"] {
          color: var(--vs-accent, #f472b6);
          background: color-mix(in srgb, var(--vs-accent, #f472b6) 16%, transparent);
        }
        #lockBtn[data-locked="1"] .lock-shackle {
          transform: translateY(0) rotate(0deg);
        }
        #lockBtn[data-locked="0"] {
          color: #fbbf24;
          background: rgba(251, 191, 36, 0.14);
        }
        #lockBtn[data-locked="0"] .lock-shackle {
          transform: translateY(-2.3px) rotate(-26deg);
        }
      `
    );
    const icon = (cls, children) => svgEl('svg', { viewBox: '0 0 24 24' }, children);
    const button = (id, child, onClick) => {
      const btn = domEl('button', { id, type: 'button' }, [child]);
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        onClick(btn);
      });
      return btn;
    };
    const mini = button('miniBtn', domEl('img', { src: state.logoDataUri, alt: '' }), () => {
      window.location.href = 'https://vibescroll.internal/minimize';
    });
    const quit = button('quitBtn', icon(null, [
      svgEl('path', { d: 'M18.4 6.6a9 9 0 1 1-12.8 0' }),
      svgEl('path', { d: 'M12 2v10' }),
    ]), (btn) => {
      if (btn.classList.contains('armed')) {
        window.location.href = 'https://vibescroll.internal/quit';
        return;
      }
      btn.classList.add('armed');
      btn.title = tHud('quitConfirm');
      setTimeout(() => {
        btn.classList.remove('armed');
        btn.title = tHud('quit');
      }, 2500);
    });
    const menu = domEl('div', { class: 'menu' }, [
      mini,
      domEl('div', { class: 'more' }, [
        domEl('div', { class: 'items' }, [
          domEl('button', { id: 'gearBtn', type: 'button', title: 'VibeScroll settings' }, [
            icon(null, [
              svgEl('circle', { cx: 12, cy: 12, r: 3 }),
              svgEl('path', {
                d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
              }),
            ]),
          ]),
          domEl('button', { id: 'autoBtn', type: 'button', 'data-on': '1', title: 'Auto-scroll' }, [
            icon(null, [
              svgEl('polyline', { points: '17 1 21 5 17 9' }),
              svgEl('path', { d: 'M3 11V9a4 4 0 0 1 4-4h14' }),
              svgEl('polyline', { points: '7 23 3 19 7 15' }),
              svgEl('path', { d: 'M21 13v2a4 4 0 0 1-4 4H3' }),
            ]),
          ]),
          domEl('button', { id: 'lockBtn', type: 'button', 'data-locked': '0', title: 'Lock mode' }, [
            icon(null, [
              svgEl('path', { class: 'lock-shackle', d: 'M7 11V7a5 5 0 0 1 10 0v4' }),
              svgEl('rect', { class: 'lock-body', x: 4, y: 11, width: 16, height: 10, rx: 2.5 }),
            ]),
          ]),
          domEl('button', { id: 'hideBtn', type: 'button', title: 'Hide overlay' }, [
            icon(null, [
              svgEl('line', { x1: 18, y1: 6, x2: 6, y2: 18 }),
              svgEl('line', { x1: 6, y1: 6, x2: 18, y2: 18 }),
            ]),
          ]),
          quit,
        ]),
      ]),
    ]);
    menu.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    shadow.appendChild(menu);
    state.menuHost = host;
    document.body.appendChild(host);
    window.addEventListener('resize', placeMascotMenu);
    return shadow;
  }

  // In a narrow pane the tabs reach the corner: the mascot then sits right below them
  function placeMascotMenu() {
    if (!state.menuHost || !state.topPill) return;
    const tabs = state.topPill.getBoundingClientRect();
    const free = window.innerWidth - tabs.right;
    state.menuHost.style.top = tabs.width && free < 60 ? `${Math.round(tabs.bottom) + 6}px` : '6px';
  }

  function syncMascotMenu() {
    if (!state.menuHost) return;
    state.menuHost.style.setProperty('--vs-accent', state.accentHex);
    // One menu per window, on the rightmost video pane
    const owner = state.activePanes.filter((p) => p !== 'friends').pop() || currentPlatformKey();
    state.menuHost.hidden = owner !== currentPlatformKey();
    placeMascotMenu();
    state.menuHost.shadowRoot.querySelector('.menu').dataset.update = state.updateReady ? '1' : '0';
    for (const [id, key] of [['miniBtn', 'minimize'], ['quitBtn', 'quit']]) {
      const btn = state.menuHost.shadowRoot.getElementById(id);
      btn.title = tHud(key);
      btn.setAttribute('aria-label', tHud(key));
    }
  }

  function ensureBottomDock() {
    if (!document.body) return;
    if (document.getElementById('vibescroll-hud-host')) return;

    const host = document.createElement('div');
    host.id = 'vibescroll-hud-host';
    host.style.position = 'fixed';
    host.style.bottom = '14px';
    host.style.left = '50%';
    host.style.transform = 'translateX(-50%)';
    host.style.zIndex = '2147483644';
    host.style.display = 'block';

    const shadow = host.attachShadow({ mode: 'open' });
    appendStyle(
      shadow,
      `
        .wrap {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          font-family: "Segoe UI", system-ui, sans-serif;
        }
        .prog-wrap {
          width: 248px;
          display: flex;
          flex-direction: column;
          gap: 3px;
          opacity: 0.72;
          transition: opacity 0.16s ease;
          pointer-events: auto;
        }
        .wrap:hover .prog-wrap {
          opacity: 1;
        }
        .prog-times {
          display: flex;
          justify-content: space-between;
          font-size: 10px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.88);
          text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
          font-variant-numeric: tabular-nums;
          padding: 0 2px;
          pointer-events: none;
        }
        .prog-hit {
          padding: 4px 0;
          cursor: pointer;
          display: flex;
          align-items: center;
        }
        .prog-track {
          position: relative;
          width: 100%;
          height: 3px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.22);
          overflow: hidden;
          transition: height 0.12s ease;
        }
        .prog-hit:hover .prog-track {
          height: 5px;
        }
        .prog-fill {
          position: absolute;
          inset: 0;
          background: #ff2638;
          transform-origin: left center;
          transform: scaleX(0);
          will-change: transform;
        }
        .share-pop {
          position: absolute;
          bottom: 72px;
          min-width: 210px;
          padding: 8px;
          border-radius: 14px;
          background: rgba(16, 16, 20, 0.92);
          border: 1px solid rgba(255, 255, 255, 0.15);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
          display: flex;
          flex-direction: column;
          gap: 4px;
          opacity: 0;
          transform: translateY(6px) scale(0.96);
          pointer-events: none;
          transition: opacity 0.14s ease, transform 0.14s ease;
        }
        .share-pop.open {
          opacity: 1;
          transform: translateY(0) scale(1);
          pointer-events: auto;
        }
        .stats-pop {
          position: absolute;
          bottom: 64px;
          left: 0;
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 5px 8px 5px 11px;
          border-radius: 999px;
          background: rgba(14, 14, 18, 0.92);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          box-shadow: 0 10px 26px rgba(0, 0, 0, 0.56);
          pointer-events: none;
          opacity: 0;
          transform: translateY(7px) scale(0.92);
          transition: opacity 0.17s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
          white-space: nowrap;
        }
        .stats-pop.open {
          opacity: 1;
          transform: translateY(0) scale(1);
          pointer-events: auto;
        }
        .stat-item {
          display: flex;
          align-items: center;
          gap: 5px;
          font-size: 11.5px;
          font-weight: 600;
          color: #f4f4f5;
          font-variant-numeric: tabular-nums;
          letter-spacing: -0.01em;
        }
        .stat-item svg {
          width: 13px;
          height: 13px;
          flex-shrink: 0;
        }
        .stat-like .ico-heart,
        .stat-like .ico-thumb {
          fill: currentColor;
          stroke: currentColor;
        }
        .stats-pop[data-plat="ig"] .stat-like { color: #ff3040; }
        .stats-pop[data-plat="tt"] .stat-like { color: #fe2c55; }
        .stats-pop[data-plat="yt"] .stat-like { color: #ff2638; }
        .stats-pop .ico-thumb { display: none; }
        .stats-pop[data-plat="yt"] .ico-heart { display: none; }
        .stats-pop[data-plat="yt"] .ico-thumb { display: block; }
        .stat-like span { color: #ffffff; }
        .stat-comment {
          all: unset;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 8px;
          border-radius: 999px;
          font-size: 11.5px;
          font-weight: 600;
          color: #e4e4e7;
          font-variant-numeric: tabular-nums;
          cursor: pointer;
          transition: background 0.12s ease, color 0.12s ease, transform 0.08s ease;
        }
        .stat-comment:hover {
          background: rgba(255, 255, 255, 0.16);
          color: #ffffff;
        }
        .stat-comment:active {
          transform: scale(0.94);
        }
        .stat-comment svg { stroke: #d4d4d8; width: 13px; height: 13px; flex-shrink: 0; }
        .stat-comment:hover svg { stroke: #ffffff; }
        .stat-sep {
          width: 1px;
          height: 11px;
          background: rgba(255, 255, 255, 0.16);
        }
        .share-url {
          font-size: 10.5px;
          color: #a1a1aa;
          padding: 3px 8px 5px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          margin-bottom: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          font-family: "Cascadia Code", Consolas, monospace;
        }
        .share-item {
          all: unset;
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 7px 9px;
          border-radius: 9px;
          font-size: 12px;
          font-weight: 500;
          color: #f4f4f5;
          cursor: pointer;
          transition: background 0.12s ease;
        }
        .share-item:hover {
          background: rgba(255, 255, 255, 0.12);
        }
        .share-item.done {
          color: #22c55e;
        }
        .share-item svg {
          width: 14px;
          height: 14px;
        }
        .dock {
          display: flex;
          align-items: center;
          gap: 2px;
          padding: 5px 7px;
          border-radius: 999px;
          background: rgba(14, 14, 17, 0.64);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          box-shadow: 0 6px 24px rgba(0, 0, 0, 0.55);
          opacity: 0.6;
          transition: opacity 0.16s ease, background 0.16s ease;
        }
        .dock:hover,
        .dock.has-pop {
          opacity: 1;
          background: rgba(14, 14, 17, 0.92);
        }
        .dock button {
          all: unset;
          width: 30px;
          height: 30px;
          border-radius: 999px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          color: #f4f4f5;
          transition: background 0.12s ease, transform 0.08s ease, color 0.12s ease;
          flex-shrink: 0;
        }
        .dock button:hover,
        .dock button.active {
          background: rgba(255, 255, 255, 0.15);
        }
        .dock button:active {
          transform: scale(0.92);
        }
        .dock button.liked svg {
          fill: var(--vs-accent, #f472b6);
          stroke: var(--vs-accent, #f472b6);
        }
        .dock button.saved svg {
          fill: #f59e0b;
          stroke: #f59e0b;
        }
        .dock button.reposted svg {
          stroke: #facc15;
        }
        .dock button.reposted {
          background: rgba(250, 204, 21, 0.16);
        }
        #speedBtn {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: -0.02em;
          font-variant-numeric: tabular-nums;
          color: #e4e4e7;
        }
        #speedBtn[data-fast="1"] {
          color: var(--vs-accent, #f472b6);
          background: color-mix(in srgb, var(--vs-accent, #f472b6) 20%, transparent);
        }
        .vol-group {
          display: flex;
          align-items: center;
          border-radius: 999px;
          padding-right: 0;
          transition: background 0.12s ease, padding 0.12s ease;
        }
        .vol-group:hover,
        .vol-group.dragging {
          background: rgba(255, 255, 255, 0.08);
          padding-right: 8px;
        }
        .vol-drawer {
          display: flex;
          align-items: center;
          gap: 5px;
          width: 0;
          overflow: hidden;
          opacity: 0;
          transition: width 0.14s ease, opacity 0.12s ease;
        }
        .vol-group:hover .vol-drawer,
        .vol-group.dragging .vol-drawer {
          width: 64px;
          opacity: 1;
        }
        #volSlider {
          -webkit-appearance: none;
          appearance: none;
          width: 58px;
          height: 4px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.25);
          outline: none;
          cursor: pointer;
        }
        #volSlider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 11px;
          height: 11px;
          border-radius: 50%;
          background: #ffffff;
          cursor: pointer;
        }
        #volSlider::-webkit-slider-thumb:hover {
          background: var(--vs-accent, #f472b6);
        }
        .sep {
          width: 1px;
          height: 16px;
          background: rgba(255, 255, 255, 0.14);
          margin: 0 2px;
        }
        svg {
          width: 15px;
          height: 15px;
          stroke: currentColor;
          fill: none;
          stroke-width: 1.95;
          stroke-linecap: round;
          stroke-linejoin: round;
        }
        #muteBtn[data-muted="1"] .vol-on { display: none; }
        #muteBtn[data-muted="0"] .vol-off { display: none; }
      `
    );

    const icon = (cls, children) =>
      svgEl('svg', cls ? { class: cls, viewBox: '0 0 24 24' } : { viewBox: '0 0 24 24' }, children);

    const wrap = domEl('div', { class: 'wrap' }, [
      domEl('div', { class: 'stats-pop', id: 'statsPop', 'data-plat': hostKind() }, [
        domEl('div', { class: 'stat-item stat-like' }, [
          icon('ico-heart', [
            svgEl('path', {
              d: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
            }),
          ]),
          icon('ico-thumb', [
            svgEl('path', {
              d: 'M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3',
            }),
          ]),
          domEl('span', { id: 'statLikes', text: '—' }),
        ]),
        domEl('span', { class: 'stat-sep' }),
        domEl('button', { class: 'stat-comment', id: 'statCommentBtn', type: 'button', title: tHud('openComments') }, [
          icon(null, [
            svgEl('path', {
              d: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
            }),
          ]),
          domEl('span', { id: 'statComments', text: '—' }),
        ]),
      ]),
      domEl('div', { class: 'share-pop', id: 'sharePop' }, [
        domEl('div', { class: 'share-url', id: 'shareUrlPreview', text: 'vibescroll' }),
        domEl('button', { class: 'share-item', id: 'shareCopyBtn', type: 'button' }, [
          icon(null, [
            svgEl('rect', { x: 9, y: 9, width: 13, height: 13, rx: 2, ry: 2 }),
            svgEl('path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }),
          ]),
          domEl('span', { id: 'shareCopyLabel', text: 'Copy link' }),
        ]),
        domEl('button', { class: 'share-item', id: 'shareDmBtn', type: 'button' }, [
          icon(null, [
            svgEl('line', { x1: 22, y1: 2, x2: 11, y2: 13 }),
            svgEl('polygon', { points: '22 2 15 22 11 13 2 9 22 2' }),
          ]),
          domEl('span', { id: 'shareDmLabel', text: 'Send via DM' }),
        ]),
      ]),
      domEl('div', { class: 'prog-wrap', id: 'progWrap' }, [
        domEl('div', { class: 'prog-times' }, [
          domEl('span', { id: 'timeCur', text: '0:00' }),
          domEl('span', { id: 'timeDur', text: '0:00' }),
        ]),
        domEl('div', { class: 'prog-hit', id: 'progHit', title: 'Seek' }, [
          domEl('div', { class: 'prog-track' }, [
            domEl('div', { class: 'prog-fill', id: 'progFill' }),
          ]),
        ]),
      ]),
      domEl('div', { class: 'dock', id: 'dock' }, [
        domEl('button', { id: 'likeBtn', type: 'button', title: 'Like' }, [
          icon(null, [
            svgEl('path', {
              d: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
            }),
          ]),
        ]),
        domEl('button', { id: 'saveBtn', type: 'button', title: 'Save / Bookmark' }, [
          icon(null, [
            svgEl('path', { d: 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z' }),
          ]),
        ]),
        domEl('button', { id: 'repostBtn', type: 'button', title: 'Repost' }, [
          icon(null, [
            svgEl('polyline', { points: '4 8 8 4 12 8' }),
            svgEl('path', { d: 'M8 4v12a4 4 0 0 0 4 4h2' }),
            svgEl('polyline', { points: '20 16 16 20 12 16' }),
            svgEl('path', { d: 'M16 20V8a4 4 0 0 0-4-4h-2' }),
          ]),
        ]),
        domEl('button', { id: 'shareBtn', type: 'button', title: 'Share reel' }, [
          icon(null, [
            svgEl('line', { x1: 22, y1: 2, x2: 11, y2: 13 }),
            svgEl('polygon', { points: '22 2 15 22 11 13 2 9 22 2' }),
          ]),
        ]),
        domEl('button', {
          id: 'speedBtn',
          type: 'button',
          'data-fast': '0',
          title: 'Playback speed',
          text: '1x',
        }),
        domEl('button', { id: 'refreshBtn', type: 'button' }, [
          icon(null, [
            svgEl('path', { d: 'M23 4v6h-6' }),
            svgEl('path', { d: 'M1 20v-6h6' }),
            svgEl('path', { d: 'M3.5 9a9 9 0 0 1 14.9-3.4L23 10' }),
            svgEl('path', { d: 'M20.5 15a9 9 0 0 1-14.9 3.4L1 14' }),
          ]),
        ]),
        domEl('span', { class: 'sep' }),
        domEl('div', { class: 'vol-group', id: 'volGroup' }, [
          domEl(
            'button',
            { id: 'muteBtn', type: 'button', 'data-muted': '0', title: 'Mute / Unmute' },
            [
              icon('vol-on', [
                svgEl('polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }),
                svgEl('path', { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' }),
                svgEl('path', { d: 'M19.07 4.93a10 10 0 0 1 0 14.14' }),
              ]),
              icon('vol-off', [
                svgEl('polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }),
                svgEl('line', { x1: 23, y1: 9, x2: 17, y2: 15 }),
                svgEl('line', { x1: 17, y1: 9, x2: 23, y2: 15 }),
              ]),
            ]
          ),
          domEl('div', { class: 'vol-drawer' }, [
            domEl('input', {
              id: 'volSlider',
              type: 'range',
              min: 0,
              max: 100,
              step: 1,
              value: 35,
              'aria-label': 'Volume',
            }),
          ]),
        ]),
      ]),
    ]);
    shadow.appendChild(wrap);

    const menuRoot = createMascotMenu();
    const dock = shadow.getElementById('dock');
    const statsPop = shadow.getElementById('statsPop');
    const statLikes = shadow.getElementById('statLikes');
    const statComments = shadow.getElementById('statComments');
    const progWrap = shadow.getElementById('progWrap');
    const progHit = shadow.getElementById('progHit');
    const progFill = shadow.getElementById('progFill');
    const timeCur = shadow.getElementById('timeCur');
    const timeDur = shadow.getElementById('timeDur');
    const likeBtn = shadow.getElementById('likeBtn');
    const saveBtn = shadow.getElementById('saveBtn');
    const repostBtn = shadow.getElementById('repostBtn');
    const shareBtn = shadow.getElementById('shareBtn');
    const sharePop = shadow.getElementById('sharePop');
    const shareUrlPreview = shadow.getElementById('shareUrlPreview');
    const shareCopyBtn = shadow.getElementById('shareCopyBtn');
    const shareCopyLabel = shadow.getElementById('shareCopyLabel');
    const shareDmBtn = shadow.getElementById('shareDmBtn');
    const shareDmLabel = shadow.getElementById('shareDmLabel');
    const speedBtn = shadow.getElementById('speedBtn');
    const refreshBtn = shadow.getElementById('refreshBtn');
    const autoBtn = menuRoot.getElementById('autoBtn');
    const lockBtn = menuRoot.getElementById('lockBtn');
    const gearBtn = menuRoot.getElementById('gearBtn');
    const hideBtn = menuRoot.getElementById('hideBtn');
    const volGroup = shadow.getElementById('volGroup');
    const muteBtn = shadow.getElementById('muteBtn');
    const volSlider = shadow.getElementById('volSlider');

    state.hudEls = {
      dock,
      statsPop,
      statLikes,
      statComments,
      progWrap,
      progHit,
      progFill,
      timeCur,
      timeDur,
      likeBtn,
      saveBtn,
      repostBtn,
      shareBtn,
      sharePop,
      shareUrlPreview,
      shareCopyBtn,
      shareCopyLabel,
      shareDmBtn,
      shareDmLabel,
      speedBtn,
      refreshBtn,
      autoBtn,
      lockBtn,
      gearBtn,
      hideBtn,
      volGroup,
      muteBtn,
      volSlider,
    };

    const stop = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
    };

    shadow.querySelector('.wrap').addEventListener('pointerdown', (ev) => ev.stopPropagation());

    const seekFromEvent = (ev) => {
      const v = state.stageVideo;
      if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
      const r = progHit.getBoundingClientRect();
      if (r.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
      try {
        v.currentTime = ratio * v.duration;
        state.lastTime = v.currentTime;
        updateProgressBar();
      } catch (_) {}
    };

    state.seekFromEvent = seekFromEvent;
    progHit.addEventListener('pointerdown', (ev) => {
      stop(ev);
      state.seeking = true;
      seekFromEvent(ev);
    });

    if (!state.windowDragBound) {
      state.windowDragBound = true;
      window.addEventListener('pointermove', (ev) => {
        if (state.seeking && state.seekFromEvent) state.seekFromEvent(ev);
      });
      window.addEventListener('pointerup', () => {
        state.seeking = false;
        if (state.hudEls?.volGroup?.classList.contains('dragging')) {
          state.hudEls.volGroup.classList.remove('dragging');
          state.hudEls.volSlider?.blur();
        }
      });
    }

    const openStatsPop = () => {
      clearTimeout(state.statsCloseTimer);
      if (state.shareOpen) return;
      updateHoverStats();
      statsPop.classList.add('open');
    };
    const scheduleCloseStatsPop = () => {
      clearTimeout(state.statsCloseTimer);
      state.statsCloseTimer = setTimeout(() => {
        statsPop.classList.remove('open');
      }, 240);
    };

    likeBtn.addEventListener('pointerenter', openStatsPop);
    likeBtn.addEventListener('pointerleave', scheduleCloseStatsPop);
    statsPop.addEventListener('pointerenter', () => clearTimeout(state.statsCloseTimer));
    statsPop.addEventListener('pointerleave', scheduleCloseStatsPop);

    const statCommentBtn = shadow.getElementById('statCommentBtn');
    if (statCommentBtn) {
      statCommentBtn.addEventListener('click', (ev) => {
        stop(ev);
        clearTimeout(state.statsCloseTimer);
        openCommentsDrawer();
      });
    }

    likeBtn.addEventListener('click', (ev) => {
      stop(ev);
      if (hostKind() === 'tt') {
        triggerTikTokLike(likeBtn);
        setTimeout(updateHoverStats, 350);
        return;
      }
      if (hostKind() === 'yt') {
        triggerYtLike(likeBtn);
        return;
      }
      const target = findLikeButton();
      if (target) {
        clickNativeSafely(target);
        likeBtn.classList.toggle('liked');
        setTimeout(() => {
          syncInstagramActionStates();
          updateHoverStats();
        }, 280);
      }
    });

    saveBtn.addEventListener('click', (ev) => {
      stop(ev);
      if (hostKind() === 'tt') {
        triggerTikTokSave(saveBtn);
        return;
      }
      if (hostKind() === 'yt') {
        triggerYtSave(saveBtn, host);
        return;
      }
      const target = findSaveButton();
      if (target) {
        clickNativeSafely(target);
        saveBtn.classList.toggle('saved');
        setTimeout(syncInstagramActionStates, 250);
      }
    });

    repostBtn.addEventListener('click', (ev) => {
      stop(ev);
      if (hostKind() === 'tt') {
        triggerTikTokRepost(repostBtn);
      }
    });

    shareBtn.addEventListener('click', (ev) => {
      stop(ev);
      setShareOpen(!state.shareOpen);
      dock.classList.toggle('has-pop', state.shareOpen);
    });

    shareCopyBtn.addEventListener('click', (ev) => {
      stop(ev);
      const url = getActiveReelUrl();
      copyText(url).then(() => {
        shareCopyBtn.classList.add('done');
        shareCopyLabel.textContent = tHud('copied');
        setTimeout(() => {
          shareCopyBtn.classList.remove('done');
          shareCopyLabel.textContent = tHud('copyLink');
          setShareOpen(false);
          dock.classList.remove('has-pop');
        }, 900);
      });
    });

    shareDmBtn.addEventListener('click', (ev) => {
      stop(ev);
      setShareOpen(false);
      dock.classList.remove('has-pop');
      state.dmGraceUntil = Date.now() + 900;
      state.dialogWasOpen = true;
      host.style.display = 'none';
      const nativeShare = findShareButton();
      if (nativeShare) {
        if (hostKind() === 'tt') {
          try {
            nativeShare.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
            nativeShare.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
          } catch (_) {}
          clickTikTokTarget(nativeShare);
        } else if (hostKind() === 'yt') {
          clickNativeSafely(nativeShare);
        } else {
          clickNativeSafely(nativeShare);
        }
        setTimeout(syncDialogVisibility, 60);
        setTimeout(syncDialogVisibility, 240);
        setTimeout(syncDialogVisibility, 500);
      }
    });

    speedBtn.addEventListener('click', (ev) => {
      stop(ev);
      state.playbackRate = state.playbackRate >= 1.75 ? 1.0 : 2.0;
      const v = state.stageVideo || pickBestVideo();
      if (v) {
        try {
          v.playbackRate = state.playbackRate;
        } catch (_) {}
      }
      syncHudIcons();
      window.location.href = `https://vibescroll.internal/set-speed?rate=${state.playbackRate}`;
    });

    refreshBtn.addEventListener('click', (ev) => {
      stop(ev);
      if (!state.friendsMode) {
        pauseAndMute();
        showSplash();
      }
      window.location.href = 'https://vibescroll.internal/reload-pane';
    });

    autoBtn.addEventListener('click', (ev) => {
      stop(ev);
      state.autoScroll = !state.autoScroll;
      syncHudIcons();
      window.location.href = `https://vibescroll.internal/set-auto-scroll?enabled=${state.autoScroll ? '1' : '0'}`;
    });

    lockBtn.addEventListener('click', (ev) => {
      stop(ev);
      state.alwaysOpen = !state.alwaysOpen;
      syncHudIcons();
      window.location.href = `https://vibescroll.internal/set-always-open?enabled=${state.alwaysOpen ? '1' : '0'}`;
    });

    gearBtn.addEventListener('click', (ev) => {
      stop(ev);
      setShareOpen(false);
      dock.classList.remove('has-pop');
      window.location.href = 'https://vibescroll.internal/open-settings';
    });

    hideBtn.addEventListener('click', (ev) => {
      stop(ev);
      setShareOpen(false);
      dock.classList.remove('has-pop');
      window.location.href = 'https://vibescroll.internal/hide-overlay';
    });

    muteBtn.addEventListener('click', (ev) => {
      stop(ev);
      const currentlyMuted = state.userMuted || state.volume <= 0.001;
      if (currentlyMuted) {
        state.userMuted = false;
        state.volume = state.lastNonZeroVolume || 0.35;
      } else {
        if (state.volume > 0.02) state.lastNonZeroVolume = state.volume;
        state.userMuted = true;
        state.volume = 0;
      }
      const v = state.stageVideo || pickBestVideo();
      if (v) applyMediaPrefs(v);
      muteBtn.blur();
      syncHudIcons();
      persistVolume(state.volume);
    });

    volSlider.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      volGroup.classList.add('dragging');
    });

    const releaseVolDrag = () => {
      volGroup.classList.remove('dragging');
      volSlider.blur();
    };
    volSlider.addEventListener('pointerup', releaseVolDrag);
    volSlider.addEventListener('change', releaseVolDrag);

    volSlider.addEventListener('input', (ev) => {
      ev.stopPropagation();
      const level = Math.max(0, Math.min(1, Number(volSlider.value) / 100));
      state.volume = level;
      state.userMuted = level <= 0.001;
      if (level > 0.02) state.lastNonZeroVolume = level;
      const v = state.stageVideo || pickBestVideo();
      if (v) applyMediaPrefs(v);
      syncHudIcons();
      persistVolume(level);
    });

    document.body.appendChild(host);
    syncHudIcons();
  }

  function showPlayPauseFx(isPaused) {
    if (!document.body) return;
    let host = document.getElementById('vibescroll-play-fx');
    if (!host) {
      host = document.createElement('div');
      host.id = 'vibescroll-play-fx';
      host.style.position = 'fixed';
      host.style.top = '50%';
      host.style.left = '50%';
      host.style.transform = 'translate(-50%, -50%)';
      host.style.zIndex = '2147483643';
      host.style.pointerEvents = 'none';
      const shadow = host.attachShadow({ mode: 'open' });
      appendStyle(
        shadow,
        `
          .burst {
            width: 66px;
            height: 66px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba(12, 12, 16, 0.72);
            border: 1px solid rgba(255, 255, 255, 0.16);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
            opacity: 0;
            will-change: transform, opacity;
          }
          svg {
            width: 28px;
            height: 28px;
            fill: #ffffff;
            stroke: none;
          }
        `
      );
      shadow.appendChild(domEl('div', { class: 'burst', id: 'fxBurst' }));
      document.body.appendChild(host);
    }

    const burst = host.shadowRoot?.getElementById('fxBurst');
    if (!burst) return;
    while (burst.firstChild) burst.removeChild(burst.firstChild);
    burst.appendChild(
      isPaused
        ? svgEl('svg', { viewBox: '0 0 24 24' }, [
            svgEl('rect', { x: 6, y: 4, width: 4.5, height: 16, rx: 1.4 }),
            svgEl('rect', { x: 13.5, y: 4, width: 4.5, height: 16, rx: 1.4 }),
          ])
        : svgEl('svg', { viewBox: '0 0 24 24' }, [
            svgEl('polygon', { points: '7,4 20,12 7,20' }),
          ])
    );

    if (state.playFxAnim) {
      try { state.playFxAnim.cancel(); } catch (_) {}
    }
    if (typeof burst.animate === 'function') {
      state.playFxAnim = burst.animate(
        [
          { transform: 'scale(0.7)', opacity: 0 },
          { transform: 'scale(1)', opacity: 1, offset: 0.22 },
          { transform: 'scale(1.06)', opacity: 0.92, offset: 0.55 },
          { transform: 'scale(1.34)', opacity: 0 },
        ],
        { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );
    }
  }

  function togglePlayPause() {
    const v = state.stageVideo || pickBestVideo();
    if (!v) return;
    if (v.paused) {
      state.userPaused = false;
      safePlayVideo(v);
      showPlayPauseFx(false);
    } else {
      state.userPaused = true;
      setLoadingIndicator(false);
      v.pause();
      showPlayPauseFx(true);
    }
  }

  function findScrollableFeedContainer(current) {
    if (current && current.isConnected) {
      let el = current.parentElement;
      while (el && el !== document.body) {
        const cs = getComputedStyle(el);
        if (
          (cs.overflowY === 'auto' || cs.overflowY === 'scroll') &&
          el.scrollHeight > el.clientHeight + 80
        ) {
          return el;
        }
        el = el.parentElement;
      }
    }
    const candidates = document.querySelectorAll('#column-list-container, main, section, div');
    for (const el of candidates) {
      const cs = getComputedStyle(el);
      if (
        (cs.overflowY === 'auto' || cs.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 150 &&
        el.clientHeight >= window.innerHeight * 0.5
      ) {
        return el;
      }
    }
    return null;
  }

  function requestMoreReelsFromSite(current, direction) {
    const key = direction >= 0 ? 'ArrowDown' : 'ArrowUp';
    const keyCode = direction >= 0 ? 40 : 38;
    try {
      document.dispatchEvent(
        new KeyboardEvent('keydown', {
          key,
          code: key,
          keyCode,
          which: keyCode,
          bubbles: true,
          cancelable: true,
        })
      );
    } catch (_) {}

    const scroller = findScrollableFeedContainer(current);
    const step = scroller ? scroller.clientHeight : Math.max(window.innerHeight * 0.9, 650);
    const delta = (direction >= 0 ? 1 : -1) * step;
    if (scroller) {
      try {
        scroller.scrollBy({ top: delta, behavior: 'auto' });
      } catch (_) {}
    } else {
      try {
        window.scrollBy({ top: delta, behavior: 'auto' });
      } catch (_) {}
    }
  }

  function getOrderedFeedVideos() {
    const videos = Array.from(document.querySelectorAll('video')).filter((v) => v.isConnected);
    if (videos.length <= 1) return videos;

    const getCardTop = (v) => {
      let cur = v.parentElement;
      for (let i = 0; i < 8 && cur && cur !== document.body; i++) {
        const cs = getComputedStyle(cur);
        const r = cur.getBoundingClientRect();
        if (cs.position !== 'fixed' && r.height >= 200) {
          return r.top;
        }
        cur = cur.parentElement;
      }
      return v.getBoundingClientRect().top;
    };

    const indexed = videos.map((v, i) => ({ v, i, top: getCardTop(v) }));
    indexed.sort((a, b) => {
      const diff = a.top - b.top;
      return Math.abs(diff) > 24 ? diff : a.i - b.i;
    });
    return indexed.map((item) => item.v);
  }

  // Saver mode: once some videos have piled up, free their memory while the user is watching, not scrolling
  function scheduleTrim() {
    if (!state.saverMode) return;
    state.videosSinceTrim++;
    clearTimeout(state.trimTimer);
    if (state.videosSinceTrim < 6) return;
    state.trimTimer = setTimeout(() => {
      state.videosSinceTrim = 0;
      window.location.href = 'https://vibescroll.internal/trim-memory';
    }, 2500);
  }

  function navigateFeed(direction) {
    if (state.navigating || state.hidden || hasOpenSiteDialog()) return;
    const now = Date.now();
    const minGap = hostKind() === 'yt' ? 280 : 220;
    const gap = now - state.lastAdvanceAt;
    if (gap < minGap) return;
    scheduleTrim();

    const rapidSwipe = gap < 380;
    state.lastAdvanceAt = now;
    state.lastTime = 0;
    state.stallTicks = 0;
    state.pendingDirection = direction >= 0 ? 1 : -1;
    state.switchingUntil = now + 450;
    state.navToken += 1;
    const myNavToken = state.navToken;
    setShareOpen(false);
    if (state.hudEls) {
      state.hudEls.dock.classList.remove('has-pop');
      state.hudEls.statsPop?.classList.remove('open');
    }

    if (state.friendsMode) {
      state.navigating = true;
      setLoadingIndicator(true);
      pauseAndMute();
      window.location.href =
        state.pendingDirection >= 0
          ? 'https://vibescroll.internal/friends-next'
          : 'https://vibescroll.internal/friends-prev';
      return;
    }

    if (hostKind() === 'yt') {
      navigateYtShorts(state.pendingDirection);
      return;
    }

    const current = state.stageVideo;
    const videos = getOrderedFeedVideos();
    const idx = current ? videos.indexOf(current) : -1;
    const targetIdx = idx >= 0 ? idx + state.pendingDirection : -1;
    const targetVideo =
      targetIdx >= 0 && targetIdx < videos.length ? videos[targetIdx] : null;

    if (hostKind() === 'tt') {
      const navSel =
        state.pendingDirection >= 0
          ? '[data-e2e="feed-navigation-next"]'
          : '[data-e2e="feed-navigation-prev"]';
      const ttNavBtn = document.querySelector(navSel);
      if (ttNavBtn && !ttNavBtn.disabled) {
        clickNativeSafely(ttNavBtn);
      } else {
        requestMoreReelsFromSite(current, state.pendingDirection);
      }
      if (targetVideo && targetVideo !== current) {
        transitionToVideo(targetVideo, state.pendingDirection, true, rapidSwipe);
        return;
      }
    } else if (targetVideo && targetVideo !== current) {
      // Transition cleanly by exactly 1 video; sync underlying viewport only near feed edges
      // so Instagram lazy-loads the next neighbor without disrupting smooth mid-feed swipes.
      if (
        (state.pendingDirection > 0 && targetIdx >= videos.length - 2) ||
        (state.pendingDirection < 0 && targetIdx <= 1)
      ) {
        setTimeout(() => {
          if (state.stageVideo === targetVideo) {
            syncSiteViewportToVideo(targetVideo);
          }
        }, 160);
      }
      transitionToVideo(targetVideo, state.pendingDirection, true, rapidSwipe);
      return;
    }

    // Reached the edge of currently mounted DOM videos: ask the site feed to mount one more
    setLoadingIndicator(true);
    if (hostKind() !== 'tt') {
      requestMoreReelsFromSite(current, state.pendingDirection);
    }

    const pollNext = (attempt) => {
      if (state.navToken !== myNavToken || state.stageVideo !== current) {
        setLoadingIndicator(false);
        return;
      }
      const fresh = getOrderedFeedVideos();
      const newIdx = current ? fresh.indexOf(current) : -1;
      let next = null;

      if (state.pendingDirection > 0) {
        // Strictly move forward (index > newIdx) — never wrap back to an earlier video at index 0
        if (newIdx >= 0 && newIdx + 1 < fresh.length) {
          next = fresh[newIdx + 1];
        } else if (newIdx < 0) {
          next = fresh.find((v) => v !== current && !v.paused && hasRenderableVideo(v));
        }
      } else {
        if (newIdx > 0) {
          next = fresh[newIdx - 1];
        }
      }

      if (next && next !== current) {
        transitionToVideo(next, state.pendingDirection, true, false);
      } else if (attempt < 7) {
        if (attempt === 3 && hostKind() !== 'tt') {
          requestMoreReelsFromSite(current, state.pendingDirection);
        }
        setTimeout(() => pollNext(attempt + 1), 160);
      } else {
        setLoadingIndicator(false);
      }
    };
    setTimeout(() => pollNext(0), 150);
  }

  document.addEventListener(
    'click',
    (ev) => {
      if (state.shareOpen) {
        setShareOpen(false);
        if (state.hudEls) state.hudEls.dock.classList.remove('has-pop');
      }
      if (state.dialogWasOpen) {
        setTimeout(syncDialogVisibility, 100);
      }
      if (ev.target && ev.target.classList && ev.target.classList.contains('vs-stage-video')) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (state.commentsMode && state.dialogWasOpen) {
          closeOpenSiteDialogs();
          return;
        }
        togglePlayPause();
      }
    },
    true
  );

  document.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key === 'Escape') {
        if (state.shareOpen) {
          setShareOpen(false);
          if (state.hudEls) state.hudEls.dock.classList.remove('has-pop');
        }
        setTimeout(syncDialogVisibility, 80);
        return;
      }
      // Intercept only real user ArrowDown/ArrowUp keys (ignore our own synthetic dispatches)
      if (
        ev.isTrusted &&
        !isAuthOrGatePage() &&
        state.stageVideo &&
        !hasOpenSiteDialog() &&
        (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')
      ) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        navigateFeed(ev.key === 'ArrowDown' ? 1 : -1);
      }
    },
    true
  );

  document.addEventListener(
    'wheel',
    (ev) => {
      if (isAuthOrGatePage() || !state.stageVideo || hasOpenSiteDialog()) return;
      // Block native site wheel handlers completely so a single notch never double-skips
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();

      let dy = ev.deltaY;
      if (ev.deltaMode === 1) dy *= 32;
      else if (ev.deltaMode === 2) dy *= window.innerHeight;
      if (Math.abs(dy) < 4) return;

      const now = Date.now();
      // Reset accumulator on pause or direction reversal for crisp back-and-forth control
      if (now - state.wheelLastAt > 180 || (state.wheelAccum !== 0 && Math.sign(dy) !== Math.sign(state.wheelAccum))) {
        state.wheelAccum = 0;
      }
      state.wheelLastAt = now;
      state.wheelAccum += dy;

      if (Math.abs(state.wheelAccum) >= 35) {
        const dir = state.wheelAccum > 0 ? 1 : -1;
        state.wheelAccum = 0;
        navigateFeed(dir);
      }
    },
    { passive: false, capture: true }
  );

  function pauseAndMute() {
    state.hidden = true;
    clearTimeout(state.playTimer);
    setLoadingIndicator(false);
    setShareOpen(false);
    if (state.hudEls) {
      state.hudEls.dock.classList.remove('has-pop');
      state.hudEls.statsPop?.classList.remove('open');
    }
    document.querySelectorAll('video, audio').forEach((el) => {
      try {
        el.pause();
        el.muted = true;
      } catch (_) {}
    });
    syncHudIcons();
  }

  function resumePlayback(unmute) {
    state.hidden = false;
    state.navigating = false;
    state.userPaused = false;
    if (typeof unmute === 'boolean') {
      state.unmuteOnShow = unmute;
    }
    ensureTopSwitcher();
    ensureFriendsSenderBadge();
    ensureBottomDock();
    refreshStageIfNeeded();
    const v = state.stageVideo || pickBestVideo();
    if (!v) {
      if (!isAuthOrGatePage() && !state.friendsMode) showSplash();
      else setLoadingIndicator(true);
      return;
    }
    dismissSplash(true);
    setLoadingIndicator(false);
    syncSiteViewportToVideo(v);
    safePlayVideo(v);
    syncHudIcons();
  }

  // Audio guard: restore user's volume if Instagram/TikTok resets muted=true on active reel
  document.addEventListener(
    'volumechange',
    (ev) => {
      const el = ev.target;
      if (el !== state.stageVideo || state.hidden) return;
      const wantMuted = desiredMuted();
      const targetVol = perceptualVolume(state.volume);
      if (el.muted !== wantMuted || Math.abs(el.volume - targetVol) > 0.02) {
        try {
          el.volume = targetVol;
          el.muted = wantMuted;
        } catch (_) {}
      }
    },
    true
  );

  document.addEventListener(
    'waiting',
    (ev) => {
      if (ev.target === state.stageVideo && !state.hidden && !state.userPaused) {
        setLoadingIndicator(true);
      }
    },
    true
  );

  document.addEventListener(
    'stalled',
    (ev) => {
      if (ev.target === state.stageVideo && !state.hidden && !state.userPaused) {
        setLoadingIndicator(true);
      }
    },
    true
  );

  document.addEventListener(
    'timeupdate',
    (ev) => {
      if (ev.target === state.stageVideo && !state.hidden) {
        updateProgressBar();
        tryDismissSplashIfReady();
      }
    },
    true
  );

  document.addEventListener(
    'playing',
    (ev) => {
      if (ev.target === state.stageVideo) {
        state.stallTicks = 0;
        setLoadingIndicator(false);
        tryDismissSplashIfReady();
      }
    },
    true
  );

  document.addEventListener(
    'play',
    (ev) => {
      const el = ev.target;
      if (!el || (el.tagName !== 'VIDEO' && el.tagName !== 'AUDIO')) return;
      if (state.hidden) {
        try {
          el.pause();
          el.muted = true;
        } catch (_) {}
        return;
      }
      if (el.tagName === 'VIDEO' && !isAuthOrGatePage()) {
        if (state.animating && el === state.leavingVideo) {
          try {
            el.pause();
          } catch (_) {}
          return;
        }
        if (el === state.stageVideo) {
          applyMediaPrefs(el);
        } else if (!state.animating && Date.now() > state.switchingUntil && hasRenderableVideo(el)) {
          transitionToVideo(el, state.pendingDirection, Boolean(state.stageVideo), false);
        } else {
          try {
            el.pause();
          } catch (_) {}
        }
      }
    },
    true
  );

  document.addEventListener(
    'loadeddata',
    (ev) => {
      const el = ev.target;
      if (el && el.tagName === 'VIDEO' && !state.hidden && !isAuthOrGatePage()) {
        if (!state.stageVideo) {
          transitionToVideo(el, 1, false, false);
        } else if (el === state.stageVideo && !state.userPaused) {
          safePlayVideo(el);
        }
      }
    },
    true
  );

  // Immediately arm the splash curtain at document_start (only when visible).
  if (!isAuthOrGatePage() && !state.hidden) {
    showSplash();
    if (!document.documentElement) {
      const bootObs = new MutationObserver(() => {
        if (document.documentElement) {
          mountSplashIfNeeded();
          bootObs.disconnect();
        }
      });
      bootObs.observe(document, { childList: true });
    }
    document.addEventListener('readystatechange', () => {
      if (state.splashVisible) mountSplashIfNeeded();
    });
  }

  function maintain() {
    if (state.splashVisible) mountSplashIfNeeded();
    ensureStageStyle();
    ensureDomObserver();
    ensureTopSwitcher();
    ensureFriendsSenderBadge();
    ensureBottomDock();
    refreshStageIfNeeded();
    syncDialogVisibility();
    tryDismissSplashIfReady();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', maintain);
  } else {
    maintain();
  }
  window.addEventListener('load', () => {
    maintain();
  });

  let tick = 0;
  setInterval(() => {
    if (state.hidden && !state.splashVisible) return;
    tick++;
    const earlyBoot = Date.now() - state.bootAt < 5000 || state.splashVisible;
    if (earlyBoot || state.dialogWasOpen || state.commentsMode || Date.now() < state.dmGraceUntil || tick % 3 === 0) {
      syncDialogVisibility();
    }
    if (earlyBoot || tick % 8 === 0) {
      maintain();
    }

    if (state.hidden || state.animating || hasOpenSiteDialog()) return;
    const v = state.stageVideo;
    if (!v || !v.isConnected) return;

    if (hostKind() === 'yt' && location.pathname.startsWith('/shorts/')) {
      if (state.lastYtPath && state.lastYtPath !== location.pathname) {
        state.lastYtPath = location.pathname;
        state.lastTime = 0;
        state.stallTicks = 0;
        if (state.hudEls) {
          state.hudEls.likeBtn.classList.remove('liked');
          state.hudEls.saveBtn.classList.remove('saved');
        }
        lockVideoOrigin(v);
        markPathForVideos([v]);
        syncYtLikeState();
      } else if (!state.lastYtPath) {
        state.lastYtPath = location.pathname;
        syncYtLikeState();
      }
    }

    applyMediaPrefs(v);

    const cur = v.currentTime || 0;
    const dur = v.duration;

    // Stall / frozen buffer watchdog
    if (!state.userPaused) {
      const progressed = Math.abs(cur - state.lastTime) > 0.02;
      if (progressed) {
        state.stallTicks = 0;
        setLoadingIndicator(false);
      } else {
        state.stallTicks++;
        if (state.stallTicks >= 2 && (v.readyState < 3 || v.paused)) {
          setLoadingIndicator(true);
        }
        if (state.stallTicks >= 4 && Date.now() - state.lastRecoverAt > 1800) {
          state.lastRecoverAt = Date.now();
          state.stallTicks = 1;
          syncSiteViewportToVideo(v);
          safePlayVideo(v);
        }
      }
    }

    const meta = state.friendsMode && state.friendsMeta;
    if (meta && !meta.watched && !v.paused && (cur >= 3 || cur >= dur * 0.5)) {
      meta.watched = true;
      ensureFriendsSenderBadge();
      window.location.href = `https://vibescroll.internal/friends-seen?id=${encodeURIComponent(meta.id)}`;
    }

    if (!state.autoScroll || state.userPaused) {
      state.lastTime = cur;
      return;
    }

    if (!Number.isFinite(dur) || dur < 2.5) {
      state.lastTime = cur;
      return;
    }

    const loopedBack = state.lastTime > dur * 0.72 && cur < 0.85;
    const ended = v.ended || cur >= dur - 0.2;
    state.lastTime = cur;

    if (loopedBack || ended) {
      navigateFeed(1);
    }
  }, 400);

  window.__VIBESCROLL__ = {
    pauseAndMute,
    resumePlayback,
    showSplash,
    dismissSplash,
    nextVideo: () => navigateFeed(1),
    navigate: (dir) => navigateFeed(dir >= 0 ? 1 : -1),
    // Game Mode wheel: a video the user paused stays put, so scrolling in other apps is safe
    globalWheel: (dir) => {
      if (!state.userPaused) navigateFeed(dir >= 0 ? 1 : -1);
    },
    setAutoScroll(enabled) {
      state.autoScroll = Boolean(enabled);
      syncHudIcons();
    },
    setUnmuteOnShow(enabled) {
      state.unmuteOnShow = Boolean(enabled);
      if (state.stageVideo && !state.hidden) applyMediaPrefs(state.stageVideo);
    },
    setAlwaysOpen(enabled) {
      state.alwaysOpen = Boolean(enabled);
      syncHudIcons();
    },
    setAudioOwner(owned) {
      state.isAudioOwner = Boolean(owned);
      const v = state.stageVideo || pickBestVideo();
      if (v && !state.hidden) applyMediaPrefs(v);
      syncHudIcons();
    },
    syncState(patch) {
      if (!patch || typeof patch !== 'object') return;
      if (Array.isArray(patch.visiblePlatforms)) state.visiblePlatforms = patch.visiblePlatforms;
      if (Array.isArray(patch.activePanes)) state.activePanes = patch.activePanes;
      if (typeof patch.friendsUnread === 'number') {
        // Pulse the badge once when something new arrived (the switcher is rebuilt on every sync)
        if (patch.friendsUnread > state.friendsUnread) {
          state.freshUnread = true;
          clearTimeout(state.freshTimer);
          state.freshTimer = setTimeout(() => { state.freshUnread = false; }, 2800);
        }
        state.friendsUnread = patch.friendsUnread;
      }
      if (patch.friendsMeta !== undefined) state.friendsMeta = patch.friendsMeta;
      if (typeof patch.isAudioOwner === 'boolean') state.isAudioOwner = patch.isAudioOwner;
      if (typeof patch.aiMode === 'boolean') state.aiMode = patch.aiMode;
      if (typeof patch.updateReady === 'boolean') state.updateReady = patch.updateReady;
      if (typeof patch.saverMode === 'boolean') state.saverMode = patch.saverMode;
      if (typeof patch.multiStream === 'boolean') state.multiStream = patch.multiStream;
      if (typeof patch.friendsEnabled === 'boolean') state.friendsEnabled = patch.friendsEnabled;
      if (typeof patch.autoScroll === 'boolean') state.autoScroll = patch.autoScroll;
      if (typeof patch.unmuteOnShow === 'boolean') state.unmuteOnShow = patch.unmuteOnShow;
      if (typeof patch.alwaysOpen === 'boolean') state.alwaysOpen = patch.alwaysOpen;
      if (typeof patch.volume === 'number' && Number.isFinite(patch.volume)) {
        state.volume = Math.max(0, Math.min(1, patch.volume));
        state.userMuted = state.volume <= 0.001;
        if (state.volume > 0.02) state.lastNonZeroVolume = state.volume;
      }
      if (typeof patch.playbackRate === 'number') {
        state.playbackRate = patch.playbackRate >= 1.75 ? 2.0 : 1.0;
      }
      if (typeof patch.accentHex === 'string' && patch.accentHex.startsWith('#')) {
        state.accentHex = patch.accentHex;
      }
      if (typeof patch.language === 'string' && HUD_I18N[patch.language]) {
        state.language = patch.language;
      }
      const v = state.stageVideo || pickBestVideo();
      if (v && !state.hidden) applyMediaPrefs(v);
      applyThemeToDom();
      renderTopSwitcher();
      ensureFriendsSenderBadge();
      syncHudIcons();
    },
    setVolume(level) {
      const clamped = Math.max(0, Math.min(1, Number(level)));
      if (!Number.isFinite(clamped)) return;
      state.volume = clamped;
      state.userMuted = clamped <= 0.001;
      if (clamped > 0.02) state.lastNonZeroVolume = clamped;
      if (state.stageVideo && !state.hidden) applyMediaPrefs(state.stageVideo);
      syncHudIcons();
    },
    setSpeed(rate) {
      state.playbackRate = Number(rate) >= 1.75 ? 2.0 : 1.0;
      if (state.stageVideo) applyMediaPrefs(state.stageVideo);
      syncHudIcons();
    },
    setTheme(hex) {
      if (typeof hex === 'string' && hex.startsWith('#')) {
        state.accentHex = hex;
        applyThemeToDom();
      }
    },
    setLanguage(lang) {
      if (typeof lang === 'string' && HUD_I18N[lang]) {
        state.language = lang;
        syncHudIcons();
      }
    },
  };
})();
