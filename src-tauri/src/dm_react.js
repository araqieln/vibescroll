// Puts one emoji on the message that holds a video. window.__VS_REACT__ = { id, thread, emoji }.
// Started only by a click in the Friends player. It never tries twice: a second click would undo the first.
(() => {
  if (window.top !== window.self) return;
  const tiktok = location.hostname.endsWith('tiktok.com');
  const { id, thread, emoji } = window.__VS_REACT__;
  const chatPage = window.__vsChat;
  const plain = (text) => String(text || '').replace(/\uFE0F/g, '').trim();
  const isEmoji = (el) => plain(el.textContent) === plain(emoji) || plain(el.getAttribute('aria-label')) === plain(emoji);

  const until = async (find, tries = 12) => {
    for (let i = 0; i < tries; i++) {
      const hit = find();
      if (hit) return hit;
      await chatPage.wait(250);
    }
    return null;
  };

  const hover = (el) => {
    for (const name of ['pointerover', 'mouseover', 'mousemove']) el.dispatchEvent(new MouseEvent(name, { bubbles: true }));
  };

  const find = async (chat) => {
    let box = null;
    await chatPage.read(chat, 12, (screen) => {
      box = screen.find((it) => it.id === id)?.box || null;
      return Boolean(box);
    });
    return box;
  };

  const react = async (box) => {
    box.scrollIntoView({ block: 'center' });
    await chatPage.wait(300);
    hover(box.querySelector('img') || box);
    const label = (b) => b.getAttribute('aria-label') || b.querySelector('[aria-label]')?.getAttribute('aria-label') || b.querySelector('title')?.textContent || '';
    const button = await until(() =>
      tiktok
        ? box.querySelector('[data-e2e="dm-new-reaction-btn"]')
        : [...box.querySelectorAll('[role="button"], button')].find((b) => /ifade bırak|tepki|\breact|reagier|リアクション/i.test(label(b)))
    );
    if (!button) return false;
    chatPage.click(button);
    const choice = await until(() => {
      const picker = document.querySelector(tiktok ? '.TUXPopover-content' : '[role="dialog"]');
      const hits = picker ? [...picker.querySelectorAll('*')].filter(isEmoji) : [];
      return hits.find((el) => el.matches('button, [role="button"]')) || hits.pop();
    });
    if (!choice) return false;
    chatPage.click(choice);
    // Shown on the message once the site has taken it
    return Boolean(await until(() => {
      if (!tiktok && document.querySelector('[role="dialog"]')) return null;
      const shown = tiktok ? box.querySelector('[data-e2e="dm-new-reaction-display"]') : box;
      return shown && (plain(shown.textContent).includes(plain(emoji)) || [...shown.querySelectorAll('img')].some((i) => plain(i.alt) === plain(emoji)));
    }, 20));
  };

  const run = async () => {
    let ok = false;
    try {
      let box = null;
      if (/\/direct\/t\/\d/.test(location.pathname)) {
        await until(() => document.querySelector('[role="main"] [role="group"]'), 40);
        await chatPage.wait(900);
        box = await find({ sender: '', avatar: '' });
      } else {
        const list = await chatPage.rows();
        const known = list.filter(({ info }) => info.thread === thread);
        for (const entry of (known.length ? known : list).slice(0, 6)) {
          box = await find(await chatPage.open(entry));
          if (box) break;
        }
      }
      ok = Boolean(box) && (await react(box));
      if (ok) await chatPage.wait(1200); // let the request leave before the page closes
    } catch (_) {}
    window.location.href = `https://vibescroll.internal/dm-react-done?ok=${ok ? 1 : 0}`;
  };
  window.addEventListener('load', run);
})();
