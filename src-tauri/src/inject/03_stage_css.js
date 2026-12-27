  const STAGE_CSS = `
    /* The page is scaled on X and in Friends; our own parts keep their size */
    #vibescroll-top-host, #vibescroll-hud-host, #vibescroll-menu-host, #vibescroll-splash-host, #vibescroll-chats-host {
      zoom: var(--vs-hud-zoom, 1);
    }
    /* X: only the feed. Its menu waits off-screen on the left, the box for new posts and the feed tabs are gone. */
    html.vs-reader {
      scrollbar-width: none !important;
    }
    html.vs-reader header[role="banner"] {
      position: fixed !important;
      top: 54px !important;
      left: 0 !important;
      width: 68px !important;
      height: calc(100vh - 54px) !important;
      border-right: 1px solid rgba(128, 128, 128, 0.35);
      z-index: 2147483600 !important;
      background: var(--vs-x-bg, #000) !important;
      box-shadow: 12px 0 32px rgba(0, 0, 0, 0.5);
      translate: -110% 0;
      visibility: hidden;
      transition: translate 0.22s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.22s;
    }
    html.vs-reader.vs-rail-open header[role="banner"] {
      translate: 0 0;
      visibility: visible;
    }
    html.vs-reader [data-testid="primaryColumn"] {
      border-left: 0 !important;
      border-right: 0 !important;
      width: 100% !important;
      max-width: none !important;
    }
    html.vs-reader [data-testid="SideNav_NewTweet_Button"],
    html.vs-reader [data-testid="FloatingActionButtons_Tweet_Button"],
    html.vs-reader.vs-x-home [data-testid="primaryColumn"] > div > div:has([role="tablist"]):not(:has(section)) {
      display: none !important;
    }
    /* A strip of its own for the tabs; X's page headers stick right below it */
    html.vs-reader [data-testid="primaryColumn"] {
      padding-top: 54px;
    }
    html.vs-reader:not(.vs-x-home) [data-testid="primaryColumn"] > div > div:first-child {
      top: 54px !important;
    }
    html.vs-reader body::before {
      content: "";
      position: fixed;
      inset: 0 0 auto;
      height: 54px;
      z-index: 2147483500;
      pointer-events: none;
      background: var(--vs-x-bg, #000);
    }
    html.vs-covered body::before {
      display: none;
    }
    @media (prefers-reduced-motion: reduce) {
      html.vs-reader header[role="banner"] { transition: none; }
    }
    /* Friends: a strip for the tabs above the site's message page */
    html.vs-chats body {
      box-sizing: border-box !important;
      height: 100vh !important;
      margin: 0 !important;
      padding-top: 68px !important;
      overflow: hidden !important;
    }
    html.vs-chats, html.vs-chats body, html.vs-chats [data-vs-tall] {
      scrollbar-width: none !important;
    }
    html.vs-chats body::before {
      content: "";
      position: fixed;
      inset: 0 0 auto;
      height: 68px;
      z-index: 2147483500;
      background: var(--vs-chat-bg, #000);
    }
    html.vs-chats [data-vs-tall] {
      height: calc(100vh - 68px) !important;
      min-height: 0 !important;
      max-height: calc(100vh - 68px) !important;
    }
    html.vs-chats [data-vs-tall="fixed"] {
      top: 68px !important;
    }
    html.vs-chats body * {
      scrollbar-width: thin;
      scrollbar-color: rgba(128, 128, 128, 0.45) transparent;
    }
    /* No gliding from one width to the other */
    html.vs-chats [data-vs-chat] {
      transition: none !important;
    }
    /* TikTok's list as Instagram draws it in a narrow window: pictures only */
    html.vs-chats [data-vs-chat="column"],
    html.vs-chats [data-vs-chat="menu"],
    html.vs-chats [data-vs-chat="list"] {
      width: 104px !important;
      min-width: 0 !important;
      padding: 0 !important;
    }
    html.vs-chats [data-vs-chat="column"] {
      flex: none !important;
    }
    html.vs-chats [data-vs-chat="list"] {
      left: 0 !important;
      overflow: hidden !important;
    }
    html.vs-chats [data-vs-chat="list"] {
      box-sizing: border-box !important;
      padding-top: 14px !important;
    }
    html.vs-chats [data-vs-chat="middle"] {
      width: 100% !important;
      display: flex !important;
      justify-content: center !important;
    }
    html.vs-chats [data-vs-face] {
      flex: none !important;
      scale: 1.17;
    }
    html.vs-chats [data-vs-chat="menu"] > :not([data-vs-chat="list"]),
    html.vs-chats [data-vs-chat="gone"] {
      display: none !important;
    }
    html.vs-chats [data-vs-chat="inner"] {
      width: 100% !important;
      min-width: 0 !important;
      left: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    html.vs-chats [data-e2e="dm-new-conversation-item"] {
      box-sizing: border-box !important;
      width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      display: flex !important;
      justify-content: center !important;
      align-items: center !important;
      border-radius: 0 !important;
    }
    html.vs-chats [data-e2e="dm-new-conversation-item"] * {
      margin-left: 0 !important;
      margin-right: 0 !important;
    }
    html.vs-chats [data-vs-new]::after {
      content: "";
      position: absolute;
      top: 10px;
      left: 68px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #ef4444;
    }
    html.vs-chats [data-vs-chat="talk"] {
      flex: 1 1 0 !important;
      min-width: 0 !important;
      margin-left: 0 !important;
      padding-left: 0 !important;
    }
    /* Sign-in and consent pages expect a white window behind them and get the corner to themselves */
    html.vs-gate {
      background: #fff;
    }
    html.vs-gate body {
      margin-top: 52px !important;
    }
    html.vs-gate #vibescroll-hud-host {
      display: none !important;
    }
    html.vs-boot-veil, html.vs-boot-veil body {
      background: #0b0b0e !important;
      overflow: hidden !important;
    }
    html.vs-boot-veil #vibescroll-hud-host,
    html.vs-dialog-open #vibescroll-menu-host,
    #vibescroll-menu-host[hidden] {
      display: none !important;
    }
    html.vs-stage-active, html.vs-stage-active body {
      background: #000 !important;
      overflow-x: hidden !important;
      scrollbar-width: none !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    html.vs-stage-active ::-webkit-scrollbar {
      display: none !important;
      width: 0 !important;
      height: 0 !important;
    }
    html.vs-stage-active [data-vs-path="1"] {
      transform: none !important;
      translate: none !important;
      scale: none !important;
      rotate: none !important;
      will-change: auto !important;
      container-type: normal !important;
      filter: none !important;
      backdrop-filter: none !important;
      perspective: none !important;
      contain: none !important;
      content-visibility: visible !important;
      isolation: auto !important;
      clip-path: none !important;
      mask: none !important;
      z-index: auto !important;
    }
    html.vs-stage-active [data-vs-away="1"],
    html.vs-stage-active video:not(.vs-stage-video) {
      visibility: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
    /* TikTok places its videos with !important rules of its own; the id inside :is() outweighs them.
       The slide between two videos animates "translate", so "transform" can stay off all the time. */
    :is(#vs-outweigh, .vs-stage-video):not(.vs-stage-animating) {
      translate: none !important;
    }
    :is(#vs-outweigh, .vs-stage-video) {
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      transform: none !important;
      scale: none !important;
    }
    .vs-stage-video {
      width: 100vw !important;
      height: 100vh !important;
      max-width: 100vw !important;
      max-height: 100vh !important;
      min-width: 100vw !important;
      min-height: 100vh !important;
      margin: 0 !important;
      padding: 0 !important;
      border-radius: 0 !important;
      object-fit: cover !important;
      background: #000 !important;
      z-index: 2147483630 !important;
      visibility: visible !important;
      opacity: 1 !important;
      pointer-events: auto !important;
      cursor: pointer !important;
      will-change: translate;
      backface-visibility: hidden !important;
    }
    .vs-stage-video[data-vs-fit] {
      object-fit: contain !important;
    }
    .vs-stage-video.vs-stage-top {
      z-index: 2147483632 !important;
    }
    .vs-stage-video.vs-stage-leaving {
      pointer-events: none !important;
    }
    html.vs-dialog-open .vs-stage-video {
      z-index: 1 !important;
      pointer-events: none !important;
    }
    html.vs-dialog-open [data-vs-dialog-host="1"] {
      visibility: visible !important;
      opacity: 1 !important;
      pointer-events: auto !important;
      z-index: 2147483642 !important;
    }
    html.vs-comment-open .vs-stage-video {
      z-index: 1 !important;
      filter: brightness(0.65) !important;
      pointer-events: auto !important;
      transition: filter 0.16s ease !important;
    }
    html.vs-comment-open [data-vs-sheet-path="1"] {
      transform: none !important;
      translate: none !important;
      filter: none !important;
      contain: none !important;
      will-change: auto !important;
      z-index: auto !important;
      isolation: auto !important;
      clip-path: none !important;
      overflow: visible !important;
      visibility: visible !important;
      opacity: 1 !important;
    }
    html.vs-comment-open [data-vs-comment-sheet="1"] {
      position: fixed !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      top: 18vh !important;
      width: 100vw !important;
      max-width: 100vw !important;
      min-width: 0 !important;
      height: 82vh !important;
      max-height: 82vh !important;
      margin: 0 !important;
      padding: 0 !important;
      border-radius: 16px 16px 0 0 !important;
      background: #121216 !important;
      border-top: 1px solid rgba(255, 255, 255, 0.14) !important;
      box-shadow: 0 -14px 36px rgba(0, 0, 0, 0.78) !important;
      overflow-y: auto !important;
      overflow-x: hidden !important;
      box-sizing: border-box !important;
      z-index: 2147483645 !important;
      visibility: visible !important;
      opacity: 0 !important;
      transform: translate3d(0, 28px, 0) !important;
      transition: opacity 0.16s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1) !important;
      pointer-events: auto !important;
    }
    html.vs-comment-open [data-vs-comment-sheet="1"][data-vs-sheet-visible="1"] {
      opacity: 1 !important;
      transform: translate3d(0, 0, 0) !important;
    }
    /* TikTok: force inner narrow sidebar/main wrappers to fill 100% width with zero right gap */
    html.vs-comment-open [data-vs-comment-sheet="1"] > div,
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivCommentSidebar"],
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivCommentMain"],
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivCommentContainer"],
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivCommentListContainer"],
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivCommentContentContainer"],
    html.vs-comment-open [data-vs-comment-sheet="1"] [class*="DivBottomCommentContainer"] {
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      left: 0 !important;
      right: 0 !important;
      margin-left: 0 !important;
      margin-right: 0 !important;
      box-sizing: border-box !important;
    }
    /* Instagram: remove modal outer offset/400px card overflow so hearts never clip */
    html.vs-comment-open [role="dialog"][data-vs-comment-sheet="1"] {
      display: flex !important;
      flex-direction: column !important;
      align-items: stretch !important;
      justify-content: flex-start !important;
    }
    html.vs-comment-open [role="dialog"][data-vs-comment-sheet="1"] > div,
    html.vs-comment-open [role="dialog"][data-vs-comment-sheet="1"] > div > div,
    html.vs-comment-open [role="dialog"][data-vs-comment-sheet="1"] > div > div > div {
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      margin-left: 0 !important;
      margin-right: 0 !important;
      left: 0 !important;
      right: 0 !important;
      transform: none !important;
      border-radius: 0 !important;
      box-sizing: border-box !important;
    }
    /* Instagram & TikTok: every box between the panel and its scrolling list grows with the panel */
    html.vs-comment-open [data-vs-comment-sheet="1"][data-vs-fill="box"] {
      overflow: hidden !important;
    }
    html.vs-comment-open [data-vs-fill="box"] {
      display: flex !important;
      flex-direction: column !important;
      align-items: stretch !important;
      justify-content: flex-start !important;
    }
    html.vs-comment-open [data-vs-fill="box"] > * {
      flex-shrink: 0 !important;
    }
    html.vs-comment-open [data-vs-comment-sheet="1"] [data-vs-fill] {
      position: relative !important;
      inset: auto !important;
      flex: 1 1 0 !important;
      width: 100% !important;
      min-width: 0 !important;
      max-width: none !important;
      height: auto !important;
      min-height: 0 !important;
      max-height: none !important;
      margin: 0 !important;
      transform: none !important;
      border-radius: 0 !important;
      box-sizing: border-box !important;
    }
    html.vs-comment-open [data-vs-comment-sheet="1"] [data-vs-fill="scroll"] {
      overflow-y: auto !important;
      overflow-x: hidden !important;
    }
    /* YouTube Shorts: fit engagement panel cleanly inside 100vw with zero left/right clipping */
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] {
      padding: 8px 12px 12px 12px !important;
      display: flex !important;
      flex-direction: column !important;
    }
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] #header,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] #body,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] #content,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] #contents,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-engagement-panel-title-header-renderer,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-section-list-renderer,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-comments,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-item-section-renderer,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-comment-thread-renderer,
    html.vs-comment-open ytd-engagement-panel-section-list-renderer[data-vs-comment-sheet="1"] ytd-comment-view-model {
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      margin-left: 0 !important;
      margin-right: 0 !important;
      padding-left: 0 !important;
      padding-right: 0 !important;
      left: 0 !important;
      transform: none !important;
      box-sizing: border-box !important;
    }
    #vibescroll-loader {
      position: fixed !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      height: 2px !important;
      z-index: 2147483646 !important;
      pointer-events: none !important;
      opacity: 0;
      transition: opacity 0.16s ease;
      background: linear-gradient(90deg, transparent 0%, var(--vs-accent, #f472b6) 50%, transparent 100%);
      background-size: 55% 100%;
      background-repeat: no-repeat;
    }
    #vibescroll-loader.active {
      opacity: 0.95;
      animation: vs-load-sweep 0.95s ease-in-out infinite;
    }
    @keyframes vs-load-sweep {
      0% { background-position: -60% 0; }
      100% { background-position: 160% 0; }
    }
  `;

