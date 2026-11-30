/* Service worker mínimo: deixa o app instalável e abre mais rápido.
   Guarda só o "casco" (arquivos do app, mesma origem). NUNCA guarda respostas do Supabase
   (dados de entregas são pessoais) — qualquer outro domínio passa direto pela rede. */
const V = 'fenix-v1';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {                          // página: rede primeiro, cópia se estiver sem sinal
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(V).then((x) => x.put('/', c)); return r; }).catch(() => caches.match('/')));
    return;
  }
  if (u.pathname.startsWith('/assets/') || /\.(png|webp|woff2?|glb)$/.test(u.pathname)) {   // arquivos com hash: cache primeiro
    e.respondWith(caches.match(e.request).then((c) => c || fetch(e.request).then((r) => { const k = r.clone(); caches.open(V).then((x) => x.put(e.request, k)); return r; })));
  }
});
