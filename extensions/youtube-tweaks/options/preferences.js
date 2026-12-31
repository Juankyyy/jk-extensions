'use strict';

function mountYouTubePreferences(root, text) {
  const defaults = { openChannelVideos: true, fixMediaControls: true };
  const controls = [
    { key: 'openChannelVideos', checkbox: root.querySelector('#open-channel-videos'), revision: 0 },
    { key: 'fixMediaControls', checkbox: root.querySelector('#fix-media-controls'), revision: 0 }
  ];
  const status = root.querySelector('.youtube-settings-status');

  function update(control, value) {
    control.value = value ?? defaults[control.key];
    control.checkbox.checked = control.value;
  }

  chrome.storage.local.get(defaults, (settings) => {
    if (chrome.runtime.lastError) {
      text(status, 'Could not load settings.');
      return;
    }
    for (const control of controls) {
      if (!control.revision) update(control, settings[control.key]);
      control.checkbox.disabled = false;
    }
  });

  for (const control of controls) {
    const { checkbox, key } = control;
    checkbox.addEventListener('change', () => {
      const value = checkbox.checked;
      const revision = control.revision;
      checkbox.disabled = true;
      chrome.storage.local.set({ [key]: value }, () => {
        checkbox.disabled = false;
        if (chrome.runtime.lastError) {
          checkbox.checked = control.value;
          text(status, 'Could not save the setting.');
          return;
        }
        if (revision === control.revision) update(control, value);
        text(status, 'Setting saved.');
      });
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const control of controls) {
      const change = changes[control.key];
      if (!change) continue;
      control.revision++;
      update(control, change.newValue);
    }
  });
}
