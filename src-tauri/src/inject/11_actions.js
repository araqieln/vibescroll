  function findCommentButton() {
    const kind = hostKind();
    if (kind === 'tt') {
      const ttBtn =
        document.querySelector('[data-e2e="anchoring-chrome-host"] [data-e2e="comment-icon"]') ||
        document.querySelector('[data-e2e="comment-icon"]') ||
        document.querySelector('[data-e2e="browse-comment-icon"]') ||
        document.querySelector('button[aria-label*="comment" i], button[aria-label*="yorum" i]');
      if (ttBtn) return ttBtn.closest('button, [role="button"]') || ttBtn;
      return null;
    }
    if (kind === 'yt') {
      const roots = [findYtActiveRenderer(), document];
      const ytSels = [
        '#comments-button button',
        '#comments-button [role="button"]',
        'button[aria-label*="comment" i]',
        'button[aria-label*="yorum" i]',
        'button[aria-label*="kommentar" i]',
        'button[aria-label*="コメント" i]',
      ];
      for (const root of roots) {
        if (!root) continue;
        for (const sel of ytSels) {
          const hit = root.querySelector(sel);
          if (hit) return hit.closest('button, [role="button"]') || hit;
        }
      }
      return null;
    }
    return findActionButtonNearActiveReel(
      ['yorum', 'comment', 'kommentar', 'コメント'],
      ['svg[aria-label*="Yorum" i]', 'svg[aria-label*="Comment" i]']
    );
  }

  function openCommentsDrawer() {
    const kind = hostKind();
    const target = findCommentButton();
    const existingInlineTt = kind === 'tt' && isTikTokPermalinkPage();
    if (!target && !existingInlineTt) return;
    if (state.hudEls?.statsPop) {
      state.hudEls.statsPop.classList.remove('open');
    }
    state.dmGraceUntil = Date.now() + 1100;
    state.dialogWasOpen = true;
    state.commentsMode = true;
    document.documentElement?.classList.add('vs-dialog-open', 'vs-comment-open');
    const hudHost = document.getElementById('vibescroll-hud-host');
    if (hudHost) hudHost.style.display = 'none';
    const topHost = document.getElementById('vibescroll-top-host');
    if (topHost) topHost.style.display = 'none';
    const friendsBadge = document.getElementById('vibescroll-friends-badge');
    if (friendsBadge) friendsBadge.style.display = 'none';

    // TikTok single-video permalinks already render the comment list inline in DOM — promote it directly
    if (existingInlineTt) {
      const inlineSheet = findOpenCommentSheet();
      if (inlineSheet) {
        applyCommentSheetNow(inlineSheet);
        return;
      }
    }

    // Catch the newly mounted comment drawer on the exact mutation frame (zero jump)
    let sheetObs = null;
    if (document.body) {
      sheetObs = new MutationObserver(() => {
        if (!state.commentsMode) {
          sheetObs?.disconnect();
          return;
        }
        const sheet = findOpenCommentSheet();
        if (sheet) {
          applyCommentSheetNow(sheet);
          sheetObs?.disconnect();
        }
      });
      sheetObs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['visibility', 'class', 'style'] });
      setTimeout(() => sheetObs?.disconnect(), 1800);
    }

    if (target) {
      if (kind === 'tt') {
        clickTikTokTarget(target);
      } else if (kind === 'yt') {
        // Unmask button ancestors briefly so YouTube's Polymer/Wiz visibility checks accept the click
        const unmasked = [];
        let cur = target;
        while (cur && cur !== document.body) {
          if (cur.getAttribute('data-vs-away') === '1') {
            cur.removeAttribute('data-vs-away');
            unmasked.push(cur);
          }
          cur = cur.parentElement;
        }
        const prevPe = target.style.pointerEvents;
        target.style.pointerEvents = 'auto';
        try {
          target.focus?.();
          target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window }));
        } catch (_) {
          try { target.click(); } catch (_) {}
        }
        target.style.pointerEvents = prevPe;
        setTimeout(() => {
          for (const el of unmasked) {
            if (el.isConnected && !el.closest('[data-vs-comment-sheet="1"]')) {
              el.setAttribute('data-vs-away', '1');
            }
          }
        }, 120);
      } else {
        clickNativeSafely(target);
      }
    }
    setTimeout(() => {
      const s = findOpenCommentSheet();
      if (s && state.commentsMode) applyCommentSheetNow(s);
      syncDialogVisibility();
    }, 80);
    setTimeout(() => {
      const s = findOpenCommentSheet();
      if (s && state.commentsMode) applyCommentSheetNow(s);
      syncDialogVisibility();
    }, 280);
  }

  function findLikeButton() {
    if (hostKind() === 'tt') return findTikTokAction('like');
    if (hostKind() === 'yt') return findYtAction('like');
    return findActionButtonNearActiveReel(
      ['like', 'unlike', 'beğen', 'beğenmekten vazgeç', 'gefällt mir'],
      ['#like-button button']
    );
  }

  function findSaveButton() {
    if (hostKind() === 'tt') return findTikTokAction('save');
    if (hostKind() === 'yt') return findYtAction('menu');
    return findActionButtonNearActiveReel(
      ['save', 'remove', 'kaydet', 'kaldır', 'speichern', 'entfernen', 'bookmark'],
      []
    );
  }

  function findShareButton() {
    if (hostKind() === 'tt') return findTikTokAction('share');
    if (hostKind() === 'yt') return findYtAction('share');
    return findActionButtonNearActiveReel(
      ['share', 'paylaş', 'send', 'gönder', 'teilen', 'direct'],
      ['#share-button button']
    );
  }

  function getActiveReelUrl() {
    if (hostKind() === 'fr') return friendsItem()?.url || '';
    if (hostKind() === 'yt') {
      return location.href.split('?')[0];
    }
    const v = state.stageVideo || pickBestVideo();
    if (hostKind() === 'tt' && v) {
      const post = tiktokItem(v);
      if (post?.id && post.author.uniqueId) {
        return `https://www.tiktok.com/@${post.author.uniqueId}/${post.imagePost ? 'photo' : 'video'}/${post.id}`;
      }
      const card = findTikTokCard(v);
      const direct = card?.querySelector('a[href*="/video/"], a[href*="/photo/"]');
      if (direct && direct.href) return direct.href;

      // Reconstruct real TikTok video URL from @author link (card or anchoring-chrome) + xgwrapper-<n>-<videoId>
      const authorLink =
        card?.querySelector('a[href*="/@"]') ||
        document.querySelector('[data-e2e="video-author-avatar"][href*="/@"], [data-e2e="cinema-creator-identity"] a[href*="/@"]');
      const xg = v.closest('[id^="xgwrapper-"]') || card?.querySelector('[id^="xgwrapper-"]');
      const idMatch = xg?.id?.match(/(\d{15,22})$/);
      if (authorLink && idMatch) {
        const base = authorLink.href.split('?')[0].replace(/\/$/, '');
        return `${base}/video/${idMatch[1]}`;
      }
      if (authorLink && authorLink.href) return authorLink.href;
    }
    if (v) {
      let cur = v.parentElement;
      for (let i = 0; i < 12 && cur && cur !== document.body; i++) {
        const link = cur.querySelector('a[href*="/reel/"], a[href*="/reels/"], a[href*="/video/"]');
        if (link && link.href) return link.href;
        cur = cur.parentElement;
      }
    }
    return location.href;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    fallbackCopy(text);
    return Promise.resolve();
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch (_) {}
  }

  function persistVolume(level) {
    clearTimeout(state.volumeSaveTimer);
    state.volumeSaveTimer = setTimeout(() => {
      window.location.href = `https://vibescroll.internal/set-volume?level=${level.toFixed(2)}`;
    }, 180);
  }

  function extractCountFromText(raw) {
    if (!raw) return '';
    const cleaned = String(raw).replace(/[\u00a0\u202f]/g, ' ').trim();
    if (!cleaned) return '';
    // Match short localized counts like 40, 1.044, 25.6K, 10,3 B, 1.2M, 37K, 509
    const compact = cleaned.match(/(\d+(?:[.,]\d+)?(?:\s*(?:[KMB]|bin|mn|b|m|tsd|mio|万|億))?)/i);
    if (!compact) return '';
    let val = compact[1].replace(/\s+/g, ' ').trim();
    // Convert verbose aria-label words like "37 thousand" / "1.2 million" into compact display
    if (/thousand/i.test(cleaned) && !/[KMB]/i.test(val)) val = `${val}K`;
    else if (/million/i.test(cleaned) && !/[KMB]/i.test(val)) val = `${val}M`;
    else if (/billion/i.test(cleaned) && !/[KMB]/i.test(val)) val = `${val}B`;
    return val;
  }

  function extractCountFromNode(node) {
    if (!node) return '';
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const parts = [];
    let n;
    while ((n = walker.nextNode())) {
      const p = n.parentElement;
      if (!p) continue;
      if (p.closest('svg, style, script')) continue;
      const txt = (n.nodeValue || '').replace(/[\u00a0\u202f]/g, ' ').trim();
      if (!txt) continue;
      if (/^\d[\d.,\s]*(?:[KMB]|bin|mn|b|m|tsd|mio|万|億)?$/i.test(txt)) {
        return txt.replace(/\s+/g, ' ');
      }
      parts.push(txt);
    }
    const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (joined && joined.length <= 28) {
      return extractCountFromText(joined);
    }
    return '';
  }

  function getActiveVideoStats() {
    const kind = hostKind();
    let likes = '';
    let comments = '';

    if (kind === 'tt') {
      likes = (
        document.querySelector('[data-e2e="like-count"], [data-e2e="browse-like-count"]')?.textContent || ''
      ).trim();
      comments = (
        document.querySelector('[data-e2e="comment-count"], [data-e2e="browse-comment-count"]')?.textContent || ''
      ).trim();
    } else if (kind === 'yt') {
      const root = findYtActiveRenderer();
      const likeWrap = root.querySelector('#like-button, like-button-view-model');
      const likeBtn = findYtAction('like');
      likes =
        extractCountFromNode(likeWrap) ||
        extractCountFromText(likeBtn?.getAttribute('aria-label') || '');

      const commentWrap = root.querySelector('#comments-button');
      const commentBtn =
        root.querySelector('#comments-button button') ||
        root.querySelector(
          'button[aria-label*="comment" i], button[aria-label*="yorum" i], button[aria-label*="kommentar" i], button[aria-label*="コメント" i]'
        );
      comments =
        extractCountFromNode(commentWrap || commentBtn?.closest('button-view-model') || commentBtn?.parentElement) ||
        extractCountFromText(commentBtn?.getAttribute('aria-label') || '');
    } else if (kind === 'ig') {
      const card = findSingleVideoCard(state.stageVideo || pickBestVideo()) || document;
      const findIgCounter = (matchLabels) => {
        const svgs = card.querySelectorAll('svg[aria-label]');
        for (const svg of svgs) {
          const lbl = (svg.getAttribute('aria-label') || '').toLocaleLowerCase('tr');
          if (!matchLabels.some((m) => lbl === m || lbl.startsWith(m))) continue;
          const btn = svg.closest('[role="button"], button') || svg.parentElement;
          if (!btn) continue;
          // Climb to the outermost ancestor that still contains only this single action SVG
          let group = btn;
          let cur = btn.parentElement;
          for (let up = 0; up < 6 && cur && cur !== card; up++) {
            if (cur.querySelectorAll('svg').length === 1) {
              group = cur;
              cur = cur.parentElement;
            } else {
              break;
            }
          }
          // Try group itself, its immediate next sibling, and the parent's sibling span/div
          const candidates = [
            group,
            group.nextElementSibling,
            btn.nextElementSibling,
            group.parentElement?.nextElementSibling,
          ];
          for (const cand of candidates) {
            const hit = extractCountFromNode(cand);
            if (hit) return hit;
          }
          // Fallback: check aria-label on button or link siblings
          const btnAria = extractCountFromText(btn.getAttribute('aria-label') || '');
          if (btnAria) return btnAria;
        }
        return '';
      };
      likes = findIgCounter(['beğen', 'beğenmekten vazgeç', 'like', 'unlike', 'gefällt mir']);
      comments = findIgCounter(['yorum', 'comment', 'kommentar']);
      // Extra fallback for Instagram Reels where Like count is rendered in a sibling link/span below Like SVG
      if (!likes) {
        const likeLinks = card.querySelectorAll('a[href*="/liked_by/"], span[dir="auto"]');
        for (const el of likeLinks) {
          const txt = (el.textContent || '').replace(/[\u00a0\u202f]/g, ' ').trim();
          if (/^\d+(?:[.,]\d+)?(?:\s*(?:[KMB]|bin|mn|b|m|tsd|mio|万|億))?$/i.test(txt)) {
            likes = txt;
            break;
          }
        }
      }
    }

    return {
      kind,
      likes: likes || '—',
      comments: comments || '—',
    };
  }

  function updateHoverStats() {
    if (!state.hudEls || !state.hudEls.statsPop) return;
    const stats = getActiveVideoStats();
    state.hudEls.statsPop.dataset.plat = stats.kind;
    state.hudEls.statLikes.textContent = stats.likes;
    state.hudEls.statComments.textContent = stats.comments;
  }

  function setShareOpen(open) {
    state.shareOpen = Boolean(open);
    if (!state.hudEls) return;
    state.hudEls.sharePop.classList.toggle('open', state.shareOpen);
    state.hudEls.shareBtn.classList.toggle('active', state.shareOpen);
    if (state.shareOpen && state.hudEls.statsPop) {
      state.hudEls.statsPop.classList.remove('open');
    }
    if (state.shareOpen) {
      const url = getActiveReelUrl();
      const shortUrl = url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 38);
      state.hudEls.shareUrlPreview.textContent = shortUrl;
    }
  }

  function tHud(key) {
    const dict = HUD_I18N[state.language] || HUD_I18N.en;
    return dict[key] || HUD_I18N.en[key] || key;
  }

  function applyThemeToDom() {
    if (document.documentElement) {
      document.documentElement.style.setProperty('--vs-accent', state.accentHex);
    }
    const host = document.getElementById('vibescroll-hud-host');
    if (host) {
      host.style.setProperty('--vs-accent', state.accentHex);
    }
    const topHost = document.getElementById('vibescroll-top-host');
    if (topHost) {
      topHost.style.setProperty('--vs-accent', state.accentHex);
    }
    const splashHost = document.getElementById('vibescroll-splash-host');
    if (splashHost) {
      splashHost.style.setProperty('--vs-accent', state.accentHex);
    }
  }

  function formatSeconds(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function updateProgressBar() {
    if (!state.hudEls || !state.hudEls.progFill) return;
    const v = state.stageVideo;
    if (!v || !v.isConnected || !Number.isFinite(v.duration) || v.duration <= 0) {
      state.hudEls.progWrap.style.opacity = '0';
      return;
    }
    state.hudEls.progWrap.style.opacity = '';
    const ratio = Math.max(0, Math.min(1, (v.currentTime || 0) / v.duration));
    state.hudEls.progFill.style.transform = `scaleX(${ratio})`;
    state.hudEls.timeCur.textContent = formatSeconds(v.currentTime || 0);
    state.hudEls.timeDur.textContent = formatSeconds(v.duration);
  }

