/* ============================================================
   Bitácora Viveros — service worker (abrir la app sin señal)
   - Archivos de la app: primero la red (para tener siempre la versión
     publicada); si no hay señal o tarda más de 4 s, la copia guardada.
   - Librerías externas (Supabase, Excel, fuentes): la copia guardada.
   - Supabase (datos y sesión): siempre la red, nunca se guarda aquí.
   ============================================================ */
var CACHE = 'bitacora-1';   // súbelo solo si cambias este archivo
var PROPIOS = ['./', 'index.html', 'styles.css', 'config.js', 'local.js', 'datos.js', 'app.js',
    'manifest.webmanifest', 'icono-192.png', 'icono-512.png'];
var EXTERNOS = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
    'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'];

self.addEventListener('install', function (e) {
    e.waitUntil(caches.open(CACHE).then(function (c) {
        return c.addAll(PROPIOS).then(function () {
            return Promise.all(EXTERNOS.map(function (u) {
                return fetch(u).then(function (r) { if (r.ok) return c.put(u, r); }).catch(function () {});
            }));
        });
    }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
    e.waitUntil(caches.keys().then(function (nombres) {
        return Promise.all(nombres.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); }));
});

function guardar(req, res) {
    if (res && res.ok) { var copia = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copia); }); }
    return res;
}

self.addEventListener('fetch', function (e) {
    var req = e.request, url = new URL(req.url);
    if (req.method !== 'GET' || /supabase\.co$/.test(url.hostname)) return;   // datos y sesión: siempre la red

    if (url.origin === self.location.origin) {
        // Archivos de la app: red primero (con 4 s de espera), si no la copia guardada
        e.respondWith(new Promise(function (ok) {
            var resuelto = false;
            function deCache() {
                return caches.match(req).then(function (r) { return r || caches.match(req, { ignoreSearch: true }); })
                    .then(function (r) { return r || (req.mode === 'navigate' ? caches.match('./') : null); });
            }
            var espera = setTimeout(function () {
                deCache().then(function (r) { if (r && !resuelto) { resuelto = true; ok(r); } });
            }, 4000);
            fetch(req).then(function (res) {
                clearTimeout(espera); guardar(req, res);
                if (!resuelto) { resuelto = true; ok(res); }
            }).catch(function () {
                clearTimeout(espera);
                deCache().then(function (r) { if (!resuelto) { resuelto = true; ok(r || Response.error()); } });
            });
        }));
        return;
    }

    // Librerías y fuentes: copia guardada primero; si no hay, la red (y se guarda)
    e.respondWith(caches.match(req).then(function (r) {
        return r || fetch(req).then(function (res) { return guardar(req, res); });
    }));
});