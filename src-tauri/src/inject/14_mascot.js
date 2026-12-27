  // Top right: only the mascot is visible. Clicking it shrinks the player to the bubble,
  // hovering it unfolds the window buttons underneath.
  function createMascotMenu() {
    state.menuHost?.remove();
    const host = document.createElement('div');
    host.id = 'vibescroll-menu-host';
    host.style.cssText = 'position:fixed;right:8px;top:6px;z-index:2147483645';
    const shadow = host.attachShadow({ mode: 'open' });
    appendStyle(
      shadow,
      `
        .menu {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 3px;
          border-radius: 999px;
          background: rgba(14, 14, 17, 0.5);
          border: 1px solid rgba(255, 255, 255, 0.13);
          opacity: 0.6;
          transition: opacity 0.16s ease, background 0.16s ease;
        }
        .menu:hover, .menu:focus-within {
          opacity: 1;
          background: rgba(14, 14, 17, 0.92);
        }
        .more {
          display: grid;
          grid-template-rows: 0fr;
          transition: grid-template-rows 0.26s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .menu:hover .more, .menu:focus-within .more { grid-template-rows: 1fr; }
        .items {
          min-height: 0;
          overflow: hidden;
          visibility: hidden;
          display: flex;
          flex-direction: column;
          transition: visibility 0.26s;
        }
        .menu:hover .items, .menu:focus-within .items { visibility: visible; }
        .items button {
          margin-top: 4px;
          opacity: 0;
          transform: translateY(-8px) scale(0.8);
          transition: opacity 0.16s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), background 0.12s ease;
        }
        .menu:hover .items button, .menu:focus-within .items button { opacity: 1; transform: none; }
        .menu:hover .items button:nth-child(n + 2) { transition-delay: 0.03s, 0.03s, 0s; }
        .menu:hover .items button:nth-child(n + 4) { transition-delay: 0.07s, 0.07s, 0s; }
        button {
          all: unset;
          box-sizing: border-box;
          width: 28px;
          height: 28px;
          flex-shrink: 0;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #f4f4f5;
          cursor: pointer;
        }
        button:hover { background: rgba(255, 255, 255, 0.16); }
        button:focus-visible { outline: 2px solid var(--vs-accent, #f472b6); outline-offset: -2px; }
        #miniBtn { border: 1.5px solid var(--vs-accent, #f472b6); overflow: hidden; }
        #miniBtn img { width: 100%; height: 100%; object-fit: cover; display: block; }
        #quitBtn.armed { background: #ef4444; color: #ffffff; }
        /* A newer version is waiting in Settings */
        .menu[data-update="1"]::before,
        .menu[data-update="1"] #gearBtn::after {
          content: "";
          position: absolute;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--vs-accent, #f472b6);
        }
        .menu[data-update="1"]::before { top: 1px; right: 1px; z-index: 1; }
        #gearBtn { position: relative; }
        .menu[data-update="1"] #gearBtn::after { top: 2px; right: 2px; }
        svg {
          width: 15px;
          height: 15px;
          fill: none;
          stroke: currentColor;
          stroke-width: 1.95;
          stroke-linecap: round;
          stroke-linejoin: round;
        }
        @media (prefers-reduced-motion: reduce) {
          * { transition: none !important; }
        }
        #autoBtn[data-on="1"] {
          color: #22c55e;
          background: rgba(34, 197, 94, 0.16);
        }
        #autoBtn[data-on="0"] {
          color: #a1a1aa;
        }
        #lockBtn .lock-shackle {
          transform-box: fill-box;
          transform-origin: 20% 100%;
          transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        #lockBtn[data-locked="1"] {
          color: var(--vs-accent, #f472b6);
          background: color-mix(in srgb, var(--vs-accent, #f472b6) 16%, transparent);
        }
        #lockBtn[data-locked="1"] .lock-shackle {
          transform: translateY(0) rotate(0deg);
        }
        #lockBtn[data-locked="0"] {
          color: #fbbf24;
          background: rgba(251, 191, 36, 0.14);
        }
        #lockBtn[data-locked="0"] .lock-shackle {
          transform: translateY(-2.3px) rotate(-26deg);
        }
      `
    );
    const icon = (cls, children) => svgEl('svg', { viewBox: '0 0 24 24' }, children);
    const button = (id, child, onClick) => {
      const btn = domEl('button', { id, type: 'button' }, [child]);
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        onClick(btn);
      });
      return btn;
    };
    const mini = button('miniBtn', domEl('img', { src: state.logoDataUri, alt: '' }), () => {
      window.location.href = 'https://vibescroll.internal/minimize';
    });
    const quit = button('quitBtn', icon(null, [
      svgEl('path', { d: 'M18.4 6.6a9 9 0 1 1-12.8 0' }),
      svgEl('path', { d: 'M12 2v10' }),
    ]), (btn) => {
      if (btn.classList.contains('armed')) {
        window.location.href = 'https://vibescroll.internal/quit';
        return;
      }
      btn.classList.add('armed');
      btn.title = tHud('quitConfirm');
      setTimeout(() => {
        btn.classList.remove('armed');
        btn.title = tHud('quit');
      }, 2500);
    });
    const menu = domEl('div', { class: 'menu' }, [
      mini,
      domEl('div', { class: 'more' }, [
        domEl('div', { class: 'items' }, [
          domEl('button', { id: 'gearBtn', type: 'button', title: 'VibeScroll settings' }, [
            icon(null, [
              svgEl('circle', { cx: 12, cy: 12, r: 3 }),
              svgEl('path', {
                d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
              }),
            ]),
          ]),
          domEl('button', { id: 'autoBtn', type: 'button', 'data-on': '1', title: 'Auto-scroll' }, [
            icon(null, [
              svgEl('polyline', { points: '17 1 21 5 17 9' }),
              svgEl('path', { d: 'M3 11V9a4 4 0 0 1 4-4h14' }),
              svgEl('polyline', { points: '7 23 3 19 7 15' }),
              svgEl('path', { d: 'M21 13v2a4 4 0 0 1-4 4H3' }),
            ]),
          ]),
          domEl('button', { id: 'lockBtn', type: 'button', 'data-locked': '0', title: 'Lock mode' }, [
            icon(null, [
              svgEl('path', { class: 'lock-shackle', d: 'M7 11V7a5 5 0 0 1 10 0v4' }),
              svgEl('rect', { class: 'lock-body', x: 4, y: 11, width: 16, height: 10, rx: 2.5 }),
            ]),
          ]),
          domEl('button', { id: 'hideBtn', type: 'button', title: 'Hide overlay' }, [
            icon(null, [
              svgEl('line', { x1: 18, y1: 6, x2: 6, y2: 18 }),
              svgEl('line', { x1: 6, y1: 6, x2: 18, y2: 18 }),
            ]),
          ]),
          quit,
        ]),
      ]),
    ]);
    menu.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    shadow.appendChild(menu);
    state.menuHost = host;
    document.documentElement.appendChild(host);
    window.addEventListener('resize', placeMascotMenu);
    return shadow;
  }

  // In a narrow pane the tabs reach the corner: the mascot then sits right below them
  function placeMascotMenu() {
    if (!state.menuHost || !state.topPill) return;
    const tabs = state.topPill.getBoundingClientRect();
    const free = window.innerWidth - tabs.right;
    state.menuHost.style.top = tabs.width && free < 60 ? `${Math.round(tabs.bottom) + 6}px` : '6px';
  }

  function syncMascotMenu() {
    if (!state.menuHost) return;
    state.menuHost.style.setProperty('--vs-accent', state.accentHex);
    // One menu per window, on the rightmost video pane
    const owner = state.activePanes.filter((p) => p !== 'friends').pop() || currentPlatformKey();
    state.menuHost.hidden = owner !== currentPlatformKey();
    placeMascotMenu();
    state.menuHost.shadowRoot.querySelector('.menu').dataset.update = state.updateReady ? '1' : '0';
    for (const [id, key] of [['miniBtn', 'minimize'], ['quitBtn', 'quit']]) {
      const btn = state.menuHost.shadowRoot.getElementById(id);
      btn.title = tHud(key);
      btn.setAttribute('aria-label', tHud(key));
    }
  }

