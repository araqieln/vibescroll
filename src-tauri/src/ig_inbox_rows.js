// Conversation rows of the Instagram inbox list; shared by the walker and dm_watch.js.
window.__vsInboxRows = () => {
  const seen = new Set();
  const out = [];
  for (const a of document.querySelectorAll('a[href*="/direct/t/"]')) {
    const r = a.getBoundingClientRect();
    if (r.width >= 150 && r.height >= 40 && r.left < 360) {
      if (!seen.has(a)) { seen.add(a); out.push(a); }
    }
  }
  if (out.length) return out;
  for (const img of document.querySelectorAll('img')) {
    const ir = img.getBoundingClientRect();
    if (ir.width < 32 || ir.width > 72 || ir.height < 32 || ir.height > 72) continue;
    if (ir.top < 140 || ir.left > 260) continue;
    if (img.closest('nav')) continue;
    let cur = img.parentElement;
    let row = null;
    for (let up = 0; up < 8 && cur && cur !== document.body; up++) {
      const cr = cur.getBoundingClientRect();
      if (cr.width >= 170 && cr.width <= 480 && cr.height >= 46 && cr.height <= 120) {
        row = cur;
        if (cur.getAttribute('role') === 'button' || cur.tagName === 'A' || cur.getAttribute('role') === 'listitem') {
          break;
        }
      }
      cur = cur.parentElement;
    }
    if (!row || seen.has(row)) continue;
    seen.add(row);
    out.push(row);
  }
  return out;
};
