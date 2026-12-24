const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function cargarScripts(datos) {
    const container = { innerHTML: '' };
    const errores = [];
    const contexto = vm.createContext({
        document: { getElementById: () => container },
        localStorage: { getItem: () => JSON.stringify(datos) },
        console: { error: (...args) => errores.push(args) },
        setTimeout: fn => fn()
    });
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const necesarios = ['js/datos.js', 'js/utilidades.js', 'js/produccion.js', 'js/dashboard.js'];
    const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)]
        .map(match => match[1].split('?')[0])
        .filter(src => necesarios.includes(src));
    assert.deepEqual(scripts, necesarios);
    for (const script of scripts) {
        vm.runInContext(fs.readFileSync(path.join(root, script), 'utf8'), contexto, { filename: script });
    }
    vm.runInContext('cargarDatos = () => asegurarEstructuraCompleta(JSON.parse(localStorage.getItem()));', contexto);
    return { contexto, container, errores };
}

test('calcula ventas y costes con productos ausentes, sin precio e inactivos', () => {
    const datos = {
        productos: [
            { nombre: 'Pizza', precioVenta: 2.345, precioCosto: 1.25, activo: true },
            { nombre: 'Antigua', precioVenta: 3, precioCosto: 2, activo: false },
            { nombre: 'Sin precio' }
        ]
    };
    const { contexto } = cargarScripts(datos);
    const ventas = { Pizza: 2, Antigua: 1, 'Sin precio': 4, Desconocida: 5 };
    assert.equal(contexto.calcularVentasGeneradas(datos, ventas), 7.69);
    assert.equal(contexto.calcularCosteMateriaPrima(datos, ventas), 4.5);
    assert.equal(contexto.calcularVentasGeneradas(datos, {}), 0);
    assert.equal(contexto.calcularMargen(0, 10), 0);
});

test('renderiza una semana con pedidos y calcula sus métricas', () => {
    const fecha = '2026-12-14';
    const datos = {
        productos: [{ nombre: 'Pizza', precioVenta: 5, precioCosto: 2 }],
        produccion: {
            [fecha]: { pedidos: [{ productos: { Pizza: 3, Desconocida: 2 } }], horasTrabajadas: 1 }
        },
        configuracion: { costeManoObraHora: 4 }
    };
    const { contexto, container, errores } = cargarScripts(datos);
    const metricas = contexto.calcularMetricasDia(datos, fecha);
    assert.equal(metricas.unidades, 5);
    assert.equal(metricas.ventas, 15);
    assert.equal(metricas.coste, 10);
    assert.equal(metricas.margen, 33.33);
    assert.equal(contexto.calcularMetricasDia(datos, '2026-12-15').tieneDatos, false);

    vm.runInContext(`semanaActualDashboard = '${fecha}'; renderizarDashboard();`, contexto);
    assert.deepEqual(errores, []);
    assert.match(container.innerHTML, /Dashboard Semanal/);
    assert.match(container.innerHTML, /15\.00 €/);
    assert.match(container.innerHTML, /10\.00 €/);
    assert.match(container.innerHTML, /33\.33%/);
    assert.match(container.innerHTML, /Sin datos/);
});
