(() => {
  'use strict';

  const channelPath = /^\/(@[^/]+|(?:channel|user|c)\/[^/]+)(?:\/(.*))?$/;
  let enabled = false;
  let ready = false;
  let settingChanged = false;
  let previousChannel = '';

  function currentChannel() {
    return channelPath.exec(location.pathname);
  }

  function openVideos() {
    if (!ready || !enabled) return;

    const match = currentChannel();
    const channel = match?.[1] || '';
    const sameChannel = channel === previousChannel;
    previousChannel = channel;

    if (!channel || sameChannel) return;

    const tab = (match[2] || '').replace(/\/$/, '');
    if (tab && tab !== 'featured') return;

    const url = new URL(location.href);
    url.pathname = `/${channel}/videos`;
    location.replace(url.href);
  }

  // Do not redirect history traversal, including YouTube's subsequent event.
  window.addEventListener('popstate', () => {
    previousChannel = currentChannel()?.[1] || '';
  });
  window.addEventListener('yt-navigate-finish', openVideos, true);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.openChannelVideos) return;
    settingChanged = true;
    enabled = changes.openChannelVideos.newValue !== false;
    if (ready && enabled) {
      previousChannel = '';
      openVideos();
    }
  });

  chrome.storage.local.get({ openChannelVideos: true }, (settings) => {
    if (chrome.runtime.lastError) {
      console.error('Could not read JK YouTube settings:', chrome.runtime.lastError.message);
      return;
    }
    if (!settingChanged) enabled = settings.openChannelVideos;
    ready = true;
    openVideos();
  });
})();
