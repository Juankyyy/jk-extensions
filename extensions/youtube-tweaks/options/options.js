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

  mountYouTubePreferences(document, text);
})();
