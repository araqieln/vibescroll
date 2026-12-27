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

  function setUserPaused(paused) {
    state.userPaused = paused;
    if (state.hudEls) state.hudEls.playBtn.dataset.paused = paused ? '1' : '0';
  }

  function togglePlayPause() {
    const v = state.stageVideo || pickBestVideo();
    if (!v) return;
    if (v.paused) {
      setUserPaused(false);
      safePlayVideo(v);
      showPlayPauseFx(false);
    } else {
      setUserPaused(true);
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

  // Every site keeps what was swiped past until its memory is cleaned up. That happens while the user is
  // watching, not scrolling.
  const TRIM_EVERY = 4;
  // By then the site has finished loading ahead; after many fast swipes a short pause has to do
  const TRIM_AFTER_MS = 4000;

  function scheduleTrim() {
    state.videosSinceTrim++;
    clearTimeout(state.trimTimer);
    if (state.videosSinceTrim < TRIM_EVERY) return;
    state.trimTimer = setTimeout(() => {
      state.videosSinceTrim = 0;
      window.location.href = 'https://vibescroll.internal/trim-memory';
    }, state.videosSinceTrim >= TRIM_EVERY * 3 ? 900 : TRIM_AFTER_MS);
  }

  const MAX_WAITING_SWIPES = 3;
  // The sites send 7 to 10 videos at a time; at the end of such a batch the next one is waited for
  const MAX_WAIT_MS = 4000;
  const nextFrame = () => new Promise((r) => requestAnimationFrame(r));

  /**
   * One swipe. Swipes that come faster than the site can follow wait in line instead of being lost;
   * the line is short, so the feed stops soon after the user does.
   */
  function navigateFeed(direction) {
    if (isReader()) {
      window.scrollBy({ top: Math.sign(direction || 1) * window.innerHeight * 0.8, behavior: 'smooth' });
      return;
    }
    if (state.navigating || state.hidden || hasOpenSiteDialog()) return;
    const dir = direction >= 0 ? 1 : -1;
    if (state.friendsMode) {
      // An opened video repeats; the next one is chosen in the conversation
      if (isChatPage()) scrollChat(dir);
      return;
    }
    if (state.lightFeed) {
      beginSwipe(dir);
      navigateLight(dir);
      return;
    }
    // Turning around drops what was still waiting in the other direction
    const waiting = state.waitingSwipes * dir > 0 ? state.waitingSwipes : 0;
    state.waitingSwipes = Math.max(-MAX_WAITING_SWIPES, Math.min(MAX_WAITING_SWIPES, waiting + dir));
    if (!state.swiping) runSwipes();
  }

  async function runSwipes() {
    state.swiping = true;
    try {
      while (state.waitingSwipes && !state.hidden) {
        const dir = Math.sign(state.waitingSwipes);
        state.waitingSwipes -= dir;
        beginSwipe(dir);
        const moved = await (hostKind() === 'yt' ? swipeYouTube(dir) : swipeFeed(dir));
        if (!moved) state.waitingSwipes = 0;
      }
    } finally {
      state.swiping = false;
      setTimeout(() => { state.peeking = false; }, 300);
      setLoadingIndicator(false);
      if (state.stageVideo?.isConnected) setTimeout(releaseFrame, SWIPE_MS);
    }
  }

  function beginSwipe(dir) {
    scheduleTrim();
    state.lastAdvanceAt = Date.now();
    state.lastTime = 0;
    state.stallTicks = 0;
    state.pendingDirection = dir;
    state.switchingUntil = Date.now() + 450;
    setShareOpen(false);
    if (state.hudEls) {
      state.hudEls.dock.classList.remove('has-pop');
      state.hudEls.statsPop?.classList.remove('open');
    }
  }

  async function swipeYouTube(dir) {
    const start = Date.now();
    const isLate = () => state.hidden || Date.now() - start > MAX_WAIT_MS;
    for (;;) {
      const before = location.pathname;
      // YouTube can jump over several videos at once, so nothing has to wait
      const steps = dir + state.waitingSwipes;
      state.waitingSwipes = 0;
      navigateYtShorts(steps);
      for (let askedAt = Date.now(); location.pathname === before; ) {
        if (isLate()) return false;
        if (Date.now() - start > 250) setLoadingIndicator(true);
        if (Date.now() - askedAt > 300) {
          askedAt = Date.now();
          if (!scrollYtShorts(dir)) clickYtShorts(dir);
        }
        await nextFrame();
      }
      if (!isSponsored(state.stageVideo) || isLate()) return true;
    }
  }

  /** TikTok's cards. They are only ever added at the end, so a number keeps its card even after a redraw. */
  function tiktokCards() {
    return [...document.querySelectorAll('article')];
  }

  /** The next mounted video: `{ video, at }`, where `at` is its card number on TikTok. */
  function nextVideo(from, at, dir) {
    if (hostKind() === 'tt') {
      const cards = tiktokCards();
      for (let i = at + dir; i >= 0 && i < cards.length; i += dir) {
        const video = tiktokMedia(cards[i]);
        if (video) return { video, at: i };
      }
      return null;
    }
    const videos = getOrderedFeedVideos();
    let index = videos.indexOf(from);
    if (index < 0) {
      // Instagram replaced the video on screen: go on from where its list stands
      const middle = window.innerHeight / 2;
      const distance = (v) => {
        const r = (findSingleVideoCard(v) || v).getBoundingClientRect();
        return Math.abs(r.top + r.height / 2 - middle);
      };
      index = videos.reduce((best, v, i) => (best < 0 || distance(v) < distance(videos[best]) ? i : best), -1);
    }
    const video = videos[index + dir];
    return video ? { video, at: -1 } : null;
  }

  /** `tries` counts up: the card right after may be one the site never fills. */
  function askSiteForNext(from, at, dir, tries) {
    if (hostKind() !== 'tt') {
      requestMoreReelsFromSite(from, dir);
      return;
    }
    // While it adds cards TikTok can miss that the list moved; going one card further wakes it up
    const card = tiktokCards()[at + dir * tries];
    if (card) card.scrollIntoView({ block: 'center', behavior: 'instant' });
    else clickNativeSafely(document.querySelector(`[data-e2e="feed-navigation-${dir > 0 ? 'next' : 'prev'}"]`));
  }

  /**
   * Instagram asks for more reels only once the end of its list is in view, and the answer takes seconds.
   * With few left, the list is shown its end for a moment underneath the player.
   */
  async function loadInstagramAhead() {
    const videos = getOrderedFeedVideos();
    const left = videos.length - 1 - videos.indexOf(state.stageVideo);
    if (hostKind() !== 'ig' || left > 6 || Date.now() - state.askedAheadAt < 3500) return;
    const list = findScrollableFeedContainer(state.stageVideo);
    if (!list) return;
    state.askedAheadAt = Date.now();
    await new Promise((r) => setTimeout(r, SWIPE_MS));
    state.peeking = true;
    list.scrollTop = list.scrollHeight;
    await new Promise((r) => setTimeout(r, 120));
    syncSiteViewportToVideo(state.stageVideo);
    // Its answer to the way back takes a moment as well
    setTimeout(() => { state.peeking = false; }, 300);
  }

  async function swipeFeed(dir) {
    let from = state.stageVideo;
    const shown = tiktokCards().findIndex((card) => card.contains(from));
    let at = shown >= 0 ? shown : state.tiktokAt;
    const start = Date.now();
    let askedAt = 0;
    let tries = 0;
    while (Date.now() - start < MAX_WAIT_MS) {
      if (state.hidden || hasOpenSiteDialog()) return false;
      const next = nextVideo(from, at, dir);
      if (next && isSponsored(next.video)) {
        from = next.video;
        at = next.at;
        syncSiteViewportToVideo(from);
        askedAt = 0;
        tries = 0;
      } else if (next) {
        const hurry = state.waitingSwipes !== 0;
        state.tiktokAt = next.at;
        transitionToVideo(next.video, dir, true, hurry);
        // The site has to be moved along, or it does not load the one after this
        syncSiteViewportToVideo(next.video);
        if (dir > 0) loadInstagramAhead();
        if (hurry) await new Promise((r) => setTimeout(r, SWIPE_MS_HURRY - 20));
        return true;
      } else if (Date.now() - askedAt > 350) {
        holdFrame(from);
        state.peeking = true;
        tries = (tries % 3) + 1;
        askSiteForNext(from, at, dir, tries);
        askedAt = Date.now();
      }
      if (Date.now() - start > 250) setLoadingIndicator(true);
      await nextFrame();
    }
    return false;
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
        // The arrows of a photo post, or the end of dragging it sideways
        if (ev.composedPath()[0].closest?.('button') || Date.now() - (ev.target.draggedAt || 0) < 300) return;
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
        (state.stageVideo || state.lightEnded) &&
        !hasOpenSiteDialog() &&
        (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')
      ) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        navigateFeed(ev.key === 'ArrowDown' ? 1 : -1);
      } else if (ev.isTrusted && isPhoto(state.stageVideo) && /^Arrow(Left|Right)$/.test(ev.key)) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        state.stageVideo.stepPhoto(ev.key === 'ArrowRight' ? 1 : -1);
      }
    },
    true
  );

  document.addEventListener(
    'wheel',
    (ev) => {
      if (isAuthOrGatePage() || !(state.stageVideo || state.lightEnded) || hasOpenSiteDialog()) return;
      // Block native site wheel handlers completely so a single notch never double-skips
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();

      if (isPhoto(state.stageVideo) && Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) {
        if (Math.abs(ev.deltaX) >= 8 && Date.now() - state.wheelLastAt > 260) {
          state.wheelLastAt = Date.now();
          state.stageVideo.stepPhoto(Math.sign(ev.deltaX));
        }
        return;
      }
      let dy = ev.deltaY;
      if (ev.deltaMode === 1) dy *= 32;
      else if (ev.deltaMode === 2) dy *= window.innerHeight;
      if (Math.abs(dy) < 4) return;

      const now = Date.now();
      // A wheel notch arrives as one big step and always counts; the pause only catches doubled events
      if (Math.abs(dy) >= 80) {
        if (now - state.wheelLastAt < 40) return;
        state.wheelLastAt = now;
        state.wheelAccum = 0;
        navigateFeed(dy > 0 ? 1 : -1);
        return;
      }
      // Touchpads send a stream of small steps that runs on after the finger has left.
      // Reset accumulator on pause or direction reversal for crisp back-and-forth control
      if (now - state.wheelLastAt > 180 || (state.wheelAccum !== 0 && Math.sign(dy) !== Math.sign(state.wheelAccum))) {
        state.wheelAccum = 0;
      }
      state.wheelLastAt = now;
      state.wheelAccum += dy;

      if (Math.abs(state.wheelAccum) >= 35) {
        const dir = state.wheelAccum > 0 ? 1 : -1;
        state.wheelAccum = 0;
        if (now - state.lastAdvanceAt >= 220) navigateFeed(dir);
      }
    },
    { passive: false, capture: true }
  );

