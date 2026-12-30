# Especificación de `jk-extensions`

## Objetivo

Crear extensiones ligeras que resuelvan tareas concretas de la navegación diaria. La primera plataforma es Chromium con Manifest V3; la compatibilidad con cada navegador debe verificarse por separado. Firefox queda como objetivo posterior: cuando se incorpore, se reutilizará el código común y se separarán las diferencias de manifiesto o de API donde sea necesario.

## Idioma

`AGENTS.md` y `spec.md` se redactan en español. El resto de la documentación, el código, los mensajes internos y el contenido relacionado con Git se escriben en inglés. La interfaz del launcher y de las extensiones está en inglés por defecto y se puede cambiar a español. Las descripciones de los manifiestos que muestra el navegador siguen en inglés. En la interfaz se habla del navegador sin usar nombres de producto cuando no sean imprescindibles.

El ajuste **Settings → Language** de JK Launcher prevalece mientras esté activo y accesible. Las extensiones compatibles consultan el idioma al abrir o volver a enfocar su interfaz; si ya está abierta, el launcher avisa al cambiar la preferencia. Si una extensión se usa sin el launcher, su página de opciones permite elegir un idioma local, que se conserva aunque más adelante se use el launcher. Si no hay una preferencia guardada, se usa inglés.

Cada paquete incluye sus traducciones. El idioma se guarda en `chrome.storage.local`; el service worker de JK Launcher solo responde a las extensiones JK autorizadas y les avisa cuando cambia este ajuste, mediante mensajería entre extensiones. No se necesitan permisos adicionales ni sondeo. Al añadir una extensión, actualiza las listas de IDs autorizados y el catálogo.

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

Este árbol es una guía, no una plantilla que obligue a crear archivos vacíos. Cada extensión incorpora solo lo que necesita: por ejemplo, `popup/`, scripts de contenido o un service worker cuando su función lo requiera. La carpeta de la extensión es la raíz cargable en el navegador y la raíz de su ZIP; no depende de archivos situados fuera de ella. El ZIP incluye la licencia; la documentación de desarrollo y las pruebas quedan fuera.

Se emplean Manifest V3, HTML, CSS y JavaScript nativos, sin compilación ni dependencias por defecto. Los ajustes se guardan en `chrome.storage.local` y pertenecen a la extensión que los utiliza. Firefox se abordará cuando se incorpore esa plataforma, sin anticipar una estructura o compilación específicas.

## Distribución y versiones

El trabajo diario se hace en `dev`, donde se prueban juntos el launcher y las extensiones. `main` reúne los cambios verificados y puede avanzar entre publicaciones. Los tags de release identifican los commits publicados.

Cada publicación tiene una única release de GitHub con un tag del proyecto en formato `v<versión>`, por ejemplo, `v0.1.0`. Puede incluir el launcher, una o varias extensiones, o cualquier combinación de ellos. Solo incluye los paquetes que se publican por primera vez o se actualizan en esa ocasión.

El launcher y cada extensión mantienen su propia versión en `manifest.json`, independiente de la versión de la release. Cada ZIP se instala por separado y su nombre identifica el componente, su versión y el navegador. Los paquetes que no cambian conservan su versión y sus descargas anteriores.

Para JK Launcher, usa el nombre `jk-launcher-<versión>-<navegador>.zip`, por ejemplo `jk-launcher-0.1.0-chrome.zip`.

Por ejemplo, `jk-extensions v0.1.0` puede incluir JK Launcher `0.1.0` y JK YouTube `0.1.0`; `jk-extensions v0.1.1`, solo JK Launcher `0.1.1`; y `jk-extensions v0.1.2`, JK Launcher `0.1.2`, JK Volume `0.1.0` y JK YouTube `0.1.1`. Sus ZIP para la plataforma Chromium se llaman, respectivamente, `jk-launcher-0.1.2-chrome.zip`, `volume-0.1.0-chrome.zip` y `youtube-tweaks-0.1.1-chrome.zip`.

1. Verifica en `dev` los cambios que se van a integrar y pásalos a `main` cuando estén listos. Esta integración puede hacerse antes de decidir cuándo publicar.
2. Para publicar, elige el commit de `main` que se va a etiquetar y prepara desde ese commit cada ZIP con `manifest.json` y una copia de `LICENSE` en la raíz.
3. Descomprime cada ZIP y carga la carpeta en el navegador que se vaya a verificar. Comprueba que se instala y que funcionan la utilidad y sus ajustes. Si la publicación incluye cambios compartidos, prueba juntos los componentes afectados. Aplica las verificaciones de ligereza de `AGENTS.md`.
4. Etiqueta el commit del que salieron los ZIP verificados y publica una sola release para ese tag, con los ZIP como adjuntos. Comprueba sus enlaces directos después de publicar.

En las primeras versiones, la instalación es manual: descarga y descomprime el ZIP, activa **Modo desarrollador** en el gestor de extensiones del navegador y elige **Cargar descomprimida** para seleccionar la carpeta con `manifest.json`. Para actualizar, reemplaza los archivos de esa carpeta con los de la nueva versión y pulsa **Recargar** en el gestor de extensiones. Los nombres de las opciones pueden variar entre navegadores.

### Notas y descargas de la release

Las notas se escriben en inglés y se inspiran en la [release v0.5.1 de Auto Queue](https://github.com/Juankyyy/auto-queue/releases/tag/v0.5.1). Empiezan con un resumen breve y tienen una sección por cada componente que se publica o actualiza, con su nombre y versión. Dentro de cada sección, usa encabezados como **✨ What's New**, **🛠️ Fixes** o **🪶 Lightweight** según corresponda. Las instrucciones de **🚀 Installation** pueden compartirse si son las mismas para todos los paquetes. Las cifras de tamaño o rendimiento deben estar medidas. Escribe cada párrafo y cada elemento de lista en una sola línea Markdown, sin saltos manuales dentro del texto, para que GitHub lo ajuste al ancho disponible. Conserva la alineación normal de GitHub, sin centrar ni justificar el contenido.

A la izquierda del nombre de cada componente, muestra su icono oficial de 32 × 32 px a 20 × 20 px. Enlaza el PNG del tag de la release para que el icono se conserve en publicaciones anteriores.

La sección **📦 Downloads** lista la última versión publicada de JK Launcher y de cada extensión disponible para cada navegador, aunque algún componente no se haya actualizado en esa release. Los componentes aún no publicados no aparecen.

- Agrupa las descargas por navegador. Dentro de cada grupo, presenta primero una tabla exclusiva para **JK Launcher — Recommended** si existe su ZIP publicado, seguida de una tabla **Individual extensions** si hay extensiones publicadas para ese navegador. Ordena las extensiones alfabéticamente por su nombre visible.
- Usa las columnas **File**, **Size** y **Description** en ambas tablas. Muestra el tamaño real y enlaza cada nombre directamente al ZIP de su última versión publicada. Para los componentes no actualizados, enlaza a sus ZIP de releases anteriores sin adjuntarlos de nuevo. Omite los grupos y las tablas sin descargas publicadas.

## JK Launcher recomendado

JK Launcher es la forma recomendada de consultar el catálogo del proyecto y gestionar sus extensiones desde un solo lugar. Las extensiones también se pueden instalar y usar por separado; las preferencias de cada utilidad siguen guardándose en la extensión que las utiliza.

En la plataforma Chromium, el launcher requiere el permiso `management` para activar o desactivar las extensiones instaladas del proyecto; el comportamiento debe verificarse en cada navegador. En Firefox, [`management.setEnabled()`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/management/setEnabled) solo permite cambiar el estado de los temas. Si se incorpora Firefox, el launcher podrá ofrecer el catálogo y el acceso a los ajustes y dejar la activación en el gestor del navegador.

El launcher es un paquete independiente en `launcher/`:

- Un catálogo local incluirá, para cada extensión, su nombre, descripción, identificador de extensión de Chromium, nombre de release y, cuando esté publicado, enlace directo al ZIP de una release concreta. Las extensiones en desarrollo se reconocen al instalarlas descomprimidas y aparecen en Tienda cuando se comprueba que existe su primera publicación. Mantén disponibles las URL que usan los launchers ya publicados, aunque esos ZIP se incluyan también en una release unificada.
- El permiso `management` se declara como obligatorio. El navegador puede mostrar un aviso al instalar o actualizar; el launcher no puede concederse permisos en silencio. Si falla la consulta, el catálogo seguirá disponible, pero no se afirmará que las extensiones estén instaladas o ausentes.
- Con permiso, se consultarán los identificadores del catálogo para mostrar las extensiones activas, desactivadas o no instaladas. La activación y desactivación se iniciarán mediante una acción del usuario y se contemplarán los errores o confirmaciones del navegador.
- El acceso a **Ajustes** corresponderá a la extensión activa. Antes de cerrar la implementación, se verificará en el navegador cómo abrir desde el launcher la página indicada por `management.ExtensionInfo.optionsUrl`.
- Los identificadores de extensión de Chromium deberán ser estables antes de publicar cada primer ZIP para que el catálogo pueda reconocer las instalaciones. Se documentará y verificará su conservación al cargar el paquete desde otra carpeta; el campo público [`key`](https://developer.chrome.com/docs/extensions/reference/manifest/key) del manifiesto permite mantener un ID coherente. No se incluirán claves privadas en el repositorio ni en los paquetes.

El catálogo incluye JK Markdown, JK Translate, JK Volume y JK YouTube. `catalog.json` contiene una lista de objetos con `name`, `description`, `id` de extensión de Chromium, `releaseName`, un objeto `es` con el texto en español y, para cada componente publicado, `downloadUrl` HTTPS de GitHub. `version` y `features` son opcionales. `description` y `features` en la raíz de cada entrada están en inglés. Si hay funciones, `features` incluye una descripción no vacía por función en ambos idiomas. Cada ID, nombre de release y URL de descarga debe ser único. Cada entrada incluye su icono oficial de 48 × 48 px en el paquete del launcher, en `launcher/icons/<releaseName>.png`. Añadir o modificar entradas requiere distribuir una nueva versión del launcher.

Los IDs de extensión de Chromium son `djcfkocpgemefcpggkbdpdclbegblcme` para JK Launcher, `ghkijhfcbfhejkmakfjfcgpjhegnolde` para JK Markdown, `jlnolmpmgkbadhhjfgkcdkmhooaelbfd` para JK Translate, `ehmbjelcplelkiccianbjhacmopccfmf` para JK Volume y `goabjegimpnbakimpppjeoggmhihclhb` para JK YouTube. Conserva las claves públicas de sus manifiestos al actualizar los paquetes.

El popup organiza la información en **Inicio**, **Extensiones**, **Tienda** y **Ajustes**. El resumen y la biblioteca se limitan a las extensiones del catálogo: sin permiso o si falla una consulta, los datos correspondientes se presentan como sin comprobar, nunca como cero. La tienda distingue entre una extensión instalada, un ZIP descargado y una descarga disponible. Para las instalaciones enlaza a **Mis extensiones**; para los ZIP reconocidos ofrece la guía de instalación. No instala ni actualiza extensiones automáticamente.

El launcher ofrece accesos a las interfaces de las extensiones; cada extensión conserva su código, sus permisos y su funcionamiento. En **Inicio**, la fila de **JK YouTube** abre los ajustes de la extensión cuando está activa. La fila de **JK Volume** muestra su estado. Para ajustar el audio, abre JK Volume desde el menú de extensiones del navegador, sin necesidad de anclarla: la captura requiere que pulses la acción de JK Volume directamente.

Al abrir el popup, el launcher consulta las releases públicas de GitHub mediante `api.github.com`, sin sondeo ni actividad en segundo plano. En Ajustes se puede desactivar esa consulta automática; la preferencia se guarda localmente y está activada por defecto. **Comprobar actualizaciones** permite consultar manualmente aunque esté desactivada. Compara la última versión estable de cada componente con la instalada y muestra los ZIP disponibles. Los tags unificados siguen `v<versión>`; cada ZIP indica la versión propia del componente con el formato `<nombre>-<versión>-chrome.zip` y el nombre `jk-launcher` para el launcher. También se reconocen los tags históricos `<nombre>/v<versión>` y el nombre anterior `launcher` para su ZIP. Si falla la consulta, lo indica y la tienda conserva el enlace local como alternativa, que puede estar desactualizada. Las actualizaciones se instalan manualmente.

Cuando una entrada tenga funciones, **Funciones** abre un diálogo compartido desde Tienda o Mis extensiones. **Cómo instalar** abre la guía de instalación y actualización sin cambiar de pestaña. El README principal también describe en inglés las funciones de cada extensión y señala si aún está en desarrollo; se mantienen ambas descripciones actualizadas cuando cambie su comportamiento.

El permiso `downloads` es opcional y se puede activar o retirar desde **Ajustes → Permisos**. El diálogo explicativo solo se abre al pulsar el control de seguimiento, sin impedir el uso de la tienda ni de Extensiones si se rechaza. Cuando se concede, el launcher consulta el historial del navegador para reconocer descargas completadas de las URL exactas del catálogo o de la última versión publicada; el permiso da acceso al historial de descargas. La información del navegador sobre la existencia de un archivo puede quedar desactualizada. El popup consulta los datos mientras está abierto, sin scripts de contenido ni sondeo periódico.

Las API de extensiones disponibles no proporcionan al launcher cifras de CPU y memoria por extensión; no se muestran cifras estimadas.

## JK Markdown

JK Markdown previsualiza `.md` y `.markdown` locales desde su URL `file://`. Activa **Permitir acceso a URLs de archivos** una vez en el gestor del navegador; la página que abre la acción de JK Markdown incluye un acceso directo a ese ajuste. Abre el documento con **Abrir archivo** (`Ctrl+O` o `⌘O` en Mac), arrástralo a la página de JK Markdown o navega a su URL. El navegador abre el original y resuelve las imágenes y enlaces relativos desde su ubicación, sin pedir acceso a cada carpeta. La apertura admite `.md` en todas sus combinaciones de mayúsculas, y `.markdown`, `.Markdown` y `.MARKDOWN`.

La vista previa se inspira en los README de GitHub. Incluye tablas, listas de tareas, tachado, alertas, anclas, alias de emojis y etiquetas HTML como `<details>`, `<summary>` e `<img>`. El HTML pasa por una lista de elementos y atributos permitidos. El visor permite alternar con el código fuente y releer el archivo al pulsar **Actualizar**. El botón **Ajustes** de la barra superior abre un diálogo en la misma pestaña, tanto en el documento como en la pantalla de inicio. Reúne el tema (Sistema, Claro u Oscuro), la recarga automática, la posición de lectura y el idioma. Los cambios se guardan al elegirlos. La interfaz es bilingüe y sigue el ajuste de JK Launcher cuando está disponible. El gestor de extensiones ofrece los mismos controles.

El **Índice** muestra una lista navegable de los encabezados del documento, con sangría según su nivel y un resaltado que sigue la sección en lectura. En ventanas anchas aparece a la derecha de la vista previa y permanece a la vista al desplazarse. En ventanas estrechas aparece encima del documento. Se actualiza al cambiar el archivo y se oculta temporalmente en la vista de código fuente. Si no hay encabezados, lo indica.

Desde **Ajustes → Apariencia**, **Mostrar índice** y **Resaltado de sintaxis** se pueden desactivar de forma independiente. Ambos están activados por defecto y los cambios se aplican a los documentos abiertos. Al ocultar el índice, la vista previa queda centrada y limitada a 1080 px en ventanas anchas, y los enlaces a encabezados siguen funcionando. El resaltado da color tanto al código fuente Markdown como a los bloques de lenguajes compatibles en la vista previa. Para verificarlo, abre un documento con encabezados, HTML y un bloque de código con lenguaje reconocido, cambia ambos ajustes y comprueba la vista previa, el código fuente y la recarga automática.

**Recordar la posición de lectura** está activada por defecto y se puede desactivar en los ajustes de JK Markdown. El visor guarda localmente la posición vertical de la vista previa y del código fuente por separado para cada archivo. Al volver a abrirlo, la vista previa recupera su posición, salvo que la URL lleve a un encabezado o ancla existente. Al desactivar el ajuste, las posiciones dejan de guardarse y recuperarse entre aperturas; los datos ya guardados se conservan. Mientras el documento siga abierto, cada vista mantiene su propia posición al alternar entre ambas.

**Recarga automática** está activada por defecto y se puede desactivar en los ajustes de JK Markdown. Mientras la pestaña está visible, el visor comprueba el Markdown abierto aproximadamente una vez por segundo. Solo se vuelve a renderizar cuando cambia el texto, conservando el modo de vista o código fuente y la posición de desplazamiento hasta donde permite la nueva altura del documento. La comprobación se pausa al ocultar la pestaña y se reanuda al mostrarla. El service worker lee solamente la URL local de la pestaña desde la que se solicita la actualización, con los permisos de archivo ya concedidos.

El renderizado se hace en el equipo, sin enviar el texto. Las imágenes externas presentes en el documento se cargan desde sus URL en la vista previa. Las únicas dependencias van en el paquete: Marked 18.4.5 para GFM, DOMPurify 3.5.2 para filtrar HTML, Prism 1.30.0 con lenguajes seleccionados para resaltar código y un mapa de alias Unicode generado con gemoji 4.1.0. Sus licencias se incluyen en `vendor/`. No hay compilación, acceso a páginas web, inyección fuera de rutas Markdown locales ni sondeo con la pestaña oculta. El CSS del visor usa `light-dark()` (Chromium 123 o posterior).

Para verificar la extensión, abre el `README.md` del proyecto desde el navegador y arrástralo a la página de JK Markdown. Comprueba que aparecen el banner y los iconos en la vista previa, con la URL del original y sin seleccionar otra carpeta. Revisa las anclas con emojis, el bloque desplegable y las tablas. Repite con notas de publicación que tengan alias de emoji, una alerta y código con lenguaje declarado. Abre **Ajustes** desde la pantalla de inicio y desde un documento desplazado, cambia el tema y el idioma con y sin el launcher, y cierra el diálogo con `Esc`: el foco vuelve al botón y la lectura sigue en el mismo punto. Guarda un cambio con la pestaña visible y verifica que se mantiene el desplazamiento tanto en la vista previa como en el código fuente. Oculta la pestaña, guarda otro cambio y verifica que aparece al volver. Desplázate a posiciones distintas en cada vista de dos archivos, cierra sus pestañas y vuelve a abrirlos: cada vista debe recuperar su posición. Abre uno de los archivos con un fragmento de encabezado y comprueba que salta a él. Desactiva la recarga automática y comprueba que **Actualizar** sigue leyendo el archivo.

## JK YouTube

JK YouTube abre la pestaña **Vídeos** al entrar en la portada de un canal en `www.youtube.com`, `youtube.com` o `m.youtube.com`, tanto desde un enlace directo como al navegar dentro del sitio. Reconoce identificadores de canal `@`, `channel`, `user` y `c`. Solo redirige la URL base del canal o su pestaña `featured`, y conserva los parámetros y el fragmento de la URL. Permite volver manualmente a Inicio y respeta Atrás y Adelante.

La opción **Abrir los canales en Vídeos** está activada por defecto. Se guarda en `chrome.storage.local` y se puede cambiar desde la página de opciones sin recargar las pestañas abiertas. El script escucha eventos de YouTube y del navegador y utiliza `location.replace()` para no añadir la portada redirigida al historial. Los cambios de YouTube pueden requerir revisar sus eventos. No hay dependencias, sondeo, service worker ni acceso a otros sitios.

**Corregir controles multimedia** está activada por defecto y se guarda por separado en `chrome.storage.local`. El cambio se aplica al recargar las pestañas de YouTube. En la página de reproducción de escritorio, un script en el contexto de YouTube dirige Reproducir y Pausar al vídeo principal cuando puede verificar su identidad. También sincroniza el estado declarado y conserva o corrige los metadatos cuando dispone de información del reproductor. La carátula solo se usa si YouTube ya la proporciona y corresponde al vídeo. Las vistas previas, los demás controles y las páginas sin un reproductor principal verificado conservan su funcionamiento. El navegador decide qué pestaña recibe los comandos multimedia.

Para verificar el ZIP en el navegador:

- Abre directamente la URL base y `/featured` de canales con los formatos admitidos. Comprueba que se conservan los parámetros y el fragmento.
- Entra en un canal desde YouTube y cambia a otro. Vuelve a Inicio a mano y prueba Atrás y Adelante.
- Abre enlaces directos a Vídeos, Shorts, En directo y otras pestañas sin que se redirijan.
- Desactiva y activa la opción con pestañas de YouTube abiertas. Reinicia el navegador y verifica que se conserva la preferencia.
- Repite las comprobaciones en escritorio y en `m.youtube.com`.
- En Windows, prueba con el vídeo principal en pausa y en reproducción. Pasa por varias miniaturas, adelanta y retrocede en una vista previa, y usa los controles multimedia del navegador, Windows y un dispositivo externo. Comprueba el estado, el título, el autor y la carátula. Repite con las miniaturas en otra pestaña y con dos pestañas que reproducen vídeos.
- Cambia de vídeo sin recargar y prueba playlists, anuncios, directos, Shorts, minirreproductor y PiP. Desactiva y activa **Corregir controles multimedia**, recarga y comprueba que el ajuste de canales sigue funcionando de forma independiente.

## JK Volume

JK Volume ajusta de 0 % a 600 % el audio de la pestaña activa. Requiere las API disponibles en Chromium 116 o posterior; la compatibilidad varía según el navegador y debe verificarse. El popup muestra el nivel, permite volver al 100 % y lista las pestañas con audio o con un ajuste activo, incluidas las de otras ventanas. Al elegir otra pestaña se abre esa pestaña; para ajustarla se vuelve a abrir el popup allí.

El cambio se aplica al confirmar el deslizador. Al moverlo, el porcentaje y el deslizador cambian de color gradualmente por encima del 200 % según el nivel real: ámbar al 300 %, naranja al 450 % y rojo al 600 %. El nivel se mantiene al cerrar el popup, cambiar de pestaña, pausar o navegar en la pestaña capturada, mientras el navegador mantenga la captura. Al restablecer el 100 %, cerrar la pestaña o interrumpir la captura se libera su audio. Los ajustes de cada pestaña no se escriben en disco. El límite máximo sí se guarda en `chrome.storage.local` (600 % por defecto); al reducirlo también se recortan los niveles activos que lo superen.

La extensión usa `tabCapture` bajo una acción del usuario y un documento invisible con Web Audio para aplicar la ganancia localmente al flujo de audio de cada pestaña. El documento se cierra cuando termina el último ajuste. `tabs` permite mostrar los títulos de la lista y detectar el silencio del navegador. No hay acceso a sitios mediante permisos de host, scripts de contenido, grabación, envío de audio ni sondeo periódico. El navegador puede mostrar un indicador de captura y limitar la pantalla completa.

Para verificar el ZIP en el navegador:

- Con dos pestañas con audio, preferiblemente en ventanas distintas, ajusta una al 200 % y otra al 0 %. Cierra y reabre el popup; comprueba los niveles independientes, la lista y el salto de ventana.
- Pausa y reanuda, navega en la misma pestaña y comprueba el silencio del navegador mientras hay un ajuste activo.
- Reduce el límite con un nivel por encima de él. Comprueba el recorte y que el límite se conserva al reiniciar el navegador.
- En los temas claro y oscuro, arrastra el deslizador por encima del 200 % y comprueba que el color cambia durante el arrastre. Con el límite en 300 %, ese nivel debe seguir viéndose ámbar.
- Restablece con el botón y con el deslizador al 100 %. Comprueba que vuelve el audio normal, que desaparece el indicador de captura si se muestra y que se libera el documento al terminar la última captura. Repite cerrando una pestaña ajustada y cancelando la captura desde el navegador, si ofrece ese control.
- Comprueba el indicador, si se muestra, y la pantalla completa durante la captura. En una pestaña que el navegador no permita capturar, comprueba que aparece un mensaje y que otra pestaña sigue ajustándose normalmente.

## JK Translate

JK Translate traduce exclusivamente el texto escrito o pegado en su popup. El original y la traducción ocupan paneles amplios, uno debajo del otro. Los desplegables de origen y destino permiten buscar idiomas y marcar favoritos compartidos, que aparecen arriba cuando el proveedor los admite. En modo automático, Origen muestra el idioma detectado en la traducción más reciente y sigue en modo automático. También se pueden intercambiar los idiomas, copiar la traducción y limpiar los campos. El límite es de 5000 caracteres por petición. Las preferencias se guardan localmente. Solo se conserva el borrador actual con su resultado en `chrome.storage.session`, en memoria y compartido entre pestañas durante la sesión del navegador. Reabrir el popup no vuelve a enviar el texto al proveedor. Limpiar elimina también lo guardado, y no hay historial. La interfaz es bilingüe y sigue el idioma de JK Launcher cuando está disponible.

La insignia de la cabecera abre el selector de proveedor: azul suave para Google Translate, lila para DeepL (Experimental) y verde para DeepL API. El aviso del proveedor activo se muestra al pasar el cursor por el icono de información, enfocarlo con el teclado o pulsarlo. Al cambiar de proveedor se conserva el borrador y se espera a que el usuario lo edite o pulse Traducir antes de enviarlo al nuevo proveedor.

Google Translate es el proveedor predeterminado y no requiere cuenta, clave ni servicio propio. La extensión envía el texto directamente a `translate-pa.googleapis.com/v1/translateHtml` con una clave pública de respaldo; si Google la rechaza, obtiene la clave vigente del traductor web de Google en `translate.googleapis.com` y reintenta una vez. DeepL (Experimental) envía el texto directamente a `oneshot-free.www.deepl.com/v1/translate` sin clave ni cuenta. Ambos usan endpoints y credenciales de cliente no documentados que sus proveedores pueden limitar, cambiar o bloquear. La extensión trocea internamente las entradas largas en bloques de hasta 800 unidades UTF-16 para Google y 1500 unidades UTF-16 para DeepL (Experimental), y mantiene el límite de 5000 caracteres del campo contado por puntos de código. Muestra la atribución de Google Translate junto al resultado.

DeepL API se configura desde Ajustes con cualquier proveedor seleccionado. El usuario elige Free o Pro y valida su clave directamente contra el endpoint oficial seleccionado, para el que se solicita permiso opcional. La clave se guarda en `chrome.storage.local` después de validar el uso y obtener los idiomas disponibles; puede eliminarse desde Ajustes. Si se usaba el servicio local anterior, hay que introducir la clave una vez en la extensión. Con una clave guardada, los idiomas se consultan al abrir el popup con DeepL API seleccionado, al elegir ese proveedor o al abrir Ajustes si aún no se cargaron. Google Translate y DeepL (Experimental) no hacen peticiones al abrir el popup. Al escribir, pegar o cambiar los idiomas se espera 500 ms antes de traducir; Traducir permite enviar de inmediato o reintentar. El indicador de carga solo aparece si la petición tarda y se mantiene si una nueva edición reemplaza la traducción en curso. Solo se aplica el resultado más reciente. No se accede a las páginas visitadas, no se hace sondeo ni se reenvía el texto a otro proveedor cuando una petición falla.

Con DeepL API seleccionado y una clave guardada, el medidor junto al engranaje abre el uso del periodo. Ajustes → Cuenta de DeepL muestra la misma lectura. Los caracteres usados y el límite proceden de `/v2/usage`, que incluye el consumo fuera de JK Translate; si DeepL Pro indica que no hay límite configurado se muestran solo los caracteres usados. La validación de la clave guarda una primera lectura. Al abrir el detalle o Ajustes se reutiliza la lectura si tiene menos de un minuto. **Actualizar uso** permite consultar de inmediato en ambas vistas. Si falla, se conserva la última lectura con su fecha y un aviso. Cambiar o borrar la clave descarta la lectura anterior.

Para verificar la extensión, carga el paquete descomprimido sin configurar nada y comprueba que Google traduce por defecto, muestra la atribución junto al resultado y distingue entradas demasiado largas, peticiones rechazadas, límites temporales y errores de red. Cambia a DeepL (Experimental) y comprueba que traduce sin clave ni cabecera de autorización, conserva sus idiomas y muestra sus propios errores. Con cualquiera de estos proveedores activo, valida y guarda una clave desde Ajustes y luego selecciona DeepL API. Comprueba los endpoints Free y Pro con cuentas autorizadas, detección, intercambio, copia, ajustes en inglés y español, gestión de credenciales y errores de conexión, permisos y cuota, conservando las preferencias al volver a los otros proveedores. Verifica que el medidor y Ajustes muestran la misma lectura, que ambos permiten actualizarla y que conservan el último valor con su fecha si la consulta falla. Comprueba la entrada en el catálogo, el idioma compartido con el launcher y que el identificador se mantiene al cargar el paquete desde otra carpeta.
