// Opens conversations in a page off-screen and reports the videos friends sent, newest first.
// window.__VS_TARGETS__: row ids noticed by dm_watch.js, or null to read the latest conversations.
// Opening a conversation can send a "Seen" receipt, so only the noticed ones are opened when possible.
(() => {
  if (window.top !== window.self) return;
  const platform = location.hostname.endsWith('tiktok.com') ? 'tiktok' : 'instagram';
  const targets = window.__VS_TARGETS__;
  const MAX_THREADS = 6;
  const MAX_ITEMS = 50;
  const SCROLL_STEPS = 3;

  // A navigation replaces one that has not left yet, so messages go out one at a time
  const send = (path, params) => {
    window.location.href = `https://vibescroll.internal/${path}?${new URLSearchParams({ p: platform, ...params })}`;
    return window.__vsChat.wait(400);
  };

  const collect = async (entry) => {
    const chat = await window.__vsChat.open(entry);
    const out = new Map();
    await window.__vsChat.read(chat, SCROLL_STEPS, (screen) => {
      for (const it of screen) if (!out.has(it.id)) out.set(it.id, it);
      return out.size >= MAX_ITEMS;
    });
    const items = [...out.values()].slice(0, MAX_ITEMS).map((it) => ({
      id: it.id, url: it.url, avatar: it.avatar, sender: it.sender.replace(/^@/, '').slice(0, 32),
    }));
    await send('dm-batch', { data: JSON.stringify({ thread: chat.thread, unread: entry.info.unread, items }) });
    return items.length;
  };

  const run = async () => {
    // The list is read first: opening a conversation clears its unread mark
    const list = await window.__vsChat.rows();
    let pick = list;
    if (targets) {
      pick = list.filter(({ info }) => targets.includes(info.id));
      // Another message arrived meanwhile, so the noticed row reads differently now
      if (!pick.length) pick = list.filter(({ info }) => info.unread);
      if (!pick.length) pick = list.slice(0, 2);
    }
    let opened = 0;
    let videos = 0;
    for (const entry of pick.slice(0, MAX_THREADS)) {
      try {
        videos += await collect(entry);
        opened++;
      } catch (_) {}
    }
    send('dm-collected', { ok: opened ? 1 : 0, note: `rows_${list.length}_open_${opened}_videos_${videos}` });
  };
  window.addEventListener('load', run);
})();
