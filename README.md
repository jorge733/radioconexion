# Radio Conexión

Sitio web de Radio Conexión: una comunidad privada de oyentes, más las páginas de Historia y Tiempo.

## Páginas

| Página | Para qué |
| --- | --- |
| `inicio.html` + `home.js` | Portada de bienvenida: sintonizador interactivo, reloj de Chile y contador de la comunidad. |
| `comunidad.html` + `comunidad.js` | Comunidad: solicitar ingreso con Google, episodios, miembros y perfil. Las secciones se eligen con un sintonizador. |
| `admin.html` + `admin.js` | Panel de administración: aprobar solicitudes y publicar episodios. |
| `historia.html` | Historia de la radio, carta del fundador y museo de logos. |
| `tiempo.html` + `weather.js` | Pronóstico de la Dirección Meteorológica de Chile. |
| `participa.html` + `participa.js` | Formulario público "Participa en la radio": cualquiera (sin cuenta) postula para salir en un episodio. |
| `revista.html` + `revista.js` + `revista-comunidad.js` | Revista diaria **Conexión Positiva**: 5 buenas noticias por día, en PDF, que se hojea como una revista de papel. Se puede compartir, y los miembros reaccionan y comentan cada edición. |
| `condiciones.html` | Condiciones de uso y política de privacidad (reemplaza al antiguo Google Doc). Actualízala si la comunidad empieza a guardar datos nuevos. |

Código compartido: `community-core.js` (Firebase), `firebase-config.js`, `site.css`, `site.js`. La portada usa `home.js` para el contador.

## Cómo funciona la comunidad

1. La persona entra con su cuenta de Google y envía su solicitud (nombre y una breve descripción).
2. Llega un correo de aviso a la administración (`api/solicitud.js`, vía Resend).
3. En `/admin` se aprueba o rechaza. Solo las cuentas `sabenedettoa@benedettowebs.cl` y `sabenedettoa@radioconexionweb.com` tienen acceso.
4. Al aprobar, el miembro recibe un correo de bienvenida (`api/aprobado.js`).
5. Los miembros aprobados escuchan y **buscan** episodios, marcan favoritos, **comentan** y **reaccionan** (❤️ 👏),
   envían **pedidos de canciones y saludos** (máximo 3 en espera), editan su perfil y ven a los demás miembros.
6. En el panel se revisan los pedidos y se marcan como "leído al aire"; el miembro lo ve en su pestaña Pedidos.
7. Al publicar un episodio, se puede avisar por correo a los miembros (`api/nuevo-episodio.js`). Cada miembro puede
   desactivar estos avisos en Mi perfil.
8. Los miembros pueden **reportar** comentarios ajenos; en el panel se borran o se mantienen.
9. El panel muestra **estadísticas** (favoritos, comentarios, miembros nuevos por mes) y actualiza `public/stats`,
   que la portada lee para mostrar el contador (solo aparece desde 5 miembros).

## Formulario "Participa en la radio"

1. La persona completa `/participa` (no necesita cuenta): cómo quiere participar, su idea, nombre, correo y,
   si quiere, teléfono, ciudad y enlaces. Debe aceptar que la contacten.
2. `api/participa.js` valida los datos, descarta robots (campo trampa oculto y un tiempo mínimo de llenado),
   guarda la postulación en Firestore, le envía a la persona un **correo de confirmación** y avisa a la administración
   (ese aviso se puede **responder directamente** para escribirle a la persona).
3. En `/admin`, sección **Quieren participar**, cada postulación se **acepta** o **no se acepta**. Se puede agregar un
   mensaje opcional, y `api/participa-respuesta.js` le avisa a la persona por correo con la respuesta.
   Si el correo falla, se puede reenviar desde el panel.

Los episodios son audios de Google Drive: en el panel se pega el enlace de "Compartir". El archivo debe estar
compartido como **"Cualquier persona con el enlace"** para que se pueda reproducir.

### Datos (Firestore)

- `members/{uid}`: `name`, `bio`, `photoURL`, `favorites`, `status` (`pending` | `approved` | `rejected`), `createdAt`.
- `members/{uid}/private/contact`: `email`, `episodeEmails`, `revistaEmails` (solo lo ven la persona y la administración).
- `episodes/{id}`: `title`, `description`, `date` (AAAA-MM-DD), `driveId`, `createdAt`, `notifiedAt`.
- `episodes/{id}/comments/{id}`: `uid`, `name`, `photoURL`, `text`, `createdAt`, `hearts`, `claps` (listas de uid).
- `requests/{id}`: `uid`, `name`, `type` (`cancion` | `saludo`), `text`, `to`, `status` (`nuevo` | `hecho`), `createdAt`.
  Los pedidos en espera usan las casillas `<uid>_1`, `<uid>_2` y `<uid>_3` (así las reglas limitan a 3); al leerse al
  aire, el panel los mueve a un documento nuevo con estado `hecho` y la casilla queda libre.
- `reports/{comentario}_{uid}`: `reporterUid`, `episodeId` (o `edicion` si es un comentario de la revista), `commentId`, `createdAt` (un reporte por persona).
- `revistaEdiciones/{fecha}`: `hearts`, `smiles`, `ideas`, `claps` (listas de uid; lectura pública, solo totales en pantalla).
- `revistaEdiciones/{fecha}/comentarios/{id}`: `uid`, `name`, `photoURL`, `text`, `createdAt`, `hearts`, `claps` (lectura pública; solo los miembros aprobados escriben).
- `participations/{id}`: `name`, `email`, `phone`, `place`, `type` (`historia` | `entrevista` | `talento` | `tema` |
  `seccion` | `otro`), `idea`, `format` (`distancia` | `estudio` | `cualquiera`), `links`, `consent`,
  `status` (`nuevo` | `aceptada` | `rechazada`), `createdAt`, `reviewedAt`, `notifiedAt`. Creación pública validada por las reglas; solo la administración lee.
- `revista/{fecha}`: `notifiedAt`, `sent` (correos enviados; -1 mientras se envía). Solo la administración.
- `public/stats`: `members`, `episodes` (lectura pública; lo escribe el panel).

Los permisos están en `firestore.rules`. **Hay que publicarlos** cada vez que cambien:

```
firebase deploy --only firestore:rules
```

Para cambiar la cuenta administradora, edita `firestore.rules` y `firebase-config.js` (y opcionalmente
`COMMUNITY_ADMIN_EMAIL` en Vercel).

## Configuración en Vercel

Ver `.env.example`: `DMC_API_USER`, `DMC_API_TOKEN` (tiempo) y `RESEND_API_KEY` (correos de solicitud, bienvenida, episodios nuevos y postulaciones para participar).

## Episodios grabados

Radio Conexión no transmite en vivo: todos los episodios son grabados y se publican desde el panel de administración.

## Revista Conexión Positiva

Cada edición tiene 5 buenas noticias y 8 páginas (portada, editorial, una noticia por página y contraportada).
La página `/revista` muestra la última edición como un libro: las hojas se pasan deslizando, arrastrando la esquina,
con los botones o con las flechas del teclado. También permite descargar el PDF y ver las ediciones anteriores
(`/revista?edicion=AAAA-MM-DD`).

Para publicar una edición nueva:

1. Copia `revista/ediciones/2026-12-17.json` con la fecha del día (por ejemplo `revista/ediciones/2026-12-18.json`)
   y cambia los textos: titular de portada, editorial y las 5 noticias (sección, ícono, título, bajada, párrafos, dato
   destacado, fuente y enlace). Íconos disponibles: `sol`, `casa`, `corazon`, `hoja`, `estrella`.
   Revisa siempre que cada dato coincida con la nota original. La editorial va firmada por Santiago Benedetto Abarca;
   para otra firma agrega `"firma": { "nombre": "...", "cargo": "..." }`.
2. Genera el PDF (necesita Playwright con Chromium):

   ```
   node scripts/revista/generar.js revista/ediciones/2026-12-18.json
   ```

   Crea `revista/pdf/<fecha>.pdf`, la imagen de portada `revista/portadas/<fecha>.jpg`, la imagen para compartir
   `revista/og/<fecha>.jpg` y actualiza
   `revista/ediciones/index.json`, que es lo que lee la página. Si un texto no cabe en su página, el script avisa
   cuál es para acortarlo. Con `--vista-previa carpeta/` guarda además cada página como imagen.
3. Sube los cambios: al publicarse en Vercel, `/revista` muestra la edición nueva.
4. Avisa a la comunidad: en `/admin`, sección **Revista Conexión Positiva**, pulsa **Avisar a la comunidad** junto a la
   edición. `api/nueva-revista.js` envía un correo con la portada, las 5 noticias y el enlace a cada miembro aprobado
   que no lo haya desactivado en Mi perfil. Cada edición se avisa una sola vez: el envío queda registrado en
   `revista/{fecha}` (Firestore) con la cantidad de correos enviados.

### Compartir, reacciones y comentarios

- **Compartir**: debajo de la revista hay enlaces para WhatsApp, Facebook, X, Telegram, LinkedIn y correo, un botón
  para copiar el enlace y, en teléfonos, el menú nativo para compartir. Cada opción comparte la edición que se está
  viendo con su propia dirección, `/revista/AAAA-MM-DD`. El botón **Compartir** de arriba abre ese menú en el teléfono o lleva a las
  opciones en el computador. Cada botón lleva el ícono y el color de su red; los logos son de
  [Simple Icons](https://simpleicons.org) (licencia CC0), pegados como SVG en `revista.html`.
- **Vista previa en redes (Open Graph)**: las redes no ejecutan JavaScript, así que `/revista/AAAA-MM-DD` la responde
  `api/revista-compartir.js` (ruta en `vercel.json`) con el titular, la fecha, las 5 noticias y la imagen de esa edición,
  y a las personas las lleva de inmediato a `/revista?edicion=AAAA-MM-DD`. La imagen (1200 × 630, portada + titular)
  está en `revista/og/<fecha>.jpg`; la crea `generar.js` y, para ediciones antiguas, `node scripts/revista/og.js`.
  `generar.js` también deja la imagen de la última edición en las etiquetas de `revista.html`, así que compartir
  `/revista` a secas muestra la portada del día. Para que Facebook o WhatsApp olviden una vista previa vieja, pega el
  enlace en el [depurador de Facebook](https://developers.facebook.com/tools/debug/) y pulsa "Volver a extraer".
- **Reacciones** (❤️ Me encantó, 😊 Me alegró el día, 💡 Me inspiró, 👏 Aplausos): cualquiera ve los totales; solo los
  miembros aprobados reaccionan. Se guardan en `revistaEdiciones/{fecha}` (`hearts`, `smiles`, `ideas`, `claps`:
  listas de uid). `revista-comunidad.js` carga Firebase aparte, sin frenar el dibujo de la revista.
- **Comentarios**: cualquiera los lee (con el nombre y la foto de quien comenta); solo los miembros aprobados comentan,
  reaccionan con ❤️/👏 y reportan. A los demás se les invita a entrar o unirse a la comunidad. Se guardan en `revistaEdiciones/{fecha}/comentarios/{id}` con `uid`, `name`, `photoURL`, `text`,
  `createdAt`, `hearts`, `claps`. Se pueden reportar: el reporte lleva `edicion` en vez de `episodeId` y aparece en
  `/admin`, sección de comentarios reportados, donde se borra o se mantiene.

Recuerda publicar las reglas (`firebase deploy --only firestore:rules`) para que funcionen.

Las librerías del efecto de hoja (StPageFlip) y del lector de PDF (pdf.js) están copiadas en `assets/vendor/`,
así la revista no depende de servicios externos.
