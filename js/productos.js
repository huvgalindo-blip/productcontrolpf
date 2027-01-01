/**
 * ============================================================
 * MÓDULO: PRODUCTOS (v5 - A prueba de errores)
 * ============================================================
 */

function crearProductoVacio() {
    return {
        id: 0,
        nombre: "",
        precioCosto: 0,
        precioVenta: 0,
        activo: true,
        tipoBola: null,
        unidadesPorCaja: 10,
        unidadesPorPaquete: 1,
        pesoNeto: "",
        formato: "",
        ingredientesES: "",
        ingredientesPT: "",
        ingredientesFR: "",
        ingredientesEN: "",
        alergenosES: "",
        alergenosPT: "",
        alergenosFR: "",
        alergenosEN: "",
        nutricional: null,
        idPrestaShop: null,
        referenciaPrestaShop: null,
        precioPrestaShopSinImpuestos: null
    };
}

// Devuelve los tres campos normalizados (vacío → null) o un texto de error.
function leerCamposPrestaShop(idTexto, referenciaTexto, precioTexto) {
    const id = String(idTexto ?? '').trim();
    const referencia = String(referenciaTexto ?? '').trim();
    const precio = String(precioTexto ?? '').trim();
    if (id && !(/^\d+$/.test(id) && Number.isSafeInteger(Number(id)) && Number(id) > 0)) {
        return { error: 'El ID PrestaShop debe ser un entero positivo' };
    }
    if (precio && !/^\d+([.,]\d+)?$/.test(precio)) {
        return { error: 'El precio PrestaShop debe ser un número decimal' };
    }
    return {
        campos: {
            idPrestaShop: id ? Number(id) : null,
            referenciaPrestaShop: referencia || null,
            precioPrestaShopSinImpuestos: precio ? precio.replace(',', '.') : null
        }
    };
}

function idsPrestaShopRepetidos(productos) {
    const ids = productos.map(p => p.idPrestaShop).filter(id => id != null).map(Number);
    return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
}

function referenciasPrestaShopRepetidas(productos) {
    const referencias = productos.map(p => String(p.referenciaPrestaShop || '').toLowerCase()).filter(Boolean);
    return [...new Set(referencias.filter((ref, i) => referencias.indexOf(ref) !== i))];
}

function asegurarEstructuraProducto(producto) {
    const plantilla = crearProductoVacio();
    const resultado = Object.assign({}, plantilla, producto);
    resultado.unidadesPorPaquete = obtenerUnidadesPorPaquete(resultado);
    return resultado;
}

function obtenerUnidadesPorPaquete(producto) {
    return Math.max(1, parseInt(producto?.unidadesPorPaquete, 10) || 1);
}

// COMPROBACIÓN A PRUEBA DE BALAS: Si datos.productos no es un array, devuelve un array vacío
function obtenerProductosActivos(datos) {
    if (!datos || !Array.isArray(datos.productos)) return [];
    return datos.productos.filter(p => p.activo === true);
}

function obtenerPrecioVenta(datos, nombre) {
    if (!datos || !Array.isArray(datos.productos)) return 0;
    const p = datos.productos.find(x => x.nombre === nombre && x.activo);
    return p ? p.precioVenta : 0;
}

function obtenerPrecioCosto(datos, nombre) {
    if (!datos || !Array.isArray(datos.productos)) return 0;
    const p = datos.productos.find(x => x.nombre === nombre && x.activo);
    return p ? p.precioCosto : 0;
}

function obtenerProductoPorNombre(datos, nombre) {
    if (!datos || !Array.isArray(datos.productos)) return null;
    return datos.productos.find(p => p.nombre === nombre && p.activo) || null;
}

function obtenerTiposBolaDisponibles() {
    const datos = cargarDatos();
    if (!datos || !datos.tiposBola) return [];
    return Object.keys(datos.tiposBola);
}

function renderizarProductos() {
    const container = document.getElementById('vista-container');
    const datos = cargarDatos();

    // Si datos.productos no existe, lo creamos vacío para que no falle
    if (!Array.isArray(datos.productos)) datos.productos = [];

    datos.productos = datos.productos.map(asegurarEstructuraProducto);

    const tiposBola = obtenerTiposBolaDisponibles();
    const productosSinTipoBola = datos.productos.filter(p => !p.tipoBola);

    const opcionesTipoBola = tiposBola
        .map(t => `<option value="${escaparHTML(t)}">${escaparHTML(t)}</option>`)
        .join('');

    let html = `
        <div class="vista active">
            <div class="vista-header">
                <div>
                    <h2>📦 Productos</h2>
                    <span class="subtitle">
                        ${datos.productos.filter(p => p.activo).length} activos de ${datos.productos.length} totales
                        ${productosSinTipoBola.length > 0
                            ? ` · <span style="color: var(--error); font-weight: bold;">⚠️ ${productosSinTipoBola.length} sin tipo de bola</span>`
                            : ''}
                    </span>
                </div>
                <div class="flex gap-10">
                    <label class="btn btn-secondary" for="prestashop-csv">📥 Importar PrestaShop (CSV)</label>
                    <input type="file" id="prestashop-csv" accept=".csv" style="display: none;" onchange="abrirImportacionPrestaShop(this)">
                    <button class="btn btn-primary" onclick="mostrarFormularioProducto()">➕ Añadir Producto</button>
                </div>
            </div>

            ${productosSinTipoBola.length > 0 ? `
                <div style="background: #FFF3E0; border-left: 4px solid var(--warning); padding: 15px; border-radius: 8px; margin-bottom: 15px;">
                    <strong>⚠️ Productos sin tipo de bola asignado:</strong>
                    ${productosSinTipoBola.map(p => escaparHTML(p.nombre)).join(', ')}.
                </div>
            ` : ''}

            <div id="form-producto-container" style="display: none; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 20px;">
                <h3 id="form-producto-titulo">Añadir Producto</h3>
                <div class="form-row">
                    <div class="form-group">
                        <label for="producto-nombre">Nombre *</label>
                        <input type="text" id="producto-nombre" placeholder="Ej: Pizza Familiar" required>
                    </div>
                    <div class="form-group">
                        <label for="producto-tipoBola">Tipo de bola *</label>
                        <select id="producto-tipoBola" required>
                            <option value="">— Seleccionar tipo —</option>
                            ${opcionesTipoBola}
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="producto-precioCosto">Precio Coste (€)</label>
                        <input type="number" step="0.01" min="0" id="producto-precioCosto" placeholder="0.00">
                    </div>
                    <div class="form-group">
                        <label for="producto-precioVenta">Precio Venta (€)</label>
                        <input type="number" step="0.01" min="0" id="producto-precioVenta" placeholder="0.00">
                    </div>
                    <div class="form-group">
                        <label for="producto-unidadesPorCaja">Uds. por caja *</label>
                        <input type="number" step="1" min="1" id="producto-unidadesPorCaja" placeholder="Ej: 10" required>
                    </div>
                    <div class="form-group">
                        <label for="producto-unidadesPorPaquete">Unidades por paquete (etiqueta)</label>
                        <input type="number" step="1" min="1" id="producto-unidadesPorPaquete" value="1" placeholder="Ej: 5">
                    </div>
                    <div class="form-group">
                        <label for="producto-idPrestaShop">ID PrestaShop</label>
                        <input type="text" inputmode="numeric" id="producto-idPrestaShop">
                    </div>
                    <div class="form-group">
                        <label for="producto-referenciaPrestaShop">Referencia PrestaShop</label>
                        <input type="text" id="producto-referenciaPrestaShop">
                    </div>
                    <div class="form-group">
                        <label for="producto-precioPrestaShopSinImpuestos">Precio PrestaShop sin imp. (informativo)</label>
                        <input type="text" inputmode="decimal" id="producto-precioPrestaShopSinImpuestos">
                    </div>
                </div>
                <input type="hidden" id="producto-editando-id">
                <div class="flex gap-10">
                    <button class="btn btn-primary" onclick="guardarProducto()">💾 Guardar</button>
                    <button class="btn btn-secondary" onclick="cerrarFormularioProducto()">❌ Cancelar</button>
                </div>
            </div>

            <div class="tabla-container">
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Nombre</th>
                            <th>Tipo Bola</th>
                            <th>Uds/Caja</th>
                            <th>Precio Coste</th>
                            <th>Precio Venta</th>
                            <th>Margen</th>
                            <th>PrestaShop</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
    `;

    if (datos.productos.length === 0) {
        html += `
            <tr>
                <td colspan="10" class="text-center" style="padding: 30px; color: #999;">
                    No hay productos registrados
                </td>
            </tr>
        `;
    } else {
        datos.productos.forEach(producto => {
            const margen = producto.precioVenta > 0
                ? Math.round(((producto.precioVenta - producto.precioCosto) / producto.precioVenta) * 10000) / 100
                : 0;

            const tipoBolaHTML = producto.tipoBola
                ? `<span style="background: #E3F2FD; color: #1565C0; padding: 2px 8px; border-radius: 10px; font-size: 0.8rem; font-weight: 600;">${escaparHTML(producto.tipoBola)}</span>`
                : `<span style="background: #FFEBEE; color: #C62828; padding: 2px 8px; border-radius: 10px; font-size: 0.8rem; font-weight: 600;">⚠️ Sin asignar</span>`;

            html += `
                <tr>
                    <td>${producto.id}</td>
                    <td><strong>${escaparHTML(producto.nombre)}</strong></td>
                    <td>${tipoBolaHTML}</td>
                    <td>${producto.unidadesPorCaja || 10} uds</td>
                    <td>${(producto.precioCosto || 0).toFixed(2)} €</td>
                    <td>${(producto.precioVenta || 0).toFixed(2)} €</td>
                    <td style="color: ${margen > 30 ? 'var(--success)' : margen > 15 ? 'var(--warning)' : 'var(--error)'}">
                        ${margen}%
                    </td>
                    <td style="font-size: 0.8rem;">${resumenPrestaShop(producto)}</td>
                    <td>
                        <span style="color: ${producto.activo ? 'var(--success)' : 'var(--error)'}">
                            ${producto.activo ? '✅ Activo' : '❌ Inactivo'}
                        </span>
                    </td>
                    <td>
                        <button class="btn btn-info btn-sm" onclick="editarFichaTecnicaProducto(${producto.id})" title="Ficha técnica" style="background: #17a2b8; color: white;">📋</button>
                        <button class="btn btn-secondary btn-sm" onclick="editarProducto(${producto.id})" title="Editar">✏️</button>
                        ${producto.activo
                            ? `<button class="btn btn-danger btn-sm" onclick="eliminarProducto(${producto.id})" title="Desactivar">🗑️</button>`
                            : `<button class="btn btn-success btn-sm" onclick="reactivarProducto(${producto.id})" title="Reactivar">↩️</button>`
                        }
                    </td>
                </tr>
            `;
        });
    }

    html += `
                    </tbody>
                </table>
            </div>
        </div>
    `;

    container.innerHTML = html;
}

function resumenPrestaShop(producto) {
    const partes = [];
    if (producto.idPrestaShop != null) partes.push(`ID ${producto.idPrestaShop}`);
    if (producto.referenciaPrestaShop) partes.push(producto.referenciaPrestaShop);
    if (producto.precioPrestaShopSinImpuestos) partes.push(`${producto.precioPrestaShopSinImpuestos} € sin imp.`);
    return partes.length ? partes.map(parte => escaparHTML(String(parte))).join('<br>') : '—';
}

function mostrarFormularioProducto() {
    document.getElementById('form-producto-container').style.display = 'block';
    document.getElementById('form-producto-titulo').textContent = 'Añadir Producto';
    document.getElementById('producto-nombre').value = '';
    document.getElementById('producto-tipoBola').value = '';
    document.getElementById('producto-precioCosto').value = '';
    document.getElementById('producto-precioVenta').value = '';
    document.getElementById('producto-unidadesPorCaja').value = '10';
    document.getElementById('producto-unidadesPorPaquete').value = '1';
    document.getElementById('producto-idPrestaShop').value = '';
    document.getElementById('producto-referenciaPrestaShop').value = '';
    document.getElementById('producto-precioPrestaShopSinImpuestos').value = '';
    document.getElementById('producto-editando-id').value = '';
    document.getElementById('producto-nombre').focus();
}

function cerrarFormularioProducto() {
    const container = document.getElementById('form-producto-container');
    if (container) container.style.display = 'none';
}

function guardarProducto() {
    const nombre = document.getElementById('producto-nombre').value.trim();
    const tipoBola = document.getElementById('producto-tipoBola').value;
    const precioCosto = aDecimal(document.getElementById('producto-precioCosto').value);
    const precioVenta = aDecimal(document.getElementById('producto-precioVenta').value);
    const unidadesPorCaja = parseInt(document.getElementById('producto-unidadesPorCaja').value) || 10;
    const unidadesPorPaquete = obtenerUnidadesPorPaquete({
        unidadesPorPaquete: document.getElementById('producto-unidadesPorPaquete').value
    });
    const editandoId = document.getElementById('producto-editando-id').value;

    if (!nombre) {
        mostrarNotificacion('❌ El nombre es obligatorio', 'error');
        document.getElementById('producto-nombre').focus();
        return;
    }
    if (!tipoBola) {
        mostrarNotificacion('❌ El tipo de bola es obligatorio', 'error');
        document.getElementById('producto-tipoBola').focus();
        return;
    }

    const { campos: prestaShop, error: errorPrestaShop } = leerCamposPrestaShop(
        document.getElementById('producto-idPrestaShop').value,
        document.getElementById('producto-referenciaPrestaShop').value,
        document.getElementById('producto-precioPrestaShopSinImpuestos').value
    );
    if (errorPrestaShop) {
        mostrarNotificacion(`❌ ${errorPrestaShop}`, 'error');
        return;
    }

    const datos = cargarDatos();
    if (!Array.isArray(datos.productos)) datos.productos = [];

    const otros = datos.productos.filter(p => p.id !== parseInt(editandoId));
    const mismoId = prestaShop.idPrestaShop !== null &&
        otros.find(p => Number(p.idPrestaShop) === prestaShop.idPrestaShop);
    if (mismoId) {
        mostrarNotificacion(`❌ El ID PrestaShop ya lo usa "${mismoId.nombre}"`, 'error');
        return;
    }
    const mismaReferencia = otros.find(p => referenciasPrestaShopRepetidas([p, prestaShop]).length);
    if (mismaReferencia && !confirm(`⚠️ La referencia "${prestaShop.referenciaPrestaShop}" ya la usa "${mismaReferencia.nombre}". ¿Guardar de todos modos?`)) {
        return;
    }

    if (editandoId) {
        const producto = datos.productos.find(p => p.id === parseInt(editandoId));
        if (producto) {
            const duplicado = datos.productos.find(
                p => p.nombre.toLowerCase() === nombre.toLowerCase() && p.id !== parseInt(editandoId)
            );
            if (duplicado) {
                mostrarNotificacion('❌ El nombre ya está en uso', 'error');
                return;
            }
            producto.nombre = nombre;
            producto.tipoBola = tipoBola;
            producto.precioCosto = precioCosto;
            producto.precioVenta = precioVenta;
            producto.unidadesPorCaja = unidadesPorCaja;
            producto.unidadesPorPaquete = unidadesPorPaquete;
            Object.assign(producto, prestaShop);
            guardarDatos(datos);
            mostrarNotificacion('✅ Producto actualizado correctamente', 'success');
        }
    } else {
        const duplicado = datos.productos.find(p => p.nombre.toLowerCase() === nombre.toLowerCase());
        if (duplicado) {
            mostrarNotificacion('❌ El nombre ya está en uso', 'error');
            return;
        }
        const nuevoProducto = Object.assign(crearProductoVacio(), {
            id: generarId(datos.productos),
            nombre,
            tipoBola,
            precioCosto,
            precioVenta,
            unidadesPorCaja,
            unidadesPorPaquete,
            ...prestaShop,
            activo: true
        });
        datos.productos.push(nuevoProducto);
        guardarDatos(datos);
        mostrarNotificacion('✅ Producto añadido correctamente', 'success');
    }

    cerrarFormularioProducto();
    renderizarProductos();
}

function editarProducto(id) {
    const datos = cargarDatos();
    const producto = datos.productos.find(p => p.id === id);
    if (!producto) {
        mostrarNotificacion('❌ Producto no encontrado', 'error');
        return;
    }

    document.getElementById('form-producto-container').style.display = 'block';
    document.getElementById('form-producto-titulo').textContent = 'Editar Producto';
    document.getElementById('producto-nombre').value = producto.nombre;
    document.getElementById('producto-tipoBola').value = producto.tipoBola || '';
    document.getElementById('producto-precioCosto').value = producto.precioCosto;
    document.getElementById('producto-precioVenta').value = producto.precioVenta;
    document.getElementById('producto-unidadesPorCaja').value = producto.unidadesPorCaja || 10;
    document.getElementById('producto-unidadesPorPaquete').value = obtenerUnidadesPorPaquete(producto);
    document.getElementById('producto-idPrestaShop').value = producto.idPrestaShop ?? '';
    document.getElementById('producto-referenciaPrestaShop').value = producto.referenciaPrestaShop ?? '';
    document.getElementById('producto-precioPrestaShopSinImpuestos').value = producto.precioPrestaShopSinImpuestos ?? '';
    document.getElementById('producto-editando-id').value = producto.id;
    document.getElementById('producto-nombre').focus();
}

function eliminarProducto(id) {
    const datos = cargarDatos();
    const producto = datos.productos.find(p => p.id === id);
    if (!producto) return;
    if (!confirm(`⚠️ ¿Desactivar el producto "${producto.nombre}"?`)) return;
    producto.activo = false;
    guardarDatos(datos);
    renderizarProductos();
    mostrarNotificacion(`✅ Producto "${producto.nombre}" desactivado`, 'success');
}

function reactivarProducto(id) {
    const datos = cargarDatos();
    const producto = datos.productos.find(p => p.id === id);
    if (!producto) return;
    producto.activo = true;
    guardarDatos(datos);
    renderizarProductos();
    mostrarNotificacion(`✅ Producto "${producto.nombre}" reactivado`, 'success');
}

// FICHA TÉCNICA
function editarFichaTecnicaProducto(id) {
    const datos = cargarDatos();
    const producto = (datos.productos || []).find(p => p.id === id);
    if (!producto) {
        mostrarNotificacion('❌ Producto no encontrado', 'error');
        return;
    }

    const defecto = fichaTecnicaPorDefecto();
    const fichaExistente = !!producto.nutricional;
    const valor = campo => fichaExistente ? (producto[campo] ?? defecto[campo]) : (producto[campo] || defecto[campo]);
    const nutricional = fichaExistente ? producto.nutricional : defecto.nutricional;
    const idiomas = ['ES', 'PT', 'FR', 'EN'];
    const nutrientes = [
        ['energiaKJ', 'Energía (kJ)'], ['energiaKcal', 'Energía (kcal)'],
        ['grasas', 'Grasas (g)'], ['grasasSaturadas', 'Grasas saturadas (g)'],
        ['hidratos', 'Hidratos (g)'], ['azucares', 'Azúcares (g)'],
        ['proteinas', 'Proteínas (g)'], ['sal', 'Sal (g)']
    ];
    const estiloTextarea = 'width: 100%; padding: 8px 12px; border: 1px solid #ddd; border-radius: 6px; box-sizing: border-box; resize: vertical; font: inherit;';
    const camposIdioma = (prefijo, titulo) => `
        <h4 style="margin: 15px 0 10px; color: var(--secondary);">${titulo}</h4>
        <div class="form-row">${idiomas.map(idioma => {
            const campo = prefijo + idioma;
            return `<div class="form-group"><label for="ficha-${campo}">${idioma}</label><textarea id="ficha-${campo}" rows="3" style="${estiloTextarea}">${escaparHTML(valor(campo))}</textarea></div>`;
        }).join('')}</div>`;

    cerrarModalFichaTecnica();
    const div = document.createElement('div');
    div.innerHTML = `
        <div id="modal-ficha-tecnica" role="dialog" aria-modal="true" aria-labelledby="ficha-titulo" style="position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box;">
            <div style="background: white; padding: 25px; border-radius: 10px; max-width: 900px; width: 100%; max-height: 90vh; overflow-y: auto; box-sizing: border-box; box-shadow: 0 4px 20px rgba(0,0,0,0.3);">
                <h3 id="ficha-titulo" style="margin: 0 0 15px; color: var(--secondary);">📋 Ficha técnica: ${escaparHTML(producto.nombre)}</h3>
                ${!fichaExistente ? '<p style="background: #FFF3E0; padding: 10px; border-radius: 4px;">⚠️ Se muestran valores predeterminados. Revísalos y adáptalos a este producto antes de guardar.</p>' : ''}
                <form id="form-ficha-tecnica" novalidate>
                    <div class="form-row">
                        <div class="form-group"><label for="ficha-pesoNeto">Peso neto</label><input id="ficha-pesoNeto" type="text" value="${escaparHTML(valor('pesoNeto'))}"></div>
                        <div class="form-group"><label for="ficha-formato">Formato</label><input id="ficha-formato" type="text" value="${escaparHTML(valor('formato'))}"></div>
                    </div>
                    ${camposIdioma('ingredientes', '🥣 Ingredientes')}
                    ${camposIdioma('alergenos', '⚠️ Alérgenos')}
                    <h4 style="margin: 15px 0 10px; color: var(--secondary);">📊 Valores nutricionales por 100 g</h4>
                    <div class="form-row">${nutrientes.map(([campo, etiqueta]) => `
                        <div class="form-group"><label for="ficha-${campo}">${etiqueta} *</label><input id="ficha-${campo}" type="text" inputmode="decimal" value="${escaparHTML(String(nutricional[campo] ?? ''))}" required></div>
                    `).join('')}</div>
                    <div class="flex gap-10" style="margin-top: 20px; justify-content: flex-end; flex-wrap: wrap;">
                        <button class="btn btn-secondary" type="button" onclick="cerrarModalFichaTecnica()">❌ Cancelar</button>
                        <button class="btn btn-primary" type="submit">💾 Guardar</button>
                    </div>
                </form>
            </div>
        </div>`;
    document.body.appendChild(div.firstElementChild);
    document.getElementById('form-ficha-tecnica').addEventListener('submit', event => {
        event.preventDefault();
        guardarFichaTecnicaProducto(id, nutrientes);
    });
    document.getElementById('ficha-pesoNeto').focus();
}

function cerrarModalFichaTecnica() {
    document.getElementById('modal-ficha-tecnica')?.remove();
}

async function guardarFichaTecnicaProducto(id, nutrientes) {
    const nutricional = {};
    for (const [campo, etiqueta] of nutrientes) {
        const input = document.getElementById(`ficha-${campo}`);
        const texto = input.value.trim();
        const numero = Number(texto.replace(',', '.'));
        if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(texto) || !Number.isFinite(numero)) {
            mostrarNotificacion(`❌ ${etiqueta}: introduce un número válido mayor o igual que 0`, 'error');
            input.focus();
            return;
        }
        nutricional[campo] = numero;
    }

    const datos = cargarDatos();
    const producto = (datos.productos || []).find(p => p.id === id);
    if (!producto) {
        mostrarNotificacion('❌ Producto no encontrado', 'error');
        return;
    }
    const campos = ['pesoNeto', 'formato', ...['ingredientes', 'alergenos'].flatMap(prefijo => ['ES', 'PT', 'FR', 'EN'].map(idioma => prefijo + idioma))];
    campos.forEach(campo => { producto[campo] = document.getElementById(`ficha-${campo}`).value.trim(); });
    producto.nutricional = { ...producto.nutricional, ...nutricional };

    const boton = document.querySelector('#form-ficha-tecnica button[type="submit"]');
    boton.disabled = true;
    try {
        await guardarDatos(datos);
        cerrarModalFichaTecnica();
        renderizarProductos();
        mostrarNotificacion('✅ Ficha técnica actualizada', 'success');
    } catch (error) {
        console.error('Error al guardar la ficha técnica:', error);
        mostrarNotificacion('❌ No se pudo guardar la ficha técnica', 'error');
        boton.disabled = false;
    }
}
