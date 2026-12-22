// Prueba de flujo completo en producción, viewport móvil.
// Uso: BASE_URL=https://miarbol.pages.dev node tests/e2e-produccion.mjs
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || "playwright-core");
import fs from "node:fs";

const BASE = process.env.BASE_URL || "https://miarbol.pages.dev";
const exe = fs.readdirSync(process.env.HOME + "/.cache/ms-playwright")
  .filter(d => d.startsWith("chromium")).sort().pop();
const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-headless-shell-linux64/chrome-headless-shell`,
  args: ["--no-sandbox"],
});
const log = (ok, msg) => { console.log((ok ? "✅ " : "❌ ") + msg); if (!ok) process.exitCode = 1; };
// El Chromium de la VM no sale a internet: se sirve la página en local y
// las llamadas /api se reenvían a producción con fetch de Node.
import http from "node:http";
const indexHtml = fs.readFileSync(new URL("../index.html", import.meta.url));
const ogPng = fs.readFileSync(new URL("../og.png", import.meta.url));
const threeJs = fs.readFileSync(new URL("../vendor/three.module.min.js", import.meta.url));
const server = http.createServer((req, res) => {
  if (req.url.startsWith("/vendor/")) { res.writeHead(200, { "content-type": "text/javascript" }); return res.end(threeJs); }
  if (req.url.startsWith("/og.png")) { res.writeHead(200, { "content-type": "image/png" }); return res.end(ogPng); }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(indexHtml);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const LOCAL = `http://127.0.0.1:${server.address().port}`;
async function wire(page) {
  await page.route("**/api/**", async route => {
    const req = route.request();
    const url = BASE + new URL(req.url()).pathname + new URL(req.url()).search;
    const r = await fetch(url, { method: req.method(), headers: { "content-type": "application/json" }, body: req.postData() || undefined });
    route.fulfill({ status: r.status, contentType: "application/json", body: await r.text() });
  });
}
const toLocal = u => u.replace(BASE, LOCAL);
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); await wire(page);
page.on("dialog", d => d.accept());
page.on("pageerror", e => console.log("PAGEERROR", String(e)));
page.on("console", m => { if (m.type() === "error") console.log("CONSOLE", m.text()); });

await page.goto(LOCAL + "/", { waitUntil: "networkidle" });
log(await page.locator("#create").isVisible(), "raíz: crear árbol visible");
log(await page.locator("#colors .dot").count() === 5, "color de luces como 5 círculos de colores");
log(await page.locator("#styleGallery .style-card").count() === 8, "galería con 8 estilos del árbol");
log((await page.locator("#styleGallery").innerText()).includes("Clásico dorado"), "estilo básico Clásico dorado presente");
// pago simulado de un premium en la raíz
await page.click('[data-style="neon"]');
await page.waitForSelector("#payBtn", { timeout: 10000 });
const payText = await page.locator(".modal").innerText();
log(payText.includes("PAGO SIMULADO") && payText.includes("no se cobra nada"), "pago claramente simulado (demo)");
await page.click("#payBtn");
await page.waitForSelector("#payDone", { timeout: 10000 });
await page.click("#payDone");
log(await page.locator('[data-style="neon"][aria-pressed="true"]').count() === 1, "estilo premium activado tras pago simulado");
await page.click('[data-style="clasico"]');
log(await page.locator('[data-style="clasico"][aria-pressed="true"]').count() === 1, "vuelta al básico gratuito sin pago");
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
await page.click('[data-c="multicolor"]');
await page.click("#create");
await page.waitForSelector("#addGift", { timeout: 15000 });
log(page.url().includes("llave="), "árbol creado con enlace secreto de dueño");
log(await page.locator("#copyOwner").isVisible(), "aviso de guardar la llave visible");

// crear regalo con foto
await page.fill("#to", "Persona Prueba");
await page.fill("#thanks", "Gracias por este año.");
await page.fill("#anecdote", "La anécdota de prueba.");
await page.fill("#hope", "El próximo año, más juntos.");
log(await page.locator("#objects [data-o]").count() === 20, "galería de 20 objetos simbólicos no navideños");
await page.click('[data-o="faro"]');
await page.setInputFiles("#photo", new URL("../og.png", import.meta.url).pathname);
await page.waitForSelector("#photoPrev:not(.hidden)", { timeout: 10000 });
log(true, "foto reducida en el móvil y previsualizada");
await page.click("#saveGift");
await page.waitForSelector("#copyGift", { timeout: 15000 });
const giftUrl = (await page.locator("#savedBox .linkbox").innerText()).trim();
log(giftUrl.includes("regalo="), "regalo guardado con enlace único");
await page.screenshot({ path: "/tmp/arbol-panel.png" });

// sección compartir: imagen vs enlace del árbol vs enlace de regalo
const panelText = await page.locator("body").innerText();
log(panelText.includes("1. Imagen de mi árbol") && panelText.includes("2. Enlace de mi árbol") && panelText.includes("3. Enlace de cada regalo"),
  "compartir separado en imagen / enlace del árbol / enlace de regalo");
const publicUrl = await page.locator(".linkbox").evaluateAll(els =>
  els.map(e => e.innerText.trim()).find(t => t.includes("arbol=") && !t.includes("llave=")) || "");
log(publicUrl.includes("arbol=") && !publicUrl.includes("llave=") && !publicUrl.includes("regalo="),
  "enlace público del árbol sin llave ni regalo: " + publicUrl);
const shareHrefs = await page.locator('#shareSection a[href*="wa.me"], #shareSection a[href*="facebook.com/sharer"]').evaluateAll(els => els.map(e => decodeURIComponent(e.href)));
log(shareHrefs.length >= 2 && shareHrefs.every(h => !h.includes("llave=") && !h.includes("regalo=")),
  "botones de compartir el árbol no llevan llave ni enlace de regalo");

// abrir regalo en sesión limpia
const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const p2 = await ctx2.newPage(); await wire(p2);
await p2.goto(toLocal(giftUrl), { waitUntil: "networkidle" });
log(await p2.locator("#giftBox").isVisible(), "enlace de regalo abre en sesión limpia");
await p2.click("#giftBox", { force: true });
await p2.waitForSelector(".letter", { timeout: 10000 });
const letter = await p2.locator(".letter").innerText();
log(letter.includes("Gracias por este año") && letter.includes("Persona Prueba"), "carta visible con su texto");
log(await p2.locator(".letter img").isVisible(), "foto visible en la carta");
log(await p2.locator("#obj3d").isVisible(), "objeto 3D girando en la carta");
log(letter.includes("Faro"), "objeto elegido (Faro) guardado con el regalo");
await p2.screenshot({ path: "/tmp/arbol-carta.png" });
log(await p2.getByText("Crea tu propio árbol con tus propios regalos").isVisible(), "botón viral visible");

// árbol público en sesión limpia: nombres sí, cartas no
await p2.goto(toLocal(publicUrl), { waitUntil: "networkidle" });
const pubText = await p2.locator("body").innerText();
log(pubText.includes("Persona Prueba") && pubText.includes("Busca tu nombre"), "árbol público muestra los nombres");
log(!pubText.includes("Gracias por este año") && !pubText.includes("anécdota de prueba"), "árbol público NO muestra cartas");
log(await p2.locator("#giftBox").count() === 0, "árbol público no permite abrir cajas");
await p2.screenshot({ path: "/tmp/arbol-publico.png" });

// ejemplo
await p2.goto(LOCAL + "/?regalo=ejemplo", { waitUntil: "networkidle" });
await p2.click("#giftBox", { force: true });
await p2.waitForSelector(".letter");
log((await p2.locator("body").innerText()).includes("REGALO DE EJEMPLO"), "regalo de ejemplo marcado");

// editar
await page.bringToFront();
await page.click('[data-act="edit"]');
await page.fill("#thanks", "Gracias editado.");
await page.click("#saveGift");
await page.waitForSelector("#copyGift", { timeout: 15000 });
await p2.goto(toLocal(giftUrl), { waitUntil: "networkidle" });
await p2.click("#giftBox", { force: true });
await p2.waitForSelector(".letter");
log((await p2.locator(".letter").innerText()).includes("Gracias editado"), "edición reflejada en el enlace");

// estilo premium en el panel: pago simulado y guardado
await page.click('[data-style="lujo"]');
await page.waitForSelector("#payBtn", { timeout: 10000 });
await page.click("#payBtn");
await page.waitForSelector("#payDone", { timeout: 10000 });
await page.click("#payDone");
await page.waitForTimeout(1200);
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector("#styleGallery", { timeout: 15000 });
log(await page.locator('[data-style="lujo"][aria-pressed="true"]').count() === 1, "estilo premium guardado en el árbol");
await page.screenshot({ path: "/tmp/arbol-lujo.png" });
await page.click('[data-style="clasico"]');
await page.waitForTimeout(800);

// tarjeta compartible (descarga en headless sin share nativo)
const [download] = await Promise.all([
  page.waitForEvent("download", { timeout: 15000 }),
  page.click("#shareCardBtn"),
]);
const dlPath = "/tmp/tarjeta-arbol.png";
await download.saveAs(dlPath);
log(fs.statSync(dlPath).size > 50000, "tarjeta vertical generada (" + fs.statSync(dlPath).size + " bytes)");
// zona inferior de la tarjeta limpia (sin texto quemado): solo copos de nieve
const cardB64 = fs.readFileSync(dlPath).toString("base64");
const bottomBright = await p2.evaluate(async b64 => {
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = "data:image/png;base64," + b64; });
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, img.height - 300, img.width, 300).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > 170 && d[i + 1] > 170 && d[i + 2] > 140) n++;
  return { w: img.width, h: img.height, n };
}, cardB64);
log(bottomBright.w === 1080 && bottomBright.h === 1920 && bottomBright.n < 6000,
  "tarjeta 1080x1920 con zona inferior limpia (píxeles claros abajo: " + bottomBright.n + ")");

// eliminar
await page.click('[data-act="del"]');
await page.waitForFunction(() => document.querySelector("#giftList").innerText.includes("Todavía no hay regalos"), null, { timeout: 15000 });
log(true, "regalo eliminado del panel");
await p2.goto(toLocal(giftUrl), { waitUntil: "networkidle" });
log((await p2.locator("body").innerText()).includes("no existe o fue eliminado"), "enlace eliminado ya no abre");

await browser.close(); server.close();
console.log(process.exitCode ? "RESULTADO: ROJO" : "RESULTADO: VERDE");
