# Especificación de `jk-extensions`

## Objetivo

Crear extensiones ligeras que resuelvan tareas concretas de la navegación diaria. La primera plataforma es Chromium con Manifest V3; la compatibilidad con cada navegador debe verificarse por separado. Firefox queda como objetivo posterior: cuando se incorpore, se reutilizará el código común y se separarán las diferencias de manifiesto o de API donde sea necesario.

## Idioma

`AGENTS.md` y `spec.md` se redactan en español. El resto de la documentación, el código, los mensajes internos y el contenido relacionado con Git se escriben en inglés. La interfaz del launcher y de las extensiones está en inglés por defecto y se puede cambiar a español. Las descripciones de los manifiestos que muestra el navegador siguen en inglés. En la interfaz se habla del navegador sin usar nombres de producto cuando no sean imprescindibles.

El ajuste **Settings → Language** de JK Launcher se aplica a sus módulos y a las interfaces que ya estén abiertas. Se guarda en `chrome.storage.local`; el valor predeterminado es inglés. Las extensiones distribuidas anteriormente por separado conservan su preferencia local y siguen pudiendo consultar la del launcher mediante el protocolo existente.

## Extensiones y ajustes

- Cada módulo vive en `extensions/<nombre>/` y tiene su propio `manifest.json` como fuente de su versión y de la configuración que se usa al empaquetarlo. Su carpeta sigue siendo cargable de forma independiente para desarrollo.
- Cada extensión ofrece los ajustes útiles para su función en su propia página de opciones. Las preferencias se guardan localmente y los valores predeterminados permiten usarla sin configurarla primero.
- Antes de implementar una extensión, define qué problema resuelve, dónde debe funcionar, cómo se activa y cómo comprobar que cumple su objetivo.

## Arquitectura y organización

JK Launcher es el único paquete que se distribuye en las versiones todo en uno:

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
├── scripts/
│   └── stage-launcher.cjs
└── extensions/
    └── <nombre>/
        ├── manifest.json
        └── options/
            ├── options.html
            ├── options.css
            └── options.js
```

El comando `node scripts/stage-launcher.cjs <directorio-nuevo>` copia los archivos en `jk-launcher/`, la carpeta que se carga en el navegador. Genera `bundled-modules.js` con el catálogo, las versiones, los accesos y los scripts de cada módulo. El paquete lleva un único manifiesto, la licencia y los archivos de los módulos. No incluye los manifiestos individuales, la documentación de desarrollo ni las pruebas.

Se emplean Manifest V3, HTML, CSS y JavaScript nativos. La preparación del ZIP copia los archivos sin compilarlos ni instalar dependencias. Los ajustes de cada módulo se guardan localmente dentro del launcher.

## Distribución y versiones

El trabajo diario se hace en `dev`, donde se prueban juntos el launcher y las extensiones. `main` reúne los cambios verificados y puede avanzar entre publicaciones. Los tags de release identifican los commits publicados.

Cada publicación todo en uno contiene un ZIP que incluye todos los módulos y un archivo `jk-launcher-versions.json` con la versión del launcher y de cada módulo. Se adjuntan juntos a una release de GitHub con un tag del proyecto en formato `v<versión>`. Para el ZIP de Chromium, usa `jk-launcher-<versión-del-launcher>-chrome.zip`. Conserva las descargas históricas.

El launcher y los módulos mantienen sus versiones en sus respectivos `manifest.json`. Si cambia un módulo, incrementa la versión del módulo y del launcher para distribuir el ZIP nuevo. Los módulos que no cambian conservan su versión.

1. Verifica en `dev` los cambios que se van a integrar y pásalos a `main` cuando estén listos. Esta integración puede hacerse antes de decidir cuándo publicar.
2. Elige el commit de `main` que se va a etiquetar y ejecuta `node scripts/stage-launcher.cjs <directorio-nuevo>` desde ese commit. Comprime el contenido de la carpeta `jk-launcher/` de modo que `manifest.json` y `LICENSE` queden en la raíz del ZIP.
3. Descomprime el ZIP y carga esa carpeta en el navegador que se vaya a verificar. Comprueba la activación, los accesos, los permisos y la desactivación de cada módulo, incluida la liberación del audio. Aplica las verificaciones de ligereza de `AGENTS.md`.
4. Etiqueta el commit del que salió el ZIP y publica la release con el ZIP y el `jk-launcher-versions.json` generado en el mismo paso. Comprueba ambos enlaces directos y busca actualizaciones desde el launcher.

En las primeras versiones, la instalación es manual: descarga y descomprime el ZIP, activa **Modo desarrollador** en el gestor de extensiones del navegador y elige **Cargar descomprimida** para seleccionar la carpeta con `manifest.json`. Para actualizar, reemplaza los archivos de esa carpeta con los de la nueva versión y pulsa **Recargar** en el gestor de extensiones. Los nombres de las opciones pueden variar entre navegadores.

### Notas y descargas de la release

Las notas se escriben en inglés y se inspiran en la [release v0.5.1 de Auto Queue](https://github.com/Juankyyy/auto-queue/releases/tag/v0.5.1). Empiezan con un resumen breve y tienen una sección por cada componente que se publica o actualiza, con su nombre y versión. Dentro de cada sección, usa encabezados como **✨ What's New**, **🛠️ Fixes** o **🪶 Lightweight** según corresponda. Las instrucciones de **🚀 Installation** pueden compartirse si son las mismas para todos los paquetes. Las cifras de tamaño o rendimiento deben estar medidas. Escribe cada párrafo y cada elemento de lista en una sola línea Markdown, sin saltos manuales dentro del texto, para que GitHub lo ajuste al ancho disponible. Conserva la alineación normal de GitHub, sin centrar ni justificar el contenido.

A la izquierda del nombre de cada componente, muestra su icono oficial de 32 × 32 px a 20 × 20 px. Enlaza el PNG del tag de la release para que el icono se conserve en publicaciones anteriores.

La sección **📦 Downloads** enlaza directamente al ZIP de JK Launcher y muestra su tamaño real. La descripción indica que incluye todos los módulos; el archivo de versiones va adjunto para que el launcher pueda consultar las actualizaciones.

## JK Launcher todo en uno

JK Launcher incluye Markdown, Translate, Volume y YouTube. **Inicio** es la pantalla inicial: muestra el total de módulos, cuántos están activos y cuántos están desactivados. En **Extensiones** se muestran las activas arriba y las desactivadas abajo, en orden alfabético dentro de cada grupo. Cada tarjeta incluye su interruptor, un engranaje para abrir sus ajustes sin activarla, su versión y un botón **Funciones** que abre un diálogo. **Ajustes** reúne el idioma, los permisos y las actualizaciones del launcher.

Debajo del resumen de **Inicio**, **Accesos directos** muestra los iconos visibles de los módulos activos, con Translate primero por defecto. Cada icono muestra el nombre de la extensión al pasar el puntero o enfocarlo con el teclado. **Editar** permite reordenar los accesos al arrastrar sus tarjetas o al usar las flechas arriba y abajo con el asa enfocada. El icono del ojo oculta o vuelve a mostrar el acceso sin cambiar el estado del módulo. Los accesos ocultos conservan su sitio y aparecen atenuados con el ojo tachado en el editor. El orden y la visibilidad se guardan localmente al cambiarlos, incluso si se desactiva y vuelve a activar un módulo. En Translate y Volume, el icono de la cabecera lleva una flecha pequeña y permite volver a la pestaña de origen. Los dos ajustes de YouTube se muestran en el mismo diálogo al pulsar el acceso de Inicio o su engranaje en Extensiones.

**Ajustes → Apariencia → Invertir el diseño del popup** está desmarcada por defecto. Al marcarla, el contenido queda encima de las pestañas y la cabecera pasa al pie. En **Inicio**, los accesos quedan arriba, de derecha a izquierda, seguidos del resumen. El primer acceso guardado queda a la derecha y se enfoca primero al recorrer los accesos con el teclado. El ajuste se aplica al guardar y se conserva al volver a abrir el popup.

Los módulos empiezan desactivados en instalaciones nuevas. La selección se conserva al actualizar. Al desactivar un módulo se conservan sus preferencias y se detiene su actividad: se cierran las capturas de Volume, las vistas de archivos Markdown vuelven al original y YouTube restaura los controles multimedia de la página. Al activar YouTube o Markdown, recarga las pestañas que ya estuvieran abiertas para aplicar el cambio allí. Los scripts de ambos módulos se registran dinámicamente solo cuando están activos.

Translate solicita acceso a los servicios de traducción, Volume al detalle de las pestañas y YouTube a sus sitios al activar cada módulo. El acceso a URLs de archivos para Markdown se habilita en el gestor del navegador. El launcher conserva su ID `djcfkocpgemefcpggkbdpdclbegblcme`; una actualización conserva el idioma y la preferencia de comprobación existentes. Los ajustes de extensiones instaladas por separado permanecen en sus instalaciones. Desactiva esas copias antes de activar los mismos módulos en el launcher.

Al abrir el popup, el launcher consulta las releases públicas de GitHub. Se puede desactivar esta consulta en Ajustes y usar **Comprobar actualizaciones** manualmente o pulsar el icono de comprobación junto a la versión de un módulo. Ambos controles comparten la misma consulta al ZIP estable de JK Launcher y las versiones incluidas según el archivo `jk-launcher-versions.json` de esa release. El resultado aparece debajo de la versión de cada módulo. Si hay una actualización, tanto Ajustes como las tarjetas de los módulos que cambian enlazan al mismo ZIP del launcher. La instalación de la actualización es manual.

Para verificar el paquete, activa cada módulo, cierra y abre el popup, y comprueba el orden, los accesos y el idioma. Verifica Volume desde el launcher sobre una pestaña con audio, cierra el popup y desactiva el módulo para confirmar que se libera la captura. Comprueba que Markdown vuelve al archivo original y que YouTube deja de aplicar sus cambios en pestañas abiertas. Para probar actualizaciones, usa una release estable con el ZIP y su archivo de versiones y comprueba que coinciden el enlace y las versiones mostradas; repite sin conexión, con una comprobación manual y desde una instalación actualizada.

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
