  // Sponsored videos. YouTube and TikTok mark them in the list they send, so they are taken out before the
  // site ever loads them. Whatever still gets through is passed over while swiping (Instagram always is).
  // If a site changes its marks, ads simply show again; nothing else depends on this.
  const youtubeAds = new Set();

  function withoutAds(url, data) {
    if (/\/youtubei\/v1\/reel\/reel_watch_sequence/.test(url) && Array.isArray(data.entries)) {
      const isAd = (entry) => entry.command?.reelWatchEndpoint?.adClientParams?.isAd === true;
      for (const entry of data.entries.filter(isAd)) youtubeAds.add(entry.command.reelWatchEndpoint.videoId);
      return trimList(data, 'entries', isAd);
    }
    if (/\/api\/\w+\/item_list\//.test(url) && Array.isArray(data.itemList)) {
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
      if (!state.skipAds || !response.ok || !/reel_watch_sequence|\/item_list\//.test(url)) return response;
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

  function isSponsored(video) {
    if (!state.skipAds || !video) return false;
    if (hostKind() === 'yt') return youtubeAds.has(location.pathname.split('/')[2]);
    if (hostKind() === 'tt') return Boolean(tiktokItem(video)?.isAd);
    if (hostKind() !== 'ig') return false;
    const card = findSingleVideoCard(video);
    return [...(card?.querySelectorAll('span, a, div') || [])].some(
      (el) => !el.childElementCount && /^(sponsorlu|sponsored|gesponsert|anzeige|広告)$/i.test(el.textContent.trim())
    );
  }

  /** TikTok's own record of the video, read from the component around it. */
  function tiktokItem(video) {
    for (let el = video, up = 0; el && up < 6; el = el.parentElement, up++) {
      const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
      for (let fiber = el[key], i = 0; fiber && i < 14; fiber = fiber.return, i++) {
        const item = fiber.memoizedProps?.item;
        if (item?.video && item.author) return item;
      }
    }
    return null;
  }
