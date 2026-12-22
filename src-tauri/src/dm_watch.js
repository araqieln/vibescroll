// Counts unread Instagram conversations whose latest message is a shared video, from the inbox list alone.
// Unlike the inbox walker it never opens a conversation, so senders do not get a "Seen" receipt.
// Only counts and one-way hashes leave this script, never message text.
(() => {
  if (window.top !== window.self) return;
  const UNREAD = /^(unread|okunmadı|okunmamış|ungelesen|未読)$/i;
  const VIDEO = /reel|video|klip|clip|attachment|\bek\b|gönderisini|anhang|beitrag|\bpost\b|リール|動画|投稿|添付/i;
  const MINE = /^(you|sen|siz|du|あなた)\b|gönderdin|you sent|du hast/i;
  const TIME = /^([·•\s]*|(\d+\s*\p{L}{1,4}\.?)|now|şimdi|jetzt|今)$/iu;

  const hash = (text) => {
    let h = 5381;
    for (const ch of text) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
    return h.toString(36);
  };

  const readRow = (row) => {
    const leaves = [...row.querySelectorAll('span, div')]
      .filter((el) => !el.children.length && el.textContent.trim())
      .map((el) => ({ text: el.textContent.trim(), bold: Number(getComputedStyle(el).fontWeight) >= 600 }));
    const marked = leaves.some((l) => UNREAD.test(l.text));
    const [title, ...rest] = leaves.filter((l) => !UNREAD.test(l.text) && !TIME.test(l.text));
    const preview = rest.map((l) => l.text).join(' ');
    return {
      preview: Boolean(preview),
      unread: marked || rest.some((l) => l.bold),
      video: VIDEO.test(preview) && !MINE.test(preview),
      id: hash(`${title?.text}|${preview}`),
    };
  };

  const report = (ok, note, ids = []) => {
    const query = new URLSearchParams({ ok, note, ids: ids.join('.') });
    window.location.href = `https://vibescroll.internal/dm-watch-done?${query}`;
  };

  const run = async () => {
    let rows = [];
    for (let i = 0; i < 24 && !rows.length; i++) {
      await new Promise((r) => setTimeout(r, 500));
      rows = window.__vsInboxRows();
    }
    if (!rows.length) return report(0, 'no_rows');
    // Rows appear before their preview text does
    await new Promise((r) => setTimeout(r, 900));
    const read = window.__vsInboxRows().map(readRow);
    const waiting = read.filter((r) => r.unread && r.video);
    const count = (key) => read.filter((r) => r[key]).length;
    report(1, `rows_${read.length}_preview_${count('preview')}_unread_${count('unread')}_video_${count('video')}`, waiting.map((r) => r.id));
  };
  window.addEventListener('load', run);
})();
