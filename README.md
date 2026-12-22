> ✦ Creado por Muse · agente personal de ENGEL
> Fecha de creación: 2026-12-22
> Web publicada: https://miarbol.pages.dev
> Si ves este bloque, lo hice yo. — Muse ✦

# 🎄 Mi Árbol de Navidad

Árbol de Navidad virtual en 3D donde cada persona crea su árbol, deja
regalos-carta bajo él para sus seres queridos y envía a cada uno su enlace
secreto por WhatsApp. Gratis, sin cuentas, ligero y pensado para móvil.

> **Un mensaje puede cambiarlo todo.**
> Abraza con palabras a los tuyos, a quienes estuvieron ahí y a los que hoy
> están lejos.

## 🎄 ALFA v0.1.0 — 22/12/2026

Primer alfa declarado por ENGEL tras construir e iterar la app en un día
(tag `v0.1.0-alpha`). Incluye:

- Árbol 3D giratorio (three.js) con cajitas y etiquetas de nombres;
  landing genérica emotiva con regalos de ejemplo tocables.
- Crear árbol sin cuentas (llave secreta de dueño), crear/editar/eliminar
  regalos-carta con foto, 20 objetos 3D simbólicos y pergamino cursiva.
- Enlace único por regalo: buscar tu nombre, solo tu caja se abre, y
  solo desde el 25 de diciembre (validado en servidor); registro de
  apertura 👀/⏳ para el dueño.
- 8 estilos de árbol gratis, fondos (casa, montaña, Belén, foto propia),
  cuadro del dueño, colores de luces, música «Felices Faltan».
- Compartir: foto real del árbol, vídeo de 2 vueltas (~20 s) con música,
  nombres ocultables selectivamente y visibilidad por destinatario.
- Navbar del dueño con Inicio, Regalos, Diseño, + central, Compartir,
  Llave e Info con sugerencias; dashboard `/admin` protegido.
- Cloudflare Pages + KV, pruebas solo en local, modo rápido de iteración.

## URLs importantes

| Qué | URL |
|---|---|
| 🌐 Web pública | https://miarbol.pages.dev |
| 🔐 Administración (solo ENGEL, con clave) | https://miarbol.pages.dev/admin |
| 📦 Repositorio | https://github.com/pipexclaw-dev/arbol-de-engel |
| ↪️ Dominio viejo (redirige al nuevo conservando parámetros) | https://arbol-muse-engel.pages.dev |
| 🎁 Regalo de ejemplo | https://miarbol.pages.dev/?regalo=ejemplo |

Enlaces que genera la app:

- **Enlace de dueño (tu llave):** `?arbol=<id>&llave=<secreto>` — crear,
  editar y eliminar regalos, diseño, fondos y compartir. Guárdalo bien:
  sin cuentas, quien tiene la llave es el dueño.
- **Enlace público del árbol:** `?arbol=<id>` — se ve el árbol y los
  nombres de las cajitas; ninguna carta se abre desde ahí.
- **Enlace de cada regalo:** `?regalo=<token>` — solo para esa persona.
  Llega al árbol, busca su nombre y solo su caja (con halo dorado) se
  abre al tocarla.

## Cómo funciona

- **Home:** árbol genérico de muestra girando (etiquetas Papá, Mamá,
  Hermana, Hermano, Tía, Abuela; tocar una cajita abre su regalo de
  ejemplo), titular emotivo, tu nombre y botón «Crear mi árbol». Nada más.
- **Árbol 3D real (three.js):** se gira con el dedo o el ratón para buscar
  tu nombre en las cajitas 3D con etiqueta. En PC el árbol es protagonista
  a pantalla completa; en móvil, navbar inferior del dueño (Inicio,
  Regalos, Diseño, **+** crear en el centro, Compartir, Llave, Info),
  una hoja abierta a la vez.
- **Crear un regalo:** página exclusiva (solo Cancelar con confirmación
  propia o Crear/Guardar validando obligatorios). Carta guiada con tres
  preguntas (qué agradeces de este año, una anécdota, qué esperas compartir
  el próximo año), foto opcional reducida en el móvil y objeto simbólico 3D
  de una galería de 20 objetos de la vida (taza, llave, brújula, faro,
  semilla, ancla, globo, paraguas, corazón, estrella, casa, libro, guitarra,
  bici, sol, luna, puente, escudo, vela, cohete), cada uno con su metáfora,
  girando en la carta. Al guardar aterrizas en tu árbol con la cajita de
  frente y el bloque de compartir ese regalo.
- **La carta:** pergamino con cursiva; orden mensaje → «Nuestro símbolo» →
  objeto 3D → su metáfora → foto. El dueño puede abrir sus regalos y
  editarlos desde la carta.
- **Apertura solo desde el 25 de diciembre** (hora de España, validado
  en servidor): antes, al tocar su caja sale «🎅🏼 Espera un poquito…
  ¡ya casi es 25 de diciembre!» y el contenido de la carta ni siquiera
  sale del servidor, así que cambiar la fecha del móvil no lo salta.
  Ese intento **no cuenta como visto**. Regalo creado el 25–31 dic (o
  fuera de temporada) se abre al momento; los de ejemplo, siempre. El
  dueño ve 🔒 SE ABRE EL 25 DIC en su lista y puede ver/editar antes.
- **Registro de apertura:** cuando el destinatario toca su caja y su
  carta se abre (el 25 en adelante), queda registrada la primera
  apertura con fecha/hora.
  El dueño ve 👀 (abierto, con fecha en la lista Regalos) o ⏳ (sin
  abrir) en la esquina de cada etiqueta y en la lista; el admin también
  lo muestra. Solo cuenta abrir su carta con su enlace: ver el árbol,
  tocar cajas ajenas o que el dueño abra sus regalos no marca nada.
  Cuota: **1 escritura solo la primera vez**; reaperturas no escriben.
- **Mensaje al compartir un regalo** (WhatsApp / compartir / copiar):

  ```
  🎄⭐ *Hola <nombre>* ⭐🎄

  En estas fechas quería tener un detalle contigo. Te he dejado un regalo
  en mi árbol para mis seres queridos ✨🎁

  💝 Descúbrelo aquí:
  <enlace del regalo>
  ```

- **Diseño:** color de lucecitas en círculos de colores; slider horizontal
  de 8 estilos (Clásico dorado, Neón, Cristal de hielo, Dorado de lujo,
  Bosque nórdico, Pastel, Arcilla suave y Retro píxel), **todos gratis
  para todos** (decisión de ENGEL 22/12: sin precios, sin premium y sin
  pago simulado). Deslizar previsualiza en vivo sobre tu árbol y
  «✓ Me lo quedo» guarda; salir de Diseño sin confirmar restaura tu
  diseño real: la previsualización jamás se guarda (y deslizar no gasta
  cuota). Entrar en Diseño no hace zoom: la vista se queda tal cual.
- **Fondos:** minimalista, rincón de casa, montaña nevada, desierto de
  Belén o **Subir foto** (propia, cambiable cuando quieras), con flechas
  ‹ › y vista previa ✓/↩. Cuadro opcional con foto del dueño en el fondo.
- **Privacidad y visibilidad:** al crear/editar un regalo eliges qué nombres
  NO puede ver esa persona en tu árbol; esos le salen «Para ti» y nunca
  recibe esos nombres. Su propio nombre siempre lo verá; por defecto ve
  todos. Los regalos antiguos con nombre oculto global lo conservan.
- **Foto y vídeo para estados:** modo cámara sobre tu árbol 3D real (giras
  arrastrando, queda quieto donde lo dejas, zoom), foto vertical 1080×1920
  con la URL arriba sin tapar regalos y zona inferior limpia para el pie
  del estado, o vídeo de 2 vueltas suaves en ~20 s (MP4 H.264/AAC si el
  navegador puede; la duración real se reescribe en la cabecera, porque
  Android la dejaba en ~3 s y WhatsApp recortaba a eso). Puedes ocultar nombres
  concretos, uno a uno, solo en la captura. En móvil se comparte con el
  menú del sistema; en PC se guarda como archivo. Ojo: en tu vista «Mi
  estado» el enlace del pie no se toca porque eres el dueño; a quien vea
  tu estado sí le funciona.
- **Música:** «Felices Faltan», canción aportada por ENGEL (`musica.mp3`,
  comprimida, solo se descarga al activarla). Botón 🎵 en la web, sin
  autoplay (arranca al primer toque o con su botón, elección recordada) y
  también de fondo en el vídeo, con fundidos.

## Administración

https://miarbol.pages.dev/admin — dashboard solo para ENGEL, protegido en
el servidor con la clave secreta `ADMIN_KEY` (variable secreta de
Cloudflare Pages; **nunca** está en este repo). Sin clave o con clave mala
la API responde 401 y no sale ningún dato.

- Contadores: árboles, regalos y regalos con foto.
- Lista de árboles con buscador (por dueño o por persona), detalle de cada
  regalo (objeto, foto, nombre oculto, cuántos nombres no ve) y su carta.
- Eliminar árbol (con todos sus regalos) o regalo suelto, con confirmación
  propia con el diseño de la web.
- La clave se guarda solo en la pestaña (sessionStorage) y viaja en la
  cabecera `x-admin-key`; la comprobación es en el servidor
  (`functions/api/[[path]].js`, ruta `/api/admin`), no ocultar en frontend.

## Base de datos: Cloudflare KV

**No hay Supabase ni SQL.** Todo se guarda en **Cloudflare KV**, el almacén
clave-valor de Cloudflare, en el mismo sitio que la web (binding `KV` en
`wrangler.toml`, namespace `arbol-muse-engel-estado`).

Qué guarda exactamente, como JSON:

- `tree:<id>` → el árbol entero: nombre, color, estilo, fondo, foto de
  fondo y cuadro del dueño (reducidas en el móvil, en base64 dentro del
  JSON) y la lista de sus regalos (máx. 30).
- El token de cada regalo lleva el árbol dentro (`<treeId>.<secreto>`):
  crear un regalo cuesta **1 escritura** y abrirlo **1 lectura**. Los
  tokens antiguos sin punto se resuelven por su puntero `gift:<token>`.

Por qué KV y no Supabase: Supabase gratis **pausa el proyecto tras una
semana sin actividad** (fatal para una app estacional: en noviembre estaría
dormida) y el plan Pro cuesta 25 $/mes.

### Cuota gratis y cuánto consume cada cosa

Plan gratis de Cloudflare (verificado 22/12/2026 en su documentación):
**100.000 lecturas KV/día, 1.000 escrituras/día, 1.000 borrados/día,
1 GB** y 100.000 peticiones de función/día. Reinicia a las 00:00 UTC
(01:00 en Bilbao). No es «1.000 solicitudes»: navegar no gasta casi nada.

| Acción | Lecturas KV | Escrituras KV |
|---|---|---|
| Entrar al home / landing | 0 | 0 |
| Navegar por el navbar, girar, previsualizar diseños | 0 | 0 |
| Crear tu árbol | 0 | 1 |
| Abrir tu árbol (dueño o público) | 1 | 0 |
| Crear un regalo | 1 | 1 |
| Editar un regalo / guardar diseño, color o fondo | 1 | 1 |
| Borrar un regalo | 1 | 1 (+1 borrado) |
| Abrir un enlace de regalo (buscar tu caja) | 1 | 0 |
| Primera apertura de la carta (registro 👀) | 1 | 1, solo esa vez |
| Foto / vídeo para compartir | 0 | 0 |

Un usuario típico con 10 regalos: **11 escrituras** al crearlos (1 árbol +
10 regalos), +1 por cada regalo que se abra por primera vez y unas 30 lecturas contando a los 10 destinatarios. El
límite que manda es el de escrituras: 1.000/día ≈ **90 usuarios así
cada día** (o 1.000 árboles, o 1.000 regalos sueltos). Las lecturas dan
para ~50.000 aperturas de regalo al día. El crecimiento exponencial
solo duele si decenas de usuarios nuevos crean su árbol el mismo día.

Al llegar al 100% en gratis **no hay cobro**: las escrituras fallan
hasta el reinicio de las 01:00 (crear/editar esperaría; leer y abrir
regalos sigue funcionando). Cloudflare avisa por email al 50% y el
dashboard `/admin` muestra las escrituras estimadas de hoy con alerta
verde/ámbar (≥500)/rojo (≥800).

Escalar, en orden: **Workers Paid 5 $/mes** (1 millón de escrituras y
10 millones de lecturas KV al mes: ~90.000 usuarios con 10 regalos)
o migrar a **D1** de Cloudflare (gratis: 100.000 filas escritas y
5 millones leídas al día), antes que Supabase.

Aviso aprendido el 2026-12-22: probar contra producción disparó el email
de Cloudflare «KV daily operation limit 50% reached» (525/1.000 escrituras
del día, casi todas de nuestros e2e). Sin riesgo de cobro: al 100% las
escrituras esperan al reinicio diario (01:00 hora de Bilbao), no facturan.
Ese día se limpió todo a cero con OK de ENGEL (copia previa guardada fuera
del repo) y las pruebas pasaron a ser solo locales.

## Técnica y despliegue

- Una sola página (`index.html`) + `admin.html`, three.js vendorizado en
  `vendor/three.module.min.js` (MIT, ver `vendor/THREE-LICENSE.txt`) y
  fuentes en `vendor/fonts/` (OFL). Sin CDN: todo se sirve desde el propio
  dominio.
- API en Cloudflare Pages Functions (`functions/api/[[path]].js`) con
  estado en KV. Sin cuentas: el dueño se identifica con su enlace secreto.
- Hosting: Cloudflare Pages, proyecto `miarbol`, conectado a la rama
  `main` de este repo: **push a `main` despliega**. El proyecto viejo
  `arbol-muse-engel` sigue vivo y redirige a miarbol.pages.dev conservando
  ruta y parámetros, para no romper enlaces ya compartidos.
- Secretos (fuera del repo, en Cloudflare Pages): `ADMIN_KEY`. El binding
  `KV` apunta al namespace de arriba.
- Límites antiabuso: máximo 30 regalos por árbol, foto reducida en el
  cliente (~1200 px, objetivo <300 KB, tope servidor ~450 KB en base64) y
  textos con límite. Sin `noindex`: bloqueaba la imagen previa (Open
  Graph) al compartir el enlace; los enlaces de regalo siguen siendo
  secretos e inseguibles.

## Pruebas: nunca contra producción

```bash
node tests/e2e-local.mjs
```

El e2e corre **en local**: sirve la página y `admin.html`, ejecuta la API
real con un KV en memoria y clave admin de prueba, en Chromium móvil y
escritorio. Rechaza `BASE_URL` a propósito. Producción solo se comprueba
con GET de lectura (landing, ejemplo, `/admin` sin clave = 401).

**Modo rápido (aprobado por ENGEL el 2026-12-22):** los cambios
pequeños se verifican solo con pruebas del área tocada + humo general
(crear árbol/regalo, navegación, admin), no con la batería completa.
La batería completa (`tests/e2e-local.mjs`, 160+ comprobaciones) queda
para cambios grandes o la pasada de fin de día.

## Copia de seguridad

Antes de cualquier limpieza: exportar todas las claves KV del namespace a
un JSON guardado fuera del repo (así se hizo el 2026-12-22:
`arbol-backup-2026-12-22.json`, 139 claves). Borrar desde el dashboard
admin es definitivo; no hay papelera.

## Clasificación

Proyecto del pilar **Actitud** de ENGEL (relaciones, gratitud, ser mejor
persona), con toque de **Tiempo** (disfrutar la existencia con los suyos).
Sin intención de ingresos de momento; todos los diseños son gratis.
Si algún día genera ingresos, se reclasifica.


## Compartir, Info y sugerencias (2026-12-22 noche)

- Home genérico con icono pequeño de compartir: en móvil abre el menú
  del sistema; en PC copia el enlace con aviso «Enlace copiado».
- Navbar con botón **Info**: qué es el proyecto, cómo funciona en 3
  pasos, gratis y privacidad en una línea, y formulario para enviar
  sugerencias o saludos al equipo creador (nombre opcional, sin correo
  obligatorio). Se guardan en KV (`sugg:<id>`, 1 escritura por envío,
  honeypot anti-spam y límite de 1.000 caracteres) y ENGEL las ve y
  puede eliminarlas en `/admin`, sección «💌 Sugerencias y saludos».
- Compartir un regalo siempre muestra el cuadro con el enlace completo
  y botón «Copiar enlace» (ventana de regalo creado, lista Regalos y
  carta del dueño), pensado para PC, donde no hay menú de compartir.
