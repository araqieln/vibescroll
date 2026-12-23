// Opens conversations in a page off-screen and reports the videos friends sent, newest first.
// window.__VS_TARGETS__: row ids noticed by dm_watch.js, or null to read the latest conversations.
// Opening a conversation can send a "Seen" receipt, so only the noticed ones are opened when possible.
(() => {
  if (window.top !== window.self) return;
  const tiktok = location.hostname.endsWith('tiktok.com');
  const platform = tiktok ? 'tiktok' : 'instagram';
  const targets = window.__VS_TARGETS__;
  const MAX_THREADS = 6;
  const MAX_ITEMS = 50;
  const SCROLL_STEPS = 3;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const https = (url) => (String(url || '').startsWith('https://') ? String(url) : '');

  // A navigation replaces one that has not left yet, so messages go out one at a time
  let outbox = Promise.resolve();
  const send = (path, params) => {
    outbox = outbox.then(() => {
      window.location.href = `https://vibescroll.internal/${path}?${new URLSearchParams({ p: platform, ...params })}`;
      return wait(150);
    });
    return outbox;
  };

  const clickReal = (el) => {
    const r = el.getBoundingClientRect();
    const opts = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, view: window };
    for (const [Type, name] of [[PointerEvent, 'pointerdown'], [MouseEvent, 'mousedown'], [PointerEvent, 'pointerup'], [MouseEvent, 'mouseup']]) {
      el.dispatchEvent(new Type(name, opts));
    }
    el.click();
  };

  const dismissNotificationPrompt = () => {
    for (const b of document.querySelectorAll('button, [role="button"]')) {
      if (/^(not now|şimdi değil|jetzt nicht|後で)$/i.test((b.textContent || '').trim())) clickReal(b);
    }
  };

  /** The largest scrolling box right of the conversation list. */
  const messageScroller = () => {
    let best = null;
    let bestArea = 0;
    for (const div of document.querySelectorAll('div')) {
      if (div.scrollHeight <= div.clientHeight + 30) continue;
      const r = div.getBoundingClientRect();
      if (r.left < 240 || r.width < 260 || r.height < 200 || r.width * r.height <= bestArea) continue;
      if (!/auto|scroll/.test(getComputedStyle(div).overflowY)) continue;
      best = div;
      bestArea = r.width * r.height;
    }
    return best;
  };

  const paneBounds = (scroller) => {
    if (scroller) return scroller.getBoundingClientRect();
    const left = Math.min(340, window.innerWidth * 0.34);
    return { left, right: window.innerWidth, width: window.innerWidth - left };
  };

  // The user's own messages sit on the right
  const isIncoming = (el, pane) => {
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 40 || r.left < pane.left - 10) return false;
    if (r.left + r.width / 2 > pane.left + pane.width * 0.5) return false;
    if (r.right > pane.right - 56 && r.left > pane.left + pane.width * 0.34) return false;
    const bubble = String(el.closest('[class*="ChatItem"], [class*="Message"], [class*="Bubble"]')?.className || '');
    if (/is-?self|is-?mine|from-?me/i.test(bubble)) return false;
    const row = el.closest('[role="row"], [role="listitem"]');
    return !/sen gönderdin|you sent/i.test(row?.textContent || '');
  };

  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const shortcodeOf = (mediaId) => {
    const digits = String(mediaId).split('_')[0];
    if (!/^\d{15,22}$/.test(digits)) return '';
    let out = '';
    for (let n = BigInt(digits); n > 0n; n /= 64n) out = ALPHABET[Number(n % 64n)] + out;
    return out.length >= 8 && out.length <= 15 ? out : '';
  };

  const site = tiktok
    ? {
        link: /\/video\/(\d{15,21})/,
        linkSelector: 'a[href*="/video/"]',
        ids: { itemid: 1, item_id: 1, awemeid: 1, aweme_id: 1, videoid: 1, video_id: 1 },
        fromId: (v) => (/^\d{17,21}$/.test(String(v)) ? { id: String(v), kind: 'video' } : null),
        fromCode: () => null,
        url: (it) => it.href || `https://www.tiktok.com/@_/video/${it.id}`,
      }
    : {
        link: /\/(reels?|p)\/([A-Za-z0-9_-]{6,16})/,
        linkSelector: 'a[href*="/reel/"], a[href*="/reels/"], a[href*="/p/"]',
        ids: { mediaid: 1, media_id: 1, igmediaid: 1, attachmentfbid: 1, targetid: 1 },
        fromId: (v) => { const id = shortcodeOf(v); return id ? { id, kind: 'reel' } : null; },
        fromCode: (v) => (/^[A-Za-z0-9_-]{8,16}$/.test(v) ? { id: v, kind: 'reel' } : null),
        url: (it) => `https://www.instagram.com/${it.kind === 'p' ? 'p' : 'reel'}/${it.id}/`,
      };

  const fromLink = (text) => {
    const m = String(text).match(site.link);
    if (!m) return null;
    if (!tiktok) return { id: m[2], kind: m[1] === 'p' ? 'p' : 'reel' };
    const full = String(text).match(/^https:\/\/www\.tiktok\.com\/@[^/?#]+\/video\/\d+/);
    return { id: m[1], kind: 'video', href: full ? full[0] : '' };
  };

  /** Shared videos often have no link in the page, only an id in the data React keeps on the element. */
  const fromReactData = (el, found) => {
    const visited = new WeakSet();
    const add = (it) => { if (it && !found.has(it.id)) found.set(it.id, it); };
    const visit = (value, depth, name) => {
      if (value == null || depth > 9) return;
      if (typeof value === 'string' || typeof value === 'number') {
        if (site.ids[name]) add(site.fromId(value));
        else if (name === 'shortcode' || name === 'code') add(site.fromCode(String(value)));
        else if (typeof value === 'string' && (/^\/(reels?|p)\//.test(value) || /(instagram|tiktok)\.com\//.test(value))) add(fromLink(value));
        return;
      }
      if (typeof value !== 'object' || visited.has(value)) return;
      visited.add(value);
      if (Array.isArray(value)) {
        for (const v of value.slice(0, 16)) visit(v, depth + 1, '');
        return;
      }
      for (const k of Object.keys(value).slice(0, 32)) {
        if (/^(stateNode|return|alternate|_owner|sibling)$/.test(k)) continue;
        try { visit(value[k], depth + 1, k.toLowerCase()); } catch (_) {}
      }
    };
    for (const k of Object.keys(el)) {
      if (k.startsWith('__reactProps$') || k.startsWith('__reactFiber$')) visit(el[k], 0, '');
    }
  };

  const RESERVED = /^(direct|reels?|p|explore|accounts|stories)$/;
  const profileName = (a) => {
    const name = (a?.getAttribute('href') || '').split(/[?#]/)[0].replace(/^\/@?|\/$/g, '');
    return name && !name.includes('/') && !RESERVED.test(name) ? name : '';
  };

  /** Sender of one message; matters in group chats. Falls back to the conversation itself. */
  const senderOf = (el, chat) => {
    const r = el.getBoundingClientRect();
    const box = el.closest('[role="row"], [role="listitem"], [role="gridcell"]')?.parentElement || el.parentElement?.parentElement?.parentElement;
    if (!box) return chat;
    let { sender, avatar } = chat;
    for (const a of box.querySelectorAll('a[href^="/"]')) {
      const name = a.getBoundingClientRect().left <= r.left + 20 && profileName(a);
      if (name) return { sender: name, avatar: https(a.querySelector('img')?.src) || avatar };
    }
    for (const im of box.querySelectorAll('img')) {
      const i = im.getBoundingClientRect();
      if (i.width < 20 || i.width > 44 || i.left > r.left + 12) continue;
      avatar = https(im.src) || avatar;
      sender = (im.alt || '').match(/^([^\s']+)(?:'s profile| profil| kullanıcı)/i)?.[1] || sender;
      break;
    }
    return { sender, avatar };
  };

  /** Adds the videos on screen that are not in `out` yet, lowest (newest) first. */
  const readScreen = (scroller, chat, out) => {
    const pane = paneBounds(scroller);
    const screen = new Map();
    const note = (el, it) => {
      if (!out.has(it.id) && !screen.has(it.id)) {
        screen.set(it.id, { ...it, ...senderOf(el, chat), bottom: el.getBoundingClientRect().bottom });
      }
    };
    for (const a of document.querySelectorAll(site.linkSelector)) {
      const it = fromLink(a.href);
      if (it && isIncoming(a, pane)) note(a, it);
    }
    let scanned = 0;
    for (const el of document.querySelectorAll('[role="row"], [role="gridcell"], [role="button"], article, a, div')) {
      if (scanned > 280) break;
      const r = el.getBoundingClientRect();
      if (r.width < 90 || r.height < 90 || r.width > 400 || r.height > 540) continue;
      if (!isIncoming(el, pane) || !el.querySelector('img, video, svg')) continue;
      scanned++;
      const found = new Map();
      fromReactData(el, found);
      for (const it of found.values()) note(el, it);
    }
    for (const it of [...screen.values()].sort((a, b) => b.bottom - a.bottom)) out.set(it.id, it);
  };

  const readConversation = async (row, info) => {
    const before = location.pathname;
    const avatar = https(row.querySelector('img')?.src);
    clickReal(row.querySelector('[role="button"], a') || row);
    await wait(900);
    let scroller = messageScroller();
    for (let i = 0; i < 8 && !scroller && location.pathname === before; i++) {
      await wait(250);
      scroller = messageScroller();
    }
    const head = profileName(document.querySelector('[role="main"] a[href^="/"], main a[href^="/"], [class*="ChatHeader"] a[href*="/@"]'));
    const chat = { sender: head || info.title || 'friend', avatar };
    const out = new Map();
    readScreen(scroller, chat, out);
    for (let step = 0; scroller && step < SCROLL_STEPS && out.size < MAX_ITEMS; step++) {
      const top = scroller.scrollTop;
      scroller.scrollTop = top - 1000;
      if (scroller.scrollTop === top) break;
      await wait(350);
      readScreen(scroller, chat, out);
    }
    const items = [...out.values()].slice(0, MAX_ITEMS).map((it) => ({
      id: it.id, url: site.url(it), avatar: it.avatar, sender: it.sender.replace(/^@/, '').slice(0, 32),
    }));
    await send('dm-batch', { data: JSON.stringify({ thread: info.thread, unread: info.unread, items }) });
    return items.length;
  };

  const run = async () => {
    let rows = [];
    for (let i = 0; i < 24 && !rows.length; i++) {
      await wait(500);
      dismissNotificationPrompt();
      rows = window.__vsRows();
    }
    if (rows.length) await wait(900);
    // Read the list first: opening a conversation clears its unread mark
    const list = window.__vsRows().map((row) => ({ row, info: window.__vsReadRow(row) }));
    let pick = list;
    if (targets) {
      pick = list.filter(({ info }) => targets.includes(info.id));
      // Another message arrived meanwhile, so the noticed row reads differently now
      if (!pick.length) pick = list.filter(({ info }) => info.unread);
      if (!pick.length) pick = list.slice(0, 2);
    }
    pick = pick.slice(0, MAX_THREADS);
    let opened = 0;
    let videos = 0;
    for (const { row, info } of pick) {
      try {
        videos += await readConversation(row, info);
        opened++;
      } catch (_) {}
    }
    send('dm-collected', { ok: opened ? 1 : 0, note: `rows_${list.length}_open_${opened}_videos_${videos}` });
  };
  window.addEventListener('load', run);
})();
