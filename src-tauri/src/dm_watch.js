// Finds conversations whose latest message is a video from a friend, from the list alone.
// It never opens a conversation, so senders do not get a "Seen" receipt.
// With window.__VS_LIVE__ the page stays open and reports again as soon as the list changes.
(() => {
  if (window.top !== window.self) return;
  const tiktok = location.hostname.endsWith('tiktok.com');
  const HEARTBEAT = 60000;
  let last = null;
  let lastAt = 0;

  const report = (ok, note, ids = []) => {
    last = ids.join('.');
    lastAt = Date.now();
    const query = new URLSearchParams({ p: tiktok ? 'tiktok' : 'instagram', ok, note, ids: last });
    window.location.href = `https://vibescroll.internal/dm-watch-done?${query}`;
  };

  const check = (force) => {
    const read = window.__vsRows().map(window.__vsReadRow);
    if (!read.length) return force ? report(0, 'no_rows') : undefined;
    // TikTok has no dependable unread mark: the app compares its rows with the ones it knows
    const ids = read.filter((r) => r.video && (tiktok || r.unread)).map((r) => r.id);
    if (!force && ids.join('.') === last) return undefined;
    const count = (key) => read.filter((r) => r[key]).length;
    return report(1, `rows_${read.length}_preview_${count('preview')}_unread_${count('unread')}_video_${count('video')}`, ids);
  };

  const stayLive = () => {
    let timer = null;
    new MutationObserver(() => {
      if (!timer) timer = setTimeout(() => { timer = null; check(false); }, 1000);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    setInterval(() => { if (Date.now() - lastAt >= HEARTBEAT) check(true); }, 15000);
  };

  const run = async () => {
    let rows = [];
    for (let i = 0; i < 24 && !rows.length; i++) {
      await new Promise((r) => setTimeout(r, 500));
      rows = window.__vsRows();
    }
    if (rows.length) await new Promise((r) => setTimeout(r, 900)); // rows appear before their preview text does
    check(true);
    if (window.__VS_LIVE__ && rows.length) stayLive();
  };
  window.addEventListener('load', run);
})();
