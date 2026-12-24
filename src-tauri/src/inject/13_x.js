  // X is read, not watched: the site's own feed fills the pane, with its own reply, repost and like buttons.
  // Only the tabs, the mascot, a refresh button and a switch for X's own menu lie on top. Accounts can get
  // different versions of X: where its parts have other names, more of the page stays visible and nothing breaks.
  const X_AD_LABEL = /^(ad|promoted|reklam|sponsorlu|anzeige|gesponsert|広告|プロモーション)$/i;
  const X_FAILSAFE_MS = 5000;
  const X_ZOOM = 0.85;
  /** Tallest picture or video, as a share of the window: the text above it and the buttons below stay in view. */
  const X_MEDIA_HEIGHT = 0.48;

  function isReader() {
    return hostKind() === 'x';
  }

  /** X's own windows (reply, photo) have buttons where ours lie. */
  function syncReaderControls() {
    const fullPage = /^\/compose\/|\/(photo|video)\/\d+$/.test(location.pathname);
    const covered = fullPage || [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')].some((d) => {
      const r = d.getBoundingClientRect();
      return r.width > 200 && r.height > 300 && getComputedStyle(d).visibility !== 'hidden';
    });
    document.documentElement.classList.toggle('vs-covered', covered);
    for (const id of ['vibescroll-top-host', 'vibescroll-hud-host']) {
      const host = document.getElementById(id);
      if (host) host.style.display = covered ? 'none' : 'block';
    }
    syncMascotMenu();
    if (covered && state.menuHost) state.menuHost.hidden = true;
  }

  const X_MEDIA = ':is(a[href*="/photo/"], [data-testid="tweetPhoto"], [data-testid="videoPlayer"], video)';
  // X opens a post with a placeholder and gives the picture or video its real height later
  const readerMediaSizes = isReader() && new ResizeObserver((entries) => entries.forEach((entry) => fitReaderMedia(entry.target)));

  /** X shows tall media at full width, so it runs out of the window. Narrower means lower, never cropped. */
  function fitReaderMedia(el) {
    const limit = window.innerHeight * X_MEDIA_HEIGHT;
    const size = el.getBoundingClientRect();
    if (size.width < 120 || size.height <= limit + 2) return;
    let frame = el;
    for (let up = el.parentElement; up && up.tagName !== 'ARTICLE'; up = up.parentElement) {
      const r = up.getBoundingClientRect();
      if (Math.abs(r.width - size.width) > 4 || Math.abs(r.height - size.height) > 4) break;
      frame = up;
    }
    frame.style.maxWidth = `${Math.floor((limit * size.width) / size.height)}px`;
  }

  function watchReaderMedia() {
    for (const el of document.querySelectorAll(`article ${X_MEDIA}:not([data-vs-fit])`)) {
      el.setAttribute('data-vs-fit', '1');
      // The outermost one sets the size of everything inside it
      if (!el.parentElement.closest(X_MEDIA)) readerMediaSizes.observe(el);
    }
  }

  function hideReaderAds() {
    if (!state.skipAds) return;
    for (const post of document.querySelectorAll('article:not([data-vs-read])')) {
      post.setAttribute('data-vs-read', '1');
      // Text written by people carries a language mark, X's own labels do not
      const isAd = [...post.querySelectorAll('span, div')].some(
        (el) => !el.childElementCount && X_AD_LABEL.test(el.textContent.trim()) && !el.closest('[lang]:not(html)')
      );
      if (isAd) post.style.display = 'none';
    }
  }

  /** One wheel notch. Quick turns add up instead of cutting each other's smooth scroll short. */
  function scrollReader(dir) {
    const now = Date.now();
    const from = now - state.wheelLastAt < 250 ? state.readerTarget : window.scrollY;
    state.wheelLastAt = now;
    state.readerTarget = Math.max(0, from + dir * 120);
    window.scrollTo({ top: state.readerTarget, behavior: 'smooth' });
  }

  function findRail() {
    return document.querySelector('header[role="banner"]');
  }

  function setRailOpen(open) {
    state.railOpen = open;
    document.documentElement.classList.toggle('vs-rail-open', open);
    syncHudIcons();
  }

  if (isReader()) {
    // Before the new posts are painted, so nothing jumps
    let waiting = false;
    new MutationObserver(() => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(() => {
        waiting = false;
        watchReaderMedia();
        hideReaderAds();
      });
    }).observe(document, { childList: true, subtree: true });

    // Choosing something in the menu, or clicking beside it, closes it
    document.addEventListener('click', (ev) => {
      if (state.railOpen && ev.target.id !== 'vibescroll-hud-host') setTimeout(() => setRailOpen(false), 0);
    }, true);
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && state.railOpen) setRailOpen(false);
    }, true);
  }

  /** The feed tabs are hidden, so the first one ("For you") has to be the chosen one. */
  function chooseMainFeed() {
    const tab = document.querySelector('[data-testid="primaryColumn"] [role="tablist"] [role="tab"]');
    if (state.feedChosen || !tab) return;
    state.feedChosen = true;
    if (tab.getAttribute('aria-selected') === 'false') tab.click();
  }

  /** X keeps what was scrolled past as well; cleaned up once the user stops to read. */
  function trimWhileReading() {
    const moved = Math.abs(window.scrollY - (state.readerY || 0));
    state.readerY = window.scrollY;
    if (moved > 40) {
      state.readerPath = (state.readerPath || 0) + moved;
      state.readerStill = 0;
    } else if (++state.readerStill >= 8 && state.readerPath > window.innerHeight * 6) {
      state.readerPath = 0;
      window.location.href = 'https://vibescroll.internal/trim-memory';
    }
  }

  function maintainReader() {
    if (state.hidden) return;
    const root = document.documentElement;
    const isHome = location.pathname === '/home';
    root.classList.add('vs-reader');
    root.classList.toggle('vs-x-home', isHome);
    if (document.body) root.style.setProperty('--vs-x-bg', getComputedStyle(document.body).backgroundColor);
    if (isHome) chooseMainFeed();
    if (Boolean(findRail()) !== state.railFound) {
      state.railFound = Boolean(findRail());
      syncHudIcons();
    }
    trimWhileReading();
    for (const id of ['vibescroll-top-host', 'vibescroll-hud-host', 'vibescroll-menu-host', 'vibescroll-splash-host']) {
      document.getElementById(id)?.style.setProperty('zoom', String(1 / X_ZOOM));
    }
    watchReaderMedia();
    hideReaderAds();
    syncReaderControls();
    const waited = Date.now() - state.bootAt > X_FAILSAFE_MS && document.readyState === 'complete';
    if (state.splashVisible && (document.querySelector('article') || waited)) dismissSplash(true);
  }

