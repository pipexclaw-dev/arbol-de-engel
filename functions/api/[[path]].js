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

async function getTree(env, id) {
  if (!id) return null;
  const raw = await env.KV.get("tree:" + id);
  return raw ? JSON.parse(raw) : null;
}
async function saveTree(env, tree) {
  await env.KV.put("tree:" + tree.id, JSON.stringify(tree));
}
function publicGift(g) {
  return {
    token: g.token, to: g.to, thanks: g.thanks, anecdote: g.anecdote,
    hope: g.hope, object: g.object, photo: g.photo || "", example: !!g.example,
  };
}
function giftFromBody(body, prev) {
  const photo = typeof body.photo === "string" ? body.photo : (prev?.photo || "");
  if (photo && (!photo.startsWith("data:image/") || photo.length > MAX_PHOTO)) return null;
  return {
    token: prev?.token || token(18),
    to: clean(body.to, 60),
    thanks: clean(body.thanks, 1200),
    anecdote: clean(body.anecdote, 1200),
    hope: clean(body.hope, 1200),
    object: OBJECTS.includes(body.object) ? body.object : "corazon",
    photo,
    example: !!body.example,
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
      const tree = {
        id: token(9), owner: token(24), name,
        color: COLORS.includes(body.color) ? body.color : "dorado",
        style: STYLES.includes(body.style) ? body.style : "clasico",
        ownedStyles: ["clasico"], gifts: [], created: Date.now(),
      };
      await saveTree(env, tree);
      return json({ treeId: tree.id, owner: tree.owner, name: tree.name, color: tree.color, style: tree.style });
    }
    if (route === "tree" && method === "GET") {
      const tree = await getTree(env, url.searchParams.get("id"));
      if (!tree) return json({ error: "Ese árbol no existe." }, 404);
      const owner = url.searchParams.get("owner");
      if (!owner) {
        // Vista pública del árbol (?arbol=<id> sin llave): solo nombres en
        // las cajitas. Sin tokens, sin cartas y sin fotos: cada caja se
        // abre únicamente con su enlace de regalo específico.
        return json({ treeId: tree.id, name: tree.name, color: tree.color, style: tree.style || "clasico", public: true,
          gifts: tree.gifts.map((g) => ({ to: g.to, object: g.object, example: !!g.example })) });
      }
      if (owner !== tree.owner)
        return json({ error: "Este enlace no es el de dueño de ese árbol." }, 403);
      return json({ treeId: tree.id, name: tree.name, color: tree.color, style: tree.style || "clasico",
        ownedStyles: [...new Set(["clasico", ...(tree.ownedStyles || []), tree.style || "clasico"])],
        gifts: tree.gifts.map(publicGift) });
    }
    if (route === "tree" && method === "PUT") {
      const body = await request.json().catch(() => ({}));
      const tree = await getTree(env, body.treeId);
      if (!tree) return json({ error: "Ese árbol no existe." }, 404);
      if (body.owner !== tree.owner)
        return json({ error: "Este enlace no es el de dueño de ese árbol." }, 403);
      if (STYLES.includes(body.style)) tree.style = body.style;
      if (COLORS.includes(body.color)) tree.color = body.color;
      // Estilos comprados (pago simulado): persistentes en el árbol, se
      // activan directo sin volver a pasar por caja.
      const owned = new Set(["clasico", ...(tree.ownedStyles || []), tree.style || "clasico"]);
      if (Array.isArray(body.ownedStyles))
        for (const id of body.ownedStyles) if (STYLES.includes(id)) owned.add(id);
      tree.ownedStyles = [...owned];
      await saveTree(env, tree);
      return json({ ok: true, style: tree.style || "clasico", color: tree.color, ownedStyles: tree.ownedStyles });
    }
    if (route === "gift" && method === "GET") {
      const t = url.searchParams.get("token") || "";
      if (t === "ejemplo") {
        return json({ from: "quien te quiere", color: "dorado", style: "clasico",
          names: ["Papá", "Mamá", "Hermana", "Hermano", "Tía", "Abuela"], index: 1, gift: {
          token: "ejemplo", to: "Mamá", example: true, object: "faro", photo: "",
          thanks: "💛 Gracias por haber estado este año conmigo, un año más en la vida. Tu compañía hizo los días difíciles más ligeros y los buenos, todavía mejores.",
          anecdote: "😄 ¿Te acuerdas de aquella tarde que nos reímos hasta que nos dolió la barriga? Todavía me río solo de pensarlo. (Esto es un ejemplo: tu carta llevará tu anécdota de verdad.)",
          hope: "🌟 El próximo año quiero compartir contigo más ratos sin prisa. Sigue adelante, que yo sigo a tu lado. Sigamos juntos.",
        }});
      }
      const raw = t ? await env.KV.get("gift:" + t) : null;
      if (!raw) return json({ error: "Este regalo no existe o fue eliminado." }, 404);
      const ref = JSON.parse(raw);
      const tree = await getTree(env, ref.treeId);
      const gift = tree?.gifts.find((g) => g.token === t);
      if (!tree || !gift) return json({ error: "Este regalo no existe o fue eliminado." }, 404);
      // Solo nombres de las cajitas (ya públicos en el árbol) y cuál es la
      // tuya: sin tokens ni contenido de las demás cartas.
      return json({ from: tree.name, color: tree.color, style: tree.style || "clasico",
        names: tree.gifts.map((x) => x.to),
        index: tree.gifts.findIndex((x) => x.token === t),
        gift: publicGift(gift) });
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
        return json({ ok: true, gifts: tree.gifts.map(publicGift) });
      }
      if (method === "POST") {
        if (tree.gifts.length >= MAX_GIFTS)
          return json({ error: `Este árbol ya tiene ${MAX_GIFTS} regalos, el máximo.` }, 400);
        const gift = giftFromBody(body, null);
        if (!gift) return json({ error: "La foto es demasiado grande. Prueba con otra." }, 400);
        if (!gift.to) return json({ error: "Pon el nombre de la persona." }, 400);
        tree.gifts.push(gift);
        await saveTree(env, tree);
        await env.KV.put("gift:" + gift.token, JSON.stringify({ treeId: tree.id }));
        return json({ gift: publicGift(gift), gifts: tree.gifts.map(publicGift) });
      }
      // PUT: editar
      const idx = tree.gifts.findIndex((g) => g.token === body.token);
      if (idx < 0) return json({ error: "Ese regalo no existe." }, 404);
      const gift = giftFromBody(body, tree.gifts[idx]);
      if (!gift) return json({ error: "La foto es demasiado grande. Prueba con otra." }, 400);
      if (!gift.to) return json({ error: "Pon el nombre de la persona." }, 400);
      tree.gifts[idx] = gift;
      await saveTree(env, tree);
      return json({ gift: publicGift(gift), gifts: tree.gifts.map(publicGift) });
    }
    return json({ error: "Ruta no encontrada." }, 404);
  } catch (e) {
    return json({ error: "Algo falló. Inténtalo otra vez." }, 500);
  }
}
