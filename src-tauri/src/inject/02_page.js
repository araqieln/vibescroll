  function hostKind() {
    if (isLightPlayer()) return 'fr';
    const h = location.hostname.toLowerCase();
    if (h.includes('instagram.com')) return 'ig';
    if (h.includes('tiktok.com')) return 'tt';
    if (h.includes('youtube.com')) return 'yt';
    if (h === 'x.com') return 'x';
    return 'other';
  }

  function isAuthOrGatePage() {
    const h = location.hostname.toLowerCase();
    if (
      h.includes('accounts.google.') ||
      h.includes('consent.youtube.') ||
      h.includes('consent.google.')
    ) {
      return true;
    }
    const p = location.pathname.toLowerCase();
    if (
      p.includes('/accounts/') ||
      p.includes('/login') ||
      p.includes('/challenge') ||
      p.includes('/two_factor') ||
      p.includes('/signup') ||
      p.includes('/checkpoint') ||
      p.includes('/consent')
    ) {
      return true;
    }
    if (hostKind() === 'yt') {
      const consent = document.querySelector('ytd-consent-bump-v2-lightbox');
      if (consent) {
        const r = consent.getBoundingClientRect();
        if (r.width > 120 && r.height > 100) return true;
      }
    }
    const pwd = document.querySelector('input[type="password"]');
    if (pwd && pwd.offsetParent !== null) return true;
    return false;
  }

  /** How much our own parts are enlarged to make up for the scale of the page. */
  function syncHudZoom() {
    const zoom = isReader() ? 1 / X_ZOOM : state.friendsMode ? 1 / CHAT_ZOOM : 1;
    if (zoom !== 1) document.documentElement?.style.setProperty('--vs-hud-zoom', String(zoom));
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function domEl(tag, attrs, children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        if (k === 'text') el.textContent = String(v);
        else el.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const ch of children) {
        if (ch === undefined || ch === null) continue;
        el.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch);
      }
    }
    return el;
  }

  function svgEl(tag, attrs, children) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) el.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const ch of children) {
        if (ch) el.appendChild(ch);
      }
    }
    return el;
  }

  function appendStyle(shadow, cssText) {
    const st = document.createElement('style');
    st.textContent = cssText;
    shadow.appendChild(st);
  }

  function getDialogSelector() {
    const kind = hostKind();
    if (kind === 'yt') {
      return 'tp-yt-paper-dialog[opened], ytd-unified-share-panel-renderer, ytd-add-to-playlist-renderer, ytd-menu-popup-renderer, yt-sheet-view-model, ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]';
    }
    if (kind === 'tt') {
      return '[role="dialog"], [aria-modal="true"], [role="menu"], [data-e2e="share-group"], [class*="DivShareWrapper"], [class*="DivShareList"], [class*="SharePopup"], [class*="TUXModal"], [class*="ModalContainer"]';
    }
    return '[role="dialog"], [aria-modal="true"], [role="menu"]';
  }

  function isTikTokPermalinkPage() {
    return hostKind() === 'tt' && /\/(video|photo)\/\d+/.test(location.pathname);
  }

  // The sites open windows on their own too: TikTok shows its caption settings for a moment after every start.
  // Only one that stays, or that follows a button of ours, takes the video off the stage.
  const UNASKED_DIALOG_MS = 1500;

  function hasOpenSiteDialog() {
    // The message page and the video on top of it are such windows themselves
    if (state.friendsMode) return false;
    if (Date.now() < state.dmGraceUntil) return true;
    if (!findSiteDialog()) {
      state.dialogSeenAt = 0;
      return false;
    }
    if (state.dialogWasOpen || state.commentsMode) return true;
    state.dialogSeenAt ||= Date.now();
    return Date.now() - state.dialogSeenAt >= UNASKED_DIALOG_MS;
  }

  function findSiteDialog() {
    if (state.commentsMode && findOpenCommentSheet()) return true;

    const modals = document.querySelectorAll(getDialogSelector());
    for (const modal of modals) {
      if (modal.getAttribute('aria-hidden') === 'true') continue;
      const cs = getComputedStyle(modal);
      if (cs.display === 'none') continue;
      const isYtExpanded =
        modal.tagName === 'YTD-ENGAGEMENT-PANEL-SECTION-LIST-RENDERER' &&
        modal.getAttribute('visibility') === 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED';
      if (isYtExpanded) return true;
      if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
      const r = modal.getBoundingClientRect();
      if (r.width > 120 && r.height > 90) return true;
    }

    if (hostKind() === 'tt' && !isTikTokPermalinkPage()) {
      const ttSidebar = document.querySelector('[class*="DivCommentSidebar"], [class*="DivCommentContainer"]');
      if (ttSidebar && ttSidebar.getAttribute('aria-hidden') !== 'true') {
        const cs = getComputedStyle(ttSidebar);
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0') {
          const r = ttSidebar.getBoundingClientRect();
          if (r.width > 120 && r.height > 120) return true;
        }
      }
    }

    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.getAttribute('contenteditable') === 'true')
    ) {
      return true;
    }

    if (state.dialogWasOpen) {
      const inputs = document.querySelectorAll(
        'input[type="text"], input[type="search"], textarea, [contenteditable="true"]'
      );
      for (const inp of inputs) {
        const r = inp.getBoundingClientRect();
        if (r.width > 80 && r.height > 18 && r.bottom > 0 && r.top < window.innerHeight) {
          return true;
        }
      }
    }
    return false;
  }

  // Our own buttons. The loading screen, the play sign and the feed itself let clicks through.
  const MOUSE_HOSTS = ['vibescroll-top-host', 'vibescroll-hud-host', 'vibescroll-menu-host', 'vibescroll-back-host', 'vibescroll-chats-host'];
  const PRESSABLE = 'a, button, input, textarea, [role="button"], [role="menuitem"], [contenteditable="true"]';

  /** Click-through mode: true where the player needs the mouse itself, false where it goes to the window behind. */
  function takesMouse(x, y) {
    // Signing in, writing, and anything that opened over the feed need the whole pane
    if (isAuthOrGatePage() || state.friendsMode || state.shareOpen || state.railOpen) return true;
    if (hasOpenSiteDialog() || document.documentElement.classList.contains('vs-covered')) return true;
    const el = document.elementFromPoint(x, y);
    if (!el) return false;
    if (MOUSE_HOSTS.includes(el.id)) return true;
    if (el.id === 'vibescroll-light-end') return Boolean(el.shadowRoot.elementFromPoint(x, y)?.closest('button'));
    // On X the site's own buttons are the ones being used
    return isReader() && Boolean(el.closest(PRESSABLE));
  }
