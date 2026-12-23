// Reads the conversation list of the Instagram inbox and of TikTok messages without opening anything.
// Shared by dm_watch.js (badge) and dm_collect.js (videos). Only counts and one-way hashes leave the page.
(() => {
  const UNREAD = /^(unread|okunmadı|okunmamış|ungelesen|未読)$/i;
  const VIDEO = /reel|video|klip|clip|attachment|\bek\b|gönderisini|anhang|beitrag|\bpost\b|リール|動画|投稿|添付/i;
  const MINE = /^(you|sen|siz|du|あなた)\b|gönderdin|you sent|du hast/i;
  const TIME = /^([·•\s]*|(\d+\s*\p{L}{1,4}\.?)|\d{1,2}[:.]\d{2}|now|şimdi|jetzt|今)$/iu;

  const hash = (text) => {
    let h = 5381;
    for (const ch of text) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
    return h.toString(36);
  };

  /** Smallest box around each avatar in the left column that has the size of a list row. */
  const rowsAroundAvatars = (img, box, left, top) => {
    const out = new Set();
    for (const el of document.querySelectorAll('img')) {
      const r = el.getBoundingClientRect();
      if (r.width < img[0] || r.width > img[1] || r.height < img[0] || r.height > img[1]) continue;
      if (r.top < top || r.left > left || el.closest('nav')) continue;
      let row = null;
      for (let cur = el.parentElement, up = 0; up < 8 && cur && cur !== document.body; up++, cur = cur.parentElement) {
        const c = cur.getBoundingClientRect();
        if (c.width < box[0] || c.width > box[1] || c.height < 46 || c.height > 120) continue;
        row = cur;
        if (/^(button|listitem)$/.test(cur.getAttribute('role') || '') || cur.tagName === 'A') break;
      }
      if (row) out.add(row);
    }
    return [...out];
  };

  window.__vsRows = () => {
    if (location.hostname.endsWith('tiktok.com')) {
      const known = [...document.querySelectorAll('[data-e2e="dm-new-conversation-item"], [data-e2e="chat-list-item"]')];
      return known.length ? known : rowsAroundAvatars([30, 68], [150, 420], 260, 80);
    }
    const links = [...document.querySelectorAll('a[href*="/direct/t/"]')].filter((a) => {
      const r = a.getBoundingClientRect();
      return r.width >= 150 && r.height >= 40 && r.left < 360;
    });
    return links.length ? links : rowsAroundAvatars([32, 72], [170, 480], 260, 140);
  };

  window.__vsReadRow = (row) => {
    let leaves = [...row.querySelectorAll('span, div, p')]
      .filter((el) => !el.children.length && el.textContent.trim())
      .map((el) => ({ text: el.textContent.trim(), bold: Number(getComputedStyle(el).fontWeight) >= 600 }));
    // TikTok ends a row with its time, which changes on its own ("Yesterday", "22.12.2026")
    if (location.hostname.endsWith('tiktok.com') && leaves.length > 2) leaves = leaves.slice(0, -1);
    const marked = leaves.some((l) => UNREAD.test(l.text));
    const name = row.querySelector?.('[data-e2e="dm-new-conversation-nickname"]')?.textContent.trim();
    // A bare number is the count of unread messages; it can stand before the name
    const parts = leaves.filter((l) => !UNREAD.test(l.text) && !TIME.test(l.text) && (l.text === name || !/^\d{1,3}\+?$/.test(l.text)));
    const title = parts.find((l) => l.text === name) || parts[0];
    const rest = parts.filter((l) => l !== title);
    const preview = rest.map((l) => l.text).join(' ');
    return {
      title: title?.text || '',
      preview: Boolean(preview),
      unread: marked || rest.some((l) => l.bold),
      video: VIDEO.test(preview) && !MINE.test(preview),
      id: hash(`${title?.text}|${preview}`),
      thread: hash(title?.text || ''),
    };
  };
})();
