// Opens a conversation and lists the videos in it. Shared by dm_collect.js and dm_react.js.
// Both sites keep the video id and "did I send this" in the data React attaches to a message.
(() => {
  const tiktok = location.hostname.endsWith('tiktok.com');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const https = (url) => (String(url || '').startsWith('https://') ? String(url) : '');

  const click = (el) => {
    const r = el.getBoundingClientRect();
    const opts = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, view: window };
    for (const name of ['mousedown', 'mouseup']) el.dispatchEvent(new MouseEvent(name, opts));
    el.click();
  };

  /** Calls `visit` with the properties of the components around an element until it returns true. */
  const componentsAround = (el, visit) => {
    const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
    for (let fiber = el[key], up = 0; fiber && up < 60; fiber = fiber.return, up++) {
      const props = fiber.memoizedProps;
      if (props && typeof props === 'object' && visit(props)) return;
    }
  };

  const instagramVideo = (el) => {
    const out = { id: '', kind: 'reel', mine: null };
    componentsAround(el, (p) => {
      const link = /\/(reels?|p)\/([A-Za-z0-9_-]{6,16})/.exec(typeof p.targetUrl === 'string' ? p.targetUrl : '');
      if (!out.id && link) Object.assign(out, { id: link[2], kind: link[1] === 'p' ? 'p' : 'reel' });
      if (!out.id && typeof p.shortCode === 'string') out.id = p.shortCode;
      if (out.id && typeof p.outgoing === 'boolean') out.mine = p.outgoing;
      return out.mine !== null;
    });
    return out;
  };

  const tiktokVideo = (el) => {
    const out = { id: '', mine: null };
    componentsAround(el, (p) => {
      if (!out.id && /^\d{15,21}$/.test(String(p.itemId || ''))) out.id = String(p.itemId);
      if (typeof p.isMyself === 'boolean') out.mine = p.isMyself;
      return Boolean(out.id) && out.mine !== null;
    });
    return out;
  };

  const RESERVED = /^(direct|reels?|p|explore|accounts|stories)$/;
  const profileName = (a) => {
    const name = (a?.getAttribute('href') || '').split(/[?#]/)[0].replace(/^\/@?|\/$/g, '');
    return name && !name.includes('/') && !RESERVED.test(name) ? name : '';
  };

  /** The person beside one Instagram message; differs from the conversation in group chats. */
  const instagramSender = (box, chat) => {
    const left = box.getBoundingClientRect().left;
    for (const a of box.querySelectorAll('a[href^="/"]')) {
      const picture = a.querySelector('img');
      if (picture && a.getBoundingClientRect().left <= left + 60 && profileName(a)) {
        return { sender: profileName(a), avatar: https(picture.src) || chat.avatar };
      }
    }
    return chat;
  };

  /** Videos friends sent, lowest (newest) first. `box` is the message, `chat` the conversation. */
  const videos = (chat) => {
    const found = new Map();
    const add = (el, box, it) => {
      if (!it.id || it.mine !== false || found.has(it.id)) return;
      const url = tiktok ? `https://www.tiktok.com/@_/video/${it.id}` : `https://www.instagram.com/${it.kind}/${it.id}/`;
      const who = tiktok ? chat : instagramSender(box, chat);
      found.set(it.id, { id: it.id, url, box, bottom: el.getBoundingClientRect().bottom, ...who });
    };
    if (tiktok) {
      for (const el of document.querySelectorAll('[data-e2e="dm-new-shared-video"]')) {
        add(el, el.closest('[data-e2e="dm-new-chat-item"]') || el, tiktokVideo(el));
      }
    } else {
      for (const el of document.querySelectorAll('[role="main"] [role="group"] img')) {
        const r = el.getBoundingClientRect();
        if (r.height >= 100 && r.width >= 60) add(el, el.closest('[role="group"]'), instagramVideo(el));
      }
    }
    return [...found.values()].sort((a, b) => b.bottom - a.bottom);
  };

  /** The largest scrolling box right of the conversation list. */
  const scroller = () => {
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

  window.__vsChat = {
    wait,
    click,

    async rows() {
      let rows = [];
      for (let i = 0; i < 24 && !rows.length; i++) {
        await wait(500);
        for (const b of document.querySelectorAll('button, [role="button"]')) {
          if (/^(not now|şimdi değil|jetzt nicht|後で)$/i.test((b.textContent || '').trim())) click(b);
        }
        rows = window.__vsRows();
      }
      if (rows.length) await wait(900); // rows appear before their preview text does
      return window.__vsRows().map((row) => ({ row, info: window.__vsReadRow(row) }));
    },

    /** Opens a conversation from the list and returns what is known about it. */
    async open({ row, info }) {
      const avatar = https(row.querySelector('img')?.src);
      const before = location.pathname;
      click(tiktok ? row : row.querySelector('[role="button"], a') || row);
      await wait(900);
      const ready = () => (tiktok ? document.querySelector('[data-e2e="dm-new-chat-item"]') : location.pathname !== before && document.querySelector('[role="main"] [role="group"]'));
      for (let i = 0; i < 12 && !ready(); i++) await wait(250);
      const thread = tiktok ? info.thread : location.pathname.match(/\/direct\/t\/(\d+)/)?.[1] || info.thread;
      return { thread, sender: info.title || 'friend', avatar };
    },

    /** Reads the open conversation from the bottom up. `each` gets every screen and returns true to stop. */
    async read(chat, steps, each) {
      if (each(videos(chat))) return;
      const box = scroller();
      for (let step = 0; box && step < steps; step++) {
        const top = box.scrollTop;
        box.scrollTop = top - 1000;
        if (box.scrollTop === top) return;
        await wait(350);
        if (each(videos(chat))) return;
      }
    },
  };
})();
