(() => {
  'use strict';

  const session = navigator.mediaSession;
  if (!session) return;

  const prototype = Object.getPrototypeOf(session);
  const setActionHandler = prototype.setActionHandler;
  const playbackState = Object.getOwnPropertyDescriptor(prototype, 'playbackState');
  const metadata = Object.getOwnPropertyDescriptor(prototype, 'metadata');
  const intercepted = ['setActionHandler', 'playbackState', 'metadata'];
  if (!Object.isExtensible(session) || intercepted.some((key) => Object.hasOwn(session, key)) ||
      typeof setActionHandler !== 'function' || !playbackState?.set || !metadata?.set) return;

  const actions = ['play', 'pause'];
  const pageHandlers = { play: null, pause: null };
  let pageState = playbackState.get.call(session);
  let pageMetadata = metadata.get.call(session);
  let enabled = false;
  let navigating = false;
  let main = null;
  let observedPlayer = null;
  let playerModeBlocked = false;

  const observer = new MutationObserver(() => {
    if (isBlockedPlayer(observedPlayer) !== playerModeBlocked) refresh();
  });

  function isBlockedPlayer(player) {
    return player?.matches('.ad-showing, .ad-interrupting, .ytp-live, .ytp-player-minimized') ?? false;
  }

  function observeMode(player) {
    if (player !== observedPlayer) {
      observer.disconnect();
      observedPlayer = player;
      if (player) observer.observe(player, { attributes: true, attributeFilter: ['class'] });
    }
    playerModeBlocked = isBlockedPlayer(player);
  }

  function findMain() {
    const player = !navigating && location.pathname === '/watch'
      ? document.getElementById('movie_player')
      : null;
    const inWatchPage = player?.closest('ytd-watch-flexy') && !player.closest('ytd-miniplayer');
    observeMode(inWatchPage ? player : null);
    if (!inWatchPage || playerModeBlocked ||
        document.pictureInPictureElement || window.documentPictureInPicture?.window) return null;

    const video = player.querySelector('.html5-video-container > video.html5-main-video');
    if (!video?.isConnected || !video.readyState || video.duration === Infinity) return null;

    const id = new URLSearchParams(location.search).get('v');
    if (!id) return null;
    // YouTube can reuse the same element while the URL and the player change at different times.
    let data;
    try {
      data = player.getVideoData?.();
    } catch {
      return null;
    }
    if (data?.video_id !== id || data.isLive || data.isLiveContent) return null;
    return { player, video, id, title: data.title || '', artist: data.author || '' };
  }

  function write(descriptor, value) {
    if (descriptor.get.call(session) !== value) descriptor.set.call(session, value);
  }

  function isVideoArtwork(src, id) {
    const match = /^https:\/\/(?:i[1-4]?\.ytimg\.com|img\.youtube\.com)\/(?:vi|vi_webp)\/([^/]+)\//i.exec(src);
    return match?.[1] === id;
  }

  function matchesMetadata(value) {
    return value?.title === main.title && (!main.artist || value.artist === main.artist) &&
      value.artwork.every(({ src }) => isVideoArtwork(src, main.id));
  }

  function syncMetadata(sameVideo) {
    if (!main.title || typeof MediaMetadata !== 'function') {
      write(metadata, pageMetadata);
      return;
    }

    const current = metadata.get.call(session);
    const keepCurrent = sameVideo && matchesMetadata(current);
    if (matchesMetadata(pageMetadata) && (pageMetadata.artwork.length || !keepCurrent || !current.artwork.length)) {
      write(metadata, pageMetadata);
    } else if (!keepCurrent || !current.artwork.length) {
      const artwork = pageMetadata?.artwork.filter(({ src }) => isVideoArtwork(src, main.id)) ?? [];
      if (keepCurrent && !artwork.length) return;
      write(metadata, new MediaMetadata({ title: main.title, artist: main.artist, artwork }));
    }
  }

  function refresh() {
    if (!enabled) return;
    const previous = main;
    main = findMain();
    if (Boolean(main) !== Boolean(previous)) {
      for (const action of actions) {
        setActionHandler.call(session, action, main ? handlers[action] : pageHandlers[action]);
      }
    }
    if (main) {
      const { video } = main;
      write(playbackState, video.paused || video.ended ? 'paused' : 'playing');
      syncMetadata(previous?.id === main.id);
    } else if (previous) {
      write(playbackState, pageState);
      write(metadata, pageMetadata);
    }
  }

  function routeAction(action, details) {
    refresh();
    if (!main) {
      const fallback = pageHandlers[action];
      if (fallback) fallback(details);
      return;
    }

    const { player, video } = main;
    if (action === 'pause') {
      if (typeof player.pauseVideo === 'function') player.pauseVideo();
      else video.pause();
    } else if (typeof player.playVideo === 'function') {
      player.playVideo();
    } else {
      video.play().catch(() => {});
    }
  }

  const handlers = {
    play: (details) => routeAction('play', details),
    pause: (details) => routeAction('pause', details)
  };

  function interceptHandler(action, handler) {
    if (this !== session || !actions.includes(action) || arguments.length < 2 ||
        (handler != null && typeof handler !== 'function')) {
      return Reflect.apply(setActionHandler, this, arguments);
    }

    pageHandlers[action] = handler ?? null;
    if (!main) return setActionHandler.call(session, action, handler);
  }

  function interceptState(value) {
    if (this !== session || (value !== 'none' && value !== 'paused' && value !== 'playing')) {
      return playbackState.set.call(this, value);
    }
    pageState = value;
    if (main) refresh();
    else playbackState.set.call(session, value);
  }

  function interceptMetadata(value) {
    if (this !== session || (value != null &&
        (typeof MediaMetadata !== 'function' || !(value instanceof MediaMetadata)))) {
      return metadata.set.call(this, value);
    }
    pageMetadata = value ?? null;
    if (main) refresh();
    else metadata.set.call(session, value);
  }

  function onVideoEvent(event) {
    if (event.target.matches?.('#movie_player video.html5-main-video')) refresh();
  }

  function onNavigateStart() {
    navigating = true;
    refresh();
  }

  function onNavigateFinish() {
    navigating = false;
    refresh();
  }

  // Record the page's registrations before the asynchronous setting arrives, without changing them yet.
  Object.defineProperties(session, {
    setActionHandler: { configurable: true, writable: true, value: interceptHandler },
    playbackState: { configurable: true, get: playbackState.get, set: interceptState },
    metadata: { configurable: true, get: metadata.get, set: interceptMetadata }
  });

  const settingEvent = 'jk-youtube:media-controls-setting';
  const disabledEvent = 'jk-youtube:module-disabled';
  const videoEvents = ['loadedmetadata', 'play', 'playing', 'pause', 'ended', 'emptied'];

  function teardown() {
    document.removeEventListener(settingEvent, receiveSetting);
    document.removeEventListener(disabledEvent, teardown);
    if (main) {
      for (const action of actions) setActionHandler.call(session, action, pageHandlers[action]);
      write(playbackState, pageState);
      write(metadata, pageMetadata);
      main = null;
    }
    if (session.setActionHandler === interceptHandler) delete session.setActionHandler;
    if (Object.getOwnPropertyDescriptor(session, 'playbackState')?.set === interceptState) delete session.playbackState;
    if (Object.getOwnPropertyDescriptor(session, 'metadata')?.set === interceptMetadata) delete session.metadata;
    if (!enabled) return;
    enabled = false;
    observer.disconnect();
    for (const type of videoEvents) document.removeEventListener(type, onVideoEvent, true);
    document.removeEventListener('enterpictureinpicture', refresh, true);
    document.removeEventListener('leavepictureinpicture', refresh, true);
    window.removeEventListener('yt-navigate-start', onNavigateStart, true);
    window.removeEventListener('yt-navigate-finish', onNavigateFinish, true);
    window.removeEventListener('popstate', onNavigateFinish);
    window.removeEventListener('pageshow', onNavigateFinish);
  }

  function receiveSetting(event) {
    if (typeof event.detail !== 'boolean') return;
    event.preventDefault();
    document.removeEventListener(settingEvent, receiveSetting);
    if (!event.detail) {
      teardown();
      return;
    }

    enabled = true;
    for (const type of videoEvents) {
      document.addEventListener(type, onVideoEvent, true);
    }
    document.addEventListener('enterpictureinpicture', refresh, true);
    document.addEventListener('leavepictureinpicture', refresh, true);
    window.addEventListener('yt-navigate-start', onNavigateStart, true);
    window.addEventListener('yt-navigate-finish', onNavigateFinish, true);
    window.addEventListener('popstate', onNavigateFinish);
    window.addEventListener('pageshow', onNavigateFinish);
    refresh();
  }
  document.addEventListener(settingEvent, receiveSetting);
  document.addEventListener(disabledEvent, teardown);
  document.dispatchEvent(new Event('jk-youtube:request-media-controls-setting'));
})();
