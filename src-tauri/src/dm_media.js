// Finds the direct address of videos.
// Instagram: asks for the ones in window.__VS_IDS__ from a nearly empty page of the site.
// TikTok: this is a video's normal page, which carries the address; the app then opens the next one.
(() => {
  if (window.top !== window.self) return;
  const tiktok = location.hostname.endsWith('tiktok.com');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // A page still loading can swallow a message, so it is repeated until the app moves on
  const report = async (list) => {
    const query = new URLSearchParams({ p: tiktok ? 'tiktok' : 'instagram', data: JSON.stringify(list) });
    for (let i = 0; i < 12; i++) {
      window.location.href = `https://vibescroll.internal/dm-media?${query}`;
      await wait(400);
    }
  };
  const HOUR = 3600;
  const now = () => Math.floor(Date.now() / 1000);

  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const mediaNumber = (code) => {
    let n = 0n;
    for (const ch of code) n = n * 64n + BigInt(ALPHABET.indexOf(ch));
    return String(n);
  };

  const instagram = async (id) => {
    const r = await fetch(`/api/v1/media/${mediaNumber(id)}/info/`, { headers: { 'X-IG-App-ID': '936619743392459' } });
    if (r.status === 404 || r.status === 400) return { state: 'gone' };
    if (!r.ok) return { state: 'failed' };
    const post = (await r.json()).items?.[0];
    const video = [post, ...(post?.carousel_media || [])].find((m) => m?.video_versions?.length);
    if (!video) return { state: 'gone' };
    const src = video.video_versions[0].url;
    const signed = parseInt(new URL(src).searchParams.get('oe') || '', 16);
    return { state: 'ok', src, poster: video.image_versions2?.candidates?.[0]?.url || '', expires: signed || now() + HOUR };
  };

  const tiktokPage = async (id) => {
    for (let i = 0; i < 90; i++) {
      let detail = null;
      try {
        // While the page is still arriving this text can be cut off
        const data = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__')?.textContent;
        detail = data && JSON.parse(data).__DEFAULT_SCOPE__?.['webapp.video-detail'];
      } catch (_) {}
      if (detail) {
        const video = detail.itemInfo?.itemStruct?.video;
        // 10xxx: deleted or private; 0 without a video: a photo post
        if (!video?.playAddr) return { state: detail.statusCode && !(detail.statusCode >= 10000 && detail.statusCode < 11000) ? 'failed' : 'gone' };
        const signed = Number(new URL(video.playAddr).searchParams.get('expire'));
        return { state: 'ok', src: video.playAddr, poster: video.cover || '', expires: signed || now() + HOUR };
      }
      await wait(100);
    }
    return { state: 'failed' };
  };

  const failed = () => ({ state: 'failed' });

  const run = async () => {
    if (tiktok) {
      const id = location.pathname.match(/\/video\/(\d+)/)?.[1];
      if (id) report([{ id, ...(await tiktokPage(id).catch(failed)) }]);
      return;
    }
    const list = [];
    for (const id of window.__VS_IDS__) list.push({ id, ...(await instagram(id).catch(failed)) });
    report(list);
  };
  if (document.readyState === 'loading' && !tiktok) document.addEventListener('DOMContentLoaded', run);
  else run();
})();
