const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function cargarAplicacion(datos) {
    let guardados = JSON.stringify(datos);
    const container = { innerHTML: '' };
    const errores = [];
    const contexto = vm.createContext({
        document: { getElementById: () => container },
        localStorage: {
            getItem: () => guardados,
            setItem: (clave, valor) => { guardados = valor; }
        },
        console: { error: (...args) => errores.push(args) },
        setTimeout: fn => fn()
    });
    for (const script of ['datos', 'utilidades', 'productos', 'clientes', 'produccion']) {
        vm.runInContext(fs.readFileSync(path.join(root, 'js', `${script}.js`), 'utf8'), contexto);
    }
    vm.runInContext('cargarDatos = () => asegurarEstructuraCompleta(JSON.parse(localStorage.getItem())); guardarDatos = datos => { localStorage.setItem("", JSON.stringify(datos)); return Promise.resolve(true); };', contexto);
    return { contexto, container, errores, datos: () => JSON.parse(guardados) };
}

function datosEjemplo() {
    return {
        productos: [
            { id: 1, nombre: 'Margarita', tipoBola: 'Grande', activo: true },
            { id: 2, nombre: 'Jamón', tipoBola: 'Grande', activo: true }
        ],
        clientes: [],
        produccion: {
            '2026-12-11': { pedidos: [], stockRealProductos: { 1: 5, 2: 0 } },
            '2026-12-14': {
                pedidos: [{ productos: { Margarita: 7, Jamón: 3 } }],
                inventarioBolas: { Grande: 50 },
                stockArrastrado: true,
                productosProducidos: { 1: 10 }
            }
        }
    };
}

test('arrastra el último recuento sin duplicarlo y calcula consumo con producción real', () => {
    const datos = datosEjemplo();
    const { contexto } = cargarAplicacion(datos);
    const estado = contexto.calcularEstadoStockProductos(datos, '2026-12-14');
    assert.equal(estado.fechaOrigen, '2026-12-11');
    assert.equal(estado.filas[0].stockInicial, 5);
    assert.equal(estado.filas[0].restante, 8);
    assert.equal(estado.filas[1].restante, null);
    assert.equal(contexto.calcularConsumoBolas(datos, '2026-12-14').Grande, 13);
    assert.equal(contexto.calcularEstadoStockProductos(datos, '2026-12-14').filas[0].stockInicial, 5);
    datos.produccion['2026-12-14'].productosProducidos[2] = 0;
    assert.equal(contexto.calcularConsumoBolas(datos, '2026-12-14').Grande, 10);
    delete datos.produccion['2026-12-14'].productosProducidos[1];
    assert.equal(contexto.calcularConsumoBolas(datos, '2026-12-14').Grande, 7);
});

test('distingue recuento cero, recuento parcial y límite de 60 días', () => {
    const datos = datosEjemplo();
    const { contexto } = cargarAplicacion(datos);
    datos.produccion['2026-12-13'] = { stockRealProductos: { 1: 0 } };
    let estado = contexto.calcularEstadoStockProductos(datos, '2026-12-14');
    assert.equal(estado.filas[0].stockInicial, 0);
    assert.equal(estado.filas[1].stockInicial, null);
    assert.equal(estado.filas[1].restante, null);
    datos.produccion['2026-12-14'].stockRealProductos = { 1: 5 };
    estado = contexto.calcularEstadoStockProductos(datos, '2026-12-14');
    assert.equal(estado.filas[0].merma.uds, -2);
    assert.equal(estado.filas[0].merma.pct, -20);
    assert.equal(contexto.obtenerStockProductosInicial(datos, '2027-02-12').fechaOrigen, '2026-12-14');
    assert.equal(contexto.obtenerStockProductosInicial(datos, '2027-02-13').fechaOrigen, null);
});

test('guarda y borra los valores editables y renderiza los cálculos', () => {
    const { contexto, container, errores, datos } = cargarAplicacion(datosEjemplo());
    contexto.actualizarProductosProducidos('2026-12-14', '1', '10');
    contexto.actualizarStockRealProducto('2026-12-14', '1', '6');
    assert.equal(datos().produccion['2026-12-14'].stockRealProductos[1], 6);
    assert.match(container.innerHTML, /Stock de Productos Terminados/);
    assert.match(container.innerHTML, /actualizarStockRealProducto/);
    assert.match(container.innerHTML, /20\.0%/);
    assert.match(container.innerHTML, /2026-12-14 → 2026-12-20/);
    contexto.actualizarStockRealProducto('2026-12-14', '1', '0');
    assert.equal(datos().produccion['2026-12-14'].stockRealProductos[1], 0);
    contexto.actualizarStockRealProducto('2026-12-14', '1', '');
    assert.equal(datos().produccion['2026-12-14'].stockRealProductos[1], undefined);
    contexto.actualizarProductosProducidos('2026-12-14', '1', '');
    assert.equal(datos().produccion['2026-12-14'].productosProducidos[1], undefined);
    assert.deepEqual(errores, []);
});

test('resume solo los días de la semana seleccionada y omite porcentajes sin divisor', () => {
    const datos = datosEjemplo();
    datos.produccion['2026-12-14'].stockRealProductos = { 1: 6 };
    datos.produccion['2026-12-15'] = {
        pedidos: [{ productos: { Margarita: 1 } }],
        productosProducidos: { 1: 0 },
        stockRealProductos: { 1: 4 }
    };
    const { contexto } = cargarAplicacion(datos);
    const resumen = contexto.calcularResumenSemanalProductos(datos, '2026-12-15');
    const margarita = resumen.filas.find(f => f.nombre === 'Margarita');
    assert.equal(margarita.producidas, 10);
    assert.equal(margarita.vendidas, 8);
    assert.equal(margarita.merma, 3);
    assert.equal(margarita.diasPct, 1);
    assert.equal(margarita.sumaPct, 20);
    assert.equal(contexto.calcularResumenSemanalProductos(datos, '2026-12-21').filas.length, 0);
});

test('aplicar y deshacer amasado no duplica ni elimina el stock terminado', () => {
    const inicial = datosEjemplo();
    inicial.ordenesAmasado = {
        '2026-12-13': {
            fechaUso: '2026-12-14',
            lineas: [{ tipoBola: 'Grande', peso: 200, tipoCaja: 'Caja', cajas: 1, bolasPorCaja: 10, total: 10 }],
            aplicadoAProduccion: false
        }
    };
    const { contexto, datos } = cargarAplicacion(inicial);
    contexto.document.getElementById = () => ({ value: '2026-12-13' });
    contexto.confirm = () => true;
    vm.runInContext(fs.readFileSync(path.join(root, 'js', 'amasado.js'), 'utf8'), contexto);
    vm.runInContext('mostrarNotificacion = () => {}; renderizarOrdenAmasado = () => {};', contexto);

    contexto.aplicarOrdenAProduccionUI();
    assert.equal(datos().ordenesAmasado['2026-12-13'].aplicadoAProduccion, true);
    assert.equal(contexto.calcularEstadoStockProductos(datos(), '2026-12-14').filas[0].restante, 8);
    contexto.desaplicarOrdenAmasado();
    assert.equal(datos().ordenesAmasado['2026-12-13'].aplicadoAProduccion, false);
    assert.equal(datos().produccion['2026-12-14'].productosProducidos[1], 10);
    assert.equal(contexto.calcularEstadoStockProductos(datos(), '2026-12-14').filas[0].restante, 8);
    contexto.aplicarOrdenAProduccionUI();
    assert.equal(contexto.calcularEstadoStockProductos(datos(), '2026-12-14').filas[0].restante, 8);
});

test('recalcula solo la fecha seleccionada desde el amasado y el último recuento', () => {
    const inicial = datosEjemplo();
    inicial.produccion['2026-12-11'].stockRealBolas = { Grande: 12, Pequeña: 2 };
    inicial.produccion['2026-12-14'].stockRealBolas = { Grande: 35 };
    inicial.produccion['2026-12-15'] = {
        pedidos: [], inventarioBolas: { Grande: 80 }, stockArrastrado: true, stockRealBolas: { Grande: 42 }
    };
    inicial.ordenesAmasado = {
        '2026-12-13': {
            fechaUso: '2026-12-14', aplicadoAProduccion: true,
            lineas: [{ tipoBola: 'Grande', total: 40 }]
        }
    };
    const { contexto, container, errores, datos } = cargarAplicacion(inicial);
    vm.runInContext(fs.readFileSync(path.join(root, 'js', 'amasado.js'), 'utf8'), contexto);
    contexto.confirm = () => true;
    const avisos = [];
    contexto.mostrarNotificacion = (mensaje, tipo) => avisos.push({ mensaje, tipo });

    contexto.renderizarProduccion('2026-12-14');
    assert.match(container.innerHTML, /onclick="recalcularStocksFecha\('2026-12-14'\)"/);
    contexto.recalcularStocksFecha('2026-12-14');

    let guardados = datos();
    assert.deepEqual(guardados.produccion['2026-12-14'].inventarioBolas, { Grande: 52, Pequeña: 2 });
    assert.equal(guardados.produccion['2026-12-14'].stockArrastrado, true);
    assert.equal(guardados.produccion['2026-12-14'].inventarioDesdeAmasado, true);
    assert.deepEqual(guardados.produccion['2026-12-14'].stockRealBolas, { Grande: 35 });
    assert.deepEqual(guardados.produccion['2026-12-14'].productosProducidos, { 1: 10 });
    assert.deepEqual(guardados.produccion['2026-12-11'], inicial.produccion['2026-12-11']);
    assert.deepEqual(guardados.produccion['2026-12-15'], inicial.produccion['2026-12-15']);
    const grande = contexto.calcularEstadoStockBolas(guardados, '2026-12-14').find(f => f.tipo === 'Grande');
    assert.equal(grande.consumido, 13);
    assert.equal(grande.restante, 39);
    assert.equal(contexto.calcularMerma(grande, 35).uds, 4);

    contexto.recalcularStocksFecha('2026-12-14');
    guardados = datos();
    assert.deepEqual(guardados.produccion['2026-12-14'].inventarioBolas, { Grande: 52, Pequeña: 2 });
    assert.equal(avisos.at(-1).tipo, 'success');
    assert.deepEqual(errores, []);
});

test('sin amasado utiliza el último recuento hasta 60 días y crea la fecha', () => {
    const inicial = datosEjemplo();
    inicial.produccion = {
        '2026-10-15': { pedidos: [], stockRealBolas: { Grande: 0, Pequeña: 8 } },
        '2026-10-14': { pedidos: [], stockRealBolas: { Grande: 99 } }
    };
    const { contexto, datos, errores } = cargarAplicacion(inicial);
    contexto.confirm = () => true;
    contexto.mostrarNotificacion = () => {};
    contexto.recalcularStocksFecha('2026-12-14');
    const guardados = datos();
    assert.deepEqual(guardados.produccion['2026-12-14'].inventarioBolas, { Grande: 0, Pequeña: 8 });
    assert.equal(guardados.produccion['2026-12-14'].stockArrastrado, true);
    assert.deepEqual(guardados.produccion['2026-12-14'].pedidos, []);
    assert.deepEqual(guardados.produccion['2026-10-15'], inicial.produccion['2026-10-15']);
    assert.deepEqual(errores, []);
});

test('sin fuentes el inventario queda vacío y no recupera el inventario anterior', () => {
    const inicial = datosEjemplo();
    inicial.produccion = {
        '2026-10-14': { pedidos: [], stockRealBolas: { Grande: 99 } },
        '2026-12-13': { pedidos: [], inventarioBolas: { Grande: 30 } },
        '2026-12-14': {
            pedidos: [], inventarioBolas: { Grande: 40 }, inventarioDesdeAmasado: true,
            stockRealBolas: { Grande: 5 }
        }
    };
    const { contexto, container, datos, errores } = cargarAplicacion(inicial);
    contexto.confirm = () => true;
    contexto.mostrarNotificacion = () => {};
    contexto.recalcularStocksFecha('2026-12-14');
    const guardados = datos();
    assert.deepEqual(guardados.produccion['2026-12-14'].inventarioBolas, {});
    assert.equal(guardados.produccion['2026-12-14'].stockArrastrado, true);
    assert.equal(guardados.produccion['2026-12-14'].inventarioDesdeAmasado, undefined);
    assert.deepEqual(guardados.produccion['2026-12-14'].stockRealBolas, { Grande: 5 });
    assert.match(container.innerHTML, /actualizarStockRealBola\('2026-12-14', 'Grande'/);
    assert.deepEqual(guardados.produccion['2026-12-13'], inicial.produccion['2026-12-13']);
    assert.deepEqual(errores, []);
});

test('cancelar el recálculo no modifica los datos', () => {
    const inicial = datosEjemplo();
    const { contexto, datos } = cargarAplicacion(inicial);
    contexto.confirm = () => false;
    contexto.recalcularStocksFecha('2026-12-14');
    assert.deepEqual(datos(), inicial);
});

test('cancelar cualquiera de las confirmaciones no modifica los datos', () => {
    for (const respuestas of [[false], [true, false]]) {
        const inicial = datosEjemplo();
        const { contexto, datos } = cargarAplicacion(inicial);
        const mensajes = [];
        contexto.confirm = mensaje => {
            mensajes.push(mensaje);
            return respuestas[mensajes.length - 1];
        };
        contexto.limpiarProduccionDePrueba();
        assert.equal(mensajes.length, respuestas.length);
        assert.deepEqual(datos(), inicial);
    }
});

test('limpia toda la producción, conserva el histórico y permite volver a trabajar', () => {
    const inicial = datosEjemplo();
    inicial.clientes = [{ id: 1, nombre: 'Cliente', activo: true }];
    inicial.tiposBola = { Grande: { peso: 300 } };
    inicial.configuracion = { costeManoObraHora: 22 };
    inicial.recetasMasa = { receta: { nombre: 'Masa' } };
    inicial.ordenesAmasado = {
        '2026-12-13': {
            fechaUso: '2026-12-14', aplicadoAProduccion: true, aplicadoEn: '2026-12-13',
            lineas: [{ tipoBola: 'Grande', peso: 300, tipoCaja: 'Grande', cajas: 2, bolasPorCaja: 10, total: 20 }]
        },
        '2026-12-14': { fechaUso: '2026-12-15', aplicadoAProduccion: false, aplicadoEn: 'antiguo', lineas: [] }
    };
    const { contexto, container, datos, errores } = cargarAplicacion(inicial);
    const mensajes = [];
    const avisos = [];
    contexto.confirm = mensaje => { mensajes.push(mensaje); return true; };
    contexto.mostrarNotificacion = (mensaje, tipo) => avisos.push({ mensaje, tipo });
    contexto.renderizarProduccion('2026-12-14');
    assert.match(container.innerHTML, /onclick="limpiarProduccionDePrueba\(\)"/);

    contexto.limpiarProduccionDePrueba();
    const guardados = datos();
    assert.deepEqual(mensajes, [
        '⚠️ ¿Limpiar TODA la producción de prueba? Se borrarán pedidos, inventarios, stock real y amasados aplicados. NO se borran clientes, productos, tipos de bola ni configuración.',
        '⚠️ ¿Estás COMPLETAMENTE seguro? Esta acción no se puede deshacer.'
    ]);
    assert.deepEqual(guardados.produccion, {
        '2026-12-14': { inventarioInicial: {}, horasTrabajadas: 0, pedidos: [] }
    });
    for (const clave of ['clientes', 'productos', 'tiposBola', 'configuracion', 'recetasMasa']) {
        assert.deepEqual(guardados[clave], inicial[clave]);
    }
    for (const fecha of Object.keys(inicial.ordenesAmasado)) {
        const esperada = { ...inicial.ordenesAmasado[fecha], aplicadoAProduccion: false };
        delete esperada.aplicadoEn;
        assert.deepEqual(guardados.ordenesAmasado[fecha], esperada);
    }
    assert.deepEqual(avisos.at(-1), { mensaje: '✅ Producción de prueba limpiada correctamente', tipo: 'success' });
    contexto.añadirFilaPedido();
    assert.equal(datos().produccion['2026-12-14'].pedidos.length, 1);

    vm.runInContext(fs.readFileSync(path.join(root, 'js', 'amasado.js'), 'utf8'), contexto);
    contexto.document.getElementById = id => id === 'fecha-amasado' ? { value: '2026-12-13' } : container;
    contexto.renderizarOrdenAmasado = () => {};
    contexto.aplicarOrdenAProduccionUI();
    assert.equal(datos().ordenesAmasado['2026-12-13'].aplicadoAProduccion, true);
    assert.deepEqual(datos().produccion['2026-12-14'].inventarioBolas, { Grande: 20 });
    assert.equal(datos().produccion['2026-12-14'].pedidos.length, 1);
    assert.deepEqual(errores, []);
});
