  // Saver mode's player: one nearly empty page that plays the video files directly, so nothing has to load
  // between two videos.

  function isLightPlayer() {
    return state.lightFeed && location.pathname === '/robots.txt';
  }

  function lightIndex() {
    const id = state.stageVideo?.dataset.light;
    return state.light.queue.findIndex((it) => it.id === id);
  }

  function lightItem() {
    return state.light.queue[lightIndex()] || null;
  }

  function lightSend(path, params) {
    window.location.href = `https://vibescroll.internal/${path}?${new URLSearchParams(params || {})}`;
  }

  function syncLight(next) {
    const last = state.light;
    state.light = next;
    if (isLightPlayer()) {
      buildLightFeed();
      const shown = lightItem();
      // The player keeps its own place, except when the list starts over or something new ends the wait
      const arrived = state.lightEnded && next.current && next.queue.length > last.queue.length;
      if (!shown || arrived || next.visit !== last.visit) {
        showLightVideo(next.current);
      }
      loadLightAround(lightIndex());
      if (state.lightWaiting && lightIndex() < next.queue.length - 1) {
        state.lightWaiting = false;
        goToLight(lightIndex() + 1, 1);
      }
      renderLightEnd();
    }
  }

  function buildLightFeed() {
    if (!document.body) return;
    let feed = document.getElementById('vibescroll-light-feed');
    if (!feed) {
      document.body.textContent = '';
      document.body.style.margin = '0';
      document.documentElement.style.overflow = 'hidden';
      feed = domEl('main', { id: 'vibescroll-light-feed' });
      document.body.appendChild(feed);
    }
    const old = new Map([...feed.children].map((card) => [card.dataset.light, card]));
    let before = feed.firstChild;
    for (const it of state.light.queue) {
      let card = old.get(it.id);
      old.delete(it.id);
      if (!card) {
        card = domEl('section', { 'data-light': it.id }, [createLightVideo(it.id)]);
        card.style.cssText = 'height:100vh;overflow:hidden';
      }
      // Moving a card would interrupt its video, so only cards out of place are touched
      if (card === before) before = before.nextSibling;
      else feed.insertBefore(card, before);
    }
    for (const [id, card] of old) {
      if (state.stageVideo?.dataset.light !== id) card.remove();
    }
  }

  function createLightVideo(id) {
    const video = domEl('video', { 'data-light': id, playsinline: '', loop: '', preload: 'none' });
    video.addEventListener('error', () => onLightVideoError(video));
    return video;
  }

  /** The video of an entry, or its photo stage. */
  function lightVideo(id) {
    return [...document.querySelectorAll('#vibescroll-light-feed > section')].find((card) => card.dataset.light === id)?.firstElementChild || null;
  }

  /** That an entry holds photos is known only once its address arrives. */
  function usePhotoStage(video) {
    const stage = createPhotoStage();
    stage.dataset.light = video.dataset.light;
    const shown = video === state.stageVideo;
    video.replaceWith(stage);
    if (shown) transitionToVideo(stage, 1, false, false);
    return stage;
  }

  /** Loads the neighbours ahead of time and frees everything further away. */
  function loadLightAround(index) {
    state.light.queue.forEach((it, i) => {
      let video = lightVideo(it.id);
      if (!video) return;
      const near = index >= 0 && i >= index - 1 && i <= index + 2;
      if (it.photos.length) {
        if (!isPhoto(video)) video = usePhotoStage(video);
        if (near !== video.readyState > 0) {
          video.setPhotos(near ? it.photos : [], it.src);
          if (video === state.stageVideo) safePlayVideo(video);
        }
        return;
      }
      if (near && it.src && !video.getAttribute('src')) {
        if (it.poster) video.poster = it.poster;
        video.preload = 'auto';
        video.src = it.src;
        if (video === state.stageVideo) safePlayVideo(video);
      } else if (!near && video.getAttribute('src')) {
        video.removeAttribute('src');
        video.load();
      }
    });
  }

  function showLightVideo(id) {
    const video = id && lightVideo(id);
    if (!video) {
      state.lightEnded = true;
      clearStage();
      return;
    }
    state.lightEnded = false;
    if (video !== state.stageVideo) transitionToVideo(video, 1, false, false);
  }

  function navigateLight(direction) {
    const last = state.light.queue.length - 1;
    if (state.lightEnded) {
      if (direction < 0 && last >= 0) goToLight(last, -1);
      return;
    }
    const target = lightIndex() + direction;
    if (target < 0) return;
    if (target > last) {
      // The video on screen repeats until the site has sent more
      if (!state.lightWaiting) lightSend('light-end');
      state.lightWaiting = true;
      setLoadingIndicator(true);
      return;
    }
    goToLight(target, direction);
  }

  function goToLight(index, direction) {
    const it = state.light.queue[index];
    const video = lightVideo(it.id);
    if (!video) return;
    const animate = Boolean(state.stageVideo);
    state.lightEnded = false;
    state.light.current = it.id;
    if (video.currentTime > 0) video.currentTime = 0;
    loadLightAround(index);
    transitionToVideo(video, direction, animate, false);
    renderLightEnd();
    lightSend('light-at', { id: it.id });
  }

  function onLightVideoError(video) {
    const it = state.light.queue.find((q) => q.id === video.dataset.light);
    if (!it?.src || !video.getAttribute('src')) return;
    it.src = '';
    video.removeAttribute('src');
    lightSend('light-broken', { id: it.id });
  }

  /** Shown when there is no video to play. */
  function renderLightEnd() {
    let host = document.getElementById('vibescroll-light-end');
    if (!state.lightEnded) {
      host?.remove();
      return;
    }
    if (state.light.syncing) {
      // The first videos are on their way
      host?.remove();
      if (!state.splashVisible && !state.hidden) showSplash();
      return;
    }
    dismissSplash(true);
    setLoadingIndicator(false);
    updateProgressBar();
    if (!host) {
      host = domEl('div', { id: 'vibescroll-light-end' });
      host.style.cssText = 'position:fixed;inset:0;z-index:2147483640';
      appendStyle(host.attachShadow({ mode: 'open' }), `
        .box { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
          padding: 24px; box-sizing: border-box; text-align: center; background: #0b0b0e; color: #f4f4f5;
          font-family: "Segoe UI", system-ui, sans-serif; }
        img { width: 84px; height: 84px; object-fit: contain; margin-bottom: 8px; }
        h1 { margin: 0; font-size: 17px; font-weight: 650; }
        p { margin: 0; font-size: 13px; color: #a1a1aa; max-width: 260px; }
        .row { display: flex; gap: 8px; margin-top: 14px; }
        button { all: unset; padding: 8px 16px; border-radius: 999px; font-size: 13px; font-weight: 600; cursor: pointer;
          background: rgba(255, 255, 255, 0.1); }
        button:hover { background: rgba(255, 255, 255, 0.18); }
        button:focus-visible { outline: 2px solid #22c55e; outline-offset: 2px; }
      `);
      document.body.appendChild(host);
    }
    const refresh = domEl('button', { type: 'button', text: tHud('lightRefresh') });
    refresh.addEventListener('click', () => lightSend('reload-pane'));
    const box = domEl('div', { class: 'box' }, [
      domEl('img', { src: state.logoDataUri, alt: '' }),
      domEl('h1', { text: tHud('lightEmpty') }),
      domEl('p', { text: tHud('lightEmptySub') }),
      domEl('div', { class: 'row' }, [refresh]),
    ]);
    host.shadowRoot.querySelector('.box')?.remove();
    host.shadowRoot.appendChild(box);
  }

