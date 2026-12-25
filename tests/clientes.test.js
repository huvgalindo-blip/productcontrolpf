const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function crearApp(clientes = []) {
    const datos = { clientes };
    const elementos = new Map();
    const escrituras = [];
    const avisos = [];
    const document = {
        getElementById(id) {
            if (!elementos.has(id)) elementos.set(id, {
                value: '', style: {}, innerHTML: '', focus() {}, scrollIntoView() {}, setSelectionRange() {},
                querySelector() { return null; }, appendChild() {}
            });
            return elementos.get(id);
        },
        querySelector() { return null; },
        createElement() { return { dataset: {} }; }
    };
    const contexto = vm.createContext({
        document, Intl, console, cargarDatos: () => datos,
        guardarClienteSupabase: async (cliente, codigoAnterior) => {
            escrituras.push({ cliente, codigoAnterior });
            const indice = datos.clientes.findIndex(c => c.id === cliente.id);
            if (indice < 0) datos.clientes.push(cliente);
            else datos.clientes[indice] = cliente;
        },
        mostrarNotificacion: mensaje => avisos.push(mensaje)
    });
    for (const script of ['utilidades', 'clientes']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', `${script}.js`), 'utf8'), contexto);
    }
    contexto.mostrarNotificacion = mensaje => avisos.push(mensaje);
    return { contexto, document, datos, escrituras, avisos };
}

test('crea y edita el ID de PrestaShop, admite vacío y rechaza valores inválidos', async () => {
    const app = crearApp();
    const campo = nombre => app.document.getElementById(`cliente-${nombre}`);
    app.contexto.mostrarFormularioCliente();
    campo('codigo').value = 'C1';
    campo('nombre').value = 'Cliente';
    for (const invalido of ['0', '-1', '1.5', '1e2', '2147483648', 'abc']) {
        campo('idClientePS').value = invalido;
        await app.contexto.guardarCliente();
        assert.equal(app.escrituras.length, 0);
        assert.match(app.avisos.at(-1), /entero positivo/);
    }
    campo('idClientePS').value = '42';
    await app.contexto.guardarCliente();
    assert.equal(app.escrituras[0].cliente.idClientePS, 42);
    assert.match(app.document.getElementById('vista-container').innerHTML, /<td>42<\/td>/);
    const id = app.escrituras[0].cliente.id;
    app.contexto.editarCliente(id);
    assert.equal(campo('idClientePS').value, 42);
    campo('idClientePS').value = '';
    await app.contexto.guardarCliente();
    assert.equal(app.escrituras[1].cliente.idClientePS, null);
    assert.equal(app.escrituras[1].codigoAnterior, 'C1');
    app.contexto.mostrarFormularioCliente();
    assert.equal(campo('idClientePS').value, '');
});

test('ordena toda la lista filtrada antes de paginar sin alterar el orden original', () => {
    const clientes = Array.from({ length: 120 }, (_, i) => ({
        id: i + 1, codigo: String(120 - i).padStart(3, '0'),
        nombre: `Cliente ${String(120 - i).padStart(3, '0')}`,
        poblacion: `Localidad ${String(120 - i).padStart(3, '0')}`,
        pais: i % 2 ? 'Portugal' : 'España',
        categoria: i % 2 ? 'Distribución propia' : 'Envío 24 horas', activo: true
    }));
    const app = crearApp(clientes);
    const html = () => app.document.getElementById('vista-container').innerHTML;
    const codigos = () => [...html().matchAll(/<td><strong>(.*?)<\/strong><\/td>/g)].map(m => m[1]);
    app.contexto.cambiarClientesPorPagina('50');
    for (const campo of ['codigo', 'nombre', 'poblacion']) {
        app.contexto.cambiarOrdenClientes(campo);
        assert.equal(codigos()[0], '001');
        assert.equal(codigos().at(-1), '050');
        app.contexto.cambiarPaginaClientes(2);
        assert.equal(codigos()[0], '051');
        app.contexto.cambiarOrdenClientes(campo);
        assert.equal(codigos()[0], '120');
    }
    assert.equal(app.datos.clientes[0].codigo, '120');
    app.contexto.filtrarCategoriaClientes('Distribución propia');
    app.contexto.filtrarClientes('Cliente 0');
    app.contexto.cambiarOrdenClientes('pais');
    assert.equal(codigos().length, 50);
    assert.ok(codigos().every(c => Number(c) % 2 === 1));
    assert.match(html(), /aria-sort="ascending"/);
    app.contexto.filtrarCategoriaClientes('');
    app.contexto.filtrarClientes('');
    assert.match(html(), /🇪🇸 España/);
    app.contexto.cambiarOrdenClientes('pais');
    assert.match(html(), /🇵🇹 Portugal/);
    assert.doesNotMatch(html(), /🇪🇸 España/);
});
