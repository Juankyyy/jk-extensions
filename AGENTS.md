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
- Usa `dev` para el trabajo diario del launcher, las extensiones y los cambios compartidos. Si una tarea depende de la anterior, continúa en `dev` para trabajar sobre los cambios ya integrados allí.
- Reserva `main` para cambios verificados. Integra desde `dev` cuando el conjunto esté listo, aunque todavía no toque publicar. Si `main` recibe un cambio directo, incorpóralo en `dev` antes de continuar allí.
- Abre una rama temporal desde `dev` solo para aislar un experimento o trabajar en paralelo. Integra en `dev` lo que vaya a conservarse y cierra la rama cuando deje de hacer falta. Usa *worktrees* si las tareas necesitan carpetas separadas.
- Sigue el flujo de publicación de `spec.md`: los tags identifican las versiones publicadas. No publiques sin autorización.
- **Commits y push.** No hagas commits sin autorización explícita del usuario. Si el usuario dice «haz commit», incluye solo los cambios de la tarea en la rama que corresponda. Si dice «haz commit y push», haz el commit en esa rama y súbelo a su rama remota correspondiente, sin pedir una segunda confirmación. Autorizar solo el commit no autoriza el push.

## Prioriza la ligereza

- Usa Manifest V3, HTML, CSS, JavaScript y APIs nativas del navegador como punto de partida. Evita frameworks, dependencias y pasos de compilación por defecto. Justifica cualquier excepción en la especificación de la extensión.
- Ejecuta código al ocurrir el evento que lo necesita o cuando el usuario use la función. Prefiere las APIs declarativas cuando resuelvan la tarea. Evita el sondeo periódico, la actividad en segundo plano en reposo y la inyección de código fuera de los sitios o páginas necesarios.
- Pide solo los permisos y accesos a sitios que requiera la función. Incluye en el paquete únicamente los archivos que necesite esa extensión.
- Antes de publicar, comprueba el tamaño del ZIP, en qué páginas se carga código y qué actividad queda en reposo. Si el cambio afecta al rendimiento, compara el antes y el después en el navegador utilizado para la verificación.
