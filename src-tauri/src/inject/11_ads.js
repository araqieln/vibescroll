  // Sponsored videos. YouTube and TikTok mark them in the list they send, so they are taken out before the
  // site ever loads them. Instagram sends them in an answer of their own, which is emptied. Whatever still gets
  // through is passed over while swiping.
  // If a site changes its marks, ads simply show again; nothing else depends on this.
  const youtubeAds = new Set();

  // Signed out, YouTube starts every visit with the same few Shorts. The ones already played are remembered on
  // this computer and taken out of the lists, as long as something new is left in them.
  const SEEN_KEY = 'vibescroll-seen-shorts';
  const MAX_SEEN = 3000;
  const seenShorts = new Set(hostKind() === 'yt' ? readSeenShorts() : []);

  function readSeenShorts() {
    try {
      return JSON.parse(localStorage.getItem(SEEN_KEY)) || [];
    } catch (_) {
      return [];
    }
  }

  const shortOnScreen = () => location.pathname.match(/^\/shorts\/([\w-]+)/)?.[1];

  function rememberShort() {
    const id = hostKind() === 'yt' && shortOnScreen();
    if (!id) return;
    if (!state.startChecked) {
      state.startChecked = true;
      if (seenShorts.has(id)) navigateFeed(1);
      return;
    }
    if (seenShorts.has(id) || !(state.stageVideo?.currentTime > 1)) return;
    seenShorts.add(id);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...seenShorts].slice(-MAX_SEEN)));
    } catch (_) {}
  }

  function withoutAds(url, data) {
    if (/\/youtubei\/v1\/reel\/reel_watch_sequence/.test(url) && Array.isArray(data.entries)) {
      const isAd = (entry) => entry.command?.reelWatchEndpoint?.adClientParams?.isAd === true;
      for (const entry of data.entries.filter(isAd)) youtubeAds.add(entry.command.reelWatchEndpoint.videoId);
      const lessAds = state.skipAds && trimList(data, 'entries', isAd);
      const isSeen = (entry) => seenShorts.has(entry.command?.reelWatchEndpoint?.videoId);
      return trimList(data, 'entries', isSeen) || lessAds;
    }
    if (state.skipAds && /\/api\/\w+\/item_list\//.test(url) && Array.isArray(data.itemList)) {
      return trimList(data, 'itemList', (item) => item.isAd === true);
    }
    return false;
  }

  /** Returns whether anything was removed. An all-ad list stays, because an empty one ends the feed. */
  function trimList(data, key, isAd) {
    const rest = data[key].filter((entry) => !isAd(entry));
    if (!rest.length || rest.length === data[key].length) return false;
    data[key] = rest;
    return true;
  }

  function filterSiteLists() {
    const siteFetch = window.fetch;
    window.fetch = async function (...args) {
      const response = await siteFetch.apply(this, args);
      const url = String(args[0]?.url || args[0]);
      if (!response.ok || !/reel_watch_sequence|\/item_list\//.test(url)) return response;
      try {
        const data = await response.clone().json();
        if (!withoutAds(url, data)) return response;
        const { status, statusText, headers } = response;
        return new Response(JSON.stringify(data), { status, statusText, headers });
      } catch (_) {
        return response;
      }
    };
  }
  if (hostKind() === 'yt' || hostKind() === 'tt') filterSiteLists();

  function withoutInstagramAds(body) {
    try {
      return body.split('\n').map((line) => {
        if (!line.includes('"ad_media_items"')) return line;
        const answer = JSON.parse(line);
        const units = answer.data?.xdt_injected_reels_units;
        if (!units?.ad_media_items?.length) return line;
        units.ad_media_items = [];
        return JSON.stringify(answer);
      }).join('\n');
    } catch (_) {
      return body;
    }
  }

  function filterInstagramAds() {
    const proto = window.XMLHttpRequest.prototype;
    for (const name of ['responseText', 'response']) {
      const site = Object.getOwnPropertyDescriptor(proto, name);
      Object.defineProperty(proto, name, {
        ...site,
        get() {
          const body = site.get.call(this);
          return state.skipAds && this.readyState === 4 && typeof body === 'string' ? withoutInstagramAds(body) : body;
        },
      });
    }
  }
  if (hostKind() === 'ig') filterInstagramAds();

  function isSponsored(video) {
    if (!state.skipAds || !video) return false;
    if (hostKind() === 'yt') return youtubeAds.has(shortOnScreen());
    if (hostKind() === 'tt') return Boolean(tiktokItem(video)?.isAd);
    if (hostKind() !== 'ig') return false;
    const card = findSingleVideoCard(video);
    return [...(card?.querySelectorAll('span, a, div') || [])].some(
      (el) => !el.childElementCount && /^(sponsorlu|sponsored|gesponsert|anzeige|広告)$/i.test(el.textContent.trim())
    );
  }

  /** TikTok's own record of the post, read from the components around it. */
  function tiktokItem(inside) {
    for (let el = inside, up = 0; el && up < 6; el = el.parentElement, up++) {
      const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
      for (let fiber = el[key], i = 0; fiber && i < 14; fiber = fiber.return, i++) {
        const item = fiber.memoizedProps?.item;
        if (item?.author && (item.video || item.imagePost)) return item;
      }
    }
    return null;
  }
