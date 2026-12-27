  /** The tabs and the bar beside them in Friends are one family. */
  const PILL_CSS = `
        .pill {
          display: flex;
          align-items: center;
          gap: 3px;
          padding: 3px;
          border-radius: 999px;
          background: rgba(14, 14, 17, 0.56);
          border: 1px solid rgba(255, 255, 255, 0.13);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.42);
          opacity: 0.48;
          transition: opacity 0.16s ease, background 0.16s ease;
          font-family: "Segoe UI", system-ui, sans-serif;
        }
        .pill:hover {
          opacity: 1;
          background: rgba(14, 14, 17, 0.92);
        }
        .tab-btn {
          all: unset;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 600;
          color: #d4d4d8;
          cursor: pointer;
          transition: color 0.12s ease;
          white-space: nowrap;
        }
        .tab-btn:hover,
        .tab-btn.active,
        .tab-btn.peer {
          color: #ffffff;
        }
  `;

  function currentPlatformKey() {
    if (state.panePlatform) return state.panePlatform;
    const kind = hostKind();
    return kind === 'tt' ? 'tiktok' : kind === 'yt' ? 'youtube' : kind === 'x' ? 'x' : 'instagram';
  }

  function renderTopSwitcher() {
    const pill = state.topPill;
    if (!pill) return;
    while (pill.firstChild) pill.removeChild(pill.firstChild);

    const me = state.leavingTo || currentPlatformKey();
    const list =
      Array.isArray(state.visiblePlatforms) && state.visiblePlatforms.length
        ? state.visiblePlatforms
        : [{ id: me, label: me === 'tiktok' ? 'TikTok' : me === 'youtube' ? 'Shorts' : 'Reels' }];
    const activeSet = new Set(
      Array.isArray(state.activePanes) && state.activePanes.length ? state.activePanes : [me]
    );
    const isMulti = activeSet.size > 1;

    list.forEach((item) => {
      const isMe = item.id === me;
      const isOpen = activeSet.has(item.id);

      const wrap = domEl('div', {
        class: `tab-wrap${isMe ? ' is-me' : ''}${isOpen && !isMe ? ' is-peer' : ''}`,
      });

      const mainBtn = domEl('button', {
        class: `tab-btn${isMe ? ' active' : ''}${isOpen && !isMe ? ' peer' : ''}`,
        'data-p': item.id,
        type: 'button',
        text: item.label,
      });

      mainBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (state.navigating || state.leavingTo) return;
        if (isMe) {
          if (!state.isAudioOwner) {
            state.isAudioOwner = true;
            const v = state.stageVideo || pickBestVideo();
            if (v) applyMediaPrefs(v);
            syncHudIcons();
            window.location.href = 'https://vibescroll.internal/claim-audio';
          }
          return;
        }
        if (isOpen) {
          // Already visible in another split pane: focus single view on it
          window.location.href = `https://vibescroll.internal/set-platform?p=${item.id}`;
          return;
        }
        leaveFor(item.id);
      });
      wrap.appendChild(mainBtn);

      // Hover '+' to add platform side-by-side, or '−' to close when >1 stream open
      if (state.multiStream && !isOpen && activeSet.size < 3) {
        const addBtn = domEl('button', {
          class: 'split-btn add',
          type: 'button',
          title: tHud('addStream'),
          text: '+',
        });
        addBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          window.location.href = `https://vibescroll.internal/add-pane?p=${item.id}`;
        });
        wrap.appendChild(addBtn);
      } else if (isOpen && isMulti) {
        const rmBtn = domEl('button', {
          class: 'split-btn remove',
          type: 'button',
          title: tHud('removeStream'),
          text: '−',
        });
        rmBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          window.location.href = `https://vibescroll.internal/remove-pane?p=${item.id}`;
        });
        wrap.appendChild(rmBtn);
      }

      pill.appendChild(wrap);
    });

    // Green Friends DM feed button (for Instagram & TikTok) with red unread badge + hover +/−
    const hasSocial = list.some((it) => it.id === 'instagram' || it.id === 'tiktok');
    if (state.friendsEnabled && (hasSocial || state.friendsMode)) {
      pill.appendChild(domEl('span', { class: 'pill-sep' }));
      const isFriendsMe = me === 'friends';
      const isFriendsOpen = activeSet.has('friends');
      const fWrap = domEl('div', {
        class: `tab-wrap friends-wrap${isFriendsMe ? ' is-friends-me' : ''}${isFriendsOpen && !isFriendsMe ? ' is-friends-peer' : ''}`,
      });

      const fBtn = domEl(
        'button',
        {
          class: `tab-btn friends-btn${isFriendsMe ? ' active' : ''}`,
          type: 'button',
          title: tHud('friendsTitle'),
        },
        [
          svgEl(
            'svg',
            { class: 'friends-ico', viewBox: '0 0 24 24' },
            [
              svgEl('path', { d: 'M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2' }),
              svgEl('circle', { cx: 8.5, cy: 7, r: 4 }),
              svgEl('line', { x1: 20, y1: 8, x2: 20, y2: 14 }),
              svgEl('line', { x1: 23, y1: 11, x2: 17, y2: 11 }),
            ]
          ),
        ]
      );

      if (state.friendsUnread > 0) {
        const badgeText = state.friendsUnread > 9 ? '9+' : String(state.friendsUnread);
        fBtn.appendChild(
          domEl('span', { class: `unread-dot${state.freshUnread ? ' fresh' : ''}`, text: badgeText })
        );
      }

      fBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (state.navigating || state.leavingTo) return;
        if (isFriendsMe) {
          openChats(chatSite() || CHAT_SITES[0]);
          return;
        }
        leaveFor('friends');
      });
      fWrap.appendChild(fBtn);

      if (state.multiStream && !isFriendsOpen && activeSet.size < 3) {
        const addF = domEl('button', {
          class: 'split-btn add-friends',
          type: 'button',
          title: tHud('addStream'),
          text: '+',
        });
        addF.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          window.location.href = 'https://vibescroll.internal/add-pane?p=friends';
        });
        fWrap.appendChild(addF);
      } else if (isFriendsOpen && isMulti) {
        const rmF = domEl('button', {
          class: 'split-btn remove',
          type: 'button',
          title: tHud('removeStream'),
          text: '−',
        });
        rmF.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          window.location.href = 'https://vibescroll.internal/remove-pane?p=friends';
        });
        fWrap.appendChild(rmF);
      }

      pill.appendChild(fWrap);
    }
  }

  function ensureTopSwitcher() {
    if (!document.documentElement) return;
    if (document.getElementById('vibescroll-top-host')) return;

    const host = document.createElement('div');
    host.id = 'vibescroll-top-host';
    host.style.position = 'fixed';
    host.style.top = '10px';
    host.style.left = '50%';
    host.style.transform = 'translateX(-50%)';
    host.style.zIndex = '2147483644';
    host.style.display = 'block';

    const shadow = host.attachShadow({ mode: 'open' });
    appendStyle(
      shadow,
      `
        ${PILL_CSS}
        .tab-wrap {
          display: inline-flex;
          align-items: center;
          border-radius: 999px;
          transition: background 0.14s ease;
        }
        .tab-wrap:hover {
          background: rgba(255, 255, 255, 0.08);
        }
        .tab-wrap.is-me {
          background: var(--vs-accent, #f472b6);
        }
        .tab-wrap.is-peer {
          background: rgba(255, 255, 255, 0.14);
          box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.22);
        }
        .split-btn {
          all: unset;
          width: 0;
          height: 18px;
          margin-right: 0;
          overflow: hidden;
          opacity: 0;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 13px;
          font-weight: 700;
          line-height: 1;
          color: #ffffff;
          cursor: pointer;
          transition: width 0.16s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease, margin 0.14s ease, background 0.12s ease;
        }
        .tab-wrap:hover .split-btn {
          width: 18px;
          margin-right: 3px;
          opacity: 1;
        }
        .split-btn.add {
          background: rgba(255, 255, 255, 0.22);
        }
        .split-btn.add:hover {
          background: var(--vs-accent, #f472b6);
        }
        .split-btn.remove {
          background: rgba(0, 0, 0, 0.34);
        }
        .split-btn.remove:hover {
          background: #ef4444;
        }
        .pill-sep {
          width: 1px;
          height: 14px;
          background: rgba(255, 255, 255, 0.16);
          margin: 0 2px;
        }
        .friends-wrap {
          background: rgba(34, 197, 94, 0.16);
          box-shadow: inset 0 0 0 1px rgba(34, 197, 94, 0.38);
        }
        .friends-wrap:hover {
          background: rgba(34, 197, 94, 0.28);
        }
        .friends-wrap.is-friends-me {
          background: #22c55e;
          box-shadow: 0 0 12px rgba(34, 197, 94, 0.55);
        }
        .friends-wrap.is-friends-peer {
          background: rgba(34, 197, 94, 0.32);
          box-shadow: inset 0 0 0 1px rgba(74, 222, 128, 0.7);
        }
        .friends-btn {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 4px 8px;
          color: #4ade80;
        }
        .friends-wrap.is-friends-me .friends-btn {
          color: #052e16;
        }
        .friends-ico {
          width: 14px;
          height: 14px;
          stroke: currentColor;
          fill: none;
          stroke-width: 2.1;
          stroke-linecap: round;
          stroke-linejoin: round;
        }
        .unread-dot {
          position: absolute;
          top: -4px;
          right: -4px;
          min-width: 14px;
          height: 14px;
          padding: 0 3px;
          border-radius: 999px;
          background: #ef4444;
          color: #ffffff;
          font-size: 9px;
          font-weight: 700;
          line-height: 14px;
          text-align: center;
          box-shadow: 0 0 0 1.5px rgba(14, 14, 17, 0.95), 0 2px 6px rgba(239, 68, 68, 0.7);
        }
        .unread-dot.fresh {
          animation: vs-unread 0.7s ease-in-out 4;
        }
        @keyframes vs-unread {
          50% { transform: scale(1.45); }
        }
        .split-btn.add-friends {
          background: rgba(34, 197, 94, 0.32);
          color: #bbf7d0;
        }
        .split-btn.add-friends:hover {
          background: #22c55e;
          color: #052e16;
        }
      `
    );

    const pill = domEl('div', { class: 'pill' });
    pill.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    shadow.appendChild(pill);
    state.topPill = pill;
    // Text runs underneath on X, so the tabs have to be solid there
    if (isReader()) Object.assign(pill.style, { opacity: '1', background: 'rgb(14, 14, 17)' });
    renderTopSwitcher();

    // Outside the body it can stand before the page has one, and no site sweeps it away
    document.documentElement.appendChild(host);
    applyThemeToDom();
  }

  function syncHudIcons() {
    applyThemeToDom();
    if (!state.hudEls) return;
    const isMuted = state.userMuted || state.volume <= 0.001;
    const displayVol = isMuted ? 0 : Math.round(state.volume * 100);

    state.hudEls.likeBtn.title = tHud('like');
    state.hudEls.saveBtn.title = tHud('save');
    state.hudEls.repostBtn.title = tHud('repost');
    state.hudEls.shareBtn.title = tHud('share');
    state.hudEls.gearBtn.title = tHud(state.updateReady ? 'settingsUpdate' : 'settings');
    state.hudEls.hideBtn.title = tHud('hide');
    state.hudEls.refreshBtn.title = tHud('refreshFeed');
    syncMascotMenu();
    state.hudEls.muteBtn.title = tHud('mute');
    // Clicks on the video go to the window behind in this mode, so pausing needs a button
    state.hudEls.playBtn.style.display = state.clickThrough ? '' : 'none';
    state.hudEls.playBtn.title = tHud('playPause');
    state.hudEls.playBtn.setAttribute('aria-label', tHud('playPause'));
    state.hudEls.playBtn.dataset.paused = state.userPaused ? '1' : '0';
    if (!state.hudEls.shareCopyBtn.classList.contains('done')) {
      state.hudEls.shareCopyLabel.textContent = tHud('copyLink');
    }
    state.hudEls.shareDmLabel.textContent =
      hostKind() === 'yt' ? tHud('openShare') : tHud('sendDm');

    const isYt = hostKind() === 'yt';
    const isTt = hostKind() === 'tt';
    // The player shows only what works without the site's page
    const isPlayer = hostKind() === 'fr';
    state.hudEls.likeBtn.style.display = isPlayer ? 'none' : '';
    state.hudEls.shareDmBtn.style.display = isPlayer ? 'none' : '';
    state.hudEls.saveBtn.style.display = isYt || isPlayer ? 'none' : '';
    state.hudEls.repostBtn.style.display = isTt ? '' : 'none';
    state.hudEls.shareBtn.style.display = isYt ? 'none' : '';
    if (isYt) {
      setShareOpen(false);
    }

    if (state.friendsMode) {
      // Everything else is done on the message page
      const { playBtn, speedBtn, volGroup, autoBtn, dock } = state.hudEls;
      for (const el of dock.children) {
        if (![playBtn, speedBtn, volGroup].includes(el)) el.style.display = 'none';
      }
      autoBtn.style.display = 'none';
    }

    if (isReader()) {
      const { refreshBtn, railBtn } = state.hudEls;
      for (const el of state.hudEls.dock.children) el.style.display = el === refreshBtn || (el === railBtn && findRail()) ? '' : 'none';
      state.hudEls.progWrap.style.display = 'none';
      state.hudEls.autoBtn.style.display = 'none';
      const host = state.hudEls.dock.getRootNode().host;
      Object.assign(host.style, { left: state.railOpen ? '80px' : '12px', transform: 'none', transition: 'left 0.22s cubic-bezier(0.22, 1, 0.36, 1)' });
      Object.assign(state.hudEls.dock.style, { opacity: '1', background: 'rgb(14, 14, 17)' });
      railBtn.title = tHud('siteMenu');
      railBtn.setAttribute('aria-label', tHud('siteMenu'));
      railBtn.setAttribute('aria-expanded', String(state.railOpen));
    } else {
      state.hudEls.railBtn.style.display = 'none';
    }

    state.hudEls.muteBtn.dataset.muted = isMuted ? '1' : '0';
    state.hudEls.volSlider.value = String(displayVol);

    const isFast = state.playbackRate >= 1.75;
    state.hudEls.speedBtn.textContent = isFast ? '2x' : '1x';
    state.hudEls.speedBtn.dataset.fast = isFast ? '1' : '0';
    state.hudEls.speedBtn.title = isFast ? tHud('speed2') : tHud('speed1');

    state.hudEls.autoBtn.dataset.on = state.autoScroll ? '1' : '0';
    state.hudEls.autoBtn.title = state.autoScroll ? tHud('autoOn') : tHud('autoOff');

    if (state.hudEls.lockBtn) {
      const isLocked = !state.alwaysOpen;
      state.hudEls.lockBtn.style.display = state.aiMode ? '' : 'none';
      state.hudEls.lockBtn.dataset.locked = isLocked ? '1' : '0';
      state.hudEls.lockBtn.title = isLocked ? tHud('lockAuto') : tHud('lockOpen');
    }
  }

