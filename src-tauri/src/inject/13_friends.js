  // Friends player: one nearly empty page that plays the video files directly, so nothing has to load
  // between two videos. The original post opens in the same pane for likes and comments.
  const FRIENDS_PAGE = 'https://www.tiktok.com/robots.txt';
  const REACTIONS = ['❤️', '😂', '👍'];

  function isFriendsPlayer() {
    return (state.friendsMode || state.lightFeed) && location.pathname === '/robots.txt';
  }

  function friendsIndex() {
    const id = isFriendsPlayer() ? state.stageVideo?.dataset.friend : state.friends.current;
    return state.friends.queue.findIndex((it) => it.id === id);
  }

  function friendsItem() {
    return state.friends.queue[friendsIndex()] || null;
  }

  function friendsSend(path, params) {
    window.location.href = `https://vibescroll.internal/${path}?${new URLSearchParams(params || {})}`;
  }

  function syncFriends(next) {
    const last = state.friends;
    state.friends = next;
    if (isFriendsPlayer()) {
      buildFriendsFeed();
      const shown = friendsItem();
      // The player keeps its own place, except when the list starts over or something new ends the wait
      const arrived = state.friendsEnded && next.current && next.queue.length > last.queue.length;
      if (!shown || arrived || next.visit !== last.visit) {
        showFriendsVideo(next.current);
      }
      loadFriendsAround(friendsIndex());
      if (state.lightWaiting && friendsIndex() < next.queue.length - 1) {
        state.lightWaiting = false;
        goToFriend(friendsIndex() + 1, 1);
      }
      renderFriendsEnd();
    }
    ensureFriendsSenderBadge();
  }

  function buildFriendsFeed() {
    if (!document.body) return;
    let feed = document.getElementById('vibescroll-friends-feed');
    if (!feed) {
      document.body.textContent = '';
      document.body.style.margin = '0';
      document.documentElement.style.overflow = 'hidden';
      feed = domEl('main', { id: 'vibescroll-friends-feed' });
      document.body.appendChild(feed);
    }
    const old = new Map([...feed.children].map((card) => [card.dataset.friend, card]));
    let before = feed.firstChild;
    for (const it of state.friends.queue) {
      let card = old.get(it.id);
      old.delete(it.id);
      if (!card) {
        card = domEl('section', { 'data-friend': it.id }, [createFriendsVideo(it.id)]);
        card.style.cssText = 'height:100vh;overflow:hidden';
      }
      // Moving a card would interrupt its video, so only cards out of place are touched
      if (card === before) before = before.nextSibling;
      else feed.insertBefore(card, before);
    }
    for (const [id, card] of old) {
      if (state.stageVideo?.dataset.friend !== id) card.remove();
    }
  }

  function createFriendsVideo(id) {
    const video = domEl('video', { 'data-friend': id, playsinline: '', loop: '', preload: 'none' });
    video.addEventListener('error', () => onFriendsVideoError(video));
    video.addEventListener('loadedmetadata', () => {
      // Square and wide videos would lose their sides
      const wide = video.videoWidth / video.videoHeight > 0.8;
      video.style.setProperty('object-fit', wide ? 'contain' : 'cover', 'important');
    });
    return video;
  }

  /** The video of an entry, or its photo stage. */
  function friendsVideo(id) {
    return [...document.querySelectorAll('#vibescroll-friends-feed > section')].find((card) => card.dataset.friend === id)?.firstElementChild || null;
  }

  /** That an entry holds photos is known only once its address arrives. */
  function usePhotoStage(video) {
    const stage = createPhotoStage();
    stage.dataset.friend = video.dataset.friend;
    const shown = video === state.stageVideo;
    video.replaceWith(stage);
    if (shown) transitionToVideo(stage, 1, false, false);
    return stage;
  }

  /** Loads the neighbours ahead of time and frees everything further away. */
  function loadFriendsAround(index) {
    state.friends.queue.forEach((it, i) => {
      let video = friendsVideo(it.id);
      if (!video) return;
      const near = index >= 0 && i >= index - 1 && i <= index + 2;
      if (it.photos.length) {
        if (!isPhoto(video)) video = usePhotoStage(video);
        if (near !== video.readyState > 0) {
          video.setPhotos(near ? it.photos : [], it.src);
          if (video === state.stageVideo) safePlayVideo(video);
        }
        return;
      }
      if (near && it.src && !video.getAttribute('src')) {
        if (it.poster) video.poster = it.poster;
        video.preload = 'auto';
        video.src = it.src;
        if (video === state.stageVideo) safePlayVideo(video);
      } else if (!near && video.getAttribute('src')) {
        video.removeAttribute('src');
        video.load();
      }
    });
  }

  function showFriendsVideo(id) {
    const video = id && friendsVideo(id);
    if (!video) {
      state.friendsEnded = true;
      clearStage();
      return;
    }
    state.friendsEnded = false;
    if (video !== state.stageVideo) transitionToVideo(video, 1, false, false);
  }

  function navigateFriends(direction) {
    closeReply();
    if (!isFriendsPlayer()) {
      setLoadingIndicator(true);
      pauseAndMute();
      window.location.href = FRIENDS_PAGE;
      return;
    }
    const last = state.friends.queue.length - 1;
    if (state.friendsEnded) {
      if (direction < 0 && last >= 0) goToFriend(last, -1);
      return;
    }
    const target = friendsIndex() + direction;
    if (target < 0) return;
    if (target > last && state.lightFeed) {
      // The video on screen repeats until the site has sent more
      if (!state.lightWaiting) friendsSend('friends-end');
      state.lightWaiting = true;
      setLoadingIndicator(true);
      return;
    }
    if (target > last) {
      state.friendsEnded = true;
      clearStage();
      document.querySelectorAll('video').forEach((v) => v.pause());
      renderFriendsEnd();
      ensureFriendsSenderBadge();
      friendsSend('friends-end');
      return;
    }
    goToFriend(target, direction);
  }

  function goToFriend(index, direction) {
    const it = state.friends.queue[index];
    const video = friendsVideo(it.id);
    if (!video) return;
    const animate = Boolean(state.stageVideo);
    state.friendsEnded = false;
    state.friends.current = it.id;
    if (video.currentTime > 0) video.currentTime = 0;
    loadFriendsAround(index);
    transitionToVideo(video, direction, animate, false);
    renderFriendsEnd();
    ensureFriendsSenderBadge();
    friendsSend('friends-at', { id: it.id });
  }

  function onFriendsVideoError(video) {
    const it = state.friends.queue.find((q) => q.id === video.dataset.friend);
    if (!it?.src || !video.getAttribute('src')) return;
    it.src = '';
    video.removeAttribute('src');
    friendsSend('friends-broken', { id: it.id });
  }

  function markFriendWatched(v) {
    const it = state.friendsMode && isFriendsPlayer() && friendsItem();
    if (!it || it.watched || v.paused || !(v.currentTime >= 3 || v.currentTime >= v.duration * 0.5)) return;
    it.watched = true;
    friendsSend('friends-seen', { id: it.id });
  }

  function openFriendsPost() {
    const it = friendsItem();
    if (!it) return;
    pauseAndMute();
    window.location.href = it.url;
  }

  /** "All caught up", "nothing here yet" and "looking": shown when there is no video to play. */
  function renderFriendsEnd() {
    let host = document.getElementById('vibescroll-friends-end');
    if (!state.friendsEnded) {
      host?.remove();
      return;
    }
    if (state.lightFeed && state.friends.syncing) {
      // The first videos are on their way
      host?.remove();
      if (!state.splashVisible && !state.hidden) showSplash();
      return;
    }
    dismissSplash(true);
    setLoadingIndicator(false);
    updateProgressBar();
    if (!host) {
      host = domEl('div', { id: 'vibescroll-friends-end' });
      host.style.cssText = 'position:fixed;inset:0;z-index:2147483640';
      appendStyle(host.attachShadow({ mode: 'open' }), `
        .box { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
          padding: 24px; box-sizing: border-box; text-align: center; background: #0b0b0e; color: #f4f4f5;
          font-family: "Segoe UI", system-ui, sans-serif; }
        img { width: 84px; height: 84px; object-fit: contain; margin-bottom: 8px; }
        h1 { margin: 0; font-size: 17px; font-weight: 650; }
        p { margin: 0; font-size: 13px; color: #a1a1aa; max-width: 260px; }
        .row { display: flex; gap: 8px; margin-top: 14px; }
        button { all: unset; padding: 8px 16px; border-radius: 999px; font-size: 13px; font-weight: 600; cursor: pointer;
          background: rgba(255, 255, 255, 0.1); }
        button:hover { background: rgba(255, 255, 255, 0.18); }
        button:focus-visible { outline: 2px solid #22c55e; outline-offset: 2px; }
        button.main { background: #22c55e; color: #052e16; }
      `);
      document.body.appendChild(host);
    }
    const { syncing, saved } = state.friends;
    const kind = state.lightFeed ? 'lightEmpty' : `friends${syncing ? 'Syncing' : saved ? 'Done' : 'Empty'}`;
    const button = (text, cls, path) => {
      const b = domEl('button', { type: 'button', class: cls, text });
      b.addEventListener('click', () => friendsSend(path));
      return b;
    };
    const box = domEl('div', { class: 'box' }, [
      domEl('img', { src: state.logoDataUri, alt: '' }),
      domEl('h1', { text: tHud(kind) }),
      domEl('p', { text: tHud(`${kind}Sub`) }),
      domEl('div', { class: 'row' }, [
        ...(saved && !state.lightFeed ? [button(tHud('friendsReplay'), 'main', 'friends-replay')] : []),
        ...(syncing ? [] : [button(tHud('friendsRefresh'), '', state.lightFeed ? 'reload-pane' : 'friends-refresh')]),
      ]),
    ]);
    host.shadowRoot.querySelector('.box')?.remove();
    host.shadowRoot.appendChild(box);
  }

  /** Who sent it, the three reactions, and the way back from the original post. */
  function ensureFriendsSenderBadge() {
    if (!document.body) return;
    let host = document.getElementById('vibescroll-friends-badge');
    const it = state.friendsMode && !state.friendsEnded && friendsItem();
    if (!it) {
      host?.remove();
      return;
    }
    const player = isFriendsPlayer();
    const key = JSON.stringify([it.id, it.sender, it.avatar, it.reaction, it.reaction_state, replyNews(it), state.replyOpen, friendsIndex(), state.friends.queue.length, state.language, player]);
    if (!host) {
      host = domEl('div', { id: 'vibescroll-friends-badge' });
      host.style.cssText = 'position:fixed;left:12px;bottom:98px;z-index:2147483644';
      appendStyle(host.attachShadow({ mode: 'open' }), `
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
          .txt { display: flex; flex-direction: column; line-height: 1.18; padding-right: 2px; }
          .via { font-size: 11.5px; font-weight: 700; color: #f4f4f5; max-width: 104px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .sub { font-size: 10px; color: #a1a1aa; font-weight: 600; white-space: nowrap; }
          .sub.failed { color: #fca5a5; }
          .react, .back { all: unset; box-sizing: border-box; cursor: pointer; border-radius: 999px; transition: background 0.14s ease, transform 0.12s ease; }
          .react { width: 28px; height: 28px; display: grid; place-items: center; font-size: 16px; }
          .react:hover { background: rgba(255, 255, 255, 0.16); transform: scale(1.14); }
          .react.on { background: rgba(34, 197, 94, 0.28); box-shadow: inset 0 0 0 1px rgba(74, 222, 128, 0.7); }
          .react.sending { animation: vs-send 0.8s ease-in-out infinite alternate; }
          .react:disabled { cursor: default; }
          .react svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
          .sub.sent { color: #86efac; }
          /* Writing: the same pill turns into the text field */
          .card.writing { box-sizing: border-box; width: min(420px, calc(100vw - 24px)); background: rgba(14, 14, 18, 0.96);
            border-color: rgba(255, 255, 255, 0.3); animation: vs-widen 0.2s cubic-bezier(0.22, 1, 0.36, 1); }
          form { flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px; }
          input { all: unset; flex: 1; min-width: 0; padding: 6px 2px; color: #fff; font: 400 14px "Segoe UI", system-ui, sans-serif; }
          input::placeholder { color: #8b8b94; }
          .send, .cancel { all: unset; box-sizing: border-box; flex-shrink: 0; width: 30px; height: 30px; border-radius: 50%;
            display: grid; place-items: center; cursor: pointer; color: #a1a1aa; transition: background 0.14s ease, color 0.14s ease; }
          .cancel:hover { background: rgba(255, 255, 255, 0.12); color: #fff; }
          .send { background: #fff; color: #0e0e12; }
          .send:disabled { background: transparent; color: #55555e; cursor: default; }
          .send:focus-visible, .cancel:focus-visible { outline: 2px solid #22c55e; }
          .send svg, .cancel svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
          @keyframes vs-widen { from { width: 200px; } }
          @media (prefers-reduced-motion: reduce) { .card.writing { animation: none; } }
          .back { padding: 6px 12px; background: rgba(255, 255, 255, 0.14); font-size: 11.5px; font-weight: 700; white-space: nowrap; }
          .back:hover { background: rgba(255, 255, 255, 0.24); }
          .react:focus-visible, .back:focus-visible { outline: 2px solid #22c55e; }
          @keyframes vs-send { to { opacity: 0.35; } }
          @media (prefers-reduced-motion: reduce) { .react.sending { animation: none; opacity: 0.5; } }
      `);
      document.body.appendChild(host);
    }
    host.style.display = state.dialogWasOpen ? 'none' : 'block';
    // News must not replace the field while the user is typing in it
    if (state.replyOpen && host.shadowRoot.querySelector('form')) return;
    if (host.dataset.key === key) return;
    host.dataset.key = key;

    const isTt = it.platform === 'tiktok';
    const name = /^(friend|\d{1,3})?$/.test(it.sender || '') ? tHud('friendName') : it.sender;
    const letter = () => domEl('div', { class: 'avatar-fallback', text: (name.match(/\p{L}|\d/u) || ['?'])[0] });
    let face = letter();
    if (it.avatar) {
      face = domEl('img', { class: 'avatar-img', src: it.avatar, alt: '', referrerpolicy: 'no-referrer' });
      face.addEventListener('error', () => face.replaceWith(letter()));
    }
    const logo = isTt
      ? [svgEl('path', { d: 'M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5' })]
      : [
          svgEl('rect', { x: 2, y: 2, width: 20, height: 20, rx: 5, ry: 5 }),
          svgEl('circle', { cx: 12, cy: 12, r: 4 }),
          svgEl('circle', { cx: 17.5, cy: 6.5, r: 0.9 }),
        ];
    const failed = it.reaction_state === 'failed' || it.reply_state === 'failed';
    const news = failed ? 'reactFailed' : { sending: 'replySending', sent: 'replySent' }[replyNews(it)];
    const parts = [
      domEl('div', { class: 'avatar-wrap' }, [
        face,
        domEl('div', { class: `plat-dot ${isTt ? 'tt' : 'ig'}` }, [svgEl('svg', { viewBox: '0 0 24 24' }, logo)]),
      ]),
      domEl('div', { class: 'txt' }, [
        domEl('span', { class: 'via', text: name, title: name }),
        domEl('span', {
          class: `sub${failed ? ' failed' : news === 'replySent' ? ' sent' : ''}`,
          text: news ? tHud(news) : `${friendsIndex() + 1} / ${state.friends.queue.length}`,
        }),
      ]),
    ];
    if (player) {
      for (const emoji of REACTIONS) {
        const sending = it.reaction_state === 'sending' && state.friendsEmoji === emoji;
        const btn = domEl('button', { type: 'button', class: 'react', text: emoji, title: tHud('reactWith') });
        btn.setAttribute('aria-label', `${tHud('reactWith')} ${emoji}`);
        btn.classList.toggle('on', it.reaction === emoji);
        btn.classList.toggle('sending', sending);
        btn.disabled = it.reaction_state === 'sending' || it.reaction === emoji;
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          state.friendsEmoji = emoji;
          it.reaction_state = 'sending';
          ensureFriendsSenderBadge();
          friendsSend('friends-react', { id: it.id, e: emoji });
        });
        parts.push(btn);
      }
      const write = domEl('button', { type: 'button', class: 'react', title: tHud('reply'), 'aria-label': tHud('reply') }, [
        svgEl('svg', { viewBox: '0 0 24 24' }, [
          svgEl('polyline', { points: '9 17 4 12 9 7' }),
          svgEl('path', { d: 'M20 18v-2a4 4 0 0 0-4-4H4' }),
        ]),
      ]);
      write.disabled = it.reply_state === 'sending';
      write.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openReply();
      });
      parts.push(write);
    } else {
      const back = domEl('button', { type: 'button', class: 'back', text: `‹ ${tHud('friendsBack')}` });
      back.addEventListener('click', (ev) => {
        ev.stopPropagation();
        navigateFriends(1);
      });
      parts.push(back);
    }
    const card = domEl('div', { class: `card${state.replyOpen ? ' writing' : ''}` }, state.replyOpen ? [parts[0], replyField(it)] : parts);
    card.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    host.shadowRoot.querySelector('.card')?.remove();
    host.shadowRoot.appendChild(card);
  }

  function openReply() {
    state.replyOpen = true;
    ensureFriendsSenderBadge();
    document.getElementById('vibescroll-friends-badge')?.shadowRoot.querySelector('input')?.focus();
  }

  function closeReply() {
    if (!state.replyOpen) return;
    state.replyOpen = false;
    ensureFriendsSenderBadge();
  }

  /** The text field inside the pill. What was typed stays if it could not be sent. */
  function replyField(it) {
    const icon = (shapes) => svgEl('svg', { viewBox: '0 0 24 24' }, shapes);
    const input = domEl('input', { type: 'text', maxlength: 500, autocomplete: 'off', placeholder: tHud('replyHint'), 'aria-label': tHud('reply') });
    const send = domEl('button', { type: 'submit', class: 'send', title: tHud('replySend'), 'aria-label': tHud('replySend') }, [
      icon([svgEl('line', { x1: 12, y1: 19, x2: 12, y2: 5 }), svgEl('polyline', { points: '5 12 12 5 19 12' })]),
    ]);
    const cancel = domEl('button', { type: 'button', class: 'cancel', title: tHud('replyCancel'), 'aria-label': tHud('replyCancel') }, [
      icon([svgEl('line', { x1: 18, y1: 6, x2: 6, y2: 18 }), svgEl('line', { x1: 6, y1: 6, x2: 18, y2: 18 })]),
    ]);
    const form = domEl('form', null, [input, cancel, send]);
    if (state.replyDraft?.id === it.id) input.value = state.replyDraft.text;
    const check = () => { send.disabled = !input.value.trim(); };
    input.addEventListener('input', () => {
      state.replyDraft = { id: it.id, text: input.value };
      check();
    });
    check();
    cancel.addEventListener('click', closeReply);
    form.addEventListener('click', (ev) => ev.stopPropagation());
    form.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') closeReply();
    });
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      it.reply_state = 'sending';
      closeReply();
      friendsSend('friends-reply', { id: it.id, t: text });
    });
    return form;
  }

  /** "Sent" is news for a few seconds only; then the draft is no longer needed either. */
  function replyNews(it) {
    if (it.reply_state !== 'sent') return it.reply_state;
    const sent = (state.repliesSent ||= new Map());
    if (!sent.has(it.id)) {
      sent.set(it.id, Date.now());
      state.replyDraft = null;
      setTimeout(ensureFriendsSenderBadge, 4100);
    }
    return Date.now() - sent.get(it.id) < 4000 ? 'sent' : '';
  }

