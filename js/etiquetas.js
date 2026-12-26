/**
 * ============================================================
 * MÓDULO: ETIQUETAS (v11 - Supabase Blindado)
 * ============================================================
 */

const CLAVE_HISTORIAL_ETIQUETAS = 'historialEtiquetas';
const MAX_HISTORIAL_ETIQUETAS = 50;
// La clave se conserva para el historial de etiquetas existente.
const FORMATOS_ETIQUETA = {
    vertical: { ancho: 80, alto: 68, etiqueta: '🖨️ Horizontal (80 × 68 mm)' }
};

const FORMATO_DEFECTO = 'vertical';
const MARGEN_TOTAL_MM = 1.5;

const DATOS_OPERADOR = {
    razonSocial: 'Hermanos Viudes S.L.',
    rgseaa: '20.044822/A',
    direccion: 'Guardamar del Segura (Alicante)',
    paisOrigen: 'España'
};

const MAPEO_PAIS_IDIOMA = {
    'España': 'es', 'Portugal': 'pt', 'Francia': 'fr', 'Reino Unido': 'en', 'Alemania': 'en', 'Italia': 'en', 'Países Bajos': 'en', 'Bélgica': 'fr', 'Irlanda': 'en', 'Suiza': 'fr', 'Andorra': 'fr', 'Otros': 'es'
};

const IDIOMAS_DISPONIBLES = [
    { codigo: 'es', nombre: '🇪🇸 Español (obligatorio UE)' },
    { codigo: 'pt', nombre: '🇵🇹 Portugués' },
    { codigo: 'fr', nombre: '🇫🇷 Francés' },
    { codigo: 'en', nombre: '🇬🇧 Inglés' }
];

const TEXTOS_I18N = {
    es: { fechaElaboracion: 'F. Elaboración', consumoPreferente: 'Consumo preferente', ingredientes: 'INGREDIENTES', alergenos: 'ALÉRGENOS', infoNutricional: 'INFO. NUTRICIONAL', valorMedio: 'Valor medio 100g', conservacion: 'CONSERVACIÓN', elaboracion: 'ELABORACIÓN', energia: 'V. energético', grasas: 'Grasas', grasasSaturadas: 'G. saturadas', hidratos: 'H. carbono', azucares: 'Azúcares', proteinas: 'Proteínas', sal: 'Sal', colNutriente: 'Nutriente', colValor: 'Valor' },
    pt: { fechaElaboracion: 'F. Elaboração', consumoPreferente: 'Consumir de preferência', ingredientes: 'INGREDIENTES', alergenos: 'ALERGÉNIOS', infoNutricional: 'INFO. NUTRICIONAL', valorMedio: 'Valor médio 100g', conservacion: 'CONSERVAÇÃO', elaboracion: 'ELABORAÇÃO', energia: 'V. energético', grasas: 'Gorduras', grasasSaturadas: 'G. saturadas', hidratos: 'H. carbono', azucares: 'Açúcares', proteinas: 'Proteínas', sal: 'Sal', colNutriente: 'Nutriente', colValor: 'Valor' },
    fr: { fechaElaboracion: 'Date d\'élaboration', consumoPreferente: 'À consommer de préf.', ingredientes: 'INGRÉDIENTS', alergenos: 'ALLERGÈNES', infoNutricional: 'INFO. NUTRITIONNELLES', valorMedio: 'Valeur moyenne 100g', conservacion: 'CONSERVATION', elaboracion: 'ÉLABORATION', energia: 'V. énergétique', grasas: 'Mat. grasses', grasasSaturadas: 'dont AG sat.', hidratos: 'Glucides', azucares: 'dont sucres', proteinas: 'Protéines', sal: 'Sel', colNutriente: 'Nutriment', colValor: 'Valeur' },
    en: { fechaElaboracion: 'Production date', consumoPreferente: 'Best before', ingredientes: 'INGREDIENTS', alergenos: 'ALLERGENS', infoNutricional: 'NUTRITIONAL INFO.', valorMedio: 'Average value 100g', conservacion: 'STORAGE', elaboracion: 'COOKING', energia: 'Energy', grasas: 'Fat', grasasSaturadas: 'Saturates', hidratos: 'Carbohydrate', azucares: 'Sugars', proteinas: 'Protein', sal: 'Salt', colNutriente: 'Nutrient', colValor: 'Value' }
};

const TEXTOS_CONSERVACION = { es: 'Mantener refrigeradas entre 0°C y 4°C', pt: 'Manter refrigerado entre 0°C e 4°C', fr: 'Conserver au réfrigérateur entre 0°C et 4°C', en: 'Keep refrigerated between 0°C and 4°C' };
const TEXTOS_ELABORACION = { es: 'Cocinar en horno a 200°C-300°C aprox.', pt: 'Cozinhar no forno a 200°C-300°C aprox.', fr: 'Cuire au four à 200°C-300°C env.', en: 'Bake in oven at 200°C-300°C approx.' };

function fichaTecnicaPorDefecto() {
    return {
        pesoNeto: '', formato: '',
        ingredientesES: '**Harina de trigo (gluten)**, agua, sal, levadura, aceite de oliva.',
        ingredientesPT: '**Farinha de trigo (glúten)**, água, sal, fermento, azeite de oliva.',
        ingredientesFR: '**Farine de blé (gluten)**, eau, sel, levure, huile d\'olive.',
        ingredientesEN: '**Wheat flour (gluten)**, water, salt, yeast, olive oil.',
        alergenosES: 'SOJA Y MOSTARDA (No presente en la formulación, pero no se puede descartar por contaminación cruzada).',
        alergenosPT: 'SOJA E MOSTARDA (Presentes na formulação, mas não podem ser descartadas devido à contaminação cruzada).',
        alergenosFR: 'SOJA ET MOUTARDE (Non présents dans la formulation, mais ne peuvent être exclus en raison d\'une contamination croisée).',
        alergenosEN: 'SOY AND MUSTARD (Not present in the formulation, but cannot be ruled out due to cross-contamination).',
        nutricional: { energiaKJ: 1160, energiaKcal: 274, grasas: 4.3, grasasSaturadas: 1.2, hidratos: 50, azucares: 0.5, proteinas: 8.6, sal: 1.5 }
    };
}

function asegurarFichaTecnicaProducto(producto) {
    const defecto = fichaTecnicaPorDefecto();
    const valor = campo => producto.nutricional ? (producto[campo] ?? defecto[campo]) : (producto[campo] || defecto[campo]);
    return {
        ...producto,
        pesoNeto: valor('pesoNeto'), formato: valor('formato'),
        ingredientesES: valor('ingredientesES'), ingredientesPT: valor('ingredientesPT'),
        ingredientesFR: valor('ingredientesFR'), ingredientesEN: valor('ingredientesEN'),
        alergenosES: valor('alergenosES'), alergenosPT: valor('alergenosPT'),
        alergenosFR: valor('alergenosFR'), alergenosEN: valor('alergenosEN'),
        nutricional: producto.nutricional || { ...defecto.nutricional }
    };
}

// PROTECCIÓN AÑADIDA AQUÍ
function migrarProductosConFichaTecnica(datos) {
    if (!datos || !Array.isArray(datos.productos)) return [];
    let cambios = false;
    datos.productos = datos.productos.map(p => {
        if (!p.nutricional) { cambios = true; return asegurarFichaTecnicaProducto(p); }
        return p;
    });
    if (cambios) guardarDatos(datos);
    return datos.productos;
}

function obtenerHistorialEtiquetas(datos) {
    if (!datos) return [];
    if (!Array.isArray(datos[CLAVE_HISTORIAL_ETIQUETAS])) {
        datos[CLAVE_HISTORIAL_ETIQUETAS] = [];
        guardarDatos(datos);
    }
    return datos[CLAVE_HISTORIAL_ETIQUETAS];
}

function añadirAlHistorialEtiquetas(datos, entrada) {
    const historial = obtenerHistorialEtiquetas(datos);
    historial.unshift(entrada);
    if (historial.length > MAX_HISTORIAL_ETIQUETAS) historial.splice(MAX_HISTORIAL_ETIQUETAS);
    guardarDatos(datos);
}

function generarLoteAutomatico(datos, fecha) {
    const fechaStr = (fecha || obtenerFechaActual()).replace(/-/g, '');
    const historial = obtenerHistorialEtiquetas(datos);
    const lotesHoy = historial.filter(e => e.lote && e.lote.includes(`L-${fechaStr}-`)).length;
    return `L-${fechaStr}-${String(lotesHoy + 1).padStart(3, '0')}`;
}

function calcularFechaCaducidad(fechaProduccion, diasCaducidad) {
    const fecha = new Date(fechaProduccion);
    fecha.setDate(fecha.getDate() + (parseInt(diasCaducidad) || 0));
    return fecha.toISOString().split('T')[0];
}

function formatearFechaEtiqueta(fecha) {
    if (!fecha) return '';
    const partes = fecha.split('-');
    if (partes.length !== 3) return fecha;
    return `${partes[2]}-${partes[1]}-${partes[0]}`;
}

function idiomaPorPais(pais) { return MAPEO_PAIS_IDIOMA[pais] || 'es'; }
function idiomaSugeridoCliente(cliente) { return (!cliente || !cliente.pais) ? 'es' : idiomaPorPais(cliente.pais); }

function resaltarIngredientes(texto) {
    if (!texto) return '';
    const partes = String(texto).split(/(\*\*[^*]+\*\*)/g);
    return partes.map(parte => {
        if (parte.startsWith('**') && parte.endsWith('**')) {
            return `<strong>${escaparHTML(parte.slice(2, -2).trim())}</strong>`;
        }
        return escaparHTML(parte);
    }).join('');
}

let estadoFormularioEtiqueta = null;

function inicializarEstadoFormulario() {
    const datos = cargarDatos();
    const fechaHoy = obtenerFechaActual();
    estadoFormularioEtiqueta = {
        productoId: null, clienteId: null, formato: FORMATO_DEFECTO, idioma: 'es',
        lote: generarLoteAutomatico(datos, fechaHoy), fechaProduccion: fechaHoy,
        fechaCaducidad: calcularFechaCaducidad(fechaHoy, datos.configuracion?.diasCaducidad || 19), copias: 1
    };
}

function renderizarEtiquetas() {
    const container = document.getElementById('vista-container');
    container.innerHTML = '<div class="loading">Cargando...</div>';

    setTimeout(() => {
        try {
            let datos = cargarDatos();
            datos.productos = migrarProductosConFichaTecnica(datos);
            if (!estadoFormularioEtiqueta) inicializarEstadoFormulario();

            const productos = (typeof obtenerProductosActivos === 'function' ? obtenerProductosActivos(datos) : []).map(asegurarFichaTecnicaProducto);
            const clientes = (typeof obtenerClientesActivos === 'function' ? obtenerClientesActivos(datos) : []);
            const historial = obtenerHistorialEtiquetas(datos);
            let html = `
                <div class="vista active">
                    <div class="vista-header">
                        <div><h2>🏷️ Generador de Etiquetas</h2><span class="subtitle">Zebra ZD420</span></div>
                        <div class="flex gap-10">
                            <button class="btn btn-primary btn-sm" onclick="imprimirEtiquetaDirecto()" title="Imprimir">🖨️ Imprimir</button>
                            <button class="btn btn-secondary btn-sm" onclick="resetearFormularioEtiqueta()">🔄 Limpiar</button>
                        </div>
                    </div>
                    <div style="display: grid; grid-template-columns: 1fr 400px; gap: 20px; align-items: start;">
                        <div>
                            ${renderizarFormularioEtiqueta(datos, productos, clientes)}
                            ${renderizarHistorialEtiquetas(historial)}
                        </div>
                        <div style="position: sticky; top: 80px;">
                            <div style="background: white; padding: 15px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                                <h4 style="margin-bottom: 10px;">👁️ Vista previa</h4>
                                <div id="vista-previa-etiqueta">${renderizarVistaPreviaEtiqueta(datos)}</div>
                                <p style="margin-top: 8px;">Para imprimir, comprueba en Chrome y en el controlador de la Zebra el tamaño personalizado de 80 × 68 mm (ancho × alto), sin márgenes y a escala 100 %. Verifica también la orientación horizontal y que no haya giros automáticos.</p>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            container.innerHTML = html;
        } catch (error) {
            console.error('❌ Error:', error);
            container.innerHTML = `<div class="vista active"><div class="vista-error"><h3>❌ Error</h3><p>${escaparHTML(error.message)}</p></div></div>`;
        }
    }, 50);
}

function renderizarFormularioEtiqueta(datos, productos, clientes) {
    const e = estadoFormularioEtiqueta;
    const clienteSeleccionado = e.clienteId ? (datos.clientes || []).find(c => c.id === e.clienteId) : null;
    const idiomaSugerido = clienteSeleccionado && clienteSeleccionado.pais ? idiomaSugeridoCliente(clienteSeleccionado) : null;
    const ayudaIdioma = idiomaSugerido && idiomaSugerido === e.idioma
        ? `<small style="display: block; margin-top: 4px; color: #666;">(sugerido por país: ${escaparHTML(clienteSeleccionado.pais)})</small>`
        : '';
    return `
        <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 20px;">
            <h3 style="margin-bottom: 15px;">📦 Producto y destino</h3>
            <div class="form-row">
                <div class="form-group">
                    <label>Producto *</label>
                    <select id="etq-producto" onchange="cambiarProductoEtiqueta(parseInt(this.value) || null)">
                        <option value="">— Seleccionar producto —</option>
                        ${productos.map(p => `<option value="${p.id}" ${p.id === e.productoId ? 'selected' : ''}>${escaparHTML(p.nombre)}</option>`).join('')}
                    </select>
                </div>
                <div class="form-group">
                    <label>Cliente destino (opcional)</label>
                    <select id="etq-cliente" onchange="cambiarClienteEtiqueta(parseInt(this.value) || null)">
                        <option value="">— Genérica (sin cliente) —</option>
                        ${clientes.map(c => `<option value="${c.id}" ${c.id === e.clienteId ? 'selected' : ''}>${escaparHTML(c.codigo)} - ${escaparHTML(c.nombre)}</option>`).join('')}
                    </select>
                </div>
            </div>
        </div>
        <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 20px;">
            <h3 style="margin-bottom: 15px;">🌍 Idioma</h3>
            <div class="form-row">
                <div class="form-group">
                    <select id="etq-idioma" onchange="cambiarIdiomaEtiqueta(this.value)">
                        ${IDIOMAS_DISPONIBLES.map(i => `<option value="${i.codigo}" ${i.codigo === e.idioma ? 'selected' : ''}>${i.nombre}</option>`).join('')}
                    </select>
                    ${ayudaIdioma}
                </div>
            </div>
        </div>
        <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 20px;">
            <h3 style="margin-bottom: 15px;">📅 Fechas y lote</h3>
            <div class="form-row">
                <div class="form-group" style="grid-column: span 2;">
                    <label>Lote</label>
                    <div style="display: flex; gap: 6px;">
                        <input type="text" value="${escaparHTML(e.lote)}" onchange="actualizarCampoEtiqueta('lote', this.value)" style="flex: 1;">
                        <button class="btn btn-secondary btn-sm" onclick="generarNuevoLote()">🎲</button>
                    </div>
                </div>
                <div class="form-group"><label>F. Producción</label><input type="date" value="${e.fechaProduccion}" onchange="actualizarFechaProduccion(this.value)"></div>
                <div class="form-group"><label>F. Caducidad</label><input type="date" value="${e.fechaCaducidad}" onchange="actualizarCampoEtiqueta('fechaCaducidad', this.value)"></div>
            </div>
        </div>
        <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 20px;">
            <div class="form-row">
                <div class="form-group"><label>Copias</label><input type="number" min="1" max="200" value="${e.copias}" onchange="actualizarCampoEtiqueta('copias', parseInt(this.value) || 1)"></div>
            </div>
        </div>
    `;
}

function renderizarVistaPreviaEtiqueta(datos) {
    const e = estadoFormularioEtiqueta;
    const productos = (typeof obtenerProductosActivos === 'function' ? obtenerProductosActivos(datos) : []).map(asegurarFichaTecnicaProducto);
    const producto = productos.find(p => p.id === e.productoId);
    if (!producto) return `<div style="width: 80mm; height: 68mm; box-sizing: border-box; border: 1px dashed #ccc; display: flex; align-items: center; justify-content: center; color: #999; text-align: center;">Selecciona un producto</div>`;

    const documento = `<!DOCTYPE html><html lang="${e.idioma}"><head><meta charset="UTF-8"><style>${estilosEtiqueta()}</style></head><body>${renderizarEtiquetaParaImpresion(e, producto)}</body></html>`;
    return `
        <div style="max-width:100%; overflow-x:auto;">
            <iframe title="Vista previa de la etiqueta" style="display:block; width:80mm; height:68mm; border:1px dashed #999; box-sizing:content-box;"
                srcdoc="${escaparHTML(documento)}" onload="comprobarVistaPreviaEtiqueta(this)"></iframe>
        </div>
        <p class="aviso-etiqueta" role="alert" style="display:none; color:#b00020; margin-top:8px;">El contenido no cabe en la etiqueta de 80 × 68 mm. Acorta los textos antes de imprimir.</p>
    `;
}

function etiquetaCabe(documento) {
    const contenido = documento.querySelector('.contenido-etiqueta');
    return !!contenido && contenido.scrollHeight <= contenido.clientHeight && contenido.scrollWidth <= contenido.clientWidth;
}

function comprobarVistaPreviaEtiqueta(iframe) {
    const aviso = iframe.parentElement.nextElementSibling;
    if (aviso) aviso.style.display = etiquetaCabe(iframe.contentDocument) ? 'none' : 'block';
}

function estilosEtiqueta() {
    return `
        * { box-sizing: border-box; }
        html, body { width: 80mm; height: 68mm; box-sizing: border-box; overflow: hidden; margin: 0; padding: 0; font-family: Arial, sans-serif; color: #000; background: #fff; }
        @media print { html, body { height: auto; overflow: visible; } }
        .etiqueta { width: 80mm; height: 68mm; box-sizing: border-box; padding: ${MARGEN_TOTAL_MM}mm; overflow: hidden; break-after: page; page-break-after: always; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        .etiqueta:last-child { break-after: auto; page-break-after: auto; }
        .contenido-etiqueta { height: 100%; display: flex; flex-direction: column; font-size: 6pt; line-height: 1.05; overflow-wrap: anywhere; }
        .contenido-etiqueta > * { flex-shrink: 0; }
        .cabecera { display: flex; align-items: center; justify-content: space-between; gap: 1mm; border-bottom: 0.4pt solid #000; padding-bottom: 0.3mm; margin-bottom: 0.5mm; }
        .logo { width: 18mm; max-width: 40%; height: 4mm; max-height: 4mm; flex: 0 1 18mm; }
        .operador { min-width: 0; text-align: right; font-size: 6pt; line-height: 1.05; }
        .operador small { display: block; font-size: 6pt; }
        .lote { text-align: center; font-size: 8pt; font-weight: bold; background: #000; color: #fff; padding: 0.3mm; }
        .nombre-producto { font-weight: bold; text-align: center; font-size: 9pt; line-height: 1.05; margin-top: 0.3mm; }
        .fechas { font-size: 6pt; margin-top: 0.3mm; }
        .columnas-etiqueta { display: grid; grid-template-columns: minmax(0, 55fr) minmax(0, 45fr); gap: 1mm; margin-top: 0.3mm; }
        .seccion, .alergenos { margin-top: 0.3mm; }
        .seccion > strong:first-child, .alergenos > strong:first-child { font-size: 6.5pt; }
        .alergenos { border: 0.4pt solid #000; padding: 0.3mm; }
        .tabla-nut { width: 100%; max-width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 6pt; line-height: 1.05; margin-top: 0.3mm; }
        .tabla-nut th, .tabla-nut td { border: 0.3pt solid #000; padding: 0.1mm 0.3mm; overflow-wrap: anywhere; }
        .tabla-nut th { text-align: left; background: #000; color: #fff; }
        .tabla-nut th:last-child, .tabla-nut td:last-child { text-align: right; }
        .conservacion, .elaboracion, .pie { font-size: 5.5pt; }
        .pie { text-align: center; border-top: 0.3pt solid #000; padding-top: 0.3mm; margin-top: auto; }
    `;
}

function renderizarHistorialEtiquetas(historial) {
    if (!historial || historial.length === 0) return `<div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);"><h3 style="margin-bottom: 15px;">📜 Historial</h3><p style="color: #999; text-align: center; padding: 20px;">Aún no has generado ninguna etiqueta.</p></div>`;
    return `
        <div style="background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
            <div class="flex-between mb-10"><h3>📜 Historial (${historial.length})</h3><button class="btn btn-danger btn-sm" onclick="limpiarHistorialEtiquetas()">🗑️ Limpiar</button></div>
            <div style="max-height: 400px; overflow-y: auto;">
                ${historial.map((h, idx) => `
                    <div style="display: flex; align-items: center; gap: 10px; padding: 10px; border-bottom: 1px solid #eee;">
                        <div style="flex: 1; font-size: 0.85rem;">
                            <div><strong>${escaparHTML(h.productoNombre)}</strong></div>
                            <div style="color: #666; font-size: 0.75rem;">${new Date(h.generadoEn).toLocaleString('es-ES')} · Lote: ${escaparHTML(h.lote)} · ${h.copias} copia${h.copias > 1 ? 's' : ''}</div>
                        </div>
                        <button class="btn btn-secondary btn-sm" onclick="reimprimirDesdeHistorial(${idx})">📄</button>
                        <button class="btn btn-danger btn-sm" onclick="eliminarEntradaHistorial(${idx})">🗑️</button>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function actualizarCampoEtiqueta(campo, valor) {
    if (!estadoFormularioEtiqueta) return;
    estadoFormularioEtiqueta[campo] = valor;
    actualizarVistaPreviaEtiqueta();
}

function cambiarProductoEtiqueta(productoId) {
    if (!estadoFormularioEtiqueta) return;
    estadoFormularioEtiqueta.productoId = productoId;
    renderizarEtiquetas();
}

function cambiarIdiomaEtiqueta(idioma) {
    if (!estadoFormularioEtiqueta) return;
    estadoFormularioEtiqueta.idioma = idioma;
    renderizarEtiquetas();
}

function actualizarFechaProduccion(fecha) {
    if (!estadoFormularioEtiqueta) return;
    const datos = cargarDatos();
    estadoFormularioEtiqueta.fechaProduccion = fecha;
    estadoFormularioEtiqueta.fechaCaducidad = calcularFechaCaducidad(fecha, datos.configuracion?.diasCaducidad || 19);
    renderizarEtiquetas();
}

function cambiarClienteEtiqueta(clienteId) {
    if (!estadoFormularioEtiqueta) return;
    estadoFormularioEtiqueta.clienteId = clienteId;
    if (clienteId) {
        const datos = cargarDatos();
        const cliente = (datos.clientes || []).find(c => c.id === clienteId);
        estadoFormularioEtiqueta.idioma = idiomaSugeridoCliente(cliente);
    }
    renderizarEtiquetas();
}

function generarNuevoLote() {
    const datos = cargarDatos();
    estadoFormularioEtiqueta.lote = generarLoteAutomatico(datos, estadoFormularioEtiqueta.fechaProduccion);
    renderizarEtiquetas();
    mostrarNotificacion(`🎲 Nuevo lote: ${estadoFormularioEtiqueta.lote}`, 'info');
}

function resetearFormularioEtiqueta() {
    if (!confirm('⚠️ ¿Limpiar el formulario?')) return;
    estadoFormularioEtiqueta = null;
    inicializarEstadoFormulario();
    renderizarEtiquetas();
}

function actualizarVistaPreviaEtiqueta() {
    const contenedor = document.getElementById('vista-previa-etiqueta');
    if (!contenedor) return;
    contenedor.innerHTML = renderizarVistaPreviaEtiqueta(cargarDatos());
}

function imprimirEtiquetaDirecto() {
    const e = estadoFormularioEtiqueta && { ...estadoFormularioEtiqueta };
    if (!e || !e.productoId || !e.lote) { mostrarNotificacion('⚠️ Selecciona un producto y un lote', 'warning'); return; }
    if (!Number.isInteger(e.copias) || e.copias < 1 || e.copias > 200) { mostrarNotificacion('⚠️ Indica entre 1 y 200 copias', 'warning'); return; }

    try {
        const datos = cargarDatos();
        const productos = (typeof obtenerProductosActivos === 'function' ? obtenerProductosActivos(datos) : []).map(asegurarFichaTecnicaProducto);
        const producto = productos.find(p => p.id === e.productoId);
        if (!producto) { mostrarNotificacion('⚠️ El producto ya no está disponible', 'warning'); return; }
        const etiquetaHTML = renderizarEtiquetaParaImpresion(e, producto);

        const ventana = window.open('', '_blank', 'width=500,height=600');
        if (!ventana) { mostrarNotificacion('❌ Bloqueador de ventanas activo.', 'error'); return; }

        ventana.document.write(`
            <!DOCTYPE html><html lang="${e.idioma}"><head><meta charset="UTF-8"><title>Imprimir</title>
            <style>
                @page { margin: 0; }
                ${estilosEtiqueta()}
            </style></head><body>
                ${Array(e.copias).fill(etiquetaHTML).join('')}
            </body></html>
        `);
        ventana.onload = function() {
            try {
                if (!etiquetaCabe(ventana.document)) {
                    ventana.close();
                    mostrarNotificacion('⚠️ El contenido no cabe en la etiqueta de 80 × 68 mm. Acorta los textos antes de imprimir.', 'warning');
                    return;
                }
                añadirAlHistorialEtiquetas(datos, {
                    id: 'etq-' + Date.now(), productoId: e.productoId, productoNombre: producto.nombre,
                    lote: e.lote, fechaProduccion: e.fechaProduccion, fechaCaducidad: e.fechaCaducidad,
                    idioma: e.idioma, formato: e.formato, copias: e.copias, generadoEn: new Date().toISOString()
                });
                ventana.focus();
                console.warn('Chrome no permite comprobar el tamaño de papel seleccionado. Verifica en el diálogo de impresión y en el controlador de la Zebra el tamaño 80 × 68 mm (ancho × alto), la orientación horizontal, los márgenes y la escala.');
                ventana.print();
                mostrarNotificacion('🖨️ Abriendo diálogo...', 'info');
            } catch (error) {
                console.error('❌ Error al imprimir:', error);
                mostrarNotificacion('❌ Error al imprimir', 'error');
            }
        };
        ventana.document.close();
    } catch (error) {
        console.error('❌ Error al imprimir:', error);
        mostrarNotificacion('❌ Error al imprimir', 'error');
    }
}

function renderizarEtiquetaParaImpresion(e, producto) {
    const idioma = e.idioma, t = TEXTOS_I18N[idioma];
    const ing = producto[`ingredientes${idioma.toUpperCase()}`] ?? producto.ingredientesES;
    const aler = producto[`alergenos${idioma.toUpperCase()}`] ?? producto.alergenosES;
    const nut = producto.nutricional;

    const filasNut = [
        [t.energia, `${nut.energiaKJ}KJ/${nut.energiaKcal}kcal`], [t.grasas, `${nut.grasas}g`], [t.grasasSaturadas, `${nut.grasasSaturadas}g`],
        [t.hidratos, `${nut.hidratos}g`], [t.azucares, `${nut.azucares}g`], [t.proteinas, `${nut.proteinas}g`], [t.sal, `${nut.sal}g`]
    ];

    return `
        <div class="etiqueta">
          <div class="contenido-etiqueta">
            <div class="cabecera">
                <svg class="logo" viewBox="0 0 100 24" role="img" aria-label="Quality Pizzafresh" xmlns="http://www.w3.org/2000/svg">
                    <text x="0" y="8" font-family="Arial, sans-serif" font-size="8" font-weight="bold" letter-spacing="2">QUALITY</text>
                    <text x="0" y="21" font-family="Arial, sans-serif" font-size="13" font-weight="bold">PIZZAFRESH</text>
                </svg>
                <div class="operador"><strong>${DATOS_OPERADOR.razonSocial}</strong><small>RGSEAA: ${DATOS_OPERADOR.rgseaa}</small></div>
            </div>
            <div class="lote">LOTE: ${escaparHTML(e.lote)}</div>
            <div class="nombre-producto">${escaparHTML(producto.nombre.toUpperCase())}</div>
            <div class="fechas"><strong>${t.fechaElaboracion}:</strong> ${escaparHTML(formatearFechaEtiqueta(e.fechaProduccion))}<br><strong>${t.consumoPreferente}:</strong> ${escaparHTML(formatearFechaEtiqueta(e.fechaCaducidad))}</div>
            <div class="columnas-etiqueta">
                <div>
                    <div class="seccion"><strong>${t.ingredientes}:</strong> ${resaltarIngredientes(ing)}</div>
                    <div class="alergenos"><strong>${t.alergenos}:</strong> ${escaparHTML(aler)}</div>
                </div>
                <div class="seccion"><strong>${t.infoNutricional}</strong> <em>(${t.valorMedio})</em>
                    <table class="tabla-nut"><thead><tr><th>${t.colNutriente}</th><th>${t.colValor}</th></tr></thead><tbody>${filasNut.map(([k, v]) => `<tr><td>${k}</td><td>${escaparHTML(v)}</td></tr>`).join('')}</tbody></table>
                </div>
            </div>
            <div class="seccion conservacion"><strong>${t.conservacion}:</strong> ${TEXTOS_CONSERVACION[idioma]}</div>
            <div class="seccion elaboracion"><strong>${t.elaboracion}:</strong> ${TEXTOS_ELABORACION[idioma]}</div>
            <div class="pie">${DATOS_OPERADOR.direccion} · ${DATOS_OPERADOR.paisOrigen}</div>
          </div>
        </div>
    `;
}

function reimprimirDesdeHistorial(idx) {
    const datos = cargarDatos();
    const historial = obtenerHistorialEtiquetas(datos);
    const entrada = historial[idx];
    if (!entrada) return;
    estadoFormularioEtiqueta = {
        productoId: entrada.productoId, clienteId: null, formato: entrada.formato || FORMATO_DEFECTO,
        idioma: entrada.idioma || 'es', lote: entrada.lote, fechaProduccion: entrada.fechaProduccion,
        fechaCaducidad: entrada.fechaCaducidad, copias: entrada.copias
    };
    renderizarEtiquetas();
    mostrarNotificacion('📄 Etiqueta cargada. Revisa y pulsa 🖨️.', 'info');
}

function eliminarEntradaHistorial(idx) {
    if (!confirm('⚠️ ¿Eliminar esta entrada?')) return;
    const datos = cargarDatos();
    const historial = obtenerHistorialEtiquetas(datos);
    historial.splice(idx, 1);
    guardarDatos(datos);
    renderizarEtiquetas();
    mostrarNotificacion('✅ Entrada eliminada', 'success');
}

function limpiarHistorialEtiquetas() {
    if (!confirm('⚠️ ¿Eliminar TODO el historial?')) return;
    const datos = cargarDatos();
    datos[CLAVE_HISTORIAL_ETIQUETAS] = [];
    guardarDatos(datos);
    renderizarEtiquetas();
    mostrarNotificacion('✅ Historial limpiado', 'success');
}
