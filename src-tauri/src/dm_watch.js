// Runs in a tiny same-origin Instagram document (robots.txt) and reads the DM inbox once.
// Unlike the inbox walker it never opens a conversation, so senders do not get a "Seen" receipt.
(() => {
  if (window.top !== window.self) return;
  const MAX_ITEMS = 50;
  const go = (path, params) => {
    window.location.href = `https://vibescroll.internal/${path}?${new URLSearchParams(params)}`;
  };
  const REEL = /instagram\.com\\?\/(?:reel|reels)\\?\/([A-Za-z0-9_-]{5,})/;

  const reelCode = (it) => {
    const share = it.media_share;
    const direct =
      it.clip?.clip?.code ||
      (share && (share.media_type === 2 || share.product_type === 'clips') ? share.code : '') ||
      it.reel_share?.media?.code ||
      it.felix_share?.video?.code;
    // Newer share cards only carry the link somewhere inside the item
    return direct || (JSON.stringify(it).match(REEL) || [])[1] || '';
  };

  const run = async () => {
    try {
      const csrf = (document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/) || [])[1];
      const headers = { 'X-IG-App-ID': '936619743392459', 'X-Requested-With': 'XMLHttpRequest' };
      if (csrf) headers['X-CSRFToken'] = decodeURIComponent(csrf);
      const res = await fetch(
        '/api/v1/direct_v2/inbox/?visual_message_return_type=unseen&thread_message_limit=20&persistentBadging=true&limit=20',
        { credentials: 'include', headers }
      );
      if (!res.ok) return go('dm-watch-done', { ok: 0, note: `http_${res.status}` });
      const data = await res.json();
      const me = String(data?.viewer?.pk || data?.viewer?.id || '');
      if (!me) return go('dm-watch-done', { ok: 0, note: 'no_viewer' });

      const byCode = new Map();
      for (const th of data?.inbox?.threads || []) {
        const users = new Map((th.users || []).map((u) => [String(u.pk || u.id), u]));
        for (const it of th.items || []) {
          const from = String(it.user_id || '');
          const code = from && from !== me ? reelCode(it) : '';
          if (!code) continue;
          const u = users.get(from);
          const ts = Math.floor(Number(it.timestamp || 0) / 1000) || Date.now();
          if ((byCode.get(code)?.ts || 0) >= ts) continue;
          byCode.set(code, {
            p: 'instagram',
            id: code,
            sender: (u?.username || u?.full_name || th.thread_title || 'friend').slice(0, 32),
            avatar: u?.profile_pic_url || '',
            url: `https://www.instagram.com/reel/${code}/`,
            ts,
          });
        }
      }
      const items = [...byCode.values()].sort((a, b) => b.ts - a.ts).slice(0, MAX_ITEMS);
      for (const item of items) {
        go('dm-ingest', item);
        await new Promise((r) => setTimeout(r, 28));
      }
      go('dm-watch-done', { ok: 1, note: `threads_${data?.inbox?.threads?.length || 0}_videos_${items.length}` });
    } catch (e) {
      go('dm-watch-done', { ok: 0, note: `err_${e?.name || 'unknown'}` });
    }
  };
  window.addEventListener('load', run);
})();
