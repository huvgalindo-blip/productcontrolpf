const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function cargarAplicacion(datos) {
    let guardados = JSON.stringify(datos);
    const elementos = new Map();
    const document = {
        getElementById(id) {
            if (!elementos.has(id)) {
                elementos.set(id, { value: '', style: {}, innerHTML: '', focus() {} });
            }
            return elementos.get(id);
        }
    };
    const errores = [];
    const contexto = vm.createContext({
        document,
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
    vm.runInContext('cargarDatos = () => asegurarEstructuraCompleta(JSON.parse(localStorage.getItem())); guardarDatos = datos => { localStorage.setItem("", JSON.stringify(datos)); return Promise.resolve(true); }; mostrarNotificacion = () => {};', contexto);
    return { contexto, document, errores, datos: () => JSON.parse(guardados) };
}

test('agrupa unidades por país y producto antes de redondear las etiquetas', () => {
    const { contexto } = cargarAplicacion({});
    const pedidos = [
        { clienteId: 1, productos: { Mediana: 3, Antigua: 2, Cero: 2 } },
        { clienteId: 2, productos: { Mediana: 4, Desconocida: 3 } },
        { clienteId: 3, productos: { Mediana: 6 } },
        { clienteId: null, productos: { Mediana: 1 } },
        { clienteId: 1, productos: { Mediana: 0, Ignorada: -1 } }
    ];
    const clientes = [
        { id: 1, pais: 'España' }, { id: 2, pais: 'España' }, { id: 3, pais: 'Portugal' }
    ];
    const productos = [
        { nombre: 'Mediana', unidadesPorPaquete: 5 },
        { nombre: 'Antigua', activo: false },
        { nombre: 'Cero', unidadesPorPaquete: 0 }
    ];
    const resumen = contexto.calcularEtiquetasPorPais(pedidos, clientes, productos);
    assert.equal(resumen.get('España').get('Mediana').unidades, 8);
    assert.equal(resumen.get('España').get('Mediana').etiquetas, 2);
    assert.equal(resumen.get('Portugal').get('Mediana').etiquetas, 2);
    assert.equal(resumen.get('España').get('Antigua').etiquetas, 2);
    assert.equal(resumen.get('España').get('Cero').etiquetas, 2);
    assert.equal(resumen.get('España').get('Desconocida').etiquetas, 3);
    assert.equal(resumen.get('España').has('Ignorada'), false);
});

test('guarda, edita y reinicia unidades por paquete preservando productos antiguos', () => {
    const app = cargarAplicacion({
        productos: [{ id: 1, nombre: 'Antigua', tipoBola: 'Grande', activo: true }],
        clientes: [], produccion: {}, tiposBola: { Grande: {} }
    });
    const { contexto, document } = app;
    const campo = id => document.getElementById(`producto-${id}`);
    assert.equal(contexto.asegurarEstructuraProducto({}).unidadesPorPaquete, 1);
    assert.equal(contexto.asegurarEstructuraProducto({ unidadesPorPaquete: null }).unidadesPorPaquete, 1);
    contexto.editarProducto(1);
    assert.equal(campo('unidadesPorPaquete').value, 1);
    campo('unidadesPorPaquete').value = '5';
    contexto.guardarProducto();
    assert.equal(app.datos().productos[0].unidadesPorPaquete, 5);
    contexto.editarProducto(1);
    assert.equal(campo('unidadesPorPaquete').value, 5);
    contexto.mostrarFormularioProducto();
    assert.equal(campo('unidadesPorPaquete').value, '1');
    campo('nombre').value = 'Nueva';
    campo('tipoBola').value = 'Grande';
    campo('unidadesPorPaquete').value = '-3';
    contexto.guardarProducto();
    assert.equal(app.datos().productos[1].unidadesPorPaquete, 1);
});

test('la tabla de producción muestra unidades y etiquetas para el país', () => {
    const app = cargarAplicacion({
        productos: [{ id: 1, nombre: 'Mediana', activo: true, tipoBola: 'Grande', unidadesPorPaquete: 5 }],
        clientes: [{ id: 1, pais: 'Portugal', activo: true }],
        produccion: { '2026-12-14': { pedidos: [{ clienteId: 1, productos: { Mediana: 6 } }] } }
    });
    app.contexto.renderizarProduccion('2026-12-14');
    const html = app.document.getElementById('vista-container').innerHTML;
    assert.match(html, /<th>Unidades<\/th>\s*<th>Etiquetas<\/th>/);
    assert.match(html, /<td>Portugal<\/td>\s*<td>Mediana<\/td>\s*<td>6<\/td>\s*<td>2<\/td>/);
    assert.deepEqual(app.errores, []);
});
