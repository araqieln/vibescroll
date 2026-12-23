  function findSingleVideoCard(v) {
    if (!v || !v.isConnected) return null;
    let cur = v.parentElement;
    let card = null;
    for (let depth = 0; depth < 16 && cur && cur !== document.body; depth++) {
      if (cur.querySelectorAll('video').length === 1) {
        card = cur;
      } else {
        break;
      }
      cur = cur.parentElement;
    }
    return card;
  }

  function findTikTokCard(v) {
    if (!v) return null;
    return (
      v.closest('article') ||
      findSingleVideoCard(v) ||
      v.closest(
        '[data-e2e="recommend-list-item-container"], [class*="DivItemContainer"], [class*="DivContentContainer"]'
      ) ||
      v.parentElement?.parentElement?.parentElement?.parentElement
    );
  }

  function findTikTokAction(kind) {
    const selectorMap = {
      like: [
        '[data-e2e="like-icon"]',
        '[data-e2e="browse-like-icon"]',
        '[aria-label*="Videoyu beğen" i]',
        'button[aria-label*="Like" i]',
        'button[aria-label*="Beğen" i]',
        'button[aria-label*="Gefällt" i]',
      ],
      save: [
        '[data-e2e="favorite-icon"]',
        '[data-e2e="bookmark-icon"]',
        '[data-e2e="collect-icon"]',
        '[data-e2e="undefined-icon"]',
        '[aria-label*="Favorilere ekle" i]',
        '[aria-label*="Add to Favorites" i]',
        'button[aria-label*="Favorite" i]',
        'button[aria-label*="Favori" i]',
        'button[aria-label*="Bookmark" i]',
        'button[aria-label*="Save" i]',
        'button[aria-label*="Kaydet" i]',
      ],
      share: [
        '[data-e2e="share-icon"]',
        '[data-e2e="browse-share-icon"]',
        '[aria-label*="Video paylaş" i]',
        'button[aria-label*="Share" i]',
        'button[aria-label*="Paylaş" i]',
        'button[aria-label*="Teilen" i]',
      ],
    };

    const selectors = selectorMap[kind] || [];

    // 1. TikTok 2026 anchoring-chrome architecture mounts active action buttons outside <article>
    //    inside [data-e2e="anchoring-engagement-vertical"] / [data-e2e="anchoring-chrome-host"].
    const chromeRoots = [
      document.querySelector('[data-e2e="anchoring-engagement-vertical"]'),
      document.querySelector('[data-e2e="anchoring-chrome-host"]'),
    ].filter(Boolean);

    for (const root of chromeRoots) {
      for (const sel of selectors) {
        const hit = root.querySelector(sel);
        if (hit) {
          return hit.closest('button, [role="button"]') || hit;
        }
      }
    }

    // 2. Fallback: active video card or full document
    const card = findTikTokCard(state.stageVideo || pickBestVideo());
    for (const root of [card, document]) {
      if (!root) continue;
      for (const sel of selectors) {
        const hit = root.querySelector(sel);
        if (hit) {
          return hit.closest('button, [role="button"]') || hit;
        }
      }
    }
    return null;
  }

  function clickTikTokTarget(target) {
    if (!target) return;
    // TikTok wraps an inner <button> inside <div role="button" data-e2e="*-icon">;
    // clicking the inner button (or target itself) triggers React's handler reliably.
    const innerBtn = target.tagName === 'BUTTON' ? target : target.querySelector('button');
    clickNativeSafely(innerBtn || target);
    if (innerBtn && innerBtn !== target) {
      // Some TikTok handlers attach to the outer role="button" container instead
      const before = target.getAttribute('aria-pressed');
      setTimeout(() => {
        if (before !== null && target.getAttribute('aria-pressed') === before) {
          clickNativeSafely(target);
        }
      }, 45);
    }
  }

  function syncTikTokActionStates() {
    if (hostKind() !== 'tt' || !state.hudEls) return;
    const likeEl = findTikTokAction('like');
    if (likeEl) {
      const p = likeEl.getAttribute('aria-pressed');
      if (p === 'true' || p === 'false') {
        state.hudEls.likeBtn.classList.toggle('liked', p === 'true');
      }
    }
    const saveEl = findTikTokAction('save');
    if (saveEl) {
      const p = saveEl.getAttribute('aria-pressed');
      if (p === 'true' || p === 'false') {
        state.hudEls.saveBtn.classList.toggle('saved', p === 'true');
      }
    }
  }

  function triggerTikTokLike(likeBtnEl) {
    const target = findTikTokAction('like');
    const beforePressed = target?.getAttribute('aria-pressed');
    if (target) {
      clickTikTokTarget(target);
    }

    setTimeout(() => {
      const afterPressed = target?.getAttribute('aria-pressed');
      if (target && (afterPressed === 'true' || afterPressed === 'false') && afterPressed !== beforePressed) {
        likeBtnEl.classList.toggle('liked', afterPressed === 'true');
        return;
      }
      // Fallback: TikTok's built-in 'L' shortcut likes the active focused feed item
      if (!target || (beforePressed !== null && afterPressed === beforePressed)) {
        try {
          document.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: 'l',
              code: 'KeyL',
              keyCode: 76,
              which: 76,
              bubbles: true,
              cancelable: true,
            })
          );
        } catch (_) {}
      }
      setTimeout(() => {
        const finalPressed = target?.getAttribute('aria-pressed');
        if (finalPressed === 'true' || finalPressed === 'false') {
          likeBtnEl.classList.toggle('liked', finalPressed === 'true');
        } else {
          likeBtnEl.classList.toggle('liked');
        }
      }, 120);
    }, 110);
  }

  function triggerTikTokSave(saveBtnEl) {
    const target = findTikTokAction('save');
    if (!target) return;
    const beforePressed = target.getAttribute('aria-pressed');
    clickTikTokTarget(target);
    setTimeout(() => {
      const afterPressed = target.getAttribute('aria-pressed');
      if (afterPressed === 'true' || afterPressed === 'false') {
        saveBtnEl.classList.toggle('saved', afterPressed === 'true');
      } else if (beforePressed === null) {
        saveBtnEl.classList.toggle('saved');
      }
    }, 120);
  }

  function findTikTokRepostItem() {
    const direct = document.querySelector(
      '[data-e2e="repost-icon"], [data-e2e="share-repost"], [data-e2e*="repost" i]'
    );
    if (direct) return direct.closest('button, [role="button"], a') || direct;

    const pattern = /(yeniden yayınla|yeniden paylaş|repost|reposten|再投稿)/i;
    const candidates = document.querySelectorAll(
      '[data-e2e="share-group"] *, [class*="Share"] button, [class*="Share"] a, [class*="Share"] [role="button"], [role="menu"] [role="menuitem"], [role="dialog"] button, [role="dialog"] [role="button"]'
    );
    for (const el of candidates) {
      if (el.children.length > 4) continue;
      const txt = (el.textContent || el.getAttribute('aria-label') || '').trim();
      if (txt && txt.length < 48 && pattern.test(txt)) {
        return el.closest('button, [role="button"], a') || el;
      }
    }
    return null;
  }

  function triggerTikTokRepost(repostBtnEl) {
    const immediate = findTikTokRepostItem();
    if (immediate) {
      clickNativeSafely(immediate);
      repostBtnEl.classList.toggle('reposted');
      return;
    }

    const shareTarget = findTikTokAction('share');
    if (!shareTarget) return;
    try {
      shareTarget.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      shareTarget.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    } catch (_) {}
    clickTikTokTarget(shareTarget);

    let done = false;
    const tryClick = (attempt) => {
      if (done) return;
      const item = findTikTokRepostItem();
      if (item) {
        done = true;
        const txt = (item.textContent || item.getAttribute('aria-label') || '').toLowerCase();
        const removing = /(kaldır|remove|entfernen|取消|削除)/i.test(txt);
        clickNativeSafely(item);
        repostBtnEl.classList.toggle('reposted', !removing);
        setTimeout(() => {
          try {
            document.dispatchEvent(
              new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })
            );
          } catch (_) {}
        }, 120);
        return;
      }
      if (attempt < 5) {
        setTimeout(() => tryClick(attempt + 1), 90);
      }
    };
    setTimeout(() => tryClick(0), 110);
  }

