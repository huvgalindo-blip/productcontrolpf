/**
 * ============================================================
 * MÓDULO: PRODUCCIÓN (v4.6 - Control de errores de fecha)
 * ============================================================
 */

let fechaActualProduccion = null;

function obtenerProduccionDia(datos, fecha) {
    if (!datos.produccion) datos.produccion = {}; // Prevención
    if (!datos.produccion[fecha]) {
        datos.produccion[fecha] = {
            inventarioInicial: {},
            horasTrabajadas: 0,
            pedidos: []
        };
    }
    return datos.produccion[fecha];
}

function buscarOrdenAmasadoPorFechaUsoSeguro(datos, fecha) {
    if (typeof buscarOrdenAmasadoPorFechaUso === 'function') {
        return buscarOrdenAmasadoPorFechaUso(datos, fecha);
    }
    const ordenes = datos.ordenesAmasado || {};
    for (const k in ordenes) {
        if (ordenes[k].fechaUso === fecha && ordenes[k].aplicadoAProduccion) {
            return ordenes[k];
        }
    }
    return null;
}

function inicializarInventario(datos, fecha) {
    const produccion = obtenerProduccionDia(datos, fecha);
    if (!produccion.inventarioInicial) {
        produccion.inventarioInicial = {};
    }
    return produccion.inventarioInicial;
}

function calcularVentasDiarias(pedidos) {
    const ventas = {};
    if (!Array.isArray(pedidos)) return ventas;
    pedidos.forEach(p => {
        if (p.productos && typeof p.productos === 'object') {
            Object.keys(p.productos).forEach(n => {
                const c = parseFloat(p.productos[n]) || 0;
                if (c > 0) ventas[n] = (ventas[n] || 0) + c;
            });
        }
    });
    return ventas;
}

function calcularEtiquetasPorPais(pedidos, clientes, catalogoProductos) {
    const resumen = new Map();
    pedidos.forEach(pedido => {
        const cliente = clientes.find(c => c.id === pedido.clienteId);
        const pais = cliente?.pais || 'España';
        Object.entries(pedido.productos || {}).forEach(([producto, valor]) => {
            const cantidad = parseFloat(valor) || 0;
            if (cantidad <= 0) return;
            if (!resumen.has(pais)) resumen.set(pais, new Map());
            const productos = resumen.get(pais);
            productos.set(producto, (productos.get(producto) || 0) + cantidad);
        });
    });
    resumen.forEach(productos => {
        productos.forEach((unidades, nombre) => {
            const producto = catalogoProductos.find(p => p.nombre === nombre);
            productos.set(nombre, {
                unidades,
                etiquetas: Math.ceil(unidades / obtenerUnidadesPorPaquete(producto))
            });
        });
    });
    return resumen;
}

function calcularTotalPedido(productos) {
    let total = 0;
    if (productos && typeof productos === 'object') {
        Object.keys(productos).forEach(n => {
            total += parseFloat(productos[n]) || 0;
        });
    }
    return total;
}

// ============================================================
// 3.1 STOCK DE BOLAS
// ============================================================

function fechaAISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
}

function desplazarFecha(fecha, dias) {
    const [y, m, d] = fecha.split('-').map(Number);
    return fechaAISO(new Date(y, m - 1, d + dias));
}

// Último día anterior (no necesariamente el inmediato: fines de semana, festivos...)
// con stock real introducido.
function buscarStockRealAnterior(datos, fecha, maxDias = 60) {
    for (let i = 1; i <= maxDias; i++) {
        const f = desplazarFecha(fecha, -i);
        const real = datos.produccion?.[f]?.stockRealBolas;
        if (real && Object.keys(real).length > 0) return { ...real };
    }
    return null;
}

// Suma el stock real arrastrado una sola vez (bandera stockArrastrado).
function aplicarArrastreStockReal(datos, fecha, stockBase) {
    const stock = { ...(stockBase || {}) };
    const real = buscarStockRealAnterior(datos, fecha);
    if (!real) return { stock, arrastrado: false };
    Object.keys(real).forEach(tipo => {
        stock[tipo] = (stock[tipo] || 0) + (parseInt(real[tipo]) || 0);
    });
    return { stock, arrastrado: true };
}

function obtenerStockBolasInicial(datos, fecha) {
    const produccion = obtenerProduccionDia(datos, fecha);

    if (produccion.inventarioBolas && (produccion.stockArrastrado || Object.keys(produccion.inventarioBolas).length > 0)) {
        if (!produccion.stockArrastrado) {
            const r = aplicarArrastreStockReal(datos, fecha, produccion.inventarioBolas);
            produccion.stockArrastrado = true;
            if (r.arrastrado) produccion.inventarioBolas = r.stock;
            guardarDatos(datos);
        }
        return { ...produccion.inventarioBolas };
    }

    const ordenAmasado = buscarOrdenAmasadoPorFechaUsoSeguro(datos, fecha);
    if (ordenAmasado && typeof obtenerStockBolasDeOrden === 'function') {
        const r = aplicarArrastreStockReal(datos, fecha, obtenerStockBolasDeOrden(ordenAmasado));
        produccion.inventarioBolas = r.stock;
        produccion.inventarioDesdeAmasado = true;
        produccion.stockArrastrado = true;
        guardarDatos(datos);
        return { ...r.stock };
    }

    // Sin amasado: el stock real del último día con dato; si no hay, se mantiene el comportamiento anterior.
    const real = aplicarArrastreStockReal(datos, fecha, {});
    if (real.arrastrado) {
        produccion.inventarioBolas = real.stock;
        produccion.stockArrastrado = true;
        guardarDatos(datos);
        return { ...real.stock };
    }

    const prodAnt = datos.produccion[desplazarFecha(fecha, -1)];
    if (prodAnt && prodAnt.inventarioBolas) {
        produccion.inventarioBolas = { ...prodAnt.inventarioBolas };
        guardarDatos(datos);
        return { ...produccion.inventarioBolas };
    }

    return {};
}

function recalcularStocksFecha(fecha) {
    if (!confirm('⚠️ ¿Recalcular los stocks de esta fecha? Esto no afecta a días anteriores ni a conteos futuros.')) return;

    const datos = cargarDatos();
    const produccion = obtenerProduccionDia(datos, fecha);
    const orden = buscarOrdenAmasadoPorFechaUsoSeguro(datos, fecha);
    if (orden && typeof obtenerStockBolasDeOrden !== 'function') {
        mostrarNotificacion('❌ No se puede calcular el stock de la orden de amasado', 'error');
        return;
    }

    const base = orden ? obtenerStockBolasDeOrden(orden) : {};
    produccion.inventarioBolas = aplicarArrastreStockReal(datos, fecha, base).stock;
    produccion.stockArrastrado = true;
    if (orden) {
        produccion.inventarioDesdeAmasado = true;
    } else {
        delete produccion.inventarioDesdeAmasado;
    }

    guardarDatos(datos);
    renderizarProduccion(fecha);
    mostrarNotificacion('✅ Stocks recalculados', 'success');
}

function actualizarStockRealBola(fecha, tipo, valor) {
    const datos = cargarDatos();
    const produccion = obtenerProduccionDia(datos, fecha);
    if (!produccion.stockRealBolas) produccion.stockRealBolas = {};
    if (valor === '' || valor === null || valor === undefined) {
        delete produccion.stockRealBolas[tipo];
    } else {
        produccion.stockRealBolas[tipo] = Math.max(0, parseInt(valor) || 0);
    }
    guardarDatos(datos);
    renderizarProduccion(fecha);
}

function calcularMerma(fila, stockReal) {
    if (stockReal === undefined || stockReal === null || stockReal === '') return null;
    const uds = fila.restante - stockReal;
    const pct = fila.inicial > 0 ? (uds / fila.inicial) * 100 : 0;
    return { uds, pct };
}

function calcularResumenSemanalMermas(datos, fecha) {
    const [y, m, d] = fecha.split('-').map(Number);
    const dow = (new Date(y, m - 1, d).getDay() + 6) % 7; // lunes = 0
    const lunes = desplazarFecha(fecha, -dow);
    const acum = {};

    for (let i = 0; i < 7; i++) {
        const f = desplazarFecha(lunes, i);
        const prod = datos.produccion?.[f];
        if (!prod || !prod.inventarioBolas) continue;
        const consumo = calcularConsumoBolas(datos, f);
        Object.keys(prod.inventarioBolas).forEach(tipo => {
            const ini = prod.inventarioBolas[tipo] || 0;
            const con = consumo[tipo] || 0;
            const a = acum[tipo] || (acum[tipo] = { tipo, inicial: 0, consumido: 0, merma: 0, sumaPct: 0, diasMerma: 0 });
            a.inicial += ini;
            a.consumido += con;
            const mm = calcularMerma({ inicial: ini, restante: ini - con }, prod.stockRealBolas?.[tipo]);
            if (mm) {
                a.merma += mm.uds;
                a.sumaPct += mm.pct;
                a.diasMerma++;
            }
        });
    }

    return {
        desde: lunes,
        hasta: desplazarFecha(lunes, 6),
        filas: Object.values(acum)
            .map(a => ({ ...a, pctMedio: a.diasMerma ? a.sumaPct / a.diasMerma : null }))
            .sort((a, b) => a.tipo.localeCompare(b.tipo))
    };
}

function colorMerma(mm) {
    if (!mm) return '';
    if (mm.uds < 0) return 'color: var(--error); font-weight: bold;';
    if (mm.pct > 10) return 'color: #E65100; font-weight: bold;';
    return 'color: var(--success); font-weight: bold;';
}

function calcularConsumoBolas(datos, fecha) {
    const produccion = obtenerProduccionDia(datos, fecha);
    const consumo = {};
    const ventas = calcularVentasDiarias(produccion.pedidos);
    const nombres = new Set(Object.keys(ventas));
    datos.productos.forEach(producto => {
        const producidas = produccion.productosProducidos?.[producto.id];
        if (producidas !== undefined) nombres.add(producto.nombre);
    });
    nombres.forEach(nombre => {
        const producto = datos.productos.find(p => p.nombre === nombre);
        const tipo = producto?.tipoBola;
        if (!tipo) return;
        const cantidad = produccion.productosProducidos?.[producto.id] ?? ventas[nombre] ?? 0;
        consumo[tipo] = (consumo[tipo] || 0) + cantidad;
    });

    return consumo;
}

function calcularEstadoStockBolas(datos, fecha) {
    const inicial = obtenerStockBolasInicial(datos, fecha);
    const consumo = calcularConsumoBolas(datos, fecha);
    const tipos = new Set([
        ...Object.keys(inicial), ...Object.keys(consumo),
        ...Object.keys(datos.produccion[fecha].stockRealBolas || {})
    ]);

    const resultado = [];
    tipos.forEach(tipo => {
        const ini = inicial[tipo] || 0;
        const con = consumo[tipo] || 0;
        const rest = ini - con;
        resultado.push({
            tipo,
            inicial: ini,
            consumido: con,
            restante: rest,
            deficit: rest < 0
        });
    });

    resultado.sort((a, b) => {
        if (a.deficit !== b.deficit) return a.deficit ? -1 : 1;
        return a.tipo.localeCompare(b.tipo);
    });

    return resultado;
}

// La apertura se deriva del último recuento, sin acumularla en datos persistidos.
function obtenerStockProductosInicial(datos, fecha) {
    for (let i = 1; i <= 60; i++) {
        const fechaOrigen = desplazarFecha(fecha, -i);
        const stock = datos.produccion?.[fechaOrigen]?.stockRealProductos;
        if (stock && Object.keys(stock).length > 0) {
            return { stock: { ...stock }, fechaOrigen };
        }
    }
    return { stock: {}, fechaOrigen: null };
}

function calcularEstadoStockProductos(datos, fecha) {
    const produccion = datos.produccion?.[fecha] || {};
    const inicial = obtenerStockProductosInicial(datos, fecha);
    const ventas = calcularVentasDiarias(produccion.pedidos);
    const filas = (datos.productos || [])
        .filter(p => p.activo || inicial.stock[p.id] !== undefined ||
            produccion.productosProducidos?.[p.id] !== undefined ||
            produccion.stockRealProductos?.[p.id] !== undefined || ventas[p.nombre] > 0)
        .map(p => {
            const producidas = produccion.productosProducidos?.[p.id];
            const vendidas = ventas[p.nombre] || 0;
            const stockInicial = inicial.fechaOrigen && inicial.stock[p.id] === undefined
                ? null : (inicial.stock[p.id] || 0);
            const restante = producidas === undefined || stockInicial === null
                ? null : stockInicial + producidas - vendidas;
            const stockReal = produccion.stockRealProductos?.[p.id];
            const merma = restante === null || stockReal == null
                ? null
                : {
                    uds: restante - stockReal,
                    pct: producidas > 0 ? (restante - stockReal) / producidas * 100 : null
                };
            return { producto: p, stockInicial, producidas, vendidas, restante, stockReal, merma };
        });
    return { ...inicial, filas };
}

function actualizarCantidadProducto(fecha, productoId, valor, campo) {
    const datos = cargarDatos();
    const produccion = obtenerProduccionDia(datos, fecha);
    if (valor !== '' && (!/^\d+$/.test(String(valor)) || !Number.isSafeInteger(Number(valor)))) {
        mostrarNotificacion('⚠️ Introduce un número entero no negativo', 'warning');
        renderizarProduccion(fecha);
        return;
    }
    if (!produccion[campo]) produccion[campo] = {};
    if (valor === '') {
        delete produccion[campo][productoId];
    } else {
        produccion[campo][productoId] = Number(valor);
    }
    guardarDatos(datos);
    renderizarProduccion(fecha);
}

function actualizarStockRealProducto(fecha, productoId, valor) {
    actualizarCantidadProducto(fecha, productoId, valor, 'stockRealProductos');
}

function actualizarProductosProducidos(fecha, productoId, valor) {
    actualizarCantidadProducto(fecha, productoId, valor, 'productosProducidos');
}

function calcularResumenSemanalProductos(datos, fecha) {
    const [y, m, d] = fecha.split('-').map(Number);
    const dow = (new Date(y, m - 1, d).getDay() + 6) % 7;
    const desde = desplazarFecha(fecha, -dow);
    const acumulado = new Map();
    for (let i = 0; i < 7; i++) {
        const dia = desplazarFecha(desde, i);
        if (!datos.produccion?.[dia]) continue;
        calcularEstadoStockProductos(datos, dia).filas.forEach(fila => {
            if (fila.producidas === undefined && fila.vendidas === 0 && fila.stockReal === undefined) return;
            const id = fila.producto.id;
            if (!acumulado.has(id)) {
                acumulado.set(id, { nombre: fila.producto.nombre, producidas: 0, vendidas: 0, merma: 0, diasMerma: 0, sumaPct: 0, diasPct: 0, incompleto: false });
            }
            const total = acumulado.get(id);
            total.producidas += fila.producidas || 0;
            total.vendidas += fila.vendidas;
            if (fila.producidas === undefined || fila.merma === null) total.incompleto = true;
            if (fila.merma) {
                total.merma += fila.merma.uds;
                total.diasMerma++;
                if (fila.merma.pct !== null) {
                    total.sumaPct += fila.merma.pct;
                    total.diasPct++;
                }
            }
        });
    }
    return {
        desde,
        hasta: desplazarFecha(desde, 6),
        filas: Array.from(acumulado.values()).sort((a, b) => a.nombre.localeCompare(b.nombre))
    };
}

// ============================================================
// 4. RENDERIZADO COMPLETO
// ============================================================

function renderizarProduccion(fechaParam) {
    const container = document.getElementById('vista-container');
    container.innerHTML = '<div class="loading">Cargando producción...</div>';

    setTimeout(() => {
        try {
            const datos = cargarDatos();
            
            const fecha = fechaParam
                || fechaActualProduccion
                || document.getElementById('fecha-produccion')?.value
                || obtenerFechaActual();
                
            fechaActualProduccion = fecha;

            // CONTROL DE ERRORES: Aseguramos que las estructuras existen
            if (!datos) throw new Error("No se han podido cargar los datos.");
            if (!datos.produccion) datos.produccion = {};
            if (!datos.produccion[fecha]) {
                datos.produccion[fecha] = {
                    inventarioInicial: {},
                    horasTrabajadas: 0,
                    pedidos: []
                };
            }

            const produccion = obtenerProduccionDia(datos, fecha);
            const productosActivos = obtenerProductosActivos(datos);
            const clientesActivos = obtenerClientesActivos(datos);

            inicializarInventario(datos, fecha);

            const ordenAmasado = buscarOrdenAmasadoPorFechaUsoSeguro(datos, fecha);
            const esInventarioAmasado = produccion.inventarioDesdeAmasado || !!ordenAmasado;

            const ventasDiarias = calcularVentasDiarias(produccion.pedidos);
            const etiquetasPorPais = calcularEtiquetasPorPais(produccion.pedidos, datos.clientes, datos.productos);
            const estadoBolas = calcularEstadoStockBolas(datos, fecha);
            const resumenMermas = calcularResumenSemanalMermas(datos, fecha);
            const estadoProductos = calcularEstadoStockProductos(datos, fecha);
            const resumenProductos = calcularResumenSemanalProductos(datos, fecha);
            const hayDeficit = estadoBolas.some(f => f.deficit);

            const totalPedidos = produccion.pedidos.length;
            const pedidosFinalizados = produccion.pedidos.filter(p => p.finalizado).length;
            const unidadesProducidas = sumaValores(ventasDiarias);

            let html = `
                <div class="vista active">
                    <div class="vista-header">
                        <div>
                            <h2>📋 Producción Diaria</h2>
                            <span class="subtitle">${formatearFechaLarga(fecha)}</span>
                            ${esInventarioAmasado ? `<span style="background: #d4edda; padding: 2px 10px; border-radius: 12px; font-size: 0.8rem; color: #155724; margin-left: 10px;">📦 Inventario desde Amasado</span>` : ''}
                        </div>
                        <div class="flex gap-10">
                            <input type="date" id="fecha-produccion" value="${fecha}" onchange="cambiarFechaProduccion(this.value)">
                            <button class="btn btn-secondary btn-sm" onclick="irDiaAnterior()" title="Día anterior">◀</button>
                            <button class="btn btn-secondary btn-sm" onclick="irDiaSiguiente()" title="Día siguiente">▶</button>
                            <button class="btn btn-primary btn-sm" onclick="irHoy()" title="Ir a hoy">Hoy</button>
                            <button class="btn btn-success btn-sm" onclick="irDiaAmasado()" title="Ir a la fecha de uso del amasado" style="background: #28a745;">🔄 Amasado</button>
                        </div>
                    </div>

                    ${hayDeficit ? `
                        <div style="margin-bottom: 20px; padding: 15px; background: #FFEBEE; border-left: 4px solid var(--error); border-radius: 8px; color: #C62828;">
                            <strong>⚠️ ALERTA DE STOCK:</strong> Te has pasado de las bolas disponibles. 
                            Revisa los pedidos, ya que no hay suficiente masa para producir todo lo solicitado.
                        </div>
                    ` : ''}

                    <div class="tabla-container">
                        <div class="flex-between mb-10">
                            <span><strong>${productosActivos.length}</strong> productos activos</span>
                            <div>
                                <button class="btn btn-primary btn-sm" onclick="añadirFilaPedido()">➕ Añadir fila</button>
                                <button class="btn btn-secondary btn-sm" onclick="limpiarPedidosFinalizados()" style="margin-left: 5px;">🧹 Limpiar finalizados</button>
                                <button class="btn btn-danger btn-sm" onclick="limpiarProduccionDePrueba()" style="margin-left: 5px;">🧹 Limpiar producción de prueba</button>
                            </div>
                        </div>
                        <table id="tabla-pedidos">
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Cliente</th>
                                    ${productosActivos.map(p => `<th title="${escaparHTML(p.nombre)}">${escaparHTML(p.nombre)}</th>`).join('')}
                                    <th>Total</th>
                                    <th>Finalizado</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
            `;

            if (produccion.pedidos.length === 0) {
                html += `
                    <tr>
                        <td colspan="${productosActivos.length + 4}" class="text-center" style="padding: 30px; color: #999;">
                            No hay pedidos registrados para este día
                        </td>
                    </tr>
                `;
            } else {
                produccion.pedidos.forEach((pedido, index) => {
                    const totalPedido = calcularTotalPedido(pedido.productos);
                    const finalizado = pedido.finalizado || false;
                    const clienteObj = datos.clientes.find(c => c.id === pedido.clienteId);
                    
                    let catColor = '#f5f5f5';
                    let catTextColor = '#333';
                    if (clienteObj) {
                        if (clienteObj.categoria === 'Envío 24 horas') { catColor = '#E3F2FD'; catTextColor = '#1565C0'; }
                        if (clienteObj.categoria === 'Envío refrigerado - congelado') { catColor = '#E0F7FA'; catTextColor = '#00695C'; }
                        if (clienteObj.categoria === 'Distribución propia') { catColor = '#FFF3E0'; catTextColor = '#E65100'; }
                    }

                    const catHTML = clienteObj && clienteObj.categoria 
                        ? `<div style="font-size: 0.7rem; margin-top: 4px;"><span style="background: ${catColor}; color: ${catTextColor}; padding: 2px 6px; border-radius: 4px; white-space: nowrap;">${escaparHTML(clienteObj.categoria)}</span></div>` 
                        : '';

                    html += `
                        <tr class="${finalizado ? 'finalizado' : ''}" data-fila-index="${index}">
                            <td>${index + 1}</td>
                            <td>
                                <select class="cliente-select" data-index="${index}" onchange="actualizarPedido(${index})">
                                    <option value="">Seleccionar cliente</option>
                                    ${clientesActivos.map(c => `
                                        <option value="${c.id}" ${c.id === pedido.clienteId ? 'selected' : ''}>
                                            ${escaparHTML(c.codigo)} - ${escaparHTML(c.nombre)}
                                        </option>
                                    `).join('')}
                                </select>
                                ${catHTML}
                            </td>
                            ${productosActivos.map(p => `
                                <td>
                                    <input type="number" min="0" step="1"
                                           class="cantidad-input"
                                           data-index="${index}"
                                           data-producto="${escaparHTML(p.nombre)}"
                                           value="${pedido.productos?.[p.nombre] || 0}"
                                           onchange="actualizarPedido(${index})">
                                </td>
                            `).join('')}
                            <td class="total-cell" data-total-index="${index}">${totalPedido}</td>
                            <td>
                                <input type="checkbox" class="finalizado-check"
                                       data-index="${index}"
                                       ${finalizado ? 'checked' : ''}
                                       onchange="actualizarPedido(${index})">
                            </td>
                            <td>
                                <button class="btn btn-danger btn-sm" onclick="eliminarFilaPedido(${index})" title="Eliminar fila">🗑️</button>
                                <button class="btn btn-secondary btn-sm" onclick="duplicarFilaPedido(${index})" title="Duplicar fila" style="margin-left: 5px;">📋</button>
                            </td>
                        </tr>
                    `;
                });
            }

            html += `
                            </tbody>
                        </table>
                    </div>

                    <div class="vista-header" style="margin-top: 10px;">
                        <h3>📦 Inventario (Solo productos con pedidos)</h3>
                    </div>
                    <div class="tabla-container">
                        <table id="tabla-inventario">
                            <thead>
                                <tr>
                                    <th>Producto</th>
                                    <th>Unidades pedidas</th>
                                </tr>
                            </thead>
                            <tbody>
            `;

            const productosConPedidos = Object.keys(ventasDiarias).filter(prod => ventasDiarias[prod] > 0);

            if (productosConPedidos.length === 0) {
                html += `
                    <tr>
                        <td colspan="2" class="text-center" style="padding: 20px; color: #999;">
                            No hay productos pedidos todavía. Añade un pedido arriba.
                        </td>
                    </tr>
                `;
            } else {
                productosConPedidos.forEach(nombre => {
                    const cant = ventasDiarias[nombre];
                    html += `
                        <tr>
                            <td><strong>${escaparHTML(nombre)}</strong></td>
                            <td style="font-weight: bold; color: var(--primary); font-size: 1.1rem;">${cant} uds</td>
                        </tr>
                    `;
                });
            }

            html += `
                            </tbody>
                        </table>
                    </div>

                    <div class="vista-header" style="margin-top: 20px;">
                        <h3>🍕 Stock de Bolas</h3>
                        <button class="btn btn-secondary btn-sm" onclick="recalcularStocksFecha('${fecha}')">🔄 Recalcular stocks</button>
                    </div>
                    <div class="tabla-container">
                        <table id="tabla-stock-bolas">
                            <thead>
                                <tr>
                                    <th>Tipo Bola</th>
                                    <th>Inicial</th>
                                    <th>Consumido</th>
                                    <th>Restante</th>
                                    <th>Stock Real</th>
                                    <th>Merma (uds)</th>
                                    <th>Merma (%)</th>
                                </tr>
                            </thead>
                            <tbody>
            `;

            if (estadoBolas.length === 0) {
                html += `
                    <tr>
                        <td colspan="7" class="text-center" style="padding: 20px; color: #999;">
                            Sin stock de bolas para este día (aplica una orden de amasado)
                        </td>
                    </tr>
                `;
            } else {
                estadoBolas.forEach(fila => {
                    const colorFila = fila.deficit ? 'background: #FFEBEE;' : '';
                    const colorRestante = fila.deficit
                        ? 'color: var(--error); font-weight: bold; font-size: 1.1rem;'
                        : fila.restante === 0
                            ? 'color: var(--warning); font-weight: bold;'
                            : 'color: var(--success); font-weight: bold;';

                    const stockReal = produccion.stockRealBolas?.[fila.tipo];
                    const merma = calcularMerma(fila, stockReal);
                    const estiloMerma = colorMerma(merma);
                    const tipoAttr = escaparHTML(fila.tipo).replace(/'/g, '&#39;');

                    html += `
                        <tr style="${colorFila}">
                            <td><strong>${escaparHTML(fila.tipo)}</strong></td>
                            <td>${fila.inicial}</td>
                            <td>${fila.consumido}</td>
                            <td style="${colorRestante}">
                                ${fila.restante}
                                ${fila.deficit ? ' ⚠️ FALTAN BOLAS' : ''}
                            </td>
                            <td><input type="number" min="0" style="width: 80px;" value="${stockReal !== undefined ? stockReal : ''}" onchange="actualizarStockRealBola('${fecha}', '${tipoAttr}', this.value)"></td>
                            <td style="${estiloMerma}">${merma ? merma.uds : '—'}</td>
                            <td style="${estiloMerma}">${merma ? merma.pct.toFixed(1) + '%' : '—'}</td>
                        </tr>
                    `;
                });
            }

            html += `
                            </tbody>
                        </table>
                    </div>

                    <div class="vista-header" style="margin-top: 20px;">
                        <h3>🍕 Stock de Productos Terminados</h3>
                    </div>
                    <p class="subtitle">Indica las unidades producidas y el recuento real; las vendidas proceden de los pedidos.
                        ${estadoProductos.fechaOrigen
                            ? `Stock inicial: último recuento del ${formatearFecha(estadoProductos.fechaOrigen)}; no incluye movimientos posteriores sin recuento. Los productos sin contar tienen stock inicial desconocido.`
                            : 'Sin recuento anterior en los últimos 60 días: se supone stock inicial cero.'}
                    </p>
                    <div class="tabla-container">
                        <table id="tabla-stock-productos">
                            <thead><tr>
                                <th>Producto</th><th>Stock inicial</th><th>Producidas</th><th>Vendidas</th>
                                <th>Restante (Teórico)</th><th>Stock Real</th><th>Merma (uds)</th><th>Merma (%)</th>
                            </tr></thead>
                            <tbody>
                                ${estadoProductos.filas.length === 0
                                    ? '<tr><td colspan="8" class="text-center">Sin productos para este día</td></tr>'
                                    : estadoProductos.filas.map(fila => {
                                        const id = escaparHTML(String(fila.producto.id));
                                        const estilo = colorMerma(fila.merma);
                                        return `<tr>
                                            <td><strong>${escaparHTML(fila.producto.nombre)}</strong></td>
                                            <td>${fila.stockInicial ?? '—'}</td>
                                            <td><input type="number" min="0" step="1" style="width: 80px;" data-producto-id="${id}" value="${fila.producidas ?? ''}" onchange="actualizarProductosProducidos('${fecha}', this.dataset.productoId, this.value)"></td>
                                            <td>${fila.vendidas}</td>
                                            <td>${fila.restante ?? '—'}</td>
                                            <td><input type="number" min="0" step="1" style="width: 80px;" data-producto-id="${id}" value="${fila.stockReal ?? ''}" onchange="actualizarStockRealProducto('${fecha}', this.dataset.productoId, this.value)"></td>
                                            <td style="${estilo}">${fila.merma ? fila.merma.uds : '—'}</td>
                                            <td style="${estilo}">${fila.merma?.pct != null ? fila.merma.pct.toFixed(1) + '%' : '—'}</td>
                                        </tr>`;
                                    }).join('')}
                            </tbody>
                        </table>
                    </div>

                    <div class="vista-header" style="margin-top: 20px;">
                        <h3>📉 Resumen Semanal de Mermas de Productos</h3>
                        <span class="subtitle">${resumenProductos.desde} → ${resumenProductos.hasta}</span>
                    </div>
                    <p class="subtitle">* Datos incompletos: faltan unidades producidas o no se puede calcular la merma en algún día.</p>
                    <div class="tabla-container">
                        <table id="tabla-mermas-productos-semanal">
                            <thead><tr><th>Producto</th><th>Producidas</th><th>Vendidas</th><th>Merma (uds)</th><th>Merma media (%)</th></tr></thead>
                            <tbody>
                                ${resumenProductos.filas.length === 0
                                    ? '<tr><td colspan="5" class="text-center">Sin datos de productos esta semana</td></tr>'
                                    : resumenProductos.filas.map(fila => {
                                        const pct = fila.diasPct ? fila.sumaPct / fila.diasPct : null;
                                        const estilo = colorMerma(fila.diasMerma ? { uds: fila.merma, pct } : null);
                                        return `<tr>
                                            <td><strong>${escaparHTML(fila.nombre)}</strong>${fila.incompleto ? ' *' : ''}</td>
                                            <td>${fila.producidas}</td><td>${fila.vendidas}</td>
                                            <td style="${estilo}">${fila.diasMerma ? fila.merma : '—'}</td>
                                            <td style="${estilo}">${pct !== null ? pct.toFixed(1) + '%' : '—'}</td>
                                        </tr>`;
                                    }).join('')}
                            </tbody>
                        </table>
                    </div>

                    <div class="vista-header" style="margin-top: 20px;">
                        <h3>📉 Resumen Semanal de Mermas</h3>
                        <span class="subtitle">${resumenMermas.desde} → ${resumenMermas.hasta}</span>
                    </div>
                    <div class="tabla-container">
                        <table id="tabla-mermas-semanal">
                            <thead>
                                <tr>
                                    <th>Tipo Bola</th>
                                    <th>Iniciales</th>
                                    <th>Consumidas</th>
                                    <th>Merma (uds)</th>
                                    <th>Merma media (%)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${resumenMermas.filas.length === 0
                                    ? '<tr><td colspan="5" class="text-center" style="padding: 20px; color: #999;">Sin datos de stock esta semana</td></tr>'
                                    : resumenMermas.filas.map(f => {
                                        const mm = f.pctMedio === null ? null : { uds: f.merma, pct: f.pctMedio };
                                        const est = colorMerma(mm);
                                        return `<tr>
                                    <td><strong>${escaparHTML(f.tipo)}</strong></td>
                                    <td>${f.inicial}</td>
                                    <td>${f.consumido}</td>
                                    <td style="${est}">${mm ? f.merma : '—'}</td>
                                    <td style="${est}">${mm ? f.pctMedio.toFixed(1) + '%' : '—'}</td>
                                </tr>`;
                                    }).join('')}
                            </tbody>
                        </table>
                    </div>

                    <!-- RESUMEN OPERATIVO -->
                    <div class="vista-header" style="margin-top: 20px;">
                        <h3>📊 Resumen de Producción</h3>
                    </div>

                    <div class="resumen-grid">
                        <div class="resumen-card">
                            <div class="label">Total Pedidos</div>
                            <div class="value primary">${totalPedidos}</div>
                            <div style="font-size: 0.8rem; color: var(--text-light); margin-top: 5px;">
                                (${pedidosFinalizados} finalizados)
                            </div>
                        </div>
                        <div class="resumen-card">
                            <div class="label">Unidades a Producir</div>
                            <div class="value success">${unidadesProducidas} uds</div>
                        </div>
                    </div>

                    <div class="vista-header" style="margin-top: 15px;">
                        <h4>📦 Desglose de Cajas</h4>
                    </div>
                    <div class="tabla-container">
                        <table style="width: 100%; max-width: 600px;">
                            <thead>
                                <tr>
                                    <th>Producto</th>
                                    <th style="text-align: center;">Cajas Completas</th>
                                    <th style="text-align: center;">Sueltas</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${productosConPedidos.map(nombre => {
                                    const cant = ventasDiarias[nombre];
                                    
                                    const prodInfo = datos.productos.find(p => p.nombre === nombre);
                                    const udsPorCaja = prodInfo?.unidadesPorCaja || 10; 

                                    const cajas = Math.floor(cant / udsPorCaja);
                                    const sueltas = cant % udsPorCaja;
                                    return `
                                        <tr>
                                            <td><strong>${escaparHTML(nombre)}</strong> <small style="color:#999;">(${udsPorCaja} uds/caja)</small></td>
                                            <td style="text-align: center; font-weight: bold;">${cajas}</td>
                                            <td style="text-align: center; color: ${sueltas > 0 ? 'var(--warning)' : '#999'};">${sueltas}</td>
                                        </tr>
                                    `;
                                }).join('')}
                                ${productosConPedidos.length === 0 ? `<tr><td colspan="3" class="text-center" style="padding: 20px; color: #999;">No hay pedidos</td></tr>` : ''}
                            </tbody>
                        </table>
                    </div>

                    <div class="vista-header" style="margin-top: 20px;">
                        <h3>🏷️ Resumen de Etiquetas por País</h3>
                    </div>
                    <div class="tabla-container">
                        <table id="tabla-etiquetas-pais">
                            <thead>
                                <tr>
                                    <th>País</th>
                                    <th>Producto</th>
                                    <th>Unidades</th>
                                    <th>Etiquetas</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${Array.from(etiquetasPorPais, ([pais, productos]) =>
                                    Array.from(productos, ([producto, resumen]) => `
                                        <tr>
                                            <td>${escaparHTML(pais)}</td>
                                            <td>${escaparHTML(producto)}</td>
                                            <td>${resumen.unidades}</td>
                                            <td>${resumen.etiquetas}</td>
                                        </tr>
                                    `).join('')
                                ).join('')}
                                ${etiquetasPorPais.size === 0 ? `<tr><td colspan="4" class="text-center" style="padding: 20px; color: #999;">No hay productos pedidos para este día</td></tr>` : ''}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            container.innerHTML = html;
            guardarDatos(datos);
        } catch (error) {
            console.error('❌ Error al renderizar producción:', error);
            container.innerHTML = `
                <div class="vista active">
                    <div class="vista-error">
                        <h3>❌ Error al cargar la producción</h3>
                        <p>${escaparHTML(error.message)}</p>
                        <button class="btn btn-primary" onclick="renderizarProduccion()">🔄 Reintentar</button>
                    </div>
                </div>
            `;
        }
    }, 50);
}

function actualizarVistaSinReRender() {
    renderizarProduccion();
}

function cambiarFechaProduccion(fecha) {
    if (!fecha) return;
    fechaActualProduccion = fecha;
    renderizarProduccion(fecha);
}

function irDiaAnterior() {
    const input = document.getElementById('fecha-produccion');
    if (!input) return;
    const d = new Date(input.value);
    d.setDate(d.getDate() - 1);
    const fecha = d.toISOString().split('T')[0];
    fechaActualProduccion = fecha;
    renderizarProduccion(fecha);
}

function irDiaSiguiente() {
    const input = document.getElementById('fecha-produccion');
    if (!input) return;
    const d = new Date(input.value);
    d.setDate(d.getDate() + 1);
    const fecha = d.toISOString().split('T')[0];
    fechaActualProduccion = fecha;
    renderizarProduccion(fecha);
}

function irHoy() {
    const fecha = obtenerFechaActual();
    fechaActualProduccion = fecha;
    renderizarProduccion(fecha);
}

function irDiaAmasado() {
    const datos = cargarDatos();
    const ordenes = datos.ordenesAmasado || {};
    const hoy = obtenerFechaActual();

    let ordenObjetivo = null;
    Object.keys(ordenes).forEach(fechaOrden => {
        const orden = ordenes[fechaOrden];
        if (orden.aplicadoAProduccion && orden.fechaUso >= hoy) {
            if (!ordenObjetivo || orden.fechaUso < ordenObjetivo.fechaUso) {
                ordenObjetivo = orden;
            }
        }
    });

    if (!ordenObjetivo) {
        mostrarNotificacion('⚠️ No hay órdenes de amasado aplicadas recientes', 'warning');
        return;
    }

    fechaActualProduccion = ordenObjetivo.fechaUso;
    renderizarProduccion(ordenObjetivo.fechaUso);
    mostrarNotificacion(`📅 Mostrando producción del ${formatearFechaLarga(ordenObjetivo.fechaUso)}`, 'info');
}

function añadirFilaPedido() {
    const datos = cargarDatos();
    const fecha = fechaActualProduccion || obtenerFechaActual();
    const produccion = obtenerProduccionDia(datos, fecha);

    const productos = {};
    obtenerProductosActivos(datos).forEach(p => {
        productos[p.nombre] = 0;
    });

    produccion.pedidos.push({
        id: `P${String(produccion.pedidos.length + 1).padStart(3, '0')}`,
        clienteId: null,
        productos,
        finalizado: false,
        lote: '',
        caducidad: '',
        createdAt: new Date().toISOString()
    });

    guardarDatos(datos);
    renderizarProduccion(fecha);
    mostrarNotificacion('✅ Fila añadida', 'success');
}

function duplicarFilaPedido(index) {
    const datos = cargarDatos();
    const fecha = fechaActualProduccion || obtenerFechaActual();
    const produccion = obtenerProduccionDia(datos, fecha);

    if (index < 0 || index >= produccion.pedidos.length) return;

    const original = produccion.pedidos[index];
    const copia = {
        id: `P${String(produccion.pedidos.length + 1).padStart(3, '0')}`,
        clienteId: original.clienteId,
        productos: Object.assign({}, original.productos),
        finalizado: false,
        lote: '',
        caducidad: '',
        createdAt: new Date().toISOString()
    };

    produccion.pedidos.splice(index + 1, 0, copia);
    guardarDatos(datos);
    renderizarProduccion(fecha);
    mostrarNotificacion('✅ Fila duplicada', 'success');
}

function eliminarFilaPedido(index) {
    if (!confirm('⚠️ ¿Eliminar esta fila?')) return;

    const datos = cargarDatos();
    const fecha = fechaActualProduccion || obtenerFechaActual();
    const produccion = obtenerProduccionDia(datos, fecha);

    if (index >= 0 && index < produccion.pedidos.length) {
        produccion.pedidos.splice(index, 1);
        guardarDatos(datos);
        renderizarProduccion(fecha);
        mostrarNotificacion('✅ Fila eliminada', 'success');
    }
}

function limpiarProduccionDePrueba() {
    if (!confirm('⚠️ ¿Limpiar TODA la producción de prueba? Se borrarán pedidos, inventarios, stock real y amasados aplicados. NO se borran clientes, productos, tipos de bola ni configuración.')) return;
    if (!confirm('⚠️ ¿Estás COMPLETAMENTE seguro? Esta acción no se puede deshacer.')) return;

    const datos = cargarDatos();
    datos.produccion = {};
    Object.values(datos.ordenesAmasado || {}).forEach(orden => {
        orden.aplicadoAProduccion = false;
        delete orden.aplicadoEn;
    });

    guardarDatos(datos);
    renderizarProduccion();
    mostrarNotificacion('✅ Producción de prueba limpiada correctamente', 'success');
}

function limpiarPedidosFinalizados() {
    if (!confirm('⚠️ ¿Eliminar todos los pedidos finalizados?')) return;

    const datos = cargarDatos();
    const fecha = fechaActualProduccion || obtenerFechaActual();
    const produccion = obtenerProduccionDia(datos, fecha);

    const antes = produccion.pedidos.length;
    produccion.pedidos = produccion.pedidos.filter(p => !p.finalizado);
    const eliminados = antes - produccion.pedidos.length;

    if (eliminados === 0) {
        mostrarNotificacion('ℹ️ No hay pedidos finalizados', 'info');
        return;
    }

    guardarDatos(datos);
    renderizarProduccion(fecha);
    mostrarNotificacion(`✅ ${eliminados} pedidos finalizados eliminados`, 'success');
}

function actualizarPedido(index) {
    const datos = cargarDatos();
    const fecha = fechaActualProduccion || obtenerFechaActual();
    const produccion = obtenerProduccionDia(datos, fecha);

    if (index >= produccion.pedidos.length) return;

    const fila = document.querySelector(`#tabla-pedidos tbody tr[data-fila-index="${index}"]`);
    if (!fila) return;

    const select = fila.querySelector('.cliente-select');
    if (select) {
        produccion.pedidos[index].clienteId = parseInt(select.value) || null;
    }

    const inputs = fila.querySelectorAll('.cantidad-input');
    inputs.forEach(input => {
        const producto = input.dataset.producto;
        const valor = parseFloat(input.value) || 0;
        if (!produccion.pedidos[index].productos) {
            produccion.pedidos[index].productos = {};
        }
        produccion.pedidos[index].productos[producto] = valor;
    });

    const checkbox = fila.querySelector('.finalizado-check');
    if (checkbox) {
        produccion.pedidos[index].finalizado = checkbox.checked;
    }

    guardarDatos(datos);
    actualizarVistaSinReRender(); 
}

function guardarHorasTrabajadas(valor) {
    const datos = cargarDatos();
    const fecha = fechaActualProduccion || obtenerFechaActual();
    const produccion = obtenerProduccionDia(datos, fecha);
    produccion.horasTrabajadas = aDecimal(valor);
    guardarDatos(datos);
    actualizarVistaSinReRender();
}

function calcularVentasGeneradas(datos, ventasDiarias) {
    const total = Object.entries(ventasDiarias).reduce((suma, [nombre, cantidad]) => {
        const producto = datos.productos.find(p => p.nombre === nombre);
        return suma + cantidad * (producto?.precioVenta || 0);
    }, 0);
    return redondear2(total);
}

function calcularCosteMateriaPrima(datos, ventasDiarias) {
    const total = Object.entries(ventasDiarias).reduce((suma, [nombre, cantidad]) => {
        const producto = datos.productos.find(p => p.nombre === nombre);
        return suma + cantidad * (producto?.precioCosto || 0);
    }, 0);
    return redondear2(total);
}

function calcularMargen(ventas, coste) {
    return ventas > 0 ? redondear2((ventas - coste) / ventas * 100) : 0;
}
