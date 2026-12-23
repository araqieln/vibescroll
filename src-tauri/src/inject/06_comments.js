  function ensureDialogBackButton() {
    if (!document.body) return null;
    let host = document.getElementById('vibescroll-back-host');
    if (host) return host;
    host = document.createElement('div');
    host.id = 'vibescroll-back-host';
    host.style.position = 'fixed';
    host.style.top = '12px';
    host.style.right = '12px';
    host.style.zIndex = '2147483647';
    host.style.display = 'none';

    const shadow = host.attachShadow({ mode: 'open' });
    appendStyle(
      shadow,
      `
        button {
          all: unset;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 999px;
          background: rgba(14, 14, 18, 0.88);
          border: 1px solid rgba(255, 255, 255, 0.18);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          box-shadow: 0 6px 20px rgba(0, 0, 0, 0.55);
          color: #f4f4f5;
          font-family: "Segoe UI", system-ui, sans-serif;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.14s ease, transform 0.08s ease;
        }
        button:hover {
          background: var(--vs-accent, #f472b6);
          border-color: transparent;
          color: #fff;
        }
        button:active {
          transform: scale(0.95);
        }
      `
    );
    const btn = domEl('button', { id: 'backBtn', type: 'button', text: `✕ ${tHud('backToVideo')}` });
    btn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      closeOpenSiteDialogs();
    });
    shadow.appendChild(btn);
    document.body.appendChild(host);
    return host;
  }

  function clearCommentSheetMarks() {
    if (state.markedSheet.size) clearSheetFill();
    for (const el of state.markedSheet) {
      if (el.isConnected) el.removeAttribute('data-vs-sheet-visible');
    }
    state.markedSheet = applyDiff(state.markedSheet, new Set(), 'data-vs-comment-sheet');
    state.markedSheetPath = applyDiff(state.markedSheetPath, new Set(), 'data-vs-sheet-path');
    document.documentElement?.classList.remove('vs-comment-open');
    if (state.stageVideo && state.stageVideo.isConnected) {
      markPathForVideos([state.stageVideo]);
    }
  }

  /** Marks the boxes from the sheet down to its scrolling comment list, whatever the site calls them. */
  function fillCommentSheet(sheet) {
    if (hostKind() === 'yt') return;
    if (sheet.querySelector('[data-vs-fill="scroll"]')) return;
    let list = null;
    for (const el of sheet.querySelectorAll('div, ul, section')) {
      if (el.clientHeight < 120 || el.clientHeight <= (list?.clientHeight || 0)) continue;
      if (/auto|scroll/.test(getComputedStyle(el).overflowY)) list = el;
    }
    clearSheetFill();
    if (!list) return;
    list.setAttribute('data-vs-fill', 'scroll');
    for (let el = list.parentElement; el; el = el.parentElement) {
      el.setAttribute('data-vs-fill', 'box');
      if (el === sheet) break;
    }
  }

  function clearSheetFill() {
    document.querySelectorAll('[data-vs-fill]').forEach((el) => el.removeAttribute('data-vs-fill'));
  }

  function applyCommentSheetNow(sheet) {
    if (!sheet || !document.documentElement) return false;
    document.documentElement.classList.add('vs-comment-open');
    // Unmask the sheet itself and any descendants that were hidden by data-vs-away
    sheet.removeAttribute('data-vs-away');
    state.markedAway.delete(sheet);
    sheet.querySelectorAll('[data-vs-away]').forEach((child) => {
      child.removeAttribute('data-vs-away');
      state.markedAway.delete(child);
    });
    const nextSheet = new Set([sheet]);
    const nextPath = new Set();
    let cur = sheet.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      cur.removeAttribute('data-vs-away');
      state.markedAway.delete(cur);
      nextPath.add(cur);
      cur = cur.parentElement;
    }
    state.markedSheet = applyDiff(state.markedSheet, nextSheet, 'data-vs-comment-sheet');
    state.markedSheetPath = applyDiff(state.markedSheetPath, nextPath, 'data-vs-sheet-path');
    fillCommentSheet(sheet);
    requestAnimationFrame(() => {
      if (state.commentsMode && sheet.isConnected) {
        sheet.setAttribute('data-vs-sheet-visible', '1');
      }
    });
    return true;
  }

  function closeOpenSiteDialogs() {
    state.dmGraceUntil = 0;
    const activeSheet = Array.from(state.markedSheet)[0];
    if (activeSheet && activeSheet.isConnected) {
      activeSheet.removeAttribute('data-vs-sheet-visible');
    }
    const doNativeClose = () => {
      const kind = hostKind();
      // On TikTok single-video permalinks (Friends tab), comments are inline in DOM—do not click browse-close (which navigates away)
      if (!(kind === 'tt' && isTikTokPermalinkPage() && state.commentsMode)) {
        const closeSelectors =
          kind === 'yt'
            ? [
                'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"] #visibility-button button',
                'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"] button[aria-label*="Close" i]',
                'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"] button[aria-label*="Kapat" i]',
              ]
            : kind === 'tt'
              ? [
                  '[data-e2e="browse-close"]',
                  '[class*="DivComment"] button[aria-label*="Close" i]',
                  '[class*="DivComment"] button[aria-label*="Kapat" i]',
                  '[class*="CloseIcon"]',
                  '[data-e2e="comment-icon"]',
                ]
              : [
                  '[role="dialog"] button[aria-label*="Close" i]',
                  '[role="dialog"] button[aria-label*="Kapat" i]',
                  '[role="dialog"] svg[aria-label*="Close" i]',
                  '[role="dialog"] svg[aria-label*="Kapat" i]',
                ];

        let closed = false;
        for (const sel of closeSelectors) {
          const el = document.querySelector(sel);
          if (!el) continue;
          const target = el.closest('button, [role="button"]') || el;
          const r = target.getBoundingClientRect();
          if (r.width > 4 && r.height > 4) {
            if (kind === 'tt') clickTikTokTarget(target);
            else if (kind === 'yt') {
              const prevPe = target.style.pointerEvents;
              target.style.pointerEvents = 'auto';
              try { target.click(); } catch (_) {}
              target.style.pointerEvents = prevPe;
            } else clickNativeSafely(target);
            closed = true;
            break;
          }
        }
        if (!closed) {
          try {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
          } catch (_) {}
        }
      }
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        try {
          document.activeElement.blur();
        } catch (_) {}
      }
      state.commentsMode = false;
      clearCommentSheetMarks();
      setTimeout(syncDialogVisibility, 60);
      setTimeout(syncDialogVisibility, 220);
    };

    if (activeSheet) {
      // Slide sheet out smoothly before triggering native close so the site's clipped exit animation never flashes
      setTimeout(doNativeClose, 150);
    } else {
      doNativeClose();
    }
  }

  function findOpenCommentSheet() {
    const kind = hostKind();
    const selectors =
      kind === 'yt'
        ? [
            'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-comments-section"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]',
            'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]',
          ]
        : kind === 'tt'
          ? [
              '[class*="DivCommentSidebar"]',
              '[class*="DivCommentMain"]',
              '[class*="DivCommentContainer"]',
              '[class*="DivCommentListContainer"]',
              '[data-e2e="comment-list"]',
            ]
          : ['[role="dialog"]'];

    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const el of nodes) {
        if (el.getAttribute('aria-hidden') === 'true') continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none') continue;
        // YouTube Shorts expanded panel may have 0 width while masked/collapsed in narrow viewport until promoted
        if (kind === 'yt') {
          return el;
        }
        const maskedByUs = Boolean(el.closest('[data-vs-away="1"]'));
        if (!state.commentsMode && !maskedByUs && (cs.visibility === 'hidden' || cs.opacity === '0')) continue;
        if (!state.commentsMode && maskedByUs) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 80 && r.height > 80) {
          return el;
        }
      }
    }
    return null;
  }

  function syncDialogVisibility() {
    if (!document.documentElement || isReader()) return;
    const dialogOpen = hasOpenSiteDialog();
    const backHost = ensureDialogBackButton();
    if (backHost) {
      // Comments close with their own ✕ or a click on the video above them
      backHost.style.display = dialogOpen && !state.commentsMode ? 'block' : 'none';
      const b = backHost.shadowRoot?.getElementById('backBtn');
      if (b) b.textContent = `✕ ${tHud('backToVideo')}`;
    }
    if (!dialogOpen) {
      state.commentsMode = false;
      clearCommentSheetMarks();
    }
    if (dialogOpen === state.dialogWasOpen && !dialogOpen) {
      return;
    }
    state.dialogWasOpen = dialogOpen;
    document.documentElement.classList.toggle('vs-dialog-open', dialogOpen);

    const hudHost = document.getElementById('vibescroll-hud-host');
    if (hudHost) {
      hudHost.style.display = dialogOpen ? 'none' : 'block';
    }
    const topHost = document.getElementById('vibescroll-top-host');
    if (topHost) {
      topHost.style.display = dialogOpen ? 'none' : 'block';
    }
    const friendsBadge = document.getElementById('vibescroll-friends-badge');
    if (friendsBadge && state.friendsMode) {
      friendsBadge.style.display = dialogOpen ? 'none' : 'block';
    }

    if (dialogOpen) {
      document.querySelectorAll(getDialogSelector()).forEach((d) => {
        let cur = d;
        while (cur && cur !== document.body) {
          cur.removeAttribute('data-vs-away');
          state.markedAway.delete(cur);
          if (cur.parentElement === document.body) {
            cur.setAttribute('data-vs-dialog-host', '1');
            state.markedDialog.add(cur);
          }
          cur = cur.parentElement;
        }
      });

      const sheet = state.commentsMode ? findOpenCommentSheet() : null;
      if (sheet) {
        applyCommentSheetNow(sheet);
      } else if (!state.commentsMode) {
        clearCommentSheetMarks();
      }
    }
  }

