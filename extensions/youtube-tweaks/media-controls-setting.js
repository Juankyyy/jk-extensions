(() => {
  'use strict';

  const requestEvent = 'jk-youtube:request-media-controls-setting';
  const settingEvent = 'jk-youtube:media-controls-setting';
  const disabledEvent = 'jk-youtube:module-disabled';
  const bundled = chrome.runtime.id === 'djcfkocpgemefcpggkbdpdclbegblcme';
  const stateKey = 'jkModule:youtube-tweaks';

  let stopped = false;
  let sendSetting;
  if (bundled) {
    chrome.storage.onChanged.addListener(function onModuleChange(changes, area) {
      if (area !== 'local' || changes[stateKey]?.newValue !== false) return;
      stopped = true;
      if (sendSetting) document.removeEventListener(requestEvent, sendSetting);
      document.dispatchEvent(new Event(disabledEvent));
      chrome.storage.onChanged.removeListener(onModuleChange);
    });
  }

  const defaults = bundled ? { fixMediaControls: true, [stateKey]: false } : { fixMediaControls: true };
  chrome.storage.local.get(defaults, (settings) => {
    if (stopped) return;
    const enabled = !chrome.runtime.lastError && settings?.fixMediaControls === true &&
      (!bundled || settings[stateKey] === true);

    sendSetting = () => {
      const delivered = !document.dispatchEvent(new CustomEvent(settingEvent, {
        cancelable: true,
        detail: enabled
      }));
      if (delivered) document.removeEventListener(requestEvent, sendSetting);
    };

    // Handle either order of startup without waiting for the DOM or exposing storage.
    document.addEventListener(requestEvent, sendSetting);
    sendSetting();
  });
})();
