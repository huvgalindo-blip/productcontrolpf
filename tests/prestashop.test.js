const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function cargar(productos = [], valores = {}) {
    const datos = { productos };
    const notificaciones = [];
    let guardados = 0;
    const contexto = vm.createContext({
        document: { getElementById: id => ({ value: valores[id] ?? '', style: {}, focus() {} }) },
        confirm: () => false
    });
    for (const script of ['utilidades', 'productos', 'prestashop']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', `${script}.js`), 'utf8'), contexto);
    }
    Object.assign(contexto, {
        cargarDatos: () => datos,
        guardarDatos: () => { guardados++; return Promise.resolve(true); },
        mostrarNotificacion: mensaje => notificaciones.push(mensaje),
        renderizarProductos: () => {}
    });
    return { contexto, datos, notificaciones, guardados: () => guardados };
}

const formulario = extra => ({
    'producto-nombre': 'Nuevo', 'producto-tipoBola': 'Grande', ...extra
});
const plano = valor => JSON.parse(JSON.stringify(valor));

test('el formulario guarda null en vacíos y normaliza el precio decimal', () => {
    const vacio = cargar([], formulario());
    vacio.contexto.guardarProducto();
    assert.deepEqual(
        ['idPrestaShop', 'referenciaPrestaShop', 'precioPrestaShopSinImpuestos'].map(c => vacio.datos.productos[0][c]),
        [null, null, null]
    );

    const lleno = cargar([], formulario({
        'producto-idPrestaShop': '54',
        'producto-referenciaPrestaShop': ' PS20 ',
        'producto-precioPrestaShopSinImpuestos': '13,910000'
    }));
    lleno.contexto.guardarProducto();
    assert.equal(lleno.datos.productos[0].idPrestaShop, 54);
    assert.equal(lleno.datos.productos[0].referenciaPrestaShop, 'PS20');
    assert.equal(lleno.datos.productos[0].precioPrestaShopSinImpuestos, '13.910000');
});

test('rechaza ID no válido o repetido y avisa de referencia duplicada', () => {
    const existente = { id: 1, nombre: 'Otro', idPrestaShop: 54, referenciaPrestaShop: 'PS20' };
    for (const extra of [
        { 'producto-idPrestaShop': '0' },
        { 'producto-idPrestaShop': '1.5' },
        { 'producto-idPrestaShop': '54' },
        { 'producto-precioPrestaShopSinImpuestos': 'abc' },
        { 'producto-referenciaPrestaShop': 'ps20' }
    ]) {
        const app = cargar([{ ...existente }], formulario(extra));
        app.contexto.guardarProducto();
        assert.equal(app.datos.productos.length, 1, JSON.stringify(extra));
        assert.equal(app.guardados(), 0);
    }
});

test('el CSV solo cambia los campos PrestaShop de las filas seleccionadas', () => {
    const productos = [
        { id: 1, nombre: 'Pizza Single', precioVenta: 0.63 },
        { id: 2, nombre: 'Pizza Pequeña 190', precioVenta: 1.02 },
        { id: 3, nombre: 'Puccia', precioVenta: 0.45 }
    ];
    const { contexto } = cargar(productos);
    const catalogo = contexto.analizarCSVPrestaShop(
        '\uFEFF"Product ID";Nombre;Referencia;"Precio (imp. excl.)"\r\n' +
        '54;"Pizza Single (20cm), precio por caja; 20ud.";PS20;13.910000\r\n' +
        '83;"Pizza Mediana 190";;19.050000\r\n'
    );
    assert.equal(catalogo[0].nombre, 'Pizza Single (20cm), precio por caja; 20ud.');
    assert.equal(catalogo[1].referenciaPrestaShop, null);

    const propuesta = contexto.proponerCrucePrestaShop(productos, catalogo);
    assert.deepEqual(plano(propuesta.map(p => [p.idPropuesto, Boolean(p.duda)])), [[54, false], [83, true], [null, false]]);

    const resultado = contexto.calcularImportacionPrestaShop(productos, catalogo, [{ productoId: 1, idPrestaShop: 54 }]);
    assert.deepEqual(plano(resultado[0]), {
        ...productos[0], idPrestaShop: 54, referenciaPrestaShop: 'PS20', precioPrestaShopSinImpuestos: '13.910000'
    });
    assert.deepEqual(plano(resultado.slice(1)), productos.slice(1));
    assert.equal(productos[0].idPrestaShop, undefined);
});
