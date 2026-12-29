(() => {
  'use strict';

  const { text } = startLanguage({
    'JK YouTube Settings': 'JK YouTube — Ajustes',
    'Customize your YouTube experience.': 'Personaliza tu experiencia en YouTube.',
    'Open channels on the Videos tab': 'Abrir los canales en Vídeos',
    'Automatically open the Videos tab when visiting a channel.': 'Al entrar en un canal, abre su pestaña Vídeos automáticamente.',
    'Fix media controls': 'Corregir controles multimedia',
    'Prevent video previews from interfering with media controls.': 'Evita que las vistas previas de los vídeos interfieran con los controles multimedia.',
    'Reload your YouTube tabs to apply this change.': 'Recarga las pestañas de YouTube para aplicar este cambio.',
    'Could not load settings.': 'No se han podido cargar los ajustes.',
    'Could not save the setting.': 'No se ha podido guardar el ajuste.',
    'Setting saved.': 'Ajuste guardado.',
    'Language': 'Idioma',
    'Language is managed by JK Launcher.': 'El idioma se configura en JK Launcher.',
    'Could not load the language setting.': 'No se pudo cargar el ajuste de idioma.',
    'Could not save the language setting.': 'No se pudo guardar el ajuste de idioma.',
  });

  const defaults = { openChannelVideos: true, fixMediaControls: true };
  const controls = [
    { key: 'openChannelVideos', checkbox: document.querySelector('#open-channel-videos'), revision: 0 },
    { key: 'fixMediaControls', checkbox: document.querySelector('#fix-media-controls'), revision: 0 }
  ];
  const status = document.querySelector('#status');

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
})();
