(() => {
  'use strict';

  const requestEvent = 'jk-youtube:request-media-controls-setting';
  const settingEvent = 'jk-youtube:media-controls-setting';

  chrome.storage.local.get({ fixMediaControls: true }, (settings) => {
    const enabled = !chrome.runtime.lastError && settings?.fixMediaControls === true;

    function sendSetting() {
      const delivered = !document.dispatchEvent(new CustomEvent(settingEvent, {
        cancelable: true,
        detail: enabled
      }));
      if (delivered) document.removeEventListener(requestEvent, sendSetting);
    }

    // Handle either order of startup without waiting for the DOM or exposing storage.
    document.addEventListener(requestEvent, sendSetting);
    sendSetting();
  });
})();
