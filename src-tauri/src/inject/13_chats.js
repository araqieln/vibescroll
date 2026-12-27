  // Friends: the site's own message page, scaled to the pane. Only what a small window needs is added: a strip
  // with the tabs and the choice of site, more room for the conversation, and the opened video on the whole pane.
  // Where a site renames its parts, its page simply stays as it is.
  const CHAT_ZOOM = 0.75;
  const CHAT_FAILSAFE_MS = 6000;
  const CHAT_SITES = [
    { id: 'instagram', kind: 'ig', label: 'Instagram', url: 'https://www.instagram.com/direct/inbox/' },
    { id: 'tiktok', kind: 'tt', label: 'TikTok', url: 'https://www.tiktok.com/messages' },
  ];

  const chatSite = () => CHAT_SITES.find((s) => s.kind === hostKind());

  function isChatVideo() {
    return state.friendsMode && /^\/(?:@?[\w.-]+\/)?(?:reels?|p|tv|video|photo)\/[\w-]+/.test(location.pathname);
  }

  function isChatPage() {
    return state.friendsMode && !isChatVideo();
  }

  function openChats(site) {
    if (state.navigating) return;
    state.navigating = true;
    state.chatGoing = site.kind;
    renderChatBar();
    fadeInSplash();
    // A page being left is not painted again and falls back to its last picture. That one has to show the
    // finished curtain, not a step of its animation.
    const go = () => setTimeout(() => { window.location.href = site.url; }, 60);
    const painted = () => requestAnimationFrame(() => requestAnimationFrame(go));
    if (state.splashFade) state.splashFade.finished.then(painted, painted);
    else go();
  }

  const COVER_MS = 160;

  /** Black over the page while the site builds or removes its own window. */
  function chatCover() {
    document.getElementById('vibescroll-chat-cover')?.remove();
    const cover = domEl('div', { id: 'vibescroll-chat-cover' });
    cover.style.cssText = 'position:fixed;inset:0;z-index:2147483642;overflow:hidden;background:#000';
    document.documentElement.appendChild(cover);
    return cover;
  }

  function liftCover(cover) {
    setLoadingIndicator(false);
    const fade = cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: COVER_MS, easing: 'ease-out', fill: 'forwards' });
    fade.onfinish = () => cover.remove();
  }

  /** Calls `done` as soon as `ready` holds, looking once per frame, or after `limit` ms. */
  function whenReady(ready, limit, done) {
    const start = performance.now();
    const look = () => {
      if (ready() || performance.now() - start > limit) done();
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }

  /** The clicked picture grows to the size of the pane and gives way to the video once that plays. */
  function coverOpening() {
    if (document.getElementById('vibescroll-chat-cover')) return;
    const cover = chatCover();
    // TikTok's window stands at once, Instagram's needs a moment in which the conversation may fade
    const fades = hostKind() === 'ig';
    const thumb = state.chatThumb;
    state.chatThumb = null;
    state.chatHoldUntil = Date.now() + 120;
    if (fades) cover.animate([{ background: 'rgba(0, 0, 0, 0)' }, { background: '#000' }], { duration: 120 });
    if (thumb && Date.now() - thumb.at < 3000) {
      const { innerWidth: w, innerHeight: h } = window;
      const ratio = thumb.ratio || 9 / 16;
      const whole = ratio > (w / h) * 1.15; // same rule as wouldBeCut
      const width = whole ? w : Math.max(w, h * ratio);
      const height = width / ratio;
      const img = domEl('img', { src: thumb.src, alt: '' });
      img.style.cssText = `position:absolute;left:${(w - width) / 2}px;top:${(h - height) / 2}px;width:${width}px;height:${height}px;object-fit:cover;transform-origin:0 0`;
      cover.appendChild(img);
      const from = `translate(${thumb.x - (w - width) / 2}px, ${thumb.y - (h - height) / 2}px) scale(${thumb.w / width}, ${thumb.h / height})`;
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!still) img.animate([{ transform: from }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }
    setLoadingIndicator(true);
    const start = Date.now();
    // A photo post never plays; the site's own window is shown then
    const isPhotoPost = () => Date.now() - start > 1800 && !document.querySelector('video');
    // TikTok changes the address only after its window is there
    const isGone = () => !isChatVideo() && Date.now() - start > 1500;
    whenReady(() => isVideoTrulyPlaying(state.stageVideo) || isPhotoPost() || isGone(), 6000, () => {
      // On the way back coverReturning takes over
      if (cover.isConnected && !cover.dataset.returning) liftCover(cover);
    });
  }

  /** The way back: the conversation is shown only once it has its place and size again. */
  function coverReturning() {
    const cover = document.getElementById('vibescroll-chat-cover') || chatCover();
    cover.dataset.returning = '1';
    maintainChats();
    let frames = 0;
    whenReady(() => document.documentElement.classList.contains('vs-chats') && ++frames > 3, 1500, () => liftCover(cover));
  }

  /** Both sites put an opened video on top of the conversation as a step of its own. */
  function closeChatVideo() {
    const video = state.stageVideo;
    video?.pause();
    chatCover().animate([{ opacity: 0 }, { opacity: 1 }], { duration: 110, easing: 'ease-out', fill: 'forwards' })
      .onfinish = () => history.back();
  }

  /** The picture of the message that was clicked, and where it is. */
  function findThumb(target) {
    const shared = target.closest('[data-e2e="dm-new-shared-video"]');
    const at = (el, src, ratio) => {
      const r = el.getBoundingClientRect();
      return { src, ratio, x: r.left, y: r.top, w: r.width, h: r.height, at: Date.now() };
    };
    if (shared) {
      const box = [shared, ...shared.querySelectorAll('div')].find((el) => getComputedStyle(el).backgroundImage.startsWith('url('));
      const src = box && getComputedStyle(box).backgroundImage.match(/^url\("(https:[^"]+)"\)/)?.[1];
      if (!src) return null;
      const thumb = at(box, src, box.clientWidth / box.clientHeight);
      const picture = new Image();
      picture.onload = () => { thumb.ratio = picture.naturalWidth / picture.naturalHeight; };
      picture.src = src;
      return thumb;
    }
    const pictures = [...(target.closest('[role="group"], [role="button"]')?.querySelectorAll('img') || [])];
    if (target.tagName === 'IMG') pictures.push(target);
    const img = pictures.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    return img?.clientHeight >= 90 ? at(img, img.currentSrc || img.src, img.naturalWidth / img.naturalHeight) : null;
  }

  function watchChatSteps() {
    let wasVideo = isChatVideo();
    const step = () => {
      const video = isChatVideo();
      if (video === wasVideo) return;
      wasVideo = video;
      if (video) coverOpening();
      else coverReturning();
    };
    for (const name of ['pushState', 'replaceState']) {
      const original = History.prototype[name];
      History.prototype[name] = function (...args) {
        const result = original.apply(this, args);
        step();
        return result;
      };
    }
    window.addEventListener('popstate', step);
    // Remembered when the button goes down, so TikTok's picture has its size by the time of the click
    document.addEventListener('pointerdown', (ev) => {
      if (isChatPage()) state.chatThumb = findThumb(ev.target);
    }, true);
    document.addEventListener('click', (ev) => {
      if (isChatPage() && ev.target.closest('[data-e2e="dm-new-shared-video"]')) coverOpening();
    }, true);
    // The site's boxes get their place before they are painted, not a moment later
    let waiting = false;
    new MutationObserver(() => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(() => {
        waiting = false;
        maintainChats();
      });
    }).observe(document, { childList: true, subtree: true });
  }

  /** The page is built for the full height of the window; the strip takes its share from every box that has it. */
  function makeRoomForStrip() {
    const full = window.innerHeight - 1;
    const visit = (el) => {
      for (const child of el.children) {
        if (child.id.startsWith('vibescroll-')) continue;
        if (!child.hasAttribute('data-vs-tall')) {
          const r = child.getBoundingClientRect();
          // A box somewhat lower can still hold one of full height
          if (r.height < full * 0.8 || r.height > full + 4 || r.width < 40) continue;
          const { maxHeight } = getComputedStyle(child);
          // The second one kept a place for Instagram's bar at the bottom
          if (r.height >= full || /^calc\(100% - \d+px\)$/.test(maxHeight)) child.setAttribute('data-vs-tall', getComputedStyle(child).position === 'fixed' ? 'fixed' : '1');
        }
        visit(child);
      }
    };
    visit(document.body);
  }

  /** TikTok's menu and list leave no room for the conversation: the menu goes, the list keeps its pictures. */
  function narrowTiktokList() {
    let drawer = document.querySelector('[data-e2e="dm-new-conversation-list"]');
    while (drawer && getComputedStyle(drawer).position !== 'fixed') drawer = drawer.parentElement;
    const menu = drawer?.parentElement;
    const column = menu?.parentElement;
    if (!column || column === document.body) return;
    drawer.setAttribute('data-vs-chat', 'list');
    menu.setAttribute('data-vs-chat', 'menu');
    column.setAttribute('data-vs-chat', 'column');
    for (const el of column.parentElement.children) {
      if (el !== column) el.setAttribute('data-vs-chat', 'talk');
    }
    // Between the drawer and a picture everything that is not on the way is text
    for (let el = document.querySelector('[data-e2e="dm-new-conversation-list"]'); el !== drawer; el = el.parentElement) {
      el.setAttribute('data-vs-chat', 'inner');
      for (const other of el.parentElement.children) {
        if (other !== el) other.setAttribute('data-vs-chat', 'gone');
      }
    }
    for (const row of drawer.querySelectorAll('[data-e2e="dm-new-conversation-item"]')) {
      if (!row.title) row.title = row.querySelector('[data-e2e="dm-new-conversation-nickname"]')?.textContent.trim() || '';
      for (let el = row.parentElement; el !== drawer && !el.hasAttribute('data-vs-chat'); el = el.parentElement) el.setAttribute('data-vs-chat', 'inner');
      // The count of unread messages stands in the text, so a dot takes its place
      const texts = [...row.querySelectorAll('span, div, p')].filter((el) => !el.children.length);
      row.toggleAttribute('data-vs-new', texts.some((el) => /^\d{1,3}\+?$/.test(el.textContent.trim())));
      for (let el = row.querySelector('img'); el && el !== row; el = el.parentElement) {
        if (el.clientWidth <= 60 && el.parentElement.clientWidth > 60) el.setAttribute('data-vs-face', '1');
        else if (el.clientWidth > 60) el.setAttribute('data-vs-chat', 'middle');
        for (const other of el.parentElement.children) {
          if (other !== el && !other.querySelector('img') && other.tagName !== 'IMG') other.setAttribute('data-vs-chat', 'gone');
        }
      }
    }
  }

  /** Instagram's bar at the bottom leads out of the messages; the tabs above do that already. */
  function hideInstagramBar() {
    let bar = document.querySelector('a[href="/explore/"], a[href^="/explore/?"]');
    while (bar?.parentElement && bar.getBoundingClientRect().width < window.innerWidth * 0.9) bar = bar.parentElement;
    if (!bar || bar === document.body || bar.querySelector('[role="main"]')) return;
    if (bar.getBoundingClientRect().height > 100) return;
    // Its boxes, up to the one that also holds the page
    while (bar.parentElement !== document.body && !bar.parentElement.querySelector('[role="main"]')) bar = bar.parentElement;
    bar.setAttribute('data-vs-chat', 'gone');
    for (const el of bar.parentElement.children) {
      if (el.querySelector('[role="main"]')) el.setAttribute('data-vs-tall', '1');
    }
  }

  /** Call, video call and details at the right end of a conversation's title. Found by place and size, as their names change with the language. */
  function hideInstagramCalls() {
    if (!location.pathname.startsWith('/direct/t/')) return;
    for (const el of document.querySelectorAll('[role="main"] [role="button"]:not([data-vs-chat])')) {
      const r = el.getBoundingClientRect();
      const isIcon = r.width >= 34 && r.width <= 48 && Math.abs(r.width - r.height) < 4;
      if (isIcon && r.top >= 68 && r.bottom < 136 && r.right > window.innerWidth - 150 && el.querySelector('svg') && !el.querySelector('img')) {
        el.setAttribute('data-vs-chat', 'gone');
      }
    }
  }

  /** Wheel notches of click-through mode do not reach the page, so what lies under the mouse is moved for it. */
  function scrollChat(dir) {
    const { x, y } = state.mouseAt || { x: window.innerWidth * 0.7, y: window.innerHeight / 2 };
    let el = document.elementFromPoint(x, y);
    while (el && !(el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    el?.scrollBy({ top: dir * 160, behavior: 'smooth' });
  }

  /** Left in the strip: the two sites, or the way back from a video. */
  function renderChatBar() {
    let host = document.getElementById('vibescroll-chats-host');
    if (!host) {
      host = domEl('div', { id: 'vibescroll-chats-host' });
      host.style.cssText = 'position:fixed;left:10px;top:10px;z-index:2147483644';
      appendStyle(host.attachShadow({ mode: 'open' }), `
        ${PILL_CSS}
        button.tab-btn { position: relative; height: 24px; box-sizing: border-box; display: grid; place-items: center; }
        button.site { padding: 0 9px; }
        button.site[aria-pressed="true"] { color: #fff; background: rgba(255, 255, 255, 0.16); }
        button:focus-visible { outline: 2px solid var(--vs-accent, #f472b6); }
        svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
        .new::after { content: ""; position: absolute; top: 1px; right: 3px; width: 7px; height: 7px; border-radius: 50%; background: #ef4444; }
      `);
      host.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      document.documentElement.appendChild(host);
    }
    host.style.setProperty('--vs-accent', state.accentHex);
    const video = isChatVideo();
    const shown = state.chatGoing || hostKind();
    const key = JSON.stringify([video, shown, state.chats, state.language]);
    if (host.dataset.key === key) return;
    host.dataset.key = key;
    const button = (attrs, children, act) => {
      const b = domEl('button', { type: 'button', ...attrs }, children);
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        act();
      });
      return b;
    };
    const icons = {
      ig: [svgEl('rect', { x: 3, y: 3, width: 18, height: 18, rx: 5 }), svgEl('circle', { cx: 12, cy: 12, r: 4 }), svgEl('circle', { cx: 17, cy: 7, r: 0.6 })],
      tt: [svgEl('path', { d: 'M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5' })],
    };
    const sites = CHAT_SITES.filter((s) => s.id in state.chats);
    const parts = video
      ? [button({ class: 'tab-btn' }, [`‹ ${tHud('chatsBack')}`], closeChatVideo)]
      : sites.length > 1
        ? sites.map((s) => button(
            { title: s.label, 'aria-label': s.label, 'aria-pressed': String(s.kind === shown), class: `tab-btn site${state.chats[s.id] ? ' new' : ''}` },
            [svgEl('svg', { viewBox: '0 0 24 24' }, icons[s.kind])],
            () => openChats(s)
          ))
        : [];
    host.shadowRoot.querySelector('.pill')?.remove();
    if (parts.length) host.shadowRoot.appendChild(domEl('div', { class: 'pill' }, parts));
  }

  function maintainChats() {
    if (state.hidden || state.navigating || !document.body) return;
    const site = chatSite();
    const gate = isAuthOrGatePage() || !site;
    const page = !gate && (isChatPage() || Date.now() < state.chatHoldUntil);
    document.documentElement.classList.toggle('vs-chats', page);
    renderChatBar();
    // Text runs close underneath, so the tabs are solid beside the messages
    const pills = [state.topPill, document.getElementById('vibescroll-chats-host')?.shadowRoot.querySelector('.pill')];
    for (const pill of pills) if (pill) Object.assign(pill.style, page ? { opacity: '1', background: 'rgb(14, 14, 17)' } : { opacity: '', background: '' });
    const dock = document.getElementById('vibescroll-hud-host');
    if (dock) dock.style.display = state.stageVideo ? 'block' : 'none';
    if (!page) {
      if (state.stageVideo) state.stageVideo.loop = true;
      else if (state.splashVisible) dismissSplash(true);
      return;
    }
    if (state.stageVideo && isChatPage()) {
      const video = state.stageVideo;
      clearStage();
      video.pause();
    }
    document.documentElement.style.setProperty('--vs-chat-bg', getComputedStyle(document.body).backgroundColor);
    makeRoomForStrip();
    if (site.kind === 'tt') narrowTiktokList();
    else {
      hideInstagramBar();
      hideInstagramCalls();
    }
    const listed = document.querySelector('[role="main"] img, [data-e2e="dm-new-conversation-item"]');
    if (state.splashVisible && (listed || Date.now() - state.bootAt > CHAT_FAILSAFE_MS)) dismissSplash(true);
    // The user sees the list now, so its red mark has done its work
    if (listed && state.chats[site.id] && Date.now() - state.chatsToldAt > 3000) {
      state.chatsToldAt = Date.now();
      window.location.href = `https://vibescroll.internal/chats-opened?p=${site.id}`;
    }
  }

  if (state.friendsMode) {
    watchChatSteps();
    window.addEventListener('mousemove', (ev) => { state.mouseAt = { x: ev.clientX, y: ev.clientY }; }, true);
    window.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || !ev.isTrusted || !isChatVideo()) return;
      // The site closes its own window as well, which would go two steps back
      ev.preventDefault();
      ev.stopImmediatePropagation();
      closeChatVideo();
    }, true);
  }

