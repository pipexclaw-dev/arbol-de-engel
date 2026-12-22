// Prueba de flujo completo EN LOCAL, viewport móvil + escritorio.
// Uso: node tests/e2e-local.mjs
// REGLA (2026-12-22, tras el aviso de límite diario KV de Cloudflare):
// las pruebas NUNCA tocan producción. La página se sirve en local y la
// API real (functions/api) corre aquí mismo con un KV en memoria.
// Producción solo se comprueba con GET de lectura (landing/ejemplo).
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || "playwright-core");
import fs from "node:fs";
import { onRequest } from "../functions/api/[[path]].js";
if (process.env.BASE_URL) throw new Error("BASE_URL prohibido: el e2e es local, no contra producción");
const kvMem = new Map();
// Fecha simulada 25/12: los flujos de apertura del destinatario abren
// (antes del 25 la carta está bloqueada en servidor, ver bloque final).
const envLocal = { ADMIN_KEY: "clave-local-prueba", FAKE_NOW: Date.UTC(2026, 11, 25, 10, 0), KV: {
  get: async k => kvMem.has(k) ? kvMem.get(k) : null,
  put: async (k, v) => { kvMem.set(k, v); },
  delete: async k => { kvMem.delete(k); },
  list: async ({ prefix = "" } = {}) => ({
    keys: [...kvMem.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })),
    list_complete: true,
  }),
} };
const exe = fs.readdirSync(process.env.HOME + "/.cache/ms-playwright")
  .filter(d => d.startsWith("chromium")).sort().pop();
const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-headless-shell-linux64/chrome-headless-shell`,
  args: ["--no-sandbox"],
});
const log = (ok, msg) => { console.log((ok ? "✅ " : "❌ ") + msg); if (!ok) process.exitCode = 1; };
// Todo en local: página estática + API real con KV en memoria.
import http from "node:http";
const indexHtml = fs.readFileSync(new URL("../index.html", import.meta.url));
const adminHtml = fs.readFileSync(new URL("../admin.html", import.meta.url));
const ogPng = fs.readFileSync(new URL("../og.png", import.meta.url));
const musicaMp3 = fs.readFileSync(new URL("../musica.mp3", import.meta.url));
const threeJs = fs.readFileSync(new URL("../vendor/three.module.min.js", import.meta.url));
const server = http.createServer(async (req, res) => {
  if (req.url.startsWith("/api/")) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const request = new Request("http://127.0.0.1" + req.url, {
      method: req.method,
      headers: { "content-type": req.headers["content-type"] || "application/json",
        ...(req.headers["x-admin-key"] ? { "x-admin-key": req.headers["x-admin-key"] } : {}) },
      body: ["GET", "HEAD"].includes(req.method) ? undefined : body,
    });
    const r = await onRequest({ request, env: envLocal });
    res.writeHead(r.status, { "content-type": "application/json; charset=utf-8" });
    return res.end(await r.text());
  }
  if (req.url.startsWith("/vendor/fonts/")) {
    const f = new URL(".." + req.url.split("?")[0], import.meta.url);
    res.writeHead(200, { "content-type": "font/woff2" }); return res.end(fs.readFileSync(f));
  }
  if (req.url.startsWith("/vendor/")) { res.writeHead(200, { "content-type": "text/javascript" }); return res.end(threeJs); }
  if (req.url.startsWith("/og.png")) { res.writeHead(200, { "content-type": "image/png" }); return res.end(ogPng); }
  if (req.url.startsWith("/musica.mp3")) { res.writeHead(200, { "content-type": "audio/mpeg" }); return res.end(musicaMp3); }
  if (req.url.startsWith("/admin")) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(adminHtml);
  }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(indexHtml);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const LOCAL = `http://127.0.0.1:${server.address().port}`;
async function wire(page) { /* local: /api lo sirve este mismo servidor */ }
const toLocal = u => u.replace("https://miarbol.pages.dev", LOCAL);
// Girar el árbol arrastrando hasta dejar la cajita i de frente y tocarla
async function tapGiftBox(pg, i) {
  await pg.evaluate(() => scrollTo(0, 0));
  await pg.waitForTimeout(250);
  for (let k = 0; k < 8; k++) {
    const { rot, ang } = await pg.evaluate(idx => ({
      rot: window.__treeRot(), ang: window.__giftAngles()[idx] }), i);
    let delta = ((ang - Math.PI / 2 - rot) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    if (Math.abs(delta) < 0.07) break;
    const dx = Math.max(-170, Math.min(170, delta / 0.012));
    const tb = await pg.locator("#tree3d").boundingBox();
    const cx = tb.x + tb.width / 2, cy = tb.y + tb.height / 2;
    await pg.mouse.move(cx, cy); await pg.mouse.down();
    await pg.mouse.move(cx + dx, cy, { steps: 24 });
    await pg.mouse.move(cx + dx + Math.sign(dx) * 2, cy, { steps: 3 });
    await pg.mouse.up();
    await pg.waitForTimeout(420);
  }
  const pos = await pg.evaluate(idx => window.__giftTapPos(idx), i);
  await pg.mouse.click(pos.x, pos.y);
  await pg.waitForTimeout(350);
}
// Tocar una tarjeta del slider puede perder el clic contra el snap:
// reintenta hasta que la vista previa/activación sea la pedida.
async function pickStyle(pg, id) {
  for (let i = 0; i < 5; i++) {
    await pg.locator(`[data-style="${id}"]`).evaluate(c =>
      c.scrollIntoView({ inline: "center", block: "nearest" }));
    await pg.click(`[data-style="${id}"]`);
    try {
      await pg.waitForFunction(sid => window.__previewStyle() === sid ||
        document.querySelector(`[data-style="${sid}"][aria-pressed="true"]`),
        id, { timeout: 3500 });
      return;
    } catch { if (i === 4) throw new Error("no se pudo elegir el estilo " + id); }
  }
}
async function pickBg(pg, id) {
  for (let i = 0; i < 5; i++) {
    await pg.locator(`#designBgChips [data-bg="${id}"]`).evaluate(c =>
      c.scrollIntoView({ inline: "center", block: "nearest" }));
    await pg.click(`#designBgChips [data-bg="${id}"]`);
    try {
      await pg.waitForFunction(bid => window.__previewBackground() === bid,
        id, { timeout: 3500 });
      return;
    } catch { if (i === 4) throw new Error("no se pudo elegir el fondo " + id); }
  }
}
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); await wire(page);
let dialogAction = "accept";
page.on("dialog", d => dialogAction === "accept" ? d.accept() : d.dismiss());
page.on("pageerror", e => console.log("PAGEERROR", String(e)));
page.on("console", m => { if (m.type() === "error") console.log("CONSOLE", m.text()); });

await page.goto(LOCAL + "/", { waitUntil: "networkidle" });
// landing mínima: árbol genérico + nombre + botón, y nada más
log(await page.locator("#create").isVisible() && await page.locator("#name").isVisible(),
  "landing mínima: nombre y botón Crear mi árbol");
log((await page.locator("#title").innerText()) === "Mi Árbol de Navidad",
  "título genérico Mi Árbol de Navidad, sin nombre personal");
const homeText = await page.locator("body").innerText();
log(!homeText.includes("ENGEL") && !homeText.includes("Engel"),
  "landing sin Engel en ningún sitio visible");
log(await page.locator("#createBgChips").count() === 0 &&
    !homeText.includes("Fondo de tu árbol") && !homeText.includes("Mi foto"),
  "home sin opciones de fondo ni mi foto: solo nombre y Crear mi árbol");
log(await page.locator("#colors").count() === 0 &&
    await page.locator("#styleGallery").count() === 0 &&
    await page.locator('a[href*="regalo=ejemplo"]').count() === 0,
  "landing sin color de lucecitas ni diseños; el ejemplo se abre tocando cajitas");
const sampleNames = await page.evaluate(() => window.__giftNames());
log(["Papá", "Mamá", "Hermana", "Tía"].every(n => sampleNames.includes(n)),
  "etiquetas familiares de muestra: " + sampleNames.join(", "));
await page.screenshot({ path: "/tmp/arbol-landing.png" });
// música automática al abrir: autoplay si el navegador deja y, si lo
// bloquea, arranca al primer toque sin buscar el botón. Silenciar se
// recuerda y al recargar no vuelve sola.
log(await page.locator("#musicBtn").isVisible(), "música: botón visible");
await page.waitForTimeout(1200);
if (!await page.evaluate(() => window.__musicPlaying()))
  await page.mouse.click(30, 30); // primer toque en cualquier parte
await page.waitForFunction(() => window.__musicOn() && window.__musicPlaying(),
  null, { timeout: 15000 });
log((await page.locator("#musicBtn").innerText()).includes("Música") &&
    await page.locator("#musicBtn").getAttribute("aria-pressed") === "true",
  "música: suena automática al abrir (o al primer toque si el navegador la bloquea)");
await page.click("#musicBtn");
await page.waitForFunction(() => !window.__musicOn() && !window.__musicPlaying(),
  null, { timeout: 10000 });
log(true, "música: el botón la silencia");
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1200);
log(await page.evaluate(() => !window.__musicPlaying()) &&
    await page.locator("#musicHint").isVisible(),
  "música: si la silenció, al recargar no vuelve sola y queda el aviso «Toca para escuchar»");
await page.click("#musicBtn");
await page.waitForFunction(() => window.__musicOn() && window.__musicPlaying(),
  null, { timeout: 15000 });
await page.click("#musicBtn");
await page.waitForFunction(() => !window.__musicOn() && !window.__musicPlaying(),
  null, { timeout: 10000 });
log(true, "música: el botón la vuelve a activar y silenciar");
// tocar una cajita de muestra abre su regalo de ejemplo
await tapGiftBox(page, 0); // Papá
await page.waitForSelector("#sampleBox .letter", { timeout: 10000 });
const sampleText = await page.locator("#sampleBox").innerText();
log(sampleText.includes("REGALO DE EJEMPLO") && sampleText.includes("Para ti, Papá") &&
    sampleText.includes("Nuestro símbolo") && await page.locator("#create").isVisible(),
  "tocar la cajita de Papá abre su ejemplo con mensaje y símbolo, Crear mi árbol visible");
log(!sampleText.includes("❦") && !sampleText.includes("✦"),
  "carta sin los símbolos ❦ ✦ ❦");
await page.screenshot({ path: "/tmp/arbol-ejemplo-landing.png" });
await page.click("#sampleBack");
await page.waitForTimeout(400);
log(await page.locator("#sampleBox .letter").count() === 0,
  "volver del ejemplo al árbol de la landing");
// giro del árbol arrastrando
await page.evaluate(() => scrollTo(0, 0));
await page.waitForTimeout(900);
const rot0 = await page.evaluate(() => window.__treeRot());
const tb = await page.locator("#tree3d").boundingBox();
await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
await page.mouse.down();
await page.mouse.move(tb.x + tb.width / 2 + 130, tb.y + tb.height / 2, { steps: 12 });
await page.mouse.up();
const rot1 = await page.evaluate(() => window.__treeRot());
log(Math.abs(rot1 - rot0) > 0.8, "el árbol 3D gira al arrastrar (" + rot0.toFixed(2) + " -> " + rot1.toFixed(2) + ")");
await page.waitForTimeout(600);
await page.screenshot({ path: "/tmp/arbol-home.png" });
await page.fill("#name", "Prueba");
await page.click("#create");
await page.waitForSelector("#ownerNav", { timeout: 15000 });
log(page.url().includes("llave="), "árbol creado con enlace secreto de dueño");
log(await page.locator("#copyOwner").isVisible() &&
    (await page.locator(".modal").innerText()).includes("Guarda este enlace secreto"),
  "al crear, emergente de guardar la llave visible una vez");
log(await page.locator("#navHome").isVisible() && await page.locator("#navKey").isVisible() &&
    await page.locator("#navGifts").isVisible() && await page.locator("#navAdd").isVisible() &&
    await page.locator("#navStyle").isVisible() && await page.locator("#navShare").isVisible(),
  "navbar inferior con inicio, regalos, + central, diseño, compartir y llave");
await page.click("#keyClose");
log((await page.locator("#title").innerText()) === "El árbol de Prueba",
  "el árbol de cada usuario conserva su nombre");
log(await page.evaluate(() => window.__savedBackground()) === "minimal",
  "el árbol nace minimalista; el fondo se elige dentro, en Diseño");
log(await page.locator(".modal").count() === 0 &&
    !(await page.locator("#giftSection").isVisible()) &&
    !(await page.locator("#styleSection").isVisible()) &&
    !(await page.locator("#shareSection").isVisible()) &&
    await page.locator("#treeWrap").isVisible(),
  "vista del dueño limpia: solo el árbol, sin bloques estorbando");
// la llave vive en su icono
await page.click("#navKey");
await page.waitForSelector("#copyOwner", { timeout: 5000 });
log((await page.locator(".modal").innerText()).includes("Tu llave secreta"),
  "icono de llave abre la emergente con el enlace secreto");
await page.click("#keyClose");

// página exclusiva de crear regalo desde el + central: nada más en pantalla
await page.click("#navAdd");
await page.waitForSelector("#formCard", { timeout: 10000 });
log(!(await page.locator("#treeWrap").isVisible()) &&
    !(await page.locator("#ownerNav").isVisible()) &&
    await page.locator("#shareSection").count() === 0 &&
    await page.locator("#styleGallery").count() === 0 &&
    await page.locator("#giftList").count() === 0,
  "crear regalo abre página exclusiva sin árbol, panel ni compartir");
log(await page.locator("#cancelGift").isVisible() && await page.locator("#saveGift").isVisible(),
  "solo dos salidas: Cancelar y Crear regalo");
log((await page.locator("#photoPick").innerText()).includes("Añadir una foto") &&
    !(await page.locator("#photo").isVisible()),
  "adjuntar foto con zona bonita, sin input file cutre visible");
// validación: guardar vacío marca lo que falta
await page.click("#saveGift");
await page.waitForSelector("#formErr:not(.hidden)", { timeout: 5000 });
log((await page.locator("#formErr").innerText()).includes("Falta") &&
    await page.locator("#to.invalid").count() === 1 &&
    await page.locator("#thanks.invalid").count() === 1,
  "guardar vacío valida nombre y mensaje y marca los campos");
await page.fill("#to", "Persona Prueba");
await page.click("#saveGift");
log((await page.locator("#formErr").innerText()).includes("mensaje") &&
    (await page.locator("#to").inputValue()) === "Persona Prueba",
  "validación conserva lo escrito y dice qué falta");
// cancelar con confirmación PROPIA (nada de ventana del navegador): no, luego sí
await page.click("#cancelGift");
await page.waitForSelector("#confirmYes", { timeout: 5000 });
log((await page.locator(".modal").innerText()).includes("¿Cancelar este regalo?") &&
    await page.locator("#confirmNo").isVisible(),
  "cancelar abre confirmación con el diseño de la web");
await page.screenshot({ path: "/tmp/arbol-confirmar-cancelar.png" });
await page.click("#confirmNo");
await page.waitForTimeout(400);
log(await page.locator("#formCard").isVisible() && await page.locator(".modal").count() === 0,
  "confirmación propia respeta el no: sigo editando");
await page.click("#cancelGift");
await page.waitForSelector("#confirmYes", { timeout: 5000 });
await page.click("#confirmYes");
await page.waitForSelector("#ownerNav", { timeout: 10000 });
log(await page.locator("#treeWrap").isVisible() && await page.locator("#formCard").count() === 0,
  "cancelar confirmado vuelve al panel con su árbol");

// crear regalo con foto, desde la hoja de regalos del navbar
await page.click("#navGifts");
await page.waitForSelector("#addGift", { timeout: 5000 });
log(await page.locator("#giftSection").isVisible() &&
    (await page.locator("#giftSection").innerText()).includes("Regalos bajo tu árbol"),
  "icono de regalo abre la hoja de regalos creados");
await page.click("#addGift");
await page.waitForSelector("#formCard", { timeout: 10000 });
await page.fill("#to", "Persona Prueba");
await page.fill("#thanks", "Gracias por este año.");
await page.fill("#anecdote", "La anécdota de prueba.");
await page.fill("#hope", "El próximo año, más juntos.");
log(await page.locator("#objects [data-o]").count() === 20, "galería de 20 objetos simbólicos no navideños");
await page.click('[data-o="faro"]');
await page.setInputFiles("#photo", new URL("../og.png", import.meta.url).pathname);
await page.waitForSelector("#photoFilled:not(.hidden)", { timeout: 10000 });
log(await page.locator("#photoPrev").isVisible() &&
    await page.locator("#changePhoto").isVisible() &&
    await page.locator("#removePhoto").isVisible(),
  "foto reducida con miniatura y botones Cambiar/Quitar");
await page.click("#removePhoto");
log(await page.locator("#photoPick").isVisible(), "quitar foto vuelve a la zona de añadir");
await page.setInputFiles("#photo", new URL("../og.png", import.meta.url).pathname);
await page.waitForSelector("#photoFilled:not(.hidden)", { timeout: 10000 });
await page.screenshot({ path: "/tmp/arbol-editor.png" });
await page.click("#saveGift");
await page.waitForSelector("#justSavedCard #copyGift", { timeout: 15000 });
const giftUrl = await page.locator("#justSaved .linkRow input").inputValue();
log(giftUrl.includes("regalo="), "regalo guardado con enlace único");
await page.waitForTimeout(1400); // scroll + giro hasta la cajita
const treeBox = await page.locator("#treeWrap").boundingBox();
const justText = await page.locator("#justSavedCard").innerText();
log(treeBox && treeBox.y < 500 && justText.includes("¡Regalo creado!") &&
    justText.includes("Enviar por WhatsApp"),
  "tras crear aterriza en el árbol con el bloque de compartir ese regalo");
log(await page.locator("#formCard").count() === 0 && await page.locator("#treeWrap").isVisible(),
  "al guardar sale de la página exclusiva y aterriza en el árbol");
await page.screenshot({ path: "/tmp/arbol-panel.png" });
// segundo regalo con nombre oculto GLOBAL: la opción ya no se ofrece en
// la UI, pero un regalo creado antes así debe seguir igual (dato antiguo)
const hiddenToken = await page.evaluate(async () => {
  const q = new URLSearchParams(location.search);
  const r = await fetch("/api/gift", { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ treeId: q.get("arbol"), owner: q.get("llave"),
      to: "Otra Persona", thanks: "Secreto ajeno que no debe verse.",
      anecdote: "", hope: "", object: "corazon", photo: "",
      hideName: true, hiddenNames: [], example: false }) });
  const d = await r.json();
  return d.gift.token;
});
const hiddenGiftUrl = giftUrl.split("regalo=")[0] + "regalo=" + hiddenToken;
for (let i = 0; i < 14; i++) { // KV puede devolver una versión anterior
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("#ownerNav", { timeout: 15000 });
  const n = await page.evaluate(() => window.__giftNames());
  if (n.length === 2 && n.includes("Persona Prueba") && n.includes("Para ti")) break;
  await page.waitForTimeout(2500);
}
const ownerNames = await page.evaluate(() => window.__giftNames());
log(ownerNames.includes("Para ti") && !ownerNames.includes("Otra Persona"),
  "regalo antiguo con nombre oculto: su caja dice «Para ti»: " + ownerNames.join(", "));
// editarlo: sin sección 🙈, texto exacto de visibilidad y conserva el oculto
await page.click("#navGifts");
await page.waitForSelector('[data-act="edit"]', { timeout: 5000 });
await page.locator('[data-act="edit"]').nth(1).click();
await page.waitForSelector("#formCard", { timeout: 10000 });
const editorText = await page.locator("#formCard").innerText();
log(await page.locator("#hideName").count() === 0 &&
    !editorText.includes("Ocultar su nombre en el árbol") &&
    editorText.includes("👀 ¿Qué nombres puede ver esta persona?") &&
    editorText.includes("Selecciona los nombres que NO puede ver esta persona de tu árbol. Su propio nombre siempre lo verá. Por defecto ve todos."),
  "editor sin sección 🙈 y con el texto exacto de visibilidad");
await page.click("#saveGift");
await page.waitForSelector("#justSavedCard #copyGift", { timeout: 15000 });
log((await page.evaluate(() => window.__giftNames())).includes("Para ti") &&
    (await page.locator("#justSavedCard").innerText()).includes("nombre oculto"),
  "editar un regalo con nombre oculto lo conserva: sigue «Para ti»");

// tercer regalo visible: servirá para ocultar su nombre solo a una persona
await page.click("#anotherGift");
await page.waitForSelector("#formCard", { timeout: 10000 });
await page.fill("#to", "Tercera Persona");
await page.fill("#thanks", "Gracias también a ti.");
await page.click("#saveGift");
await page.waitForSelector("#justSavedCard #copyGift", { timeout: 15000 });
log((await page.evaluate(() => window.__giftNames())).includes("Tercera Persona"),
  "tercer regalo visible en el árbol del dueño");
// la ventana «Regalo creado» se oculta al tocar otro lado de la pantalla
await page.evaluate(() => scrollTo(0, 0));
await page.mouse.click(24, 24);
await page.waitForTimeout(300);
log(await page.locator("#justSavedCard").count() === 0,
  "ventana Regalo creado se oculta al tocar fuera de ella");

// sección compartir desde el navbar: imagen vs enlace del árbol vs enlace de regalo
await page.click("#navShare");
await page.waitForSelector("#shareSection.open", { timeout: 5000 });
const panelText = await page.locator("#shareSection").innerText();
log(panelText.includes("1. Foto o vídeo de mi árbol") && panelText.includes("2. Enlace de mi árbol") && panelText.includes("3. Enlace de cada regalo"),
  "compartir separado en imagen / enlace del árbol / enlace de regalo");
log(panelText.includes("a quien vea tu estado sí le funciona") && !panelText.includes("QR"),
  "aviso WhatsApp: el enlace del pie funciona para quien ve el estado; sin QR");
const publicUrl = await page.locator("#shareSection .linkbox").evaluateAll(els =>
  els.map(e => e.innerText.trim()).find(t => t.includes("arbol=") && !t.includes("llave=")) || "");
log(publicUrl.includes("arbol=") && !publicUrl.includes("llave=") && !publicUrl.includes("regalo="),
  "enlace público del árbol sin llave ni regalo: " + publicUrl);
const shareHrefs = await page.locator('#shareSection a[href*="wa.me"], #shareSection a[href*="facebook.com/sharer"]').evaluateAll(els => els.map(e => decodeURIComponent(e.href)));
log(shareHrefs.length >= 2 && shareHrefs.every(h => !h.includes("llave=") && !h.includes("regalo=")),
  "botones de compartir el árbol no llevan llave ni enlace de regalo");

// abrir regalo en sesión limpia
const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const p2 = await ctx2.newPage(); await wire(p2);
for (let i = 0; i < 14; i++) { // KV puede tardar en propagar
  await p2.goto(toLocal(giftUrl), { waitUntil: "networkidle" });
  if (await p2.locator("#tapStatus").count()) break;
  await p2.waitForTimeout(2500);
}
const giftNames2 = await p2.evaluate(() => window.__giftNames());
log(giftNames2.includes("Persona Prueba") && giftNames2.includes("Para ti") &&
    !giftNames2.includes("Otra Persona") &&
    (await p2.locator("body").innerText()).includes("Busca tu nombre y toca tu caja"),
  "el enlace de regalo llega al árbol con todas las cajitas: " + giftNames2.join(", "));
log(await p2.locator(".letter").count() === 0,
  "al llegar, ninguna carta abierta: primero buscar tu nombre");
// tocar la caja ajena no abre nada ni revela su carta
await tapGiftBox(p2, 1); // Otra Persona
const statusOther = await p2.locator("#tapStatus").innerText();
log(statusOther.includes("Ese regalo es para Para ti") &&
    await p2.locator(".letter").count() === 0 &&
    !(await p2.locator("body").innerText()).includes("Secreto ajeno") &&
    !(await p2.locator("body").innerText()).includes("Otra Persona"),
  "la caja ajena con nombre oculto no revela ni su nombre ni su contenido");
await p2.screenshot({ path: "/tmp/arbol-busca-tu-caja.png" });
// tocar la mía sí abre mi carta
await tapGiftBox(p2, 0); // Persona Prueba
await p2.waitForSelector(".letter", { timeout: 10000 });
const letter = await p2.locator(".letter").innerText();
log(letter.includes("Gracias por este año") && letter.includes("Persona Prueba"), "carta visible con su texto");
// registro de apertura: tocar la caja ajena no marcó nada y abrir la
// suya sí; el dueño lo ve en su árbol (👀/⏳) y en la lista Regalos
await p2.waitForTimeout(700);
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("#ownerNav", { timeout: 15000 });
log(JSON.stringify(await page.evaluate(() => window.__giftOpened())) === "[true,false]",
  "apertura registrada solo en su caja: 👀 la suya, ⏳ la ajena sin tocar");
await page.click("#navGifts");
const openedList = await page.locator("#giftList").innerText();
log(openedList.includes("👀 ABIERTO") && openedList.includes("lo abrió el") &&
    openedList.includes("⏳ SIN ABRIR") &&
    await page.locator("#giftList .tag.open").count() === 1 &&
    await page.locator("#giftList .tag.closed").count() >= 1,
  "lista del dueño: 👀 ABIERTO en verde con fecha y ⏳ SIN ABRIR de un vistazo");
await page.click("#navHome");
log(!letter.includes("❦") && !letter.includes("✦"), "carta real sin ❦ ✦ ❦");
log(await p2.locator(".letter img").isVisible(), "foto visible en la carta");
log(await p2.locator("#obj3d").isVisible(), "objeto 3D girando en la carta");
log(letter.includes("Faro"), "objeto elegido (Faro) guardado con el regalo");
const order = [letter.indexOf("Gracias por este año"), letter.indexOf("Nuestro símbolo"),
  letter.indexOf("Para que la guardes")];
log(order[0] > -1 && order[0] < order[1] && order[1] < order[2],
  "orden de la carta: mensaje -> Nuestro símbolo -> foto");
const letterFont = await p2.locator(".letter h2").evaluate(e => getComputedStyle(e).fontFamily);
log(letterFont.includes("Dancing Script"), "carta-pergamino con cursiva (" + letterFont + ")");
await p2.screenshot({ path: "/tmp/arbol-carta.png" });
log(await p2.getByText("Crea tu propio árbol con tus propios regalos").isVisible(), "botón viral visible");
log(await p2.locator("#ownerNav").count() === 0, "carta de regalo sin navbar de dueño");

// árbol público en sesión limpia: nombres sí, cartas no (KV puede propagar)
for (let i = 0; i < 14; i++) {
  await p2.goto(toLocal(publicUrl), { waitUntil: "networkidle" });
  const t = await p2.locator("body").innerText();
  if (t.includes("Busca tu nombre") && t.includes("Persona Prueba")) break;
  await p2.waitForTimeout(2500);
}
const pubText = await p2.locator("body").innerText();
log(pubText.includes("Persona Prueba") && pubText.includes("Para ti") &&
    !pubText.includes("Otra Persona") && pubText.includes("Busca tu nombre"),
  "árbol público muestra nombres visibles y «Para ti» en el oculto");
log(!pubText.includes("Gracias por este año") && !pubText.includes("anécdota de prueba"), "árbol público NO muestra cartas");
await tapGiftBox(p2, 0);
log((await p2.locator("#tapStatus").innerText()).includes("Ese regalo es para Persona Prueba") &&
    await p2.locator(".letter").count() === 0 &&
    !(await p2.locator("body").innerText()).includes("Gracias por este año"),
  "en el árbol público tocar una caja solo avisa, no abre ninguna carta");
log(await p2.locator("#ownerNav").count() === 0 &&
    await p2.getByText("Crea tu propio árbol con tus propios regalos").isVisible(),
  "vista pública sin navbar y con crear tu propio árbol visible");
await p2.screenshot({ path: "/tmp/arbol-publico.png" });

// el enlace propio del regalo con nombre oculto sí abre su carta
for (let i = 0; i < 14; i++) {
  await p2.goto(toLocal(hiddenGiftUrl), { waitUntil: "networkidle" });
  if (await p2.locator("#tapStatus").count()) break;
  await p2.waitForTimeout(2500);
}
const hiddenNames = await p2.evaluate(() => window.__giftNames());
log(hiddenNames.includes("Otra Persona") &&
    (await p2.locator("body").innerText()).includes("Busca tu nombre"),
  "con su enlace, su propio nombre siempre visible para él: " + hiddenNames.join(", "));
await tapGiftBox(p2, 1); // la suya, con halo
await p2.waitForSelector(".letter", { timeout: 10000 });
log((await p2.locator(".letter").innerText()).includes("Secreto ajeno"),
  "su enlace abre la carta del regalo con nombre oculto");
await p2.screenshot({ path: "/tmp/arbol-nombre-oculto.png" });

// ejemplo
await p2.goto(LOCAL + "/?regalo=ejemplo", { waitUntil: "networkidle" });
await p2.waitForSelector("#tapStatus", { timeout: 10000 });
log((await p2.evaluate(() => window.__giftNames())).length === 6 &&
    await p2.locator(".letter").count() === 0,
  "ejemplo por enlace: llega al árbol con las 6 cajitas, carta cerrada");
await tapGiftBox(p2, 0); // Papá no es la suya
log((await p2.locator("#tapStatus").innerText()).includes("Ese regalo es para Papá") &&
    await p2.locator(".letter").count() === 0,
  "en el ejemplo, la caja ajena tampoco se abre");
await tapGiftBox(p2, 1); // Mamá, la suya
await p2.waitForSelector(".letter");
const exText = await p2.locator("body").innerText();
log(exText.includes("REGALO DE EJEMPLO"), "regalo de ejemplo marcado");
log((await p2.locator("#title").innerText()) === "Mi Árbol de Navidad" &&
    !exText.includes("ENGEL") && exText.includes("Mamá"),
  "ejemplo genérico: título universal, sin Engel, para Mamá");

// editar desde la hoja de regalos
await page.bringToFront();
await page.click("#navGifts");
await page.waitForSelector('[data-act="edit"]', { timeout: 5000 });
log((await page.locator("#giftList").innerText()).includes("NOMBRE OCULTO") &&
    (await page.locator("#giftList").innerText()).includes("Otra Persona"),
  "en la lista del dueño sí se ve el nombre, marcado como oculto");
await page.click('[data-act="edit"]');
await page.waitForSelector("#formCard", { timeout: 10000 });
log(!(await page.locator("#treeWrap").isVisible()) &&
    await page.locator("#hideName").count() === 0 &&
    (await page.locator("#thanks").inputValue()) === "Gracias por este año." &&
    (await page.locator("#saveGift").innerText()).includes("Guardar cambios"),
  "editar también abre su página exclusiva con los datos cargados");
await page.fill("#thanks", "Gracias editado.");
log(await page.locator("#visChips .nameChip").count() === 2 &&
    await page.locator("#visChips .nameChip:disabled").count() === 1,
  "editor: elegir qué nombres ve esta persona (el oculto global, bloqueado)");
await page.locator("#visChips .nameChip:not(:disabled)").click(); // Tercera Persona
log(await page.locator('#visChips .nameChip[aria-pressed="true"]:not(:disabled)').count() === 1,
  "editor: Tercera Persona marcada como no visible para Persona Prueba");
await page.screenshot({ path: "/tmp/arbol-visibilidad.png" });
await page.click("#saveGift");
await page.waitForSelector("#justSavedCard #copyGift", { timeout: 15000 });
for (let i = 0; i < 14; i++) { // KV puede tardar en propagar
  await p2.goto(toLocal(giftUrl), { waitUntil: "networkidle" });
  if (await p2.locator("#tapStatus").count()) break;
  await p2.waitForTimeout(2500);
}
const recipNames = await p2.evaluate(() => window.__giftNames());
log(recipNames.includes("Persona Prueba") && !recipNames.includes("Tercera Persona") &&
    !recipNames.includes("Otra Persona") &&
    recipNames.filter(n => n === "Para ti").length === 2 &&
    !(await p2.locator("body").innerText()).includes("Tercera Persona"),
  "destinatario no ve los nombres ocultos para él, el suyo sí: " + recipNames.join(", "));
await tapGiftBox(p2, 0);
await p2.waitForSelector(".letter");
log((await p2.locator(".letter").innerText()).includes("Gracias editado"), "edición reflejada en el enlace");
// en público, Tercera Persona sí se ve: el oculto era solo para ese destinatario
await p2.goto(toLocal(publicUrl), { waitUntil: "networkidle" });
log((await p2.locator("body").innerText()).includes("Tercera Persona"),
  "en el árbol público Tercera Persona sigue visible");

await page.click("#navGifts");
await page.waitForSelector("#giftList", { timeout: 5000 });
log((await page.locator("#giftList").innerText()).includes("NO VE 1"),
  "lista del dueño marca qué destinatario no ve un nombre");
// el dueño abre sus regalos para revisarlos, con Editar en la carta
await page.waitForSelector('[data-act="view"]', { timeout: 5000 });
await page.locator('[data-act="view"]').first().click();
await page.waitForSelector("#ownerLetter .letter", { timeout: 5000 });
log((await page.locator("#ownerLetter").innerText()).includes("Gracias editado") &&
    await page.locator("#ownerLetterEdit").isVisible() &&
    await page.locator("#giftSection.open").count() === 0,
  "dueño: «Ver» abre su carta y la hoja se cierra");
await page.click("#ownerLetterEdit");
await page.waitForSelector("#formCard", { timeout: 10000 });
log((await page.locator("#thanks").inputValue()) === "Gracias editado.",
  "dueño: Editar desde la carta abre el editor con sus datos");
await page.click("#cancelGift"); // sin cambios: sale directo
await page.waitForSelector("#ownerNav", { timeout: 10000 });
await tapGiftBox(page, 0);
await page.waitForSelector("#ownerLetter .letter", { timeout: 5000 });
log(await page.locator("#ownerLetterEdit").isVisible(),
  "dueño: tocar su cajita en el árbol abre su carta con Editar");
await page.click("#ownerLetterBack");
await page.waitForTimeout(400);
log(await page.locator("#ownerLetter .letter").count() === 0,
  "dueño: Volver cierra la carta y deja el árbol limpio");

// diseño desde el navbar: slider horizontal, deslizar previsualiza de fondo
await page.click("#navStyle");
await page.waitForSelector("#styleSection.open", { timeout: 5000 });
await page.waitForTimeout(900); // scroll arriba + árbol encogiéndose
log(await page.locator("#styleGallery .style-card").count() === 8,
  "icono de diseño abre la galería de estilos");
log(await page.locator("#colors .dot").count() === 5,
  "color de luces como 5 círculos, dentro de Diseño");
const sliderInfo = await page.locator("#styleGallery").evaluate(g => {
  const cards = [...g.querySelectorAll(".style-card")];
  return { scrollW: g.scrollWidth, clientW: g.clientWidth,
    overflowX: getComputedStyle(g).overflowX,
    sameRow: cards.every(c => Math.abs(c.offsetTop - cards[0].offsetTop) < 4) };
});
log(sliderInfo.scrollW > sliderInfo.clientW && sliderInfo.overflowX === "auto" && sliderInfo.sameRow,
  "estilos en slider horizontal de una fila (" + sliderInfo.scrollW + ">" + sliderInfo.clientW + ")");
const treeH = (await page.locator("#treeWrap").boundingBox()).height;
const treeW = (await page.locator("#treeWrap").boundingBox()).width;
log(await page.locator("#treeWrap").isVisible() && treeH < 800,
  "en Diseño el árbol NO hace zoom: vista tal cual (" + Math.round(treeW) + "x" + Math.round(treeH) + ")");
const scrollY0 = await page.evaluate(() => scrollY);
// deslizar el slider hasta centrar Neón: se previsualiza sin guardar
await page.locator("#styleGallery").evaluate(g => {
  const card = g.querySelector('[data-style="neon"]');
  g.scrollTo({ left: card.offsetLeft - (g.clientWidth - card.clientWidth) / 2, behavior: "instant" });
  g.dispatchEvent(new Event("scroll"));
});
await page.waitForSelector("#previewActions #previewKeep", { timeout: 10000 });
log(await page.evaluate(() => window.__previewStyle()) === "neon" &&
    await page.locator("#payBtn").count() === 0 &&
    await page.locator("#styleSection.open").count() === 1,
  "deslizar previsualiza el estilo con el slider abierto, sin pago ni guardar");
log((await page.evaluate(() => scrollY)) === scrollY0,
  "sin scroll vertical de página al deslizar el slider");
await page.screenshot({ path: "/tmp/arbol-slider.png" });
const sheetBox = await page.locator("#styleSection").boundingBox();
log(sheetBox.height < 320 && sheetBox.y > 844 * 0.52,
  "barra de diseño mínima abajo, sin tapar el árbol (alto " + Math.round(sheetBox.height) +
  "px, y=" + Math.round(sheetBox.y) + ")");
log(await page.locator("#previewKeep").isVisible() && await page.locator("#previewBack").isVisible(),
  "Me lo quedo y Volver visibles sin scroll dentro de la hoja");
await page.click("#previewBack");
await page.waitForFunction(() => !document.querySelector("#previewKeep"));
log(await page.locator('[data-style="clasico"][aria-pressed="true"]').count() === 1 &&
    await page.evaluate(() => window.__previewStyle()) === null,
  "volver a mi estilo restaura el básico sin guardar");
// tocar otro diseño: vista previa en la hoja, quedarse -> gratis, sin caja
await pickStyle(page, "lujo");
await page.waitForSelector("#previewActions #previewKeep", { timeout: 10000 });
log((await page.locator("#previewActions").innerText()).includes("👀") &&
    await page.locator(".previewTag").count() === 0 &&
    await page.locator('[data-style="lujo"].previewing').count() === 1,
  "vista previa sin aviso sobre el árbol: solo borde punteado y barra mínima");
await page.click("#previewKeep");
await page.waitForTimeout(800);
log(await page.locator('[data-style="lujo"][aria-pressed="true"]').count() === 1 &&
    await page.locator(".modal").count() === 0 && await page.locator("#payBtn").count() === 0,
  "«Me lo quedo» guarda directo, sin caja ni pago");
const lujoCard = await page.locator('[data-style="lujo"]').innerText();
log(lujoCard.includes("Gratis") && !lujoCard.includes("€"),
  "todos los diseños gratis, sin precio: " + lujoCard.replace(/\n/g, " "));
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("#ownerNav", { timeout: 15000 });
log(await page.locator(".modal").count() === 0,
  "al volver a tu árbol la emergente de la llave ya no estorba");
log((await page.locator("#title").innerText()) === "El árbol de Prueba",
  "tras recargar, tu árbol sigue con tu nombre");
await page.click("#navStyle");
await page.waitForSelector("#styleSection.open", { timeout: 5000 });
log(await page.locator('[data-style="lujo"][aria-pressed="true"]').count() === 1, "diseño guardado en el árbol");
await page.screenshot({ path: "/tmp/arbol-lujo.png" });
// volver al básico: previa + «Me lo quedo», gratis y sin caja
await pickStyle(page, "clasico");
await page.waitForSelector("#previewKeep", { timeout: 10000 });
await page.click("#previewKeep");
await page.waitForTimeout(600);
log(await page.locator("#payBtn").count() === 0 && await page.locator(".modal").count() === 0 &&
    await page.evaluate(() => window.__savedStyle()) === "clasico",
  "básico guardado con «Me lo quedo», sin ventana ni caja");
// y cualquier otro diseño igual tras recargar: gratis, sin precio
await pickStyle(page, "lujo");
await page.waitForSelector("#previewKeep", { timeout: 10000 });
await page.click("#previewKeep");
await page.waitForTimeout(600);
const lujoCard2 = await page.locator('[data-style="lujo"]').innerText();
log(await page.locator("#payBtn").count() === 0 && await page.locator(".modal").count() === 0 &&
    lujoCard2.includes("Gratis") && !lujoCard2.includes("€"),
  "diseño gratis persistente, sin precio ni caja");
await pickStyle(page, "clasico");
await page.waitForSelector("#previewKeep", { timeout: 10000 });
await page.click("#previewKeep");
await page.waitForTimeout(500);
await page.click("#navStyle");
log(await page.locator("#styleSection.open").count() === 0,
  "tocar Diseño otra vez cierra la hoja y deja ver el árbol entero");
// BUG cazado: previsualizar sin guardar y salir NO deja el diseño puesto
await page.click("#navStyle");
await page.waitForSelector("#styleSection.open", { timeout: 5000 });
await pickStyle(page, "neon");
await page.click("#navHome"); // salir por Inicio sin guardar
await page.waitForTimeout(500);
log(await page.evaluate(() => window.__previewStyle()) === null &&
    await page.evaluate(() => window.__curStyle()) === "clasico" &&
    await page.evaluate(() => window.__savedStyle()) === "clasico" &&
    await page.locator(".owner-sheet.open").count() === 0,
  "BUG: previsualizar Neón y salir por Inicio restaura el diseño real");
await page.click("#navStyle");
await page.waitForSelector("#styleSection.open", { timeout: 5000 });
await pickStyle(page, "cristal");
await page.click("#navGifts"); // salir a otra sección sin comprar
await page.waitForTimeout(500);
log(await page.evaluate(() => window.__previewStyle()) === null &&
    await page.evaluate(() => window.__curStyle()) === "clasico",
  "BUG: previsualizar Cristal y cambiar de sección restaura el diseño real");
await page.click("#navStyle");
await page.waitForSelector("#styleSection.open", { timeout: 5000 });
await pickStyle(page, "neon");
await page.reload({ waitUntil: "networkidle" }); // recargar en plena vista previa
await page.waitForSelector("#ownerNav", { timeout: 15000 });
log(await page.evaluate(() => window.__previewStyle()) === null &&
    await page.evaluate(() => window.__curStyle() === window.__savedStyle()) &&
    await page.evaluate(() => window.__curStyle()) !== "neon",
  "BUG: recargar previsualizando sigue mostrando el diseño real guardado");
// Inicio deja la vista limpia: cierra hojas y bloques
await page.click("#navShare");
await page.waitForSelector("#shareSection.open", { timeout: 5000 });
await page.click("#navHome");
await page.waitForTimeout(400);
log(await page.locator(".owner-sheet.open").count() === 0 &&
    await page.locator("#justSavedCard").count() === 0 &&
    await page.locator("#treeWrap").isVisible(),
  "Inicio cierra ventanas y deja la vista limpia del árbol");
// fondos en Diseño: previa sin guardar, confirmar, foto propia y cuadro
await page.click("#navStyle");
await page.waitForSelector("#styleSection.open", { timeout: 5000 });
log(await page.locator("#designBgChips button").count() === 5 &&
    await page.locator("#ownerPhotoBtn").isVisible(),
  "Diseño: fila compacta de fondos y foto del dueño");
log(await page.locator("[data-bg-scroll]").count() === 2 &&
    await page.locator('[data-bg-scroll="1"]').isVisible() &&
    (await page.locator('#designBgChips [data-bg="foto"]').innerText()).includes("Subir foto"),
  "fondos con flechas a los lados y la opción se llama «Subir foto»");
const bgScroll0 = await page.evaluate(() =>
  document.querySelector("#designBgChips").scrollLeft);
await page.click('[data-bg-scroll="1"]');
await page.waitForTimeout(600);
log(await page.evaluate(() => document.querySelector("#designBgChips").scrollLeft) > bgScroll0,
  "flecha › desplaza la fila de fondos hacia «Subir foto»");
await pickBg(page, "belen");
await page.waitForFunction(() => window.__previewBackground() === "belen" &&
  window.__background() === "belen", null, { timeout: 10000 });
await page.waitForTimeout(500);
await page.screenshot({ path: "/tmp/arbol-fondo-belen.png" });
await page.click("#navHome"); // salir sin confirmar
await page.waitForTimeout(500);
log(await page.evaluate(() => window.__previewBackground()) === null &&
    await page.evaluate(() => window.__background()) === "minimal" &&
    await page.evaluate(() => window.__savedBackground()) === "minimal",
  "previsualizar fondo Belén y salir restaura el fondo real, sin persistir");
await page.click("#navStyle");
await page.waitForSelector("#styleSection.open", { timeout: 5000 });
await pickBg(page, "casa");
await page.waitForSelector("#previewActions #previewKeep", { timeout: 10000 });
await page.click("#previewKeep");
await page.waitForFunction(() => window.__savedBackground() === "casa" &&
  window.__previewBackground() === null, null, { timeout: 10000 });
await page.waitForTimeout(600);
await page.screenshot({ path: "/tmp/arbol-fondo-casa.png" });
log(true, "fondo rincón de casa confirmado con ✓ y guardado");
// foto propia de fondo (reducida en el móvil)
await page.setInputFiles("#bgPhotoInput", new URL("../og.png", import.meta.url).pathname);
await page.waitForFunction(() => window.__previewBackground() === "foto", null, { timeout: 15000 });
await page.click("#previewKeep");
await page.waitForFunction(() => window.__savedBackground() === "foto", null, { timeout: 10000 });
await page.waitForTimeout(800);
log(true, "foto propia subida como fondo y guardada");
// cambiar la foto de fondo por otra: no queda bloqueado con la primera
const bgPhotoLen0 = await page.evaluate(() => window.__backgroundPhotoLen());
const [bgChooser] = await Promise.all([
  page.waitForEvent("filechooser", { timeout: 10000 }),
  page.locator('#designBgChips [data-bg="foto"]').evaluate(c =>
    c.scrollIntoView({ inline: "center", block: "nearest" })).then(() =>
    page.click('#designBgChips [data-bg="foto"]')),
]);
await bgChooser.setFiles("/tmp/arbol-fondo-casa.png");
await page.waitForFunction(() => window.__previewBackground() === "foto" &&
  window.__backgroundPhotoLen() > 0, null, { timeout: 15000 });
await page.click("#previewKeep");
await page.waitForFunction(() => window.__savedBackground() === "foto" &&
  window.__previewBackground() === null, null, { timeout: 10000 });
await page.waitForTimeout(600);
log(await page.evaluate(() => window.__backgroundPhotoLen()) !== bgPhotoLen0,
  "fondo foto cambiado por otra foto distinta y guardado");
// cuadro con foto del dueño: poner, recargar, quitar con vuelta atrás y quitar de verdad
await page.setInputFiles("#ownerPhotoInput", new URL("../og.png", import.meta.url).pathname);
await page.waitForFunction(() => window.__ownerPhoto() === true, null, { timeout: 15000 });
await page.click("#previewKeep");
await page.waitForTimeout(800);
await page.screenshot({ path: "/tmp/arbol-cuadro-dueno.png" });
log(await page.locator("#ownerPhotoX").isVisible(),
  "cuadro con foto del dueño puesto y botón de quitar visible");
for (let i = 0; i < 8; i++) { // KV puede propagar con retraso al recargar
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("#ownerNav", { timeout: 15000 });
  if (await page.evaluate(() => window.__savedBackground()) === "foto" &&
      await page.evaluate(() => window.__ownerPhoto()) === true) break;
  await page.waitForTimeout(2500);
}
log(await page.evaluate(() => window.__savedBackground()) === "foto" &&
    await page.evaluate(() => window.__ownerPhoto()) === true,
  "fondo foto y cuadro del dueño persisten tras recargar");
await page.click("#navStyle");
await page.waitForSelector("#styleSection.open", { timeout: 5000 });
await page.click("#ownerPhotoX");
await page.waitForFunction(() => window.__ownerPhoto() === false, null, { timeout: 10000 });
await page.click("#previewBack");
await page.waitForTimeout(500);
log(await page.evaluate(() => window.__ownerPhoto()) === true,
  "quitar la foto en previa y volver atrás la restaura sin guardar");
await page.click("#ownerPhotoX");
await page.waitForSelector("#previewActions #previewKeep", { timeout: 10000 });
await page.click("#previewKeep");
await page.waitForTimeout(700);
log(await page.evaluate(() => window.__ownerPhoto()) === false,
  "quitar la foto del cuadro confirmado y guardado");
await page.click("#navHome");
await page.waitForTimeout(400);

// dejar el básico puesto para la foto (KV puede propagar con retraso)
await page.click("#navStyle");
await page.waitForSelector("#styleSection.open", { timeout: 5000 });
await pickStyle(page, "clasico");
await page.waitForFunction(() => window.__curStyle() === "clasico" &&
  window.__previewStyle() === null, null, { timeout: 10000 });
await page.click("#navHome");
await page.waitForTimeout(400);

// navbar exclusivo: cada botón cierra las demás hojas, solo una abierta
const openSheets = () => page.evaluate(() =>
  [...document.querySelectorAll(".owner-sheet.open")].map(e => e.id));
await page.click("#navShare");
await page.waitForSelector("#shareSection.open", { timeout: 5000 });
await page.click("#navStyle");
await page.waitForSelector("#styleSection.open", { timeout: 5000 });
log(JSON.stringify(await openSheets()) === '["styleSection"]',
  "navbar: Diseño cierra Compartir, solo una hoja abierta");
await page.click("#navGifts");
await page.waitForSelector("#giftSection.open", { timeout: 5000 });
log(JSON.stringify(await openSheets()) === '["giftSection"]',
  "navbar: Regalos cierra Diseño, solo una hoja abierta");
await page.click("#navShare");
await page.waitForSelector("#shareSection.open", { timeout: 5000 });
log(JSON.stringify(await openSheets()) === '["shareSection"]',
  "navbar: Compartir cierra Regalos, solo una hoja abierta");
await page.click("#navHome");
await page.waitForTimeout(400);
log((await openSheets()).length === 0, "navbar: Inicio cierra todas las hojas");

// foto real del árbol desde compartir: modo cámara, encuadre y captura
await page.click("#navShare");
await page.waitForSelector("#shareCardBtn", { timeout: 5000 });
await page.click("#shareCardBtn");
await page.waitForSelector("#photoBar", { timeout: 10000 });
log(await page.evaluate(() => window.__photoMode()), "modo cámara abierto sobre el árbol real");
log(await page.evaluate(() => window.__shareMode()) === "share" &&
    (await page.locator("#takePhoto").getAttribute("title")).includes("compartir"),
  "en móvil la foto se comparte con el menú del sistema");
const photoTree = await page.locator("#treeWrap").boundingBox();
const photoBarBox = await page.locator("#photoBar").boundingBox();
log(photoTree.height >= 800 && photoBarBox.height < 150,
  "foto: árbol a pantalla completa y barra compacta con chips (árbol " +
  Math.round(photoTree.height) + "px, barra " + Math.round(photoBarBox.height) + "px)");
await page.locator("#photoZoom").evaluate(e => { e.value = 115; e.dispatchEvent(new Event("input")); });
await page.waitForTimeout(700);
await page.screenshot({ path: "/tmp/arbol-camara.png" });
log(await page.evaluate(() => window.__labelCount()) === 3,
  "en modo foto las 3 etiquetas se ven por defecto");
// sin play: solo foto y vídeo, foto primero; quieto y gira arrastrando
log(await page.locator("#photoPause").count() === 0,
  "compartir: sin opción play, solo foto y vídeo");
const photoBtnBox = await page.locator("#takePhoto").boundingBox();
const videoBtnBox = await page.locator("#takeVideo").boundingBox();
log(photoBtnBox.x < videoBtnBox.x, "compartir: primero el icono de foto, después vídeo");
log(await page.evaluate(() => window.__photoPaused()) === true,
  "en modo foto el árbol entra quieto para encuadrar");
const rotP0 = await page.evaluate(() => window.__treeRot());
await page.waitForTimeout(900);
const rotP1 = await page.evaluate(() => window.__treeRot());
log(Math.abs(rotP1 - rotP0) < 0.001,
  "en foto el árbol no gira solo (" + rotP0.toFixed(3) + " -> " + rotP1.toFixed(3) + ")");
const ptb = await page.locator("#tree3d").boundingBox();
await page.mouse.move(ptb.x + ptb.width / 2, ptb.y + ptb.height / 2);
await page.mouse.down();
await page.mouse.move(ptb.x + ptb.width / 2 + 120, ptb.y + ptb.height / 2, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(600);
const rotP2 = await page.evaluate(() => window.__treeRot());
log(Math.abs(rotP2 - rotP1) > 0.5, "en foto el árbol gira arrastrando a los lados");
await page.waitForTimeout(900);
log(Math.abs(await page.evaluate(() => window.__treeRot()) - rotP2) < 0.001,
  "al soltar se queda quieto donde lo dejaste, sin inercia");
// ocultar nombres SELECTIVO: solo Persona Prueba, los demás se ven
log(await page.locator("#photoBar .nameChip").count() === 3 &&
    await page.locator("#photoBar .nameChip:disabled").count() === 1,
  "foto: chips por nombre (el oculto global viene bloqueado)");
await page.locator("#photoBar .nameChip:not(:disabled)").first().click();
await page.waitForFunction(() => window.__labelCount() === 2 &&
  window.__photoHiddenNames().length === 1, null, { timeout: 10000 });
log(await page.locator('#photoBar .nameChip[aria-pressed="true"]:not(:disabled)').count() === 1,
  "foto: ocultar solo un nombre, los demás siguen en la captura");
await page.screenshot({ path: "/tmp/arbol-camara-sin-un-nombre.png" });
await page.click("#takePhoto");
await page.waitForSelector("#readyPanel", { timeout: 15000 });
log(await page.locator("#readyPanel img.readyPrev").isVisible() &&
    (await page.locator("#readyText").inputValue()).includes("Ya dejé regalos") &&
    await page.locator("#readyCopy").isVisible() &&
    await page.locator("#readyDownload").isVisible(),
  "foto: panel «listo» con vista previa, texto+enlace y copiar/descargar, sin descargar solo");
const [download] = await Promise.all([
  page.waitForEvent("download", { timeout: 15000 }),
  page.click("#readyDownload"),
]);
log(await page.locator("#readyPanel").isVisible(),
  "foto: tras descargar, el panel sigue con el enlace preparado");
await page.click("#readyClose");
log(await page.evaluate(() => !window.__photoMode()), "modo cámara cerrado tras la foto");
log(await page.evaluate(() => window.__photoHideNames() === false &&
    window.__labelCount() === 3),
  "tras la foto, las etiquetas vuelven a tu árbol (solo afectó a la captura)");
const dlPath = "/tmp/tarjeta-arbol.png";
await download.saveAs(dlPath);
log(fs.statSync(dlPath).size > 50000, "foto vertical del árbol real generada (" + fs.statSync(dlPath).size + " bytes)");
// zona inferior limpia (sin texto quemado) y árbol 3D real en la banda central
const cardB64 = fs.readFileSync(dlPath).toString("base64");
const bottomBright = await p2.evaluate(async b64 => {
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = "data:image/png;base64," + b64; });
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, img.height - 300, img.width, 300).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 170 && d[i + 1] > 170 && d[i + 2] > 140) n++;
  const band = x.getImageData(240, 700, 600, 700).data; // copa del árbol real
  let green = 0;
  for (let i = 0; i < band.length; i += 4)
    if (band[i + 1] > 70 && band[i + 1] > band[i] * 1.25 && band[i + 1] > band[i + 2]) green++;
  const qr = x.getImageData(816, 1188, 216, 216).data; // donde antes iba el QR
  let qrWhite = 0;
  for (let i = 0; i < qr.length; i += 4)
    if (qr[i] > 240 && qr[i + 1] > 240 && qr[i + 2] > 240) qrWhite++;
  const pill = x.getImageData(280, 42, 520, 80).data; // URL arriba
  let pillDark = 0, pillGold = 0;
  for (let i = 0; i < pill.length; i += 4) {
    if (pill[i] < 40 && pill[i + 1] < 60 && pill[i + 2] < 90) pillDark++;
    if (pill[i] > 200 && pill[i + 1] > 170 && pill[i + 2] < 190) pillGold++;
  }
  return { w: img.width, h: img.height, n, green, qrWhite, pillDark, pillGold };
}, cardB64);
log(bottomBright.w === 1080 && bottomBright.h === 1920 && bottomBright.n < 6000,
  "foto 1080x1920 con zona inferior limpia (píxeles claros abajo: " + bottomBright.n + ")");
log(bottomBright.green > 20000,
  "la foto es el árbol 3D real con sus regalos (píxeles de copa: " + bottomBright.green + ")");
log(bottomBright.qrWhite < 16000,
  "la foto ya no lleva QR (blanco donde iba: " + bottomBright.qrWhite + ")");
log(bottomBright.pillDark > 8000 && bottomBright.pillGold > 300,
  "la URL va arriba en su píldora, sin tapar regalos (oscuro " +
  bottomBright.pillDark + ", dorado " + bottomBright.pillGold + ")");

// vídeo corto del árbol girando, respetando el nombre oculto elegido
await page.click("#navShare");
await page.waitForSelector("#shareCardBtn", { timeout: 5000 });
await page.click("#shareCardBtn");
await page.waitForSelector("#photoBar", { timeout: 10000 });
await page.locator("#photoBar .nameChip:not(:disabled)").first().click();
await page.waitForFunction(() => window.__labelCount() === 2, null, { timeout: 10000 });
const videoT0 = Date.now();
await page.click("#takeVideo");
await page.waitForSelector("#readyPanel", { timeout: 60000 });
const videoWall = (Date.now() - videoT0) / 1000;
log(await page.evaluate(() => window.__videoState()) === "done" &&
    !await page.evaluate(() => window.__photoMode()),
  "vídeo grabado (2 vueltas suaves) y modo cámara cerrado al terminar");
log(await page.locator("#readyPanel video.readyPrev").isVisible() &&
    (await page.locator("#readyPanel h2").innerText()).includes("listo") &&
    (await page.locator("#readyText").inputValue()).includes("Ya dejé regalos") &&
    await page.locator("#readyCopy").isVisible(),
  "vídeo: panel «Tu vídeo está listo» con preview y texto+enlace, sin descargar solo");
const [videoDl] = await Promise.all([
  page.waitForEvent("download", { timeout: 15000 }),
  page.click("#readyDownload"),
]);
log(await page.locator("#readyPanel").isVisible(),
  "vídeo: tras descargar, el panel sigue con el enlace para el estado");
await page.click("#readyClose");
const videoPath = "/tmp/mi-arbol-video." + (videoDl.suggestedFilename().split(".").pop() || "webm");
await videoDl.saveAs(videoPath);
const videoInfo = await page.evaluate(() => window.__lastVideo);
log(fs.statSync(videoPath).size > 100000 && videoInfo &&
    (videoInfo.type.includes("mp4") || videoInfo.type.includes("webm")),
  "vídeo vertical generado y descargable (" + fs.statSync(videoPath).size +
  " bytes, " + (videoInfo && videoInfo.type) + ", " + videoDl.suggestedFilename() + ")");
const { execSync } = await import("node:child_process");
let videoDur = NaN;
try {
  videoDur = parseFloat(execSync(
    `ffprobe -v error -show_entries format=duration -of csv=p=0 "${videoPath}"`).toString());
} catch {}
log(videoInfo && videoInfo.duration === 20000 && videoInfo.turns === 2 &&
    videoWall >= 19 && videoDur >= 18,
  "vídeo de ~20 s y 2 giros: archivo " + videoDur.toFixed(1) +
  " s, grabación " + videoWall.toFixed(1) + " s, render " +
  (videoInfo && videoInfo.renderFps) + " fps (captureStream(30) muestrea " +
  "a 30 fps fijos: en móvil lento el archivo ya no sale de ~3 s)");
let videoStreams = "";
try {
  videoStreams = execSync(
    `ffprobe -v error -show_entries stream=codec_type,codec_name -of csv=p=0 "${videoPath}"`).toString();
} catch {}
log(videoInfo && videoInfo.headerMs > 19000 && videoInfo.headerMs < 21500,
  "vídeo: duración real ~20 s escrita en la cabecera (" +
  (videoInfo && Math.round(videoInfo.headerMs)) + " ms; Android escribía ~3 s " +
  "y WhatsApp recortaba a eso, la barra de tiempo no marchaba)");
log(videoInfo && videoInfo.hasAudio && videoStreams.includes("audio"),
  "vídeo con la música de fondo dentro (pistas: " +
  videoStreams.trim().replace(/\n/g, " + ") + ")");
log(await page.evaluate(() => window.__labelCount() === 3),
  "tras el vídeo, las etiquetas vuelven a tu árbol");
// navbar cierra también el modo foto: nada queda abierto por detrás
await page.click("#navShare");
await page.waitForSelector("#shareCardBtn", { timeout: 5000 });
await page.click("#shareCardBtn");
await page.waitForSelector("#photoBar", { timeout: 10000 });
await page.click("#navGifts");
await page.waitForSelector("#giftSection.open", { timeout: 5000 });
log(await page.locator("#photoBar").count() === 0 &&
    JSON.stringify(await openSheets()) === '["giftSection"]',
  "navbar: Regalos cierra el modo foto y solo queda su hoja");
await page.click("#navHome");
await page.waitForTimeout(400);

// escritorio PC 1440x900: árbol grande protagonista, interfaz centrada
const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const pd = await ctxDesk.newPage(); await wire(pd);
await pd.goto(LOCAL + "/", { waitUntil: "networkidle" });
await pd.waitForTimeout(900);
const deskTree = await pd.locator("#treeWrap").boundingBox();
log(deskTree.width > 800 && deskTree.height > 560 && await pd.locator("#create").isVisible(),
  "escritorio: árbol grande protagonista (" + Math.round(deskTree.width) + "x" +
  Math.round(deskTree.height) + ") con landing centrada");
await pd.screenshot({ path: "/tmp/arbol-escritorio.png" });
for (let i = 0; i < 4; i++) {
  await pd.goto(toLocal(page.url()), { waitUntil: "networkidle" });
  if (await pd.locator("#ownerNav").count()) break;
  console.log("escritorio dueño reintento", i, (await pd.locator("body").innerText()).slice(0, 160));
  await pd.waitForTimeout(2500);
}
await pd.waitForSelector("#ownerNav", { timeout: 15000 });
await pd.click("#navStyle");
await pd.waitForSelector("#styleSection.open", { timeout: 5000 });
await pd.waitForTimeout(700);
const deskTree2 = await pd.locator("#treeWrap").boundingBox();
const deskSheet = await pd.locator("#styleSection").boundingBox();
log(deskTree2.width >= 1400 && deskTree2.height >= 880 && deskSheet.height < 320,
  "escritorio en Diseño: árbol a fondo entero y barra mínima (" +
  Math.round(deskTree2.width) + "x" + Math.round(deskTree2.height) +
  ", barra " + Math.round(deskSheet.height) + "px)");
log(await pd.locator("#stylePrev").isVisible() && await pd.locator("#styleNext").isVisible(),
  "escritorio: flechas laterales del slider de diseños visibles");
log(await pd.locator('[data-bg-scroll="-1"]').isVisible() &&
    await pd.locator('[data-bg-scroll="1"]').isVisible(),
  "escritorio: flechas a los lados de la fila de fondos visibles");
for (let i = 0; i < 4; i++) { await pd.click('[data-bg-scroll="1"]'); await pd.waitForTimeout(450); }
const subirBox = await pd.locator('#designBgChips [data-bg="foto"]').boundingBox();
const sheetBox2 = await pd.locator("#styleSection").boundingBox();
log(subirBox && subirBox.x >= sheetBox2.x && subirBox.x + subirBox.width <= sheetBox2.x + sheetBox2.width + 2 &&
    (await pd.locator('#designBgChips [data-bg="foto"]').innerText()).includes("Subir foto"),
  "escritorio: con las flechas se llega a «Subir foto» dentro de la hoja");
await pd.screenshot({ path: "/tmp/arbol-escritorio-fondos.png" });
const deskSaved = await pd.evaluate(() => window.__savedStyle());
await pd.click("#styleNext");
await pd.waitForFunction(sv => window.__previewStyle() &&
  window.__previewStyle() !== sv, deskSaved, { timeout: 10000 });
log(true, "escritorio: flecha › mueve al siguiente diseño y lo previsualiza");
await pd.click("#stylePrev");
await pd.waitForFunction(sv => window.__previewStyle() === null &&
  window.__curStyle() === sv, deskSaved, { timeout: 10000 });
log(true, "escritorio: flecha ‹ vuelve a tu diseño real");
await pd.screenshot({ path: "/tmp/arbol-escritorio-diseno.png" });
// en PC la foto y el vídeo se GUARDAN como archivo, sin menú de compartir
await pd.evaluate(() => {
  window.__shareCalls = 0;
  navigator.share = () => { window.__shareCalls++; return Promise.resolve(); };
  navigator.canShare = () => true;
});
await pd.click("#navShare");
await pd.waitForSelector("#shareCardBtn", { timeout: 5000 });
await pd.click("#shareCardBtn");
await pd.waitForSelector("#photoBar", { timeout: 10000 });
log(await pd.evaluate(() => window.__shareMode()) === "download" &&
    (await pd.locator("#takePhoto").getAttribute("title")).includes("Guardar"),
  "en PC el botón es Guardar foto, sin compartir");
await pd.click("#takePhoto");
await pd.waitForSelector("#readyPanel", { timeout: 30000 });
log((await pd.locator("#readyPanel").innerText()).includes("se sube desde el móvil") &&
    await pd.locator("#readyCopy").isVisible(),
  "PC: panel listo explica que el estado se sube desde el móvil, con copiar visible");
const [deskPhotoDl] = await Promise.all([
  pd.waitForEvent("download", { timeout: 30000 }),
  pd.click("#readyDownload"),
]);
await deskPhotoDl.saveAs("/tmp/tarjeta-arbol-pc.png");
log(deskPhotoDl.suggestedFilename().endsWith(".png") &&
    fs.statSync("/tmp/tarjeta-arbol-pc.png").size > 50000 &&
    await pd.evaluate(() => window.__shareCalls) === 0,
  "PC: foto guardada como archivo desde el panel y compartir sin usar");
await pd.click("#readyClose");
await pd.click("#navShare");
await pd.waitForSelector("#shareCardBtn", { timeout: 5000 });
await pd.click("#shareCardBtn");
await pd.waitForSelector("#photoBar", { timeout: 10000 });
log((await pd.locator("#takeVideo").getAttribute("title")).includes("Guardar"),
  "en PC el botón es Guardar vídeo, sin compartir");
await pd.click("#takeVideo");
await pd.waitForSelector("#readyPanel video.readyPrev", { timeout: 60000 });
log((await pd.locator("#readyPanel").innerText()).includes("Tu vídeo está listo"),
  "PC: panel «Tu vídeo está listo» con preview, sin descargar solo");
const [deskVideoDl] = await Promise.all([
  pd.waitForEvent("download", { timeout: 60000 }),
  pd.click("#readyDownload"),
]);
await pd.click("#readyClose");
const deskVideoPath = "/tmp/mi-arbol-video-pc." +
  (deskVideoDl.suggestedFilename().split(".").pop() || "webm");
await deskVideoDl.saveAs(deskVideoPath);
let deskVideoDur = NaN;
try {
  deskVideoDur = parseFloat(execSync(
    `ffprobe -v error -show_entries format=duration -of csv=p=0 "${deskVideoPath}"`).toString());
} catch {}
log(fs.statSync(deskVideoPath).size > 100000 && deskVideoDur >= 18 &&
    await pd.evaluate(() => window.__shareCalls) === 0,
  "PC: vídeo guardado como archivo (" + deskVideoDur.toFixed(1) +
  " s) y menú de compartir sin usar");
await ctxDesk.close();

// eliminar desde la hoja de regalos
await page.click("#navGifts");
await page.waitForSelector('[data-act="del"]', { timeout: 5000 });
await page.locator('[data-act="del"]').first().click();
await page.waitForSelector("#confirmYes", { timeout: 5000 });
log((await page.locator(".modal").innerText()).includes("¿Eliminar el regalo"),
  "eliminar también confirma con el diseño de la web");
await page.click("#confirmYes");
await page.waitForFunction(() => {
  const t = document.querySelector("#giftList").innerText;
  return !t.includes("Persona Prueba") && t.includes("Otra Persona");
}, null, { timeout: 15000 });
log(true, "regalo eliminado del panel (queda el de Otra Persona)");
await p2.goto(toLocal(giftUrl), { waitUntil: "networkidle" });
log((await p2.locator("body").innerText()).includes("no existe o fue eliminado"), "enlace eliminado ya no abre");


// Home emotivo + plantilla de compartir + dashboard admin (solo local)
{
  const ph = await (await browser.newContext()).newPage();
  await ph.goto(LOCAL + "/", { waitUntil: "networkidle" });
  const homeTxt = await ph.locator("body").innerText();
  log(homeTxt.includes("Un mensaje puede cambiarlo todo.") &&
      homeTxt.includes("Abraza con palabras a los tuyos, a quienes estuvieron ahí y a los que hoy están lejos.") &&
      homeTxt.includes("Crear mi árbol"),
    "home: titular y subtítulo emotivos con botón Crear mi árbol");
  const html = indexHtml.toString();
  log(html.includes("🎄⭐ *Hola ${g.to}* ⭐🎄") &&
      html.includes("Te he dejado un regalo en mi árbol para mis seres queridos ✨🎁") &&
      html.includes("💝 Descúbrelo aquí:"),
    "plantilla de compartir regalo de ENGEL con iconos que se ven en WhatsApp");
  log(html.includes('property="og:image" content="https://miarbol.pages.dev/og.png"') &&
      html.includes('property="og:image:width" content="1200"') &&
      !html.includes("noindex"),
    "vista previa del enlace: og:image absoluta completa y sin noindex que la bloquee");
  await ph.close();

  const noKey = await fetch(LOCAL + "/api/admin");
  const badKey = await fetch(LOCAL + "/api/admin", { headers: { "x-admin-key": "mala" } });
  log(noKey.status === 401 && badKey.status === 401,
    "admin: sin clave o con clave mala no entra (401, sin datos)");
  const okRes = await fetch(LOCAL + "/api/admin", { headers: { "x-admin-key": "clave-local-prueba" } });
  const adminData = await okRes.json();
  log(okRes.status === 200 && adminData.counters.trees >= 1 && adminData.counters.gifts >= 1 &&
      adminData.trees.some(t => t.gifts.length >= 1),
    "admin: con clave lista árboles, regalos y contadores (" +
    adminData.counters.trees + " árboles, " + adminData.counters.gifts + " regalos)");

  const pa = await (await browser.newContext()).newPage();
  await pa.goto(LOCAL + "/admin", { waitUntil: "networkidle" });
  await pa.fill("#key", "clave-local-prueba");
  await pa.click("#enter");
  await pa.waitForSelector("#counters .counter", { timeout: 5000 });
  log((await pa.locator("#counters").innerText()).includes("árboles"),
    "admin: la página /admin entra con clave y muestra contadores");
  // Árboles colapsables: cerrados por defecto, cabecera con resumen,
  // expandir/colapsar todos y buscador que despliega coincidencias.
  const cards = () => pa.evaluate(() => [...document.querySelectorAll("[data-tree-card]")]
    .map(d => ({ open: d.open, summary: d.querySelector("summary").textContent })));
  let cs = await cards();
  log(cs.length >= 1 && cs.every(x => !x.open) &&
      cs.some(x => /regalo\(s\)/.test(x.summary) && /abierto\(s\)/.test(x.summary)),
    "admin: árboles cerrados por defecto con regalos/abiertos en cabecera");
  await pa.click("#expandAll");
  log((await cards()).every(x => x.open), "admin: expandir todos abre todos los árboles");
  await pa.click("#collapseAll");
  log((await cards()).every(x => !x.open), "admin: colapsar todos cierra todos los árboles");
  await pa.close();

  // Borrar desde admin un árbol de usar y tirar creado en local
  const mk = await (await fetch(LOCAL + "/api/tree", { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Borrable Admin" }) })).json();
  await fetch(LOCAL + "/api/gift", { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ treeId: mk.treeId, owner: mk.owner, to: "Nadie",
      thanks: "gracias", object: "taza" }) });
  const del = await fetch(LOCAL + "/api/admin?treeId=" + mk.treeId,
    { method: "DELETE", headers: { "x-admin-key": "clave-local-prueba" } });
  const after = await (await fetch(LOCAL + "/api/admin",
    { headers: { "x-admin-key": "clave-local-prueba" } })).json();
  log(del.status === 200 && !after.trees.some(t => t.id === mk.treeId),
    "admin: eliminar árbol borra también sus regalos");

  // Info + sugerencias + compartir home + enlace copiable (22/12 noche)
  const sg = await fetch(LOCAL + "/api/suggest", { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "María", message: "¡Me encanta! 🎄" }) });
  const adm2 = await (await fetch(LOCAL + "/api/admin",
    { headers: { "x-admin-key": "clave-local-prueba" } })).json();
  log(sg.status === 200 && (adm2.suggestions || []).some(x => x.message.includes("Me encanta")),
    "sugerencias: se guarda y se ve en admin");
  const ph2 = await (await browser.newContext()).newPage();
  await ph2.goto(LOCAL + "/", { waitUntil: "networkidle" });
  log(await ph2.locator("#shareHome").isVisible(),
    "home: icono pequeño de compartir");
  await ph2.close();

  // Candado 25/12 + orden navbar (22/12 noche, pedido de ENGEL)
  envLocal.FAKE_NOW = Date.UTC(2026, 11, 22, 11, 0); // 22 dic Madrid
  const lk = await (await fetch(LOCAL + "/api/tree", { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Candado" }) })).json();
  const lg = await (await fetch(LOCAL + "/api/gift", { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ treeId: lk.treeId, owner: lk.owner, to: "Lucía",
      thanks: "SECRETO 25", object: "faro" }) })).json();
  const before = await (await fetch(LOCAL + "/api/gift?token=" +
    encodeURIComponent(lg.gift.token))).json();
  const tryOpen = await (await fetch(LOCAL + "/api/open", { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: lg.gift.token }) })).json();
  log(before.gift.locked === true && !JSON.stringify(before).includes("SECRETO 25") &&
    tryOpen.locked === true && tryOpen.openedAt === null,
    "antes del 25: carta bloqueada en servidor e intento no marca visto");
  // Emergente «Espera un poquito» (22/12 noche, captura de ENGEL):
  // al tocar su caja antes del 25 sale modal centrado, sin mensaje
  // duplicado en línea; cierra con «Vale, me espero» y tocando fuera.
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const pWait = await (await browser.newContext({ viewport: vp })).newPage();
    await pWait.goto(`${LOCAL}/?regalo=${encodeURIComponent(lg.gift.token)}`,
      { waitUntil: "networkidle" });
    await pWait.waitForSelector("#tapStatus", { timeout: 10000 });
    await tapGiftBox(pWait, 0);
    await pWait.waitForSelector(".modal-center #waitOk", { timeout: 5000 });
    const waitText = await pWait.locator(".modal-center .sheet").innerText();
    log(waitText.includes("Espera un poquito") &&
      waitText.includes("ya casi es 25 de diciembre") &&
      waitText.includes("Vale, me espero") &&
      (await pWait.locator("#tapStatus").innerText()).trim() === "" &&
      await pWait.locator("#letterBox .card").count() === 0 &&
      await pWait.locator(".letter").count() === 0,
      `antes del 25 (${vp.width}px): emergente con gracia, sin duplicado en línea ni carta`);
    if (vp.width < 600) {
      await pWait.screenshot({ path: "/tmp/arbol-espera-modal.png" });
      await pWait.click("#waitOk");
    } else {
      await pWait.mouse.click(24, 24); // tocar fuera, en el fondo
    }
    await pWait.waitForFunction(() => !document.querySelector(".modal-center"),
      null, { timeout: 5000 });
    log(true, `emergente se cierra (${vp.width < 600 ? "botón Vale, me espero" : "tocando fuera"})`);
    await pWait.close();
  }
  const stillLocked = await (await fetch(LOCAL + "/api/gift?token=" +
    encodeURIComponent(lg.gift.token))).json();
  log(stillLocked.gift.locked === true && !stillLocked.gift.openedAt,
    "tocar la caja y cerrar la emergente no marca 👀 visto");
  envLocal.FAKE_NOW = Date.UTC(2026, 11, 24, 23, 30); // 25 dic 00:30 Madrid
  const after25 = await (await fetch(LOCAL + "/api/gift?token=" +
    encodeURIComponent(lg.gift.token))).json();
  const open25 = await (await fetch(LOCAL + "/api/open", { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: lg.gift.token }) })).json();
  log(after25.gift.locked === false && after25.gift.thanks.includes("SECRETO 25") &&
    !!open25.openedAt, "desde el 25 (Madrid): se abre y marca 👀 ABIERTO");
  const pNav = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await pNav.goto(`${LOCAL}/?arbol=${lk.treeId}&llave=${lk.owner}`);
  await pNav.waitForSelector("#ownerNav");
  const navOrder = await pNav.$$eval("#ownerNav button", bs => bs.map(b => b.id));
  log(JSON.stringify(navOrder) === JSON.stringify(
    ["navHome", "navGifts", "navStyle", "navAdd", "navShare", "navKey", "navInfo"]),
    "navbar: Inicio · Regalos · Diseño · + centro · Compartir · Llave · Info");
  await pNav.close();
}

// Toque táctil real con temblor de dedo (bug ENGEL 22/12 noche): en
// móvil hacían falta hasta 5 toques; debe abrir a la primera, también
// el 25 con la carta de verdad. Tap vía CDP con desplazamiento ~15px.
{
  async function alignGift(pg, i) {
    await pg.evaluate(() => scrollTo(0, 0));
    await pg.waitForTimeout(250);
    for (let k = 0; k < 8; k++) {
      const { rot, ang } = await pg.evaluate(idx => ({
        rot: window.__treeRot(), ang: window.__giftAngles()[idx] }), i);
      let delta = ((ang - Math.PI / 2 - rot) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
      if (Math.abs(delta) < 0.07) break;
      const dx = Math.max(-170, Math.min(170, delta / 0.012));
      const tb = await pg.locator("#tree3d").boundingBox();
      const cx = tb.x + tb.width / 2, cy = tb.y + tb.height / 2;
      await pg.mouse.move(cx, cy); await pg.mouse.down();
      await pg.mouse.move(cx + dx, cy, { steps: 24 });
      await pg.mouse.move(cx + dx + Math.sign(dx) * 2, cy, { steps: 3 });
      await pg.mouse.up();
      await pg.waitForTimeout(420);
    }
  }
  async function fingerTap(pg, i) {
    const pos = await pg.evaluate(idx => window.__giftTapPos(idx), i);
    const cdp = await pg.context().newCDPSession(pg);
    const x = pos.x + 14, y = pos.y + 42; // cuerpo de la caja, no la etiqueta
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart",
      touchPoints: [{ x, y, id: 1 }] });
    await pg.waitForTimeout(90);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove",
      touchPoints: [{ x: x + 9, y: y + 12, id: 1 }] }); // temblor >9px
    await pg.waitForTimeout(70);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await pg.waitForTimeout(450);
  }
  const lk2 = await (await fetch(LOCAL + "/api/tree", { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Toque" }) })).json();
  const lg2 = await (await fetch(LOCAL + "/api/gift", { method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ treeId: lk2.treeId, owner: lk2.owner, to: "Dedo",
      thanks: "ABRE A LA PRIMERA", object: "faro" }) })).json();
  envLocal.FAKE_NOW = Date.UTC(2026, 11, 22, 11, 0); // antes del 25
  const ctxT = await browser.newContext({ viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true });
  const pT = await ctxT.newPage();
  await pT.goto(`${LOCAL}/?regalo=${encodeURIComponent(lg2.gift.token)}`,
    { waitUntil: "networkidle" });
  await pT.waitForSelector("#tapStatus", { timeout: 10000 });
  await alignGift(pT, 0);
  await fingerTap(pT, 0); // UN solo toque
  log(await pT.locator(".modal-center #waitOk").count() === 1,
    "móvil táctil: un toque con temblor abre «Espera un poquito» a la primera");
  await pT.tap("#waitOk");
  await pT.waitForTimeout(300);
  envLocal.FAKE_NOW = Date.UTC(2026, 11, 24, 23, 30); // 25 dic Madrid
  await pT.reload({ waitUntil: "networkidle" });
  await pT.waitForSelector("#tapStatus", { timeout: 10000 });
  await alignGift(pT, 0);
  await fingerTap(pT, 0); // UN solo toque el 25
  await pT.waitForTimeout(900);
  const opened = await (await fetch(
    `${LOCAL}/api/tree?id=${lk2.treeId}&owner=${lk2.owner}`)).json();
  log(await pT.locator(".letter").count() >= 1 && !!opened.gifts[0].openedAt,
    "móvil táctil el 25: un toque abre la carta y marca 👀 visto");
  // Girar arrastrando sigue funcionando (no se rompe con el arreglo)
  await pT.evaluate(() => scrollTo(0, 0));
  await pT.waitForTimeout(300);
  const rotA = await pT.evaluate(() => window.__treeRot());
  const tbT = await pT.locator("#tree3d").boundingBox();
  const cdpT = await ctxT.newCDPSession(pT);
  const sx = tbT.x + tbT.width / 2, sy = tbT.y + tbT.height / 2;
  await cdpT.send("Input.dispatchTouchEvent", { type: "touchStart",
    touchPoints: [{ x: sx, y: sy, id: 1 }] });
  for (let s = 1; s <= 10; s++) {
    await cdpT.send("Input.dispatchTouchEvent", { type: "touchMove",
      touchPoints: [{ x: sx + s * 14, y: sy, id: 1 }] });
    await pT.waitForTimeout(30);
  }
  await cdpT.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await pT.waitForTimeout(400);
  const rotB = await pT.evaluate(() => window.__treeRot());
  log(Math.abs(rotB - rotA) > 0.8, "móvil táctil: arrastrar sigue girando el árbol");
  await ctxT.close();
}

await browser.close(); server.close();
console.log(process.exitCode ? "RESULTADO: ROJO" : "RESULTADO: VERDE");
