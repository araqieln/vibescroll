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
    if (isPhoto(state.stageVideo)) state.stageVideo.pause();
    syncHudIcons();
  }

  function resumePlayback(unmute) {
    state.hidden = false;
    state.navigating = false;
    endLeaving();
    setUserPaused(false);
    if (typeof unmute === 'boolean') {
      state.unmuteOnShow = unmute;
    }
    ensureTopSwitcher();
    ensureBottomDock();
    refreshStageIfNeeded();
    const v = state.stageVideo || pickBestVideo();
    if (!v) {
      if (isReader() || isChatPage()) return;
      if (!isAuthOrGatePage()) showSplash();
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
      if (isReader() || isChatPage()) return;
      if (isPhoto(state.stageVideo) || (state.peeking && el !== state.stageVideo)) {
        // A photo post brings its own music, and a look ahead must not start another video
        el.pause();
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

  // The site paused the video on screen, not the user: go on at once
  document.addEventListener(
    'pause',
    (ev) => {
      const v = ev.target;
      if (v !== state.stageVideo || v.ended || state.hidden || state.userPaused || hostKind() === 'yt') return;
      setTimeout(() => {
        if (v !== state.stageVideo || !v.paused || Date.now() - state.resumedAt < 700) return;
        state.resumedAt = Date.now();
        safePlayVideo(v);
      }, 30);
    },
    true
  );

  document.addEventListener(
    'loadeddata',
    (ev) => {
      const el = ev.target;
      if (el && el.tagName === 'VIDEO' && !state.hidden && !isAuthOrGatePage()) {
        if (!state.stageVideo) {
          transitionToVideo(pickBestVideo() || el, 1, false, false);
        } else if (el === state.stageVideo && !state.userPaused) {
          safePlayVideo(el);
        }
      }
    },
    true
  );

  // The tabs belong to the window, not to the page: they are there before the page is
  function mountTabs() {
    ensureStageStyle();
    ensureTopSwitcher();
    ensureBottomDock();
    if (state.friendsMode) renderChatBar();
  }
  if (document.documentElement) mountTabs();
  else {
    const rootObs = new MutationObserver(() => {
      if (!document.documentElement) return;
      rootObs.disconnect();
      mountTabs();
    });
    rootObs.observe(document, { childList: true });
  }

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
    document.documentElement?.classList.toggle('vs-gate', isAuthOrGatePage() && !isReader());
    if (state.splashVisible) mountSplashIfNeeded();
    ensureStageStyle();
    ensureDomObserver();
    ensureTopSwitcher();
    ensureBottomDock();
    refreshStageIfNeeded();
    syncDialogVisibility();
    tryDismissSplashIfReady();
  }

  if (isLightPlayer()) {
    const ready = () => {
      lightSend('light-ready');
      // A page still loading can swallow a message; without this one the list stays empty for good
      setTimeout(() => {
        if (!state.light.queue.length && !state.light.syncing) lightSend('light-ready');
      }, 2000);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
    else ready();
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
    if (isReader()) maintainReader();
    if (state.friendsMode) maintainChats();
    const earlyBoot = Date.now() - state.bootAt < 5000 || state.splashVisible;
    if (earlyBoot || state.dialogWasOpen || state.commentsMode || Date.now() < state.dmGraceUntil || tick % 3 === 0) {
      syncDialogVisibility();
    }
    if (earlyBoot || tick % 8 === 0) {
      maintain();
    }

    if (state.hidden || state.animating || hasOpenSiteDialog()) return;
    const v = state.stageVideo;
    if (!v || !v.isConnected) {
      if (!state.swiping) refreshStageIfNeeded();
      return;
    }
    if (!state.swiping) releaseFrame();

    if (hostKind() === 'yt' && location.pathname.startsWith('/shorts/')) {
      if (state.lastYtPath && state.lastYtPath !== location.pathname) {
        state.lastYtPath = location.pathname;
        state.lastTime = 0;
        state.stallTicks = 0;
        if (state.hudEls) {
          state.hudEls.likeBtn.classList.remove('liked');
          state.hudEls.saveBtn.classList.remove('saved');
        }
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

    rememberShort();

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

    if ((loopedBack || ended) && !state.swiping) {
      navigateFeed(1);
    }
  }, 400);

  // The app shows this page in place of the last one only once there is something to see
  const drawn = () => requestAnimationFrame(() => requestAnimationFrame(() => { window.__VIBESCROLL__.drawn = true; }));
  if (document.documentElement) drawn();
  else document.addEventListener('readystatechange', drawn, { once: true });

  window.__VIBESCROLL__ = {
    pauseAndMute,
    // Another tab has taken the place of this page
    parked: endLeaving,
    resumePlayback,
    showSplash,
    dismissSplash,
    nextVideo: () => navigateFeed(1),
    navigate: (dir) => navigateFeed(dir >= 0 ? 1 : -1),
    // Game Mode wheel: a video the user paused stays put, so scrolling in other apps is safe
    globalWheel: (dir) => {
      if (!state.userPaused) navigateFeed(dir >= 0 ? 1 : -1);
    },
    // Click-through mode: the app asks whether the mouse belongs to the player at this point of the page
    takesMouse: (fx, fy) => takesMouse(fx * window.innerWidth, fy * window.innerHeight),
    wheelOver(dir) {
      if (isReader()) scrollReader(dir);
      else if (isChatPage()) scrollChat(dir);
      else navigateFeed(dir);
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
      if (typeof patch.isAudioOwner === 'boolean') state.isAudioOwner = patch.isAudioOwner;
      if (typeof patch.aiMode === 'boolean') state.aiMode = patch.aiMode;
      if (typeof patch.updateReady === 'boolean') state.updateReady = patch.updateReady;
      if (typeof patch.saverMode === 'boolean') state.saverMode = patch.saverMode;
      if (typeof patch.skipAds === 'boolean') state.skipAds = patch.skipAds;
      if (typeof patch.clickThrough === 'boolean') state.clickThrough = patch.clickThrough;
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
      if (patch.chats) state.chats = patch.chats;
      if (patch.light) syncLight(patch.light);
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
