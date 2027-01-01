/**
 * ============================================================
 * MÓDULO: IMPORTACIÓN DE CAMPOS PRESTASHOP (CSV de productos)
 * ============================================================
 * Solo rellena idPrestaShop, referenciaPrestaShop y
 * precioPrestaShopSinImpuestos, y siempre tras revisión manual.
 */

// Cruce revisado: nombre en la app → ID de PrestaShop. "duda" obliga a marcarlo a mano.
const CRUCE_PRESTASHOP = {
    'Pizza Single': { id: 54 },
    'Pizza Pequeña 165': { id: 62 },
    'Pizza Pequeña Ametller': { id: 71 },
    'Pizza Mediana': { id: 66 },
    'Pizza Mediana 32': { id: 60 },
    'Pizza Mediana 35': { id: 68 },
    'Pizza Allargata Pequeña': { id: 67 },
    'Pizza Allargata Mediana': { id: 58 },
    'Pizza Mediana 28': { id: 84 },
    'Pizza Grande': { id: 57 },
    'Pizza Cuadrada': { id: 69 },
    'Pizza Mediana Refinatta': { id: 65 },
    'Pinsa Focaccia Pequeña': { id: 87, duda: 'PrestaShop solo indica "Pinsa 25x14cm"' },
    'Pizza Pequeña 190': { id: 83, duda: 'En PrestaShop es "Mediana 190 (28cm)"' },
    'Panecillos': { id: 81, duda: 'Es un artículo "SP"' },
    'Pizza Grande Americana': { id: 64 },
    'Pizza Grande Refinatta': { id: 53 },
    'Pizza Mediana Americana': { id: 55 },
    'Pizza Pequeña Americana': { id: 63 },
    'Piadina': { id: 88 }
};

let catalogoPrestaShop = [];

function analizarCSVPrestaShop(texto) {
    const filas = [];
    let fila = [];
    let campo = '';
    let entreComillas = false;
    const contenido = String(texto).replace(/^\uFEFF/, '');
    for (let i = 0; i < contenido.length; i++) {
        const c = contenido[i];
        if (entreComillas) {
            if (c !== '"') campo += c;
            else if (contenido[i + 1] === '"') { campo += '"'; i++; }
            else entreComillas = false;
        } else if (c === '"' && !campo.trim()) {
            campo = '';
            entreComillas = true;
        } else if (c === ';') {
            fila.push(campo);
            campo = '';
        } else if (c === '\n') {
            filas.push([...fila, campo]);
            fila = [];
            campo = '';
        } else if (c !== '\r') {
            campo += c;
        }
    }
    filas.push([...fila, campo]);

    const cabeceras = filas.shift().map(c => c.trim());
    const columnas = ['Product ID', 'Nombre', 'Referencia', 'Precio (imp. excl.)'].map(nombre => {
        const indice = cabeceras.indexOf(nombre);
        if (indice < 0) throw new Error(`Falta la columna "${nombre}" en el CSV`);
        return indice;
    });

    return filas.filter(f => f.some(c => c.trim())).map(f => {
        const [id, nombre, referencia, precio] = columnas.map(i => (f[i] || '').trim());
        const { campos, error } = leerCamposPrestaShop(id, referencia, precio);
        if (error || campos.idPrestaShop === null) throw new Error(`Fila no válida en el CSV: "${nombre || id}"`);
        return { nombre, ...campos };
    });
}

function proponerCrucePrestaShop(productos, catalogo) {
    return productos.map(producto => {
        const cruce = CRUCE_PRESTASHOP[producto.nombre];
        const existe = cruce && catalogo.some(p => p.idPrestaShop === cruce.id);
        return {
            producto,
            idPropuesto: existe ? cruce.id : null,
            duda: existe ? cruce.duda || '' : ''
        };
    });
}

// Devuelve la lista de productos resultante sin modificar la original.
function calcularImportacionPrestaShop(productos, catalogo, selecciones) {
    return productos.map(producto => {
        const seleccion = selecciones.find(s => s.productoId === producto.id);
        const origen = seleccion && catalogo.find(p => p.idPrestaShop === seleccion.idPrestaShop);
        if (!origen) return producto;
        const { nombre, ...campos } = origen;
        return { ...producto, ...campos };
    });
}

async function abrirImportacionPrestaShop(input) {
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;
    try {
        catalogoPrestaShop = analizarCSVPrestaShop(await archivo.text());
    } catch (error) {
        mostrarNotificacion(`❌ ${error.message}`, 'error');
        return;
    }

    const filas = proponerCrucePrestaShop(cargarDatos().productos, catalogoPrestaShop).map(({ producto, idPropuesto, duda }) => {
        const opciones = catalogoPrestaShop.map(p => `
            <option value="${p.idPrestaShop}" ${p.idPrestaShop === idPropuesto ? 'selected' : ''}>
                ${p.idPrestaShop} · ${escaparHTML(p.referenciaPrestaShop || 'sin ref.')} · ${p.precioPrestaShopSinImpuestos ?? '—'} € · ${escaparHTML(p.nombre)}
            </option>`).join('');
        return `
            <tr data-producto-id="${producto.id}">
                <td><input type="checkbox" aria-label="Importar ${escaparHTML(producto.nombre)}" ${idPropuesto && !duda ? 'checked' : ''}></td>
                <td><strong>${escaparHTML(producto.nombre)}</strong>${duda ? `<br><small style="color: var(--warning);">⚠️ Revisar: ${escaparHTML(duda)}</small>` : ''}</td>
                <td><select style="max-width: 480px;"><option value="">— Sin coincidencia —</option>${opciones}</select></td>
                <td style="font-size: 0.8rem;">${resumenPrestaShop(producto)}</td>
            </tr>`;
    }).join('');

    cerrarImportacionPrestaShop();
    const div = document.createElement('div');
    div.innerHTML = `
        <div id="modal-prestashop" role="dialog" aria-modal="true" aria-labelledby="prestashop-titulo" style="position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box;">
            <div style="background: white; padding: 25px; border-radius: 10px; max-width: 1100px; width: 100%; max-height: 90vh; overflow: auto; box-sizing: border-box;">
                <h3 id="prestashop-titulo">Revisar coincidencias con PrestaShop</h3>
                <p>Solo se actualizan las filas marcadas y solo los tres campos de PrestaShop. No se guarda nada hasta pulsar «Aplicar».</p>
                <div class="tabla-container">
                    <table>
                        <thead><tr><th>Importar</th><th>Producto app</th><th>Producto PrestaShop</th><th>Actual</th></tr></thead>
                        <tbody>${filas}</tbody>
                    </table>
                </div>
                <div class="flex gap-10" style="margin-top: 20px; justify-content: flex-end;">
                    <button class="btn btn-secondary" type="button" onclick="cerrarImportacionPrestaShop()">❌ Cancelar</button>
                    <button class="btn btn-primary" type="button" onclick="aplicarImportacionPrestaShop()">✅ Aplicar</button>
                </div>
            </div>
        </div>`;
    document.body.appendChild(div.firstElementChild);
}

function cerrarImportacionPrestaShop() {
    document.getElementById('modal-prestashop')?.remove();
}

async function aplicarImportacionPrestaShop() {
    const selecciones = [...document.querySelectorAll('#modal-prestashop tbody tr')]
        .filter(fila => fila.querySelector('input').checked && fila.querySelector('select').value)
        .map(fila => ({
            productoId: Number(fila.dataset.productoId),
            idPrestaShop: Number(fila.querySelector('select').value)
        }));
    if (selecciones.length === 0) {
        mostrarNotificacion('❌ No hay ninguna fila marcada con coincidencia', 'error');
        return;
    }

    const datos = cargarDatos();
    const productos = calcularImportacionPrestaShop(datos.productos, catalogoPrestaShop, selecciones);
    const idsRepetidos = idsPrestaShopRepetidos(productos);
    if (idsRepetidos.length) {
        mostrarNotificacion(`❌ ID PrestaShop repetido: ${idsRepetidos.join(', ')}`, 'error');
        return;
    }
    const referencias = referenciasPrestaShopRepetidas(productos);
    const aviso = referencias.length ? `⚠️ Referencias duplicadas: ${referencias.join(', ')}.\n` : '';
    if (!confirm(`${aviso}¿Actualizar los campos PrestaShop de ${selecciones.length} productos?`)) return;

    datos.productos = productos;
    // Si falla, guardarDatos ya muestra el error.
    if (!await guardarDatos(datos)) return;
    cerrarImportacionPrestaShop();
    renderizarProductos();
    mostrarNotificacion(`✅ ${selecciones.length} productos actualizados`, 'success');
}
