// API de «Mi Árbol de Navidad» — árboles y regalos en KV, sin cuentas.
// El dueño se identifica con su enlace secreto (ownerToken). Cada regalo
// tiene un token imposible de adivinar: solo quien tiene el enlace lo abre.
const MAX_GIFTS = 30;
const MAX_PHOTO = 450000; // ~450 KB en base64, la foto ya viene reducida del móvil

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
function token(n = 24) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function clean(s, max) {
  return String(s ?? "").trim().slice(0, max);
}
const COLORS = ["dorado", "rojo", "azul", "rosa", "multicolor"];
const OBJECTS = ["taza","llave","brujula","faro","semilla","ancla","globo","paraguas",
  "corazon","estrella","casa","libro","guitarra","bici","sol","luna","puente","escudo",
  "vela","cohete","tren","bola","campana","reno"]; // los 4 últimos: legado
const STYLES = ["clasico","neon","cristal","lujo","nordico","pastel","arcilla","pixel"];
const BACKGROUNDS = ["minimal","casa","montana","belen","foto"];
// Foto subida (fondo propio o cuadro del dueño): ya reducida en el móvil.
function cleanPhoto(v) {
  if (typeof v !== "string") return undefined; // no tocar
  if (!v) return ""; // quitar
  return v.startsWith("data:image/") && v.length <= MAX_PHOTO ? v : null; // null = inválida
}
/* Apertura solo desde el 25 de diciembre (hora de España), validado en
   servidor: cambiar la fecha del móvil no salta el candado. Un regalo
   creado en temporada (octubre–24 dic) se abre el 25/12 de ese año a
   las 00:00 de Madrid (= 24/12 23:00 UTC, en invierno es UTC+1).
   Creado el 25–31 dic o fuera de temporada: se abre al momento.
   Ya abierto una vez, abierto para siempre. */
function nowMs(env) { return env.FAKE_NOW ? Number(env.FAKE_NOW) : Date.now(); }
function madridParts(ts) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid",
    year: "numeric", month: "numeric", day: "numeric" }).formatToParts(ts);
  const o = {}; for (const x of p) o[x.type] = Number(x.value);
  return o;
}
function unlockAtFor(gift, tree) {
  if (gift.openedAt || gift.example) return 0;
  const created = gift.created || tree?.created || 0;
  if (!created) return 0;
  const p = madridParts(created);
  if (p.month === 10 || p.month === 11 || (p.month === 12 && p.day < 25))
    return Date.UTC(p.year, 11, 24, 23, 0, 0); // 25/12 00:00 Madrid
  return created;
}
function giftLocked(env, gift, tree) {
  const unlockAt = unlockAtFor(gift, tree);
  return { locked: nowMs(env) < unlockAt, unlockAt };
}
function lookOf(tree) {
  return {
    background: BACKGROUNDS.includes(tree.background) ? tree.background : "minimal",
    backgroundPhoto: tree.backgroundPhoto || "",
    ownerPhoto: tree.ownerPhoto || "",
  };
}

async function getTree(env, id) {
  if (!id) return null;
  const raw = await env.KV.get("tree:" + id);
  return raw ? JSON.parse(raw) : null;
}
async function saveTree(env, tree) {
  await env.KV.put("tree:" + tree.id, JSON.stringify(tree));
}
function publicGift(g) {
  // Para el destinatario: jamás lleva hiddenNames (son tokens de otros
  // regalos; filtrarlos daría acceso a cartas ajenas).
  return {
    token: g.token, to: g.to, thanks: g.thanks, anecdote: g.anecdote,
    hope: g.hope, object: g.object, photo: g.photo || "", example: !!g.example,
    hideName: !!g.hideName,
  };
}
function ownerGift(env, g, tree) {
  // Solo para el dueño con su llave: incluye qué nombres no puede ver
  // ese destinatario (tokens de otros regalos de su propio árbol).
  return { ...publicGift(g), hiddenNames: Array.isArray(g.hiddenNames) ? g.hiddenNames : [],
    openedAt: g.openedAt || null, ...giftLocked(env, g, tree) };
}
function cleanHiddenNames(body, prev, tree) {
  const raw = Array.isArray(body.hiddenNames) ? body.hiddenNames
    : (Array.isArray(prev?.hiddenNames) ? prev.hiddenNames : []);
  const valid = new Set(tree.gifts.map((g) => g.token));
  if (prev?.token) valid.delete(prev.token); // su propio nombre, siempre visible para él
  return [...new Set(raw.filter((t) => typeof t === "string" && valid.has(t)))].slice(0, MAX_GIFTS);
}
function giftFromBody(body, prev, tree) {
  const photo = typeof body.photo === "string" ? body.photo : (prev?.photo || "");
  if (photo && (!photo.startsWith("data:image/") || photo.length > MAX_PHOTO)) return null;
  return {
    // Token nuevo con el árbol dentro (<treeId>.<secreto>): así crear
    // un regalo cuesta 1 escritura KV en vez de 2 (sin puntero aparte)
    // y abrirlo 1 lectura en vez de 2. Los tokens antiguos sin punto
    // siguen resolviéndose por su puntero gift:<token>.
    token: prev?.token || tree.id + "." + token(18),
    created: prev?.created || Date.now(),
    to: clean(body.to, 60),
    thanks: clean(body.thanks, 1200),
    anecdote: clean(body.anecdote, 1200),
    hope: clean(body.hope, 1200),
    object: OBJECTS.includes(body.object) ? body.object : "corazon",
    photo,
    example: !!body.example,
    hideName: !!body.hideName,
    hiddenNames: cleanHiddenNames(body, prev, tree),
    openedAt: prev?.openedAt || null, // primera apertura real (ver /api/open)
  };
}


/* ---------- Administración (solo ENGEL) ----------
   Protegida en servidor con la clave secreta ADMIN_KEY (variable
   secreta de Cloudflare Pages, nunca en el repo). Sin clave o con
   clave mala: 401 y no sale ningún dato. */
function adminOk(request, env) {
  const key = env.ADMIN_KEY || "";
  const given = request.headers.get("x-admin-key") || "";
  if (!key || given.length !== key.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}
async function allTrees(env) {
  const trees = [];
  let cursor;
  do {
    const page = await env.KV.list({ prefix: "tree:", cursor });
    for (const k of page.keys) {
      const raw = await env.KV.get(k.name);
      if (raw) { try { trees.push(JSON.parse(raw)); } catch {} }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return trees.sort((a, b) => (b.created || 0) - (a.created || 0));
}
function adminTree(env, tree) {
  return {
    id: tree.id, name: tree.name, created: tree.created || null,
    color: tree.color, style: tree.style || "clasico",
    background: tree.background || "minimal",
    ownedStyles: tree.ownedStyles || ["clasico"],
    hasBackgroundPhoto: !!tree.backgroundPhoto, hasOwnerPhoto: !!tree.ownerPhoto,
    gifts: (tree.gifts || []).map((g) => ({
      token: g.token, to: g.to, object: g.object, example: !!g.example,
      hideName: !!g.hideName, hasPhoto: !!g.photo,
      hiddenCount: Array.isArray(g.hiddenNames) ? g.hiddenNames.length : 0,
      openedAt: g.openedAt || null, ...giftLocked(env, g, tree),
      thanks: g.thanks, anecdote: g.anecdote, hope: g.hope,
    })),
  };
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]
  const route = parts[1] || "";
  const method = request.method;
  try {
    if (route === "tree" && method === "POST") {
      const body = await request.json().catch(() => ({}));
      const name = clean(body.name, 40);
      if (!name) return json({ error: "Pon tu nombre para crear tu árbol." }, 400);
      const bgPhoto = cleanPhoto(body.backgroundPhoto);
      const ownPhoto = cleanPhoto(body.ownerPhoto);
      if (bgPhoto === null || ownPhoto === null)
        return json({ error: "La foto es demasiado grande. Prueba con otra." }, 400);
      const tree = {
        id: token(9), owner: token(24), name,
        color: COLORS.includes(body.color) ? body.color : "dorado",
        style: STYLES.includes(body.style) ? body.style : "clasico",
        background: BACKGROUNDS.includes(body.background) ? body.background : "minimal",
        backgroundPhoto: bgPhoto || "", ownerPhoto: ownPhoto || "",
        ownedStyles: ["clasico"], gifts: [], created: Date.now(),
      };
      if (tree.background === "foto" && !tree.backgroundPhoto) tree.background = "minimal";
      await saveTree(env, tree);
      return json({ treeId: tree.id, owner: tree.owner, name: tree.name, color: tree.color,
        style: tree.style, ...lookOf(tree) });
    }
    if (route === "tree" && method === "GET") {
      const tree = await getTree(env, url.searchParams.get("id"));
      if (!tree) return json({ error: "Ese árbol no existe." }, 404);
      const owner = url.searchParams.get("owner");
      if (!owner) {
        // Vista pública del árbol (?arbol=<id> sin llave): solo nombres en
        // las cajitas. Sin tokens, sin cartas y sin fotos: cada caja se
        // abre únicamente con su enlace de regalo específico.
        // Nombre oculto: en público la caja solo dice «Para ti».
        return json({ treeId: tree.id, name: tree.name, color: tree.color, style: tree.style || "clasico",
          ...lookOf(tree), public: true,
          gifts: tree.gifts.map((g) => ({ to: g.hideName ? "Para ti" : g.to, object: g.object,
            example: !!g.example, hideName: !!g.hideName })) });
      }
      if (owner !== tree.owner)
        return json({ error: "Este enlace no es el de dueño de ese árbol." }, 403);
      return json({ treeId: tree.id, name: tree.name, color: tree.color, style: tree.style || "clasico",
        ...lookOf(tree),
        ownedStyles: [...new Set(["clasico", ...(tree.ownedStyles || []), tree.style || "clasico"])],
        gifts: tree.gifts.map((g) => ownerGift(env, g, tree)) });
    }
    if (route === "tree" && method === "PUT") {
      const body = await request.json().catch(() => ({}));
      const tree = await getTree(env, body.treeId);
      if (!tree) return json({ error: "Ese árbol no existe." }, 404);
      if (body.owner !== tree.owner)
        return json({ error: "Este enlace no es el de dueño de ese árbol." }, 403);
      if (STYLES.includes(body.style)) tree.style = body.style;
      if (COLORS.includes(body.color)) tree.color = body.color;
      if (BACKGROUNDS.includes(body.background)) tree.background = body.background;
      const bgPhoto = cleanPhoto(body.backgroundPhoto);
      const ownPhoto = cleanPhoto(body.ownerPhoto);
      if (bgPhoto === null || ownPhoto === null)
        return json({ error: "La foto es demasiado grande. Prueba con otra." }, 400);
      if (bgPhoto !== undefined) tree.backgroundPhoto = bgPhoto;
      if (ownPhoto !== undefined) tree.ownerPhoto = ownPhoto;
      if (tree.background === "foto" && !tree.backgroundPhoto) tree.background = "minimal";
      // Estilos comprados (pago simulado): persistentes en el árbol, se
      // activan directo sin volver a pasar por caja.
      const owned = new Set(["clasico", ...(tree.ownedStyles || []), tree.style || "clasico"]);
      if (Array.isArray(body.ownedStyles))
        for (const id of body.ownedStyles) if (STYLES.includes(id)) owned.add(id);
      tree.ownedStyles = [...owned];
      await saveTree(env, tree);
      return json({ ok: true, style: tree.style || "clasico", color: tree.color,
        ...lookOf(tree), ownedStyles: tree.ownedStyles });
    }
    if (route === "gift" && method === "GET") {
      const t = url.searchParams.get("token") || "";
      if (t === "ejemplo") {
        return json({ from: "quien te quiere", color: "dorado", style: "clasico",
          background: "minimal", backgroundPhoto: "", ownerPhoto: "",
          names: ["Papá", "Mamá", "Hermana", "Hermano", "Tía", "Abuela"], index: 1, gift: {
          token: "ejemplo", to: "Mamá", example: true, object: "faro", photo: "",
          thanks: "💛 Gracias por haber estado este año conmigo, un año más en la vida. Tu compañía hizo los días difíciles más ligeros y los buenos, todavía mejores.",
          anecdote: "😄 ¿Te acuerdas de aquella tarde que nos reímos hasta que nos dolió la barriga? Todavía me río solo de pensarlo. (Esto es un ejemplo: tu carta llevará tu anécdota de verdad.)",
          hope: "🌟 El próximo año quiero compartir contigo más ratos sin prisa. Sigue adelante, que yo sigo a tu lado. Sigamos juntos.",
        }});
      }
      let tree = null;
      if (t.includes(".")) {
        tree = await getTree(env, t.split(".")[0]); // token nuevo: 1 lectura
      } else {
        const raw = t ? await env.KV.get("gift:" + t) : null; // legado
        if (raw) tree = await getTree(env, JSON.parse(raw).treeId);
      }
      if (!tree) return json({ error: "Este regalo no existe o fue eliminado." }, 404);
      const gift = tree?.gifts.find((g) => g.token === t);
      if (!tree || !gift) return json({ error: "Este regalo no existe o fue eliminado." }, 404);
      // Solo etiquetas de las cajitas y cuál es la tuya: sin tokens ni
      // contenido de las demás cartas. Nombre oculto global = «Para ti»
      // para todos; y los nombres que el dueño ocultó PARA ESTE
      // destinatario (hiddenNames) también salen «Para ti» en su vista:
      // nunca recibe esos nombres. Su propio nombre, siempre visible.
      const hiddenForMe = new Set(Array.isArray(gift.hiddenNames) ? gift.hiddenNames : []);
      const { locked, unlockAt } = giftLocked(env, gift, tree);
      return json({ from: tree.name, color: tree.color, style: tree.style || "clasico",
        ...lookOf(tree),
        names: tree.gifts.map((x) => x.token === t ? x.to
          : (x.hideName || hiddenForMe.has(x.token)) ? "Para ti" : x.to),
        index: tree.gifts.findIndex((x) => x.token === t),
        // Antes del 25/12 el contenido de la carta ni siquiera sale del
        // servidor: no hay forma de leerla cambiando la fecha del móvil.
        gift: locked
          ? { token: gift.token, to: gift.to, object: gift.object,
              example: false, hideName: !!gift.hideName, locked: true, unlockAt }
          : { ...publicGift(gift), locked: false, unlockAt } });
    }
    if (route === "open" && method === "POST") {
      // Registro de apertura: el cliente lo llama SOLO cuando el
      // destinatario toca su caja y su carta se abre. Solo la PRIMERA
      // apertura escribe (1 escritura KV en la vida del regalo); las
      // reaperturas no gastan cuota ni cambian la fecha.
      const body = await request.json().catch(() => ({}));
      const t = clean(body.token, 200);
      if (!t || t === "ejemplo") return json({ ok: true, openedAt: null });
      let tree = null;
      if (t.includes(".")) {
        tree = await getTree(env, t.split(".")[0]);
      } else {
        const raw = await env.KV.get("gift:" + t); // legado
        if (raw) tree = await getTree(env, JSON.parse(raw).treeId);
      }
      const gift = tree?.gifts.find((g) => g.token === t);
      if (!tree || !gift) return json({ error: "Este regalo no existe o fue eliminado." }, 404);
      const { locked, unlockAt } = giftLocked(env, gift, tree);
      // Intento antes del 25/12: NO cuenta como visto, no escribe nada.
      if (locked) return json({ ok: false, locked: true, unlockAt, openedAt: null });
      if (!gift.openedAt) {
        gift.openedAt = nowMs(env);
        await saveTree(env, tree);
      }
      return json({ ok: true, openedAt: gift.openedAt });
    }
    if (route === "gift" && (method === "POST" || method === "PUT" || method === "DELETE")) {
      const body = method === "DELETE" ? {} : await request.json().catch(() => ({}));
      const treeId = method === "DELETE" ? url.searchParams.get("treeId") : body.treeId;
      const owner = method === "DELETE" ? url.searchParams.get("owner") : body.owner;
      const tree = await getTree(env, treeId);
      if (!tree) return json({ error: "Ese árbol no existe." }, 404);
      if (owner !== tree.owner) return json({ error: "Este enlace no es el de dueño de ese árbol." }, 403);
      if (method === "DELETE") {
        const t = url.searchParams.get("token") || "";
        const before = tree.gifts.length;
        tree.gifts = tree.gifts.filter((g) => g.token !== t);
        if (tree.gifts.length === before) return json({ error: "Ese regalo no existe." }, 404);
        await saveTree(env, tree);
        await env.KV.delete("gift:" + t);
        return json({ ok: true, gifts: tree.gifts.map((g) => ownerGift(env, g, tree)) });
      }
      if (method === "POST") {
        if (tree.gifts.length >= MAX_GIFTS)
          return json({ error: `Este árbol ya tiene ${MAX_GIFTS} regalos, el máximo.` }, 400);
        const gift = giftFromBody(body, null, tree);
        if (!gift) return json({ error: "La foto es demasiado grande. Prueba con otra." }, 400);
        if (!gift.to) return json({ error: "Pon el nombre de la persona." }, 400);
        tree.gifts.push(gift);
        await saveTree(env, tree); // 1 escritura: el token ya lleva el árbol
        return json({ gift: ownerGift(env, gift, tree), gifts: tree.gifts.map((g) => ownerGift(env, g, tree)) });
      }
      // PUT: editar
      const idx = tree.gifts.findIndex((g) => g.token === body.token);
      if (idx < 0) return json({ error: "Ese regalo no existe." }, 404);
      const gift = giftFromBody(body, tree.gifts[idx], tree);
      if (!gift) return json({ error: "La foto es demasiado grande. Prueba con otra." }, 400);
      if (!gift.to) return json({ error: "Pon el nombre de la persona." }, 400);
      tree.gifts[idx] = gift;
      await saveTree(env, tree);
      return json({ gift: ownerGift(env, gift, tree), gifts: tree.gifts.map((g) => ownerGift(env, g, tree)) });
    }
    if (route === "suggest" && method === "POST") {
      // Sugerencias/saludos al equipo creador (hoja Info del navbar).
      // Sin correo obligatorio. Anti-spam ligero: honeypot invisible,
      // límites de longitud y 1 escritura por envío.
      const body = await request.json().catch(() => ({}));
      if (clean(body.hp, 50)) return json({ ok: true }); // bot: silencio
      const message = clean(body.message, 1000);
      if (message.length < 2)
        return json({ error: "Escribe tu mensaje antes de enviar." }, 400);
      const id = Date.now() + "." + token(6);
      await env.KV.put("sugg:" + id, JSON.stringify({
        name: clean(body.name, 60), message, created: Date.now(),
      }));
      return json({ ok: true });
    }
    if (route === "admin") {
      if (!env.ADMIN_KEY) return json({ error: "Administración no configurada." }, 503);
      if (!adminOk(request, env)) return json({ error: "Clave incorrecta." }, 401);
      if (method === "GET") {
        const trees = await allTrees(env);
        const suggestions = [];
        {
          let cursor;
          do {
            const page = await env.KV.list({ prefix: "sugg:", cursor });
            for (const k of page.keys) {
              const raw = await env.KV.get(k.name);
              if (raw) { try { suggestions.push({ id: k.name.slice(5), ...JSON.parse(raw) }); } catch {} }
            }
            cursor = page.list_complete ? undefined : page.cursor;
          } while (cursor);
          suggestions.sort((a, b) => (b.created || 0) - (a.created || 0));
        }
        const gifts = trees.reduce((n, t) => n + (t.gifts || []).length, 0);
        const photos = trees.reduce((n, t) => n + (t.gifts || []).filter((g) => g.photo).length, 0);
        // Estimación de escrituras de hoy (UTC, cuando reinicia KV):
        // 1 por árbol creado hoy + 1 por regalo creado hoy. Ediciones y
        // cambios de diseño suman 1 cada uno y no se cuentan aquí: es
        // un suelo, no la cifra exacta de Cloudflare (que avisa por
        // email al 50%). Límite gratis: 1.000 escrituras/día.
        const day0 = new Date(); day0.setUTCHours(0, 0, 0, 0);
        const since = day0.getTime();
        const treesToday = trees.filter((t) => (t.created || 0) >= since).length;
        const giftsToday = trees.reduce((n, t) =>
          n + (t.gifts || []).filter((g) => (g.created || 0) >= since).length, 0);
        const openedToday = trees.reduce((n, t) =>
          n + (t.gifts || []).filter((g) => (g.openedAt || 0) >= since).length, 0);
        const suggToday = suggestions.filter((x) => (x.created || 0) >= since).length;
        const writesEst = treesToday + giftsToday + openedToday + suggToday;
        return json({ counters: { trees: trees.length, gifts, photos },
          usage: { treesToday, giftsToday, openedToday, suggToday, writesEst, writesLimit: 1000,
            writesPct: Math.round(writesEst / 10),
            alert: writesEst >= 800 ? "rojo" : writesEst >= 500 ? "ambar" : "verde" },
          suggestions, trees: trees.map((t) => adminTree(env, t)) });
      }
      if (method === "DELETE") {
        const suggId = url.searchParams.get("sugg") || "";
        if (suggId) {
          await env.KV.delete("sugg:" + suggId);
          return json({ ok: true, deleted: "suggestion" });
        }
        const treeId = url.searchParams.get("treeId") || "";
        const giftToken = url.searchParams.get("gift") || "";
        const tree = await getTree(env, treeId);
        if (!tree) return json({ error: "Ese árbol no existe." }, 404);
        if (giftToken) {
          const before = tree.gifts.length;
          tree.gifts = tree.gifts.filter((g) => g.token !== giftToken);
          if (tree.gifts.length === before) return json({ error: "Ese regalo no existe." }, 404);
          await saveTree(env, tree);
          await env.KV.delete("gift:" + giftToken);
          return json({ ok: true, deleted: "gift" });
        }
        for (const g of tree.gifts || []) await env.KV.delete("gift:" + g.token);
        await env.KV.delete("tree:" + tree.id);
        return json({ ok: true, deleted: "tree" });
      }
      return json({ error: "Método no permitido." }, 405);
    }
    return json({ error: "Ruta no encontrada." }, 404);
  } catch (e) {
    return json({ error: "Algo falló. Inténtalo otra vez." }, 500);
  }
}
