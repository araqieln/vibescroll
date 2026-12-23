  function findYtActiveRenderer() {
    return (
      document.querySelector('ytd-reel-video-renderer[is-active]') ||
      document.querySelector('ytd-shorts') ||
      document
    );
  }

  function clickNativeSafely(el) {
    if (!el) return;
    const prevPe = el.style.pointerEvents;
    el.style.pointerEvents = 'auto';
    try {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      el.click();
    } catch (_) {
      try {
        el.click();
      } catch (_) {}
    }
    el.style.pointerEvents = prevPe;
  }

  function findYtAction(kind) {
    const root = findYtActiveRenderer();
    const selectorMap = {
      like: [
        '#like-button button',
        'like-button-view-model button',
        'button[aria-label*="like this video" i]',
        'button[aria-label*=" likes" i]',
        'button[aria-label*="Bu videoyu beğen" i]',
        'button[aria-label*="beğeni" i]',
        'button[aria-label*="Mag ich" i]',
        'button[aria-label*="高評価" i]',
      ],
      share: [
        '#share-button button',
        'button[aria-label*="Share" i]',
        'button[aria-label*="Paylaş" i]',
        'button[aria-label*="Teilen" i]',
        'button[aria-label*="共有" i]',
      ],
      menu: [
        '#menu-button button',
        'button[aria-label*="More actions" i]',
        'button[aria-label*="Diğer işlemler" i]',
        'button[aria-label*="Weitere Aktionen" i]',
        'button[aria-label*="その他の操作" i]',
      ],
    };
    const sels = selectorMap[kind] || [];
    for (const sel of sels) {
      const hit = root.querySelector(sel);
      if (hit) return hit.closest('button, [role="button"]') || hit;
    }
    return null;
  }

  function syncYtLikeState() {
    if (hostKind() !== 'yt' || !state.hudEls) return;
    const target = findYtAction('like');
    if (!target) return;
    const pressed = target.getAttribute('aria-pressed');
    if (pressed === 'true' || pressed === 'false') {
      state.hudEls.likeBtn.classList.toggle('liked', pressed === 'true');
    }
  }

  function triggerYtLike(likeBtnEl) {
    const target = findYtAction('like');
    if (!target) return;
    // Use a single native .click() on YouTube (extra pointerdown+mousedown can double-toggle unlike)
    const prevPe = target.style.pointerEvents;
    target.style.pointerEvents = 'auto';
    try {
      target.click();
    } catch (_) {}
    target.style.pointerEvents = prevPe;

    const refresh = () => {
      const fresh = findYtAction('like') || target;
      const pressed = fresh?.getAttribute('aria-pressed');
      if (pressed === 'true' || pressed === 'false') {
        likeBtnEl.classList.toggle('liked', pressed === 'true');
      } else {
        likeBtnEl.classList.toggle('liked');
      }
      updateHoverStats();
    };
    setTimeout(refresh, 130);
    setTimeout(refresh, 420);
  }

  function triggerYtSave(saveBtnEl, host) {
    const menuBtn = findYtAction('menu');
    if (!menuBtn) return;
    state.dmGraceUntil = Date.now() + 1100;
    state.dialogWasOpen = true;
    host.style.display = 'none';
    clickNativeSafely(menuBtn);

    setTimeout(() => {
      const items = document.querySelectorAll(
        'ytd-menu-service-item-renderer, yt-list-item-view-model, tp-yt-paper-item'
      );
      const savePattern = /(save|kaydet|playlist|speichern|later|daha sonra|保存)/i;
      let clickedSave = false;
      for (const item of items) {
        const text = (item.textContent || '').trim();
        const r = item.getBoundingClientRect();
        if (r.width > 40 && r.height > 16 && savePattern.test(text)) {
          clickNativeSafely(item);
          clickedSave = true;
          break;
        }
      }
      if (clickedSave) {
        saveBtnEl.classList.add('saved');
      }
      syncDialogVisibility();
      setTimeout(syncDialogVisibility, 240);
      setTimeout(syncDialogVisibility, 520);
    }, 160);
  }

  /** Moves YouTube's own list by whole videos. Its buttons wait about half a second between two steps. */
  function scrollYtShorts(steps) {
    const list = document.querySelector('#shorts-container');
    const items = list ? [...list.querySelectorAll('.reel-video-in-sequence-new')] : [];
    const height = items.length > 1 ? items[1].offsetTop - items[0].offsetTop : 0;
    if (height < 200) return false;
    const at = Math.round(list.scrollTop / height);
    const target = Math.max(0, Math.min(items.length - 1, at + steps));
    if (target === at) return false;
    list.scrollTop = target * height;
    return true;
  }

  function clickYtShorts(direction) {
    const navSels =
      direction >= 0
        ? [
            '#navigation-button-down button',
            'ytd-shorts button[aria-label*="Next video" i]',
            'ytd-shorts button[aria-label*="Sonraki video" i]',
            'ytd-shorts button[aria-label*="Nächstes Video" i]',
            'ytd-shorts button[aria-label*="次の動画" i]',
          ]
        : [
            '#navigation-button-up button',
            'ytd-shorts button[aria-label*="Previous video" i]',
            'ytd-shorts button[aria-label*="Önceki video" i]',
            'ytd-shorts button[aria-label*="Vorheriges Video" i]',
            'ytd-shorts button[aria-label*="前の動画" i]',
          ];

    let navBtn = null;
    for (const sel of navSels) {
      const el = document.querySelector(sel);
      if (el && !el.disabled) {
        navBtn = el;
        break;
      }
    }

    if (navBtn) {
      clickNativeSafely(navBtn);
    } else {
      requestMoreReelsFromSite(state.stageVideo, direction);
    }
  }

  function navigateYtShorts(steps) {
    const direction = Math.sign(steps);
    if (!scrollYtShorts(steps)) clickYtShorts(direction);

    const v = state.stageVideo;
    if (v && typeof v.animate === 'function') {
      const enterFrom = direction >= 0 ? 'translate3d(0, 14%, 0)' : 'translate3d(0, -14%, 0)';
      try {
        v.animate(
          [
            { transform: enterFrom, opacity: 0.72 },
            { transform: 'translate3d(0, 0, 0)', opacity: 1 },
          ],
          { duration: 190, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'none' }
        );
      } catch (_) {}
    }

    if (state.hudEls) {
      state.hudEls.likeBtn.classList.remove('liked');
      state.hudEls.saveBtn.classList.remove('saved');
      state.hudEls.repostBtn?.classList.remove('reposted');
    }

    setTimeout(() => {
      const fresh = pickBestVideo();
      if (fresh && fresh !== state.stageVideo) {
        transitionToVideo(fresh, direction, false, false);
      } else if (state.stageVideo) {
        lockVideoOrigin(state.stageVideo);
        markPathForVideos([state.stageVideo]);
        applyMediaPrefs(state.stageVideo);
        safePlayVideo(state.stageVideo);
      }
      syncYtLikeState();
    }, 180);
    setTimeout(syncYtLikeState, 420);
  }

