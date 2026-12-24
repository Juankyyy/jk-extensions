# JK YouTube

## Objetivo y alcance

`JK YouTube` reúne mejoras independientes para YouTube en una extensión
ligera para Chrome, basada en Manifest V3. La primera mejora abre la pestaña
Vídeos al entrar en la portada de un canal.

Funciona en `www.youtube.com`, `youtube.com` y `m.youtube.com`, tanto al
abrir una página como en la navegación interna. Reconoce canales con
identificadores `@`, `channel`, `user` y `c`. Solo redirige la URL base del
canal o su pestaña `featured`; respeta las demás pestañas, los parámetros y
el fragmento de la URL. Tras entrar en un canal, permite volver manualmente
a su portada y respeta la navegación mediante Atrás y Adelante.

## Activación y diseño

La opción «Abrir los canales en Vídeos» está activada por defecto y se
guarda en `chrome.storage.local`. Una página de opciones permite cambiarla
sin recargar las pestañas abiertas. No se requieren dependencias, sondeo,
service worker ni acceso a sitios distintos de YouTube.

El script de contenido escucha los eventos de navegación de YouTube y del
navegador. `location.replace()` evita añadir la portada redirigida al
historial. Los cambios de YouTube pueden requerir revisar sus eventos.

## Comprobaciones

- Abrir directamente un canal por su URL base y por `/featured`.
- Entrar en canales desde YouTube y pasar de un canal a otro.
- Volver manualmente a Inicio y comprobar Atrás y Adelante.
- Abrir enlaces directos a Vídeos, Shorts, En directo y otras pestañas.
- Verificar los identificadores de canal admitidos y los parámetros de URL.
- Desactivar y activar la opción con pestañas de YouTube abiertas y tras
  reiniciar Chrome.
- Repetir en escritorio y en `m.youtube.com`, con la extensión cargada
  descomprimida desde `extensions/youtube-tweaks`.

La extensión se distribuye de forma independiente; no se publica ni se
integra en `main` hasta completar las comprobaciones y el flujo de
publicación del proyecto.
