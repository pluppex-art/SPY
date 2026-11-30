/* S.P.Y. — service worker.
 *
 * Regras (multi-tenant, dados de clientes):
 *  - NUNCA guarda /api nem qualquer resposta autenticada: só o "casco" do app (HTML, JS, CSS, ícones).
 *  - HTML (navegação): rede primeiro, para sempre pegar a versão nova do deploy; sem rede, página offline.
 *  - /assets/* (nome com hash, imutável): cache primeiro.
 *  - Push: recebe e mostra notificações; o clique abre a URL enviada (só do mesmo domínio).
 */
// O sufixo do VERSION é trocado a cada build (ver buildIdPlugin em vite.config.ts): cada deploy tem seu próprio cache,
// e o "activate" abaixo apaga os caches de versões anteriores (assets antigos não se acumulam).
const VERSION = "spy-__BUILD_ID__";
const SHELL_CACHE = `${VERSION}-shell`;
const ASSET_CACHE = `${VERSION}-assets`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/pwa-192.png", "/pwa-512.png", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // Supabase, WAHA, Google etc.: direto na rede
  if (url.pathname.startsWith("/api/")) return;                // dados de clientes: nunca em cache

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit && !isHtml(hit)) return hit;
        const res = await fetch(req);
        // O rewrite da Vercel devolve index.html (200) para chunk inexistente: nunca guardar HTML em /assets/.
        if (res.ok && !isHtml(res)) cache.put(req, res.clone());
        return res;
      }),
    );
  }
});

function isHtml(res) {
  return (res.headers.get("content-type") || "").toLowerCase().includes("text/html");
}

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

// Um sinal por tipo de aviso: é o que dá para "animar" na tela bloqueada (o desenho da notificação é do aparelho).
const SINAIS = [
  [/levantou a m[aã]o/i, "🙋"], [/pediu para n[aã]o/i, "🕵️"], [/aurora chamou|repescagem/i, "🔔"], [/esperando resposta|\bsla\b/i, "⏰"],
  [/reuni/i, "📅"], [/tarefa/i, "📝"], [/venda|proposta aceita|pagamento/i, "🎉"], [/lead.*frio/i, "❄️"], [/lead.*quente/i, "🔥"], [/desconectad/i, "⚠️"],
];
// A Apple cancela a inscrição de quem recebe push e não mostra notificação: no iPhone sempre mostramos.
const DA_APPLE = /iphone|ipad|ipod/i.test(self.navigator.userAgent);

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  const title = data.title || "S.P.Y.";
  const sinal = (SINAIS.find(([r]) => r.test(title)) || [null, "🕵️"])[1];
  event.waitUntil(
    // No computador e no Android, com o app aberto e visível, o pop-up interno já mostrou o aviso: não duplica.
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      if (!data.test && !DA_APPLE && list.some((c) => c.visibilityState === "visible")) return;
      return self.registration.showNotification(`${sinal} ${title}`, {
        body: data.body || "",
        icon: "/pwa-192.png",
        badge: "/pwa-192.png",
        tag: data.tag,
        renotify: !!data.tag,
        vibrate: [120, 60, 120],
        actions: [{ action: "abrir", title: "Abrir" }, { action: "depois", title: "Depois" }],
        data: { url: data.url || "/app/dashboard", aviso: { titulo: title, descricao: data.body || "" } },
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "depois") return;
  const dados = event.notification.data || {};
  const target = new URL(dados.url || "/app/dashboard", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      // App aberto: ele mesmo troca de tela e mostra o pop-up animado, sem recarregar.
      const noApp = list.find((c) => "focus" in c && new URL(c.url).pathname.startsWith("/app"));
      if (noApp && dados.aviso) {
        noApp.postMessage({ tipo: "spy-abrir", url: target.pathname + target.search, ...dados.aviso });
        return noApp.focus();
      }
      if (dados.aviso) target.searchParams.set("aviso", JSON.stringify(dados.aviso));
      const aberta = list.find((c) => "focus" in c);
      if (aberta) return aberta.navigate(target.href).then(() => aberta.focus());
      return self.clients.openWindow(target.href);
    }),
  );
});
