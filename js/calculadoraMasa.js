/**
 * ============================================================
 * MÓDULO: CALCULADORA DE MASA
 * ============================================================
 * Responsabilidades:
 *   - Calculadora dinámica de recetas de masa y biga
 *   - Harinas, ingredientes y biga editables
 *   - Cálculo en tiempo real
 *   - Guardar/cargar/duplicar/eliminar recetas
 *   - Sistema de pestañas (máx 6 recetas abiertas a la vez)
 *   - Impresión y exportación CSV
 * 
 * Dependencias: datos.js, utilidades.js
 * 
 * Estructura en localStorage:
 *   - datos.recetasMasa: {}          (diccionario por id)
 *   - datos.recetaActivaMasa: "id"   (pestaña activa)
 *   - datos.pestanasMasa: []         (array de ids abiertas, máx 6)
 * ============================================================
 */

// ============================================================
// 1. CONSTANTES Y ESTADO LOCAL
// ============================================================

const UNIDADES_VALIDAS = ['kg', 'L', 'g'];
const CLAVE_RECETA_ACTIVA = 'recetaActivaMasa';
const CLAVE_PESTANAS = 'pestanasMasa';
const MAX_PESTANAS = 6;

let recetaEnEdicion = null;

// ============================================================
// 2. RECETAS POR DEFECTO
// ============================================================

function bigaPorDefecto(estacion = 'verano') {
    const agua = estacion === 'invierno' ? 56 : 51;
    return [
        { id: 'b1', nombre: 'Harina', porcentaje: 100, unidad: 'kg' },
        { id: 'b2', nombre: 'Agua', porcentaje: agua, unidad: 'L' },
        { id: 'b3', nombre: 'Levadura', porcentaje: 0.06, unidad: 'g' }
    ];
}

function crearRecetaPorDefecto(nombre = 'Receta Estándar Verano') {
    return {
        id: 'receta-default-verano',
        nombre: nombre,
        descripcion: 'Masa base con biga — receta estándar',
        kilosHarina: 25,
        estacion: 'verano',
        harinas: [
            { id: 'h1', nombre: 'Harina de trigo', porcentaje: 100 },
            { id: 'h2', nombre: 'Harina 01', porcentaje: 0 },
            { id: 'h3', nombre: 'Harina 02', porcentaje: 0 }
        ],
        ingredientes: [
            { id: 'i1', nombre: 'Agua', porcentaje: 54, unidad: 'L' },
            { id: 'i2', nombre: 'Levadura', porcentaje: 0.15, unidad: 'g' },
            { id: 'i3', nombre: 'Biga', porcentaje: 25, unidad: 'kg' },
            { id: 'i4', nombre: 'Sal', porcentaje: 2, unidad: 'g' },
            { id: 'i5', nombre: 'Aceite', porcentaje: 1, unidad: 'g' },
            { id: 'i6', nombre: 'Girasol', porcentaje: 1, unidad: 'g' },
            { id: 'i7', nombre: 'Malta', porcentaje: 0.5, unidad: 'g' },
            { id: 'i8', nombre: 'Vinagre', porcentaje: 0.5, unidad: 'g' }
        ],
        biga: bigaPorDefecto('verano'),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
}

function crearRecetaInvierno() {
    const receta = crearRecetaPorDefecto('Receta Estándar Invierno');
    receta.id = 'receta-default-invierno';
    receta.estacion = 'invierno';
    receta.descripcion = 'Masa base con biga — receta de invierno';
    receta.biga = bigaPorDefecto('invierno');
    const agua = receta.ingredientes.find(i => i.nombre.toLowerCase() === 'agua');
    if (agua) agua.porcentaje = 56;
    return receta;
}

// ============================================================
// 2.1 MIGRACIÓN DE FORMATOS ANTIGUOS
// ============================================================

function migrarBigaSiNecesario(receta) {
    if (!receta.biga) {
        receta.biga = bigaPorDefecto(receta.estacion || 'verano');
        return receta;
    }

    if (!Array.isArray(receta.biga)) {
        const obj = receta.biga;
        receta.biga = [
            { id: 'b1', nombre: 'Harina', porcentaje: obj.harina ?? 100, unidad: 'kg' },
            { id: 'b2', nombre: 'Agua', porcentaje: obj.agua ?? 51, unidad: 'L' },
            { id: 'b3', nombre: 'Levadura', porcentaje: obj.levadura ?? 0.06, unidad: 'g' }
        ];
        return receta;
    }

    receta.biga = receta.biga.filter(b =>
        !b.nombre.toLowerCase().includes('panatura')
    );

    if (receta.biga.length === 0) {
        receta.biga = bigaPorDefecto(receta.estacion || 'verano');
    }

    return receta;
}

// ============================================================
// 3. PERSISTENCIA DE RECETAS
// ============================================================

function esRecetaDisponible(recetas, id) {
    if (typeof id !== 'string' || !id || !Object.prototype.hasOwnProperty.call(recetas, id)) return false;
    const receta = recetas[id];
    return receta !== null && typeof receta === 'object' && !Array.isArray(receta) &&
        receta.id === id && typeof receta.nombre === 'string' &&
        Array.isArray(receta.harinas) && receta.harinas.every(h => h && typeof h === 'object') &&
        Array.isArray(receta.ingredientes) && receta.ingredientes.every(i => i && typeof i.nombre === 'string') &&
        (!Array.isArray(receta.biga) || receta.biga.every(i => i && typeof i.nombre === 'string'));
}

function agregarRecetaPredeterminada(recetas, receta) {
    const idBase = receta.id;
    let numero = 2;
    while (Object.prototype.hasOwnProperty.call(recetas, receta.id)) {
        receta.id = `${idBase}-${numero++}`;
    }
    recetas[receta.id] = receta;
    return receta.id;
}

function obtenerRecetasMasa(datos) {
    if (!datos.recetasMasa || typeof datos.recetasMasa !== 'object' || Array.isArray(datos.recetasMasa)) {
        datos.recetasMasa = {};
    }
    if (!Object.keys(datos.recetasMasa).some(id => esRecetaDisponible(datos.recetasMasa, id))) {
        agregarRecetaPredeterminada(datos.recetasMasa, crearRecetaPorDefecto());
        agregarRecetaPredeterminada(datos.recetasMasa, crearRecetaInvierno());
        guardarDatos(datos);
    }
    return datos.recetasMasa;
}

/**
 * Obtiene la lista de pestañas abiertas.
 * Si no existe, inicializa con la receta activa (o la primera).
 */
function obtenerPestanasAbiertas(datos) {
    const recetas = obtenerRecetasMasa(datos);
    const originales = datos[CLAVE_PESTANAS];
    const pestanas = (Array.isArray(originales) ? originales : [datos[CLAVE_RECETA_ACTIVA]])
        .filter(id => esRecetaDisponible(recetas, id));

    if (pestanas.length === 0) {
        pestanas.push(Object.keys(recetas).find(id => esRecetaDisponible(recetas, id)));
    }
    if (!Array.isArray(originales) || originales.length !== pestanas.length ||
        originales.some((id, i) => id !== pestanas[i])) {
        datos[CLAVE_PESTANAS] = pestanas;
        guardarDatos(datos);
    }
    return datos[CLAVE_PESTANAS];
}

function obtenerRecetaActiva() {
    const datos = cargarDatos();
    const recetas = obtenerRecetasMasa(datos);
    const pestanas = obtenerPestanasAbiertas(datos);

    let idActiva = datos[CLAVE_RECETA_ACTIVA];
    if (!esRecetaDisponible(recetas, idActiva)) {
        idActiva = pestanas[0] || Object.keys(recetas).find(id => esRecetaDisponible(recetas, id));
        if (!idActiva) {
            idActiva = agregarRecetaPredeterminada(recetas, crearRecetaPorDefecto());
            datos[CLAVE_PESTANAS] = [idActiva];
        }
        datos[CLAVE_RECETA_ACTIVA] = idActiva;
        guardarDatos(datos);
    }

    let receta = JSON.parse(JSON.stringify(recetas[idActiva]));
    receta = migrarBigaSiNecesario(receta);

    return { datos, receta, idActiva };
}

function inicializarRecetasCalculadora() {
    try {
        const datos = cargarDatos();
        if (!datos.recetasMasa || typeof datos.recetasMasa !== 'object' || Array.isArray(datos.recetasMasa)) {
            datos.recetasMasa = {};
        }
        const recetas = datos.recetasMasa;
        const id = agregarRecetaPredeterminada(recetas, crearRecetaPorDefecto());
        agregarRecetaPredeterminada(recetas, crearRecetaInvierno());
        datos[CLAVE_RECETA_ACTIVA] = id;
        datos[CLAVE_PESTANAS] = [id];
        guardarDatos(datos);
        renderizarCalculadoraMasa();
    } catch (error) {
        console.error('❌ Error al inicializar recetas:', error);
        mostrarNotificacion('No se pudieron inicializar las recetas. Revisa el almacenamiento y vuelve a intentarlo.', 'error');
    }
}

function persistirRecetaActiva(datos, receta) {
    if (!datos.recetasMasa) datos.recetasMasa = {};
    receta.updatedAt = new Date().toISOString();
    datos.recetasMasa[receta.id] = receta;
    datos[CLAVE_RECETA_ACTIVA] = receta.id;
    // Asegurar que esté en la lista de pestañas
    if (!Array.isArray(datos[CLAVE_PESTANAS])) datos[CLAVE_PESTANAS] = [];
    if (!datos[CLAVE_PESTANAS].includes(receta.id)) {
        datos[CLAVE_PESTANAS].push(receta.id);
        if (datos[CLAVE_PESTANAS].length > MAX_PESTANAS) {
            datos[CLAVE_PESTANAS] = datos[CLAVE_PESTANAS].slice(-MAX_PESTANAS);
        }
    }
    guardarDatos(datos);
}

// ============================================================
// 4. CÁLCULO DE LA RECETA
// ============================================================

function calcularReceta(receta) {
    const kgHarina = parseFloat(receta.kilosHarina) || 0;

    const harinasCalculadas = receta.harinas.map(h => {
        const porcentaje = parseFloat(h.porcentaje) || 0;
        return {
            ...h,
            cantidad: redondear2(kgHarina * porcentaje / 100)
        };
    });

    const ingredientesCalculados = receta.ingredientes.map(i => {
        const porcentaje = parseFloat(i.porcentaje) || 0;
        const cantidadBase = kgHarina * porcentaje / 100;
        return { ...i, cantidad: convertirCantidad(cantidadBase, i.unidad) };
    });

    const ingBiga = ingredientesCalculados.find(i =>
        i.nombre.toLowerCase() === 'biga'
    );
    const kgBiga = ingBiga ? ingBiga.cantidad : 0;

    const ingHarinaBiga = receta.biga.find(i =>
        i.nombre.toLowerCase().includes('harina')
    );
    const porcentajeHarinaBiga = ingHarinaBiga ? (parseFloat(ingHarinaBiga.porcentaje) || 0) : 100;
    const kgHarinaBiga = redondear2(kgBiga * porcentajeHarinaBiga / 100);

    const bigaCalculada = receta.biga.map(i => {
        const porcentaje = parseFloat(i.porcentaje) || 0;
        const cantidadBase = kgHarinaBiga * porcentaje / 100;
        return { ...i, cantidad: convertirCantidad(cantidadBase, i.unidad) };
    });

    return {
        harinas: harinasCalculadas,
        ingredientes: ingredientesCalculados,
        biga: bigaCalculada,
        kgHarina,
        kgBiga,
        totalHarinas: redondear2(
            harinasCalculadas.reduce((sum, h) => sum + h.cantidad, 0)
        )
    };
}

function convertirCantidad(valorBase, unidad) {
    if (unidad === 'g') return Math.round(valorBase * 1000);
    return redondear2(valorBase);
}

function formatearCantidad(cantidad, unidad) {
    if (unidad === 'g') return `${cantidad} g`;
    if (unidad === 'kg') return `${cantidad.toFixed(2)} kg`;
    if (unidad === 'L') return `${cantidad.toFixed(2)} L`;
    return `${cantidad} ${unidad}`;
}

// ============================================================
// 5. RENDERIZADO DE LA VISTA
// ============================================================

function renderizarCalculadoraMasa() {
    const container = document.getElementById('vista-container');
    container.innerHTML = '<div class="loading">Cargando calculadora...</div>';

    setTimeout(() => {
        try {
            let datos, receta, idActiva;
            try {
                ({ datos, receta, idActiva } = obtenerRecetaActiva());
            } catch (error) {
                console.error('❌ Error al obtener la receta activa:', error);
                container.innerHTML = `
                    <div class="vista active">
                        <div class="vista-error">
                            <h3>No se pudo cargar la receta activa</h3>
                            <p>Puedes inicializar recetas predeterminadas sin borrar las recetas existentes.</p>
                            <button class="btn btn-primary" onclick="inicializarRecetasCalculadora()">Inicializar recetas</button>
                        </div>
                    </div>
                `;
                return;
            }
            recetaEnEdicion = receta;

            const calculo = calcularReceta(receta);
            const recetas = obtenerRecetasMasa(datos);
            const pestanas = obtenerPestanasAbiertas(datos);

            const sumaPorcentajesHarinas = receta.harinas.reduce(
                (s, h) => s + (parseFloat(h.porcentaje) || 0), 0
            );
            const sumaCorrecta = Math.abs(sumaPorcentajesHarinas - 100) < 0.01;

            // --- Barra de pestañas ---
            let pestanasHTML = '';
            pestanas.forEach(id => {
                const r = recetas[id];
                if (!r) return;
                const activa = id === idActiva;
                pestanasHTML += `
                    <div style="display: inline-flex; align-items: center; gap: 4px;
                                padding: 6px 10px; border-radius: 6px 6px 0 0;
                                background: ${activa ? 'var(--primary)' : '#e0e0e0'};
                                color: ${activa ? 'white' : '#555'};
                                font-weight: ${activa ? 'bold' : 'normal'};
                                cursor: pointer; font-size: 0.85rem;
                                white-space: nowrap; max-width: 220px;
                                border: 1px solid ${activa ? 'var(--primary)' : '#ccc'};
                                border-bottom: none;"
                         onclick="cambiarPestanaMasa('${id}')"
                         title="${escaparHTML(r.nombre)}">
                        <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                            ${escaparHTML(r.nombre)}
                        </span>
                        ${pestanas.length > 1 ? `
                            <span style="cursor: pointer; opacity: 0.7; padding: 0 2px;"
                                  onclick="event.stopPropagation(); cerrarPestanaMasa('${id}')"
                                  title="Cerrar esta pestaña">✖</span>
                        ` : ''}
                    </div>
                `;
            });

            // Botón añadir pestaña (nueva o cargar existente)
            pestanasHTML += `
                <button class="btn btn-secondary btn-sm"
                        onclick="abrirMenuAnadirPestana()"
                        style="border-radius: 0 6px 6px 0; padding: 6px 12px; font-size: 0.85rem;"
                        title="Añadir pestaña">➕</button>
            `;

            let html = `
                <div class="vista active">

                    <!-- BARRA DE PESTAÑAS -->
                    <div style="display: flex; align-items: flex-end; gap: 2px; margin-bottom: 0; flex-wrap: wrap;
                                border-bottom: 2px solid var(--primary); padding-bottom: 0; min-height: 38px;">
                        ${pestanasHTML}
                        <span style="flex: 1;"></span>
                        <span style="font-size: 0.75rem; color: #999; padding: 6px 10px;">
                            ${pestanas.length} / ${MAX_PESTANAS} pestañas
                        </span>
                    </div>

                    <div class="vista-header" style="margin-top: 15px;">
                        <div>
                            <h2>🧮 Calculadora de Masa</h2>
                            <span class="subtitle">Receta dinámica de masa y biga</span>
                        </div>
                        <div class="flex gap-10">
                            <button class="btn btn-primary btn-sm" onclick="duplicarRecetaActual()" title="Duplicar receta actual como nueva pestaña">📋 Duplicar</button>
                            <button class="btn btn-secondary btn-sm" onclick="abrirModalRecetas()">📂 Recetas</button>
                            <button class="btn btn-primary btn-sm" onclick="guardarRecetaActual()">💾 Guardar</button>
                            <button class="btn btn-secondary btn-sm" onclick="imprimirReceta()">🖨️ Imprimir</button>
                            <button class="btn btn-secondary btn-sm" onclick="exportarRecetaCSV()">📥 CSV</button>
                            <button class="btn btn-secondary btn-sm" onclick="cambiarVista('amasado')">◀ Volver</button>
                        </div>
                    </div>

                    <!-- CABECERA DE LA RECETA -->
                    <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 20px;">
                        <div class="form-row">
                            <div class="form-group" style="grid-column: span 2;">
                                <label>📝 Nombre de la receta</label>
                                <input type="text" id="receta-nombre" value="${escaparHTML(receta.nombre)}"
                                       onchange="actualizarNombreReceta(this.value)">
                            </div>
                            <div class="form-group">
                                <label>🌾 Kilos de harina</label>
                                <input type="number" id="receta-kilos" min="0.1" step="0.1"
                                       value="${receta.kilosHarina}"
                                       onchange="actualizarKilosHarina(this.value)">
                            </div>
                            <div class="form-group">
                                <label>☀️ Estación</label>
                                <select id="receta-estacion" onchange="actualizarEstacion(this.value)">
                                    <option value="verano" ${receta.estacion === 'verano' ? 'selected' : ''}>☀️ Verano (54%)</option>
                                    <option value="invierno" ${receta.estacion === 'invierno' ? 'selected' : ''}>❄️ Invierno (56%)</option>
                                    <option value="personalizado" ${receta.estacion === 'personalizado' ? 'selected' : ''}>⚙️ Personalizado</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    <!-- DOS COLUMNAS: HARINAS + INGREDIENTES -->
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">

                        <!-- HARINAS -->
                        <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                            <div class="flex-between mb-10">
                                <h3>🌾 Harinas</h3>
                                <button class="btn btn-primary btn-sm" onclick="añadirHarina()">➕ Añadir</button>
                            </div>
                            <table style="width: 100%;">
                                <thead>
                                    <tr>
                                        <th style="text-align: left;">Nombre</th>
                                        <th>%</th>
                                        <th>Cantidad</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${calculo.harinas.map((h, idx) => `
                                        <tr>
                                            <td>
                                                <input type="text" value="${escaparHTML(h.nombre)}"
                                                       style="width: 100%; padding: 4px 6px; border: 1px solid #ddd; border-radius: 4px;"
                                                       onchange="actualizarHarina(${idx}, 'nombre', this.value)">
                                            </td>
                                            <td>
                                                <input type="number" min="0" max="100" step="0.1"
                                                       value="${h.porcentaje}"
                                                       style="width: 60px; text-align: center; padding: 4px; border: 1px solid #ddd; border-radius: 4px;"
                                                       onchange="actualizarHarina(${idx}, 'porcentaje', this.value)">
                                            </td>
                                            <td style="text-align: right; font-weight: bold; color: var(--primary);">
                                                ${h.cantidad.toFixed(2)} kg
                                            </td>
                                            <td>
                                                <button class="btn btn-danger btn-sm"
                                                        onclick="eliminarHarina(${idx})"
                                                        ${receta.harinas.length <= 1 ? 'disabled' : ''}
                                                        title="${receta.harinas.length <= 1 ? 'Debe haber al menos 1' : 'Eliminar'}">🗑️</button>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                                <tfoot>
                                    <tr style="background: #f5f5f5; font-weight: bold;">
                                        <td colspan="2" style="padding: 8px;">TOTAL: ${sumaPorcentajesHarinas.toFixed(2)}%</td>
                                        <td style="text-align: right; padding: 8px; color: var(--primary);">
                                            ${calculo.totalHarinas.toFixed(2)} kg
                                        </td>
                                        <td></td>
                                    </tr>
                                </tfoot>
                            </table>
                            ${!sumaCorrecta ? `
                                <div style="margin-top: 10px; padding: 10px; background: #FFF3E0; border-left: 4px solid var(--warning); border-radius: 4px; font-size: 0.85rem;">
                                    ⚠️ La suma de porcentajes de harinas debe ser 100%. Ahora: ${sumaPorcentajesHarinas.toFixed(2)}%
                                </div>
                            ` : ''}
                        </div>

                        <!-- INGREDIENTES -->
                        <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                            <div class="flex-between mb-10">
                                <h3>🥣 Ingredientes</h3>
                                <button class="btn btn-primary btn-sm" onclick="añadirIngrediente()">➕ Añadir</button>
                            </div>
                            <table style="width: 100%;">
                                <thead>
                                    <tr>
                                        <th style="text-align: left;">Nombre</th>
                                        <th>%</th>
                                        <th>U.</th>
                                        <th>Cantidad</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${calculo.ingredientes.map((i, idx) => `
                                        <tr>
                                            <td>
                                                <input type="text" value="${escaparHTML(i.nombre)}"
                                                       style="width: 100%; padding: 4px 6px; border: 1px solid #ddd; border-radius: 4px;"
                                                       onchange="actualizarIngrediente(${idx}, 'nombre', this.value)">
                                            </td>
                                            <td>
                                                <input type="number" min="0" step="0.01"
                                                       value="${i.porcentaje}"
                                                       style="width: 60px; text-align: center; padding: 4px; border: 1px solid #ddd; border-radius: 4px;"
                                                       onchange="actualizarIngrediente(${idx}, 'porcentaje', this.value)">
                                            </td>
                                            <td>
                                                <select onchange="actualizarIngrediente(${idx}, 'unidad', this.value)"
                                                        style="padding: 4px; border: 1px solid #ddd; border-radius: 4px;">
                                                    ${UNIDADES_VALIDAS.map(u => `
                                                        <option value="${u}" ${i.unidad === u ? 'selected' : ''}>${u}</option>
                                                    `).join('')}
                                                </select>
                                            </td>
                                            <td style="text-align: right; font-weight: bold; color: var(--primary); white-space: nowrap;">
                                                ${formatearCantidad(i.cantidad, i.unidad)}
                                            </td>
                                            <td>
                                                <button class="btn btn-danger btn-sm"
                                                        onclick="eliminarIngrediente(${idx})">🗑️</button>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <!-- BIGA EDITABLE -->
                    <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 20px;">
                        <div class="flex-between mb-10">
                            <h3>🫓 Biga (calculada sobre ${calculo.kgBiga.toFixed(2)} kg de biga)</h3>
                            <button class="btn btn-primary btn-sm" onclick="añadirIngredienteBiga()">➕ Añadir</button>
                        </div>
                        <table style="width: 100%;">
                            <thead>
                                <tr>
                                    <th style="text-align: left;">Nombre</th>
                                    <th>%</th>
                                    <th>U.</th>
                                    <th style="text-align: right;">Cantidad</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                ${calculo.biga.map((b, idx) => `
                                    <tr>
                                        <td>
                                            <input type="text" value="${escaparHTML(b.nombre)}"
                                                   style="width: 100%; padding: 4px 6px; border: 1px solid #ddd; border-radius: 4px;"
                                                   onchange="actualizarBiga(${idx}, 'nombre', this.value)">
                                        </td>
                                        <td>
                                            <input type="number" min="0" step="0.01"
                                                   value="${b.porcentaje}"
                                                   style="width: 70px; text-align: center; padding: 4px; border: 1px solid #ddd; border-radius: 4px;"
                                                   onchange="actualizarBiga(${idx}, 'porcentaje', this.value)">
                                        </td>
                                        <td>
                                            <select onchange="actualizarBiga(${idx}, 'unidad', this.value)"
                                                    style="padding: 4px; border: 1px solid #ddd; border-radius: 4px;">
                                                ${UNIDADES_VALIDAS.map(u => `
                                                    <option value="${u}" ${b.unidad === u ? 'selected' : ''}>${u}</option>
                                                `).join('')}
                                            </select>
                                        </td>
                                        <td style="text-align: right; font-weight: bold; color: var(--primary); white-space: nowrap;">
                                            ${formatearCantidad(b.cantidad, b.unidad)}
                                        </td>
                                        <td>
                                            <button class="btn btn-danger btn-sm"
                                                    onclick="eliminarBiga(${idx})"
                                                    ${receta.biga.length <= 1 ? 'disabled' : ''}
                                                    title="${receta.biga.length <= 1 ? 'Debe haber al menos 1' : 'Eliminar'}">🗑️</button>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                        <div style="margin-top: 10px; font-size: 0.8rem; color: #999;">
                            💡 Los porcentajes de la biga se calculan sobre la harina de la biga.
                            El ingrediente "Harina" marca la base (normalmente 100%).
                        </div>
                    </div>

                </div>
            `;

            container.innerHTML = html;
        } catch (error) {
            console.error('❌ Error al renderizar calculadora:', error);
            container.innerHTML = `
                <div class="vista active">
                    <div class="vista-error">
                        <h3>❌ Error al cargar la calculadora</h3>
                        <p>${escaparHTML(error.message)}</p>
                        <button class="btn btn-primary" onclick="renderizarCalculadoraMasa()">🔄 Reintentar</button>
                        <button class="btn btn-secondary" onclick="inicializarRecetasCalculadora()">Inicializar recetas</button>
                    </div>
                </div>
            `;
        }
    }, 50);
}

// ============================================================
// 5.1 GESTIÓN DE PESTAÑAS
// ============================================================

/**
 * Cambia a la pestaña indicada.
 */
function cambiarPestanaMasa(idReceta) {
    const datos = cargarDatos();
    const recetas = obtenerRecetasMasa(datos);
    if (!esRecetaDisponible(recetas, idReceta)) {
        mostrarNotificacion('⚠️ Receta no encontrada', 'warning');
        return;
    }
    datos[CLAVE_RECETA_ACTIVA] = idReceta;
    guardarDatos(datos);
    renderizarCalculadoraMasa();
}

/**
 * Cierra la pestaña indicada (no borra la receta).
 */
function cerrarPestanaMasa(idReceta) {
    const datos = cargarDatos();
    const pestanas = obtenerPestanasAbiertas(datos);

    if (pestanas.length <= 1) {
        mostrarNotificacion('⚠️ Debe quedar al menos 1 pestaña abierta', 'warning');
        return;
    }

    const idx = pestanas.indexOf(idReceta);
    if (idx === -1) return;

    pestanas.splice(idx, 1);

    // Si cerramos la activa, activar la primera disponible
    if (datos[CLAVE_RECETA_ACTIVA] === idReceta) {
        datos[CLAVE_RECETA_ACTIVA] = pestanas[0];
    }

    guardarDatos(datos);
    renderizarCalculadoraMasa();
    mostrarNotificacion('✅ Pestaña cerrada', 'info');
}

/**
 * Abre un menú (prompt) para añadir una pestaña:
 * opción 1: nueva receta en blanco
 * opción 2: cargar receta existente que no esté abierta
 */
function abrirMenuAnadirPestana() {
    const datos = cargarDatos();
    const recetas = obtenerRecetasMasa(datos);
    const pestanas = obtenerPestanasAbiertas(datos);

    if (pestanas.length >= MAX_PESTANAS) {
        mostrarNotificacion(`⚠️ Máximo ${MAX_PESTANAS} pestañas abiertas`, 'warning');
        return;
    }

    // Recetas no abiertas en pestaña
    const idsCerradas = Object.keys(recetas).filter(id =>
        esRecetaDisponible(recetas, id) && !pestanas.includes(id)
    );

    let msg = '➕ Añadir pestaña:\n\n';
    msg += '1. ✨ Crear receta NUEVA (duplicando la actual)\n';
    if (idsCerradas.length > 0) {
        msg += '\nO cargar una receta existente:\n';
        idsCerradas.forEach((id, i) => {
            msg += `${i + 2}. 📂 ${recetas[id].nombre}\n`;
        });
    }
    msg += '\n0. Cancelar';

    const sel = prompt(msg);
    if (!sel || sel === '0') return;
    const idx = parseInt(sel);

    if (idx === 1) {
        // Crear receta nueva duplicando la actual
        duplicarRecetaActual();
    } else if (idx >= 2 && idx - 2 < idsCerradas.length) {
        // Cargar receta existente
        const idCargar = idsCerradas[idx - 2];
        pestanas.push(idCargar);
        datos[CLAVE_RECETA_ACTIVA] = idCargar;
        guardarDatos(datos);
        renderizarCalculadoraMasa();
        mostrarNotificacion(`✅ Pestaña "${recetas[idCargar].nombre}" abierta`, 'success');
    }
}

// ============================================================
// 6. ACTUALIZACIONES DE LA RECETA
// ============================================================

function actualizarNombreReceta(valor) {
    recetaEnEdicion.nombre = valor.trim() || 'Receta sin nombre';
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    // Actualizar el nombre también en la pestaña → re-render
    renderizarCalculadoraMasa();
}

function actualizarKilosHarina(valor) {
    recetaEnEdicion.kilosHarina = parseFloat(valor) || 0;
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

function actualizarEstacion(valor) {
    recetaEnEdicion.estacion = valor;
    const aguaIng = recetaEnEdicion.ingredientes.find(
        i => i.nombre.toLowerCase() === 'agua'
    );
    if (valor === 'verano') {
        if (aguaIng) aguaIng.porcentaje = 54;
        const aguaBiga = recetaEnEdicion.biga.find(b => b.nombre.toLowerCase() === 'agua');
        if (aguaBiga) aguaBiga.porcentaje = 51;
    } else if (valor === 'invierno') {
        if (aguaIng) aguaIng.porcentaje = 56;
        const aguaBiga = recetaEnEdicion.biga.find(b => b.nombre.toLowerCase() === 'agua');
        if (aguaBiga) aguaBiga.porcentaje = 56;
    }
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

function actualizarHarina(idx, campo, valor) {
    if (!recetaEnEdicion.harinas[idx]) return;
    if (campo === 'porcentaje') {
        recetaEnEdicion.harinas[idx].porcentaje = parseFloat(valor) || 0;
    } else {
        recetaEnEdicion.harinas[idx].nombre = valor;
    }
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

function actualizarIngrediente(idx, campo, valor) {
    if (!recetaEnEdicion.ingredientes[idx]) return;
    if (campo === 'porcentaje') {
        recetaEnEdicion.ingredientes[idx].porcentaje = parseFloat(valor) || 0;
    } else if (campo === 'unidad') {
        recetaEnEdicion.ingredientes[idx].unidad = valor;
    } else {
        recetaEnEdicion.ingredientes[idx].nombre = valor;
    }
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

function actualizarBiga(idx, campo, valor) {
    if (!recetaEnEdicion.biga[idx]) return;
    if (campo === 'porcentaje') {
        recetaEnEdicion.biga[idx].porcentaje = parseFloat(valor) || 0;
    } else if (campo === 'unidad') {
        recetaEnEdicion.biga[idx].unidad = valor;
    } else {
        recetaEnEdicion.biga[idx].nombre = valor;
    }
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

function añadirHarina() {
    recetaEnEdicion.harinas.push({
        id: 'h' + Date.now(),
        nombre: 'Nueva harina',
        porcentaje: 0
    });
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

function eliminarHarina(idx) {
    if (recetaEnEdicion.harinas.length <= 1) {
        mostrarNotificacion('⚠️ Debe haber al menos 1 harina', 'warning');
        return;
    }
    if (!confirm(`¿Eliminar la harina "${recetaEnEdicion.harinas[idx].nombre}"?`)) return;
    recetaEnEdicion.harinas.splice(idx, 1);
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

function añadirIngrediente() {
    recetaEnEdicion.ingredientes.push({
        id: 'i' + Date.now(),
        nombre: 'Nuevo ingrediente',
        porcentaje: 0,
        unidad: 'g'
    });
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

function eliminarIngrediente(idx) {
    if (!confirm(`¿Eliminar "${recetaEnEdicion.ingredientes[idx].nombre}"?`)) return;
    recetaEnEdicion.ingredientes.splice(idx, 1);
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

function añadirIngredienteBiga() {
    recetaEnEdicion.biga.push({
        id: 'b' + Date.now(),
        nombre: 'Nuevo ingrediente',
        porcentaje: 0,
        unidad: 'g'
    });
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

function eliminarBiga(idx) {
    if (recetaEnEdicion.biga.length <= 1) {
        mostrarNotificacion('⚠️ Debe haber al menos 1 ingrediente en la biga', 'warning');
        return;
    }
    if (!confirm(`¿Eliminar "${recetaEnEdicion.biga[idx].nombre}" de la biga?`)) return;
    recetaEnEdicion.biga.splice(idx, 1);
    persistirRecetaActiva(cargarDatos(), recetaEnEdicion);
    renderizarCalculadoraMasa();
}

// ============================================================
// 7. GESTIÓN DE RECETAS
// ============================================================

function guardarRecetaActual() {
    const datos = cargarDatos();
    const nombre = recetaEnEdicion.nombre.trim();
    if (!nombre) {
        mostrarNotificacion('⚠️ Pon un nombre a la receta', 'warning');
        return;
    }
    persistirRecetaActiva(datos, recetaEnEdicion);
    mostrarNotificacion(`✅ Receta "${nombre}" guardada`, 'success');
}

/**
 * Abre modal de recetas: cargar / duplicar / eliminar.
 */
function abrirModalRecetas() {
    const datos = cargarDatos();
    const recetas = obtenerRecetasMasa(datos);
    const ids = Object.keys(recetas).filter(id => esRecetaDisponible(recetas, id));
    const pestanas = obtenerPestanasAbiertas(datos);

    let msg = '📂 Gestión de recetas:\n\n';
    msg += '— CARGAR EN PESTAÑA —\n';
    ids.forEach((id, i) => {
        const r = recetas[id];
        const abierta = pestanas.includes(id) ? ' 📑' : '';
        const activa = id === datos[CLAVE_RECETA_ACTIVA] ? ' ✅' : '';
        msg += `${i + 1}. ${r.nombre} (${r.kilosHarina} kg)${abierta}${activa}\n`;
    });
    msg += `\n${ids.length + 1}. 📋 Duplicar receta actual (nueva pestaña)\n`;
    msg += `${ids.length + 2}. 🗑️ Eliminar una receta\n`;
    msg += `\n0. Cancelar`;
    msg += `\n\n(📑 = ya abierta en pestaña)`;

    const sel = prompt(msg);
    if (!sel || sel === '0') return;
    const idx = parseInt(sel) - 1;

    if (idx >= 0 && idx < ids.length) {
        const idSeleccionada = ids[idx];
        // Si ya está abierta, solo activarla
        if (pestanas.includes(idSeleccionada)) {
            cambiarPestanaMasa(idSeleccionada);
        } else {
            // Abrir nueva pestaña (si hay espacio)
            if (pestanas.length >= MAX_PESTANAS) {
                mostrarNotificacion(`⚠️ Máximo ${MAX_PESTANAS} pestañas. Cierra alguna.`, 'warning');
                return;
            }
            let recetaCargada = JSON.parse(JSON.stringify(recetas[idSeleccionada]));
            recetaCargada = migrarBigaSiNecesario(recetaCargada);
            recetaEnEdicion = recetaCargada;
            persistirRecetaActiva(datos, recetaEnEdicion);
            renderizarCalculadoraMasa();
            mostrarNotificacion(`✅ Receta "${recetaEnEdicion.nombre}" abierta`, 'success');
        }
    } else if (idx === ids.length) {
        duplicarRecetaActual();
    } else if (idx === ids.length + 1) {
        eliminarRecetaPorPrompt(ids, recetas);
    }
}

/**
 * Duplica la receta actual creando una nueva pestaña.
 */
function duplicarRecetaActual() {
    const datos = cargarDatos();
    const pestanas = obtenerPestanasAbiertas(datos);

    if (pestanas.length >= MAX_PESTANAS) {
        mostrarNotificacion(`⚠️ Máximo ${MAX_PESTANAS} pestañas. Cierra alguna primero.`, 'warning');
        return;
    }

    // Nombre automático
    const nombreBase = recetaEnEdicion.nombre.replace(/\s*\(copia( \d+)?\)$/, '');
    const recetas = obtenerRecetasMasa(datos);
    const nombresExistentes = Object.keys(recetas)
        .filter(id => esRecetaDisponible(recetas, id))
        .map(id => recetas[id].nombre);
    
    let nuevoNombre = `${nombreBase} (copia)`;
    let contador = 2;
    while (nombresExistentes.includes(nuevoNombre)) {
        nuevoNombre = `${nombreBase} (copia ${contador})`;
        contador++;
    }

    const nueva = JSON.parse(JSON.stringify(recetaEnEdicion));
    nueva.id = 'receta-' + Date.now();
    nueva.nombre = nuevoNombre;
    nueva.createdAt = new Date().toISOString();
    nueva.updatedAt = new Date().toISOString();

    // Guardar en recetas
    datos.recetasMasa[nueva.id] = nueva;

    // Añadir pestaña y activarla
    if (!Array.isArray(datos[CLAVE_PESTANAS])) datos[CLAVE_PESTANAS] = [];
    datos[CLAVE_PESTANAS].push(nueva.id);
    datos[CLAVE_RECETA_ACTIVA] = nueva.id;

    guardarDatos(datos);

    recetaEnEdicion = nueva;
    renderizarCalculadoraMasa();
    mostrarNotificacion(`✅ Receta duplicada: "${nuevoNombre}"`, 'success');
}

function eliminarRecetaPorPrompt(ids, recetas) {
    let msg = '¿Qué receta quieres eliminar?\n\n';
    ids.forEach((id, i) => {
        msg += `${i + 1}. ${recetas[id].nombre}\n`;
    });
    msg += '\n0. Cancelar';

    const sel = prompt(msg);
    if (!sel || sel === '0') return;
    const idx = parseInt(sel) - 1;
    if (isNaN(idx) || idx < 0 || idx >= ids.length) return;

    const idEliminar = ids[idx];
    if (ids.length <= 1) {
        mostrarNotificacion('⚠️ Debe quedar al menos 1 receta', 'warning');
        return;
    }
    if (!confirm(`¿Eliminar la receta "${recetas[idEliminar].nombre}"?\n\nEsta acción no se puede deshacer.`)) return;

    const datos = cargarDatos();
    delete datos.recetasMasa[idEliminar];

    // Quitar de pestañas
    if (Array.isArray(datos[CLAVE_PESTANAS])) {
        datos[CLAVE_PESTANAS] = datos[CLAVE_PESTANAS].filter(id => id !== idEliminar);
    }

    // Si era la activa, cambiar
    if (datos[CLAVE_RECETA_ACTIVA] === idEliminar) {
        const restantes = Object.keys(datos.recetasMasa);
        datos[CLAVE_RECETA_ACTIVA] = restantes[0];
        if (Array.isArray(datos[CLAVE_PESTANAS]) && !datos[CLAVE_PESTANAS].includes(restantes[0])) {
            datos[CLAVE_PESTANAS].unshift(restantes[0]);
        }
    }

    guardarDatos(datos);

    const { receta } = obtenerRecetaActiva();
    recetaEnEdicion = receta;
    renderizarCalculadoraMasa();
    mostrarNotificacion('✅ Receta eliminada', 'success');
}

// ============================================================
// 8. IMPRIMIR Y EXPORTAR CSV
// ============================================================

function imprimirReceta() {
    const receta = recetaEnEdicion;
    const calculo = calcularReceta(receta);

    let html = `
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>${escaparHTML(receta.nombre)}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; max-width: 800px; margin: 0 auto; }
                h1 { color: #F7941E; border-bottom: 2px solid #F7941E; padding-bottom: 10px; }
                h2 { color: #2D2D2D; margin-top: 25px; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid #ddd; }
                th { background: #2D2D2D; color: white; }
                .cantidad { text-align: right; font-weight: bold; color: #F7941E; }
                .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 0.9rem; color: #666; }
                .firma { margin-top: 40px; display: flex; justify-content: space-between; }
                .firma div { width: 45%; border-top: 1px solid #333; padding-top: 5px; }
            </style>
        </head>
        <body>
            <h1>🧮 ${escaparHTML(receta.nombre)}</h1>
            <p><strong>Kilos de harina:</strong> ${receta.kilosHarina} kg · <strong>Estación:</strong> ${receta.estacion}</p>

            <h2>🌾 Harinas</h2>
            <table>
                <thead><tr><th>Harina</th><th>%</th><th class="cantidad">Cantidad</th></tr></thead>
                <tbody>
                    ${calculo.harinas.map(h => `
                        <tr><td>${escaparHTML(h.nombre)}</td><td>${h.porcentaje}%</td><td class="cantidad">${h.cantidad.toFixed(2)} kg</td></tr>
                    `).join('')}
                    <tr style="background:#f5f5f5; font-weight:bold;">
                        <td colspan="2">TOTAL</td>
                        <td class="cantidad">${calculo.totalHarinas.toFixed(2)} kg</td>
                    </tr>
                </tbody>
            </table>

            <h2>🥣 Ingredientes</h2>
            <table>
                <thead><tr><th>Ingrediente</th><th>%</th><th class="cantidad">Cantidad</th></tr></thead>
                <tbody>
                    ${calculo.ingredientes.map(i => `
                        <tr><td>${escaparHTML(i.nombre)}</td><td>${i.porcentaje}%</td><td class="cantidad">${formatearCantidad(i.cantidad, i.unidad)}</td></tr>
                    `).join('')}
                </tbody>
            </table>

            <h2>🫓 Biga</h2>
            <table>
                <thead><tr><th>Ingrediente</th><th>%</th><th class="cantidad">Cantidad</th></tr></thead>
                <tbody>
                    ${calculo.biga.map(b => `
                        <tr><td>${escaparHTML(b.nombre)}</td><td>${b.porcentaje}%</td><td class="cantidad">${formatearCantidad(b.cantidad, b.unidad)}</td></tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="footer">
                <p>Impreso el ${new Date().toLocaleString('es-ES')} · Quality Pizzafresh</p>
                <div class="firma">
                    <div>Operario</div>
                    <div>Fecha y hora</div>
                </div>
            </div>
        </body>
        </html>
    `;

    const ventana = window.open('', '_blank');
    ventana.document.write(html);
    ventana.document.close();
    setTimeout(() => ventana.print(), 500);
}

function exportarRecetaCSV() {
    const receta = recetaEnEdicion;
    const calculo = calcularReceta(receta);

    let csv = `Receta: ${receta.nombre}\n`;
    csv += `Kilos de harina: ${receta.kilosHarina}\n`;
    csv += `Estación: ${receta.estacion}\n\n`;

    csv += 'HARINAS\n';
    csv += 'Nombre,Porcentaje,Cantidad (kg)\n';
    calculo.harinas.forEach(h => {
        csv += `${h.nombre},${h.porcentaje}%,${h.cantidad.toFixed(2)}\n`;
    });
    csv += `TOTAL,,${calculo.totalHarinas.toFixed(2)}\n\n`;

    csv += 'INGREDIENTES\n';
    csv += 'Nombre,Porcentaje,Cantidad,Unidad\n';
    calculo.ingredientes.forEach(i => {
        csv += `${i.nombre},${i.porcentaje}%,${i.cantidad},${i.unidad}\n`;
    });
    csv += '\n';

    csv += 'BIGA\n';
    csv += 'Ingrediente,Porcentaje,Cantidad,Unidad\n';
    calculo.biga.forEach(b => {
        csv += `${b.nombre},${b.porcentaje}%,${b.cantidad},${b.unidad}\n`;
    });

    try {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `receta_${receta.nombre.replace(/\s+/g, '_')}_${obtenerFechaActual()}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        mostrarNotificacion('📥 CSV exportado', 'success');
    } catch (error) {
        console.error('Error al exportar:', error);
        mostrarNotificacion('❌ Error al exportar CSV', 'error');
    }
}
