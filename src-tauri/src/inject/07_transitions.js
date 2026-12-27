  const SWIPE_MS = 190;
  const SWIPE_MS_HURRY = 110;

  function finishTransition(prevVideo, nextVideo) {
    state.activeAnims = [];
    state.animating = false;
    if (prevVideo && prevVideo !== state.stageVideo) {
      stripVideoClasses(prevVideo);
      try {
        prevVideo.pause();
        if (hostKind() !== 'fr') prevVideo.preload = 'none';
      } catch (_) {}
      dropPhoto(prevVideo);
    }
    if (nextVideo && nextVideo === state.stageVideo) {
      nextVideo.classList.remove('vs-stage-top', 'vs-stage-animating');
      applyMediaPrefs(nextVideo);
      markPathForVideos([nextVideo]);
    }
    state.leavingVideo = null;
    syncHudIcons();
    setTimeout(() => {
      syncInstagramActionStates();
      syncTikTokActionStates();
      syncYtLikeState();
    }, 150);
  }

  function transitionToVideo(nextVideo, direction, animate, rapidSwipe) {
    if (isReader() || isChatPage()) return;
    if (!nextVideo || !nextVideo.isConnected || isAuthOrGatePage()) {
      clearStage();
      return;
    }
    ensureStageStyle();

    const prevVideo = state.stageVideo;
    if (prevVideo === nextVideo && document.documentElement.classList.contains('vs-stage-active')) {
      applyMediaPrefs(nextVideo);
      return;
    }

    if (state.animating) {
      const staleLeaving = state.leavingVideo;
      cancelActiveAnims();
      if (staleLeaving && staleLeaving !== nextVideo && staleLeaving !== prevVideo) {
        stripVideoClasses(staleLeaving);
        try {
          staleLeaving.pause();
        } catch (_) {}
        dropPhoto(staleLeaving);
      }
      state.leavingVideo = null;
    }

    state.stageVideo = nextVideo;
    showCoverWhileLoading(nextVideo);
    fitVideo(nextVideo);
    setUserPaused(false);
    state.lastTime = nextVideo.currentTime || 0;
    state.stallTicks = 0;
    if (state.hudEls) {
      state.hudEls.likeBtn.classList.remove('liked');
      state.hudEls.saveBtn.classList.remove('saved');
      state.hudEls.repostBtn?.classList.remove('reposted');
    }
    setShareOpen(false);

    const canAnimate =
      animate &&
      prevVideo &&
      prevVideo !== nextVideo &&
      prevVideo.isConnected &&
      typeof nextVideo.animate === 'function';

    if (!canAnimate) {
      if (prevVideo && prevVideo !== nextVideo) {
        stripVideoClasses(prevVideo);
        try {
          prevVideo.pause();
        } catch (_) {}
      }
      markPathForVideos([nextVideo]);
      nextVideo.classList.add('vs-stage-video');
      document.documentElement.classList.add('vs-stage-active');
      scheduleVideoActivation(nextVideo, Boolean(rapidSwipe));
      syncDialogVisibility();
      syncHudIcons();
      tryDismissSplashIfReady();
      setTimeout(() => {
        syncInstagramActionStates();
        syncTikTokActionStates();
        syncYtLikeState();
      }, 220);
      return;
    }

    state.animating = true;
    state.leavingVideo = prevVideo;

    markPathForVideos([prevVideo, nextVideo]);
    document.documentElement.classList.add('vs-stage-active');

    prevVideo.classList.add('vs-stage-video', 'vs-stage-leaving', 'vs-stage-animating');
    prevVideo.classList.remove('vs-stage-top');
    nextVideo.classList.add('vs-stage-video', 'vs-stage-top', 'vs-stage-animating');
    nextVideo.classList.remove('vs-stage-leaving');

    try {
      prevVideo.pause();
    } catch (_) {}

    // On rapid flicking, skip decoding intermediate videos and only play once scrolling settles
    scheduleVideoActivation(nextVideo, Boolean(rapidSwipe));

    const enterFrom = direction >= 0 ? '0 100%' : '0 -100%';
    const leaveTo = direction >= 0 ? '0 -100%' : '0 100%';
    const timing = {
      duration: state.waitingSwipes ? SWIPE_MS_HURRY : SWIPE_MS,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'none',
    };

    const aOut = prevVideo.animate(
      [{ translate: '0 0' }, { translate: leaveTo }],
      timing
    );
    const aIn = nextVideo.animate(
      [{ translate: enterFrom }, { translate: '0 0' }],
      timing
    );
    state.activeAnims = [aOut, aIn];

    aIn.onfinish = () => {
      if (state.stageVideo === nextVideo && state.leavingVideo === prevVideo) {
        finishTransition(prevVideo, nextVideo);
      }
    };
  }

  function refreshStageIfNeeded() {
    if (isReader()) return;
    if (isChatPage() && !isAuthOrGatePage()) return; // maintainChats clears it
    if (isAuthOrGatePage()) {
      clearStage();
      dismissSplash(true);
      return;
    }
    if (state.animating || isLightPlayer()) return;
    if (isPhoto(state.stageVideo) && state.stageVideo.isConnected) return;
    if (
      state.stageVideo &&
      state.stageVideo.isConnected &&
      document.documentElement.classList.contains('vs-stage-active') &&
      Date.now() > state.switchingUntil
    ) {
      return;
    }
    const v = pickBestVideo();
    if (v) {
      transitionToVideo(
        v,
        state.pendingDirection,
        Boolean(state.stageVideo && state.stageVideo !== v),
        false
      );
    } else {
      clearStage();
    }
  }

