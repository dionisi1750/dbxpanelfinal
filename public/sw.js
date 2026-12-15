// Service worker mínimo: permite instalar la mini página en el celular.
// No guarda nada en caché: siempre se ve la versión más nueva.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
