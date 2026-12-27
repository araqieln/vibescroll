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

  function stripVideoClasses(v) {
    if (!v) return;
    v.classList.remove('vs-stage-video', 'vs-stage-top', 'vs-stage-leaving', 'vs-stage-animating');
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

  /** A photo stage on TikTok is ours: gone once it has left the screen. */
  function dropPhoto(v) {
    if (!isPhoto(v)) return;
    v.pause();
    if (hostKind() === 'tt') v.remove();
  }

  function hasRenderableVideo(v) {
    return v && v.isConnected && (v.videoWidth > 0 || v.readyState >= 2);
  }

  // Looking further down Instagram's list makes it pause the video on screen, although that never left it
  if (hostKind() === 'ig') {
    const pause = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.pause = function () {
      if (!state.peeking || this !== state.stageVideo) pause.call(this);
    };
  }

  // The sites glide to the next video and ignore everything until they arrive. The player animates by itself,
  // so underneath it they may jump.
  function makeSiteScrollInstant() {
    for (const [owner, names] of [[Element.prototype, ['scrollTo', 'scrollBy', 'scrollIntoView']], [window, ['scrollTo', 'scrollBy']]]) {
      for (const name of names) {
        const original = owner[name];
        owner[name] = function (first, ...rest) {
          const instant = first && typeof first === 'object' ? { ...first, behavior: 'instant' } : first;
          return arguments.length ? original.call(this, instant, ...rest) : original.call(this);
        };
      }
    }
  }
  if (hostKind() === 'tt' || hostKind() === 'yt') makeSiteScrollInstant();

  // Keep Instagram/TikTok's IntersectionObserver locked onto the exact staged video
  // by centering its non-fixed parent reel card in the underlying feed viewport.
  function syncSiteViewportToVideo(video) {
    if (!video || !video.isConnected || hostKind() === 'yt' || hostKind() === 'fr' || state.friendsMode) return;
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
    const chatsHost = document.getElementById('vibescroll-chats-host');
    const backHost = document.getElementById('vibescroll-back-host');
    const playFx = document.getElementById('vibescroll-play-fx');
    const loader = document.getElementById('vibescroll-loader');
    const lightEndHost = document.getElementById('vibescroll-light-end');
    if (lightEndHost) keepNodes.add(lightEndHost);
    const heldFrame = document.getElementById('vibescroll-held-frame');
    if (heldFrame) keepNodes.add(heldFrame);
    if (hudHost) keepNodes.add(hudHost);
    if (topHost) keepNodes.add(topHost);
    if (state.menuHost) keepNodes.add(state.menuHost);
    if (splashHost) keepNodes.add(splashHost);
    if (chatsHost) keepNodes.add(chatsHost);
    const chatCover = document.getElementById('vibescroll-chat-cover');
    if (chatCover) keepNodes.add(chatCover);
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
        node === chatsHost ||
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

  /** Wide, square and 4:5 videos would lose their sides if they filled the tall window. */
  function wouldBeCut(video) {
    return video.videoWidth / video.videoHeight > (window.innerWidth / window.innerHeight) * 1.15;
  }

  function fitVideo(video) {
    if (video?.videoWidth) video.toggleAttribute('data-vs-fit', wouldBeCut(video));
  }
  // The size arrives after the video is on screen, and the sites reuse one element for several videos
  for (const name of ['loadedmetadata', 'resize']) {
    document.addEventListener(name, (ev) => { if (ev.target instanceof HTMLVideoElement) fitVideo(ev.target); }, true);
  }

  /** The site's own preview picture instead of a black screen until the first frame arrives. */
  function showCoverWhileLoading(video) {
    if (video.readyState >= 2 || video.poster) return;
    let cover = '';
    if (hostKind() === 'tt') cover = tiktokItem(video)?.video?.cover || '';
    if (hostKind() === 'ig') {
      const pictures = [...(findSingleVideoCard(video)?.querySelectorAll('img') || [])];
      cover = pictures.find((img) => img.naturalHeight >= 400 && img.naturalHeight > img.naturalWidth)?.src || '';
    }
    if (cover) video.poster = cover;
  }

  /** Keeps the last picture on screen: Instagram can remove the video while it loads more. */
  function holdFrame(video) {
    if (document.getElementById('vibescroll-held-frame') || !video?.videoWidth || isPhoto(video)) return;
    const canvas = domEl('canvas', { id: 'vibescroll-held-frame', width: video.videoWidth, height: video.videoHeight });
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483629;pointer-events:none;background:#000';
    canvas.style.objectFit = wouldBeCut(video) ? 'contain' : 'cover';
    canvas.getContext('2d').drawImage(video, 0, 0);
    document.body.appendChild(canvas);
  }

  function releaseFrame() {
    document.getElementById('vibescroll-held-frame')?.remove();
  }

  function preloadNeighborVideos(current) {
    if (state.friendsMode) return; // only the opened video plays
    if (hostKind() === 'fr') return; // loadLightAround does it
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
    if (isReader() || isChatPage()) return null;
    if (hostKind() === 'yt') {
      const ytActive =
        document.querySelector('ytd-reel-video-renderer[is-active] video.html5-main-video') ||
        document.querySelector('#shorts-player video.html5-main-video') ||
        document.querySelector('ytd-shorts video');
      if (ytActive && hasRenderableVideo(ytActive)) {
        return ytActive;
      }
    }

    if (hostKind() === 'tt' && !state.stageVideo) {
      // The feed can begin with a photo post
      const first = document.querySelector('article');
      const media = first && tiktokMedia(first);
      if (isPhoto(media)) return media;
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

