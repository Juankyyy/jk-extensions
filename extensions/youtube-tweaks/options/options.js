(() => {
  'use strict';

  const checkbox = document.querySelector('#open-channel-videos');
  const status = document.querySelector('#status');
  let settingChanged = false;

  chrome.storage.local.get({ openChannelVideos: true }, (settings) => {
    if (chrome.runtime.lastError) {
      status.textContent = 'No se han podido cargar los ajustes.';
      return;
    }
    if (!settingChanged) checkbox.checked = settings.openChannelVideos;
    checkbox.disabled = false;
  });

  checkbox.addEventListener('change', () => {
    const value = checkbox.checked;
    checkbox.disabled = true;
    chrome.storage.local.set({ openChannelVideos: value }, () => {
      checkbox.disabled = false;
      if (chrome.runtime.lastError) {
        checkbox.checked = !value;
        status.textContent = 'No se ha podido guardar el ajuste.';
        return;
      }
      status.textContent = 'Ajuste guardado.';
    });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.openChannelVideos) {
      settingChanged = true;
      checkbox.checked = changes.openChannelVideos.newValue !== false;
    }
  });
})();
