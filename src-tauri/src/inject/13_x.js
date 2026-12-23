  // X is read, not watched: the site's own feed fills the pane, with its own reply, repost and like buttons.
  // Only the tabs, the mascot and a refresh button lie on top. Nothing here depends on how X names its parts,
  // because X shows different pages to different accounts.
  const X_AD_LABEL = /^(ad|promoted|reklam|sponsorlu|anzeige|gesponsert|広告|プロモーション)$/i;
  const X_FAILSAFE_MS = 5000;

  function isReader() {
    return hostKind() === 'x';
  }

  /** X's own windows (reply, photo) have buttons where ours lie. */
  function syncReaderControls() {
    const covered = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')].some((d) => {
      const r = d.getBoundingClientRect();
      return r.width > 200 && r.height > 300 && getComputedStyle(d).visibility !== 'hidden';
    });
    for (const id of ['vibescroll-top-host', 'vibescroll-hud-host']) {
      const host = document.getElementById(id);
      if (host) host.style.display = covered ? 'none' : 'block';
    }
    syncMascotMenu();
    if (covered && state.menuHost) state.menuHost.hidden = true;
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

  function maintainReader() {
    if (state.hidden) return;
    document.documentElement.classList.add('vs-reader');
    hideReaderAds();
    syncReaderControls();
    const waited = Date.now() - state.bootAt > X_FAILSAFE_MS && document.readyState === 'complete';
    if (state.splashVisible && (document.querySelector('article') || waited)) dismissSplash(true);
  }

