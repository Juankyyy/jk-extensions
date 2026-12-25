(() => {
  'use strict';

  const { text } = startLanguage({
    'JK YouTube Settings': 'JK YouTube — Ajustes',
    'Customize your YouTube experience.': 'Personaliza tu experiencia en YouTube.',
    'Open channels on the Videos tab': 'Abrir los canales en Vídeos',
    'Automatically open the Videos tab when visiting a channel.': 'Al entrar en un canal, abre su pestaña Vídeos automáticamente.',
    'Could not load settings.': 'No se han podido cargar los ajustes.',
    'Could not save the setting.': 'No se ha podido guardar el ajuste.',
    'Setting saved.': 'Ajuste guardado.',
    'Language': 'Idioma',
    'Language is managed by JK Launcher.': 'El idioma se configura en JK Launcher.',
    'Could not load the language setting.': 'No se pudo cargar el ajuste de idioma.',
    'Could not save the language setting.': 'No se pudo guardar el ajuste de idioma.',
  });

  const checkbox = document.querySelector('#open-channel-videos');
  const status = document.querySelector('#status');
  let settingChanged = false;

  chrome.storage.local.get({ openChannelVideos: true }, (settings) => {
    if (chrome.runtime.lastError) {
      text(status, 'Could not load settings.');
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
        text(status, 'Could not save the setting.');
        return;
      }
      text(status, 'Setting saved.');
    });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.openChannelVideos) {
      settingChanged = true;
      checkbox.checked = changes.openChannelVideos.newValue !== false;
    }
  });
})();
