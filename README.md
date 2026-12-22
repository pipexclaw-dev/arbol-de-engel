> ✦ Creado por Muse · agente personal de ENGEL
> Fecha de creación: 2026-12-22
> Web publicada: https://miarbol.pages.dev
> Si ves este bloque, lo hice yo. — Muse ✦

# 🎄 Mi Árbol de Navidad

Árbol de Navidad virtual con lucecitas donde cada persona crea su árbol,
deja regalos-carta bajo él para sus seres queridos y envía a cada uno su
enlace secreto por WhatsApp. Gratis, sin cuentas, ligero y pensado para móvil.

**Web: https://miarbol.pages.dev**

## Cómo funciona

- **Crear tu árbol:** landing mínima (árbol genérico de muestra con
  etiquetas familiares, tu nombre y botón). Recibes un enlace secreto de
  dueño (tu llave) para crear, editar y eliminar regalos. Dentro, en
  Diseño del navbar: color de luces (círculos de colores) y slider
  horizontal de estilos que se previsualizan en vivo en tu árbol. El
  básico «Clásico dorado» es gratis; los premium (neón, cristal, dorado
  de lujo, nórdico, pastel, arcilla, píxel) se activan con **pago
  simulado**: demo sin pasarela ni cobro real.
- **Árbol 3D real (three.js):** se gira con el dedo o el ratón para buscar
  tu nombre en las cajitas 3D con etiqueta «Para …» bajo el árbol.
- **Crear un regalo:** nombre de la persona, carta guiada con tres preguntas
  (qué agradeces de este año, una anécdota, qué esperas compartir el próximo
  año), foto opcional reducida en el móvil antes de subirla y un objeto
  simbólico 3D de una galería de 20 objetos de la vida (taza, llave,
  brújula, faro, semilla, ancla, globo, paraguas, corazón, estrella, casa,
  libro, guitarra, bici, sol, luna, puente, escudo, vela, cohete), cada uno
  con su metáfora, girando dentro de la carta. Cada regalo tiene un enlace
  único imposible de adivinar: solo quien tiene el enlace abre esa caja.
- **Abrir un regalo:** el árbol girando, la caja bajo el árbol, un toque y
  aparece la carta con su foto.
- **Viralidad:** abajo, «Crea tu propio árbol con tus propios regalos», y una
  tarjeta vertical (1080×1920) con tu árbol y las cajitas con nombres para
  compartir en estados de WhatsApp, Instagram o Facebook. La carta íntima no
  se comparte; se comparte el árbol.

## Técnica

- Una sola página (`index.html`) con three.js vendorizado en
  `vendor/three.module.min.js` (MIT, ver `vendor/THREE-LICENSE.txt`):
  árbol, cajitas y objetos 3D low-poly con primitivas, nieve y confeti.
  Sin CDN: todo se sirve desde el propio dominio.
- API en Cloudflare Pages Functions (`functions/api/[[path]].js`) con estado
  en Cloudflare KV (binding `KV`). Sin cuentas: el dueño se identifica con su
  enlace secreto.
- Límites antiabuso: máximo 30 regalos por árbol, foto reducida en el cliente
  (~1200 px, objetivo <300 KB) y textos con límite. Sin indexar en buscadores.

## Clasificación

Proyecto del pilar **Actitud** de ENGEL (relaciones, gratitud, ser mejor
persona), con toque de **Tiempo** (disfrutar la existencia con los suyos).
No es un proyecto de ingresos de momento; si algún día genera ingresos, se
reclasifica.

## Pruebas: nunca contra producción

Regla desde el 2026-12-22: el e2e corre **en local** (`node tests/e2e-local.mjs`),
con la API real y un KV en memoria. Probar contra producción disparó el
aviso de límite diario de escrituras KV de Cloudflare (1.000/día en el plan
gratis). Producción solo se comprueba con GET de lectura (landing y regalo
de ejemplo). El e2e rechaza `BASE_URL` a propósito.
