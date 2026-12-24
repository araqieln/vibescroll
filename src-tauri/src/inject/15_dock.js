  function ensureBottomDock() {
    if (!document.body) return;
    if (document.getElementById('vibescroll-hud-host')) return;

    const host = document.createElement('div');
    host.id = 'vibescroll-hud-host';
    host.style.position = 'fixed';
    host.style.bottom = '14px';
    host.style.left = '50%';
    host.style.transform = 'translateX(-50%)';
    host.style.zIndex = '2147483644';
    host.style.display = 'block';

    const shadow = host.attachShadow({ mode: 'open' });
    appendStyle(
      shadow,
      `
        .wrap {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          font-family: "Segoe UI", system-ui, sans-serif;
        }
        .prog-wrap {
          width: 248px;
          display: flex;
          flex-direction: column;
          gap: 3px;
          opacity: 0.72;
          transition: opacity 0.16s ease;
          pointer-events: auto;
        }
        .wrap:hover .prog-wrap {
          opacity: 1;
        }
        .prog-times {
          display: flex;
          justify-content: space-between;
          font-size: 10px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.88);
          text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
          font-variant-numeric: tabular-nums;
          padding: 0 2px;
          pointer-events: none;
        }
        .prog-hit {
          padding: 4px 0;
          cursor: pointer;
          display: flex;
          align-items: center;
        }
        .prog-track {
          position: relative;
          width: 100%;
          height: 3px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.22);
          overflow: hidden;
          transition: height 0.12s ease;
        }
        .prog-hit:hover .prog-track {
          height: 5px;
        }
        .prog-fill {
          position: absolute;
          inset: 0;
          background: #ff2638;
          transform-origin: left center;
          transform: scaleX(0);
          will-change: transform;
        }
        .share-pop {
          position: absolute;
          bottom: 72px;
          min-width: 210px;
          padding: 8px;
          border-radius: 14px;
          background: rgba(16, 16, 20, 0.92);
          border: 1px solid rgba(255, 255, 255, 0.15);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
          display: flex;
          flex-direction: column;
          gap: 4px;
          opacity: 0;
          transform: translateY(6px) scale(0.96);
          pointer-events: none;
          transition: opacity 0.14s ease, transform 0.14s ease;
        }
        .share-pop.open {
          opacity: 1;
          transform: translateY(0) scale(1);
          pointer-events: auto;
        }
        .stats-pop {
          position: absolute;
          bottom: 64px;
          left: 0;
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 5px 8px 5px 11px;
          border-radius: 999px;
          background: rgba(14, 14, 18, 0.92);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          box-shadow: 0 10px 26px rgba(0, 0, 0, 0.56);
          pointer-events: none;
          opacity: 0;
          transform: translateY(7px) scale(0.92);
          transition: opacity 0.17s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
          white-space: nowrap;
        }
        .stats-pop.open {
          opacity: 1;
          transform: translateY(0) scale(1);
          pointer-events: auto;
        }
        .stat-item {
          display: flex;
          align-items: center;
          gap: 5px;
          font-size: 11.5px;
          font-weight: 600;
          color: #f4f4f5;
          font-variant-numeric: tabular-nums;
          letter-spacing: -0.01em;
        }
        .stat-item svg {
          width: 13px;
          height: 13px;
          flex-shrink: 0;
        }
        .stat-like .ico-heart,
        .stat-like .ico-thumb {
          fill: currentColor;
          stroke: currentColor;
        }
        .stats-pop[data-plat="ig"] .stat-like { color: #ff3040; }
        .stats-pop[data-plat="tt"] .stat-like { color: #fe2c55; }
        .stats-pop[data-plat="yt"] .stat-like { color: #ff2638; }
        .stats-pop .ico-thumb { display: none; }
        .stats-pop[data-plat="yt"] .ico-heart { display: none; }
        .stats-pop[data-plat="yt"] .ico-thumb { display: block; }
        .stat-like span { color: #ffffff; }
        .stat-comment {
          all: unset;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 8px;
          border-radius: 999px;
          font-size: 11.5px;
          font-weight: 600;
          color: #e4e4e7;
          font-variant-numeric: tabular-nums;
          cursor: pointer;
          transition: background 0.12s ease, color 0.12s ease, transform 0.08s ease;
        }
        .stat-comment:hover {
          background: rgba(255, 255, 255, 0.16);
          color: #ffffff;
        }
        .stat-comment:active {
          transform: scale(0.94);
        }
        .stat-comment svg { stroke: #d4d4d8; width: 13px; height: 13px; flex-shrink: 0; }
        .stat-comment:hover svg { stroke: #ffffff; }
        .stat-sep {
          width: 1px;
          height: 11px;
          background: rgba(255, 255, 255, 0.16);
        }
        .share-url {
          font-size: 10.5px;
          color: #a1a1aa;
          padding: 3px 8px 5px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          margin-bottom: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          font-family: "Cascadia Code", Consolas, monospace;
        }
        .share-item {
          all: unset;
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 7px 9px;
          border-radius: 9px;
          font-size: 12px;
          font-weight: 500;
          color: #f4f4f5;
          cursor: pointer;
          transition: background 0.12s ease;
        }
        .share-item:hover {
          background: rgba(255, 255, 255, 0.12);
        }
        .share-item.done {
          color: #22c55e;
        }
        .share-item svg {
          width: 14px;
          height: 14px;
        }
        .dock {
          display: flex;
          align-items: center;
          gap: 2px;
          padding: 5px 7px;
          border-radius: 999px;
          background: rgba(14, 14, 17, 0.64);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          box-shadow: 0 6px 24px rgba(0, 0, 0, 0.55);
          opacity: 0.6;
          transition: opacity 0.16s ease, background 0.16s ease;
        }
        .dock:hover,
        .dock.has-pop {
          opacity: 1;
          background: rgba(14, 14, 17, 0.92);
        }
        .dock button {
          all: unset;
          width: 30px;
          height: 30px;
          border-radius: 999px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          color: #f4f4f5;
          transition: background 0.12s ease, transform 0.08s ease, color 0.12s ease;
          flex-shrink: 0;
        }
        .dock button:hover,
        .dock button.active {
          background: rgba(255, 255, 255, 0.15);
        }
        .dock button:active {
          transform: scale(0.92);
        }
        .dock button.liked svg {
          fill: var(--vs-accent, #f472b6);
          stroke: var(--vs-accent, #f472b6);
        }
        .dock button.saved svg {
          fill: #f59e0b;
          stroke: #f59e0b;
        }
        .dock button.reposted svg {
          stroke: #facc15;
        }
        .dock button.reposted {
          background: rgba(250, 204, 21, 0.16);
        }
        #speedBtn {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: -0.02em;
          font-variant-numeric: tabular-nums;
          color: #e4e4e7;
        }
        #speedBtn[data-fast="1"] {
          color: var(--vs-accent, #f472b6);
          background: color-mix(in srgb, var(--vs-accent, #f472b6) 20%, transparent);
        }
        .vol-group {
          display: flex;
          align-items: center;
          border-radius: 999px;
          padding-right: 0;
          transition: background 0.12s ease, padding 0.12s ease;
        }
        .vol-group:hover,
        .vol-group.dragging {
          background: rgba(255, 255, 255, 0.08);
          padding-right: 8px;
        }
        .vol-drawer {
          display: flex;
          align-items: center;
          gap: 5px;
          width: 0;
          overflow: hidden;
          opacity: 0;
          transition: width 0.14s ease, opacity 0.12s ease;
        }
        .vol-group:hover .vol-drawer,
        .vol-group.dragging .vol-drawer {
          width: 64px;
          opacity: 1;
        }
        #volSlider {
          -webkit-appearance: none;
          appearance: none;
          width: 58px;
          height: 4px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.25);
          outline: none;
          cursor: pointer;
        }
        #volSlider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 11px;
          height: 11px;
          border-radius: 50%;
          background: #ffffff;
          cursor: pointer;
        }
        #volSlider::-webkit-slider-thumb:hover {
          background: var(--vs-accent, #f472b6);
        }
        .sep {
          width: 1px;
          height: 16px;
          background: rgba(255, 255, 255, 0.14);
          margin: 0 2px;
        }
        svg {
          width: 15px;
          height: 15px;
          stroke: currentColor;
          fill: none;
          stroke-width: 1.95;
          stroke-linecap: round;
          stroke-linejoin: round;
        }
        #playBtn svg { fill: currentColor; stroke: none; }
        #playBtn[data-paused="1"] .ico-pause,
        #playBtn[data-paused="0"] .ico-play { display: none; }
        #muteBtn[data-muted="1"] .vol-on { display: none; }
        #muteBtn[data-muted="0"] .vol-off { display: none; }
      `
    );

    const icon = (cls, children) =>
      svgEl('svg', cls ? { class: cls, viewBox: '0 0 24 24' } : { viewBox: '0 0 24 24' }, children);

    const wrap = domEl('div', { class: 'wrap' }, [
      domEl('div', { class: 'stats-pop', id: 'statsPop', 'data-plat': hostKind() }, [
        domEl('div', { class: 'stat-item stat-like' }, [
          icon('ico-heart', [
            svgEl('path', {
              d: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
            }),
          ]),
          icon('ico-thumb', [
            svgEl('path', {
              d: 'M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3',
            }),
          ]),
          domEl('span', { id: 'statLikes', text: '—' }),
        ]),
        domEl('span', { class: 'stat-sep' }),
        domEl('button', { class: 'stat-comment', id: 'statCommentBtn', type: 'button', title: tHud('openComments') }, [
          icon(null, [
            svgEl('path', {
              d: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
            }),
          ]),
          domEl('span', { id: 'statComments', text: '—' }),
        ]),
      ]),
      domEl('div', { class: 'share-pop', id: 'sharePop' }, [
        domEl('div', { class: 'share-url', id: 'shareUrlPreview', text: 'vibescroll' }),
        domEl('button', { class: 'share-item', id: 'shareCopyBtn', type: 'button' }, [
          icon(null, [
            svgEl('rect', { x: 9, y: 9, width: 13, height: 13, rx: 2, ry: 2 }),
            svgEl('path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }),
          ]),
          domEl('span', { id: 'shareCopyLabel', text: 'Copy link' }),
        ]),
        domEl('button', { class: 'share-item', id: 'shareDmBtn', type: 'button' }, [
          icon(null, [
            svgEl('line', { x1: 22, y1: 2, x2: 11, y2: 13 }),
            svgEl('polygon', { points: '22 2 15 22 11 13 2 9 22 2' }),
          ]),
          domEl('span', { id: 'shareDmLabel', text: 'Send via DM' }),
        ]),
      ]),
      domEl('div', { class: 'prog-wrap', id: 'progWrap' }, [
        domEl('div', { class: 'prog-times' }, [
          domEl('span', { id: 'timeCur', text: '0:00' }),
          domEl('span', { id: 'timeDur', text: '0:00' }),
        ]),
        domEl('div', { class: 'prog-hit', id: 'progHit', title: 'Seek' }, [
          domEl('div', { class: 'prog-track' }, [
            domEl('div', { class: 'prog-fill', id: 'progFill' }),
          ]),
        ]),
      ]),
      domEl('div', { class: 'dock', id: 'dock' }, [
        domEl('button', { id: 'railBtn', type: 'button', 'aria-expanded': 'false' }, [
          icon(null, [
            svgEl('rect', { x: 3, y: 4, width: 18, height: 16, rx: 3 }),
            svgEl('line', { x1: 9, y1: 4, x2: 9, y2: 20 }),
          ]),
        ]),
        domEl('button', { id: 'playBtn', type: 'button', 'data-paused': '0' }, [
          icon('ico-pause', [
            svgEl('rect', { x: 6, y: 4, width: 4.5, height: 16, rx: 1.4 }),
            svgEl('rect', { x: 13.5, y: 4, width: 4.5, height: 16, rx: 1.4 }),
          ]),
          icon('ico-play', [svgEl('polygon', { points: '7,4 20,12 7,20' })]),
        ]),
        domEl('button', { id: 'likeBtn', type: 'button', title: 'Like' }, [
          icon(null, [
            svgEl('path', {
              d: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
            }),
          ]),
        ]),
        domEl('button', { id: 'saveBtn', type: 'button', title: 'Save / Bookmark' }, [
          icon(null, [
            svgEl('path', { d: 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z' }),
          ]),
        ]),
        domEl('button', { id: 'repostBtn', type: 'button', title: 'Repost' }, [
          icon(null, [
            svgEl('polyline', { points: '4 8 8 4 12 8' }),
            svgEl('path', { d: 'M8 4v12a4 4 0 0 0 4 4h2' }),
            svgEl('polyline', { points: '20 16 16 20 12 16' }),
            svgEl('path', { d: 'M16 20V8a4 4 0 0 0-4-4h-2' }),
          ]),
        ]),
        domEl('button', { id: 'shareBtn', type: 'button', title: 'Share reel' }, [
          icon(null, [
            svgEl('line', { x1: 22, y1: 2, x2: 11, y2: 13 }),
            svgEl('polygon', { points: '22 2 15 22 11 13 2 9 22 2' }),
          ]),
        ]),
        domEl('button', { id: 'postBtn', type: 'button' }, [
          icon(null, [
            svgEl('path', {
              d: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
            }),
          ]),
        ]),
        domEl('button', {
          id: 'speedBtn',
          type: 'button',
          'data-fast': '0',
          title: 'Playback speed',
          text: '1x',
        }),
        domEl('button', { id: 'refreshBtn', type: 'button' }, [
          icon(null, [
            svgEl('path', { d: 'M23 4v6h-6' }),
            svgEl('path', { d: 'M1 20v-6h6' }),
            svgEl('path', { d: 'M3.5 9a9 9 0 0 1 14.9-3.4L23 10' }),
            svgEl('path', { d: 'M20.5 15a9 9 0 0 1-14.9 3.4L1 14' }),
          ]),
        ]),
        domEl('span', { class: 'sep' }),
        domEl('div', { class: 'vol-group', id: 'volGroup' }, [
          domEl(
            'button',
            { id: 'muteBtn', type: 'button', 'data-muted': '0', title: 'Mute / Unmute' },
            [
              icon('vol-on', [
                svgEl('polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }),
                svgEl('path', { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' }),
                svgEl('path', { d: 'M19.07 4.93a10 10 0 0 1 0 14.14' }),
              ]),
              icon('vol-off', [
                svgEl('polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }),
                svgEl('line', { x1: 23, y1: 9, x2: 17, y2: 15 }),
                svgEl('line', { x1: 17, y1: 9, x2: 23, y2: 15 }),
              ]),
            ]
          ),
          domEl('div', { class: 'vol-drawer' }, [
            domEl('input', {
              id: 'volSlider',
              type: 'range',
              min: 0,
              max: 100,
              step: 1,
              value: 35,
              'aria-label': 'Volume',
            }),
          ]),
        ]),
      ]),
    ]);
    shadow.appendChild(wrap);

    const menuRoot = createMascotMenu();
    const dock = shadow.getElementById('dock');
    const statsPop = shadow.getElementById('statsPop');
    const statLikes = shadow.getElementById('statLikes');
    const statComments = shadow.getElementById('statComments');
    const progWrap = shadow.getElementById('progWrap');
    const progHit = shadow.getElementById('progHit');
    const progFill = shadow.getElementById('progFill');
    const timeCur = shadow.getElementById('timeCur');
    const timeDur = shadow.getElementById('timeDur');
    const railBtn = shadow.getElementById('railBtn');
    const playBtn = shadow.getElementById('playBtn');
    const likeBtn = shadow.getElementById('likeBtn');
    const saveBtn = shadow.getElementById('saveBtn');
    const repostBtn = shadow.getElementById('repostBtn');
    const shareBtn = shadow.getElementById('shareBtn');
    const sharePop = shadow.getElementById('sharePop');
    const shareUrlPreview = shadow.getElementById('shareUrlPreview');
    const shareCopyBtn = shadow.getElementById('shareCopyBtn');
    const shareCopyLabel = shadow.getElementById('shareCopyLabel');
    const shareDmBtn = shadow.getElementById('shareDmBtn');
    const shareDmLabel = shadow.getElementById('shareDmLabel');
    const speedBtn = shadow.getElementById('speedBtn');
    const postBtn = shadow.getElementById('postBtn');
    const refreshBtn = shadow.getElementById('refreshBtn');
    const autoBtn = menuRoot.getElementById('autoBtn');
    const lockBtn = menuRoot.getElementById('lockBtn');
    const gearBtn = menuRoot.getElementById('gearBtn');
    const hideBtn = menuRoot.getElementById('hideBtn');
    const volGroup = shadow.getElementById('volGroup');
    const muteBtn = shadow.getElementById('muteBtn');
    const volSlider = shadow.getElementById('volSlider');

    state.hudEls = {
      dock,
      statsPop,
      statLikes,
      statComments,
      progWrap,
      progHit,
      progFill,
      timeCur,
      timeDur,
      railBtn,
      playBtn,
      likeBtn,
      saveBtn,
      repostBtn,
      shareBtn,
      sharePop,
      shareUrlPreview,
      shareCopyBtn,
      shareCopyLabel,
      shareDmBtn,
      shareDmLabel,
      speedBtn,
      postBtn,
      refreshBtn,
      autoBtn,
      lockBtn,
      gearBtn,
      hideBtn,
      volGroup,
      muteBtn,
      volSlider,
    };

    const stop = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
    };

    shadow.querySelector('.wrap').addEventListener('pointerdown', (ev) => ev.stopPropagation());

    const seekFromEvent = (ev) => {
      const v = state.stageVideo;
      if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
      const r = progHit.getBoundingClientRect();
      if (r.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
      try {
        v.currentTime = ratio * v.duration;
        state.lastTime = v.currentTime;
        updateProgressBar();
      } catch (_) {}
    };

    state.seekFromEvent = seekFromEvent;
    progHit.addEventListener('pointerdown', (ev) => {
      stop(ev);
      state.seeking = true;
      seekFromEvent(ev);
    });

    if (!state.windowDragBound) {
      state.windowDragBound = true;
      window.addEventListener('pointermove', (ev) => {
        if (state.seeking && state.seekFromEvent) state.seekFromEvent(ev);
      });
      window.addEventListener('pointerup', () => {
        state.seeking = false;
        if (state.hudEls?.volGroup?.classList.contains('dragging')) {
          state.hudEls.volGroup.classList.remove('dragging');
          state.hudEls.volSlider?.blur();
        }
      });
    }

    const openStatsPop = () => {
      clearTimeout(state.statsCloseTimer);
      if (state.shareOpen) return;
      updateHoverStats();
      statsPop.classList.add('open');
    };
    const scheduleCloseStatsPop = () => {
      clearTimeout(state.statsCloseTimer);
      state.statsCloseTimer = setTimeout(() => {
        statsPop.classList.remove('open');
      }, 240);
    };

    likeBtn.addEventListener('pointerenter', openStatsPop);
    likeBtn.addEventListener('pointerleave', scheduleCloseStatsPop);
    statsPop.addEventListener('pointerenter', () => clearTimeout(state.statsCloseTimer));
    statsPop.addEventListener('pointerleave', scheduleCloseStatsPop);

    const statCommentBtn = shadow.getElementById('statCommentBtn');
    if (statCommentBtn) {
      statCommentBtn.addEventListener('click', (ev) => {
        stop(ev);
        clearTimeout(state.statsCloseTimer);
        openCommentsDrawer();
      });
    }

    railBtn.addEventListener('click', (ev) => {
      stop(ev);
      setRailOpen(!state.railOpen);
    });

    playBtn.addEventListener('click', (ev) => {
      stop(ev);
      togglePlayPause();
    });

    likeBtn.addEventListener('click', (ev) => {
      stop(ev);
      if (hostKind() === 'tt') {
        triggerTikTokLike(likeBtn);
        setTimeout(updateHoverStats, 350);
        return;
      }
      if (hostKind() === 'yt') {
        triggerYtLike(likeBtn);
        return;
      }
      const target = findLikeButton();
      if (target) {
        clickNativeSafely(target);
        likeBtn.classList.toggle('liked');
        setTimeout(() => {
          syncInstagramActionStates();
          updateHoverStats();
        }, 280);
      }
    });

    saveBtn.addEventListener('click', (ev) => {
      stop(ev);
      if (hostKind() === 'tt') {
        triggerTikTokSave(saveBtn);
        return;
      }
      if (hostKind() === 'yt') {
        triggerYtSave(saveBtn, host);
        return;
      }
      const target = findSaveButton();
      if (target) {
        clickNativeSafely(target);
        saveBtn.classList.toggle('saved');
        setTimeout(syncInstagramActionStates, 250);
      }
    });

    repostBtn.addEventListener('click', (ev) => {
      stop(ev);
      if (hostKind() === 'tt') {
        triggerTikTokRepost(repostBtn);
      }
    });

    shareBtn.addEventListener('click', (ev) => {
      stop(ev);
      setShareOpen(!state.shareOpen);
      dock.classList.toggle('has-pop', state.shareOpen);
    });

    shareCopyBtn.addEventListener('click', (ev) => {
      stop(ev);
      const url = getActiveReelUrl();
      copyText(url).then(() => {
        shareCopyBtn.classList.add('done');
        shareCopyLabel.textContent = tHud('copied');
        setTimeout(() => {
          shareCopyBtn.classList.remove('done');
          shareCopyLabel.textContent = tHud('copyLink');
          setShareOpen(false);
          dock.classList.remove('has-pop');
        }, 900);
      });
    });

    shareDmBtn.addEventListener('click', (ev) => {
      stop(ev);
      setShareOpen(false);
      dock.classList.remove('has-pop');
      state.dmGraceUntil = Date.now() + 900;
      state.dialogWasOpen = true;
      host.style.display = 'none';
      const nativeShare = findShareButton();
      if (nativeShare) {
        if (hostKind() === 'tt') {
          try {
            nativeShare.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
            nativeShare.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
          } catch (_) {}
          clickTikTokTarget(nativeShare);
        } else if (hostKind() === 'yt') {
          clickNativeSafely(nativeShare);
        } else {
          clickNativeSafely(nativeShare);
        }
        setTimeout(syncDialogVisibility, 60);
        setTimeout(syncDialogVisibility, 240);
        setTimeout(syncDialogVisibility, 500);
      }
    });

    postBtn.addEventListener('click', (ev) => {
      stop(ev);
      openFriendsPost();
    });

    speedBtn.addEventListener('click', (ev) => {
      stop(ev);
      state.playbackRate = state.playbackRate >= 1.75 ? 1.0 : 2.0;
      const v = state.stageVideo || pickBestVideo();
      if (v) {
        try {
          v.playbackRate = state.playbackRate;
        } catch (_) {}
      }
      syncHudIcons();
      window.location.href = `https://vibescroll.internal/set-speed?rate=${state.playbackRate}`;
    });

    refreshBtn.addEventListener('click', (ev) => {
      stop(ev);
      if (!state.friendsMode) {
        pauseAndMute();
        showSplash();
      }
      window.location.href = 'https://vibescroll.internal/reload-pane';
    });

    autoBtn.addEventListener('click', (ev) => {
      stop(ev);
      state.autoScroll = !state.autoScroll;
      syncHudIcons();
      window.location.href = `https://vibescroll.internal/set-auto-scroll?enabled=${state.autoScroll ? '1' : '0'}`;
    });

    lockBtn.addEventListener('click', (ev) => {
      stop(ev);
      state.alwaysOpen = !state.alwaysOpen;
      syncHudIcons();
      window.location.href = `https://vibescroll.internal/set-always-open?enabled=${state.alwaysOpen ? '1' : '0'}`;
    });

    gearBtn.addEventListener('click', (ev) => {
      stop(ev);
      setShareOpen(false);
      dock.classList.remove('has-pop');
      window.location.href = 'https://vibescroll.internal/open-settings';
    });

    hideBtn.addEventListener('click', (ev) => {
      stop(ev);
      setShareOpen(false);
      dock.classList.remove('has-pop');
      window.location.href = 'https://vibescroll.internal/hide-overlay';
    });

    muteBtn.addEventListener('click', (ev) => {
      stop(ev);
      const currentlyMuted = state.userMuted || state.volume <= 0.001;
      if (currentlyMuted) {
        state.userMuted = false;
        state.volume = state.lastNonZeroVolume || 0.35;
      } else {
        if (state.volume > 0.02) state.lastNonZeroVolume = state.volume;
        state.userMuted = true;
        state.volume = 0;
      }
      const v = state.stageVideo || pickBestVideo();
      if (v) applyMediaPrefs(v);
      muteBtn.blur();
      syncHudIcons();
      persistVolume(state.volume);
    });

    volSlider.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      volGroup.classList.add('dragging');
    });

    const releaseVolDrag = () => {
      volGroup.classList.remove('dragging');
      volSlider.blur();
    };
    volSlider.addEventListener('pointerup', releaseVolDrag);
    volSlider.addEventListener('change', releaseVolDrag);

    volSlider.addEventListener('input', (ev) => {
      ev.stopPropagation();
      const level = Math.max(0, Math.min(1, Number(volSlider.value) / 100));
      state.volume = level;
      state.userMuted = level <= 0.001;
      if (level > 0.02) state.lastNonZeroVolume = level;
      const v = state.stageVideo || pickBestVideo();
      if (v) applyMediaPrefs(v);
      syncHudIcons();
      persistVolume(level);
    });

    document.body.appendChild(host);
    syncHudIcons();
  }

