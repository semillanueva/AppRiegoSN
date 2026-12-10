/* ============================================================
   Bitácora Viveros — conexión con Supabase (fase 1)
   1. Pide correo y contraseña (o la contraseña nueva si viene de
      una invitación o de "¿Olvidaste tu contraseña?").
   2. Carga los datos reales y arma window.DATA con la misma forma
      que tenía data.js, para que app.js funcione igual.
   3. Arranca app.js.
   ============================================================ */
(function () {
    'use strict';

    var CFG = window.CONFIG;
    var sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    var vista = document.getElementById('view');
    var nombres = {};   // user_id -> nombre, para mostrar quién anuló o corrigió
    // Si el enlace del correo es una invitación o recuperación, primero se pide la contraseña nueva
    var vieneDeCorreo = /type=(recovery|invite)/.test(location.hash);
    // Versión publicada: la toma del ?v= con que index.html carga este archivo y se la pasa a app.js
    var VERSION = ((document.currentScript && document.currentScript.src || '').match(/[?&]v=([^&]+)/) || [])[1] || '';

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function dos(n) { return String(n).padStart(2, '0'); }

    // Fecha y hora de Supabase (en UTC) -> hora local del dispositivo, ej. 2026-12-02T14:55:00-06:00
    function marcaLocal(ts) {
        if (!ts) return null;
        var d = new Date(ts), off = -d.getTimezoneOffset(), a = Math.abs(off);
        return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()) + 'T' +
            dos(d.getHours()) + ':' + dos(d.getMinutes()) + ':' + dos(d.getSeconds()) +
            (off >= 0 ? '+' : '-') + dos(Math.floor(a / 60)) + ':' + dos(a % 60);
    }

    // Texto del cambio en una aplicación PARCIAL, armado con las columnas reales
    function textoCambioBD(r) {
        if (!r.cambio_algo) return '';
        var partes = ['Cambió ' + String(r.cambio_algo).toLowerCase()];
        if (r.dosis_aplicada) partes.push('dosis aplicada: ' + r.dosis_aplicada);
        if (r.producto_no_aplicado) partes.push('no se aplicó ' + r.producto_no_aplicado);
        if (r.producto_aplicado) partes.push('se aplicó ' + r.producto_aplicado);
        return partes.join(' · ');
    }

    // Filas de la base de datos -> forma que usa app.js
    function comunes(r) {
        return {
            id: r.id,
            submission_id: r.submission_id || ('bd-' + r.id),
            vivero_id: r.vivero_id,
            marca_temporal: marcaLocal(r.marca_temporal),
            responsable: r.responsable || '',
            observaciones: r.observaciones || '',
            razon_no: r.razon_no || '',
            anulado: !!r.anulado,
            motivo_anulacion: r.motivo_anulacion || '',
            anulado_por: r.anulado_por ? (nombres[r.anulado_por] || 'otro usuario') : '',
            anulado_en: marcaLocal(r.anulado_en)
        };
    }
    function mapRiego(r) {
        return Object.assign(comunes(r), {
            fecha_riego: r.fecha_riego, riego_efectivo: r.riego_efectivo, tipo_riego: r.tipo_riego || ''
        });
    }
    function mapAplicacion(r) {
        return Object.assign(comunes(r), {
            num_aplicacion: r.num_aplicacion, realizado: r.realizado, fecha_real: r.fecha_real,
            cambio: textoCambioBD(r), cambio_algo: r.cambio_algo || '', dosis_aplicada: r.dosis_aplicada || '',
            producto_no_aplicado: r.producto_no_aplicado || '', producto_aplicado: r.producto_aplicado || '',
            extra_etapa: r.etapa_extra || '', extra_producto: r.producto_extra || '', extra_dosis: r.dosis_extra || ''
        });
    }

    function mapVivero(v) {
        return { id: v.id, nombre: v.nombre, tipo: v.tipo || '', lugar: v.lugar, temporada: v.temporada,
            fecha_siembra: v.fecha_siembra, activo: v.activo, study_dbid: v.study_dbid };
    }

    // Supabase entrega máximo 1000 filas por consulta: se piden por páginas
    function traerTodo(tabla, orden) {
        var todas = [], tam = 1000;
        function pagina(desde) {
            return sb.from(tabla).select('*').order(orden || 'id').range(desde, desde + tam - 1).then(function (res) {
                if (res.error) throw res.error;
                todas = todas.concat(res.data);
                return res.data.length === tam ? pagina(desde + tam) : todas;
            });
        }
        return pagina(0);
    }

    // Filas de plan -> un plan por lugar y temporada, como en el diseño.
    // plan_historial guarda cada plan reemplazado (todas sus filas con la misma hora): cada hora es una versión anterior.
    function filaPlan(f) {
        return { num: f.num, dds_inicio: f.dds_inicio, dds_fin: f.dds_fin, dds_ventana: f.dds_ventana || '',
            etapa: f.etapa || '', categoria: f.categoria || '', producto: f.producto || '', dosis: f.dosis || '',
            observacion: f.observacion || '' };
    }
    function porNumero(a, b) { return a.num - b.num; }
    function armarPlanes(filas, historial) {
        var porClave = {};
        function plan(f) {
            var k = f.lugar + '|' + f.temporada;
            return porClave[k] || (porClave[k] = { id: k, tipo: 'aplicaciones', lugar: f.lugar, temporada: f.temporada,
                version: 1, estado: 'vigente', nota: '', filas: [], anteriores: {} });
        }
        filas.forEach(function (f) { plan(f).filas.push(filaPlan(f)); });
        (historial || []).forEach(function (f) {
            var p = plan(f), a = p.anteriores;
            (a[f.archivado_en] = a[f.archivado_en] || []).push(filaPlan(f));
        });
        var lista = [];
        Object.keys(porClave).forEach(function (k) {
            var p = porClave[k], fechas = Object.keys(p.anteriores).sort();
            fechas.forEach(function (fecha, i) {
                var m = marcaLocal(fecha);
                lista.push({ id: k + '|' + fecha, tipo: 'aplicaciones', lugar: p.lugar, temporada: p.temporada, version: i + 1, estado: 'reemplazado',
                    nota: 'Reemplazado el ' + m.slice(8, 10) + '/' + m.slice(5, 7) + '/' + m.slice(0, 4) + ' · ' + p.anteriores[fecha].length + ' aplicaciones',
                    filas: p.anteriores[fecha].sort(porNumero) });
            });
            delete p.anteriores;
            if (p.filas.length) {
                p.version = fechas.length + 1;
                p.filas.sort(porNumero);
                p.nota = p.filas.length + ' aplicaciones';
                lista.push(p);
            }
        });
        return lista;
    }
    // Plan vigente + historial (se usa al entrar y después de publicar un plan)
    function cargarPlanes() {
        return Promise.all([traerTodo('plan'), traerTodo('plan_historial', 'archivado_en')]).then(function (r) {
            return armarPlanes(r[0], r[1]);
        });
    }

    // ---------------- Sincronización con BMS ----------------
    // Estado actual de cada vivero (su resultado más reciente), la última corrida y las últimas 7 noches
    var SYNC_VACIO = { corrida: null, resultados: [], noches: [], enCurso: false };
    function cargarSync() {
        return sb.from('sync_corridas').select('*').order('inicio', { ascending: false }).limit(40).then(function (rc) {
            if (rc.error) throw rc.error;
            if (!rc.data.length) return SYNC_VACIO;
            var ids = rc.data.map(function (c) { return c.id; });
            return sb.from('sync_resultados').select('*').in('corrida_id', ids).order('id', { ascending: false }).limit(2000).then(function (rr) {
                if (rr.error) throw rr.error;
                return armarSync(rc.data, rr.data);
            });
        });
    }
    function armarSync(corridas, filas) {
        var porVivero = {}, porCorrida = {}, inicioDe = {};
        corridas.forEach(function (c) { inicioDe[c.id] = c.inicio; });
        filas.forEach(function (f) {   // vienen de la más nueva a la más vieja
            if (!porVivero[f.vivero_id]) porVivero[f.vivero_id] = f;
            (porCorrida[f.corrida_id] = porCorrida[f.corrida_id] || []).push(f);
        });
        var resultados = Object.keys(porVivero).map(function (k) {
            var f = porVivero[k];
            return { vivero_id: f.vivero_id, estado: f.estado, ap_filas: f.ap_filas, r_filas: f.r_filas, error: f.error || '',
                instance_id: f.instance_id, reintento: f.no_antes ? marcaLocal(f.no_antes).slice(11, 16) : '',
                en: marcaLocal(f.terminado_en || inicioDe[f.corrida_id]) };
        });
        function cuenta(lista) {
            var x = { total: lista.length, ok: 0, error: 0, sinVincular: 0, enCola: 0 };
            lista.forEach(function (f) {
                if (f.estado === 'ok' || f.estado === 'sin_cambios') x.ok++;
                else if (f.estado === 'error') x.error++;
                else if (f.estado === 'sin_vincular') x.sinVincular++;
                else x.enCola++;
            });
            return x;
        }
        var c = corridas[0], m = marcaLocal(c.inicio), hoyTxt = marcaLocal(new Date().toISOString()).slice(0, 10);
        var seg = c.fin ? Math.round((Date.parse(c.fin) - Date.parse(c.inicio)) / 1000) : 0;
        var corrida = { origen: c.origen, hora: m.slice(11, 16), fecha: m.slice(8, 10) + '/' + m.slice(5, 7), hoy: m.slice(0, 10) === hoyTxt,
            enCurso: !c.fin, duracion: !c.fin ? 'en curso' : seg < 60 ? seg + ' s' : Math.floor(seg / 60) + ' min ' + (seg % 60) + ' s',
            cuenta: cuenta(porCorrida[c.id] || []) };
        // Últimas 7 noches: la corrida nocturna de cada día (desde que existe la sincronización)
        var primera = marcaLocal(corridas[corridas.length - 1].inicio).slice(0, 10), noches = [];
        var horaAhora = Number(marcaLocal(new Date().toISOString()).slice(11, 13));
        for (var d = 0; d < 7; d++) {
            var dia = marcaLocal(new Date(Date.now() - d * 86400000).toISOString()).slice(0, 10);
            if (dia < primera) break;
            var cn = corridas.filter(function (x) { return x.origen === 'nocturna' && marcaLocal(x.inicio).slice(0, 10) === dia; })[0];
            var n = cn ? cuenta(porCorrida[cn.id] || []) : null;
            noches.push(!n ? { dias: d, res: d === 0 && horaAhora < 2 ? 'Todavía no' : 'No corrió', nivel: d === 0 ? 'warn' : 'err' }
                : n.enCola ? { dias: d, res: 'En curso', nivel: 'warn' }
                : n.error ? { dias: d, res: n.error + (n.error === 1 ? ' falló' : ' fallaron') + ' de ' + n.total, nivel: 'err' }
                : { dias: d, res: n.ok + ' de ' + n.total + ' OK' + (n.sinVincular ? ' · ' + n.sinVincular + ' sin vincular' : ''), nivel: n.sinVincular ? 'warn' : 'ok' });
        }
        return { corrida: corrida, resultados: resultados, noches: noches,
            enCurso: filas.some(function (f) { return f.estado === 'pendiente' || f.estado === 'procesando'; }) };
    }

    function temporadaDe(texto) { var m = String(texto || '').match(/(\d{4}[A-Z])/); return m ? m[1] : ''; }

    // ---------------- Pantallas antes de entrar ----------------
    function pantalla(html) {
        document.body.classList.add('sin-sesion');
        vista.innerHTML = '<div class="entrada"><div class="card">' +
            '<div><div class="brand-name" style="color:var(--green)">Bitácora Viveros</div><div class="kpi-sub">Semilla Nueva · Mejoramiento</div></div>' +
            html + '</div></div>';
    }
    function aviso(texto, error) {
        var el = document.getElementById('avisoEntrada');
        if (el) { el.textContent = texto; el.className = 'notice ' + (error ? 'err' : 'muted'); el.hidden = !texto; }
    }

    function mostrarEntrada() {
        pantalla(
            '<form id="formEntrada" class="stack" style="gap:14px">' +
                '<label class="field">Correo<input type="email" id="correo" autocomplete="username" required></label>' +
                '<label class="field">Contraseña<input type="password" id="clave" autocomplete="current-password" required></label>' +
                '<div id="avisoEntrada" hidden></div>' +
                '<button type="submit" class="btn btn-primary">Entrar</button>' +
                '<a href="#" id="olvide">¿Olvidaste tu contraseña?</a>' +
            '</form>');
        document.getElementById('formEntrada').addEventListener('submit', function (e) {
            e.preventDefault();
            var correo = document.getElementById('correo').value.trim(), clave = document.getElementById('clave').value;
            aviso('Entrando…');
            sb.auth.signInWithPassword({ email: correo, password: clave }).then(function (res) {
                if (res.error) return aviso(/invalid/i.test(res.error.message) ? 'Correo o contraseña incorrectos' : 'No se pudo entrar: ' + res.error.message, true);
                iniciar(res.data.user);
            });
        });
        document.getElementById('olvide').addEventListener('click', function (e) {
            e.preventDefault();
            var correo = document.getElementById('correo').value.trim();
            if (!correo) return aviso('Escribe tu correo y vuelve a tocar "¿Olvidaste tu contraseña?"', true);
            sb.auth.resetPasswordForEmail(correo, { redirectTo: location.origin + location.pathname }).then(function (res) {
                aviso(res.error ? 'No se pudo enviar: ' + res.error.message : 'Te enviamos un correo para crear una contraseña nueva', !!res.error);
            });
        });
    }

    function mostrarNuevaClave(user) {
        pantalla(
            '<form id="formClave" class="stack" style="gap:14px">' +
                '<div class="kpi-sub">Crea tu contraseña para ' + esc(user.email) + '</div>' +
                '<label class="field">Contraseña nueva (mínimo 8 caracteres)<input type="password" id="clave1" autocomplete="new-password" minlength="8" required></label>' +
                '<label class="field">Repite la contraseña<input type="password" id="clave2" autocomplete="new-password" required></label>' +
                '<div id="avisoEntrada" hidden></div>' +
                '<button type="submit" class="btn btn-primary">Guardar contraseña</button>' +
            '</form>');
        document.getElementById('formClave').addEventListener('submit', function (e) {
            e.preventDefault();
            var c1 = document.getElementById('clave1').value, c2 = document.getElementById('clave2').value;
            if (c1.length < 8) return aviso('La contraseña debe tener al menos 8 caracteres', true);
            if (c1 !== c2) return aviso('Las dos contraseñas no coinciden', true);
            sb.auth.updateUser({ password: c1 }).then(function (res) {
                if (res.error) return aviso('No se pudo guardar: ' + res.error.message, true);
                history.replaceState(null, '', location.pathname + '#/panel');
                iniciar(user);
            });
        });
    }

    function sinAcceso(user) {
        pantalla('<div class="notice warn">La cuenta <b>' + esc(user.email) + '</b> todavía no tiene acceso a la Bitácora. ' +
            'Pide al administrador que te dé un rol.</div><button type="button" class="btn" id="salir">Salir</button>');
        document.getElementById('salir').addEventListener('click', salir);
    }

    function errorCarga(err) {
        pantalla('<div class="notice err">No se pudieron cargar los datos: ' + esc(err && err.message || err) + '</div>' +
            '<button type="button" class="btn btn-primary" onclick="location.reload()">Intentar de nuevo</button>');
    }

    function salir() {
        // Al salir se borra la copia de los datos guardada en el dispositivo
        (usuarioId ? Local.borrarUsuario(usuarioId) : Promise.resolve()).catch(function () {}).then(function () {
            return sb.auth.signOut();
        }).then(function () { location.replace(location.pathname); }, function () { location.replace(location.pathname); });
    }

    // ---------------- Modo sin señal ----------------
    var usuarioId = null;   // usuario de la sesión (o el último que entró, si se abre sin señal)

    // Guarda en el dispositivo una copia de los datos (sin los registros pendientes: esos están en la cola)
    function guardarCache() {
        if (!usuarioId || !window.DATA) return Promise.resolve();
        var copia = JSON.parse(JSON.stringify(window.DATA));
        copia.registro_riegos = copia.registro_riegos.filter(function (r) { return !r.pendiente; });
        copia.registro_aplicaciones = copia.registro_aplicaciones.filter(function (r) { return !r.pendiente; });
        delete copia.desdeCache;
        return Local.guardarCache(usuarioId, { guardado: window.DATA.desdeCache || new Date().toISOString(), data: copia })
            .catch(function (e) { console.warn('No se pudo guardar la copia sin señal', e); });
    }

    // Registros de la cola que todavía no están en Supabase: se muestran como "Sin enviar"
    function agregarPendientes(data, cola) {
        cola.forEach(function (it) {
            var lista = it.tabla === 'registro_riegos' ? data.registro_riegos : data.registro_aplicaciones;
            if (lista.some(function (r) { return r.submission_id === it.fila.submission_id; })) return;
            var r = (it.tabla === 'registro_riegos' ? mapRiego : mapAplicacion)(it.fila);
            r.pendiente = true;
            r.correcciones = [];
            lista.push(r);
        });
        data.pendientesEnvio = cola.length;
    }

    function arrancarApp() {
        window.SB = { cliente: sb, mapRiego: mapRiego, mapAplicacion: mapAplicacion, mapVivero: mapVivero,
                      cargarPlanes: cargarPlanes, cargarSync: cargarSync, guardarCache: guardarCache, salir: salir };
        document.body.classList.remove('sin-sesion');
        if (!/^#\//.test(location.hash)) history.replaceState(null, '', location.pathname + '#/panel');
        var s = document.createElement('script');
        s.src = 'app.js' + (VERSION ? '?v=' + VERSION : '');
        document.body.appendChild(s);
    }

    // Sin señal: abre con la última copia guardada en este dispositivo
    function abrirSinSenal(uid) {
        return (uid ? Promise.resolve(uid) : Local.ultimoUsuario()).then(function (id) {
            if (!id) return null;
            return Promise.all([Local.leerCache(id), Local.cola(id)]).then(function (r) { return r[0] ? { id: id, cache: r[0], cola: r[1] } : null; });
        }).catch(function () { return null; }).then(function (x) {
            if (!x) {
                return pantalla('<div class="notice warn">No hay señal y este dispositivo todavía no tiene datos guardados. ' +
                    'Abre la app una vez con señal para poder usarla sin conexión.</div>' +
                    '<button type="button" class="btn btn-primary" onclick="location.reload()">Intentar de nuevo</button>');
            }
            usuarioId = x.id;
            window.DATA = x.cache.data;
            window.DATA.desdeCache = x.cache.guardado;
            agregarPendientes(window.DATA, x.cola);
            arrancarApp();
        });
    }

    // ---------------- Cargar datos y arrancar la app ----------------
    function iniciar(user) {
        usuarioId = user.id;
        pantalla('<div class="kpi-sub">Cargando datos…</div>');
        Local.conTiempo(sb.from('perfiles').select('*').eq('user_id', user.id).maybeSingle(), 20000).then(function (res) {
            if (res.error) throw res.error;
            var perfil = res.data;
            if (!perfil || !perfil.activo) return sinAcceso(user);

            // SUPABASE: cada consulta solo devuelve lo que las reglas RLS dejan ver a este usuario
            return Local.conTiempo(Promise.all([
                traerTodo('viveros'), cargarPlanes(), traerTodo('registro_riegos'), traerTodo('registro_aplicaciones'),
                sb.from('roles').select('*').order('creado_en'), sb.from('perfiles').select('*').order('nombre'),
                sb.from('studies').select('study_dbid, study_name, trial_carpeta').order('study_dbid'),
                traerTodo('registro_correcciones'), Local.cola(user.id),
                Promise.resolve().then(cargarSync).catch(function (e) { console.warn('No se pudo leer la sincronización', e); return SYNC_VACIO; })
            ]), 45000).then(function (r) {
                [r[4], r[5], r[6]].forEach(function (x) { if (x.error) throw x.error; });
                r[5].data.forEach(function (p) { nombres[p.user_id] = p.nombre; });

                // Historial de correcciones de cada registro (de la más vieja a la más nueva).
                // "antes" es la fila completa antes del cambio; app.js la convierte en texto.
                var corr = {};
                r[7].forEach(function (c) {
                    var k = c.tabla + '|' + c.registro_id;
                    (corr[k] = corr[k] || []).push({ en: marcaLocal(c.corregido_en), por: nombres[c.corregido_por] || 'otro usuario',
                        antes: c.tabla === 'registro_riegos' ? mapRiego(c.antes) : mapAplicacion(c.antes) });
                });
                var conCorrecciones = function (tabla) {
                    return function (x) { x.correcciones = corr[tabla + '|' + x.id] || []; return x; };
                };

                window.DATA = {
                    usuarioActualId: perfil.user_id,
                    roles: r[4].data.map(function (x) { return { id: x.id, nombre: x.nombre, permisos: x.permisos || [], fijo: x.fijo }; }),
                    usuarios: r[5].data.map(function (p) {
                        return { id: p.user_id, nombre: p.nombre, correo: p.correo, rol: p.rol, lugares: p.lugares || [], activo: p.activo };
                    }),
                    viveros: r[0].map(mapVivero).filter(function (v) { return v.fecha_siembra; }),
                    planes: r[1],
                    registro_riegos: r[2].map(mapRiego).map(conCorrecciones('registro_riegos')),
                    registro_aplicaciones: r[3].map(mapAplicacion).map(conCorrecciones('registro_aplicaciones')),
                    sync: r[9],   // sincronización con BMS (sync_corridas y sync_resultados)
                    duplicadosBloqueados: 0,
                    pendientesEnvio: 0,
                    catalogos: CFG.catalogos,
                    estudiosBMS: r[6].data.map(function (s) {
                        return { study_dbid: s.study_dbid, nombre: s.trial_carpeta || s.study_name, temporada: temporadaDe(s.trial_carpeta || s.study_name) };
                    })
                };
                guardarCache();                        // copia para abrir sin señal
                agregarPendientes(window.DATA, r[8]);  // lo que quedó sin enviar en este dispositivo
                arrancarApp();
            });
        }).catch(function (err) {
            // Sin señal (o muy débil): se abre con la copia guardada en el dispositivo
            if (Local.esSinSenal(err)) return abrirSinSenal(user.id);
            errorCarga(err);
        });
    }

    // ---------------- Inicio ----------------
    if (!navigator.onLine) {
        abrirSinSenal(null);
    } else {
        Local.conTiempo(sb.auth.getSession(), 10000).then(function (res) {
            var sesion = res.data && res.data.session;
            if (sesion && vieneDeCorreo) return mostrarNuevaClave(sesion.user);
            if (sesion) return iniciar(sesion.user);
            mostrarEntrada();
        }, function () { abrirSinSenal(null); });
    }
})();