# Especificación de `jk-extensions`

## Objetivo

Crear extensiones ligeras que resuelvan tareas concretas de la navegación diaria. La primera plataforma es Chrome con Manifest V3. Firefox queda como objetivo posterior: cuando se incorpore, se reutilizará el código común y se separarán las diferencias de manifiesto o de API donde sea necesario.

## Idioma

`AGENTS.md` y `spec.md` se redactan en español. El resto de la documentación, el código, los mensajes internos y el contenido relacionado con Git se escriben en inglés. Por ahora, la interfaz visible del launcher y de las extensiones permanece en español.

## Extensiones y ajustes

- Cada extensión vive en `extensions/<nombre>/`, tiene su propio `manifest.json`, versión y paquete, y se instala y funciona de forma independiente.
- Cada extensión ofrece los ajustes útiles para su función en su propia página de opciones. Las preferencias se guardan localmente y los valores predeterminados permiten usarla sin configurarla primero.
- Antes de implementar una extensión, define qué problema resuelve, dónde debe funcionar, cómo se activa y cómo comprobar que cumple su objetivo.

## Arquitectura y organización

El repositorio agrupa paquetes independientes, sin una extensión principal obligatoria:

```text
jk-extensions/
├── README.md
├── spec.md
├── launcher/
│   ├── manifest.json
│   ├── catalog.json
│   └── popup/
│       ├── popup.html
│       ├── popup.css
│       └── popup.js
└── extensions/
    └── <nombre>/
        ├── manifest.json
        └── options/
            ├── options.html
            ├── options.css
            └── options.js
```

Este árbol es una guía, no una plantilla que obligue a crear archivos vacíos. Cada extensión incorpora solo lo que necesita: por ejemplo, `popup/`, scripts de contenido o un service worker cuando su función lo requiera. La carpeta de la extensión es la raíz cargable en Chrome y la raíz de su ZIP; no depende de archivos situados fuera de ella. El ZIP incluye la licencia; la documentación de desarrollo y las pruebas quedan fuera.

Se emplean Manifest V3, HTML, CSS y JavaScript nativos, sin compilación ni dependencias por defecto. Los ajustes se guardan en `chrome.storage.local` y pertenecen a la extensión que los utiliza. Firefox se abordará cuando se incorpore esa plataforma, sin anticipar una estructura o compilación específicas.

## Distribución y versiones

Cada extensión se publica por separado en GitHub Releases. Su tag tiene el formato `<nombre>/v<versión>`, por ejemplo, `copiar-titulo/v0.1.0`. El nombre del ZIP identifica la extensión y su versión.

1. Termina la extensión en su rama y prepara un ZIP con `manifest.json` y una copia de `LICENSE` en la raíz.
2. Descomprime ese ZIP y carga la carpeta en Chrome. Comprueba que se instala y que funcionan la utilidad y sus ajustes. Aplica las verificaciones de ligereza de `AGENTS.md`.
3. Integra en `main` y etiqueta el commit que corresponde al contenido verificado. Si el contenido del paquete cambia al integrar, vuelve a prepararlo y probarlo antes de etiquetar.
4. Publica el ZIP verificado en la release del tag junto con una descripción de los cambios y las instrucciones de instalación.

En las primeras versiones, la instalación es manual: descarga y descomprime el ZIP, activa **Modo desarrollador** en `chrome://extensions` y elige **Cargar descomprimida** para seleccionar la carpeta con `manifest.json`. Para actualizar, reemplaza los archivos de esa carpeta con los de la nueva versión y pulsa **Recargar** en `chrome://extensions`.

### Notas y descargas de la release

Las notas se escriben en inglés y se inspiran en la [release v0.5.0 de Auto Queue](https://github.com/Juankyyy/auto-queue/releases/tag/v0.5.0): comienzan con un resumen breve y usan encabezados con emojis y listas claras que expliquen los cambios para el usuario. Incluye solo las secciones que aporten información en esa versión, como **✨ What's New**, **🛠️ Fixes**, **🪶 Lightweight** y **🚀 Installation**. Las cifras de tamaño o rendimiento deben estar medidas.

La sección **📦 Downloads** facilita la descarga independiente de cada extensión disponible:

- Muestra una tabla por navegador, con columnas **File**, **Size** y **Description**. Usa el tamaño real y enlaza cada nombre de archivo directamente al ZIP correspondiente.
- Mientras solo se publique para Chrome, muestra únicamente su tabla. Cuando haya paquetes para Firefox, presenta su tabla por separado de la de Chrome e incluye solo los paquetes disponibles para cada navegador.
- Cuando exista el launcher, aparece primero en la tabla de cada navegador para el que esté disponible.
- Una release de una extensión adjunta únicamente su ZIP verificado; las filas de otras extensiones o del launcher enlazan a sus ZIP ya publicados, usando versiones concretas. Así se mantiene una release independiente por extensión sin duplicar los archivos.

## Launcher opcional

El launcher ofrece un punto central para consultar el catálogo del proyecto y gestionar sus extensiones. Se instala y funciona de forma independiente; las preferencias de cada utilidad siguen guardándose en la extensión que las utiliza.

En Chrome, el launcher requiere el permiso `management` para activar o desactivar las extensiones instaladas del proyecto. En Firefox, [`management.setEnabled()`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/management/setEnabled) solo permite cambiar el estado de los temas. Si se incorpora Firefox, el launcher podrá ofrecer el catálogo y el acceso a los ajustes y dejar la activación en el gestor del navegador.

El launcher es un paquete independiente en `launcher/`:

- Un catálogo local incluirá, para cada extensión, su nombre, descripción, identificador de Chrome, nombre de release y enlace a una descarga publicada. Se mostrará sin consultar la red en segundo plano.
- El permiso `management` se declara como obligatorio. Chrome puede mostrar un aviso al instalar o actualizar; el launcher no puede concederse permisos en silencio. Si falla la consulta, el catálogo seguirá disponible, pero no se afirmará que las extensiones estén instaladas o ausentes.
- Con permiso, se consultarán los identificadores del catálogo para mostrar las extensiones activas, desactivadas o no instaladas. La activación y desactivación se iniciarán mediante una acción del usuario y se contemplarán los errores o confirmaciones del navegador.
- El acceso a **Ajustes** corresponderá a la extensión activa. Antes de cerrar la implementación, se verificará en Chrome cómo abrir desde el launcher la página indicada por `management.ExtensionInfo.optionsUrl`.
- Los identificadores de Chrome deberán ser estables antes de publicar cada primer ZIP para que el catálogo pueda reconocer las instalaciones. Se documentará y verificará su conservación al cargar el paquete desde otra carpeta; el campo público [`key`](https://developer.chrome.com/docs/extensions/reference/manifest/key) del manifiesto permite mantener un ID coherente. No se incluirán claves privadas en el repositorio ni en los paquetes.

El catálogo incluye JK YouTube. `catalog.json` contiene una lista de objetos con `name`, `description`, `id` de Chrome, `releaseName` y `downloadUrl` HTTPS de GitHub; `version` y `features` son opcionales. `features` es una lista de descripciones no vacías en español. Cada ID, nombre de release y URL de descarga debe ser único. Añadir o modificar entradas requiere distribuir una nueva versión del launcher.

Los IDs de Chrome son `djcfkocpgemefcpggkbdpdclbegblcme` para JK Launcher y `goabjegimpnbakimpppjeoggmhihclhb` para JK YouTube. Conserva las claves públicas de sus manifiestos al actualizar los paquetes.

El popup organiza la información en **Inicio**, **Extensiones**, **Tienda** y **Ajustes**. El resumen y la biblioteca se limitan a las extensiones del catálogo: sin permiso o si falla una consulta, los datos correspondientes se presentan como sin comprobar, nunca como cero. La tienda ofrece descargas e instrucciones de instalación manual; no instala ni actualiza extensiones automáticamente.

Al abrir el popup, el launcher consulta las releases públicas de GitHub mediante `api.github.com`, sin sondeo ni actividad en segundo plano. En Ajustes se puede desactivar esa consulta automática; la preferencia se guarda localmente y está activada por defecto. **Comprobar actualizaciones** permite consultar manualmente aunque esté desactivada. Compara la última versión estable de cada componente con la instalada y muestra los ZIP disponibles. Los tags siguen `<nombre>/v<versión>` y los ZIP `<nombre>-<versión>-chrome.zip`; el nombre del launcher es `launcher`. Si falla la consulta o falta el ZIP, lo indica y la tienda conserva el enlace local como alternativa, que puede estar desactualizada. Las actualizaciones se instalan manualmente.

Cuando una entrada tenga funciones, la tienda las muestra en su ficha y la biblioteca las ofrece en un desplegable cerrado por defecto. El README principal también describe en inglés las funciones de cada extensión y señala si aún está en desarrollo; se mantienen ambas descripciones actualizadas cuando cambie su comportamiento.

El permiso `downloads` es opcional y se puede activar o retirar desde Tienda. El diálogo explicativo solo se abre al pulsar el control de seguimiento, sin impedir el uso de la tienda ni de Extensiones si se rechaza. Cuando se concede, el launcher consulta el historial de Chrome para reconocer descargas completadas de las URL exactas del catálogo o de la última versión publicada; el permiso da acceso al historial de descargas. La existencia de un archivo puede quedar desactualizada según Chrome. El popup consulta los datos mientras está abierto, sin scripts de contenido, service worker ni sondeo periódico.

Chrome estable no proporciona al launcher una API para mostrar el consumo de CPU y memoria por extensión; no se muestran cifras estimadas.

## JK YouTube

JK YouTube abre la pestaña **Vídeos** al entrar en la portada de un canal en `www.youtube.com`, `youtube.com` o `m.youtube.com`, tanto desde un enlace directo como al navegar dentro del sitio. Reconoce identificadores de canal `@`, `channel`, `user` y `c`. Solo redirige la URL base del canal o su pestaña `featured`, y conserva los parámetros y el fragmento de la URL. Permite volver manualmente a Inicio y respeta Atrás y Adelante.

La opción **Abrir los canales en Vídeos** está activada por defecto. Se guarda en `chrome.storage.local` y se puede cambiar desde la página de opciones sin recargar las pestañas abiertas. El script escucha eventos de YouTube y Chrome y utiliza `location.replace()` para no añadir la portada redirigida al historial. Los cambios de YouTube pueden requerir revisar sus eventos. No hay dependencias, sondeo, service worker ni acceso a otros sitios.

Para verificar el ZIP en Chrome:

- Abre directamente la URL base y `/featured` de canales con los formatos admitidos. Comprueba que se conservan los parámetros y el fragmento.
- Entra en un canal desde YouTube y cambia a otro. Vuelve a Inicio a mano y prueba Atrás y Adelante.
- Abre enlaces directos a Vídeos, Shorts, En directo y otras pestañas sin que se redirijan.
- Desactiva y activa la opción con pestañas de YouTube abiertas. Reinicia Chrome y verifica que se conserva la preferencia.
- Repite las comprobaciones en escritorio y en `m.youtube.com`.
