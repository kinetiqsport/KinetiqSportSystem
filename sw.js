// Kinetiq · service worker mínimo.
// Hace la plataforma instalable en el celular/PC. A propósito NO guarda en caché ni datos
// de pacientes ni páginas: todo se pide siempre a la red (la información clínica no queda en el equipo).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* sin caché: el navegador resuelve la petición normalmente */ });
