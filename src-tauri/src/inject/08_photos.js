  // Photo posts. A photo stage is one element that answers like a <video> (play, pause, currentTime, volume),
  // so swiping, progress bar, auto-scroll and volume treat a photo post like any other video.
  const SECONDS_PER_PHOTO = 3.5;
  const PHOTO_CSS = `
    :host { display: block; background: #000; touch-action: pan-y; }
    .strip { display: flex; width: 100%; height: 100%; transition: translate 0.24s cubic-bezier(0.22, 1, 0.36, 1); }
    img { flex: 0 0 100%; width: 100%; height: 100%; object-fit: contain; pointer-events: none; user-select: none; }
    button { all: unset; position: absolute; top: 50%; width: 34px; height: 34px; margin-top: -17px; border-radius: 50%;
      display: grid; place-items: center; color: #fff; background: rgba(14, 14, 17, 0.62); cursor: pointer;
      opacity: 0.55; transition: opacity 0.16s ease; }
    :host(:hover) button { opacity: 1; }
    button:focus-visible { outline: 2px solid #fff; }
    button[hidden] { display: none; }
    svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .prev { left: 10px; }
    .next { right: 10px; }
    .count { position: absolute; top: 50px; left: 50%; translate: -50% 0; padding: 3px 9px; border-radius: 999px;
      background: rgba(14, 14, 17, 0.62); color: #fff; font: 600 11px "Segoe UI", system-ui, sans-serif; font-variant-numeric: tabular-nums; }
    @media (prefers-reduced-motion: reduce) { .strip { transition: none; } }
  `;

  function isPhoto(el) {
    return Boolean(el?.classList?.contains('vs-photo'));
  }

  function createPhotoStage() {
    const el = domEl('div', { class: 'vs-photo' });
    const strip = domEl('div', { class: 'strip' });
    const count = domEl('div', { class: 'count' });
    const arrow = (cls, points, step) => {
      const btn = domEl('button', { type: 'button', class: cls }, [svgEl('svg', { viewBox: '0 0 24 24' }, [svgEl('polyline', { points })])]);
      btn.addEventListener('click', () => el.stepPhoto(step));
      return btn;
    };
    const prev = arrow('prev', '15 18 9 12 15 6', -1);
    const next = arrow('next', '9 18 15 12 9 6', 1);
    const shadow = el.attachShadow({ mode: 'open' });
    appendStyle(shadow, PHOTO_CSS);
    shadow.append(strip, prev, next, count);

    const music = new Audio();
    music.loop = true;
    music.preload = 'none';
    let photos = [];
    let time = 0;
    let timer = null;

    const say = (name) => el.dispatchEvent(new Event(name));
    const at = () => Math.min(photos.length - 1, Math.floor(time / SECONDS_PER_PHOTO));
    const show = () => {
      const i = at();
      strip.style.translate = `${-100 * i}% 0`;
      // Only the neighbours are kept decoded
      [...strip.children].forEach((img, n) => {
        const near = Math.abs(n - i) <= 1;
        if (near && !img.getAttribute('src')) img.src = photos[n];
        else if (!near) img.removeAttribute('src');
      });
      prev.hidden = i <= 0;
      next.hidden = i >= photos.length - 1;
      count.hidden = photos.length < 2;
      count.textContent = `${i + 1} / ${photos.length}`;
    };
    // TikTok plays the same music from its own hidden card
    const quietSite = () => {
      for (const audio of el.parentElement?.querySelectorAll('audio') || []) if (!audio.paused) audio.pause();
    };
    const tick = () => {
      quietSite();
      time += 0.25 * el.playbackRate;
      if (time >= el.duration) time = 0;
      show();
      say('timeupdate');
    };

    const media = {
      paused: { get: () => timer === null },
      ended: { get: () => false },
      duration: { get: () => (photos.length ? Math.max(2, photos.length) * SECONDS_PER_PHOTO : NaN) },
      currentTime: { get: () => time, set: (t) => { time = Math.max(0, Math.min(t, el.duration - 0.3)); if (photos.length) show(); } },
      readyState: { get: () => (photos.length ? 4 : 0) },
      videoWidth: { get: () => (photos.length ? 9 : 0) },
      videoHeight: { get: () => (photos.length ? 16 : 0) },
      volume: { get: () => music.volume, set: (v) => { music.volume = v; } },
      muted: { get: () => music.muted, set: (m) => { music.muted = m; } },
      playbackRate: { value: 1, writable: true },
    };
    Object.defineProperties(el, media);

    /** Without photos the memory is given back. */
    el.setPhotos = (urls, musicUrl) => {
      photos = urls || [];
      strip.replaceChildren(...photos.map(() => domEl('img', { alt: '', draggable: 'false', referrerpolicy: 'no-referrer' })));
      if (musicUrl) music.src = musicUrl;
      else music.removeAttribute('src');
      if (photos.length) show();
      else { el.pause(); music.load(); }
    };
    el.stepPhoto = (step) => {
      const i = at() + step;
      if (i < 0 || i >= photos.length) return;
      el.currentTime = i * SECONDS_PER_PHOTO;
      say('timeupdate');
    };
    el.play = async () => {
      if (timer !== null || !photos.length) return;
      timer = setInterval(tick, 250);
      say('playing');
      if (music.getAttribute('src')) music.play().catch(() => {});
    };
    el.pause = () => {
      clearInterval(timer);
      timer = null;
      music.pause();
    };
    el.load = () => {};

    let from = null;
    el.addEventListener('pointerdown', (ev) => { from = ev.clientX; });
    el.addEventListener('pointerup', (ev) => {
      const moved = from === null ? 0 : ev.clientX - from;
      from = null;
      if (Math.abs(moved) < 40) return;
      el.stepPhoto(moved < 0 ? 1 : -1);
      el.draggedAt = Date.now();
    });
    return el;
  }

  /** What a TikTok card shows: its video, or a photo stage built from the post's own pictures and music. */
  function tiktokMedia(card) {
    const own = card.querySelector(':scope > .vs-photo');
    if (own) return own;
    const video = card.querySelector('video');
    const post = tiktokItem(video || card.querySelector('section') || card);
    const photos = tiktokPhotos(post);
    if (!photos.length) return video;
    const stage = createPhotoStage();
    stage.setPhotos(photos, post.music?.playUrl);
    card.appendChild(stage);
    return stage;
  }

  function tiktokPhotos(post) {
    return (post?.imagePost?.images || []).map((image) => image.imageURL?.urlList?.[0]).filter(Boolean);
  }

