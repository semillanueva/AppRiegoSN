/* ============================================================
   Bitácora Viveros — modo sin señal
   1. Registra el service worker (sw.js), que guarda los archivos de la
      app en el dispositivo para que abra sin señal.
   2. Guarda en el dispositivo (IndexedDB) la última copia de los datos
      y la cola de registros que no se pudieron enviar.
   3. Envía la cola cuando hay señal. Cada registro lleva su submission_id:
      si se envía dos veces, Supabase lo rechaza (23505) y no se duplica.
   ============================================================ */
(function () {
    'use strict';

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('No se pudo registrar sw.js', e); });
        });
    }

    // ---------------- IndexedDB (una tabla "kv": clave -> valor) ----------------
    var abierta = null;
    function db() {
        return abierta || (abierta = new Promise(function (ok, mal) {
            var r = indexedDB.open('bitacora-viveros', 1);
            r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
            r.onsuccess = function () { ok(r.result); };
            r.onerror = function () { mal(r.error); };
        }));
    }
    function leer(clave) {
        return db().then(function (d) {
            return new Promise(function (ok, mal) {
                var q = d.transaction('kv').objectStore('kv').get(clave);
                q.onsuccess = function () { ok(q.result); };
                q.onerror = function () { mal(q.error); };
            });
        });
    }
    function escribir(clave, valor) {
        return db().then(function (d) {
            return new Promise(function (ok, mal) {
                var t = d.transaction('kv', 'readwrite');
                if (valor === undefined) t.objectStore('kv').delete(clave); else t.objectStore('kv').put(valor, clave);
                t.oncomplete = function () { ok(); };
                t.onerror = function () { mal(t.error); };
            });
        });
    }

    // Los cambios a la cola van uno detrás de otro, para que dos no se pisen
    var turno = Promise.resolve();
    function enOrden(fn) { var p = turno.then(fn); turno = p.catch(function () {}); return p; }
    function colaDe(usuario) { return leer('cola:' + usuario).then(function (c) { return c || []; }); }

    function esSinSenal(err) {
        return !navigator.onLine || !!(err && /fetch|network|tiempo|timeout|load failed/i.test(err.message || String(err)));
    }
    // Una promesa que se rinde después de "ms" (señal muy débil)
    function conTiempo(promesa, ms) {
        return Promise.race([promesa, new Promise(function (_, mal) {
            setTimeout(function () { mal(new Error('Se acabó el tiempo de espera (señal débil)')); }, ms);
        })]);
    }

    window.Local = {
        esSinSenal: esSinSenal,
        conTiempo: conTiempo,
        // Última copia de los datos de un usuario
        guardarCache: function (usuario, copia) {
            return escribir('cache:' + usuario, copia).then(function () { return escribir('ultimoUsuario', usuario); });
        },
        leerCache: function (usuario) { return leer('cache:' + usuario); },
        ultimoUsuario: function () { return leer('ultimoUsuario'); },
        // Al salir se borra la copia (la cola tiene que estar vacía)
        borrarUsuario: function (usuario) {
            return escribir('cache:' + usuario, undefined).then(function () { return escribir('ultimoUsuario', undefined); });
        },
        // Cola de registros sin enviar
        cola: colaDe,
        encolar: function (usuario, tabla, fila) {
            return enOrden(function () {
                return colaDe(usuario).then(function (c) {
                    c.push({ tabla: tabla, fila: fila, creado: new Date().toISOString(), error: '' });
                    return escribir('cola:' + usuario, c);
                });
            });
        },
        // Envía la cola en orden. alEnviar(tabla, filaGuardada) se llama por cada registro que ya está en Supabase.
        // Devuelve { enviados, quedan, error }.
        enviar: function (sb, usuario, alEnviar) {
            return enOrden(function () {
                return colaDe(usuario).then(function (c) {
                    var enviados = 0, error = '', quedan = c.slice();
                    function siguiente() {
                        if (!quedan.length) return fin();
                        var it = quedan[0];
                        return conTiempo(sb.from(it.tabla).insert(it.fila).select().single(), 20000).then(function (res) {
                            if (!res.error) return listo(res.data);
                            if (res.error.code === '23505') {
                                // Ya había llegado antes: se trae la fila guardada
                                return sb.from(it.tabla).select('*').eq('submission_id', it.fila.submission_id).maybeSingle().then(function (r2) {
                                    return listo(r2.data);
                                });
                            }
                            if (esSinSenal(res.error)) return fin();
                            // Otro error (permiso, vivero desactivado…): se queda en la cola con su mensaje y se sigue con el resto
                            it.error = res.error.message; error = res.error.message;
                            quedan.push(quedan.shift());
                            return ++intentos < c.length ? siguiente() : fin();
                        }, function () { return fin(); });
                        function listo(fila) {
                            quedan.shift(); enviados++;
                            if (fila) alEnviar(it.tabla, fila);
                            return siguiente();
                        }
                    }
                    var intentos = 0;
                    function fin() {
                        return escribir('cola:' + usuario, quedan).then(function () {
                            return { enviados: enviados, quedan: quedan.length, error: error };
                        });
                    }
                    return siguiente();
                });
            });
        }
    };
})();