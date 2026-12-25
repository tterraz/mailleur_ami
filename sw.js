// Application gardee sur l'appareil, pour marcher hors ligne. VERSION est ecrite par publier.sh (empreinte de la page) :
// une page changee est chargee en arriere-plan et sert au lancement suivant.
const VERSION = "mailleur_ami-40d7b93f8eda";
const PAGE = ["./", "manifest.webmanifest", "icone-192.png", "icone-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION)
  .then((c) => c.addAll(PAGE.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
// Squalandes et l'ancienne adresse (mailleur_ami_app, « mailleur-ami- ») sont a la meme origine : n'effacer que ses propres caches.
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((k) => Promise.all(k.filter((n) => n.startsWith("mailleur_ami-") && n !== VERSION).map((n) => caches.delete(n))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const asked = e.request.mode === "navigate" ? new URL("./", self.registration.scope).href : e.request;
  e.respondWith(caches.open(VERSION).then((c) => c.match(asked)).then((r) => r ?? fetch(e.request)));
});
