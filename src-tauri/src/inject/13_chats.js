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
    state.navigating = true;
    window.location.href = site.url;
  }

  /** Both sites put an opened video on top of the conversation as a step of its own. */
  function closeChatVideo() {
    const video = state.stageVideo;
    clearStage();
    video?.pause();
    history.back();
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
          if (r.height >= full) child.setAttribute('data-vs-tall', getComputedStyle(child).position === 'fixed' ? 'fixed' : '1');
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
    for (const row of drawer.querySelectorAll('[data-e2e="dm-new-conversation-item"]:not([title])')) {
      row.title = row.querySelector('[data-e2e="dm-new-conversation-nickname"]')?.textContent.trim() || '';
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
        div { display: flex; gap: 6px; font-family: "Segoe UI", system-ui, sans-serif; }
        button { all: unset; box-sizing: border-box; position: relative; height: 32px; min-width: 32px; display: grid; place-items: center;
          border-radius: 999px; cursor: pointer; color: #a1a1aa; background: rgb(14, 14, 17); border: 1px solid rgba(255, 255, 255, 0.13); }
        button:hover { color: #fff; }
        button[aria-pressed="true"] { color: #fff; border-color: var(--vs-accent, #f472b6); }
        button:focus-visible { outline: 2px solid var(--vs-accent, #f472b6); outline-offset: 2px; }
        svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
        .new::after { content: ""; position: absolute; top: -1px; right: -1px; width: 9px; height: 9px; border-radius: 50%; background: #ef4444; }
        .back { padding: 0 13px; font-size: 12px; font-weight: 600; color: #f4f4f5; }
      `);
      host.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      document.body.appendChild(host);
    }
    host.style.setProperty('--vs-accent', state.accentHex);
    const video = isChatVideo();
    const key = JSON.stringify([video, hostKind(), state.chats, state.language]);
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
      ? [button({ class: 'back' }, [`‹ ${tHud('chatsBack')}`], closeChatVideo)]
      : sites.length > 1
        ? sites.map((s) => button(
            { title: s.label, 'aria-label': s.label, 'aria-pressed': String(s.kind === hostKind()), class: state.chats[s.id] ? 'new' : '' },
            [svgEl('svg', { viewBox: '0 0 24 24' }, icons[s.kind])],
            () => openChats(s)
          ))
        : [];
    host.shadowRoot.querySelector('div')?.remove();
    host.shadowRoot.appendChild(domEl('div', null, parts));
  }

  function maintainChats() {
    if (state.hidden || !document.body) return;
    const site = chatSite();
    const gate = isAuthOrGatePage() || !site;
    const page = !gate && isChatPage();
    document.documentElement.classList.toggle('vs-chats', page);
    for (const id of ['vibescroll-top-host', 'vibescroll-hud-host', 'vibescroll-menu-host', 'vibescroll-splash-host', 'vibescroll-chats-host']) {
      document.getElementById(id)?.style.setProperty('zoom', String(1 / CHAT_ZOOM));
    }
    renderChatBar();
    // Text runs close underneath, so the tabs are solid beside the messages
    if (state.topPill) Object.assign(state.topPill.style, page ? { opacity: '1', background: 'rgb(14, 14, 17)' } : { opacity: '', background: '' });
    const dock = document.getElementById('vibescroll-hud-host');
    if (dock) dock.style.display = state.stageVideo ? 'block' : 'none';
    if (!page) {
      if (state.stageVideo) state.stageVideo.loop = true;
      else if (state.splashVisible) dismissSplash(true);
      return;
    }
    if (state.stageVideo) {
      const video = state.stageVideo;
      clearStage();
      video.pause();
    }
    document.documentElement.style.setProperty('--vs-chat-bg', getComputedStyle(document.body).backgroundColor);
    makeRoomForStrip();
    if (site.kind === 'tt') narrowTiktokList();
    const listed = document.querySelector('[role="main"] img, [data-e2e="dm-new-conversation-item"]');
    if (state.splashVisible && (listed || Date.now() - state.bootAt > CHAT_FAILSAFE_MS)) dismissSplash(true);
    // The user sees the list now, so its red mark has done its work
    if (listed && state.chats[site.id] && Date.now() - state.chatsToldAt > 3000) {
      state.chatsToldAt = Date.now();
      window.location.href = `https://vibescroll.internal/chats-opened?p=${site.id}`;
    }
  }

  if (state.friendsMode) {
    window.addEventListener('mousemove', (ev) => { state.mouseAt = { x: ev.clientX, y: ev.clientY }; }, true);
    window.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || !ev.isTrusted || !isChatVideo()) return;
      // The site closes its own window as well, which would go two steps back
      ev.preventDefault();
      ev.stopImmediatePropagation();
      closeChatVideo();
    }, true);
  }

