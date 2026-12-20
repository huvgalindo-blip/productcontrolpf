/**
 * ============================================================
 * MÓDULO: AMASADO (v14 - Lógica de Guardado Definitiva)
 * ============================================================
 * La app mantiene los datos en memoria. Al guardar, envía a Supabase
 * y refresca la vista con la copia en memoria. Nunca vuelve a leer
 * de la nube hasta que se recarga la página, evitando conflictos.
 * ============================================================
 */

// ============================================================
// 0. GESTIÓN DE TIPOS DE BOLA
// ============================================================

function normalizarConfiguracionesTipoBola(tipo) {
    const origen = tipo?.configuraciones;
    const configuraciones = Array.isArray(origen) ? origen :
        (origen && typeof origen === 'object' ? [origen] : []);
    const normalizarNumero = valor => {
        if (typeof valor !== 'string' && typeof valor !== 'number') return '';
        const texto = String(valor).trim();
        const numero = Number(texto);
        return /^\d+$/.test(texto) && Number.isSafeInteger(numero) && numero > 0 ? numero : texto;
    };

    return configuraciones.map(config => {
        const c = config && typeof config === 'object' && !Array.isArray(config) ? config : {};
        const opciones = Array.isArray(c.opcionesBolas) ? c.opcionesBolas :
            (typeof c.opcionesBolas === 'string' ? c.opcionesBolas.split(',') :
                (typeof c.opcionesBolas === 'number' ? [c.opcionesBolas] : []));
        return {
            tipoCaja: typeof c.tipoCaja === 'string' ? c.tipoCaja.trim() : '',
            maxCajas: normalizarNumero(c.maxCajas),
            opcionesBolas: opciones.map(normalizarNumero)
        };
    });
}

function configuracionTipoBolaValida(config) {
    return ['Pequeña', 'Mediana'].includes(config.tipoCaja) &&
        Number.isSafeInteger(config.maxCajas) && config.maxCajas > 0 &&
        config.opcionesBolas.length > 0 &&
        config.opcionesBolas.every(opcion => Number.isSafeInteger(opcion) && opcion > 0);
}

function abrirGestorTiposBola() {
    const datos = cargarDatos();
    const tipos = datos.tiposBola || {};
    let filasHTML = '';
    const nombresTipos = Object.keys(tipos).sort();

    if (nombresTipos.length === 0) {
        filasHTML = `<tr><td colspan="5" class="text-center" style="padding: 20px; color: #999;">No hay tipos de bola definidos. Pulsa "➕ Crear nuevo" para empezar.</td></tr>`;
    } else {
        nombresTipos.forEach(nombre => {
            const t = tipos[nombre] || {};
            const configuraciones = normalizarConfiguracionesTipoBola(t);
            const configuracionesHTML = configuraciones.map(config => `${escaparHTML(config.tipoCaja || '—')} · máx ${escaparHTML(String(config.maxCajas || 0))}<br><small style="color: #999;">Bolas: ${escaparHTML(config.opcionesBolas.join(', ') || '—')}</small>`).join('<br>') || '—';
            const productosQueLoUsan = (datos.productos || []).filter(p => p.tipoBola === nombre);
            const numProductos = productosQueLoUsan.length;
            const enUso = numProductos > 0;

            filasHTML += `
                <tr>
                    <td><strong>${escaparHTML(nombre)}</strong></td>
                    <td>${t.peso || 0} g</td>
                    <td>${configuracionesHTML}</td>
                    <td>${enUso ? `<span style="color: var(--primary);">${numProductos} producto${numProductos > 1 ? 's' : ''}</span>` : `<span style="color: #999;">Ninguno</span>`}</td>
                    <td>
                        <button class="btn btn-secondary btn-sm" onclick="abrirEditarTipoBola('${escaparHTML(nombre).replace(/'/g, "\\'")}')" title="Editar">✏️</button>
                        <button class="btn btn-danger btn-sm" onclick="intentarBorrarTipoBola('${escaparHTML(nombre).replace(/'/g, "\\'")}')" title="Eliminar" ${enUso ? 'style="opacity: 0.5; cursor: not-allowed;"' : ''}>🗑️</button>
                    </td>
                </tr>
            `;
        });
    }

    const modalHTML = `
        <div id="modal-gestor-tipos-bola" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box;">
            <div style="background: white; padding: 25px; border-radius: 10px; max-width: 900px; width: 100%; max-height: 90vh; overflow-y: auto; box-shadow: 0 4px 20px rgba(0,0,0,0.3);">
                <div class="flex-between" style="margin-bottom: 15px;">
                    <h3 style="color: var(--secondary); margin: 0;">🔧 Gestionar tipos de bola</h3>
                    <button class="btn btn-secondary btn-sm" onclick="cerrarGestorTiposBola()">✖ Cerrar</button>
                </div>
                <p style="font-size: 0.85rem; color: #666; margin-bottom: 15px;">Aquí defines las bolas que se amasan. Los productos eligen una de estas bolas. Si un tipo está en uso por algún producto, no se puede borrar hasta reasignarlo.</p>
                <div class="flex gap-10" style="margin-bottom: 15px;">
                    <button class="btn btn-primary" onclick="abrirCrearTipoBola()">➕ Crear nuevo</button>
                </div>
                <div class="tabla-container" style="margin: 0;">
                    <table>
                        <thead><tr><th>Nombre</th><th>Peso</th><th>Configuración (caja · bolas)</th><th>Uso en productos</th><th>Acciones</th></tr></thead>
                        <tbody>${filasHTML}</tbody>
                    </table>
                </div>
            </div>
        </div>
    `;

    const previo = document.getElementById('modal-gestor-tipos-bola');
    if (previo) previo.remove();
    const div = document.createElement('div');
    div.innerHTML = modalHTML;
    document.body.appendChild(div.firstElementChild);
}

function cerrarGestorTiposBola() {
    const modal = document.getElementById('modal-gestor-tipos-bola');
    if (modal) modal.remove();
}

function abrirCrearTipoBola() { abrirFormularioTipoBola(null); }

function abrirEditarTipoBola(nombre) {
    const datos = cargarDatos();
    if (!datos.tiposBola || !datos.tiposBola[nombre]) {
        mostrarNotificacion('❌ Tipo de bola no encontrado', 'error');
        return;
    }
    abrirFormularioTipoBola(nombre);
}

function abrirFormularioTipoBola(nombreExistente) {
    const datos = cargarDatos();
    const esEdicion = !!nombreExistente;
    let nombre = '';
    let peso = 200;
    let configuraciones = [{ tipoCaja: 'Pequeña', maxCajas: 25, opcionesBolas: [15] }];

    if (esEdicion) {
        const t = datos.tiposBola[nombreExistente];
        if (!t) return;
        nombre = nombreExistente;
        peso = t.peso || 200;
        configuraciones = normalizarConfiguracionesTipoBola(t);
        if (!configuraciones.length) configuraciones = [{ tipoCaja: '', maxCajas: '', opcionesBolas: [] }];
    }

    const titulo = esEdicion ? '✏️ Editar tipo de bola' : '➕ Crear nuevo tipo de bola';
    const productosQueLoUsan = esEdicion ? (datos.productos || []).filter(p => p.tipoBola === nombreExistente) : [];
    const enUso = productosQueLoUsan.length > 0;
    const avisoNombre = (esEdicion && enUso) ? `<div style="background: #FFF3E0; border-left: 4px solid var(--warning); padding: 10px; border-radius: 4px; margin-bottom: 15px; font-size: 0.85rem;">⚠️ <strong>Este tipo lo usan ${productosQueLoUsan.length} productos.</strong> Si cambias el nombre, se actualizarán automáticamente.</div>` : '';

    const modalHTML = `
        <div id="modal-form-tipo-bola" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box;">
            <div style="background: white; padding: 25px; border-radius: 10px; max-width: 500px; width: 100%; max-height: 90vh; overflow-y: auto; box-sizing: border-box; box-shadow: 0 4px 20px rgba(0,0,0,0.3);">
                <h3 style="margin-bottom: 15px; color: var(--secondary);">${titulo}</h3>
                ${avisoNombre}
                <div class="form-group"><label for="tb-nombre">Nombre del tipo *</label><input type="text" id="tb-nombre" value="${escaparHTML(nombre)}" placeholder="Ej: Grande 360" style="width: 100%; padding: 8px 12px; border: 1px solid #ddd; border-radius: 6px;"></div>
                <div class="form-group"><label for="tb-peso">Peso por bola (g) *</label><input type="number" id="tb-peso" min="1" step="1" value="${peso}" style="width: 100%; padding: 8px 12px; border: 1px solid #ddd; border-radius: 6px;"></div>
                <div id="tb-configuraciones">${configuraciones.map(HTMLConfiguracionTipoBola).join('')}</div>
                <button class="btn btn-secondary btn-sm" type="button" onclick="agregarConfiguracionTipoBola()">➕ Añadir configuración de caja</button>
                <div class="flex gap-10" style="margin-top: 20px; justify-content: flex-end;">
                    <button class="btn btn-secondary" onclick="cerrarFormularioTipoBola()">❌ Cancelar</button>
                    <button class="btn btn-primary" onclick="guardarTipoBola(${esEdicion ? `'${escaparHTML(nombreExistente).replace(/'/g, "\\'")}'` : 'null'})">💾 ${esEdicion ? 'Guardar cambios' : 'Crear tipo'}</button>
                </div>
            </div>
        </div>
    `;

    const previo = document.getElementById('modal-form-tipo-bola');
    if (previo) previo.remove();
    const div = document.createElement('div');
    div.innerHTML = modalHTML;
    document.body.appendChild(div.firstElementChild);
}

function HTMLConfiguracionTipoBola(config) {
    const estilo = 'width: 100%; padding: 8px 12px; border: 1px solid #ddd; border-radius: 6px; box-sizing: border-box;';
    return `
        <div class="tb-configuracion" style="border: 1px solid #ddd; border-radius: 6px; padding: 12px; margin-bottom: 10px;">
            <div class="form-group"><label>Tipo de caja *<select class="tb-tipo-caja" style="${estilo}">${!['Pequeña', 'Mediana'].includes(config.tipoCaja) ? `<option value="" selected>Selecciona una caja${config.tipoCaja ? ` (valor anterior: ${escaparHTML(config.tipoCaja)})` : ''}</option>` : ''}<option value="Pequeña" ${config.tipoCaja === 'Pequeña' ? 'selected' : ''}>Pequeña</option><option value="Mediana" ${config.tipoCaja === 'Mediana' ? 'selected' : ''}>Mediana</option></select></label></div>
            <div class="form-group"><label>Número máximo de cajas *<input class="tb-max-cajas" type="number" min="1" step="1" value="${escaparHTML(String(config.maxCajas ?? ''))}" style="${estilo}"></label></div>
            <div class="form-group"><label>Opciones de bolas por caja * <small>(separadas por coma)</small><input class="tb-opciones-bolas" type="text" value="${escaparHTML((config.opcionesBolas || []).join(', '))}" placeholder="Ej: 8, 10, 11" style="${estilo}"></label></div>
            <button class="btn btn-danger btn-sm" type="button" onclick="eliminarConfiguracionTipoBola(this)" aria-label="Eliminar configuración de caja">🗑️</button>
        </div>
    `;
}

function agregarConfiguracionTipoBola() {
    document.getElementById('tb-configuraciones').insertAdjacentHTML('beforeend', HTMLConfiguracionTipoBola({ tipoCaja: 'Pequeña', maxCajas: 25, opcionesBolas: [15] }));
}

function eliminarConfiguracionTipoBola(boton) {
    const lista = document.getElementById('tb-configuraciones');
    if (lista.querySelectorAll('.tb-configuracion').length <= 1) {
        mostrarNotificacion('❌ Debe haber al menos una configuración de caja', 'error');
        return;
    }
    boton.closest('.tb-configuracion').remove();
}

function cerrarFormularioTipoBola() {
    const modal = document.getElementById('modal-form-tipo-bola');
    if (modal) modal.remove();
}

async function guardarTipoBola(nombreOriginal) {
    try {
        const nombre = (document.getElementById('tb-nombre')?.value || '').trim();
        const peso = Number(document.getElementById('tb-peso')?.value);

        if (!nombre) { mostrarNotificacion('❌ El nombre es obligatorio', 'error'); return; }
        if (!Number.isFinite(peso) || peso <= 0) { mostrarNotificacion('❌ El peso debe ser mayor que 0', 'error'); return; }
        const filas = document.querySelectorAll('#tb-configuraciones .tb-configuracion');
        if (!filas.length) { mostrarNotificacion('❌ Debe haber al menos una configuración de caja', 'error'); return; }
        const configuraciones = [];
        for (const [indice, fila] of Array.from(filas).entries()) {
            const tipoCaja = fila.querySelector('.tb-tipo-caja').value;
            const maxCajas = Number(fila.querySelector('.tb-max-cajas').value);
            const opcionesTexto = fila.querySelector('.tb-opciones-bolas').value.split(',').map(s => s.trim());
            const opcionesBolas = opcionesTexto.map(Number);
            if (!['Pequeña', 'Mediana'].includes(tipoCaja) || !Number.isSafeInteger(maxCajas) || maxCajas < 1 ||
                opcionesTexto.some((s, i) => !/^\d+$/.test(s) || !Number.isSafeInteger(opcionesBolas[i]) || opcionesBolas[i] < 1)) {
                mostrarNotificacion(`❌ Configuración ${indice + 1}: introduce una caja válida y números enteros mayores que 0`, 'error');
                return;
            }
            configuraciones.push({ tipoCaja, maxCajas, opcionesBolas });
        }

        // 1. Cargamos los datos actuales
        let datos = cargarDatos();
        if (!datos.tiposBola || typeof datos.tiposBola !== 'object') datos.tiposBola = {};

        const esEdicion = !!nombreOriginal;
        const nombreCambiado = esEdicion && nombre !== nombreOriginal;

        if (!esEdicion || nombreCambiado) {
            if (datos.tiposBola[nombre]) { mostrarNotificacion(`❌ Ya existe un tipo llamado "${nombre}"`, 'error'); return; }
        }

        // 2. Añadimos/Modificamos el tipo de bola en el objeto de datos en memoria
        if (esEdicion) {
            const anterior = datos.tiposBola[nombreOriginal] || {};
            datos.tiposBola[nombre] = { ...anterior, peso, configuraciones, productosDestino: anterior.productosDestino || [] };
            if (nombreCambiado) {
                delete datos.tiposBola[nombreOriginal];
                (datos.productos || []).forEach(p => { if (p.tipoBola === nombreOriginal) p.tipoBola = nombre; });
            }
        } else {
            datos.tiposBola[nombre] = { peso, configuraciones, productosDestino: [] };
        }

        // 3. Guardamos en Supabase y ESPERAMOS a que termine
        await guardarDatos(datos); // <-- AWAIT CLAVE

        // 4. Ahora que los datos están guardados en local, refrescamos la vista
        cerrarFormularioTipoBola();
        if (document.getElementById('modal-gestor-tipos-bola')) {
            cerrarGestorTiposBola();
            abrirGestorTiposBola(); // Vuelve a abrir con los datos actualizados
        } else if (document.getElementById('fecha-amasado')) {
            renderizarOrdenAmasado();
        }
        mostrarNotificacion(`✅ Tipo "${nombre}" guardado`, 'success');

    } catch (error) {
        console.error('Error al guardar tipo de bola:', error);
        mostrarNotificacion('❌ Error inesperado al guardar', 'error');
    }
}

function intentarBorrarTipoBola(nombre) {
    const datos = cargarDatos();
    if (!datos.tiposBola || !datos.tiposBola[nombre]) { mostrarNotificacion('❌ Tipo no encontrado', 'error'); return; }

    const productosQueLoUsan = (datos.productos || []).filter(p => p.tipoBola === nombre);
    if (productosQueLoUsan.length > 0) {
        mostrarNotificacion(`❌ No se puede borrar "${nombre}": lo usan ${productosQueLoUsan.length} productos.`, 'error');
        return;
    }
    if (!confirm(`⚠️ ¿Eliminar el tipo de bola "${nombre}"?`)) return;

    delete datos.tiposBola[nombre];
    guardarDatos(datos);
    cerrarGestorTiposBola();
    abrirGestorTiposBola();
    mostrarNotificacion(`✅ Tipo "${nombre}" eliminado`, 'success');
}

// ============================================================
// 1. ACCESO A TIPOS DE BOLA
// ============================================================

function obtenerTiposBola() {
    const datos = cargarDatos();
    return Object.keys(datos.tiposBola || {});
}

function obtenerConfiguracionBola(tipo) {
    const datos = cargarDatos();
    const configuracion = (datos.tiposBola || {})[tipo];
    return configuracion ? { ...configuracion, configuraciones: normalizarConfiguracionesTipoBola(configuracion) } : null;
}

function obtenerConfiguracionCajaLinea(linea) {
    return linea.configuracionCaja || obtenerConfiguracionBola(linea.tipoBola)?.configuraciones?.find(c => c.tipoCaja === linea.tipoCaja);
}

function generarIdOrdenAmasado(fecha, numero) {
    return `ORD-${fecha.replace(/-/g, '')}-${String(numero).padStart(3, '0')}`;
}

function calcularFechaUsoPorDefecto(fechaAmasado) {
    return obtenerFechaSiguiente(fechaAmasado);
}

// ============================================================
// 2. MIGRACIÓN DE TIPOS Y PRODUCTOS
// ============================================================

function construirMapaProductoATipoBola() {
    const datos = cargarDatos();
    const tipos = datos.tiposBola || {};
    const mapa = {};
    for (const tipoBola in tipos) {
        const destino = tipos[tipoBola].productosDestino || [];
        destino.forEach(prod => { if (!mapa[prod]) mapa[prod] = tipoBola; });
    }
    return mapa;
}

function migrarProductosConTipoBola(datos) {
    if (!datos || !Array.isArray(datos.productos)) return { migrados: 0, sinMapeo: [] };
    const mapa = construirMapaProductoATipoBola();
    const sinMapeo = [];
    let migrados = 0;
    let cambios = false;

    datos.productos.forEach(p => {
        if (p.tipoBola) return;
        const tipo = mapa[p.nombre];
        if (tipo) { p.tipoBola = tipo; migrados++; cambios = true; }
        else { p.tipoBola = null; sinMapeo.push(p.nombre); cambios = true; }
    });

    if (cambios) guardarDatos(datos);
    return { migrados, sinMapeo };
}

function migrarAmasadosV2(datos) {
    if (!datos || !datos.ordenesAmasado) return false;
    let cambios = false;
    for (const fecha in datos.ordenesAmasado) {
        const orden = datos.ordenesAmasado[fecha];
        if (orden.modelo === 'v2') continue;
        (orden.lineas || []).forEach(l => delete l.distribucion);
        orden.modelo = 'v2';
        cambios = true;
    }
    if (cambios) guardarDatos(datos);
    return cambios;
}

// ============================================================
// 3. ACCESO A ÓRDENES
// ============================================================

function obtenerOrdenesAmasado(datos) {
    if (!datos.ordenesAmasado) datos.ordenesAmasado = {};
    return datos.ordenesAmasado;
}

function obtenerOrdenAmasado(datos, fecha) {
    const ordenes = obtenerOrdenesAmasado(datos);
    if (!ordenes[fecha]) {
        ordenes[fecha] = {
            id: generarIdOrdenAmasado(fecha, Object.keys(ordenes).length + 1),
            fechaAmasado: fecha, fechaUso: calcularFechaUsoPorDefecto(fecha),
            lineas: [], observacionesTiposBola: {}, totalBolas: 0, pesoTotal: 0, aplicadoAProduccion: false,
            temperatura: null, humedad: null, datosClima: null, modelo: 'v2',
            createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
        };
    }
    return ordenes[fecha];
}

function buscarOrdenAmasadoPorFechaUso(datos, fecha) {
    const ordenes = datos.ordenesAmasado || {};
    for (const k in ordenes) {
        if (ordenes[k].fechaUso === fecha && ordenes[k].aplicadoAProduccion) return ordenes[k];
    }
    return null;
}

function persistirOrdenAmasado(datos, fecha, orden) {
    orden.updatedAt = new Date().toISOString();
    datos.ordenesAmasado[fecha] = orden;
    return guardarDatos(datos);
}

// ============================================================
// 4. VALIDACIÓN Y RESUMEN
// ============================================================

function validarOrdenAmasado(orden) {
    const errores = [];
    if (!orden) return { valida: false, errores: ['Orden no válida'] };
    if (!Array.isArray(orden.lineas) || orden.lineas.length === 0) return { valida: false, errores: ['Debe haber al menos una línea'] };
    orden.lineas.forEach((l, i) => {
        const n = i + 1;
        if (!l.tipoBola) errores.push(`Línea ${n}: falta tipo de bola`);
        if (!l.peso || l.peso <= 0) errores.push(`Línea ${n}: peso inválido`);
        if (!l.tipoCaja) errores.push(`Línea ${n}: falta tipo de caja`);
        if (!l.cajas || l.cajas < 1) errores.push(`Línea ${n}: cajas debe ser > 0`);
        if (!l.bolasPorCaja || l.bolasPorCaja < 1) errores.push(`Línea ${n}: bolas/caja debe ser > 0`);
    });
    return { valida: errores.length === 0, errores };
}

function obtenerResumenOrdenAmasado(orden) {
    let totalBolas = 0, pesoTotal = 0, totalCajas = 0, totalTorres = 0;
    if (orden?.lineas) {
        orden.lineas.forEach(l => {
            totalBolas += l.total || 0;
            pesoTotal += ((l.total || 0) * l.peso / 1000);
            totalCajas += l.cajas || 0;
            totalTorres += 1;
        });
    }
    return { totalBolas, pesoTotal: redondear2(pesoTotal), totalCajas, totalTorres };
}

function obtenerStockBolasDeOrden(orden) {
    const stock = {};
    (orden?.lineas || []).forEach(l => {
        const tipo = l.tipoBola;
        if (!tipo) return;
        stock[tipo] = (stock[tipo] || 0) + (l.total || 0);
    });
    return stock;
}

// ============================================================
// 5. CLIMA
// ============================================================

function obtenerClimaGuardamar() {
    const hora = new Date().getHours();
    const mes = new Date().getMonth();
    const tempPorMes = [12, 13, 15, 18, 21, 25, 28, 29, 26, 22, 17, 13];
    let temp = tempPorMes[mes] || 20;
    if (hora >= 6 && hora < 9) temp -= 2;
    else if (hora >= 9 && hora < 12) temp += 1;
    else if (hora >= 12 && hora < 15) temp += 3;
    else if (hora >= 15 && hora < 18) temp += 2;
    else if (hora >= 21 || hora < 6) temp -= 3;
    let hum = 60 + Math.floor(Math.random() * 10);
    if (mes >= 6 && mes <= 9) hum += 10;
    if (hora >= 6 && hora < 9) hum += 5;
    if (hora >= 12 && hora < 15) hum -= 5;
    temp = Math.round(Math.max(5, Math.min(35, temp)) * 10) / 10;
    hum = Math.round(Math.max(40, Math.min(85, hum)));
    return { temperatura: temp, humedad: hum, ciudad: 'Guardamar del Segura', provincia: 'Alicante' };
}

// ============================================================
// 6. RENDERIZADO
// ============================================================

function renderizarOrdenAmasado(fechaParam) {
    const container = document.getElementById('vista-container');
    container.innerHTML = '<div class="loading">Cargando orden de amasado...</div>';

    setTimeout(() => {
        try {
            const datos = cargarDatos();
            migrarProductosConTipoBola(datos);
            migrarAmasadosV2(datos);

            const fecha = fechaParam || document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
            const orden = obtenerOrdenAmasado(datos, fecha);
            const resumen = obtenerResumenOrdenAmasado(orden);
            const validacion = validarOrdenAmasado(orden);
            const clima = obtenerClimaGuardamar();
            const fechaAuto = calcularFechaUsoPorDefecto(fecha);
            const fechaUsoEsAuto = orden.fechaUso === fechaAuto;

            let html = `
                <div class="vista active">
                    <div class="vista-header">
                        <div><h2>🔄 Orden de Amasado</h2><span class="subtitle">Stock de bolas para el día de uso</span></div>
                        <div class="flex gap-10" style="align-items: center;">
                            <button class="btn btn-primary btn-sm" onclick="cambiarVista('calculadoraMasa')" title="Abrir calculadora">🧮 Calculadora</button>
                            <button class="btn btn-secondary btn-sm" onclick="abrirGestorTiposBola()" title="Tipos de bola">🔧 Tipos de bola</button>
                            <button class="btn btn-info btn-sm" onclick="abrirHistorialAmasados()" title="Historial" style="background: #17a2b8; color: white;">📜 Historial</button>
                            <button class="btn btn-dark btn-sm" onclick="abrirHistoricoComparativas()" title="Estadísticas" style="background: #343a40; color: white;">📊 Estadísticas</button>
                            <span class="subtitle" style="font-weight: bold; color: ${orden.aplicadoAProduccion ? 'var(--success)' : 'var(--warning)'};">
                                ${orden.aplicadoAProduccion ? '✅ Aplicado a producción' : '⏳ Pendiente de aplicar'}
                            </span>
                            ${orden.aplicadoAProduccion ? `<span style="font-size: 0.7rem; display: block; color: #666;">${new Date(orden.aplicadoEn).toLocaleString()}</span>` : ''}
                        </div>
                    </div>

                    <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 20px;">
                        <div class="form-row">
                            <div class="form-group">
                                <label>📅 Fecha Amasado</label>
                                <input type="date" id="fecha-amasado" value="${fecha}" onchange="renderizarOrdenAmasado(this.value)" ${orden.aplicadoAProduccion ? 'disabled' : ''}>
                            </div>
                            <div class="form-group">
                                <label>📅 Uso Previsto ${fechaUsoEsAuto ? '<span style="color: #999; font-weight: normal; font-size: 0.8rem;">(auto)</span>' : '<span style="color: var(--primary); font-weight: normal; font-size: 0.8rem;">(manual)</span>'}</label>
                                <div style="display: flex; gap: 6px; align-items: center;">
                                    <input type="date" id="fecha-uso" value="${orden.fechaUso}" onchange="cambiarFechaUsoAmasado(this.value)" style="flex: 1; font-weight: bold;" ${orden.aplicadoAProduccion ? 'disabled' : ''}>
                                    ${!orden.aplicadoAProduccion ? `<button class="btn btn-secondary btn-sm" onclick="restaurarFechaUsoPorDefecto()" title="Cálculo automático" style="padding: 6px 10px; font-size: 0.85rem; white-space: nowrap;">↺ Auto</button>` : ''}
                                </div>
                                <div style="font-size: 0.75rem; color: #999; margin-top: 4px;">${formatearFechaLarga(orden.fechaUso)}</div>
                            </div>
                            <div class="form-group"><label>🌡️ Temperatura</label><input type="text" value="${orden.temperatura || clima.temperatura} °C" readonly style="background: #f0f0f0; font-weight: bold; color: var(--primary);"></div>
                            <div class="form-group"><label>💧 Humedad</label><input type="text" value="${orden.humedad || clima.humedad} %" readonly style="background: #f0f0f0; font-weight: bold; color: var(--primary);"></div>
                        </div>
                        <div style="font-size: 0.8rem; color: #999; margin-top: 5px; text-align: center;">🌡️ Clima de ${clima.ciudad} (${clima.provincia}) — ${new Date().toLocaleString()}</div>
                    </div>

                    <div class="tabla-container">
                        <div class="flex-between mb-10">
                            <h3>📦 Bolas a Amasar</h3>
                            ${!orden.aplicadoAProduccion ? `
                                <div>
                                    <button class="btn btn-primary btn-sm" onclick="mostrarModalLineaAmasado()">➕ Añadir Línea</button>
                                    <button class="btn btn-success btn-sm" onclick="duplicarTodasLineasAmasado()" style="background: #28a745; margin-left: 4px;">📋 Duplicar Todas</button>
                                </div>
                            ` : ''}
                        </div>
                        <table>
                            <thead><tr><th>Tipo Bola</th><th>Peso</th><th>Caja</th><th>Nº Cajas</th><th>Bolas/Caja</th><th>Total</th><th>Acciones</th></tr></thead>
                            <tbody>
            `;

            if (!orden.lineas || orden.lineas.length === 0) {
                html += `<tr><td colspan="7" class="text-center" style="padding: 30px; color: #999;">No hay líneas. Haz clic en "➕ Añadir Línea".</td></tr>`;
            } else {
                orden.lineas.forEach((linea, index) => {
                    const total = linea.total || 0;
                    const cfgCaja = obtenerConfiguracionCajaLinea(linea);
                    const configuraciones = obtenerConfiguracionBola(linea.tipoBola)?.configuraciones || [];
                    let seleccionada = configuraciones.findIndex(c => c.tipoCaja === linea.tipoCaja &&
                        c.maxCajas === cfgCaja?.maxCajas &&
                        JSON.stringify(c.opcionesBolas) === JSON.stringify(cfgCaja?.opcionesBolas));
                    if (seleccionada < 0) seleccionada = configuraciones.findIndex(c => c.tipoCaja === linea.tipoCaja);

                    html += `
                        <tr>
                            <td><strong>${escaparHTML(linea.tipoBola)}</strong></td>
                            <td>${linea.peso}g</td>
                            <td>${orden.aplicadoAProduccion ? escaparHTML(linea.tipoCaja || '—') : `<select onchange="cambiarTipoCajaLineaAmasado(${index}, this.value)">${seleccionada < 0 ? `<option value="" selected disabled>${escaparHTML(linea.tipoCaja || '—')}</option>` : ''}${configuraciones.map((config, i) => `<option value="${escaparHTML(config.tipoCaja)}" ${i === seleccionada ? 'selected' : ''}>${escaparHTML(config.tipoCaja)} (máx ${escaparHTML(String(config.maxCajas))})</option>`).join('')}</select>`}</td>
                            <td>${orden.aplicadoAProduccion ? linea.cajas : `<input type="number" min="1" max="${cfgCaja?.maxCajas || 25}" style="width: 60px;" value="${linea.cajas || 0}" onchange="actualizarLineaAmasado(${index}, 'cajas', this.value)">`}</td>
                            <td>${orden.aplicadoAProduccion ? linea.bolasPorCaja : `<select onchange="actualizarLineaAmasado(${index}, 'bolasPorCaja', this.value)">${(cfgCaja?.opcionesBolas || [8, 10]).map(op => `<option value="${op}" ${op == linea.bolasPorCaja ? 'selected' : ''}>${op}</option>`).join('')}</select>`}</td>
                            <td><strong>${total}</strong></td>
                            <td>${!orden.aplicadoAProduccion ? `<button class="btn btn-success btn-sm" onclick="duplicarLineaAmasado(${index})" style="background: #28a745; margin-right: 4px;">📋</button><button class="btn btn-danger btn-sm" onclick="eliminarLineaAmasado(${index})">🗑️</button>` : ''}</td>
                        </tr>
                    `;
                });
            }

            html += `
                            </tbody>
                        </table>
                    </div>

                    <!-- RESUMEN GENERAL -->
                    <div class="resumen-grid" style="margin-top: 20px;">
                        <div class="resumen-card"><div class="label">Total Bolas</div><div class="value primary">${resumen.totalBolas}</div></div>
                        <div class="resumen-card"><div class="label">Peso Total Masa</div><div class="value">${resumen.pesoTotal} kg</div></div>
                        <div class="resumen-card"><div class="label">Total Cajas</div><div class="value">${resumen.totalCajas}</div></div>
                        <div class="resumen-card"><div class="label">Torres</div><div class="value">${resumen.totalTorres}</div></div>
                    </div>

                    <!-- DESGLOSE POR TIPO DE BOLA -->
                    <div class="vista-header" style="margin-top: 20px;"><h3>📊 Resumen por Tipo de Bola</h3></div>
                    <div class="tabla-container">
                        <table>
                            <thead><tr><th>Tipo de Bola</th><th>Caja</th><th>Total Bolas</th><th>Total Cajas</th><th>Nº Torres</th><th>Peso Masa (kg)</th><th>Observaciones</th></tr></thead>
                            <tbody>
                                ${(() => {
                                    const agrupado = new Map();
                                    (orden.lineas || []).forEach(l => {
                                        const tipoCaja = l.tipoCaja || '';
                                        const clave = JSON.stringify([l.tipoBola, tipoCaja]);
                                        if (!agrupado.has(clave)) agrupado.set(clave, { tipo: l.tipoBola, tipoCaja, bolas: 0, cajas: 0, torres: 0, peso: 0, observacion: (orden.observacionesTiposBola || {})[l.tipoBola] || '' });
                                        const grupo = agrupado.get(clave);
                                        grupo.bolas += (l.total || 0);
                                        grupo.cajas += (l.cajas || 0);
                                        grupo.torres += 1;
                                        grupo.peso += ((l.total || 0) * l.peso / 1000);
                                    });
                                    const filas = Array.from(agrupado.values()).map(d => {
                                        return `<tr><td><strong>${escaparHTML(d.tipo)}</strong></td><td>${escaparHTML(d.tipoCaja || '—')}</td><td style="font-weight: bold; color: var(--primary);">${d.bolas}</td><td>${d.cajas}</td><td>${d.torres}</td><td>${redondear2(d.peso)} kg</td><td><input class="observacion-tipo-bola" type="text" style="width: 100%; min-width: 200px;" placeholder="Añadir observación..." value="${escaparHTML(d.observacion)}" data-tipo="${escaparHTML(d.tipo)}" onchange="actualizarObservacionTipoBola(this.dataset.tipo, this.value)"></td></tr>`;
                                    }).join('');
                                    return filas || '<tr><td colspan="7" class="text-center" style="padding: 20px; color: #999;">No hay datos de amasado</td></tr>';
                                })()}
                            </tbody>
                        </table>
                    </div>

                    ${!orden.aplicadoAProduccion ? `
                        <div style="margin-top: 20px; padding: 15px; background: ${validacion.valida ? '#E8F5E9' : '#FFF3E0'}; border-radius: 8px; border-left: 4px solid ${validacion.valida ? 'var(--success)' : 'var(--error)'};">
                            ${validacion.valida ? '✅ La orden está completa y lista para aplicar' : '❌ ' + validacion.errores.map(escaparHTML).join('. ')}
                        </div>
                    ` : ''}

                    <div class="flex gap-10" style="margin-top: 20px; flex-wrap: wrap;">
                        ${!orden.aplicadoAProduccion ? `
                            <button class="btn btn-primary" onclick="guardarOrdenAmasado()">💾 Guardar Orden</button>
                            <button class="btn btn-success" onclick="aplicarOrdenAProduccionUI()">📥 Aplicar a Producción</button>
                            <button class="btn btn-danger" onclick="eliminarOrdenAmasado()">🗑️ Eliminar Orden</button>
                            <button class="btn btn-info" onclick="verProduccionDesdeAmasado()" style="background: #17a2b8; color: white;">📋 Ver en Producción</button>
                        ` : `
                            <button class="btn btn-secondary" onclick="renderizarOrdenAmasado()">🔄 Recargar</button>
                            <button class="btn btn-warning" onclick="desaplicarOrdenAmasado()">↩️ Deshacer Aplicación</button>
                        `}
                        <button class="btn btn-secondary" onclick="exportarOrdenAmasado()">📥 Exportar CSV</button>
                    </div>
                    ${orden.aplicadoAProduccion ? `<div style="margin-top: 15px; padding: 15px; background: #E8F5E9; border-radius: 8px; border-left: 4px solid var(--success);"><p style="font-size: 0.9rem; color: #2E7D32;">✅ Aplicada el ${new Date(orden.aplicadoEn).toLocaleString()}</p></div>` : ''}
                </div>
            `;
            container.innerHTML = html;
            guardarDatos(datos);
        } catch (error) {
            console.error('❌ Error al renderizar orden de amasado:', error);
            container.innerHTML = `<div class="vista active"><div class="vista-error"><h3>❌ Error</h3><p>${escaparHTML(error.message)}</p><button class="btn btn-primary" onclick="renderizarOrdenAmasado()">🔄 Reintentar</button></div></div>`;
        }
    }, 50);
}

// ============================================================
// 7. FECHA DE USO
// ============================================================

function cambiarFechaUsoAmasado(nuevaFecha) {
    if (!nuevaFecha) return;
    const datos = cargarDatos();
    const fechaAmasado = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fechaAmasado);
    if (orden.aplicadoAProduccion) { mostrarNotificacion('⚠️ Ya está aplicada', 'warning'); return; }
    orden.fechaUso = nuevaFecha;
    persistirOrdenAmasado(datos, fechaAmasado, orden);
    renderizarOrdenAmasado(fechaAmasado);
    mostrarNotificacion(`✅ Fecha actualizada`, 'success');
}

function restaurarFechaUsoPorDefecto() {
    const datos = cargarDatos();
    const fechaAmasado = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fechaAmasado);
    if (orden.aplicadoAProduccion) return;
    orden.fechaUso = calcularFechaUsoPorDefecto(fechaAmasado);
    persistirOrdenAmasado(datos, fechaAmasado, orden);
    renderizarOrdenAmasado(fechaAmasado);
}

// ============================================================
// 8. CRUD DE LÍNEAS
// ============================================================

function cambiarTipoCajaLineaAmasado(index, tipoCaja) {
    const datos = cargarDatos();
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fecha);
    if (orden.aplicadoAProduccion) { mostrarNotificacion('⚠️ Ya está aplicada', 'warning'); return; }
    const linea = orden.lineas?.[index];
    if (!linea) { mostrarNotificacion('❌ Línea de amasado no encontrada', 'error'); return; }

    const cfg = obtenerConfiguracionBola(linea.tipoBola)?.configuraciones.find(c => c.tipoCaja === tipoCaja);
    if (!cfg || !configuracionTipoBolaValida(cfg)) {
        mostrarNotificacion('❌ Configuración de caja no encontrada o inválida', 'error');
        renderizarOrdenAmasado(fecha);
        return;
    }

    linea.tipoCaja = tipoCaja;
    linea.configuracionCaja = { ...cfg, opcionesBolas: [...cfg.opcionesBolas] };
    if (linea.cajas > cfg.maxCajas) linea.cajas = cfg.maxCajas;
    if (!cfg.opcionesBolas.includes(linea.bolasPorCaja)) linea.bolasPorCaja = cfg.opcionesBolas[0];
    linea.total = (linea.cajas || 0) * (linea.bolasPorCaja || 0);
    guardarDatos(datos);
    renderizarOrdenAmasado(fecha);
}

function mostrarModalLineaAmasado() {
    const tipos = obtenerTiposBola();
    if (tipos.length === 0) { mostrarNotificacion('⚠️ No hay tipos de bola definidos.', 'warning'); return; }

    let msg = 'Selecciona el tipo de bola:\n';
    tipos.forEach((t, i) => { msg += `${i+1}. ${t}\n`; });
    msg += '\n0. Cancelar';

    const sel = prompt(msg);
    if (!sel || sel === '0') return;
    const idx = Number(sel) - 1;
    if (!Number.isInteger(idx) || idx < 0 || idx >= tipos.length) { mostrarNotificacion('❌ Selecciona un tipo de bola válido', 'error'); return; }

    const tipo = tipos[idx];
    const config = obtenerConfiguracionBola(tipo);
    if (!config || !Array.isArray(config.configuraciones) || config.configuraciones.length === 0) { mostrarNotificacion('❌ El tipo de bola no tiene configuraciones de caja', 'error'); return; }

    const opcionesCaja = config.configuraciones.map((c, i) =>
        `${i + 1}. ${c.tipoCaja || 'Sin tipo'} (max ${c.maxCajas || 'sin definir'}) — bolas: ${c.opcionesBolas.join(', ') || 'sin definir'}${configuracionTipoBolaValida(c) ? '' : ' — configuración inválida; editar'}`
    );
    const msgCaja = `Selecciona tipo de caja:\n${opcionesCaja.join('\n')}\n\n0. Cancelar`;

    const selCaja = prompt(msgCaja);
    if (!selCaja || selCaja === '0') return;
    const cIdx = Number(selCaja) - 1;
    if (!Number.isInteger(cIdx) || cIdx < 0 || cIdx >= config.configuraciones.length) { mostrarNotificacion('❌ Selecciona una configuración de caja válida', 'error'); return; }
    const cfgCaja = config.configuraciones[cIdx];
    if (!configuracionTipoBolaValida(cfgCaja)) { mostrarNotificacion('❌ Configuración de caja inválida. Corrígela en el gestor de tipos de bola.', 'error'); return; }

    const cajasStr = prompt(`Número de cajas (máx ${cfgCaja.maxCajas}):`, '1');
    if (!cajasStr) return;
    const cajas = Number(cajasStr);
    if (!Number.isInteger(cajas) || cajas < 1 || cajas > cfgCaja.maxCajas) { mostrarNotificacion(`❌ Introduce entre 1 y ${cfgCaja.maxCajas} cajas`, 'error'); return; }

    const bolasStr = prompt(`Bolas por caja (${cfgCaja.opcionesBolas.join(', ')}):`, cfgCaja.opcionesBolas[0].toString());
    if (!bolasStr) return;
    const bolas = Number(bolasStr);
    if (!Number.isInteger(bolas) || !cfgCaja.opcionesBolas.includes(bolas)) { mostrarNotificacion('❌ Selecciona una opción de bolas válida', 'error'); return; }

    const datos = cargarDatos();
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fecha);

    orden.lineas.push({ tipoBola: tipo, peso: config.peso, tipoCaja: cfgCaja.tipoCaja, configuracionCaja: { ...cfgCaja, opcionesBolas: [...cfgCaja.opcionesBolas] }, cajas, bolasPorCaja: bolas, total: cajas * bolas });
    guardarDatos(datos);
    renderizarOrdenAmasado(fecha);
    mostrarNotificacion('✅ Línea añadida', 'success');
}

const actualizarLineaAmasadoDebounce = debounce(function(index, campo, valor) {
    const datos = cargarDatos();
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fecha);
    if (index >= orden.lineas.length) return;

    const l = orden.lineas[index];
    const v = parseInt(valor) || 0;

    if (campo === 'cajas') {
        const cc = obtenerConfiguracionCajaLinea(l);
        if (cc && v > cc.maxCajas) { mostrarNotificacion(`⚠️ Máx ${cc.maxCajas}`, 'warning'); return; }
        l.cajas = v;
    } else if (campo === 'bolasPorCaja') {
        const cc = obtenerConfiguracionCajaLinea(l);
        if (cc && !cc.opcionesBolas.includes(v)) { mostrarNotificacion(`⚠️ Opciones: ${cc.opcionesBolas.join(', ')}`, 'warning'); return; }
        l.bolasPorCaja = v;
    }
    l.total = (l.cajas || 0) * (l.bolasPorCaja || 0);
    guardarDatos(datos);
    renderizarOrdenAmasado(fecha);
}, 300);

function actualizarLineaAmasado(i, c, v) { actualizarLineaAmasadoDebounce(i, c, v); }

function eliminarLineaAmasado(index) {
    if (!confirm('⚠️ ¿Eliminar esta línea?')) return;
    const datos = cargarDatos();
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fecha);
    if (index >= orden.lineas.length) return;
    orden.lineas.splice(index, 1);
    guardarDatos(datos);
    renderizarOrdenAmasado(fecha);
}

function duplicarLineaAmasado(index) {
    const datos = cargarDatos();
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fecha);
    if (index >= orden.lineas.length) return;
    const copia = clonarProfundo(orden.lineas[index]);
    orden.lineas.splice(index + 1, 0, copia);
    guardarDatos(datos);
    renderizarOrdenAmasado(fecha);
}

function duplicarTodasLineasAmasado() {
    if (!confirm('⚠️ ¿Duplicar todas las líneas?')) return;
    const datos = cargarDatos();
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fecha);
    if (!orden.lineas || orden.lineas.length === 0) return;
    const originales = clonarProfundo(orden.lineas);
    originales.forEach(l => orden.lineas.push(l));
    guardarDatos(datos);
    renderizarOrdenAmasado(fecha);
}

// ============================================================
// 9. GUARDAR / APLICAR / DESAPLICAR / ELIMINAR
// ============================================================

function actualizarObservacionTipoBola(tipo, valor) {
    const datos = cargarDatos();
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fecha);
    if (!orden.observacionesTiposBola) orden.observacionesTiposBola = {};
    orden.observacionesTiposBola[tipo] = valor;
    persistirOrdenAmasado(datos, fecha, orden);
    document.querySelectorAll('.observacion-tipo-bola').forEach(input => {
        if (input.dataset.tipo === tipo) input.value = valor;
    });
    mostrarNotificacion('✅ Observación guardada', 'success');
}

function guardarOrdenAmasado() {
    try {
        const datos = cargarDatos();
        const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
        const orden = obtenerOrdenAmasado(datos, fecha);
        const clima = obtenerClimaGuardamar();
        orden.temperatura = clima.temperatura;
        orden.humedad = clima.humedad;

        const validacion = validarOrdenAmasado(orden);
        if (!validacion.valida) { mostrarNotificacion('❌ ' + validacion.errores.join('. '), 'error'); return; }

        const resumen = obtenerResumenOrdenAmasado(orden);
        orden.totalBolas = resumen.totalBolas;
        orden.pesoTotal = resumen.pesoTotal;

        persistirOrdenAmasado(datos, fecha, orden);
        mostrarNotificacion(`✅ Orden guardada`, 'success');
        renderizarOrdenAmasado(fecha);
    } catch (error) {
        mostrarNotificacion('❌ Error: ' + error.message, 'error');
    }
}

function aplicarOrdenAProduccionUI() {
    try {
        const datos = cargarDatos();
        const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
        const orden = obtenerOrdenAmasado(datos, fecha);

        const validacion = validarOrdenAmasado(orden);
        if (!validacion.valida) { mostrarNotificacion('❌ ' + validacion.errores.join('. '), 'error'); return; }
        if (orden.aplicadoAProduccion) { mostrarNotificacion('⚠️ Ya fue aplicada', 'warning'); return; }
        if (!confirm(`📥 ¿Aplicar esta orden al inventario del ${formatearFechaLarga(orden.fechaUso)}?`)) return;

        const fechaUso = orden.fechaUso;
        if (!datos.produccion[fechaUso]) datos.produccion[fechaUso] = { inventarioInicial: {}, horasTrabajadas: 0, pedidos: [] };

        const stockBolas = {};
        orden.lineas.forEach(l => {
            const tipo = l.tipoBola;
            if (!tipo) return;
            stockBolas[tipo] = (stockBolas[tipo] || 0) + (l.total || 0);
        });
        // Suma el stock real del último día con dato (evita duplicar con stockArrastrado)
        const arrastre = typeof aplicarArrastreStockReal === 'function'
            ? aplicarArrastreStockReal(datos, fechaUso, stockBolas)
            : { stock: stockBolas };
        datos.produccion[fechaUso].inventarioBolas = arrastre.stock;
        datos.produccion[fechaUso].stockArrastrado = true;
        datos.produccion[fechaUso].inventarioInicial = {};
        datos.produccion[fechaUso].inventarioDesdeAmasado = true;

        orden.aplicadoAProduccion = true;
        orden.aplicadoEn = new Date().toISOString();

        guardarDatos(datos);
        mostrarNotificacion(`✅ Orden aplicada`, 'success');
        renderizarOrdenAmasado(fecha);
    } catch (error) {
        mostrarNotificacion('❌ Error: ' + error.message, 'error');
    }
}

function desaplicarOrdenAmasado() {
    if (!confirm('⚠️ ¿Deshacer la aplicación a producción?')) return;
    const datos = cargarDatos();
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fecha);
    if (!orden.aplicadoAProduccion) return;

    const fechaUso = orden.fechaUso;
    if (datos.produccion?.[fechaUso]) {
        datos.produccion[fechaUso].inventarioInicial = {};
        datos.produccion[fechaUso].inventarioBolas = {};
        delete datos.produccion[fechaUso].inventarioDesdeAmasado;
        delete datos.produccion[fechaUso].stockArrastrado;
    }
    orden.aplicadoAProduccion = false;
    delete orden.aplicadoEn;
    guardarDatos(datos);
    mostrarNotificacion('✅ Aplicación deshecha', 'success');
    renderizarOrdenAmasado(fecha);
}

function eliminarOrdenAmasado() {
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const datos = cargarDatos();
    if (!confirm('⚠️ ¿Eliminar esta orden de amasado?')) return;
    delete datos.ordenesAmasado[fecha];
    guardarDatos(datos);
    mostrarNotificacion('✅ Orden eliminada', 'success');
    renderizarOrdenAmasado(fecha);
}

function verProduccionDesdeAmasado() {
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const datos = cargarDatos();
    const orden = obtenerOrdenAmasado(datos, fecha);
    if (!orden) return;
    cambiarVista('produccion');
    setTimeout(() => {
        const input = document.getElementById('fecha-produccion');
        if (input) { input.value = orden.fechaUso; renderizarProduccion(); }
    }, 100);
}

// ============================================================
// 10. EXPORTAR CSV
// ============================================================

function exportarOrdenAmasado() {
    const datos = cargarDatos();
    const fecha = document.getElementById('fecha-amasado')?.value || obtenerFechaActual();
    const orden = obtenerOrdenAmasado(datos, fecha);
    if (!orden.lineas || orden.lineas.length === 0) return;

    let csv = 'Orden de Amasado - Quality Pizzafresh\n';
    csv += `Fecha Amasado: ${fecha}\nFecha Uso: ${orden.fechaUso}\nTotal Bolas: ${orden.totalBolas || 0}\nPeso Total: ${orden.pesoTotal || 0} kg\n\n`;
    csv += 'Tipo Bola,Peso,Caja,Cajas,Bolas/Caja,Total Bolas\n';
    orden.lineas.forEach(linea => { csv += `${linea.tipoBola},${linea.peso},${linea.tipoCaja},${linea.cajas},${linea.bolasPorCaja},${linea.total}\n`; });

    try {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `orden_amasado_${fecha}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        mostrarNotificacion('📥 CSV exportado', 'success');
    } catch (error) { }
}

// ============================================================
// 11. HISTORIAL DE AMASADOS
// ============================================================

function abrirHistorialAmasados() {
    const datos = cargarDatos();
    const ordenes = datos.ordenesAmasado || {};
    const fechas = Object.keys(ordenes).sort().reverse();
    let filasHTML = '';

    if (fechas.length === 0) {
        filasHTML = `<tr><td colspan="5" class="text-center" style="padding: 20px; color: #999;">No hay amasados registrados.</td></tr>`;
    } else {
        fechas.forEach(fecha => {
            const orden = ordenes[fecha];
            const resumen = obtenerResumenOrdenAmasado(orden);
            const fechaUsoFormat = formatearFecha(orden.fechaUso || fecha);
            const fechaAmasFormat = formatearFecha(fecha);
            const hoy = obtenerFechaActual();
            const caducado = !orden.aplicadoAProduccion && orden.fechaUso < hoy;
            const estadoHTML = orden.aplicadoAProduccion ? `<span style="color: var(--success); font-weight: bold;">✅ Aplicado</span>` : `<span style="color: var(--warning); font-weight: bold;">⏳ Pendiente</span>`;

            filasHTML += `
                <tr style="${caducado ? 'background: #FFEBEE;' : ''}">
                    <td><strong>${fechaAmasFormat}</strong></td>
                    <td>${fechaUsoFormat}</td>
                    <td>${resumen.totalBolas} bolas<br><small>${resumen.pesoTotal} kg</small></td>
                    <td>${estadoHTML}</td>
                    <td>
                        <button class="btn btn-primary btn-sm" onclick="cerrarHistorialAmasados(); renderizarOrdenAmasado('${fecha}')">👁️</button>
                        <button class="btn btn-danger btn-sm" onclick="borrarAmasadoDesdeHistorial('${fecha}')">🗑️</button>
                    </td>
                </tr>
            `;
        });
    }

    const modalHTML = `
        <div id="modal-historial-amasados" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box;">
            <div style="background: white; padding: 25px; border-radius: 10px; max-width: 800px; width: 100%; max-height: 90vh; overflow-y: auto;">
                <div class="flex-between" style="margin-bottom: 15px;">
                    <h3 style="margin: 0;">📜 Historial de Amasados</h3>
                    <button class="btn btn-secondary btn-sm" onclick="cerrarHistorialAmasados()">✖ Cerrar</button>
                </div>
                <div class="tabla-container" style="margin: 0;">
                    <table><thead><tr><th>Amasado</th><th>Uso Previsto</th><th>Total Bolas</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>${filasHTML}</tbody></table>
                </div>
            </div>
        </div>
    `;
    const previo = document.getElementById('modal-historial-amasados');
    if (previo) previo.remove();
    const div = document.createElement('div');
    div.innerHTML = modalHTML;
    document.body.appendChild(div.firstElementChild);
}

function cerrarHistorialAmasados() {
    const modal = document.getElementById('modal-historial-amasados');
    if (modal) modal.remove();
}

function borrarAmasadoDesdeHistorial(fecha) {
    if (!confirm(`⚠️ ¿Eliminar el amasado del ${formatearFecha(fecha)}?`)) return;
    const datos = cargarDatos();
    if (datos.ordenesAmasado && datos.ordenesAmasado[fecha]) {
        delete datos.ordenesAmasado[fecha];
        guardarDatos(datos);
        cerrarHistorialAmasados();
        abrirHistorialAmasados();
        if (document.getElementById('fecha-amasado')?.value === fecha) renderizarOrdenAmasado();
        mostrarNotificacion('✅ Amasado eliminado', 'success');
    }
}

// ============================================================
// 12. ESTADÍSTICAS Y COMPARATIVAS
// ============================================================

function abrirHistoricoComparativas() {
    const datos = cargarDatos();
    const ordenes = datos.ordenesAmasado || {};
    const hoy = new Date();

    function obtenerFechaInicio(tipo) {
        const d = new Date(hoy);
        if (tipo === 'dia') return new Date(d.setHours(0,0,0,0));
        if (tipo === 'semana') {
            const dia = d.getDay() || 7;
            d.setDate(d.getDate() - dia + 1);
            return new Date(d.setHours(0,0,0,0));
        }
        if (tipo === 'mes') return new Date(d.getFullYear(), d.getMonth(), 1);
        if (tipo === 'año') return new Date(d.getFullYear(), 0, 1);
        return d;
    }

    function generarTablaEstadisticas(filtroActual) {
        const inicio = obtenerFechaInicio(filtroActual);
        const inicioStr = inicio.toISOString().split('T')[0];
        let totalBolas = 0, totalTorres = 0, totalPeso = 0;
        const porTipo = {};

        Object.keys(ordenes).forEach(fecha => {
            if (fecha >= inicioStr) {
                const orden = ordenes[fecha];
                const resumen = obtenerResumenOrdenAmasado(orden);
                totalBolas += resumen.totalBolas;
                totalTorres += resumen.totalTorres;
                totalPeso += resumen.pesoTotal;

                (orden.lineas || []).forEach(l => {
                    if (!porTipo[l.tipoBola]) porTipo[l.tipoBola] = { bolas: 0, torres: 0, peso: 0 };
                    porTipo[l.tipoBola].bolas += (l.total || 0);
                    porTipo[l.tipoBola].torres += 1;
                    porTipo[l.tipoBola].peso += ((l.total || 0) * l.peso / 1000);
                });
            }
        });

        let filasTipo = Object.keys(porTipo).map(tipo => `
            <tr><td><strong>${escaparHTML(tipo)}</strong></td><td style="color: var(--primary); font-weight: bold;">${porTipo[tipo].bolas} bolas</td><td>${porTipo[tipo].torres} torres</td><td>${redondear2(porTipo[tipo].peso)} kg masa</td></tr>
        `).join('');

        if (!filasTipo) filasTipo = '<tr><td colspan="4" class="text-center" style="padding: 20px; color: #999;">No hay datos en este periodo</td></tr>';

        return `
            <div class="resumen-grid" style="margin-bottom: 20px;">
                <div class="resumen-card"><div class="label">Total Bolas</div><div class="value primary">${totalBolas}</div></div>
                <div class="resumen-card"><div class="label">Total Torres</div><div class="value">${totalTorres}</div></div>
                <div class="resumen-card"><div class="label">Peso Masa</div><div class="value success">${redondear2(totalPeso)} kg</div></div>
            </div>
            <div class="tabla-container" style="margin: 0;">
                <table><thead><tr><th>Tipo de Bola</th><th>Bolas Producidas</th><th>Nº Torres</th><th>Peso Masa</th></tr></thead><tbody>${filasTipo}</tbody></table>
            </div>
        `;
    }

    // Los onclick del modal necesitan acceso global a esta función
    window.generarTablaEstadisticas = generarTablaEstadisticas;

    const modalHTML = `
        <div id="modal-comparativas" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.6); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box;">
            <div style="background: white; padding: 25px; border-radius: 10px; max-width: 800px; width: 100%; max-height: 90vh; overflow-y: auto;">
                <div class="flex-between" style="margin-bottom: 20px; border-bottom: 2px solid var(--primary); padding-bottom: 10px;">
                    <h2 style="margin: 0;">📊 Comparativas de Producción</h2>
                    <button class="btn btn-secondary btn-sm" onclick="document.getElementById('modal-comparativas').remove()">✖ Cerrar</button>
                </div>
                <div class="flex gap-10" style="margin-bottom: 20px;">
                    <button class="btn btn-primary btn-sm" onclick="document.getElementById('contenedor-stats').innerHTML = generarTablaEstadisticas('dia')">Hoy</button>
                    <button class="btn btn-secondary btn-sm" onclick="document.getElementById('contenedor-stats').innerHTML = generarTablaEstadisticas('semana')">Esta Semana</button>
                    <button class="btn btn-secondary btn-sm" onclick="document.getElementById('contenedor-stats').innerHTML = generarTablaEstadisticas('mes')">Este Mes</button>
                    <button class="btn btn-secondary btn-sm" onclick="document.getElementById('contenedor-stats').innerHTML = generarTablaEstadisticas('año')">Este Año</button>
                </div>
                <div id="contenedor-stats">${generarTablaEstadisticas('mes')}</div>
            </div>
        </div>
    `;
    const previo = document.getElementById('modal-comparativas');
    if (previo) previo.remove();
    const div = document.createElement('div');
    div.innerHTML = modalHTML;
    document.body.appendChild(div.firstElementChild);
}
