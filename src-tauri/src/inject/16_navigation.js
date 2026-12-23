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

