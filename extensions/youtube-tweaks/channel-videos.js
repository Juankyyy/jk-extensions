(() => {
  'use strict';

  const channelPath = /^\/(@[^/]+|(?:channel|user|c)\/[^/]+)(?:\/(.*))?$/;
  const bundled = chrome.runtime.id === 'djcfkocpgemefcpggkbdpdclbegblcme';
  const stateKey = 'jkModule:youtube-tweaks';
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
  function rememberChannel() {
    previousChannel = currentChannel()?.[1] || '';
  }
  window.addEventListener('popstate', rememberChannel);
  window.addEventListener('yt-navigate-finish', openVideos, true);

  function onSettingsChange(changes, area) {
    if (area !== 'local') return;
    if (bundled && changes[stateKey]?.newValue === false) {
      settingChanged = true;
      enabled = false;
      window.removeEventListener('popstate', rememberChannel);
      window.removeEventListener('yt-navigate-finish', openVideos, true);
      chrome.storage.onChanged.removeListener(onSettingsChange);
      return;
    }
    if (!changes.openChannelVideos) return;
    settingChanged = true;
    enabled = changes.openChannelVideos.newValue !== false;
    if (ready && enabled) {
      previousChannel = '';
      openVideos();
    }
  }
  chrome.storage.onChanged.addListener(onSettingsChange);

  const defaults = bundled ? { openChannelVideos: true, [stateKey]: false } : { openChannelVideos: true };
  chrome.storage.local.get(defaults, (settings) => {
    if (chrome.runtime.lastError) {
      console.error('Could not read JK YouTube settings:', chrome.runtime.lastError.message);
      return;
    }
    if (bundled && !settings[stateKey]) return;
    if (!settingChanged) enabled = settings.openChannelVideos;
    ready = true;
    openVideos();
  });
})();
