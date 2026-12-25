# Instrucciones para trabajar en `jk-extensions`

Consulta [`spec.md`](spec.md) para conocer el alcance del proyecto y las decisiones vigentes.

## Idioma

- Escribe `AGENTS.md` y `spec.md` en español.
- Usa inglés para el resto de la documentación, el código, los comentarios, los mensajes internos, los commits, las notas de publicación y el resto del contenido relacionado con Git.
- Mantén las conversaciones con el usuario en español.
- Mantén la interfaz del launcher y de las extensiones disponible en inglés (predeterminado) y en español, incluidos los mensajes visibles y las etiquetas de accesibilidad. Las descripciones de los manifiestos que muestra el navegador se escriben en inglés.
- En la interfaz y en las conversaciones, utiliza «el navegador» en lugar de nombres de navegadores cuando no sean imprescindibles. En la documentación técnica, utiliza «Chromium» cuando corresponda, sin afirmar compatibilidad no verificada.

## Gestiona la rama de trabajo

- Antes de editar, comprueba la rama actual y si hay cambios locales. Selecciona, crea o cambia a la rama que corresponda por tu cuenta. Conserva los cambios existentes y evita trasladarlos a otra rama por accidente. Si no puedes seguir sin interferir con ellos, consulta al usuario.
- Usa `main` para documentación común y ajustes pequeños que puedas dejar verificados en la misma sesión. Mantén `main` en condiciones de publicar.
- Para una extensión nueva o un trabajo que vaya a quedar en curso, reutiliza `ext/<nombre>` si ya existe; si no, créala desde `main`. Mantén una rama temporal por extensión en desarrollo. Si hace falta tener dos ramas abiertas en carpetas distintas, puedes usar *worktrees*.
- Cuando la extensión esté verificada, intégrala en `main`. La versión queda identificada por su tag; la rama de trabajo puede cerrarse cuando ya no se necesite. Sigue el flujo de publicación de `spec.md` y no publiques sin autorización.
- **Commits y push.** No hagas commits sin autorización explícita del usuario. Si el usuario dice «haz commit», incluye solo los cambios de la tarea en la rama que corresponda. Si dice «haz commit y push», haz el commit en esa rama y súbelo a su rama remota correspondiente, sin pedir una segunda confirmación. Autorizar solo el commit no autoriza el push.

## Prioriza la ligereza

- Usa Manifest V3, HTML, CSS, JavaScript y APIs nativas del navegador como punto de partida. Evita frameworks, dependencias y pasos de compilación por defecto. Justifica cualquier excepción en la especificación de la extensión.
- Ejecuta código al ocurrir el evento que lo necesita o cuando el usuario use la función. Prefiere las APIs declarativas cuando resuelvan la tarea. Evita el sondeo periódico, la actividad en segundo plano en reposo y la inyección de código fuera de los sitios o páginas necesarios.
- Pide solo los permisos y accesos a sitios que requiera la función. Incluye en el paquete únicamente los archivos que necesite esa extensión.
- Antes de publicar, comprueba el tamaño del ZIP, en qué páginas se carga código y qué actividad queda en reposo. Si el cambio afecta al rendimiento, compara el antes y el después en el navegador utilizado para la verificación.
