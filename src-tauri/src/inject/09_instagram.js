  function findActionButtonNearActiveReel(matchLabels, extraSelectors) {
    const v = state.stageVideo || pickBestVideo();

    function searchRoot(root) {
      if (!root) return null;
      const svgs = root.querySelectorAll('svg[aria-label]');
      for (const svg of svgs) {
        const lbl = (svg.getAttribute('aria-label') || '').toLocaleLowerCase('tr');
        if (matchLabels.some((m) => lbl === m || lbl.startsWith(m))) {
          return svg.closest('[role="button"], button') || svg.parentElement;
        }
      }
      const titles = root.querySelectorAll('svg title');
      for (const t of titles) {
        const lbl = (t.textContent || '').trim().toLocaleLowerCase('tr');
        if (matchLabels.some((m) => lbl === m || lbl.startsWith(m))) {
          return t.closest('[role="button"], button') || t.parentElement?.parentElement;
        }
      }
      for (const sel of extraSelectors) {
        const el = root.querySelector(sel);
        if (el) return el.closest('button, [role="button"]') || el;
      }
      return null;
    }

    // Strictly scope to the single-video reel card first so we never click another reel's bookmark/like
    const card = findSingleVideoCard(v);
    if (card) {
      const hit = searchRoot(card);
      if (hit) return hit;
    }
    return searchRoot(document);
  }

  function syncInstagramActionStates() {
    if (hostKind() !== 'ig' || !state.hudEls) return;
    const likeTarget = findLikeButton();
    if (likeTarget) {
      const lbl = (
        likeTarget.querySelector('svg[aria-label]')?.getAttribute('aria-label') || ''
      ).toLocaleLowerCase('tr');
      if (lbl) {
        const isLiked =
          lbl.startsWith('unlike') ||
          lbl.includes('vazgeç') ||
          lbl.includes('beğenme') ||
          lbl.includes('nicht mehr');
        state.hudEls.likeBtn.classList.toggle('liked', isLiked);
      }
    }
    const saveTarget = findSaveButton();
    if (saveTarget) {
      const lbl = (
        saveTarget.querySelector('svg[aria-label]')?.getAttribute('aria-label') || ''
      ).toLocaleLowerCase('tr');
      if (lbl) {
        const isSaved =
          lbl.startsWith('remove') ||
          lbl.startsWith('kaldır') ||
          lbl.startsWith('entfernen') ||
          lbl.startsWith('kaydedildi');
        state.hudEls.saveBtn.classList.toggle('saved', isSaved);
      }
    }
  }

