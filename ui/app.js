const getInvoke = () => window.__TAURI__?.core?.invoke;

const I18N = {
  tr: {
    tabDeck: 'Kontrol',
    tabTuning: 'Ayarlar',
    tabHooks: 'Harness',
    btnHide: 'Gizle',
    btnNext: 'Sonraki',
    openOverlay: "Overlay'i aç",
    focusOverlay: 'Öne getir',
    testSignal: 'Test sinyali',
    sourceFeed: 'Platform',
    loginHint: 'Bir kez giriş yap, oturum kalıcı kalır',
    overlaySize: 'Boyut',
    waitBefore: 'Açılma gecikmesi',
    language: 'Dil',
    surfaceTheme: 'Yüzey',
    surfDark: 'Koyu',
    surfMidnight: 'Gece',
    surfLight: 'Açık',
    accentColor: 'Tema rengi',
    defaultVolume: 'Ses düzeyi',
    optAutoScroll: 'Otomatik kaydır',
    optAutoScrollSub: 'Video bitince sıradakine kendiliğinden geç',
    optUnmute: 'Açılınca sesi aç',
    optUnmuteSub: 'Gizlenince sesi ve videoyu anında keser',
    optStandalone: 'Bağımsız Shorts modu',
    optStandaloneSub: 'Harness olmadan kendi başına açılıp kapanan mini oynatıcı',
    optAlwaysOpen: 'Her zaman açık tut (kilit açık)',
    optAlwaysOpenSub: 'Kapatınca kilitlenir: yalnız AI çalışırken açılır',
    optPinHarness: 'Harness penceresine sabitle',
    optPinHarnessSub: 'Başka uygulamaya geçince otomatik gizlenir',
    optFrameless: 'Çerçevesiz pencere',
    optFramelessSub: 'Windows başlık çubuğunu gizler',
    pinnedTo: 'Sabitli pencere',
    activeSessions: 'Aktif oturum',
    lastEvent: 'Son olay',
    hooksIntro:
      "Harness hook'unu bir kez bağla: prompt gönderdiğinde VibeScroll kendiliğinden uyanır, cevap bitince kaybolur.",
    installHooks: 'Hook kurulumu',
    manualHttp: 'Manuel HTTP testi',
    copy: 'Kopyala',
    copied: 'Kopyalandı',
    autoOn: 'Oto açık',
    autoOff: 'Duraklatıldı',
    ready: 'Hazır',
    applied: 'Kaydedildi',
    opening: 'Açılıyor…',
    visible: 'Overlay açık',
    hidden: 'Gizlendi',
    skipped: 'Sonraki video',
    activeCount: (n) => `${n} aktif`,
    none: 'yok',
    widthSuffix: (p) => `%${p} genişlik`,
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
      background: 'Arka planda',
      paused: 'Duraklatıldı',
    },
  },
  en: {
    tabDeck: 'Deck',
    tabTuning: 'Settings',
    tabHooks: 'Hooks',
    btnHide: 'Hide',
    btnNext: 'Next',
    openOverlay: 'Open overlay',
    focusOverlay: 'Focus overlay',
    testSignal: 'Test signal',
    sourceFeed: 'Platform',
    loginHint: 'Sign in once — session stays saved',
    overlaySize: 'Overlay size',
    waitBefore: 'Wait before pop-up',
    language: 'Language',
    surfaceTheme: 'Surface',
    surfDark: 'Obsidian',
    surfMidnight: 'Midnight',
    surfLight: 'Paper',
    accentColor: 'Accent color',
    defaultVolume: 'Volume',
    optAutoScroll: 'Auto-scroll',
    optAutoScrollSub: 'Advance automatically when a video loops or ends',
    optUnmute: 'Unmute when shown',
    optUnmuteSub: 'Always mutes and pauses immediately when hidden',
    optStandalone: 'Standalone Shorts mode',
    optStandaloneSub: 'Use as an independent mini player without any AI harness',
    optAlwaysOpen: 'Keep always open (unlocked)',
    optAlwaysOpenSub: 'Turn off to lock: opens only while your AI model works',
    optPinHarness: 'Pin to harness window',
    optPinHarnessSub: 'Auto-hide when switching to another app',
    optFrameless: 'Frameless window',
    optFramelessSub: 'Hide the native Windows titlebar',
    pinnedTo: 'Pinned window',
    activeSessions: 'Active sessions',
    lastEvent: 'Last event',
    hooksIntro:
      'Connect your AI harness once: VibeScroll wakes up automatically while it works and hides the instant it finishes.',
    installHooks: 'Install harness hooks',
    manualHttp: 'Manual HTTP trigger',
    copy: 'Copy',
    copied: 'Copied',
    autoOn: 'Auto on',
    autoOff: 'Paused',
    ready: 'Ready',
    applied: 'Saved',
    opening: 'Opening…',
    visible: 'Overlay visible',
    hidden: 'Overlay hidden',
    skipped: 'Next video',
    activeCount: (n) => `${n} active`,
    none: 'none',
    widthSuffix: (p) => `${p}% width`,
    corners: {
      'bottom-right': 'Bottom right',
      'bottom-left': 'Bottom left',
      'top-right': 'Top right',
      'top-left': 'Top left',
    },
    phases: {
      idle: 'Idle',
      debouncing: 'Waiting…',
      scrolling: 'Scrolling',
      manual: 'Open',
      background: 'Background',
      paused: 'Paused',
    },
  },
  de: {
    tabDeck: 'Steuerung',
    tabTuning: 'Einstellungen',
    tabHooks: 'Hooks',
    btnHide: 'Ausblenden',
    btnNext: 'Nächstes',
    openOverlay: 'Overlay öffnen',
    focusOverlay: 'Nach vorn',
    testSignal: 'Testsignal',
    sourceFeed: 'Plattform',
    loginHint: 'Einmal anmelden — Sitzung bleibt gespeichert',
    overlaySize: 'Größe',
    waitBefore: 'Verzögerung',
    language: 'Sprache',
    surfaceTheme: 'Oberfläche',
    surfDark: 'Dunkel',
    surfMidnight: 'Nacht',
    surfLight: 'Hell',
    accentColor: 'Akzentfarbe',
    defaultVolume: 'Lautstärke',
    optAutoScroll: 'Auto-Scroll',
    optAutoScrollSub: 'Nach Videoende automatisch weiterschalten',
    optUnmute: 'Beim Öffnen Ton an',
    optUnmuteSub: 'Stummt und pausiert sofort beim Ausblenden',
    optStandalone: 'Eigenständiger Shorts-Modus',
    optStandaloneSub: 'Ohne KI-Harness als eigenständiger Mini-Player nutzen',
    optAlwaysOpen: 'Immer offen lassen (entsperrt)',
    optAlwaysOpenSub: 'Deaktivieren zum Sperren: öffnet nur wenn KI arbeitet',
    optPinHarness: 'An Harness-Fenster heften',
    optPinHarnessSub: 'Blendet bei App-Wechsel automatisch aus',
    optFrameless: 'Rahmenloses Fenster',
    optFramelessSub: 'Titelleiste ausblenden',
    pinnedTo: 'Angeheftet an',
    activeSessions: 'Aktive Sitzungen',
    lastEvent: 'Letztes Ereignis',
    hooksIntro:
      'Einmal verbinden: VibeScroll startet automatisch, während dein Harness arbeitet, und verschwindet bei der Antwort.',
    installHooks: 'Hooks installieren',
    manualHttp: 'Manueller HTTP-Test',
    copy: 'Kopieren',
    copied: 'Kopiert',
    autoOn: 'Auto an',
    autoOff: 'Pausiert',
    ready: 'Bereit',
    applied: 'Gespeichert',
    opening: 'Öffnet…',
    visible: 'Overlay aktiv',
    hidden: 'Ausgeblendet',
    skipped: 'Nächstes Video',
    activeCount: (n) => `${n} aktiv`,
    none: 'keine',
    widthSuffix: (p) => `${p}% Breite`,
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
      background: 'Hintergrund',
      paused: 'Pausiert',
    },
  },
  ja: {
    tabDeck: 'コントロール',
    tabTuning: '設定',
    tabHooks: 'フック',
    btnHide: '隠す',
    btnNext: '次へ',
    openOverlay: 'オーバーレイを開く',
    focusOverlay: '前面に表示',
    testSignal: 'テスト信号',
    sourceFeed: 'プラットフォーム',
    loginHint: '一度ログインすればそのまま保持されます',
    overlaySize: 'サイズ',
    waitBefore: '表示までの待機',
    language: '言語',
    surfaceTheme: 'テーマ',
    surfDark: 'ダーク',
    surfMidnight: 'ナイト',
    surfLight: 'ライト',
    accentColor: 'アクセント色',
    defaultVolume: '音量',
    optAutoScroll: '自動スクロール',
    optAutoScrollSub: '動画が終わると自動で次へ進みます',
    optUnmute: '表示時に音声オン',
    optUnmuteSub: '非表示にすると即座に一時停止・ミュート',
    optStandalone: 'スタンドアロンモード',
    optStandaloneSub: 'AIハーネスなしで単独のミニプレイヤーとして使う',
    optAlwaysOpen: '常に表示する（ロック解除）',
    optAlwaysOpenSub: 'オフでロック：AIが思考中のときだけ自動表示',
    optPinHarness: 'ハーネス画面に固定',
    optPinHarnessSub: '別アプリへ切り替えると自動で非表示',
    optFrameless: 'フレームレス表示',
    optFramelessSub: 'タイトルバーを隠します',
    pinnedTo: '固定先',
    activeSessions: 'アクティブ',
    lastEvent: '最新イベント',
    hooksIntro:
      'フックを一度登録するだけで、AIの思考中に自動で起動し、返答が終わるとすぐ消えます。',
    installHooks: 'フックのインストール',
    manualHttp: '手動HTTPテスト',
    copy: 'コピー',
    copied: 'コピー済み',
    autoOn: '自動オン',
    autoOff: '一時停止',
    ready: '待機中',
    applied: '保存しました',
    opening: '起動中…',
    visible: '表示中',
    hidden: '非表示',
    skipped: '次の動画へ',
    activeCount: (n) => `${n} 件`,
    none: 'なし',
    widthSuffix: (p) => `幅 ${p}%`,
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
      background: '背面',
      paused: '一時停止',
    },
  },
};

const els = {
  liveDot: document.getElementById('liveDot'),
  phaseText: document.getElementById('phaseText'),
  powerSwitch: document.getElementById('powerSwitch'),
  powerLabel: document.getElementById('powerLabel'),
  portChip: document.getElementById('portChip'),
  tabs: document.querySelectorAll('.tab'),
  panels: document.querySelectorAll('.panel'),
  cornerHits: document.querySelectorAll('.corner-hit'),
  overlayGhost: document.getElementById('overlayGhost'),
  cornerLabel: document.getElementById('cornerLabel'),
  scaleLabel: document.getElementById('scaleLabel'),
  btnOpenOverlay: document.getElementById('btnOpenOverlay'),
  btnOpenLabel: document.getElementById('btnOpenLabel'),
  btnHideOverlay: document.getElementById('btnHideOverlay'),
  btnNextVideo: document.getElementById('btnNextVideo'),
  btnSimBusy: document.getElementById('btnSimBusy'),
  btnSimIdle: document.getElementById('btnSimIdle'),
  platformBtns: document.querySelectorAll('#platformGroup .seg'),
  scaleSlider: document.getElementById('scaleSlider'),
  scaleVal: document.getElementById('scaleVal'),
  debounceSlider: document.getElementById('debounceSlider'),
  debounceVal: document.getElementById('debounceVal'),
  langSelect: document.getElementById('langSelect'),
  surfaceBtns: document.querySelectorAll('#surfaceGroup .surf-pill'),
  accentBtns: document.querySelectorAll('#accentGroup .swatch'),
  volumeSlider: document.getElementById('volumeSlider'),
  volumeVal: document.getElementById('volumeVal'),
  autoScroll: document.getElementById('autoScroll'),
  unmuteOnShow: document.getElementById('unmuteOnShow'),
  standaloneMode: document.getElementById('standaloneMode'),
  alwaysOpen: document.getElementById('alwaysOpen'),
  alwaysOpenRow: document.getElementById('alwaysOpenRow'),
  pinToHarness: document.getElementById('pinToHarness'),
  pinHarnessRow: document.getElementById('pinHarnessRow'),
  frameless: document.getElementById('frameless'),
  pinnedVal: document.getElementById('pinnedVal'),
  sessionsVal: document.getElementById('sessionsVal'),
  lastEventVal: document.getElementById('lastEventVal'),
  installSnippet: document.getElementById('installSnippet'),
  curlSnippet: document.getElementById('curlSnippet'),
  btnCopyInstall: document.getElementById('btnCopyInstall'),
  btnCopyCurl: document.getElementById('btnCopyCurl'),
  footerMsg: document.getElementById('footerMsg'),
  footerSessions: document.getElementById('footerSessions'),
};

let cfg = null;
let lastSnap = null;
let saveTimer = null;

function dict() {
  const lang = cfg?.language || 'tr';
  return I18N[lang] || I18N.tr;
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
  if (lastSnap) renderStatus(lastSnap);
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

function setFooter(text, kind = '') {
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

function renderSnippets(port) {
  els.installSnippet.textContent = [
    `python hooks/install-hooks.py --target claude`,
    `python hooks/install-hooks.py --target opencode`,
    `python hooks/install-hooks.py --target codex`,
    `python hooks/install-hooks.py --target antigravity`,
  ].join('\n');

  els.curlSnippet.textContent = [
    `curl -s -X POST http://127.0.0.1:${port}/working`,
    `curl -s -X POST http://127.0.0.1:${port}/idle`,
    `curl -s http://127.0.0.1:${port}/status`,
  ].join('\n');
}

function renderConfig() {
  if (!cfg) return;
  els.platformBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.platform === cfg.platform);
  });

  els.scaleSlider.value = cfg.scale_percent;
  els.scaleVal.textContent = `${cfg.scale_percent}%`;

  els.debounceSlider.value = cfg.debounce_ms;
  els.debounceVal.textContent = `${(cfg.debounce_ms / 1000).toFixed(2).replace(/\.?0+$/, '')}s`;

  const volPct = Math.round((typeof cfg.volume === 'number' ? cfg.volume : 0.7) * 100);
  els.volumeSlider.value = volPct;
  els.volumeVal.textContent = `${volPct}%`;

  els.langSelect.value = cfg.language || 'tr';
  els.autoScroll.checked = cfg.auto_scroll;
  els.unmuteOnShow.checked = cfg.unmute_on_show;
  els.standaloneMode.checked = Boolean(cfg.standalone_mode);
  els.alwaysOpen.checked = cfg.always_open !== false;
  els.pinToHarness.checked = cfg.pin_to_harness !== false;
  els.frameless.checked = cfg.frameless;

  const isStandalone = Boolean(cfg.standalone_mode);
  els.alwaysOpen.disabled = isStandalone;
  els.pinToHarness.disabled = isStandalone;
  if (els.alwaysOpenRow) els.alwaysOpenRow.style.opacity = isStandalone ? '0.45' : '';
  if (els.pinHarnessRow) els.pinHarnessRow.style.opacity = isStandalone ? '0.45' : '';

  els.portChip.textContent = `127.0.0.1:${cfg.port}`;
  applyThemes();
  applyTranslations();
  renderSnippets(cfg.port);
}

function renderStatus(snap) {
  if (!snap) return;
  lastSnap = snap;
  const d = dict();
  els.liveDot.dataset.phase = snap.phase;
  els.phaseText.textContent = d.phases[snap.phase] || snap.phase;

  els.powerSwitch.setAttribute('aria-pressed', String(snap.enabled));
  els.powerLabel.textContent = snap.enabled ? d.autoOn : d.autoOff;

  els.btnOpenLabel.textContent = snap.overlay_visible ? d.focusOverlay : d.openOverlay;

  const count = snap.active_sessions.length;
  els.pinnedVal.textContent = snap.pinned_process || '—';
  els.sessionsVal.textContent = count ? snap.active_sessions.join(', ') : d.none;
  els.footerSessions.textContent = d.activeCount(count);
  els.lastEventVal.textContent = snap.last_event || 'ready';

  if (snap.last_error) {
    setFooter(snap.last_error, 'error');
  }
}

function scheduleSave() {
  if (!cfg) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const saved = await call('save_config', { config: cfg });
    if (saved) {
      cfg = saved;
      const d = dict();
      setFooter(d.applied, 'ok');
      setTimeout(() => {
        if (els.footerMsg.textContent === d.applied) setFooter(d.ready);
      }, 1300);
    }
  }, 160);
}

// Tabs
els.tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    els.tabs.forEach((t) => {
      const active = t.dataset.tab === target;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    els.panels.forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${target}`);
    });
  });
});

// Monitor corners
els.cornerHits.forEach((hit) => {
  hit.addEventListener('click', () => {
    if (!cfg) return;
    cfg.corner = hit.dataset.corner;
    updateMonitorPreview();
    scheduleSave();
  });
});

// Platform (3 platforms only)
els.platformBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!cfg) return;
    cfg.platform = btn.dataset.platform;
    renderConfig();
    scheduleSave();
  });
});

// Language
els.langSelect.addEventListener('change', () => {
  if (!cfg) return;
  cfg.language = els.langSelect.value;
  applyTranslations();
  scheduleSave();
});

// Surface theme
els.surfaceBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!cfg) return;
    cfg.surface_theme = btn.dataset.surface;
    applyThemes();
    scheduleSave();
  });
});

// Accent color
els.accentBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!cfg) return;
    cfg.accent_theme = btn.dataset.accent;
    applyThemes();
    scheduleSave();
  });
});

els.scaleSlider.addEventListener('input', () => {
  if (!cfg) return;
  cfg.scale_percent = Number(els.scaleSlider.value);
  els.scaleVal.textContent = `${cfg.scale_percent}%`;
  updateMonitorPreview();
  scheduleSave();
});

els.debounceSlider.addEventListener('input', () => {
  if (!cfg) return;
  cfg.debounce_ms = Number(els.debounceSlider.value);
  els.debounceVal.textContent = `${(cfg.debounce_ms / 1000).toFixed(2).replace(/\.?0+$/, '')}s`;
  scheduleSave();
});

els.volumeSlider.addEventListener('input', () => {
  if (!cfg) return;
  const pct = Number(els.volumeSlider.value);
  cfg.volume = pct / 100;
  els.volumeVal.textContent = `${pct}%`;
  scheduleSave();
});

['autoScroll', 'unmuteOnShow', 'standaloneMode', 'alwaysOpen', 'pinToHarness', 'frameless'].forEach((id) => {
  const key = id.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
  els[id].addEventListener('change', () => {
    if (!cfg) return;
    cfg[key] = els[id].checked;
    if (id === 'standaloneMode') renderConfig();
    scheduleSave();
  });
});

// Actions
els.powerSwitch.addEventListener('click', async () => {
  const snap = await call('toggle_enabled');
  if (snap) renderStatus(snap);
});

els.btnOpenOverlay.addEventListener('click', async () => {
  els.btnOpenOverlay.disabled = true;
  setFooter(dict().opening);
  const snap = await call('show_overlay', { focus: true });
  els.btnOpenOverlay.disabled = false;
  if (snap) {
    renderStatus(snap);
    if (!snap.last_error) setFooter(dict().visible, 'ok');
  }
});

els.btnHideOverlay.addEventListener('click', async () => {
  const snap = await call('hide_overlay');
  if (snap) {
    renderStatus(snap);
    setFooter(dict().hidden);
  }
});

els.btnNextVideo.addEventListener('click', async () => {
  await call('next_video');
  setFooter(dict().skipped);
});

els.btnSimBusy.addEventListener('click', async () => {
  const snap = await call('simulate_busy');
  if (snap) renderStatus(snap);
});

els.btnSimIdle.addEventListener('click', async () => {
  const snap = await call('simulate_idle');
  if (snap) renderStatus(snap);
});

function wireCopy(btn, pre) {
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.textContent);
      btn.textContent = dict().copied;
      setTimeout(() => {
        btn.textContent = dict().copy;
      }, 1300);
    } catch (_) {}
  });
}
wireCopy(els.btnCopyInstall, els.installSnippet);
wireCopy(els.btnCopyCurl, els.curlSnippet);

async function refreshStatus() {
  if (document.hidden) return;
  const snap = await call('get_status');
  if (snap) renderStatus(snap);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshStatus();
});

async function init() {
  const loaded = await call('get_config');
  if (loaded) {
    cfg = loaded;
    renderConfig();
  }
  setFooter(dict().ready);
  await refreshStatus();
  setInterval(refreshStatus, 800);
}

init();
