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
    }
    if (nextVideo && nextVideo === state.stageVideo) {
      nextVideo.classList.remove('vs-stage-top', 'vs-stage-animating');
      lockVideoOrigin(nextVideo);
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
      }
      state.leavingVideo = null;
    }

    state.stageVideo = nextVideo;
    showCoverWhileLoading(nextVideo);
    state.userPaused = false;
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
      lockVideoOrigin(nextVideo);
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
    lockVideoOrigin(prevVideo);
    nextVideo.classList.add('vs-stage-video', 'vs-stage-top', 'vs-stage-animating');
    nextVideo.classList.remove('vs-stage-leaving');
    lockVideoOrigin(nextVideo);

    try {
      prevVideo.pause();
    } catch (_) {}

    // On rapid flicking, skip decoding intermediate videos and only play once scrolling settles
    scheduleVideoActivation(nextVideo, Boolean(rapidSwipe));

    const enterFrom = direction >= 0 ? 'translate3d(0, 100%, 0)' : 'translate3d(0, -100%, 0)';
    const leaveTo = direction >= 0 ? 'translate3d(0, -100%, 0)' : 'translate3d(0, 100%, 0)';
    const timing = {
      duration: state.waitingSwipes ? SWIPE_MS_HURRY : SWIPE_MS,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'none',
    };

    const aOut = prevVideo.animate(
      [{ transform: 'translate3d(0, 0, 0)' }, { transform: leaveTo }],
      timing
    );
    const aIn = nextVideo.animate(
      [{ transform: enterFrom }, { transform: 'translate3d(0, 0, 0)' }],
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
    if (isAuthOrGatePage()) {
      clearStage();
      dismissSplash(true);
      return;
    }
    if (state.animating || isFriendsPlayer()) return;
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

