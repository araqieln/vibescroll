// Collects the next videos of a feed for saver mode: the site's own page is opened off-screen, its lists are
// read as they arrive, and the app closes it again. The page asks for everything itself.
(() => {
  if (window.top !== window.self) return;
  const tiktok = location.hostname.endsWith('tiktok.com');
  const WANTED = 30;
  const HOUR = 3600;
  const now = () => Math.floor(Date.now() / 1000);
  const found = new Map();
  const parcels = [];

  const fromTiktok = (data) => (data.itemList || []).filter((it) => !it.isAd && it.author?.uniqueId).map((it) => {
    const photos = (it.imagePost?.images || []).map((image) => image.imageURL?.urlList?.[0]).filter(Boolean);
    const src = photos.length ? it.music?.playUrl || '' : it.video?.playAddr || '';
    const first = photos[0] || src;
    const query = first ? new URL(first).searchParams : new URLSearchParams();
    return {
      id: it.id, src, photos, poster: photos[0] || it.video?.cover || '',
      url: `https://www.tiktok.com/@${it.author.uniqueId}/${photos.length ? 'photo' : 'video'}/${it.id}`,
      expires: Number(query.get('expire') || query.get('x-expires')) || now() + HOUR,
    };
  });

  // Sponsored reels come in a list of their own, which is not read
  const fromInstagram = (data) => {
    const edges = data.data?.xdt_api__v1__clips__home__connection_v2?.edges || [];
    return edges.map((edge) => edge.node?.media).filter((m) => m?.code && m.video_versions?.length).map((m) => {
      const src = m.video_versions[0].url;
      return {
        id: m.code, src, photos: [], poster: m.image_versions2?.candidates?.[0]?.url || '',
        url: `https://www.instagram.com/reel/${m.code}/`,
        expires: parseInt(new URL(src).searchParams.get('oe') || '', 16) || now() + HOUR,
      };
    });
  };

  const LIST = tiktok ? /\/api\/(recommend|preload)\/item_list\// : /\/graphql/;
  const read = (url, text) => {
    if (!LIST.test(url)) return;
    try {
      const fresh = (tiktok ? fromTiktok : fromInstagram)(JSON.parse(text.split('\n')[0])).filter((v) => (v.src || v.photos.length) && !found.has(v.id));
      for (const v of fresh) found.set(v.id, v);
      // A page still loading can swallow a message, so each one goes out twice
      if (fresh.length) parcels.push(fresh, fresh);
    } catch (_) {}
  };

  const siteFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await siteFetch.apply(this, args);
    const url = String(args[0]?.url || args[0]);
    if (LIST.test(url)) response.clone().text().then((text) => read(url, text), () => {});
    return response;
  };
  const siteOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.addEventListener('load', () => {
      if (!this.responseType || this.responseType === 'text') read(String(url), this.responseText);
    });
    return siteOpen.apply(this, arguments);
  };

  // Nobody watches this page
  document.addEventListener('play', (ev) => {
    ev.target.muted = true;
    ev.target.pause();
  }, true);

  /** Shows the page the end of its list, which makes it ask for more. */
  const goOn = () => {
    if (tiktok) {
      [...document.querySelectorAll('article')].pop()?.scrollIntoView({ block: 'center', behavior: 'instant' });
      return;
    }
    let el = [...document.querySelectorAll('video')].pop()?.parentElement;
    while (el && !(el.scrollHeight > el.clientHeight + 80 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    if (el) el.scrollTop = el.scrollHeight;
  };

  setInterval(() => {
    const parcel = parcels.shift();
    if (parcel) {
      const query = new URLSearchParams({ p: tiktok ? 'tiktok' : 'instagram', data: JSON.stringify(parcel) });
      window.location.href = `https://vibescroll.internal/light-items?${query}`;
    } else if (found.size >= WANTED) {
      window.location.href = `https://vibescroll.internal/light-done?p=${tiktok ? 'tiktok' : 'instagram'}`;
    }
    if (found.size < WANTED && document.readyState === 'complete') goOn();
  }, 450);
})();
