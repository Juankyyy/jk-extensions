# jk-extensions
A collection of lightweight browser extensions for Chrome and Firefox.

## Organización

Cada extensión independiente vive en `extensions/<nombre>/`, con su propio
manifiesto y paquete. El launcher está en `launcher/` y no es necesario para
usar las demás extensiones.

La arquitectura, el flujo de publicación y el alcance actual están descritos
en [spec.md](spec.md). La primera extensión todavía está por definir.

## Probar el launcher

En Chrome, abre `chrome://extensions`, activa **Modo desarrollador** y
selecciona **Cargar descomprimida**. Elige la carpeta `launcher/` y abre su
popup desde la barra de extensiones. Su catálogo está vacío inicialmente.

El launcher no instala extensiones automáticamente. Cuando el catálogo incluya
extensiones, podrás consultar las instrucciones de instalación en el propio
popup y conceder opcionalmente el permiso de gestión.
