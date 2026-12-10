/* ============================================================
   Bitácora Viveros — lógica de pantallas (solo diseño)
   Cada pantalla es una función render*() que devuelve HTML.
   Los datos vienen de window.DATA (data.js). Las acciones que
   en el futuro irán a Supabase están marcadas con  // SUPABASE:
   ============================================================ */
   (function () {
    'use strict';
    
    var D = window.DATA;
    var vista = document.getElementById('view');
    // Usuario con el que se usa la app. SUPABASE: el de la sesión de Auth. En el diseño se cambia con "Probar como".
    var yo = usuarioPorId(D.usuarioActualId);
    // Cada registro necesita un id para corregirlo o anularlo (en Supabase es submission_id).
    D.registro_riegos.concat(D.registro_aplicaciones).forEach(function (r) { if (!r.submission_id) r.submission_id = nuevoId(); });
    // Correcciones guardadas en Supabase: "antes" llega como registro completo y se muestra como resumen
    D.registro_riegos.forEach(function (r) { textoCorrecciones(r, 'riego'); });
    D.registro_aplicaciones.forEach(function (r) { textoCorrecciones(r, 'apli'); });
    // Copia guardada antes de la sincronización real: se ignora su "sync" de ejemplo
    if (!D.sync || !('enCurso' in D.sync)) D.sync = { corrida: null, resultados: [], noches: [], enCurso: false };

    //---------------  Utilidades ----------------------------------
    function esc(s) { 
        return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function hoy() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
    function aISO(d) {
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function deISO(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
    function sumarDias(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
    function diasEntre(a, b) { return Math.round((b - a) / 86400000); }
    function ddmmaaaa(s) { var p = String(s).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
    function ddmm(d) { return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); } 
    var DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    var DIAS_LARGOS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    function diaCorto(d) { return DIAS[d.getDay()] + ' '  + d.getDate(); }
    function fechaLarga(d) { return DIAS_LARGOS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()]; }
    function horaDe(marca) { var m = String(marca).match(/T(\d{2}:\d{2})/); return m ? m[1] : ''; }
    // Marca temporal en hora local con la zona horaria del dispositivo, ej. 2026-11-18T16:05:12-06:00.
    // Se usa la misma para riegos y aplicaciones, así horaDe() siempre muestra la hora local.
    function marcaAhora() {
        var d = new Date(), off = -d.getTimezoneOffset(), a = Math.abs(off);
        function dos(n) { return String(n).padStart(2, '0'); }
        return aISO(d) + 'T' + dos(d.getHours()) + ':' + dos(d.getMinutes()) + ':' + dos(d.getSeconds()) +
            (off >= 0 ? '+' : '-') + dos(Math.floor(a / 60)) + ':' + dos(a % 60); 
    }
    function unicos(arr) { return arr.filter(function (v, i) { return arr.indexOf(v) === i; }); }
    function opciones(lista, sel) {
        return lista.map(function (o) { return '<option' + (o === sel ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('');
    }

    var timerToast;
    function toast(msg, esError) {
        var t = document.getElementById('toast');
        t.textContent = msg;
        t.className = 'toast visible' + (esError ? ' error' : '');
        clearTimeout(timerToast);
        timerToast = setTimeout(function () { t.className = 'toast'; }, 3500);
    }

    // ----------------------------- Consultas sobre los datos -----------------------
    // SUPABASE: Cada función de este bloque se convierte en una consulta
    function viveroPorId(id) { return D.viveros.filter(function (v) { return v.id === id; })[0]; }
    function viverosActivos() { return D.viveros.filter(function (v) { return v.activo && veLugar(v.lugar); }); }
    function ddsDe(v) { return diasEntre(deISO(v.fecha_siembra), hoy()); }
    function planVigente(tipo, lugar, temporada) {
        return D.planes.filter(function (p) {
            return p.tipo === tipo && p.lugar === lugar && p.temporada === temporada && p.estado === 'vigente'; 
        })[0] || null;
    }
    function aplicacionesHechas(viveroId) {
        return aplicacionesValidas().filter(function (r) { return r.vivero_id === viveroId && r.realizado !== 'NO'; })
            .map(function (r) { return String(r.num_aplicacion); });
    }
    // Lo anulado no cuenta en ningún indicador ni se sube a BMS
    function riegosValidos() { return D.registro_riegos.filter(function (r) { return !r.anulado; }); }
    function aplicacionesValidas() { return D.registro_aplicaciones.filter(function (r) { return !r.anulado; }); }
    function estudioPorId(id) { return D.estudiosBMS.filter(function (e) { return e.study_dbid === id; })[0];}
    // Vivero que ya se usa un estudio en BMS (sin contar el que ya se está editando)
    function viveroConEstudio(studyId, exceptoId) {
        return D.viveros.filter(function (v) { return v.study_dbid === studyId && v.id !== exceptoId; })[0];
    }
    function porNombre(a, b) { return a.temporada === b.temporada ? a.nombre.localeCompare(b.nombre) : (a.temporada < b.temporada ? 1 : -1); }
    function riegosDe(viveroId, fechaISO) {
        return riegosValidos().filter(function (r) { return r.vivero_id === viveroId && r.fecha_riego === fechaISO; });
    }

    // ---------------- Usuarios, roles y permisos (B.7) ----------------
    // SUPABASE: roles y perfiles son tablas. Las reglas RLS revisan lo mismo en la base de datos;
    // aquí solo se esconden pantallas y botones.
    var PERMISOS = [
        { id: 'registrar', nombre: 'Registrar riegos y aplicaciones' },
        { id: 'corregir', nombre: 'Corregir registros' },
        { id: 'anular', nombre: 'Anular registros' },
        { id: 'planes', nombre: 'Cargar y publicar planes' },
        { id: 'viveros', nombre: 'Crear viveros y vincular con BMS' },
        { id: 'sync', nombre: 'Ver y lanzar la sincronización BMS' },
        { id: 'usuarios', nombre: 'Gestionar usuarios y roles' },
        { id: 'exportar', nombre: 'Exportar a Excel' },
        { id: 'todos_lugares', nombre: 'Ver todos los lugares' }
    ];
    // Pantallas que piden un permiso. Panel, Detalle y Registros los ve cualquier usuario activo.
    var PERMISO_RUTA = { captura: 'registrar', planes: 'planes', viveros: 'viveros', sync: 'sync', usuarios: 'usuarios' };
    function rolPorId(id) { return D.roles.filter(function (r) { return r.id === id; })[0]; }
    function usuarioPorId(id) { return D.usuarios.filter(function (u) { return u.id === id; })[0]; }
    function nombreRol(u) { var r = rolPorId(u.rol); return r ? r.nombre : 'Sin rol'; }
    function puede(permiso) {
        var r = yo && yo.activo ? rolPorId(yo.rol) : null;
        return !!r && r.permisos.indexOf(permiso) >= 0;
    }
    // Lugares que ve el usuario: todos (si su rol lo permite) o solo los suyos
    function veLugar(lugar) { return puede('todos_lugares') || (!!yo && yo.lugares.indexOf(lugar) >= 0); }

    //Estado de una celda de la cuadrícula de riego
    function estadoRiegoDia(viveroId, fechaISO) {
        var rs = riegosDe(viveroId, fechaISO);
        if (!rs.length) return 'X';
        if (rs.some(function (r) { return r.riego_efectivo === 'SI'; })) return 'S';
        if (rs.every(function (r) { return r.razon_no; })) return 'J';
        return 'N';
    }

    // Aplicaciones del plan cercanas a hoy para un vivero
    function aplicacionesCercanas(v) {
        var plan = planVigente('aplicaciones', v.lugar, v.temporada);
        if (!plan) return [];
        var dds = ddsDe(v), hechas = aplicacionesHechas(v.id), siembra = deISO(v.fecha_siembra);
        return plan.filas.filter(function (f) {
            return hechas.indexOf(String(f.num)) < 0 && f.dds_fin >= dds - 10 && f.dds_inicio <= dds + 7;
        }).map(function (f) {
            var estado = dds > f.dds_fin ? 'atrasada' : (dds >= f.dds_inicio ? 'ventana' : 'proxima');
            var ini = sumarDias(siembra, f.dds_inicio), fin = sumarDias(siembra, f.dds_fin);
            return {
                vivero: v.nombre, viveroId: v.id, num: f.num, producto: f.producto, opcional: /opc/i.test(f.observacion),
                ventana: f.dds_ventana + ' · ' + (f.dds_inicio === f.dds_fin ? ddmm(ini) : ddmm(ini) + '-' + ddmm(fin)),
                estado: estado, diasAtraso: dds - f.dds_fin
            };
        });
    }

    // Cumplimiento de aplicaciones de un vivero
    // Cuenta las aplicaciones del plan cuya ventana ya empezó y que ya se hicieron o ya vencieron.
    // A tiempo = se hizo (SI O PARCIAL) entre el inicio y el fin de la ventana, con MARGEN_DIAS de tolerancia
    // Las opcionales que no se hicieron no cuentan en contra.
    var MARGEN_DIAS = 2;
    function cumplimientoAplicaciones(v) {
        var res = { evaluadas: 0, aTiempo: 0, fuera: 0, sinHacer: 0 };
        var plan = planVigente('aplicaciones', v.lugar, v.temporada);
        if (!plan) return res;
        var dds = ddsDe(v), siembra = deISO(v.fecha_siembra);
        var regs = aplicacionesValidas().filter(function (r) { return r.vivero_id === v.id; })
            .sort(function (a, b) { return a.marca_temporal < b.marca_temporal ? 1 : -1; });
        plan.filas.forEach(function (f) {
            if (f.dds_inicio > dds) return;                                 // todavía no empieza
            var reg = regs.filter(function (r) { return r.num_aplicacion === String(f.num); })[0]; //el más reciente
            var hecha = reg && reg.realizado !== 'NO';
            if (!hecha && dds <= f.dds_fin + MARGEN_DIAS) return;
            if (!hecha && /opc/i.test(f.observacion)) return;
            res.evaluadas ++;
            if (!hecha) { res.sinHacer++; return; }
            var d = diasEntre(siembra, deISO(reg.fecha_real));
            if (d >= f.dds_inicio  - MARGEN_DIAS && d <= f.dds_fin + MARGEN_DIAS) res.aTiempo++; else res.fuera++;
        });
        return res;
    }

    // Estado de cada aplicación del plan en un vivero, ordenadas por DDS (lo usan el Detalle y el Excel)
    function avancePlan(v) {
        var plan = planVigente('aplicaciones', v.lugar, v.temporada), dds = ddsDe(v);
        var regs = aplicacionesValidas().filter(function (r) { return r.vivero_id === v.id; })
            .sort(function (a, b) { return a.marca_temporal < b.marca_temporal ? 1 : -1; });
        return (plan ? plan.filas.slice() : [])
            .sort(function (a, b) { return a.dds_inicio - b.dds_inicio || a.num - b.num; })
            .map(function (f) {
                var reg = regs.filter(function (r) { return r.num_aplicacion === String(f.num); })[0]; // el más reciente
                var est = reg ? { SI: 'hecha', PARCIAL: 'parcial', NO: 'no' }[reg.realizado]
                    : dds > f.dds_fin ? 'atrasada' : dds >= f.dds_inicio ? 'ventana' : 'proxima';
                return { f: f, reg: reg, est: est };
            });
    }

    //----------- Estado de la interfaz ------------------------------------------
    var estado = {
        filtro: { temporada: '2026C', lugar: 'Centro Experimental', verCercanas: 'urgentes' },
        planes: { tipo: 'aplicaciones', lugar: 'Centro Experimental', temporada: '2026C', archivo: null, filas: null, avisos: [] },
        captura: nuevaCaptura('riego'),
        capturaLugar: yo.lugares[0] || 'Todos',
        viveros: { temporada: '2026C', lugar: 'Todos', ver: 'activos', form: null },
        registros: nuevoFiltroRegistros(),
        usuarios: { form: null, nuevoRol: '' },
        enLinea: navigator.onLine
    };
    function nuevaCaptura(modo) {
        return { modo: modo, viveroId: null, fecha: aISO(hoy()), efectivo: '', tipoRiego: '', razon: '',
                 planNum: '', realizado: '', fechaReal: aISO(hoy()), cambio: '', cambioDosis: false, cambioProducto: false, extraEtapa: '', extraProducto: '', extraDosis: '', obs: '',
                 dosisAplicada: '', productoNoAplicado: '', productoAplicado: '',
                 submissionId: nuevoId() };   // el mismo id si se reintenta: así no se duplica
    }

    // ----------------------------------------------------
    // PANTALLA 1 · PANEL GENERAL
    //-----------------------------------------------------
    function renderPanel() {
        var f = estado.filtro;
        var temporada = unicos(D.viveros.map(function (v) { return v.temporada; })).sort().reverse();
        // Solo los lugares que ve el usuario; "Todos" cuando ve más de uno
        var lugares = unicos(viverosActivos().map(function (v) { return v.lugar; }));
        if (lugares.length > 1) lugares.push('Todos');
        if (lugares.indexOf(f.lugar) < 0) f.lugar = lugares[0] || 'Todos';
        var viv = viverosActivos().filter(function (v) {
            return v.temporada === f.temporada && (f.lugar === 'Todos' || v.lugar === f.lugar);
        });
        var ids = viv.map(function (v) { return v.id; });
        var hoyISO = aISO(hoy());

        var cercanas = [];
        viv.forEach(function (v) { cercanas = cercanas.concat(aplicacionesCercanas(v)); });
        var orden = { atrasada: 0, ventana: 1, proxima: 2 };
        cercanas.sort(function (a, b) { return orden[a.estado] - orden[b.estado] || a.num - b.num; });
        var atrasadas = cercanas.filter(function (c) { return c.estado === 'atrasada'; }).length;
        // Aplicaciones cercanas agrupadas por vivero: primero los que tienen atrasadas
        var grupos = viv.map(function (v) {
            var items = aplicacionesCercanas(v).sort(function (a, b) { return orden[a.estado] - orden[b.estado] || a.num - b.num; });
            var cuenta = { atrasada: 0, ventana: 0, proxima: 0 };
            items.forEach(function (c) { cuenta[c.estado]++; });
            return { v: v, items: items, cuenta: cuenta, cump: cumplimientoAplicaciones(v) }; 
        }).filter(function (g) { return g.items.length; })
          .sort(function (a,b) { return b.cuenta.atrasada - a.cuenta.atrasada || porNombre(a.v, b.v); });
        
        // Cumplimiento de aplicaciones de todos los viveros del filtro
        var totApli = { evaluadas: 0, aTiempo: 0 };
        viv.forEach(function (v) { var c = cumplimientoAplicaciones(v); totApli.evaluadas += c.evaluadas; totApli.aTiempo += c.aTiempo; });
        var pctApli = totApli.evaluadas ? Math.round(totApli.aTiempo / totApli.evaluadas * 100) : null;
        var claseApli = pctApli === null ? '' : pctApli >= 90 ? 'good' : pctApli < 75 ? 'bad' : 'warn'; // mismos umbrales que riego

        var riegosHoy = riegosValidos().filter(function (r) { return ids.indexOf(r.vivero_id) >=0 && r.fecha_riego === hoyISO; }).length;
        var apliHoy = aplicacionesValidas().filter(function (r) { return ids.indexOf(r.vivero_id) >= 0 && r.fecha_real === hoyISO; }).length;

        var dias = [];
        for (var i = 6; i >= 0; i--) dias.push(sumarDias(hoy(), -i));
        var conDato = 0, cumplidos = 0, sinMotivo = 0;
        var filasRiego = viv.map(function (v){
            var celdas = dias.map(function (d){
                var e = estadoRiegoDia(v.id, aISO(d));
                if (e !== 'X') conDato++;
                if (e === 'S' || e === 'J') cumplidos++;
                if (e === 'N') sinMotivo++;
                return e;
            });
            return { vivero: v.nombre, id: v.id, celdas: celdas };
        });
        var pctRiego = conDato ? Math.round(cumplidos / conDato * 100) : null;
        var cumplimiento = pctRiego === null ? '-' : pctRiego + ' %';
        // Umbrales de diseño, a confirmar con el equipo técnico: 90% o más en verde, menos de 75% en rojo.
        var claseRiego = pctRiego === null ? '' : pctRiego >= 90 ? 'good' : pctRiego < 75 ? 'bad' : 'warn';
        // Con "Todos" puede haber varios lugares: se juntan los planes provisionales de todos.
        var avisosPlan = [];
        viv.forEach(function (v) {
            var p = planVigente('aplicaciones', v.lugar, v.temporada);
            if (p && p.nota && /provisional/i.test(p.nota) && avisosPlan.indexOf(p) < 0) avisosPlan.push(p);
        });
        var r = D.sync.resultados.filter(function (x) { return ids.indexOf(x.vivero_id) >= 0; });   // los viveros del filtro
        var ok = r.filter(function (x) { return x.estado === 'ok' || x.estado === 'sin_cambios'; }).length;

        var etiquetaEstado = {
            atrasada: function (c) { return '<span class="pill err">Atrasada ' + c.diasAtraso + (c.diasAtraso === 1 ? ' día': ' días') + '</span>'; },
            ventana: function () { return '<span class="pill ok">En ventana</span>'; },
            proxima: function () { return '<span class="pill info">Próxima</span>'; }
        };
        var letras = { S: 'Sí', J: 'J', N: 'No', X: '-' };

        return '' +
            '<header class="page-head">' +
                '<div><div class="eyebrow">' + fechaLarga(hoy()) + '</div><h1>Panel general</h1></div>' +
                '<div class="field-inline">' +
                    '<label class="field">Temporada<select data-bind="filtro.temporada">' + opciones(temporada, f.temporada) + '</select></label>' +
                    '<label class="field">Lugar<select data-bind="filtro.lugar">' + opciones(lugares, f.lugar) + '</select></label>' +
                '</div>' +
            '</header>' +
            
            '<section class="kpis" aria-label="Indicadores">' + 
                kpi('Viveros activos', viv.length, f.lugar + ' · ' + f.temporada, '') +
                kpi('Registros hoy', riegosHoy + apliHoy, riegosHoy + ' riegos · ' + apliHoy + ' aplicaciones', '') +
                kpi('Aplicaciones atrasadas', atrasadas, 'Fuera de la ventana del plan', atrasadas ? 'bad' : 'good') +
                kpi('Cumplimiento de aplicaciones', pctApli === null ? '-' : pctApli + ' %',
                    totApli.aTiempo + ' de ' + totApli.evaluadas + ' a tiempo (±' + MARGEN_DIAS + ' días)', claseApli) +
                kpi('Cumplimiento de riego', cumplimiento, 'Últimos 7 días, justificados incluidos', claseRiego) +
            '</section>' +

            '<section class="row">' +
                '<div class="card grow-3">' +
                    '<div class="card-head"><h2>Aplicaciones del plan cercanas a hoy</h2>' +
                        '<div class="field-inline" style="align-items:center">' +
                            '<div class="seg">' + [['urgentes', 'Atrasadas y en ventana'], ['todas', 'Todas']].map(function (o) {
                                return '<button type="button" class="verde btn-sm" data-action="panel-cercanas" data-valor="' + o[0] + '" aria-pressed="' + (f.verCercanas === o[0]) + '">' + o[1] + '</button>';
                            }).join('') + '</div>' +
                            (puede('planes') ? '<a href="#/planes">Ver plan vigente</a>' : '') +
                        '</div></div>' +
                    avisosPlan.map(function (p) {
                        return '<div class="notice warn">' + (f.lugar === 'Todos' ? '<b>' + esc(p.lugar) + ':</b> ' : '') + esc(p.nota) + '</div>';
                    }).join('') +
                    (grupos.length ?
                        '<div class="table-wrap"><table style="min-width:520px"><thead><tr><th>#</th><th>Producto</th><th>Ventana</th><th>Estado</th></tr></thead><tbody>' +
                        grupos.map(function (g) {
                            var visibles = f.verCercanas === 'todas' ? g.items : g.items.filter(function (c) { return c.estado !== 'proxima'; });
                            var pct = g.cump.evaluadas ? Math.round(g.cump.aTiempo / g.cump.evaluadas * 100) + ' %' : '-';
                            var cab = '<tr class="fila-grupo"><td colspan="4"><a class="mono" href="#/vivero/' + g.v.id + '">' + esc(g.v.nombre) + '</a> ' +
                                (g.cuenta.atrasada ? '<span class="pill err">' + g.cuenta.atrasada + (g.cuenta.atrasada === 1 ? ' atrasada' : ' atrasadas') + '</span> ' : '') +
                                (g.cuenta.ventana ? '<span class="pill ok">' + g.cuenta.ventana + ' en ventana</span> ' : '') +
                                (g.cuenta.proxima && f.verCercanas !== 'todas' ? '<span class="kpi-sub">' + g.cuenta.proxima + (g.cuenta.proxima === 1 ? ' próxima' : ' próximas') + ' · </span>' : '') +
                                '<span class="kpi-sub">Cumplimiento ' + pct + '</span></td></tr>';
                            return cab + visibles.map(function (c) {
                                return '<tr><td>' + c.num + '</td><td>' + esc(c.producto) +
                                    (c.opcional ? ' <span class="pill warn">Opcional</span>' : '') + '</td><td style="white-space:nowrap">' + esc(c.ventana) +
                                    '</td><td>' + etiquetaEstado[c.estado](c) + '</td></tr>';
                            }).join('');
                        }).join('') + '</tbody></table></div>'
                        : '<div class="notice muted">No hay aplicaciones pendientes cerca de la fecha para este filtro.</div>') +
                    '</div>' +

                    '<div class="stack grow-2">' +
                        '<div class="card">' +
                        '<h2>Última corrida a BMS</h2>' +
                        (D.sync.corrida && r.length
                            ? '<div style="display:flex;align-items:baseline;gap:10px"><div class="kpi-value ' + (ok === r.length ? 'good' : 'bad') + '" style="font-size:28px">' + ok + ' de ' + r.length + '</div><div class="kpi-sub">viveros sin errores</div></div>' +
                              '<div class="kpi-sub">' + esc(textoCorrida()) + '</div>'
                            : '<div class="kpi-sub">Todavía no hay subidas a BMS para estos viveros.</div>') +
                        (puede('sync') ? '<a class="btn btn-outline-green" href="#/sync">Ver detalle de sincronización</a>' : '') +
                    '</div>' +
                    '<div class="card">' +
                        '<h2>Pendientes de revisión</h2>' +
                        '<div class="lista-simple">' +
                            '<div><a href="#/registros" data-action="panel-problemas" data-tipo="ambos">Posibles duplicados bloqueados</a><b>' + D.duplicadosBloqueados + '</b></div>' +
                            '<div><a href="#/registros" data-action="panel-problemas" data-tipo="riego">Riegos «NO» sin motivo (7 días)</a><b>' + sinMotivo + '</b></div>' +
                            '<div><span>Sin enviar en este dispositivo</span><b>' + D.pendientesEnvio + '</b></div>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</section>' +

            '<section class="card">' +
                '<div class="card-head"><h2>Riegos de los últimos 7 días</h2>' +
                '<div class="legend">' +
                    '<span><span class="celda S">Sí</span>Efectivo</span>' +
                    '<span><span class="celda J">J</span>No, justificado</span>' +
                    '<span><span class="celda N">No</span>Sin motivo</span>' +
                    '<span><span class="celda X">-</span>Sin dato</span>' +
                '</div>' +
            '</div>' +
            (filasRiego.length ?
                '<div class="table-wrap"><div class="grid-riegos">' +
                '<div class="fila cab"><span>Vivero</span>' + dias.map(function (d) { return '<span>' + diaCorto(d) + '</span>'; }).join('') + '</div>' +
                filasRiego.map(function (fr) {
                    return '<div class="fila"><a class="mono" href="#/vivero/' + fr.id + '">' + esc(fr.vivero) + '</a>' +
                        fr.celdas.map(function (c) { return '<span class="celda ' + c + '">' + letras[c] + '</span>'; }).join('') + '</div>';
                }).join('') +
                '</div></div>' 
                : '<div class="notice muted">Sin viveros activos para este filtro.</div>') +
            '</section>';
    }
    function kpi(label, valor, sub, clase) {
        return '<div class="kpi"><div class="kpi-label">' + esc(label) + '</div><div class="kpi-value ' + clase + '">' + esc(valor) +
            '</div><div class="kpi-sub">' + esc(sub) + '</div></div>';
    }

    //------------------------------------------------------------------------------
    // PANTALLA 2 · CARGAR PLAN
    // Lee el Excel del equipo técnico, lo compara con el plan vigente y lo publica en Supabase.
    //------------------------------------------------------------------------------
    // ---- Lectura del Excel del plan (SheetJS) ----
    // Formato del equipo técnico: una fila de títulos (DDS / Etapa, Categoría, Producto, Dosis, Observación),
    // filas de sección (solo texto en una celda) y una fila por aplicación. Productos y dosis en varias líneas.
    function lineasDe(t) { return String(t == null ? '' : t).split(/\r?\n/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean); }
    // Une las líneas con " + "; las que empiezan con "(" o "+" se pegan a la anterior
    function unirLineas(t) {
        var out = [];
        lineasDe(t).forEach(function (l) {
            if (out.length && /^[(+]/.test(l)) out[out.length - 1] += ' ' + l;
            else out.push(l);
        });
        return out.join(' + ');
    }
    // "  25–30 DDS / V7–V9  (3a.)" -> { dds_inicio: 25, dds_fin: 30, dds_ventana: "25–30 DDS", etapa: "V7–V9" }
    function leerDdsEtapa(t) {
        var s = lineasDe(t).join(' ').replace(/\(\s*\d+\s*[aª]?\s*\.?\s*\)/gi, '').trim();
        var partes = s.split('/');
        var m = (partes[0] || '').match(/(\d+)\s*(?:[–—-]\s*(\d+))?\s*DDS/i);
        if (!m) return null;
        var ini = Number(m[1]), fin = m[2] ? Number(m[2]) : ini;
        var etapa = partes.slice(1).join('/').trim()
            .replace(/\b([VR][A-Z0-9]*)\s*[-–—]\s*([VR][A-Z0-9]*)\b/g, '$1–$2');
        return { dds_inicio: ini, dds_fin: fin, dds_ventana: (ini === fin ? ini : ini + '–' + fin) + ' DDS', etapa: etapa };
    }
    function leerPlanExcel(libro) {
        var hoja = libro.Sheets[libro.SheetNames[0]];
        var filas = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '', raw: false });
        var avisos = [], cab = -1, col = {};
        for (var i = 0; i < filas.length && cab < 0; i++) {
            var t = filas[i].map(function (c) { return String(c).trim(); });
            if (t.some(function (c) { return /producto/i.test(c); }) && t.some(function (c) { return /dosis/i.test(c); })) {
                cab = i;
                t.forEach(function (c, j) {
                    if (/^(#|n[uú]m)/i.test(c)) col.num = j;
                    else if (/dds|etapa/i.test(c)) col.dds = j;
                    else if (/categor/i.test(c)) col.cat = j;
                    else if (/producto/i.test(c)) col.prod = j;
                    else if (/dosis/i.test(c)) col.dosis = j;
                    else if (/observ/i.test(c)) col.obs = j;
                });
            }
        }
        if (cab < 0 || col.dds == null || col.prod == null) {
            return { filas: [], avisos: ['No se encontró la fila de títulos (DDS / Etapa, Categoría, Producto, Dosis). Usa la plantilla.'] };
        }
        if (col.num == null) avisos.push('El archivo no tiene columna "#": las aplicaciones se numeraron en orden. Si se agrega o quita una fila en medio, los números cambian.');
        var res = [], orden = 0;
        filas.slice(cab + 1).forEach(function (f, k) {
            var nFila = cab + k + 2;   // número de fila en Excel
            if (!String(f[col.prod] || '').trim()) return;   // fila de sección o vacía
            orden++;
            var d = leerDdsEtapa(f[col.dds]);
            var fila = {
                num: col.num != null ? (String(f[col.num]).trim() === '' ? '' : Number(f[col.num])) : orden,
                dds_inicio: d ? d.dds_inicio : '', dds_fin: d ? d.dds_fin : '', dds_ventana: d ? d.dds_ventana : '', etapa: d ? d.etapa : '',
                categoria: col.cat != null ? lineasDe(f[col.cat]).join(' ') : '',
                producto: unirLineas(f[col.prod]),
                dosis: col.dosis != null ? unirLineas(f[col.dosis]) : '',
                observacion: col.obs != null ? lineasDe(f[col.obs]).join(' ') : '',
                filaExcel: nFila
            };
            if (!d) avisos.push('Fila ' + nFila + ': no se entiende "' + lineasDe(f[col.dds]).join(' ') + '". Debe ser como "25–30 DDS / V7–V9".');
            if (!fila.categoria) avisos.push('Fila ' + nFila + ': falta la categoría.');
            res.push(fila);
        });
        return { filas: res, avisos: avisos };
    }

    function validarPlan(filas, vigente) {
        var vistos = {}, errores = 0, cambios = 0;
        var porNum = {};
        (vigente ? vigente.filas : []).forEach(function (f) { porNum[f.num] = f; });
        var resultado = filas.map(function (f) {
            var probs = [];
            var num = Number(f.num), ini = Number(f.dds_inicio), fin = Number(f.dds_fin);
            if (f.num === '' || f.num == null || !Number.isInteger(num) || num < 1) probs.push('Falta el # (número entero)');
            else if (vistos[num]) probs.push('# repetido: ya existe el ' + num);
            if (f.dds_inicio === '' || !Number.isInteger(ini) || !Number.isInteger(fin)) probs.push('No se entienden los DDS');
            else if (fin < ini) probs.push('DDS fin menor que inicio');
            if (!String(f.producto || '').trim()) probs.push('Falta el producto');
            vistos[num] = true;

            var antes = porNum[num], cambio = '';
            if (!probs.length && antes) {
                var dif = [];
                if (antes.producto !== f.producto) dif.push('producto');
                if (antes.dosis !== f.dosis) dif.push('dosis');
                if (antes.dds_inicio !== ini || antes.dds_fin !== fin) dif.push('DDS');
                if (antes.categoria !== f.categoria) dif.push('categoría');
                if (dif.length) cambio = 'Cambia ' + dif.join(', ') + ' vs v' + vigente.version + (dif.indexOf('producto') >= 0 ? ' (antes: ' + antes.producto + ')' : '');
            } else if (!probs.length && vigente && !antes) {
                cambio = 'Nueva respecto a v' + vigente.version;
            }
            if (probs.length) errores++;
            if (cambio) cambios++;
            return { fila: f, problemas: probs, cambio: cambio};
        });
        // Aplicaciones del plan vigente que ya no vienen en el archivo (se quitan al publicar; quedan en el historial)
        var quitadas = (vigente ? vigente.filas : []).filter(function (f) { return !vistos[Number(f.num)]; });
        return { filas: resultado, errores: errores, cambios: cambios, validas: filas.length - errores, quitadas: quitadas };
    }

    function renderPlanes() {
        var p = estado.planes;
        var lugares = unicos(D.viveros.map(function (v) { return v.lugar; }));
        var temporadas = ['2027A'].concat(unicos(D.viveros.map(function (v) { return v.temporada; })).sort().reverse());
        var vigente = planVigente(p.tipo, p.lugar, p.temporada);
        var usan = viverosActivos().filter(function (v) { return v.lugar === p.lugar && v.temporada === p.temporada; });
        var val = p.filas ? validarPlan(p.filas, vigente) : null;
        var siguiente = vigente ? vigente.version + 1 : 1;
        var historial = D.planes.filter(function (x) { return x.tipo === p.tipo; }).sort(function (a, b) {
            return a.lugar + a.temporada === b.lugar + b.temporada ? b.version - a.version : (a.temporada < b.temporada ? 1 : -1);
        });
        function tablaPlan(filas, conValidacion) {
            return '<div class="table-wrap"><table style="min-width:820px"><thead><tr><th>#</th><th>DDS</th><th>Etapa</th><th>Categoría</th><th>Producto</th><th>Dosis</th>' +
                (conValidacion ? '<th>Validación</th>' : '<th>Observación</th>') + '</tr></thead><tbody>' +
                filas.map(function (r) {
                    var f = conValidacion ? r.fila : r;
                    var clase = conValidacion ? (r.problemas.length ? 'fila-err' : (r.cambio ? 'fila-cambio' : '')) : '';
                    var ultima = !conValidacion ? esc(f.observacion || '')
                        : r.problemas.length ? '<span class="valid-err">' + esc(r.problemas.join(' · ')) + '</span>'
                        : (r.cambio ? '<span class="valid-cambio">' + esc(r.cambio) + '</span>' : '<span class="valid-ok">Correcta</span>');
                    return '<tr class="' + clase + '"><td><b>' + esc(f.num) + '</b></td><td style="white-space:nowrap">' + esc(f.dds_ventana || (f.dds_inicio + '-' + f.dds_fin)) +
                        '</td><td>' + esc(f.etapa) + '</td><td>' + esc(f.categoria) + '</td><td>' + esc(f.producto) + '</td><td>' + esc(f.dosis) + '</td><td>' + ultima + '</td></tr>';
                }).join('') + '</tbody></table></div>';
        }

        return '' +
            '<header><div class="eyebrow">Planes</div><h1>Cargar plan de temporada</h1>' +
                '<p class="lead">Sube el Excel que envía el equipo técnico. La app lo lee, muestra las diferencias con el plan vigente y solo lo publica cuando no hay errores.</p></header>' +

            '<section class="row">' +
                '<div class="card grow-1">' +
                    '<h2>1 · ¿A qué corresponde?</h2>' +
                    '<div class="seg" role="group" aria-label="Tipo de plan">' +
                        '<button type="button" class="verde" data-action="plan-tipo" data-valor="aplicaciones" aria-pressed="' + (p.tipo === 'aplicaciones') + '">Aplicaciones</button>' +
                        '<button type="button" class="azul" data-action="plan-tipo" data-valor="riego" aria-pressed="' + (p.tipo === 'riego') + '">Riego</button>' +
                    '</div>' +
                    '<div class="grid-2">' +
                        '<label class="field">Lugar<select data-bind="planes.lugar">' + opciones(lugares, p.lugar) + '</select></label>' +
                        '<label class="field">Temporada<select data-bind="planes.temporada">' + opciones(temporadas, p.temporada) + '</select></label>' +
                    '</div>' +
                    '<div class="notice muted">' +
                    (vigente
                        ? '<b style="color:var(--ink)">Plan vigente:</b> versión ' + vigente.version + ' · ' + vigente.filas.length + ' aplicaciones'
                        : '<b style="color:var(--ink)">Sin plan vigente</b> para esta combinación.') +
                    '<br>' + (usan.length ? 'Lo usan ' + usan.length + ' vivero(s): ' + usan.map(function (v) { return esc(v.nombre); }).join(', '): 'Ningún vivero activo lo usa todavía.') +
                '</div>' +
                (p.tipo === 'riego' ? '<div class="notice warn">Aún no existe un plan de riego. Las columnas de la plantilla se definen cuando el equipo técnico confirme qué quiere planificar (frecuencia por etapa, lámina, etc.).</div>' : '') +
            '</div>' +

            '<div class="card grow-1">' +
                '<h2>2 · Archivo del plan</h2>' +
                '<div class="dropzone" id="dropzone">' +
                    '<svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1B5E20" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path>' +
                        (p.archivo ? '<path d="M9 14l2 2 4-4"></path>' : '<path d="M12 18v-6"></path><path d="M9 15l3-3 3 3"></path>') + '</svg>' +
                    (p.archivo
                        ? '<div class="dropzone-file">' + esc(p.archivo) + '</div><div class="kpi-sub">' + p.filas.length + ' aplicaciones leídas</div>'
                        : '<div style="font-weight:600">Arrastra aquí el Excel del plan</div><div class="kpi-sub">o elígelo desde tu computadora</div>') +
                    '<label class="btn">' + (p.archivo ? 'Cambiar archivo' : 'Elegir archivo') +
                        '<input type="file" accept=".xlsx,.xls,.csv" data-action="plan-archivo" class="oculto"></label>' +
                '</div>' +
                '<div style="display:flex;flex-wrap:wrap;gap:14px">' +
                    '<a href="#/planes" data-action="plan-plantilla">Descargar plantilla (.xlsx)</a>' +
                    (p.archivo ? '<a href="#/planes" data-action="plan-quitar">Quitar archivo</a>' : '') +
                '</div>' +
            '</div>' +
        '</section>' +

        (val ?
            '<section class="card">' +
                '<div class="card-head"><h2>3 · Revisión antes de publicar</h2>' +
                    '<div class="field-inline">' +
                        '<span class="pill ok">' + val.validas + ' filas válidas</span>' +
                        (val.errores ? '<span class="pill err">' + val.errores + ' con errores</span>' : '') +
                        (val.cambios ? '<span class="pill info">' + val.cambios + ' cambian respecto a la versión ' + (vigente ? vigente.version : '') + '</span>' : '') +
                    '</div>' +
                '</div>' +
                (p.avisos || []).map(function (a) { return '<div class="notice warn">' + esc(a) + '</div>'; }).join('') +
                (val.quitadas.length ? '<div class="notice warn"><b>' + val.quitadas.length + ' aplicación(es) del plan vigente no vienen en el archivo</b> y se quitarán al publicar (quedan en el historial): ' +
                    val.quitadas.map(function (f) { return '#' + esc(f.num) + ' ' + esc(f.producto); }).join(', ') + '</div>' : '') +
                tablaPlan(val.filas, true) +
            '</section>'
        : (vigente ?
            '<section class="card"><div class="card-head"><h2>Plan vigente · ' + esc(p.lugar + ' ' + p.temporada) + '</h2><span class="kpi-sub">versión ' + vigente.version + '</span></div>' +
                tablaPlan(vigente.filas, false) + '</section>' : '')) +

        '<section class="row">' +
            '<div class="card grow-3">' +
                '<h2>' + (val ? '4' : '3') + ' · Publicar</h2>' +
                '<p class="lead" style="margin:0">Se publica la versión ' + siguiente + ' del plan de ' + esc(p.lugar) + ' ' + esc(p.temporada) +
                    '. El plan anterior queda guardado en el historial, y cada registro ya capturado guarda su propia copia del plan.</p>' +
                '<div class="field-inline">' +
                    (p.tipo !== 'aplicaciones' ? '<button type="button" class="btn btn-primary" disabled>Todavía no hay planes de riego</button>'
                        : !val ? '<button type="button" class="btn btn-primary" disabled>Carga un archivo para publicar</button>'
                        : val.errores ? '<button type="button" class="btn btn-primary" disabled>Corrige ' + val.errores + (val.errores === 1 ? ' error' : ' errores') + ' para publicar</button>'
                        : '<button type="button" class="btn btn-primary" data-action="plan-publicar"' + (estado.guardando ? ' disabled' : '') + '>' +
                            (estado.guardando ? 'Publicando…' : 'Publicar versión ' + siguiente) + '</button>') +
                '</div>' +
            '</div>' +
            '<div class="card grow-2">' +
                '<h2>Historial</h2>' +
                (historial.length ? '<div class="historial">' + historial.map(function (h){
                   return '<div><b>' + esc(h.lugar + ' ' + h.temporada) + ' · versión ' + h.version + (h.estado === 'vigente' ? ' · vigente' : '') + '</b><span>' + esc(h.nota || '') + '</span></div>';
                }).join('') + '</div>' : '<div class="kpi-sub">Todavía no hay planes de este tipo.</div>') +
            '</div>' +
        '</section>';
    }

    // Lee el archivo elegido o arrastrado (Excel o CSV) con SheetJS
    function cargarArchivoPlan(archivo) {
        if (!archivo) return;
        if (!window.XLSX) return toast('No se pudo cargar la herramienta de Excel. Revisa la conexión e intenta de nuevo', true);
        var lector = new FileReader();
        lector.onload = function () {
            try {
                var r = leerPlanExcel(XLSX.read(new Uint8Array(lector.result), { type: 'array' }));
                if (!r.filas.length) { toast(r.avisos[0] || 'El archivo no tiene aplicaciones', true); return; }
                estado.planes.archivo = archivo.name;
                estado.planes.filas = r.filas;
                estado.planes.avisos = r.avisos;
            } catch (e) {
                toast('No se pudo leer el archivo: ' + e.message, true);
            }
            render();
        };
        lector.readAsArrayBuffer(archivo);
    }

    function publicarPlan() {
        var p = estado.planes;
        if (estado.guardando || !p.filas) return;
        if (p.tipo !== 'aplicaciones') return toast('Todavía no se pueden publicar planes de riego', true);
        if (validarPlan(p.filas, planVigente('aplicaciones', p.lugar, p.temporada)).errores) return toast('Corrige los errores antes de publicar', true);
        var filas = p.filas.map(function (f) {
            return { num: Number(f.num), dds_inicio: Number(f.dds_inicio), dds_fin: Number(f.dds_fin), dds_ventana: f.dds_ventana, etapa: f.etapa,
                     categoria: f.categoria, producto: f.producto, dosis: f.dosis, observacion: f.observacion };
        });
        estado.guardando = true;
        render();
        // SUPABASE: publicar_plan guarda el plan anterior en plan_historial y publica este, todo o nada
        SB.cliente.rpc('publicar_plan', { p_temporada: p.temporada, p_lugar: p.lugar, p_filas: filas }).then(function (res) {
            if (res.error) { estado.guardando = false; render(); return toast(errorGuardar(res.error), true); }
            return SB.cargarPlanes().then(function (planes) {
                estado.guardando = false;
                D.planes = planes;
                p.archivo = null; p.filas = null; p.avisos = [];
                toast('Plan publicado: ' + res.data + ' aplicaciones de ' + p.lugar + ' ' + p.temporada);
                render();
            });
        }).catch(function (e) {
            estado.guardando = false;
            render();
            toast('Se publicó, pero no se pudo recargar el plan. Recarga la página (' + (e && e.message || e) + ')', true);
        });
    }

    // Plantilla con el mismo formato del plan del equipo técnico, más la columna "#"
    function descargarPlantilla(){
        if (!window.XLSX) return toast('No se pudo cargar la herramienta de Excel. Revisa la conexión e intenta de nuevo', true);
        var filas = [
            ['PLAN DE PROTECCIÓN DE VIVEROS'],
            ['CICLO: (escribe el ciclo)'],
            ['#', 'DDS / Etapa', 'Categoría', 'Producto / I.A.', 'Dosis', 'OBSERVACIÓN'],
            ['', 'PRE-SIEMBRA / SIEMBRA (0–3 DDS)'],
            [1, '0 DDS / Siembra', 'Tto. de Semilla', 'Fortenza Maxx\n(Thiamethoxam + Cyantraniliprole\n+ Fludioxonil + Metalaxyl-M)', '6–8 ml / Kg semilla', ''],
            ['', 'V2 – V4 (8–18 DDS)'],
            [2, '15–18 DDS / V4–V5 (2a.)', 'Plaga — Spiroplasma (2da)', 'Muralla\nVayego', '0.15 L / mz\n0.15 L / mz', 'Aplicación opcional según presión']
        ];
        var hoja = XLSX.utils.aoa_to_sheet(filas);
        hoja['!cols'] = [{ wch: 5 }, { wch: 26 }, { wch: 30 }, { wch: 40 }, { wch: 22 }, { wch: 30 }];
        var libro = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(libro, hoja, 'PLAN ACTIVO');
        XLSX.writeFile(libro, 'plantilla_plan_aplicaciones.xlsx');
    }

    //---------------------------------------------------------------------
    // PANTALLA 3 · SINCRONIZACIÓN BMS
    // --------------------------------------------------------------------
    // Estado de un vivero en la sincronización (pantalla Sync, Panel y Detalle)
    var EST_SYNC = {
        ok: { txt: 'Subido', cls: 'ok' }, sin_cambios: { txt: 'Sin cambios', cls: 'ok' }, error: { txt: 'Falló', cls: 'err' },
        sin_vincular: { txt: 'Sin estudio vinculado', cls: 'warn' }, pendiente: { txt: 'En cola', cls: 'info' }, procesando: { txt: 'Subiendo…', cls: 'info' }
    };
    function estadoSync(x) {
        if (x.estado === 'pendiente' && x.error) return { txt: 'Falló · se reintenta a las ' + x.reintento, cls: 'warn' };
        return EST_SYNC[x.estado] || { txt: x.estado, cls: 'info' };
    }
    function cuandoSync(x) { return x.en ? ddmm(deISO(x.en.slice(0, 10))) + ' ' + horaDe(x.en) : ''; }
    function textoCorrida() {
        var c = D.sync.corrida;
        return (c.origen === 'manual' ? 'Manual' : 'Nocturna') + ' · ' + (c.hoy ? 'hoy' : 'el ' + c.fecha) + ' a las ' + c.hora + ' · ' + c.duracion;
    }

    function renderSync() {
        var c = D.sync.corrida;
        var porVivero = {};
        D.sync.resultados.forEach(function (x) { porVivero[x.vivero_id] = x; });
        var lista = viverosActivos().sort(porNombre);
        var n = { ok: 0, err: 0, sin: 0, cola: 0 };
        lista.forEach(function (v) {
            var x = porVivero[v.id];
            if (!x) return;
            if (x.estado === 'ok' || x.estado === 'sin_cambios') n.ok++; else if (x.estado === 'error') n.err++;
            else if (x.estado === 'sin_vincular') n.sin++; else n.cola++;
        });
        var ocupado = D.sync.enCurso || estado.guardando;

        return '' +
            '<header class="page-head">' +
                '<div><div class="eyebrow">Sincronización</div><h1>Supabase -> BMS</h1></div>' +
                '<button type="button" class="btn btn-primary" data-action="sync-ahora"' + (ocupado ? ' disabled' : '') + '>' +
                    (D.sync.enCurso ? 'Sincronizando…' : 'Sincronizar ahora') + '</button>' +
            '</header>' +

            '<section class="flujo" aria-label="Cómo viajan los datos">' +
                '<div class="nodo"><div class="eyebrow">Origen</div><b>Supabase</b><small>registro_aplicaciones · registro_riegos (sin anulados)</small></div>' +
                '<div class="flecha" aria-hidden="true">-></div>' +
                '<div class="nodo"><div class="eyebrow">Proceso nocturno · 01:00</div><b>Edge Function</b><small>Arma el Excel de cada vivero, sin Google Sheets</small></div>' +
                '<div class="flecha" aria-hidden="true">-></div>' +
                '<div class="nodo"><div class="eyebrow">Destino</div><b>BMS</b><small>CropProtectSchedule · IrrigMethod_text</small></div>' +
            '</section>' +

            (D.sync.enCurso ? '<div class="notice warn"><b>Sincronización en curso.</b> Cada vivero tarda unos segundos; esta pantalla se actualiza sola.</div>' : '') +

            '<section class="card">' +
                '<div class="card-head"><h2>' + (c ? 'Última corrida: ' + esc(textoCorrida()) : 'Todavía no ha corrido la sincronización') + '</h2>' +
                    '<span class="kpi-sub">' + n.ok + ' al día · ' + n.err + ' con error · ' + n.sin + ' sin vincular' + (n.cola ? ' · ' + n.cola + ' en cola' : '') + '</span></div>' +
                (lista.length ?
                '<div class="table-wrap"><table style="min-width:860px"><thead><tr><th>Vivero</th><th>Estudio en BMS</th><th>Aplicaciones</th><th>Riegos</th><th>Estado</th><th><span class="oculto">Acción</span></th></tr></thead><tbody>' +
                    lista.map(function (v) {
                        var x = porVivero[v.id], e = x ? estadoSync(x) : { txt: 'Todavía no se ha subido', cls: 'info' };
                        var accion = !v.study_dbid
                            ? (puede('viveros') ? '<button type="button" class="btn btn-sm" data-action="sync-accion" data-valor="Vincular" data-id="' + v.id + '">Vincular</button>' : '<span class="kpi-sub">Falta vincularlo en Viveros</span>')
                            : '<button type="button" class="btn btn-sm" data-action="sync-vivero" data-id="' + v.id + '"' + (ocupado ? ' disabled' : '') + '>Subir de nuevo</button>';
                        return '<tr><td><a class="mono" href="#/vivero/' + v.id + '">' + esc(v.nombre) + '</a></td>' +
                            '<td class="kpi-sub">' + (v.study_dbid ? 'Estudio ' + v.study_dbid + (x && x.instance_id === v.study_dbid ? ' · instancia confirmada' : '') : 'Sin asignar') + '</td>' +
                            '<td>' + (x && x.ap_filas != null ? x.ap_filas + ' filas' : '-') + '</td><td>' + (x && x.r_filas != null ? x.r_filas + ' filas' : '-') + '</td>' +
                            '<td><span class="pill ' + e.cls + '">' + esc(e.txt) + '</span>' +
                                (x && x.en && x.estado !== 'pendiente' && x.estado !== 'procesando' ? '<div class="kpi-sub" style="margin-top:4px">' + cuandoSync(x) + '</div>' : '') +
                                (x && x.error ? '<div class="kpi-sub" style="margin-top:4px">' + esc(x.error) + '</div>' : '') + '</td>' +
                            '<td style="text-align:right">' + accion + '</td></tr>';
                    }).join('') +
                '</tbody></table></div>'
                : '<div class="notice muted">No hay viveros activos.</div>') +
            '</section>' +

            '<section class="row">' +
                '<div class="card grow-1"><h2>Últimas 7 noches</h2>' +
                    (D.sync.noches.length ? '<div class="lista-simple">' +
                    D.sync.noches.map(function (n) {
                        var color = n.nivel === 'ok' ? 'var(--ok-fg)' : n.nivel === 'warn' ? 'var(--warn-fg)' : 'var(--err-fg)';
                        return '<div><span>' + diaCorto(sumarDias(hoy(), -n.dias)) + '</span><b style="color:' + color + '">' + esc(n.res) + '</b></div>';
                    }).join('') + '</div>'
                    : '<div class="kpi-sub">Todavía no hay corridas nocturnas.</div>') +
                '</div>' +
                '<div class="card grow-1"><h2>Cómo funciona</h2><div class="historial">' +
                    '<div><b>Cada noche a la 01:00</b><span>Se sube un Excel de aplicaciones y otro de riegos por vivero activo. Lo anulado no se sube.</span></div>' +
                    '<div><b>Solo lo que cambió</b><span>Si un vivero no tuvo registros nuevos, se marca "Sin cambios" y no se vuelve a subir. "Sincronizar ahora" y "Subir de nuevo" suben todo.</span></div>' +
                    '<div><b>Reintento automático</b><span>Si BMS responde con error, se vuelve a intentar a los 10 minutos. Si falla otra vez, queda en rojo aquí y en el Panel.</span></div>' +
                    '<div><b>Vinculación exacta</b><span>Se usa el estudio de BMS elegido en Viveros. Si un vivero no tiene estudio, no se sube nada hasta vincularlo.</span></div>' +
                '</div></div>' +
            '</section>';
    }

    // "Sincronizar ahora" (todos) o "Subir de nuevo" (un vivero): quedan en la cola y la función los toma en 1 o 2 minutos
    function lanzarSync(viveroId) {
        if (estado.guardando) return;
        if (!navigator.onLine) return toast('Sin señal: la sincronización necesita conexión', true);
        estado.guardando = true;
        render();
        // SUPABASE: sync_bms_lanzar revisa el permiso "sync" y crea la corrida
        SB.cliente.rpc('sync_bms_lanzar', viveroId ? { p_vivero: viveroId } : {}).then(function (res) {
            estado.guardando = false;
            if (res.error) { render(); return toast(/fetch|network/i.test(res.error.message) ? 'Sin señal: intenta de nuevo' : res.error.message, true); }
            toast(viveroId ? 'En cola: se sube a BMS en 1 o 2 minutos' : 'Sincronización en cola: empieza en 1 o 2 minutos');
            return refrescarSync();
        }).catch(function () {
            // Se cayó la señal a medio camino: se libera el botón
            estado.guardando = false;
            render();
            toast('Sin señal: intenta de nuevo', true);
        });
    }
    // Vuelve a leer el estado de la sincronización; mientras haya algo en curso, cada 15 segundos
    var timerSync = null;
    function refrescarSync() {
        clearTimeout(timerSync);
        return SB.cargarSync().then(function (s) {
            D.sync = s;
            if (['sync', 'panel', 'vivero'].indexOf(rutaActual()) >= 0 && !estado.guardando) render();
            if (s.enCurso) timerSync = setTimeout(refrescarSync, 15000);
        }, function () {
            if (D.sync.enCurso) timerSync = setTimeout(refrescarSync, 15000);
        });
    }

    // --------------------------------------------------
    // PANTALLA 5 · VIVEROS
    // Alta, edición, activar/desactivar y vínculo exacto con el estudio de BMS.
    // --------------------------------------------------
    function formVivero(v) {
        return v ? { id: v.id, nombre: v.nombre, tipo: v.tipo, lugar: v.lugar, temporada: v.temporada,
                     fecha_siembra: v.fecha_siembra, activo: v.activo, study_dbid: v.study_dbid ? String(v.study_dbid) : '' }
                 : { id: null, nombre: '', tipo: 'Self', lugar: yo.lugares[0] || '', temporada: estado.viveros.temporada !== 'Todas' ? estado.viveros.temporada: '',
                     fecha_siembra: aISO(hoy()), activo: true, study_dbid: ''};
    }

    function renderViveros() {
        var f = estado.viveros;
        var temporadas = ['Todas'].concat(unicos(D.viveros.map(function (v) { return v.temporada; })).sort().reverse());
        var lugares = ['Todos'].concat(unicos(D.viveros.map(function (v) { return v.lugar; })));
        var lista = D.viveros.filter(function (v) {
            return (f.temporada === 'Todas' || v.temporada === f.temporada) && (f.lugar === 'Todos' || v.lugar === f.lugar) &&
                (f.ver === 'todos' || (f.ver === 'activos') === v.activo);
        }).sort(porNombre);
        var sinVincular = lista.filter(function (v) { return v.activo && !v.study_dbid; });

        return '' +
            '<header class="page-head">' +
                '<div><div class="eyebrow">Viveros</div><h1>Viveros</h1>' +
                    '<p class="lead">Da de alta los viveros de cada temporada y vincúlalos con su estudio de BMS. La subida nocturna usa ese número exacto, ya no busca por nombre.</p></div>' +
                '<button type="button" class="btn btn-primary" data-action="viv-nuevo">+ Nuevo vivero</button>' +
            '</header>' +

            (f.form ? formularioVivero(f.form) : '') +

            '<section class="card">' +
                '<div class="card-head">' +
                    '<div class="field-inline">' +
                        '<label class="field">Temporada<select data-bind="viveros.temporada">' + opciones(temporadas, f.temporada) + '</select></label>' +
                        '<label class="field">Lugar<select data-bind="viveros.lugar">' + opciones(lugares, f.lugar) + '</select></label>' +
                        '<div class="field">Mostrar<div class="seg">' +
                            [['activos', 'Activos'], ['inactivos', 'Inactivos'], ['todos', 'Todos']].map(function (o) {
                                return '<button type="button" class="verde" data-action="viv-ver" data-valor="' + o[0] + '" aria-pressed="' + (f.ver === o[0]) + '">' + o[1] + '</button>';
                            }).join('') +
                        '</div></div>' +
                    '</div>' +
                    '<span class="kpi-sub">' + lista.length + ' vivero(s)</span>' +
                '</div>' +
                (sinVincular.length ? '<div class="notice warn"><b>' + sinVincular.length + ' vivero(s) activo(s) sin estudio de BMS.</b> No se subirán a BMS hasta vincularlos: ' +
                    sinVincular.map(function (v) { return esc(v.nombre); }).join(', ') + '.</div>' : '') +
                (lista.length ?
                    '<div class="table-wrap"><table style="min-width:760px"><thead><tr><th>Vivero</th><th>Siembra</th><th>Estudio en BMS</th><th>Estado</th><th><span class="oculto">Acciones</span></th></tr></thead><tbody>' +
                    lista.map(function (v) {
                        var e = v.study_dbid ? estudioPorId(v.study_dbid) : null;
                        return '<tr' + (v.activo ? '' : ' class="fila-inactiva"') + '>' +
                            '<td><a class="mono" style="font-weight:500" href="#/vivero/' + v.id + '">' + esc(v.nombre) + '</a><div class="kpi-sub">' + esc(v.tipo + ' · ' + v.lugar + ' · ' + v.temporada) + '</div></td>' +
                            '<td style="white-space:nowrap">' + esc(ddmmaaaa(v.fecha_siembra)) + '<div class="kpi-sub">' + ddsDe(v) + ' DDS</div></td>' +
                            '<td>' + (v.study_dbid 
                                ? '<span class="pill ok">Estudio ' + v.study_dbid + '</span>' + (e && e.nombre !== v.nombre ? '<div class="kpi-sub" style="margin-top:4px">En BMS: ' + esc(e.nombre) + '</div>' : '')
                                : '<span class="pill warn">Sin vincular</span>') + '</td>' +
                            '<td>' + (v.activo ? '<span class="pill ok">Activo</span>' : '<span class="pill info">Inactivo</span>') + '</td>' +
                            '<td style="text-align:right;white-space:nowrap">' +
                                '<button type="button" class="btn btn-sm" data-action="viv-editar" data-valor="' + v.id + '">' + (v.study_dbid ? 'Editar' : 'Vincular') + '</button> ' +
                                '<button type="button" class="btn btn-sm" data-action="viv-activo" data-valor="' + v.id + '">' + (v.activo ? 'Desactivar' : 'Activar') + '</button>' +
                            '</td></tr>';
                        }).join('') + '</tbody></table></div>'
                        : '<div class="notice muted">No hay viveros con este filtro.</div>') +
                    '</section>';
    }

    function formularioVivero(fv) { 
        var cat = D.catalogos;
        var lugares = unicos(D.viveros.map(function (v) { return v.lugar; }));
        var estudios = D.estudiosBMS.filter(function (e) { return !fv.temporada.trim() || e.temporada === fv.temporada.trim().toUpperCase(); });
        var elegido = fv.study_dbid ? estudioPorId(Number(fv.study_dbid)): null;
        var dds = fv.fecha_siembra ? diasEntre(deISO(fv.fecha_siembra), hoy()) : null;

        return '<section class="card form-vivero">' +
            '<div class="card-head"><h2>' + (fv.id ? 'Editar vivero' : 'Nuevo vivero') + '</h2>' +
                '<button type="button" class="btn btn-sm" data-action="viv-cancelar">Cancelar</button></div>' +
            '<div class="grid-form">' +
                '<label class="field ancho">Nombre del vivero<input type="text" data-bind="viveros.form.nombre" value="' + esc(fv.nombre) + '" placeholder="Ej: 12_VIVERO_SELF_2026C_6" autocomplete="off"></label>' +
                '<div class="field">Tipo<div class="seg">' + cat.tiposVivero.map(function (t) {
                    return '<button type="button" class="verde" data-action="viv-tipo" data-valor="' + esc(t) + '" aria-pressed="' + (fv.tipo === t) + '">' + esc(t) + '</button>';
                }).join('') + '</div></div>' +
                '<label class="field">Lugar<select data-bind="viveros.form.lugar">' + opciones(lugares, fv.lugar) + '</select></label>' +
                '<label class="field">Temporada<input type="text" data-bind="viveros.form.temporada" value="' + esc(fv.temporada) + '" placeholder="Ej: 2026C" maxlength="5"></label>' +
                '<label class="field">Fecha de siembra<input type="date" data-bind="viveros.form.fecha_siembra" value="' + esc(fv.fecha_siembra) + '" max="' + aISO(hoy()) + '">' +
                    '<span class="kpi-sub" style="font-weight:400">' + (dds !== null && dds >= 0 ? 'Hoy: ' + dds + ' DDS' : '') + '</span></label>' +
                '<div class="field">¿Activo?<div class="seg">' +
                    '<button type="button" class="si" data-action="viv-form-activo" data-valor="1" aria-pressed="' + fv.activo + '">Sí</button>' +
                    '<button type="button" class="no" data-action="viv-form-activo" data-valor="0" aria-pressed="' + !fv.activo + '">No</button>' +
                '</div></div>' +
                '<label class="field ancho">Estudio en BMS<select data-bind="viveros.form.study_dbid"><option value="">- Sin vincular por ahora -</option>' +
                    estudios.map(function (e) {
                        var usado = viveroConEstudio(e.study_dbid, fv.id);
                        return '<option value="' + e.study_dbid + '"' + (String(e.study_dbid) === fv.study_dbid ? ' selected' : '') + (usado ? ' disabled' : '') + '>' +
                            e.study_dbid + ' · ' + esc(e.nombre) + (usado ? ' (ya vinculado a ' + esc(usado.nombre) + ')' : '') + '</option>';
                    }).join('') + '</select>' +
                    '<span class="kpi-sub" style="font-weight:400">Elige el estudio exacto. Solo se muestran los de la temporada ' + esc(fv.temporada || '') + '.</span></label>' +
                '</div>' +
                (elegido && elegido.nombre !== fv.nombre.trim() ? '<div class="notice warn">El estudio elegido se llama <b>' + esc(elegido.nombre) + '</b> en BMS y el vivero <b>' + esc(fv.nombre || '(sin nombre)') + '</b>. Verifica que sea correcto antes de guardar.' +
                    '<div style="margin-top:8px"><button type="button" class="btn btn-sm" data-action="viv-usar-nombre-bms">Usar el nombre de BMS</button></div></div>': '') +
                (elegido && elegido.nombre === fv.nombre.trim() ? '<div class="notice muted">✓ El nombre coincide con el estudio de BMS.</div>' : '') +
                '<div class="field-inline"><button type="button" class="btn btn-primary" data-action="viv-guardar"' + (estado.guardando ? ' disabled' : '') + '>' +
                    (estado.guardando ? 'Guardando…' : fv.id ? 'Guardar cambios' : 'Crear vivero') + '</button></div>' +
            '</section>';
    }

    function tieneRegistros(id) {
        return D.registro_riegos.concat(D.registro_aplicaciones).some(function (r) { return r.vivero_id === id; });
    }

    function guardarVivero() {
        if (estado.guardando) return;   // evita el doble toque
        var fv = estado.viveros.form;
        var nombre = fv.nombre.trim(), temporada = fv.temporada.trim().toUpperCase();
        if (!nombre) return toast('Escribe el nombre del vivero', true);
        if (!/^\d{4}[A-Z]$/.test(temporada)) return toast('La temporada debe tener el formato 2026C', true);
        if (!fv.lugar) return toast('Elige el lugar', true);
        if (!fv.fecha_siembra) return toast('Indica la fecha de siembra', true);
        if (fv.fecha_siembra > aISO(hoy())) return toast('La fecha de siembra no puede ser futura', true);
        var repetido = D.viveros.filter(function (v) { return v.id !== fv.id && v.nombre.toLowerCase() === nombre.toLowerCase(); })[0];
        if (repetido) return toast('Ya existe un vivero con ese nombre (' + repetido.temporada + ')', true);
        var study = fv.study_dbid ? Number(fv.study_dbid) : null;
        if (study && viveroConEstudio(study, fv.id)) return toast('Ese estudio de BMS ya está vinculado a otro vivero', true);
        var antes = fv.id ? viveroPorId(fv.id) : null;
        // Cada registro guarda su propia copia del lugar y la temporada: no se cambian si el vivero ya tiene registros
        if (antes && (antes.lugar !== fv.lugar || antes.temporada !== temporada) && tieneRegistros(antes.id))
            return toast('Este vivero ya tiene registros: no se puede cambiar el lugar ni la temporada', true);

        var datos = { nombre: nombre, tipo: fv.tipo, lugar: fv.lugar, temporada: temporada, fecha_siembra: fv.fecha_siembra, activo: fv.activo, study_dbid: study };
        estado.guardando = true;
        render();
        // SUPABASE: insert o update en viveros. Las reglas RLS solo lo permiten con el permiso "viveros". El id lo pone la base.
        var consulta = antes ? SB.cliente.from('viveros').update(datos).eq('id', antes.id) : SB.cliente.from('viveros').insert(datos);
        consulta.select().single().then(function (res) {
            estado.guardando = false;
            if (res.error) {
                render();
                return toast(res.error.code === '23505' ? 'Ya existe un vivero con ese nombre' : errorGuardar(res.error), true);
            }
            if (antes) Object.assign(antes, SB.mapVivero(res.data)); else D.viveros.push(SB.mapVivero(res.data));
            toast(antes ? 'Vivero actualizado' : 'Vivero creado' + (study ? '' : ' · recuerda vincularlo con BMS'));
            estado.viveros.form = null;
            render();
        });
    }

    function cambiarActivoVivero(id) {
        if (estado.guardando) return;
        var v = viveroPorId(id);
        estado.guardando = true;
        // SUPABASE: update viveros set activo = not activo
        SB.cliente.from('viveros').update({ activo: !v.activo }).eq('id', id).select().single().then(function (res) {
            estado.guardando = false;
            if (res.error) return toast(errorGuardar(res.error), true);
            Object.assign(v, SB.mapVivero(res.data));
            toast(v.activo ? 'Vivero activado: vuelve a aparecer en Captura' : 'Vivero desactivado: ya no aparece en Captura');
            render();
        });
    }

     // -------------------------------------------------------------
     // PANTALLA 6 · DETALLE DE UN VIVERO (#/vivero/ID)
     // Avance contra el plan, riegos, registros y última subida a BMS.
     // -------------------------------------------------------------
    function renderDetalleVivero() {
        var v = viveroPorId(idDeRuta());
        if (!v || !veLugar(v.lugar)) return '<div class="notice warn">No se encontró el vivero. <a href="#/panel">Volver al Panel</a></div>';

        var dds = ddsDe(v), siembra = deISO(v.fecha_siembra);
        var plan = planVigente('aplicaciones', v.lugar, v.temporada);
        var e = v.study_dbid ? estudioPorId(v.study_dbid) : null;
        function masReciente(a, b) { return a.marca_temporal < b.marca_temporal ? 1 : -1; }

        // SUPABASE: select * from registro_aplicaciones / registro_riegos where vivero_id = v.id order by marca_temporal desc
        var regsApli = aplicacionesValidas().filter(function (r) { return r.vivero_id === v.id; }).sort(masReciente);
        var regsRiego = riegosValidos().filter(function (r) { return r.vivero_id === v.id; }).sort(masReciente);


        // ---- Avance contra el plan: estado de cada aplicación ----
        var filasPlan = avancePlan(v);
                // Mismo cumplimiento de aplicaciones que el Panel
        var cump = cumplimientoAplicaciones(v);
        var pctApli = cump.evaluadas ? Math.round(cump.aTiempo / cump.evaluadas * 100) : null;
        var claseApli = pctApli === null ? '' : pctApli >= 90 ? 'good' : pctApli < 75 ? 'bad' : 'warn';
        var atrasadas = filasPlan.filter(function (x) { return x.est === 'atrasada'; }).length;

        function pillPlan(x) {
            if (x.est === 'hecha') return '<span class="pill ok">Hecha · ' + ddmm(deISO(x.reg.fecha_real)) + '</span>';
            if (x.est === 'parcial') return '<span class="pill warn">Parcial · ' + ddmm(deISO(x.reg.fecha_real)) + '</span>';
            if (x.est === 'no') return '<span class="pill err">No realizada</span>';
            if (x.est === 'atrasada') { var n = dds - x.f.dds_fin; return '<span class="pill err">Atrasada ' + n + (n=== 1 ? ' día' : ' días') + '</span>'; }
            if (x.est === 'ventana') return '<span class="pill ok">En ventana</span>';
            return '<span class="kpi-sub">Próxima</span>';
        }
        var marcaHoy = '<div class="hoy">Hoy · ' + dds + ' DDS</div>', marcaPuesta = false;
        var lineas = filasPlan.map(function (x) {
            var f = x.f, ini = sumarDias(siembra, f.dds_inicio), fin = sumarDias(siembra, f.dds_fin);
            var antes = '';
            if (!marcaPuesta && f.dds_inicio > dds) { marcaPuesta = true; antes = marcaHoy; }
            return antes + '<div><b>#' + f.num + '</b><span>' + esc(f.producto) + 
                (/opc/i.test(f.observacion) ? ' <span class="pill warn">Opcional</span>' : '') +
                '<small>' + esc(f.dds_ventana + ' · ' + f.etapa) + ' · ' + (f.dds_inicio === f.dds_fin ? ddmm(ini) : ddmm(ini) + '-' + ddmm(fin)) + '</small></span>' +
                pillPlan(x) + '</div>'; 
        }).join('') + (marcaPuesta ? '' : marcaHoy);

        // ---- Riegos: últimos 28 días (o desde la siembra si es más reciente) ----
        var desde = sumarDias(hoy(), -27);
        if (siembra > desde) desde = siembra;
        var diasR = [];
        for (var d = desde; d <= hoy(); d = sumarDias(d, 1)) diasR.push(d);
        var letras = { S: 'Sí', J: 'J', N: 'No', X: '-' };
        var conDato = 0, cumplidos = 0;
        var celdas = diasR.map(function (d) {
            var est = estadoRiegoDia(v.id, aISO(d));
            if (est !== 'X') conDato++;
            if (est === 'S' || est === 'J') cumplidos++;
            return '<div class="dia"><small>' + diaCorto(d) + '</small><span class="celda ' + est + '">' + letras[est] + '</span></div>';
        }).join('');
        var pct = conDato ? Math.round(cumplidos / conDato * 100) : null;
        var claseRiego = pct === null ? '' : pct >= 90 ? 'good' : pct < 75 ? 'bad' : 'warn'; // mismos umbrales que el Panel

        // --- Tablas de registros (los 15 más recientes; el historial completo será B.4) ----
        var tablaRiegos = regsRiego.length
            ? '<div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Efectivo</th><th>Detalle</th><th>Hora</th></tr></thead><tbody>' +
                regsRiego.slice(0, 15).map(function (r) {
                    return '<tr><td style="white-space:nowrap">' + ddmm(deISO(r.fecha_riego)) + '</td><td>' +
                        (r.riego_efectivo === 'SI' ? '<span class="pill ok">Sí</span>' : '<span class="pill err">No</span>') + '</td><td>' +
                        esc(r.riego_efectivo === 'SI' ? r.tipo_riego : (r.razon_no || 'Sin motivo')) + '</td><td class="mono">' + horaDe(r.marca_temporal) + '</td></tr>';
                }).join('') + '</tbody></table></div>'
            : '<div class="notice muted">Sin riegos registrados.</div>';
        
        var porNum = {};
        (plan ? plan.filas : []).forEach(function (f) { porNum[String(f.num)] = f; });
        var tablaApli = regsApli.length
                ? '<div class="table-wrap"><table><thead><tr><th>#</th><th>Producto</th><th>Realizado</th><th>Fecha</th></tr></thead><tbody>' +
                    regsApli.slice(0, 15).map(function (r) {
                        var f = porNum[r.num_aplicacion];
                        var cls = { SI: 'ok', PARCIAL: 'warn', NO: 'err' }[r.realizado], txt = { SI: 'Sí', PARCIAL: 'Parcial', NO: 'No'}[r.realizado];
                        return '<tr><td><b>' + (r.num_aplicacion === 'EXTRA' ? 'Extra' : esc(r.num_aplicacion)) + '</b></td><td>' + esc(f ? f.producto : 'Fuera de plan') + '</td>' +
                            '<td><span class="pill ' + cls + '">' + txt + '</span></td><td style="white-space:nowrap">' + (r.fecha_real ? ddmm(deISO(r.fecha_real)):  '-') + '</td></tr>';
                    }).join('') + '</tbody></table></div>'
                : '<div class="notice muted">Sin aplicaciones registradas.</div>';

        // ---- Última subida a BMS ---
        var sync = D.sync.resultados.filter(function (x) { return x.vivero_id === v.id; })[0];
        var estSync = sync ? estadoSync(sync) : null;

        return '' +
            '<header class="page-head">' +
                '<div><div class="eyebrow">' + (puede('viveros') ? '<a href="#/viveros">Viveros</a>' : 'Viveros') + ' · ' + esc(v.lugar + ' · ' + v.temporada) + '</div>' +
                    '<h1 class="titulo-vivero">' + esc(v.nombre) + '</h1>' +
                    '<p class="lead">' + esc(v.tipo) + ' · siembra ' + ddmmaaaa(v.fecha_siembra) + '  · ' + dds + ' DDS · ' +
                        (v.study_dbid ? 'Estudio BMS ' + v.study_dbid + (e && e.nombre !== v.nombre ? ' (en BMS: ' + esc(e.nombre) + ')' : '')
                                        : '<b style="color:var(--warn-fg)">Sin estudio en BMS</b>') +
                        (v.activo ?  '' : ' · <b>Inactivo</b>') + '</p></div>' +
                (v.activo
                    ? '<div class="field-inline det-botones">' +
                        (v.study_dbid || !puede('viveros') ? '' : '<button type="button" class="btn" data-action="sync-accion" data-valor="Vincular" data-id="' + v.id + '" data-vivero="' + esc(v.nombre) + '">Vincular con BMS</button>') +
                        (puede('registrar') ? '<button type="button" class="btn btn-blue" data-action="det-capturar" data-modo="riego" data-valor="' + v.id + '">Registrar riego</button>' +
                        '<button type="button" class="btn btn-primary" data-action="det-capturar" data-modo="apli" data-valor="' + v.id + '">Registrar aplicación</button>' : '') +
                    '</div>'
                :   '<div class="notice muted">Vivero inactivo: actívalo en Viveros para registrar.</div>') +
                (puede('exportar') ? '<button type="button" class="btn" data-action="det-exportar" data-valor="' + v.id + '">Descargar Excel</button>' : '') +
            '</header>' +

            '<section class="kpis" aria-label="Indicadores del vivero">' +
                kpi('Días desde la siembra', dds +  ' DDS', 'Siembra ' + ddmmaaaa(v.fecha_siembra), '') +
                kpi('Cumplimiento de aplicaciones', pctApli === null ? '-' : pctApli + ' %',
                    plan ? cump.aTiempo + ' de ' + cump.evaluadas + ' a tiempo (±' + MARGEN_DIAS + ' días)' : 'Sin plan vigente', claseApli) +
                kpi('Aplicaciones atrasadas', atrasadas, 'Fuera de la ventana del plan', atrasadas ? 'bad' : 'good') + 
                kpi('Cumplimiento de riego', pct === null ? '-' : pct + ' %', 'Últimos ' + diasR.length + ' días, justificados incluidos', claseRiego) +
            '</section>' +

            '<section class="row">' + 
                '<div class="card grow-3">' +
                    '<div class="card-head"><h2>Avance contra el plan</h2>' +
                        (plan ? '<span class="kpi-sub">Plan ' + esc(v.lugar + ' ' + v.temporada) + ' · versión ' + plan.version + '</span>' : '') + '</div>' +
                    (plan ? '<div class="plan-linea">' + lineas + '</div>' 
                        : '<div class="notice warn">No hay plan vigente para ' + esc(v.lugar + ' ' + v.temporada) + '.</div>') +
                    '</div>' +
                    '<div class="stack grow-2">' +
                        '<div class="card"><div class="card-head"><h2>Riegos</h2><span class="kpi-sub">Últimos ' + diasR.length + ' días</span></div>' +
                            '<div class="riegos-vivero">' + celdas + '</div></div>' +
                    '<div class="card"><h2>Última subida a BMS</h2>' +
                        (sync
                            ?   '<div><span class="pill ' + estSync.cls + '">' + esc(estSync.txt) + '</span></div>' +
                                '<div class="lista-simple">' +
                                    (sync.en ? '<div><span>Cuándo</span><b>' + cuandoSync(sync) + '</b></div>' : '') +
                                    '<div><span>Aplicaciones</span><b>' + (sync.ap_filas || 0) + ' filas</b></div>' +
                                    '<div><span>Riegos</span><b>' + (sync.r_filas || 0) + ' filas</b></div>' +
                                '</div>' +
                                (sync.error ? '<div class="notice err">' + esc(sync.error) + '</div>' : '')
                            :   '<div class="kpi-sub">Todavía no ha entrado en una corrida.</div>') +
                    '</div>' +
                '</div>' +
            '</section>' +

            '<section class="row">' +
                '<div class="card grow-1"><div class="card-head"><h2>Riegos registrados</h2><a href="#/registros" data-action="reg-ver-vivero" data-valor="' + v.id + '" data-tipo="riego">Ver todos</a></div>' + tablaRiegos + '</div>' +
                '<div class="card grow-1"><div class="card-head"><h2>Aplicaciones registradas</h2><a href="#/registros" data-action="reg-ver-vivero" data-valor="' + v.id + '" data-tipo="apli">Ver todos</a></div>' + tablaApli + '</div>' +
            '</section>';                        
    }
    
    // --------------------------------------------------
    // PANTALLA 7 · HISTORIAL DE REGISTROS (#/registros)
    // Buscar, filtrar, corregir y anular. Nada se borra: lo anulado queda con su motivo
    // --------------------------------------------------
    function nuevoFiltroRegistros() {
        return { tipo: 'ambos', viveroId: '', lugar: 'Todos', desde: aISO(sumarDias(hoy(), -13)), hasta: aISO(hoy()),
                 ver: 'todos', problemas: false, texto: '', editando: null, anulando: null, form: null, motivo: '', motivoDetalle: '' };
    }
    function cerrarFormsRegistro() {
        var f = estado.registros;
        f.editando = null; f.anulando = null; f.form = null; f.motivo = ''; f.motivoDetalle = '';
    }
    // Busca un registro (riego o aplicación) por su submission_id
    function buscarRegistro(id) {
        var r = D.registro_riegos.filter(function (x) { return x.submission_id === id; })[0];
        if (r) return { t: 'riego', r: r };
        r = D.registro_aplicaciones.filter(function (x) { return x.submission_id === id; })[0];
        return r ? { t: 'apli', r: r } : null;
    }
    function resumenRegistro(x) {
        var r = x.r;
        if (x.t === 'riego') return r.riego_efectivo === 'SI' ? 'Sí · ' + (r.tipo_riego || '') : 'No · ' + (r.razon_no || 'sin motivo');
        var txt = { SI: 'Sí', PARCIAL: 'Parcial', NO: 'No' }[r.realizado];
        if (r.realizado === 'NO') return txt + ' · ' + (r.razon_no || 'sin motivo');
        if (r.realizado === 'PARCIAL') return txt + ' · ' + (r.cambio || 'sin cambio anotado');
        return txt; 
    }
    function textoCorrecciones(r, t) {
        (r.correcciones || []).forEach(function (c) {
            if (c.antes && typeof c.antes === 'object') c.antes = resumenRegistro({ t: t, r: c.antes });
        });
    }
    function queAplicacion(r, v) {
        if (r.num_aplicacion === 'EXTRA') return 'EXTRA · ' + (r.extra_producto || 'fuera de plan');
        var plan = planVigente('aplicaciones', v.lugar, v.temporada);
        var f = plan ? plan.filas.filter(function (f) { return String(f.num) === r.num_aplicacion; })[0] : null;
        return '#' + r.num_aplicacion + (f ? ' · ' + f.producto : '');
    }
    // Problemas que vale la pena revisar (solo en registros no anulados)
    function problemaDe(x) {
        var r = x.r;
        if (r.anulado) return '';
        if (x.t === 'riego') {
            if (r.riego_efectivo === 'NO' && !r.razon_no) return 'NO sin motivo';
            if (riegosDe(r.vivero_id, r.fecha_riego).length > 1) return 'Posible duplicado';
        } else {
            if (r.realizado === 'PARCIAL' && r.num_aplicacion !== 'EXTRA' && !r.cambio) return 'Parcial sin cambio anotado';
            if (r.num_aplicacion !== 'EXTRA' && r.realizado !== 'NO' && aplicacionesValidas().filter(function (o) {
                return o.vivero_id === r.vivero_id && o.num_aplicacion === r.num_aplicacion && o.realizado !== 'NO';
            }). length > 1) return 'Posible duplicado';
        }
        return '';
    }

    function renderRegistros() {
        var f = estado.registros;
        var lugares = ['Todos'].concat(unicos(D.viveros.filter(function (v) { return veLugar(v.lugar); }).map(function (v) { return v.lugar; })));
        var texto = f.texto.trim().toLowerCase();

        // SUPABASE: dos consultas (registros_riegos y registros_aplicaciones) con los mismos filtros, unidas aquí
        var lista = [];
        D.registro_riegos.forEach(function (r) { lista.push({ t: 'riego', r: r, fecha: r.fecha_riego }); });
        D.registro_aplicaciones.forEach(function (r) { lista.push({ t: 'apli', r: r, fecha: r.fecha_real || String(r.marca_temporal).slice(0, 10) }); });

        var todas = lista.filter(function (x) {
            var v = viveroPorId(x.r.vivero_id);
            if (!v || !veLugar(v.lugar)) return false;
            x.v = v;
            x.problema = problemaDe(x);
            x.que = x.t === 'riego' ? 'Riego' : queAplicacion(x.r, v);
            x.resumen = resumenRegistro(x);
            if (f.tipo !== 'ambos' && x.t !== f.tipo) return false;
            if (f.viveroId && String(v.id) !== f.viveroId) return false;
            if (f.lugar !== 'Todos' && v.lugar !== f.lugar) return false;
            if (f.desde && x.fecha < f.desde) return false;
            if (f.hasta && x.fecha > f.hasta) return false;
            if (f.ver === 'vigentes' && x.r.anulado) return false;
            if (f.ver === 'anulados' && !x.r.anulado) return false;
            if (f.problemas && !x.problema) return false;
            if (texto && (v.nombre + ' ' + x.que + ' ' + x.resumen + ' ' + (x.r.observaciones || '') + ' ' + (x.r.motivo_anulacion || '')).toLowerCase().indexOf(texto) < 0) return false;
            return true;
        }).sort(function (a, b) {
            if (a.fecha !== b.fecha) return a.fecha < b.fecha ? 1 : -1;
            return a.r.marca_temporal < b.r.marca_temporal ? 1 : -1;
        });
        var conProblema = todas.filter(function (x) { return x.problema; }).length;
        f.resultado = todas;   // lo que se exporta a Excel

        var filas = todas.slice(0, 100).map(function (x) {
            var r = x.r, id = r.submission_id;
            var detalle = (x.t === 'apli' ? '<b>' + esc(x.que) + '</b><br>' : '') +
                '<span' + (r.anulado ? ' class="tachado"' : '') + '>' + esc(x.resumen) + '</span>' +
                (x.problema ? ' <span class="pill err">' + esc(x.problema) + '</span>' : '') +
                (r.observaciones ? '<div class="kpi-sub">' + esc(r.observaciones) + '</div>' : '') +
                (r.correcciones || []).map(function (c) {
                    return '<div class="kpi-sub">Corregido ' + ddmm(deISO(c.en.slice(0, 10))) + ' ' + horaDe(c.en) + ' por ' + esc(c.por) + ' · antes: ' + esc(c.antes) + '</div>';
                }).join('') +
                (r.anulado ? '<div style="margin-top:4px"><span class="pill err">Anulado</span> <span class="kpi-sub">' + esc(r.motivo_anulacion) +
                    ' · ' + esc(r.anulado_por) + ', ' + ddmm(deISO(r.anulado_en.slice(0, 10))) + ' ' + horaDe(r.anulado_en) + '</span></div>' : '');
            var acciones = r.pendiente ? '<span class="pill warn">Sin enviar</span>' : r.anulado ? '' :
                (puede('corregir') ? '<button type="button" class="btn btn-sm" data-action="reg-corregir" data-valor="' + id + '">Corregir</button> ' : '') +
                (puede('anular') ? '<button type="button" class="btn btn-sm" data-action="reg-anular" data-valor="' + id + '">Anular</button>' : '');
            return '<tr class="' + (r.anulado ? 'fila-anulada' : x.problema ? 'fila-err' : '') + '">' +
                '<td style="white-space:nowrap">' + ddmmaaaa(x.fecha) + '</td>' +
                '<td><a class="mono" href="#/vivero/' + x.v.id + '">' + esc(x.v.nombre) + '</a></td>' +
                '<td>' + (x.t == 'riego' ? '<span class="pill info">Riego</span>' : '<span class="pill ok">Aplicación</span>') + '</td>' +
                '<td>' + detalle + '</td>' +
                '<td class="mono" style="white-space:nowrap">' + ddmm(deISO(String(r.marca_temporal).slice(0, 10))) + ' ' + horaDe(r.marca_temporal) + '</td>' +
                '<td style="text-align:right;white-space:nowrap">' + acciones + '</td></tr>' +
                (f.editando === id ? formCorreccion(x) : '') +
                (f.anulando === id ? formAnulacion(): '');
        }).join('');

        return '' +
            '<header class="page-head"><div><div class="eyebrow">Registros</div><h1>Historial de registros</h1>' +
                '<p class="lead">Busca, corrige o anula riegos y aplicaciones. Nada se borra: lo anulado queda tachado con su motivo, deja de contar y no se sube a BMS.</p></div></header>' +
            
                '<section class="card">' +
                    '<div class="filtros-registros">' +
                        '<label class="field">Vivero<select data-bind="registros.viveroId"><option value="">Todos</option>' +
                            D.viveros.filter(function (v) { return veLugar(v.lugar); }).sort(porNombre).map(function (v) {
                                return '<option value="' + v.id + '"' + (String(v.id) === f.viveroId ? ' selected' : '') + '>' + esc(v.nombre) + '</option>';
                            }).join('') + '</select></label>' +
                        '<label class="field">Lugar<select data-bind="registros.lugar">' + opciones(lugares, f.lugar) + '</select></label>' +
                        '<label class="field">Desde<input type="date" data-bind="registros.desde" value="' + f.desde + '" max="' + aISO(hoy()) + '"></label>' +
                        '<label class="field">Hasta<input type="date" data-bind="registros.hasta" value="' + f.hasta + '" max="' + aISO(hoy()) + '"></label>' +
                        '<label class="field">Buscar<input type="text" data-bind="registros.texto" value="' + esc(f.texto) + '" placeholder="Producto, motivo... y Enter"></label>' +
                    '</div>' +
                    '<div class="card-head">' +
                        '<div class="field-inline">' +
                            '<div class="seg">' + [['ambos', 'Ambos'], ['riego', 'Riegos'], ['apli', 'Aplicaciones']].map(function (o){
                                return '<button type="button" class="verde" data-action="reg-tipo" data-valor="' + o[0] + '" aria-pressed="' + (f.tipo === o[0]) + '">' + o[1] + '</button>';
                            }).join('') + '</div>' +
                            '<div class="seg">' + [['todos', 'Todos'], ['vigentes', 'Vigentes'], ['anulados', 'Anulados']].map(function (o) {
                                return '<button type="button" class="verde" data-action="reg-ver" data-valor="' + o[0] + '" aria-pressed="' + (f.ver === o[0]) + '">' + o[1] + '</button>';
                            }).join('') + '</div>' +
                            '<button type="button" class="btn btn-filtro" data-action="reg-problemas" aria-pressed="' + f.problemas + '">Solo con problemas' + (conProblema ? ' (' + conProblema + ')' : '') + '</button>' +
                            '<button type="button" class="btn" data-action="reg-limpiar">Limpiar filtros</button>' +
                            (puede('exportar') ? '<button type="button" class="btn" data-action="reg-exportar"' + (todas.length ? '' : ' disabled') + '>Descargar Excel</button>' : '') +
                        '</div>' +
                        '<span class="kpi-sub">' + todas.length  + ' registro(s)' + (todas.length > 100 ? ' · se muestran los 100 más recientes' : '') + '</span>' +
                    '</div>' +
                    (todas.length
                        ? '<div class="table-wrap"><table style="min-width:860px"><thead><tr><th>Fecha</th><th>Vivero</th><th>Tipo</th><th>Detalle</th><th>Registrado</th><th><span class="oculto">Acciones</span></th></tr></thead><tbody>' +
                           filas + '</tbody></table></div>'
                        : '<div class="notice muted">No hay registros con estos filtros.</div>') +
                '</section>';
    }

    // Fila con el formulario de corrección, debjajo del registro
    function formCorreccion(x) {
        var fc = estado.registros.form, cat = D.catalogos, hoyISO = aISO(hoy());
        function boton(campo, valor, txt, cls) {
            return '<button type="button" class="' + cls + '" data-action="reg-set" data-campo="' + campo + '" data-valor="' + valor + '" aria-pressed="' + (fc[campo] === valor) + '">' + txt + '</button>';
        }
        var campos = x.t === 'riego'
            ? '<label class="field">Fecha del riego<input type="date" data-bind="registros.form.fecha" value="' + fc.fecha + '" max="' + hoyISO + '"></label>' +
              '<div class="field">¿Riego efectivo?<div class="seg">' + boton('efectivo', 'SI', 'Sí', 'si') + boton('efectivo', 'NO', 'No', 'no') + '</div></div>' +
              (fc.efectivo === 'SI' ? '<label class="field">Tipo de riego<select data-bind="registros.form.tipoRiego"><option value="">- Selecciona -</option>' + opciones(cat.tiposRiego, fc.tipoRiego) + '</select></label>' : '') +
              (fc.efectivo === 'NO' ? '<label class="field">Razón (obligatoria)<select data-bind="registros.form.razon"><option value="">- Selecciona -</option>' + opciones(cat.razonesRiegoNo, fc.razon) + '</select></label>' : '') 
            : '<div class="field">¿Se realizó?<div class="seg">' + boton('realizado', 'SI', 'Sí', 'si') + boton('realizado', 'PARCIAL', 'Parcial', 'parcial') + boton('realizado', 'NO', 'No', 'no') + '</div></div>' +
              (fc.realizado !== 'NO' ? '<label class="field">Fecha real<input type="date" data-bind="registros.form.fechaReal" value="' + fc.fechaReal + '" max="' + hoyISO + '"></label>' : '') +
              (fc.realizado === 'PARCIAL' && x.r.num_aplicacion !== 'EXTRA' ?
                '<div class="field">¿Qué cambió vs el plan? (obligatorio, puedes elegir los dos)<div class="chips">' +
                    '<button type="button" data-action="reg-cambio" data-valor="cambioDosis" aria-pressed="' + fc.cambioDosis + '">Dosis</button>' +
                    '<button type="button" data-action="reg-cambio" data-valor="cambioProducto" aria-pressed="' + fc.cambioProducto + '">Producto</button>' +
                '</div></div>' +
                (fc.cambioDosis ? '<label class="field">Dosis que se aplicó<input type="text" data-bind="registros.form.dosisAplicada" value="' + esc(fc.dosisAplicada) + '" placeholder="Ej: 0.10 L/mz"></label>' : '') +
                (fc.cambioProducto ? '<label class="field">Producto que NO se aplicó<input type="text" data-bind="registros.form.productoNoAplicado" value="' + esc(fc.productoNoAplicado) + '" placeholder="Ej: Winner"></label>' +
                    '<label class="field">Producto que se aplicó en su lugar (opcional)<input type="text" data-bind="registros.form.productoAplicado" value="' + esc(fc.productoAplicado) + '" placeholder="Ej: Ampligo"></label>' : '') : '') +
              (fc.realizado === 'NO' ? '<label class="field">Razón (obligatoria)<select data-bind="registros.form.razon"><option value="">- Selecciona -</option>' + opciones(cat.razonesAplicacionNo, fc.razon) + '</select></label>' : '');
        return '<tr class="fila-form"><td colspan="6"><div class="form-registro">' +
            '<div><b>Corregir registro</b><div class="kpi-sub">El vivero y la aplicación no se cambian. Si están equivocados, anula este registro y capturalo de nuevo.</div></div>' +
            '<div class="grid-form">' + campos +
                '<label class="field ancho">Observaciones<input type="text" data-bind="registros.form.obs" value="' + esc(fc.obs) + '"></label></div>' +
            '<div class="field-inline"><button type="button" class="btn btn-primary" data-action="reg-guardar"' + (estado.guardando ? ' disabled' : '') + '>' +
                (estado.guardando ? 'Guardando…' : 'Guardar corrección') + '</button>' +
                '<button type="button" class="btn" data-action="reg-cancelar">Cancelar</button></div>' +
        '</div></td></tr>';
    }

    // fila con el formulario de anulación: el motivo es obligatorio
    function formAnulacion() {
        var f = estado.registros;
        return '<tr class="fila-form"><td colspan="6"><div class="form-registro anular">' +
            '<div><b>Anular registro</b><div class="kpi-sub">No se borra: queda tachado con su motivo, deja de contar en Panel y Detalle y no se sube a BMS.</div></div>' +
            '<div class="grid-form">' +
                '<label class="field">Motivo (obligatorio)<select data-bind="registros.motivo"><option value="">- Selecciona -</option>' + opciones(D.catalogos.motivosAnulacion, f.motivo) + '</select></label>' +
                '<label class="field ancho">Detalle' + (f.motivo === 'Otro' ? ' (obligatorio)' : ' (opcional)') +
                    '<input type="text" data-bind="registros.motivoDetalle" value="' + esc(f.motivoDetalle) + '" placeholder="Ej: se registró dos veces desde dos tablets"></label>' +
                '</div>' +
                '<div class="field-inline"><button type="button" class="btn btn-rojo" data-action="reg-confirmar-anular"' + (estado.guardando ? ' disabled' : '') + '>' +
                    (estado.guardando ? 'Guardando…' : 'Confirmar anulación') + '</button>' +
                    '<button type="button" class="btn" data-action="reg-cancelar">Cancelar</button></div>' +
        '</div></td></tr>';
    }

    function abrirCorreccion(id) {
        var x = buscarRegistro(id), r = x.r;
        cerrarFormsRegistro();
        estado.registros.editando = id;
        estado.registros.form = x.t === 'riego'
            ? { fecha: r.fecha_riego, efectivo: r.riego_efectivo, tipoRiego: r.tipo_riego || '', razon: r.razon_no || '', obs: r.observaciones || '' }
            : { realizado: r.realizado, fechaReal: r.fecha_real || aISO(hoy()), razon: r.razon_no || '', obs: r.observaciones || '',
                // PARCIAL: se llena con las columnas reales (cambio_algo, dosis_aplicada, producto_no_aplicado, producto_aplicado)
                cambioDosis: /DOSIS/.test(r.cambio_algo), cambioProducto: /PRODUCTO/.test(r.cambio_algo),
                dosisAplicada: r.dosis_aplicada || '', productoNoAplicado: r.producto_no_aplicado || '', productoAplicado: r.producto_aplicado || '' };
        render();
    }

    // Mensaje claro cuando Supabase no acepta un cambio
    function errorGuardar(err) {
        if (!navigator.onLine || /fetch|network/i.test(err.message)) return 'Sin señal: no se guardó. Intenta de nuevo cuando tengas conexión';
        if (err.code === 'PGRST116') return 'No se guardó: tu rol no puede cambiar este registro';
        return 'No se guardó: ' + err.message;
    }

    function guardarCorreccion() {
        if (estado.guardando) return;   // evita el doble toque
        var x = buscarRegistro(estado.registros.editando), r = x.r, fc = estado.registros.form, hoyISO = aISO(hoy());
        var tabla, cambios;
        if (x.t === 'riego') {
            if (!fc.fecha) return toast('Indica la fecha del riego', true);
            if (fc.fecha > hoyISO) return toast('La fecha no puede ser futura', true);
            if (fc.efectivo === 'SI' && !fc.tipoRiego) return toast('Elige el tipo de riego', true);
            if (fc.efectivo === 'NO' && !fc.razon) return toast('La razón es obligatoria cuando no se regó', true);
            tabla = 'registro_riegos';
            cambios = { fecha_riego: fc.fecha, riego_efectivo: fc.efectivo, tipo_riego: fc.efectivo === 'SI' ? fc.tipoRiego : null,
                        razon_no: fc.efectivo === 'NO' ? fc.razon : null, observaciones: fc.obs.trim() || null };
        } else {
            var parcial = fc.realizado === 'PARCIAL' && r.num_aplicacion !== 'EXTRA';
            if (fc.realizado !== 'NO' && !fc.fechaReal) return toast('Indica la fecha real', true);
            if (fc.realizado !== 'NO' && fc.fechaReal > hoyISO) return toast('La fecha no puede ser futura', true);
            if (parcial && !fc.cambioDosis && !fc.cambioProducto) return toast('Indica si cambió la dosis, el producto o los dos', true);
            if (parcial && fc.cambioDosis && !fc.dosisAplicada.trim()) return toast('Escribe la dosis que se aplicó', true);
            if (parcial && fc.cambioProducto && !fc.productoNoAplicado.trim()) return toast('Escribe qué producto no se aplicó', true);
            if (fc.realizado === 'NO' && !fc.razon) return toast('La razón es obligatoria cuando no se realizó', true);
            tabla = 'registro_aplicaciones';
            // Mismas columnas que guarda Captura
            cambios = { realizado: fc.realizado, fecha_real: fc.realizado === 'NO' ? null : fc.fechaReal,
                        cambio_algo: parcial ? (fc.cambioDosis && fc.cambioProducto ? 'DOSIS Y PRODUCTO' : fc.cambioDosis ? 'DOSIS' : 'PRODUCTO') : null,
                        dosis_aplicada: parcial && fc.cambioDosis ? fc.dosisAplicada.trim() : null,
                        producto_no_aplicado: parcial && fc.cambioProducto ? fc.productoNoAplicado.trim() : null,
                        producto_aplicado: parcial && fc.cambioProducto ? (fc.productoAplicado.trim() || null) : null,
                        razon_no: fc.realizado === 'NO' ? fc.razon : null, observaciones: fc.obs.trim() || null };
        }
        var hubo = Object.keys(cambios).some(function (k) { return String(r[k] || '') !== String(cambios[k] || ''); });
        if (!hubo) return toast('No hay cambios para guardar', true);
        var antes = resumenRegistro(x);
        estado.guardando = true;
        render();
        // SUPABASE: solo se mandan las columnas que se pueden corregir. El trigger revisa el permiso "corregir",
        // pone corregido_por y corregido_en, y guarda el antes y el después en registro_correcciones.
        SB.cliente.from(tabla).update(cambios).eq('id', r.id).select().single().then(function (res) {
            estado.guardando = false;
            if (res.error) { render(); return toast(errorGuardar(res.error), true); }
            var correcciones = (r.correcciones || []).concat([{ en: marcaAhora(), por: yo.nombre, antes: antes }]);
            Object.assign(r, x.t === 'riego' ? SB.mapRiego(res.data) : SB.mapAplicacion(res.data));
            r.correcciones = correcciones;
            cerrarFormsRegistro();
            toast('Corrección guardada');
            render();
        });
    }

    function confirmarAnulacion() {
        var f = estado.registros;
        if (estado.guardando) return;   // evita el doble toque
        if (!f.motivo) return toast('Elige el motivo de la anulación', true);
        if (f.motivo === 'Otro' && !f.motivoDetalle.trim()) return toast('Describe el motivo en el detalle', true);
        var x = buscarRegistro(f.anulando), r = x.r;
        var motivo = f.motivo + (f.motivoDetalle.trim() ? ' · ' + f.motivoDetalle.trim() : '');
        estado.guardando = true;
        render();
        // SUPABASE: solo anulado y motivo. El trigger revisa el permiso "anular" y pone anulado_por y anulado_en.
        SB.cliente.from(x.t === 'riego' ? 'registro_riegos' : 'registro_aplicaciones')
            .update({ anulado: true, motivo_anulacion: motivo }).eq('id', r.id).select().single().then(function (res) {
                estado.guardando = false;
                if (res.error) { render(); return toast(errorGuardar(res.error), true); }
                Object.assign(r, x.t === 'riego' ? SB.mapRiego(res.data) : SB.mapAplicacion(res.data));
                cerrarFormsRegistro();
                toast('Registro anulado: ya no cuenta en el Panel ni en el Detalle');
                render();
            });
    }
            
    // --------------------------------------------------
    // PANTALLA 4 · CAPTURA EN CAMPO
    // --------------------------------------------------
    function renderCaptura() {
        var c = estado.captura;
        var hoyISO = aISO(hoy());
        var v = c.viveroId ? viveroPorId(c.viveroId) : null;
        var esRiego = c.modo === 'riego';
        var previos = v && esRiego ? riegosDe(v.id, c.fecha) : [];
        var cat = D.catalogos;
        
        // Filtro por lugar: con muchos viveros, cada equipo ve solo los de su lagar
        var activos = viverosActivos();
        var lugaresCap = unicos(activos.map(function (x) { return x.lugar; }));
        var lugarCap = lugaresCap.indexOf(estado.capturaLugar) >= 0 ? estado.capturaLugar : 'Todos';
        var viveros = activos.filter(function (x) { return lugarCap === 'Todos' || x.lugar === lugarCap; }).sort(porNombre);

        var red = estado.enLinea
            ? (D.pendientesEnvio ? '<div class="estado-red offline">' + D.pendientesEnvio + ' registros pendientes de enviar</div>' : '<div class="estado-red online">En línea · todo enviado</div>')
            : '<div class="estado-red offline">Sin señal · ' + D.pendientesEnvio + ' registros se enviarán al volver la conexión</div>';

        var  chipsLugar = lugaresCap.length > 1 ? '<div class="chips">' + lugaresCap.concat(['Todos']).map(function (l) {
            return '<button type="button" data-action="cap-lugar" data-valor="' + esc(l) + '" aria-pressed="' + (lugarCap === l) + '">' + esc(l) + '</button>';
        }).join('') + '</div>' : '';

        var listaViveros = viveros.map(function (x) {
            var riegosHoy = riegosDe(x.id, hoyISO)[0];
            var sub = ddsDe(x) + ' DDS · ' + (lugarCap === 'Todos' ? x.lugar + ' · ' : '') + (riegosHoy ? 'Riego de hoy ✓ ' + horaDe(riegosHoy.marca_temporal) : 'Sin riego hoy');
            return '<button type="button" class="vivero-btn' + (riegosHoy ? ' hecho' : '') +  '" data-action="cap-vivero" data-valor="' + x.id + '" aria-pressed="' + (c.viveroId === x.id) + '">' +
                '<span class="mono">' + esc(x.nombre) + '</span><small>' + esc(sub) + '</small></button>';
        }).join('');

        var cuerpo = !v ? '' : ultimoRegistro(v, esRiego) + (esRiego ? camposRiego(c, previos, cat) : camposAplicacion(c, v, cat));
        var etiquetaGuardar = esRiego ? (previos.length ? 'Guardar segundo riego ' : 'Guardar riego') : 'Guardar aplicación';
        
        return '' +
            '<div class="captura">' + 
                '<div class="captura-head">' +
                    '<div><div style="font-size:17px;font-weight:700">Captura en campo</div><small>' + esc(yo.nombre) + ' · el responsable se llena solo</small></div>' +
                    red +
                '</div>' +
                '<div class="seg" role="group" aria-label="Tipo de registro">' +
                    '<button type="button" class="azul" data-action="cap-modo" data-valor="riego" aria-pressed="' + esRiego + '">Riego</button>' +
                    '<button type="button" class="verde" data-action="cap-modo" data-valor="apli" aria-pressed="' + !esRiego + '">Aplicación</button>' +
                '</div>' +
                '<div class="captura-cuerpo">' +
                    '<div class="field captura-lista' + (v ? ' con-seleccion' : '') + '">' +
                        '<span>Vivero <span class="cuenta">(' + viveros.length + ')</span></span>' +
                        chipsLugar +
                        '<div class="lista-viveros">' + listaViveros + '</div>' +
                        // En el teléfono, al elegir un vivero la lista se contrae y aparece este botón
                        '<button type="button" class="btn btn-sm cambiar-vivero" data-action="cap-cambiar">Cambiar vivero</button>' +
                    '</div>' +
                    '<div class="captura-form">' +
                        (v ? cuerpo : '<div class="notice muted">Elige un vivero para continuar.</div>') +
                        (v ? '<label class="field">Observaciones<textarea data-bind="captura.obs" placeholder="Condiciones, notas...">' + esc(c.obs) + '</textarea></label>' : '') +
                        ( v ? '<button type="button" class="btn-guardar ' + (esRiego ? 'riego' : 'apli') + '" data-action="cap-guardar"' + (estado.guardando ? ' disabled' : '') + '>' +
                            (estado.guardando ? 'Guardando…' : etiquetaGuardar) + '</button>' : '') +
                    '</div>' +
                '</div>' +
            '</div>' ;
    }

    // Último registro (no anulado) del vivero en el mdo elegido, para que en campo se vea que se hizo antes
    function ultimoRegistro(v, esRiego) {
        // SUPABASE: select ... where vivero_id = v.id not anulado order by marca_temporal desc limit 1
        var lista = (esRiego ? riegosValidos(): aplicacionesValidas()).filter(function (r) { return r.vivero_id === v.id; })
            .sort(function (a, b) { return a.marca_temporal < b.marca_temporal ? 1 : -1; });
        var r = lista[0];
        if (!r) return '<div class="notice muted">' + (esRiego ? 'Todavía no hay riegos' : 'Todavía no hay aplicaciones') + ' registrados en este vivero.</div>';
        var x = { t: esRiego ? 'riego' : 'apli', r: r };
        var fecha = esRiego ? r.fecha_riego : (r.fecha_real || String(r.marca_temporal).slice(0, 10));
        return '<div class="notice muted"><b style="color:var(--ink)">' + (esRiego ? 'Último riego: ' : 'Última aplicación: ') + '</b>' +
            ddmm(deISO(fecha)) + ' · ' + (esRiego ? '' : esc(queAplicacion(r, v)) + ' · ') + esc(resumenRegistro(x)) +
            '<span class="kpi-sub"> · registrado ' + ddmm(deISO(String(r.marca_temporal).slice(0, 10))) + ' · ' + horaDe(r.marca_temporal) + '</span></div>'; 
    }
    function camposRiego(c, previos, cat) {
        return '' + 
            (previos.length ? '<div class="notice err"><b>Ya guardaste un riego en este vivero para esta fecha (' + horaDe(previos[0].marca_temporal) + ').</b><br>¿Es un segundo riego? Si no, cambia de vivero o de fecha.</div>' : '') +
            '<label class="field">Fecha del riego<input type="date" data-bind="captura.fecha" value="' + c.fecha + '" max="' + aISO(hoy()) + '"></label>' +
            '<div class="field">¿Riego efectivo?<div class="seg" role="group" aria-label="¿Riego efectivo?">' +
                '<button type="button" class="si" data-action="cap-set" data-campo="efectivo" data-valor="SI" aria-pressed="' + (c.efectivo === 'SI') + '">Sí</button>' +
                '<button type="button" class="no" data-action="cap-set" data-campo="efectivo" data-valor="NO" aria-pressed="' + (c.efectivo === 'NO') + '">No</button>' +
            '</div></div>' +
            (c.efectivo === 'SI' ? '<div class="field">Tipo de riego<div class="chips">' + cat.tiposRiego.map(function (t){
                return '<button type="button" data-action="cap-set" data-campo="tipoRiego" data-valor="' + esc(t) + '" aria-pressed="' + (c.tipoRiego === t) + '">' + esc(t) + '</button>';
            }).join('') + '</div></div>' : '') +
            (c.efectivo === 'NO' ? '<label class="field">Razón por la que no se regó (obligatoria)<select data-bind="captura.razon"><option value="">- Selecciona -</option>' + opciones(cat.razonesRiegoNo, c.razon) + '</select></label>' : '');
    }


    function camposAplicacion(c, v, cat) {
        var plan = planVigente('aplicaciones', v.lugar, v.temporada);
        var hechas = aplicacionesHechas(v.id);
        var filas = plan ? plan.filas : [];
        var sel = filas.filter(function (f) { return String(f.num) === String(c.planNum); })[0];
        var esExtra = c.planNum === 'EXTRA';
        var info = '';
        if (sel) {
            var s = deISO(v.fecha_siembra), ini = sumarDias(s, sel.dds_inicio), fin = sumarDias(s, sel.dds_fin);
            info = '<div class="plan-info"><b>' + esc(sel.dds_ventana) + '</b> · Etapa <b>' + esc(sel.etapa) + '</b> · ' + esc(sel.categoria) +
                '<br>Producto: <b>' + esc(sel.producto) + '</b><br>Dosis: <b>' + esc(sel.dosis) + '</b>' +
                '<br>Ventana: <b>' + (sel.dds_inicio === sel.dds_fin ? ddmm(ini) : ddmm(ini) + ' - ' + ddmm(fin)) + '</b> (hoy ' + ddsDe(v) + ' DDS)' +
                (sel.observacion ? '<br><span style="color:var(--warn-fg);font-weight:700">' + esc(sel.observacion) + '</span>' : '') + '</div>';
        }
        return '' +
            (plan ? '' : '<div class="notice warn">No hay plan vigente para ' + esc(v.lugar + ' ' + v.temporada) + '. Solo se pueden registrar aplicaciones extra.</div>') +
            '<label class="field">Aplicación del plan<select data-bind="captura.planNum"><option value="">- Selecciona -</option>' +
                filas.map(function (f) {
                    var hecha = hechas.indexOf(String(f.num)) >= 0;
                    return '<option value="' + f.num + '"' + (String(c.planNum) === String(f.num) ? ' selected' : '') + '>#' + f.num + ' · ' + esc(f.etapa) + ' · ' + esc(f.producto)  + (hecha ? ' (ya registrada)' : '') + '</option>';
                }).join('') +
                '<option value="EXTRA"' + (esExtra ? ' selected' : '') + '>Aplicación extra (fuera de plan)</option></select></label>' +
            info +
            (sel && hechas.indexOf(String(sel.num)) >= 0 ? '<div class="notice err"><b>Esta aplicación ya está registrada en este vivero.</b> Guárdala solo si es una repetición.</div>' : '') +
            (esExtra ?
                '<label class="field">Etapa del cultivo<select data-bind="captura.extraEtapa"><option value="">- Selecciona -</option>' + opciones(cat.etapas, c.extraEtapa) + '</select></label>' +
                '<label class="field">Producto(s)<input type="text" data-bind="captura.extraProducto" value="' + esc(c.extraProducto) + '" placeholder="Ej: Amistar + Nativo"></label>' +
                '<label class="field">Dosis<input type="text" data-bind="captura.extraDosis" value="' + esc(c.extraDosis) + '" placeholder="Ej: 0.50 L/mz + 0.15 L/mz"></label>' : '') +
            '<div class="field">¿Se realizó?<div class="seg" role="group" aria-label="¿Se realizó?">' +
                ['SI', 'PARCIAL', 'NO'].map(function (o) {
                    return '<button type="button" class="' + o.toLowerCase() + '" data-action="cap-set" data-campo="realizado" data-valor="' + o + '" aria-pressed="' + (c.realizado === o) + '">' + (o === 'SI' ? 'Sí' : o === 'NO' ? 'No' : 'Parcial') + '</button>';
                }).join('') +
            '</div></div>' +
            (c.realizado && c.realizado !== 'NO' ? '<label class="field">Fecha real de aplicación<input type="date" data-bind="captura.fechaReal" value="' + c.fechaReal + '" max="' + aISO(hoy()) + '"></label>' : '') +
            (c.realizado === 'PARCIAL' && !esExtra ?
                '<div class="field">¿Qué cambió vs el plan? (obligatorio, puedes elegir los dos)<div class="chips">' +
                    '<button type="button" data-action="cap-cambio" data-valor="cambioDosis" aria-pressed="' + c.cambioDosis + '">Dosis</button>' +
                    '<button type="button" data-action="cap-cambio" data-valor="cambioProducto" aria-pressed="' + c.cambioProducto + '">Producto</button>' +
                '</div></div>' +
                (c.cambioDosis ? '<label class="field">Dosis que se aplicó<input type="text" data-bind="captura.dosisAplicada" value="' + esc(c.dosisAplicada) + '" placeholder="Ej: 0.10 L/mz"></label>' : '') +
                (c.cambioProducto ? '<label class="field">Producto que NO se aplicó<input type="text" data-bind="captura.productoNoAplicado" value="' + esc(c.productoNoAplicado) + '" placeholder="Ej: Winner"></label>' +
                    '<label class="field">Producto que se aplicó en su lugar (opcional)<input type="text" data-bind="captura.productoAplicado" value="' + esc(c.productoAplicado) + '" placeholder="Ej: Ampligo"></label>' : '') : '') +
            (c.realizado === 'NO' ? '<label class="field">Razón por la cual no se realizó (obligatoria)<select data-bind="captura.razon"><option value="">- Selecciona -</option>' + opciones(cat.razonesAplicacionNo, c.razon) + '</select></label>' : ''); 
    }

    function guardarCaptura() {
        var c = estado.captura, v = viveroPorId(c.viveroId), hoyISO = aISO(hoy());
        if (estado.guardando) return;   // evita el doble toque
        if (!v) return toast('Elige el vivero', true);
        var tabla, fila;
        if (c.modo === 'riego') {
            if (!c.fecha) return toast('Indica la fecha del riego', true);
            if (c.fecha > hoyISO) return toast('La fecha no puede ser futura', true);
            if (!c.efectivo) return toast('Indica si el riego fue efectivo',true);
            if (c.efectivo === 'SI' && !c.tipoRiego) return toast('Elige el tipo de riego', true);
            if (c.efectivo === 'NO' && !c.razon) return toast('La razón es obligatoria cuando no se regó', true);
            tabla = 'registro_riegos';
            fila = filaRiegoBD(c, v);
        } else {
            var parcial = c.realizado === 'PARCIAL' && c.planNum !== 'EXTRA';
            if (!c.planNum) return toast('Elige la aplicación', true);
            if (c.planNum === 'EXTRA' && (!c.extraEtapa || !c.extraProducto.trim())) return toast('Indica etapa y producto de la aplicación extra', true);
            if (!c.realizado) return toast('Indica si se realizó',true);
            if (c.realizado !== 'NO' && !c.fechaReal) return toast('Indica la fecha real', true);
            if (c.realizado !== 'NO' && c.fechaReal > hoyISO) return toast('La fecha no puede ser futura', true);
            if (parcial && !c.cambioDosis && !c.cambioProducto) return toast('Indica si cambió la dosis, el producto o los dos', true);
            if (parcial && c.cambioDosis && !c.dosisAplicada.trim()) return toast('Escribe la dosis que se aplicó', true);
            if (parcial && c.cambioProducto && !c.productoNoAplicado.trim()) return toast('Escribe qué producto no se aplicó', true);
            if (c.realizado === 'NO' && !c.razon) return toast('La razón es obligatoria cuando no se realizó', true);
            tabla = 'registro_aplicaciones';
            fila = filaAplicacionBD(c, v);
        }
        // Sin señal: se guarda en el dispositivo y se envía solo cuando vuelva la señal
        if (!navigator.onLine) return guardarSinSenal(tabla, fila, c);
        estado.guardando = true;
        render();
        // SUPABASE: insert con el submission_id del formulario. Si se reintenta, no se duplica.
        Local.conTiempo(SB.cliente.from(tabla).insert(fila).select().single(), 15000).then(function (res) {
            estado.guardando = false;
            if (res.error && res.error.code === '23505') {
                toast('Este registro ya estaba guardado');
                traerYaGuardado(tabla, fila.submission_id);
            } else if (res.error && Local.esSinSenal(res.error)) {
                return guardarSinSenal(tabla, fila, c);
            } else if (res.error) {
                render();
                return toast('No se guardó: ' + res.error.message, true);
            } else {
                (tabla === 'registro_riegos' ? D.registro_riegos : D.registro_aplicaciones)
                    .push(tabla === 'registro_riegos' ? SB.mapRiego(res.data) : SB.mapAplicacion(res.data));
                SB.guardarCache();
                toast('Registro guardado');
            }
            // Se limpia TODO, incluido el vivero, para que no se repita el mismo registro por accidente.
            estado.captura = nuevaCaptura(c.modo);
            render();
            window.scrollTo(0, 0);
        }, function () {
            // Señal muy débil (no respondió a tiempo): a la cola. Si sí había llegado, al reenviar no se duplica.
            estado.guardando = false;
            guardarSinSenal(tabla, fila, c);
        });
    }

    // ---------------- Modo sin señal ----------------
    // Guarda el registro en la cola del dispositivo y lo muestra como "Sin enviar"
    function guardarSinSenal(tabla, fila, c) {
        Local.encolar(yo.id, tabla, fila).then(function () {
            var r = tabla === 'registro_riegos' ? SB.mapRiego(fila) : SB.mapAplicacion(fila);
            r.pendiente = true;
            r.correcciones = [];
            (tabla === 'registro_riegos' ? D.registro_riegos : D.registro_aplicaciones).push(r);
            D.pendientesEnvio++;
            estado.guardando = false;
            toast('Sin señal: guardado en este dispositivo. Se envía solo cuando vuelva la señal');
            estado.captura = nuevaCaptura(c.modo);
            render();
            window.scrollTo(0, 0);
        }, function (e) {
            estado.guardando = false;
            render();
            toast('No se pudo guardar en el dispositivo: ' + (e && e.message || e), true);
        });
    }

    // El registro ya estaba en Supabase (se tocó Guardar dos veces con señal débil):
    // se trae la fila guardada para que aparezca sin recargar
    function traerYaGuardado(tabla, submissionId) {
        SB.cliente.from(tabla).select('*').eq('submission_id', submissionId).maybeSingle().then(function (r) {
            if (r.error || !r.data) return;
            var lista = tabla === 'registro_riegos' ? D.registro_riegos : D.registro_aplicaciones;
            if (lista.some(function (x) { return x.submission_id === submissionId; })) return;   // ya estaba en pantalla
            var nuevo = tabla === 'registro_riegos' ? SB.mapRiego(r.data) : SB.mapAplicacion(r.data);
            nuevo.correcciones = [];
            lista.push(nuevo);
            SB.guardarCache();
            render();
        });
    }

    // Envía la cola. Cada registro que llega a Supabase reemplaza a su copia "Sin enviar".
    var enviando = false;
    function enviarPendientes() {
        if (enviando || !navigator.onLine || !D.pendientesEnvio) return;
        enviando = true;
        Local.enviar(SB.cliente, yo.id, function (tabla, filaBD) {
            var lista = tabla === 'registro_riegos' ? D.registro_riegos : D.registro_aplicaciones;
            var nuevo = tabla === 'registro_riegos' ? SB.mapRiego(filaBD) : SB.mapAplicacion(filaBD);
            nuevo.correcciones = [];
            for (var i = 0; i < lista.length; i++) if (lista[i].submission_id === nuevo.submission_id) { lista[i] = nuevo; return; }
            lista.push(nuevo);
        }).then(function (r) {
            enviando = false;
            D.pendientesEnvio = r.quedan;
            if (r.enviados) {
                SB.guardarCache();
                toast(r.enviados + (r.enviados === 1 ? ' registro enviado' : ' registros enviados') + (r.quedan ? ' · faltan ' + r.quedan : ''));
            }
            if (r.error) toast('Un registro no se pudo enviar: ' + r.error, true);
            render();
        }, function () { enviando = false; });
    }

    // Fila para registro_riegos, con los nombres de columna reales
    function filaRiegoBD(c, v) {
        return {
            submission_id: c.submissionId, marca_temporal: marcaAhora(), vivero_id: v.id, temporada: v.temporada, lugar: v.lugar,
            fecha_riego: c.fecha, riego_efectivo: c.efectivo,
            tipo_riego: c.efectivo === 'SI' ? c.tipoRiego : null, razon_no: c.efectivo === 'NO' ? c.razon : null,
            responsable: yo.nombre, observaciones: c.obs.trim() || null
        };
    }

    // Fila para registro_aplicaciones: guarda también una copia del plan, como la bitácora actual
    function filaAplicacionBD(c, v) {
        var extra = c.planNum === 'EXTRA', parcial = c.realizado === 'PARCIAL' && !extra;
        var plan = planVigente('aplicaciones', v.lugar, v.temporada), s = deISO(v.fecha_siembra);
        var f = !extra && plan ? plan.filas.filter(function (x) { return String(x.num) === String(c.planNum); })[0] : null;
        var ventana = f ? (f.dds_inicio === f.dds_fin ? ddmm(sumarDias(s, f.dds_inicio))
                                                      : ddmm(sumarDias(s, f.dds_inicio)) + ' – ' + ddmm(sumarDias(s, f.dds_fin))) : null;
        return {
            submission_id: c.submissionId, marca_temporal: marcaAhora(), vivero_id: v.id, temporada: v.temporada, lugar: v.lugar,
            num_aplicacion: String(c.planNum),
            dds_ventana: f ? f.dds_ventana : null, etapa: f ? f.etapa : null, categoria: f ? f.categoria : null,
            producto_plan: f ? f.producto : null, dosis_plan: f ? f.dosis : null, ventana_programada: ventana,
            realizado: c.realizado, fecha_real: c.realizado === 'NO' ? null : c.fechaReal,
            cambio_algo: parcial ? (c.cambioDosis && c.cambioProducto ? 'DOSIS Y PRODUCTO' : c.cambioDosis ? 'DOSIS' : 'PRODUCTO') : null,
            dosis_aplicada: parcial && c.cambioDosis ? c.dosisAplicada.trim() : null,
            producto_no_aplicado: parcial && c.cambioProducto ? c.productoNoAplicado.trim() : null,
            producto_aplicado: parcial && c.cambioProducto ? (c.productoAplicado.trim() || null) : null,
            razon_no: c.realizado === 'NO' ? c.razon : null,
            responsable: yo.nombre, observaciones: c.obs.trim() || null,
            etapa_extra: extra ? c.extraEtapa : null, producto_extra: extra ? c.extraProducto.trim() : null,
            dosis_extra: extra ? (c.extraDosis.trim() || null) : null
        };
    }

    function nuevoId() {
        return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
    }

    // --------------------------------------------------
    // PANTALLA 8 · USUARIOS Y ROLES (#/usuarios) — solo con el permiso "usuarios"
    // Alta de usuarios, su rol y sus lugares; agregar y quitar roles y cambiar sus permisos.
    // --------------------------------------------------
    function todosLosLugares() { return unicos(D.viveros.map(function (v) { return v.lugar; })); }
    function nuevoUsuarioForm() { return { nombre: '', correo: '', rol: D.roles.length ? D.roles[0].id : '', lugares: [] }; }
    function alternar(lista, valor) { var i = lista.indexOf(valor); if (i >= 0) lista.splice(i, 1); else lista.push(valor); }

    function renderUsuarios() {
        var f = estado.usuarios, lugares = todosLosLugares();
        function chipsLugares(sel, accion, id) {
            return '<div class="chips chips-sm">' + lugares.map(function (l) {
                return '<button type="button" data-action="' + accion + '" data-id="' + (id || '') + '" data-valor="' + esc(l) + '" aria-pressed="' + (sel.indexOf(l) >= 0) + '">' + esc(l) + '</button>';
            }).join('') + '</div>';
        }
        function opcionesRol(sel) {
            return D.roles.map(function (r) { return '<option value="' + esc(r.id) + '"' + (r.id === sel ? ' selected' : '') + '>' + esc(r.nombre) + '</option>'; }).join('');
        }

        var form = f.form ? '<section class="card form-vivero">' +
            '<div class="card-head"><h2>Nuevo usuario</h2><button type="button" class="btn btn-sm" data-action="usr-cancelar">Cancelar</button></div>' +
            '<div class="grid-form">' +
                '<label class="field">Nombre<input type="text" data-bind="usuarios.form.nombre" value="' + esc(f.form.nombre) + '" autocomplete="off"></label>' +
                '<label class="field">Correo<input type="text" data-bind="usuarios.form.correo" value="' + esc(f.form.correo) + '" placeholder="correo@ejemplo.org" autocomplete="off"></label>' +
                '<label class="field">Rol<select data-bind="usuarios.form.rol">' + opcionesRol(f.form.rol) + '</select></label>' +
                '<div class="field ancho">Lugares' + chipsLugares(f.form.lugares, 'usr-form-lugar') + '</div>' +
            '</div>' +
            '<div class="field-inline"><button type="button" class="btn btn-primary" data-action="usr-guardar"' + (estado.guardando ? ' disabled' : '') + '>' +
                (estado.guardando ? 'Enviando invitación…' : 'Crear usuario') + '</button></div>' +
            '<div class="kpi-sub">Le llega una invitación por correo para que cree su contraseña.</div>' +
        '</section>' : '';

        var tablaUsuarios = '<div class="table-wrap"><table style="min-width:760px"><thead><tr><th>Usuario</th><th>Rol</th><th>Lugares</th><th><span class="oculto">Estado</span></th></tr></thead><tbody>' +
            D.usuarios.map(function (u) {
                var r = rolPorId(u.rol), todos = r && r.permisos.indexOf('todos_lugares') >= 0;
                return '<tr' + (u.activo ? '' : ' class="fila-inactiva"') + '>' +
                    '<td><b>' + esc(u.nombre) + '</b>' + (u.id === yo.id ? ' <span class="pill info">Tú</span>' : '') +
                        (u.activo ? '' : ' <span class="pill warn">Inactivo</span>') + '<div class="kpi-sub">' + esc(u.correo) + '</div></td>' +
                    '<td><select data-action="usr-rol" data-id="' + u.id + '" aria-label="Rol de ' + esc(u.nombre) + '">' + opcionesRol(u.rol) + '</select></td>' +
                    '<td>' + (todos ? '<span class="kpi-sub">Todos, por su rol</span>' : chipsLugares(u.lugares, 'usr-lugar', u.id)) + '</td>' +
                    '<td style="text-align:right"><button type="button" class="btn btn-sm" data-action="usr-activo" data-id="' + u.id + '">' + (u.activo ? 'Desactivar' : 'Activar') + '</button></td></tr>';
            }).join('') + '</tbody></table></div>';

        var tablaRoles = '<div class="table-wrap"><table style="min-width:' + (300 + D.roles.length * 150) + 'px"><thead><tr><th>Permiso</th>' +
            D.roles.map(function (r) {
                var usan = D.usuarios.filter(function (u) { return u.rol === r.id; }).length;
                return '<th style="text-align:center">' + esc(r.nombre) +
                    '<div class="kpi-sub" style="text-transform:none;letter-spacing:0;font-weight:400">' + usan + ' usuario(s)</div>' +
                    (r.fijo ? '' : '<button type="button" class="btn btn-sm" data-action="rol-quitar" data-valor="' + esc(r.id) + '">Quitar</button>') + '</th>';
            }).join('') + '</tr></thead><tbody>' +
            '<tr><td>Ver Panel, Detalle y Registros</td>' + D.roles.map(function () { return '<td style="text-align:center"><span class="kpi-sub">Siempre</span></td>'; }).join('') + '</tr>' +
            PERMISOS.map(function (p) {
                return '<tr><td>' + esc(p.nombre) + '</td>' + D.roles.map(function (r) {
                    var tiene = r.permisos.indexOf(p.id) >= 0;
                    return '<td style="text-align:center"><button type="button" class="chk" data-action="rol-permiso" data-id="' + esc(r.id) + '" data-valor="' + p.id + '" aria-pressed="' + tiene + '"' +
                        (r.fijo ? ' disabled title="El rol Administrador siempre tiene todos los permisos"' : '') + ' aria-label="' + esc(p.nombre + ' · ' + r.nombre) + '">' + (tiene ? '✓' : '') + '</button></td>';
                }).join('') + '</tr>';
            }).join('') + '</tbody></table></div>';

        return '' +
            '<header class="page-head"><div><div class="eyebrow">Usuarios</div><h1>Usuarios y roles</h1>' +
                '<p class="lead">Da de alta a cada persona con su rol y sus lugares. Los permisos de cada rol se cambian aquí mismo; el rol Administrador siempre los tiene todos.</p></div>' +
                '<button type="button" class="btn btn-primary" data-action="usr-nuevo">+ Nuevo usuario</button></header>' +
            form +
            '<section class="card"><div class="card-head"><h2>Usuarios</h2><span class="kpi-sub">' + D.usuarios.length + ' usuario(s)</span></div>' + tablaUsuarios + '</section>' +
            '<section class="card"><div class="card-head"><h2>Roles y permisos</h2>' +
                '<div class="field-inline" style="align-items:flex-end"><label class="field">Nuevo rol<input type="text" data-bind="usuarios.nuevoRol" value="' + esc(f.nuevoRol) + '" placeholder="Ej: Solo lectura"></label>' +
                '<button type="button" class="btn" data-action="rol-agregar">Agregar rol</button></div></div>' +
                tablaRoles +
                '<div class="kpi-sub">Un rol solo se puede quitar cuando ningún usuario lo tiene. Los cambios aplican de inmediato a todos los usuarios con ese rol.</div>' +
            '</section>';
    }

    // Perfil de Supabase -> forma que usa la pantalla
    function perfilApp(p) {
        return { id: p.user_id, nombre: p.nombre, correo: p.correo, rol: p.rol, lugares: p.lugares || [], activo: p.activo };
    }
    // Mensaje de error que manda la Edge Function (viene dentro de la respuesta)
    function mensajeFuncion(err) {
        if (err && err.context && typeof err.context.json === 'function') {
            return err.context.json().then(function (j) { return (j && j.error) || err.message; }, function () { return err.message; });
        }
        return Promise.resolve(err && err.message || 'Error desconocido');
    }

    function guardarUsuario() {
        if (estado.guardando) return;   // evita el doble toque
        var fu = estado.usuarios.form, nombre = fu.nombre.trim(), correo = fu.correo.trim().toLowerCase();
        if (!nombre) return toast('Escribe el nombre', true);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) return toast('Escribe un correo válido', true);
        if (D.usuarios.some(function (u) { return u.correo.toLowerCase() === correo; })) return toast('Ya existe un usuario con ese correo', true);
        var r = rolPorId(fu.rol);
        if (!r) return toast('Elige el rol', true);
        if (!fu.lugares.length && r.permisos.indexOf('todos_lugares') < 0) return toast('Elige al menos un lugar', true);
        estado.guardando = true;
        render();
        // SUPABASE: la Edge Function "invitar-usuario" manda la invitación y crea el perfil (usa la secret key, que no va en la app)
        SB.cliente.functions.invoke('invitar-usuario', { body: { nombre: nombre, correo: correo, rol: r.id, lugares: fu.lugares.slice() } })
            .then(function (res) {
                if (res.error) return mensajeFuncion(res.error).then(function (m) {
                    estado.guardando = false; render(); toast('No se creó: ' + m, true);
                });
                estado.guardando = false;
                D.usuarios.push(perfilApp(res.data.perfil));
                estado.usuarios.form = null;
                toast(res.data.invitado ? 'Usuario creado: le llegó una invitación a ' + correo
                                        : 'Ya tenía cuenta: se le dio acceso. Puede entrar con "¿Olvidaste tu contraseña?"');
                render();
            });
    }

    // Cambia rol, lugares o activo de un perfil en Supabase. Los triggers no dejan que te quites el acceso a ti mismo.
    function actualizarPerfil(u, cambios, mensaje) {
        if (estado.guardando) return;
        estado.guardando = true;
        // SUPABASE: update perfiles set ... where user_id = ...
        SB.cliente.from('perfiles').update(cambios).eq('user_id', u.id).select().single().then(function (res) {
            estado.guardando = false;
            if (res.error) { render(); return toast(errorGuardar(res.error), true); }
            Object.assign(u, perfilApp(res.data));
            toast(mensaje(u));
            render();
        });
    }

    function cambiarRolUsuario(id, rolId) {
        var u = usuarioPorId(id), r = rolPorId(rolId);
        if (u.id === yo.id && r.permisos.indexOf('usuarios') < 0) { toast('No puedes quitarte a ti mismo el acceso a Usuarios', true); return render(); }
        actualizarPerfil(u, { rol: r.id }, function (x) { return 'Ahora ' + x.nombre + ' es ' + r.nombre; });
    }

    function cambiarLugarUsuario(id, lugar) {
        var u = usuarioPorId(id), lugares = u.lugares.slice();
        alternar(lugares, lugar);
        var r = rolPorId(u.rol);
        if (!lugares.length && !(r && r.permisos.indexOf('todos_lugares') >= 0)) return toast('Debe tener al menos un lugar', true);
        actualizarPerfil(u, { lugares: lugares }, function (x) { return x.nombre + ': ' + (x.lugares.join(', ') || 'sin lugares'); });
    }

    function cambiarActivoUsuario(id) {
        var u = usuarioPorId(id);
        if (u.id === yo.id) return toast('No puedes desactivarte a ti mismo', true);
        actualizarPerfil(u, { activo: !u.activo }, function (x) { return x.activo ? x.nombre + ' puede volver a entrar' : x.nombre + ' ya no puede entrar'; });
    }

    function cambiarPermiso(rolId, permiso) {
        var r = rolPorId(rolId);
        if (!r || r.fijo || estado.guardando) return;
        var i = r.permisos.indexOf(permiso);
        if (i >= 0 && permiso === 'usuarios' && r.id === yo.rol) return toast('No puedes quitarle a tu propio rol el acceso a Usuarios', true);
        var permisos = r.permisos.slice();
        if (i >= 0) permisos.splice(i, 1); else permisos.push(permiso);
        estado.guardando = true;
        // SUPABASE: update roles set permisos = ... (las reglas RLS leen estos permisos)
        SB.cliente.from('roles').update({ permisos: permisos }).eq('id', r.id).select().single().then(function (res) {
            estado.guardando = false;
            if (res.error) { render(); return toast(errorGuardar(res.error), true); }
            r.permisos = res.data.permisos || [];
            render();
        });
    }

    function agregarRol() {
        if (estado.guardando) return;
        var nombre = estado.usuarios.nuevoRol.trim();
        if (!nombre) return toast('Escribe el nombre del rol', true);
        if (D.roles.some(function (r) { return r.nombre.toLowerCase() === nombre.toLowerCase(); })) return toast('Ya existe un rol con ese nombre', true);
        // id sin tildes ni espacios, ej. "Solo lectura" -> "solo_lectura"
        var id = nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        if (!id || rolPorId(id)) id = 'rol_' + Date.now();
        estado.guardando = true;
        // SUPABASE: insert into roles (id, nombre, permisos)
        SB.cliente.from('roles').insert({ id: id, nombre: nombre, permisos: [] }).select().single().then(function (res) {
            estado.guardando = false;
            if (res.error) { render(); return toast(res.error.code === '23505' ? 'Ya existe un rol con ese nombre' : errorGuardar(res.error), true); }
            D.roles.push({ id: res.data.id, nombre: res.data.nombre, permisos: res.data.permisos || [], fijo: res.data.fijo });
            estado.usuarios.nuevoRol = '';
            toast('Rol "' + nombre + '" creado sin permisos: marca lo que puede hacer');
            render();
        });
    }

    function quitarRol(id) {
        var r = rolPorId(id);
        if (!r || r.fijo || estado.guardando) return;
        var usan = D.usuarios.filter(function (u) { return u.rol === id; }).length;
        if (usan) return toast('No se puede quitar: ' + usan + ' usuario(s) tienen este rol. Cámbiales el rol primero', true);
        estado.guardando = true;
        // SUPABASE: delete from roles where id = ...
        SB.cliente.from('roles').delete().eq('id', id).select().then(function (res) {
            estado.guardando = false;
            if (res.error || !res.data || !res.data.length) { render(); return toast(res.error ? errorGuardar(res.error) : 'No se pudo quitar el rol', true); }
            D.roles.splice(D.roles.indexOf(r), 1);
            toast('Rol "' + r.nombre + '" quitado');
            render();
        });
    }

    // Barra lateral: usuario actual y selector "Probar como" (solo para el diseño)
    function pintarUsuario() {
        document.getElementById('usuarioNombre').textContent = yo.nombre;
        document.getElementById('usuarioRol').textContent = nombreRol(yo);
    }

    // --------------------------------------------------
    // EXPORTAR A EXCEL (B.8) — permiso "exportar"
    // Usa SheetJS (XLSX), que se carga en index.html.
    // --------------------------------------------------
    // Las fechas se guardan como número de día de Excel (días desde el 30/12/1899) y se les pone
    // formato dd/mm/aaaa. Así no se corren un día por la zona horaria.
    var COLUMNAS_FECHA = ['Fecha', 'Fecha real', 'Registrado', 'Desde', 'Hasta'];
    function fechaExcel(iso) {
        if (!iso) return null;
        var p = String(iso).slice(0, 10).split('-');
        return (Date.UTC(+p[0], +p[1] - 1, +p[2]) - Date.UTC(1899, 11, 30)) / 86400000;
    }

    // Columnas que comparten riegos y aplicaciones: cuándo se registró y si está anulado o corregido
    function columnasComunes(r) {
        return {
            'Registrado': fechaExcel(r.marca_temporal),
            'Hora': horaDe(r.marca_temporal),
            'Estado': r.anulado ? 'Anulado' : 'Vigente',
            'Motivo de anulación': r.motivo_anulacion || '',
            'Correcciones': (r.correcciones || []).map(function (c) {
                return ddmm(deISO(c.en.slice(0, 10))) + ' ' + c.por + ', antes: ' + c.antes;
            }).join(' | ')
        };
    }
    function filaExcelRiego(r, v) {
        return Object.assign({
            'Fecha': fechaExcel(r.fecha_riego), 'Vivero': v.nombre, 'Lugar': v.lugar, 'Temporada': v.temporada,
            '¿Efectivo?': r.riego_efectivo === 'SI' ? 'Sí' : 'No', 'Tipo de riego': r.tipo_riego || '',
            'Razón (si no se regó)': r.razon_no || '', 'Observaciones': r.observaciones || ''
        }, columnasComunes(r));
    }
    function filaExcelAplicacion(r, v) {
        var extra = r.num_aplicacion === 'EXTRA', plan = planVigente('aplicaciones', v.lugar, v.temporada);
        var f = !extra && plan ? plan.filas.filter(function (x) { return String(x.num) === r.num_aplicacion; })[0] : null;
        return Object.assign({
            'Fecha real': fechaExcel(r.fecha_real), 'Vivero': v.nombre, 'Lugar': v.lugar, 'Temporada': v.temporada,
            'Aplicación': extra ? 'Extra' : Number(r.num_aplicacion),
            'Producto': extra ? (r.extra_producto || '') : (f ? f.producto : ''),
            'Dosis': extra ? (r.extra_dosis || '') : (f ? f.dosis : ''),
            'Etapa (extra)': r.extra_etapa || '',
            '¿Se realizó?': { SI: 'Sí', PARCIAL: 'Parcial', NO: 'No' }[r.realizado],
            'Qué cambió (Parcial)': r.cambio || '', 'Razón (si no se realizó)': r.razon_no || '',
            'Observaciones': r.observaciones || ''
        }, columnasComunes(r));
    }

    // Arma el libro con una hoja por cada {nombre, filas} y lo descarga
    function descargarExcel(archivo, hojas) {
        if (!window.XLSX) return toast('No se pudo cargar la herramienta de Excel. Revisa la conexión e intenta de nuevo', true);
        var libro = XLSX.utils.book_new();
        hojas.forEach(function (h) {
            var filas = h.filas.length ? h.filas : [{ 'Sin registros': '' }];
            var hoja = XLSX.utils.json_to_sheet(filas);
            var rango = XLSX.utils.decode_range(hoja['!ref']);
            // Formato de fecha en las columnas de fecha
            for (var c = rango.s.c; c <= rango.e.c; c++) {
                var titulo = hoja[XLSX.utils.encode_cell({ r: 0, c: c })];
                if (!titulo || COLUMNAS_FECHA.indexOf(titulo.v) < 0) continue;
                for (var r = 1; r <= rango.e.r; r++) {
                    var celda = hoja[XLSX.utils.encode_cell({ r: r, c: c })];
                    if (celda && celda.t === 'n') celda.z = 'dd/mm/yyyy';
                }
            }
            // Ancho de cada columna según su texto más largo (máximo 60)
            hoja['!cols'] = Object.keys(filas[0]).map(function (k) {
                var largo = filas.reduce(function (m, fila) {
                    var x = fila[k];
                    return Math.max(m, COLUMNAS_FECHA.indexOf(k) >= 0 ? 10 : String(x == null ? '' : x).length);
                }, k.length);
                return { wch: Math.min(largo + 2, 60) };
            });
            hoja['!autofilter'] = { ref: hoja['!ref'] };   // filtros en la fila de títulos
            XLSX.utils.book_append_sheet(libro, hoja, h.nombre);
        });
        XLSX.writeFile(libro, archivo);
    }

    // Registros: exporta TODO lo que cumple los filtros (no solo los 100 que se ven en pantalla)
    function exportarRegistros() {
        var lista = estado.registros.resultado || [];
        if (!lista.length) return toast('No hay registros con estos filtros', true);
        var riegos = lista.filter(function (x) { return x.t === 'riego'; }).map(function (x) { return filaExcelRiego(x.r, x.v); });
        var aplis = lista.filter(function (x) { return x.t === 'apli'; }).map(function (x) { return filaExcelAplicacion(x.r, x.v); });
        var hojas = [];
        if (estado.registros.tipo !== 'apli') hojas.push({ nombre: 'Riegos', filas: riegos });
        if (estado.registros.tipo !== 'riego') hojas.push({ nombre: 'Aplicaciones', filas: aplis });
        descargarExcel('registros_bitacora_' + aISO(hoy()) + '.xlsx', hojas);
        toast('Excel descargado: ' + riegos.length + ' riegos y ' + aplis.length + ' aplicaciones');
    }

    // Detalle: avance contra el plan + todo el historial del vivero (anulados incluidos, marcados)
    function exportarVivero(id) {
        var v = viveroPorId(id), siembra = deISO(v.fecha_siembra);
        function masReciente(a, b) { return a.marca_temporal < b.marca_temporal ? 1 : -1; }
        var txt = { hecha: 'Hecha', parcial: 'Parcial', no: 'No realizada', atrasada: 'Atrasada', ventana: 'En ventana', proxima: 'Próxima' };
        var avance = avancePlan(v).map(function (x) {
            return {
                '#': x.f.num, 'Producto': x.f.producto, 'Dosis': x.f.dosis, 'Etapa': x.f.etapa, 'Ventana (DDS)': x.f.dds_ventana,
                'Desde': fechaExcel(aISO(sumarDias(siembra, x.f.dds_inicio))), 'Hasta': fechaExcel(aISO(sumarDias(siembra, x.f.dds_fin))),
                'Opcional': /opc/i.test(x.f.observacion) ? 'Sí' : '', 'Estado': txt[x.est],
                'Fecha real': x.reg ? fechaExcel(x.reg.fecha_real) : null
            };
        });
        var riegos = D.registro_riegos.filter(function (r) { return r.vivero_id === v.id; }).sort(masReciente)
            .map(function (r) { return filaExcelRiego(r, v); });
        var aplis = D.registro_aplicaciones.filter(function (r) { return r.vivero_id === v.id; }).sort(masReciente)
            .map(function (r) { return filaExcelAplicacion(r, v); });
        descargarExcel('vivero_' + v.nombre.replace(/[^\w-]+/g, '_') + '_' + aISO(hoy()) + '.xlsx',
            [{ nombre: 'Avance del plan', filas: avance }, { nombre: 'Riegos', filas: riegos }, { nombre: 'Aplicaciones', filas: aplis }]);
        toast('Excel de ' + v.nombre + ' descargado');
    }

    //-------------------------------------------------------------
    // NAVEGACIÓN Y EVENTOS
    //-------------------------------------------------------------
    var rutas  = { panel: renderPanel, planes: renderPlanes, sync: renderSync, captura: renderCaptura, viveros: renderViveros, vivero: renderDetalleVivero, registros: renderRegistros, usuarios: renderUsuarios };
    // El hash puede traer un id: #/vivero/21 -> ruta "vivero", id 21
    function partesRuta() { return (location.hash || '').replace(/^#\/?/, '').split('/'); }
    function rutaActual() {
        var r = partesRuta()[0];
        return rutas[r] ? r : 'panel';
    }
    function idDeRuta() { var id = partesRuta()[1]; return id ? Number(id) : null; }

    function render() {
        var r = rutaActual(), permiso = PERMISO_RUTA[r];
        // Si el rol no tiene permiso para esta pantalla, se avisa en lugar de mostrarla
        vista.innerHTML = avisoSinSenal() + (permiso && !puede(permiso)
            ? '<div class="notice warn">Tu rol (' + esc(nombreRol(yo)) + ') no tiene acceso a esta pantalla. <a href="#/panel">Ir al Panel</a></div>'
            : rutas[r]());
        document.querySelectorAll('.nav-links a').forEach(function (a) {
            var p = PERMISO_RUTA[a.getAttribute('data-route')];
            a.classList.toggle('oculto', !!p && !puede(p));
            var activo = a.getAttribute('data-route') === (r === 'vivero' ? 'viveros' : r);
            a.classList.toggle('activo', activo);
            if (activo) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
        });
        pintarUsuario();
        enlazarDropzone();
    }

    // Aviso cuando la app se abrió sin señal, con los datos guardados en el dispositivo
    function avisoSinSenal() {
        if (!D.desdeCache) return '';
        var m = String(D.desdeCache), d = new Date(m);
        var cuando = isNaN(d) ? '' : ' del ' + ddmm(d) + ' a las ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        return '<div class="notice warn"><b>' + (estado.enLinea ? 'Volvió la señal.' : 'Sin señal.') + '</b> ' +
            (estado.enLinea ? 'Recarga la página para ver los datos al día.' :
                'Estás viendo los datos guardados' + cuando + '. Lo que registres se envía solo cuando vuelva la señal; corregir, anular, viveros, planes y usuarios necesitan señal.') + '</div>';
    }

    function asignar(ruta, valor) {
        var partes = ruta.split('.'), obj = estado;
        for (var i = 0; i < partes.length - 1; i++) obj = obj[partes[i]];
        obj[partes[partes.length - 1]] = valor;
    }

    var PENDIENTES_FASE2 = [];

    //clics
    vista.addEventListener('click', function (e) {
        var el = e.target.closest('[data-action]');
        if (!el || el.tagName === 'INPUT') return;
        var acc = el.getAttribute('data-action'), val = el.getAttribute('data-valor');
        var c = estado.captura;
        // Fase 1: estas acciones todavía no guardan en Supabase
        if (PENDIENTES_FASE2.indexOf(acc) >= 0) return toast('Esto todavía no se guarda en Supabase: llega en la fase 2', true);
        switch (acc) {
            case 'plan-tipo' : estado.planes.tipo = val; estado.planes.archivo = null; estado.planes.filas = null; render(); break;
            case 'plan-quitar': e.preventDefault(); estado.planes.archivo = null; estado.planes.filas = null; estado.planes.avisos = []; render(); break;
            case 'plan-plantilla': e.preventDefault(); descargarPlantilla(); break;
            case 'plan-publicar': publicarPlan(); break;
            case 'sync-ahora': lanzarSync(null); break;
            case 'sync-vivero': lanzarSync(Number(el.getAttribute('data-id'))); break;
            case 'sync-accion':   // "Vincular": abre el vivero en la pantalla Viveros
                estado.viveros.form = formVivero(viveroPorId(Number(el.getAttribute('data-id')))); location.hash = '#/viveros'; break;
            case 'cap-lugar':
                estado.capturaLugar = val;
                var vSel = viveroPorId(c.viveroId);
                if (vSel && val !== 'Todos' && vSel.lugar !== val) { c.viveroId = null; c.planNum = ''; }
                render(); break;
            case 'cap-cambiar': c.viveroId = null; c.planNum = ''; render(); break;
            case 'viv-nuevo': estado.viveros.form = formVivero(null); render(); window.scrollTo(0, 0); break;
            case 'viv-editar': estado.viveros.form = formVivero(viveroPorId(Number(val))); render(); window.scrollTo(0, 0); break;
            case 'viv-cancelar': estado.viveros.form = null; render(); break;
            case 'viv-guardar': guardarVivero(); break;
            case 'viv-usar-nombre-bms':
                var eb = estudioPorId(Number(estado.viveros.form.study_dbid));
                if (eb) { estado.viveros.form.nombre = eb.nombre; render(); }
                break;
            case 'viv-tipo': estado.viveros.form.tipo = val; render(); break;
            case 'viv-form-activo': estado.viveros.form.activo = val === '1'; render(); break;
            case 'viv-ver': estado.viveros.ver = val; render(); break;
            case 'viv-activo': cambiarActivoVivero(Number(val)); break;
            case 'cap-modo': estado.captura = nuevaCaptura(val); estado.captura.viveroId = c.viveroId; render(); break;
            case 'cap-vivero': c.viveroId = Number(val); c.planNum = ''; render(); break;
            case 'cap-set':
                var campo = el.getAttribute('data-campo');
                c[campo] = val;
                if (campo === 'efectivo') { c.tipoRiego = ''; c.razon = ''; }
                if (campo === 'realizado') { c.razon = ''; c.cambio = ''; c.cambioDosis = false; c.cambioProducto = false;
                                             c.dosisAplicada = ''; c.productoNoAplicado = ''; c.productoAplicado = ''; }
                render(); break;
            case 'cap-cambio': c[val] = !c[val]; render(); break;
            case 'cap-guardar': guardarCaptura(); break;
            case 'reg-tipo': estado.registros.tipo = val; render(); break;
            case 'reg-ver': estado.registros.ver = val; render(); break;
            case 'reg-problemas': estado.registros.problemas = !estado.registros.problemas; render(); break;
            case 'reg-limpiar': estado.registros = nuevoFiltroRegistros(); render(); break;
            case 'reg-corregir': abrirCorreccion(val); break;
            case 'reg-anular': cerrarFormsRegistro(); estado.registros.anulando = val; render(); break;
            case 'reg-cancelar': cerrarFormsRegistro(); render(); break;
            case 'reg-set':
                var campoR = el.getAttribute('data-campo'), fr = estado.registros.form;
                fr[campoR] = val;
                if (campoR === 'efectivo') { fr.tipoRiego = ''; fr.razon = ''; }
                if (campoR === 'realizado') { fr.razon = ''; fr.cambioDosis = false; fr.cambioProducto = false;
                                              fr.dosisAplicada = ''; fr.productoNoAplicado = ''; fr.productoAplicado = ''; }
                render(); break;
            case 'reg-cambio': estado.registros.form[val] = !estado.registros.form[val]; render(); break;
            case 'reg-guardar': guardarCorreccion(); break;
            case 'reg-exportar': exportarRegistros(); break;
            case 'det-exportar': exportarVivero(Number(val)); break;
            case 'usr-nuevo': estado.usuarios.form = nuevoUsuarioForm(); render(); window.scrollTo(0, 0); break;
            case 'usr-cancelar': estado.usuarios.form = null; render(); break;
            case 'usr-guardar': guardarUsuario(); break;
            case 'usr-form-lugar': alternar(estado.usuarios.form.lugares, val); render(); break;
            case 'usr-lugar': cambiarLugarUsuario(el.getAttribute('data-id'), val); break;
            case 'usr-activo': cambiarActivoUsuario(el.getAttribute('data-id')); break;
            case 'rol-permiso': cambiarPermiso(el.getAttribute('data-id'), val); break;
            case 'rol-agregar': agregarRol(); break;
            case 'rol-quitar': quitarRol(val); break;
            case 'reg-confirmar-anular': confirmarAnulacion(); break;
            case 'reg-ver-vivero':
                // Desde el detalle de un vivero: abre Registros filtrado por ese vivero desde su siembra
                var vr = viveroPorId(Number(val));
                estado.registros = nuevoFiltroRegistros();
                estado.registros.viveroId = String(vr.id);
                estado.registros.tipo = el.getAttribute('data-tipo');
                estado.registros.desde = vr.fecha_siembra;
                break; // el enlace mismo lleva a #/registros
            case 'panel-problemas':
                // Desde Pendientes de revisión: abre Registros con "Solo con problemas" y el mismo lugar del Panel
                estado.registros = nuevoFiltroRegistros();
                estado.registros.problemas = true;
                estado.registros.tipo = el.getAttribute('data-tipo');
                estado.registros.lugar = estado.filtro.lugar;
                if (estado.registros.tipo === 'riego') estado.registros.desde = aISO(sumarDias(hoy(), -6));
                break; // el enlace mismo lleva a #/registros
            case 'panel-cercanas': estado.filtro.verCercanas = val; render(); break;
            case 'det-capturar':
                //Abre Captura con el vivero ya elegido y el modo del botón (riego o apli)
                var vd = viveroPorId(Number(val));
                estado.captura = nuevaCaptura(el.getAttribute('data-modo'));
                estado.captura.viveroId = vd.id;
                estado.capturaLugar = vd.lugar;
                location.hash = '#/captura';
                break;
        }
    });

    // Selects y fechas: cambian el estado y vuelven a dibujar 
    vista.addEventListener('change', function (e) {
        var el = e.target;
        if (el.getAttribute('data-action') === 'plan-archivo' && el.files && el.files[0]) { cargarArchivoPlan(el.files[0]); el.value = ''; return; }
        if (el.getAttribute('data-action') === 'usr-rol') { cambiarRolUsuario(el.getAttribute('data-id'), el.value); return; }
        var b = el.getAttribute('data-bind');
        if (!b) return;
        asignar(b, el.value);
        if (b === 'planes.lugar' || b === 'planes.temporada') { estado.planes.archivo = null; estado.planes.filas = null; }
        if (el.tagName === 'SELECT' || el.type === 'date' || b.indexOf('viveros.form.') === 0 || b === 'registros.texto') render();
    });

    //texto libre: se guarda sin volver a dibujar (para no perder el foco)
    vista.addEventListener('input', function (e) {
        var el = e.target, b = el.getAttribute('data-bind');
        if (b && (el.tagName === 'TEXTAREA' || el.type === 'text')) asignar(b, el.value);
    });

    function enlazarDropzone() {
        var dz = document.getElementById('dropzone');
        if (!dz) return;
        ['dragenter', 'dragover'].forEach(function (ev) {
            dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('arrastrando'); });
        });
        ['dragleave', 'drop'].forEach(function (ev) {
            dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('arrastrando'); });
        });
        dz.addEventListener('drop', function (e) {
            var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (f) cargarArchivoPlan(f);
        });
    }

    window.addEventListener('online', function () { estado.enLinea = true; render(); enviarPendientes(); });
    window.addEventListener('offline', function () { estado.enLinea = false; render(); });
    setInterval(enviarPendientes, 60000);   // por si el aviso de "online" no llega (señal que va y viene)
    window.addEventListener('hashchange', function () {
        render(); vista.focus(); window.scrollTo(0, 0);
        if (rutaActual() === 'sync' && navigator.onLine) refrescarSync();
    });

    document.getElementById('btnSalir').addEventListener('click', function () {
        if (D.pendientesEnvio) return toast('Hay ' + D.pendientesEnvio + ' registro(s) sin enviar. Espera a tener señal antes de salir', true);
        SB.salir();
    });
    render();
    enviarPendientes();
    if (D.sync.enCurso && navigator.onLine) refrescarSync();
})();