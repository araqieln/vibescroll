  function ensureStageStyle() {
    const target = document.head || document.documentElement;
    syncHudZoom();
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
    host.style.zIndex = '2147483643'; // the tabs stay in sight above it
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

  /** Covers a page that is already on screen. */
  function fadeInSplash() {
    if (state.splashVisible) return;
    showSplash();
    state.splashFade = document.getElementById('vibescroll-splash-host')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' });
  }

  /** Another tab was clicked: the tabs answer at once, and this page stays until the other one can be seen. */
  function leaveFor(id) {
    state.leavingTo = id;
    pauseAndMute();
    renderTopSwitcher();
    // A tab that is still loaded is there before the curtain would be
    state.leaveTimer = setTimeout(fadeInSplash, 130);
    window.location.href = `https://vibescroll.internal/set-platform?p=${id}`;
  }

  function endLeaving() {
    if (!state.leavingTo) return;
    clearTimeout(state.leaveTimer);
    state.leavingTo = '';
    dismissSplash(true);
    const host = document.getElementById('vibescroll-splash-host');
    if (host) host.style.display = 'none';
    renderTopSwitcher();
  }

  function showSplash() {
    state.splashFade?.cancel();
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

    if (state.splashConfirmTimer) return;
    state.splashConfirmTimer = setTimeout(() => {
      state.splashConfirmTimer = null;
      if (!state.splashVisible) return;
      const cur = state.stageVideo;
      if (!cur || !isVideoTrulyPlaying(cur)) return;
      markPathForVideos([cur]);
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

