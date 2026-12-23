// Answers the message that holds a video: one emoji on it, or a written reply that quotes it.
// window.__VS_REACT__ = { id, thread, emoji } or { id, thread, text }.
// Started only by the user in the Friends player. Nothing is sent twice.
(() => {
  if (window.top !== window.self) return;
  const tiktok = location.hostname.endsWith('tiktok.com');
  const { id, thread, emoji, text } = window.__VS_REACT__;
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

  const label = (b) => b.getAttribute('aria-label') || b.querySelector('[aria-label]')?.getAttribute('aria-label') || b.querySelector('title')?.textContent || '';

  /** Presses one of the buttons that appear while the mouse is on a message. */
  const pressOnMessage = async (box, e2e, pattern) => {
    box.scrollIntoView({ block: 'center' });
    await chatPage.wait(300);
    hover(box.querySelector('img') || box);
    const button = await until(() =>
      tiktok
        ? box.querySelector(`[data-e2e="${e2e}"]`)
        : [...box.querySelectorAll('[role="button"], button')].find((b) => pattern.test(label(b)))
    );
    if (button) chatPage.click(button);
    return Boolean(button);
  };

  const composer = () => [...document.querySelectorAll('[contenteditable="true"]')].pop();

  /** The box around the text field says that the next message is a reply. */
  const isQuoting = () => {
    const REPLY = /yanıt|repl|antwort|返信/i;
    let el = composer();
    if (!el) return false;
    if (REPLY.test(label(el))) return true;
    while (el.parentElement !== document.body && el.parentElement.getBoundingClientRect().height < 220) el = el.parentElement;
    return REPLY.test(el.textContent);
  };

  const reply = async (box) => {
    if (!(await pressOnMessage(box, 'dm-new-reply-btn', /yanıt ver|yanıtla|\breply|antworten|返信/i))) return false;
    if (!(await until(isQuoting))) return false;
    const field = composer();
    const written = () => (composer()?.textContent || '').includes(text.trim().split('\n')[0]);
    field.focus();
    if (tiktok) {
      // Its text field ignores typing commands while the page has no focus, but takes pasted text
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', text);
      field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    } else {
      document.execCommand('insertText', false, text);
    }
    if (!(await until(written, 8))) return false;
    const enter = () => {
      const key = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
      composer().dispatchEvent(new KeyboardEvent('keydown', key));
    };
    const pressSend = () => {
      const send = document.querySelector('[data-e2e="message-send"]') ||
        [...document.querySelectorAll('[role="button"], button')].find((b) => /^(gönder|send|senden|送信)$/i.test((b.textContent || '').trim() || label(b)));
      if (send) chatPage.click(send);
    };
    for (const attempt of [enter, pressSend]) {
      attempt();
      // The field empties when the site takes the message. While the text is still there nothing was sent.
      if (await until(() => !written(), 10)) return true;
    }
    composer().focus();
    document.execCommand('selectAll');
    document.execCommand('delete');
    return false;
  };

  const react = async (box) => {
    if (!(await pressOnMessage(box, 'dm-new-reaction-btn', /ifade bırak|tepki|\breact|reagier|リアクション/i))) return false;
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
      ok = Boolean(box) && (await (text ? reply(box) : react(box)));
      if (ok) await chatPage.wait(1200); // let the request leave before the page closes
    } catch (_) {}
    window.location.href = `https://vibescroll.internal/dm-react-done?ok=${ok ? 1 : 0}`;
  };
  window.addEventListener('load', run);
})();
