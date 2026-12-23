  function ensureFriendsSenderBadge() {
    if (!document.body) return;
    let host = document.getElementById('vibescroll-friends-badge');
    if (!state.friendsMode || !state.friendsMeta) {
      if (host) host.style.display = 'none';
      return;
    }
    if (!host) {
      host = document.createElement('div');
      host.id = 'vibescroll-friends-badge';
      host.style.position = 'fixed';
      host.style.left = '12px';
      host.style.bottom = '86px';
      host.style.zIndex = '2147483644';
      host.style.pointerEvents = 'auto';

      const shadow = host.attachShadow({ mode: 'open' });
      appendStyle(
        shadow,
        `
          .card {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 5px 6px 5px 6px;
            border-radius: 999px;
            background: rgba(14, 14, 18, 0.84);
            border: 1px solid rgba(255, 255, 255, 0.14);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
            font-family: "Segoe UI", system-ui, sans-serif;
            color: #ffffff;
          }
          .avatar-wrap {
            position: relative;
            width: 30px;
            height: 30px;
            flex-shrink: 0;
          }
          .avatar-img,
          .avatar-fallback {
            width: 30px;
            height: 30px;
            border-radius: 50%;
            object-fit: cover;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #27272a;
            border: 1px solid rgba(255, 255, 255, 0.22);
            color: #f4f4f5;
            font-size: 12px;
            font-weight: 700;
            text-transform: uppercase;
          }
          .plat-dot {
            position: absolute;
            right: -2px;
            bottom: -2px;
            width: 15px;
            height: 15px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            border: 1.5px solid #101014;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.65);
          }
          .plat-dot.ig {
            background: linear-gradient(135deg, #f58529, #dd2a7b 55%, #8134af);
          }
          .plat-dot.tt {
            background: #09090b;
          }
          .plat-dot svg {
            width: 9px;
            height: 9px;
            stroke: #ffffff;
            fill: none;
            stroke-width: 2.3;
            stroke-linecap: round;
            stroke-linejoin: round;
          }
          .txt {
            display: flex;
            flex-direction: column;
            line-height: 1.18;
            padding-right: 2px;
          }
          .via {
            font-size: 11.5px;
            font-weight: 700;
            color: #f4f4f5;
            max-width: 132px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .sub {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-size: 10px;
            color: #a1a1aa;
            font-weight: 600;
          }
          .sub .cnt {
            color: #4ade80;
          }
          .watched-btn {
            all: unset;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 5px 10px;
            border-radius: 999px;
            background: rgba(34, 197, 94, 0.22);
            border: 1px solid rgba(74, 222, 128, 0.45);
            color: #86efac;
            font-size: 11px;
            font-weight: 700;
            cursor: pointer;
            transition: background 0.14s ease, color 0.14s ease, transform 0.08s ease;
            flex-shrink: 0;
          }
          .watched-btn:disabled {
            background: none;
            border-color: transparent;
            cursor: default;
          }
          .watched-btn:not(:disabled):hover {
            background: #22c55e;
            border-color: #22c55e;
            color: #052e16;
          }
          .watched-btn:active {
            transform: scale(0.94);
          }
          .watched-btn svg {
            width: 12px;
            height: 12px;
            stroke: currentColor;
            fill: none;
            stroke-width: 2.6;
            stroke-linecap: round;
            stroke-linejoin: round;
          }
        `
      );
      shadow.appendChild(domEl('div', { class: 'card', id: 'fCard' }));
      document.body.appendChild(host);
    }

    host.style.display = state.dialogWasOpen ? 'none' : 'block';
    const card = host.shadowRoot?.getElementById('fCard');
    if (!card) return;
    while (card.firstChild) card.removeChild(card.firstChild);

    const isTt = state.friendsMeta.platform === 'tiktok';
    const senderName = String(state.friendsMeta.sender || 'friend').replace(/^@/, '');
    const initial = (senderName.match(/[A-Za-z0-9\u00C0-\u024F]/) || ['?'])[0];
    const avatarUrl = String(state.friendsMeta.avatar || '');

    const avatarWrap = domEl('div', { class: 'avatar-wrap' });
    if (avatarUrl && avatarUrl.startsWith('https://')) {
      const img = domEl('img', { class: 'avatar-img', src: avatarUrl, alt: senderName, referrerpolicy: 'no-referrer' });
      img.addEventListener('error', () => {
        img.replaceWith(domEl('div', { class: 'avatar-fallback', text: initial }));
      });
      avatarWrap.appendChild(img);
    } else {
      avatarWrap.appendChild(domEl('div', { class: 'avatar-fallback', text: initial }));
    }

    const platDot = domEl('div', { class: `plat-dot ${isTt ? 'tt' : 'ig'}`, title: isTt ? 'TikTok' : 'Instagram' }, [
      isTt
        ? svgEl('svg', { viewBox: '0 0 24 24' }, [
            svgEl('path', { d: 'M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5' }),
          ])
        : svgEl('svg', { viewBox: '0 0 24 24' }, [
            svgEl('rect', { x: 2, y: 2, width: 20, height: 20, rx: 5, ry: 5 }),
            svgEl('circle', { cx: 12, cy: 12, r: 4 }),
            svgEl('circle', { cx: 17.5, cy: 6.5, r: 0.9 }),
          ]),
    ]);
    avatarWrap.appendChild(platDot);

    const senderLabel = /\s/.test(senderName) ? senderName : `@${senderName}`;
    const txt = domEl('div', { class: 'txt' }, [
      domEl('span', { class: 'via', text: `via ${senderLabel}` }),
      domEl('span', { class: 'sub' }, [
        domEl('span', { text: isTt ? 'TikTok' : 'Instagram' }),
        domEl('span', { text: '·' }),
        domEl('span', {
          class: 'cnt',
          text: `${state.friendsMeta.index || 1} / ${state.friendsMeta.total || 1}`,
        }),
      ]),
    ]);

    const watchedBtn = domEl('button', { class: 'watched-btn', type: 'button', title: tHud('markWatched') }, [
      svgEl('svg', { viewBox: '0 0 24 24' }, [
        svgEl('polyline', { points: '20 6 9 17 4 12' }),
      ]),
      domEl('span', { text: tHud('markWatched') }),
    ]);
    watchedBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    watchedBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      if (state.navigating) return;
      state.navigating = true;
      setLoadingIndicator(true);
      pauseAndMute();
      window.location.href = 'https://vibescroll.internal/friends-mark-watched';
    });

    if (state.friendsMeta.watched) {
      watchedBtn.disabled = true;
      watchedBtn.title = '';
      watchedBtn.lastChild.textContent = tHud('watched');
    }

    card.append(avatarWrap, txt, watchedBtn);
  }

