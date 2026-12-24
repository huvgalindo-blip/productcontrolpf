const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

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
    for (const script of ['datos', 'utilidades', 'calculadoraMasa']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', `${script}.js`), 'utf8'), contexto);
    }
    vm.runInContext('cargarDatos = () => asegurarEstructuraCompleta(JSON.parse(localStorage.getItem())); guardarDatos = datos => { localStorage.setItem("", JSON.stringify(datos)); return Promise.resolve(true); };', contexto);
    return { contexto, container, errores, datos: () => JSON.parse(guardados) };
}

function receta(id, nombre = id) {
    return {
        id, nombre, kilosHarina: 25, harinas: [], ingredientes: [], biga: []
    };
}

test('inicializa y guarda las recetas y pestaña al renderizar datos vacíos', () => {
    const app = cargarAplicacion({ recetasMasa: {}, recetaActivaMasa: 'borrada', pestanasMasa: ['borrada'] });
    app.contexto.renderizarCalculadoraMasa();
    const datos = app.datos();
    assert.deepEqual(Object.keys(datos.recetasMasa), ['receta-default-verano', 'receta-default-invierno']);
    assert.equal(datos.recetaActivaMasa, 'receta-default-verano');
    assert.deepEqual(datos.pestanasMasa, ['receta-default-verano']);
    assert.match(app.container.innerHTML, /Receta Estándar Verano/);
    assert.deepEqual(app.errores, []);
});

test('elige la primera pestaña válida y persiste el filtrado y la receta activa', () => {
    const app = cargarAplicacion({
        recetasMasa: { primera: receta('primera'), segunda: receta('segunda') },
        recetaActivaMasa: 'borrada',
        pestanasMasa: ['borrada', 'segunda', 'primera']
    });
    const activa = app.contexto.obtenerRecetaActiva();
    assert.equal(activa.idActiva, 'segunda');
    activa.receta.nombre = 'editada';
    const datos = app.datos();
    assert.equal(datos.recetasMasa.segunda.nombre, 'segunda');
    assert.equal(datos.recetaActivaMasa, 'segunda');
    assert.deepEqual(datos.pestanasMasa, ['segunda', 'primera']);
    app.contexto.renderizarCalculadoraMasa();
    assert.match(app.container.innerHTML, /segunda/);
    assert.deepEqual(app.errores, []);
});

test('ignora valores inválidos y usa la primera receta disponible si no quedan pestañas', () => {
    const app = cargarAplicacion({
        recetasMasa: { invalida: null, primera: receta('primera') },
        recetaActivaMasa: 'invalida',
        pestanasMasa: ['invalida', 'ausente']
    });
    app.contexto.renderizarCalculadoraMasa();
    assert.equal(app.datos().recetaActivaMasa, 'primera');
    assert.deepEqual(app.datos().pestanasMasa, ['primera']);
    assert.equal(app.datos().recetasMasa.invalida, null);
    assert.deepEqual(app.errores, []);
});

test('crea ambas recetas cuando no hay valores válidos sin sobrescribir entradas existentes', () => {
    const app = cargarAplicacion({
        recetasMasa: { 'receta-default-verano': null, otro: false, incompleta: {} },
        recetaActivaMasa: 'otro',
        pestanasMasa: ['otro']
    });
    app.contexto.renderizarCalculadoraMasa();
    const datos = app.datos();
    assert.equal(datos.recetasMasa['receta-default-verano'], null);
    assert.deepEqual(datos.recetasMasa.incompleta, {});
    assert.equal(datos.recetaActivaMasa, 'receta-default-verano-2');
    assert.ok(datos.recetasMasa['receta-default-invierno']);
    assert.deepEqual(datos.pestanasMasa, ['receta-default-verano-2']);
    assert.deepEqual(app.errores, []);
});

test('mantiene una receta activa válida y elimina solo las pestañas inválidas', () => {
    const app = cargarAplicacion({
        recetasMasa: { primera: receta('primera'), segunda: receta('segunda') },
        recetaActivaMasa: 'segunda',
        pestanasMasa: ['primera', 'ausente', 'segunda']
    });
    app.contexto.renderizarCalculadoraMasa();
    assert.equal(app.datos().recetaActivaMasa, 'segunda');
    assert.deepEqual(app.datos().pestanasMasa, ['primera', 'segunda']);
    assert.deepEqual(app.errores, []);
});

test('ofrece inicialización recuperable ante un fallo inesperado sin borrar recetas', () => {
    const app = cargarAplicacion({
        recetasMasa: { 'receta-default-verano': receta('receta-default-verano', 'Conservada') },
        recetaActivaMasa: 'receta-default-verano',
        pestanasMasa: ['receta-default-verano']
    });
    vm.runInContext('const obtenerOriginal = obtenerRecetaActiva; obtenerRecetaActiva = () => { throw new Error("fallo"); };', app.contexto);
    app.contexto.renderizarCalculadoraMasa();
    assert.match(app.container.innerHTML, /No se pudo cargar la receta activa/);
    assert.match(app.container.innerHTML, /inicializarRecetasCalculadora/);
    vm.runInContext('obtenerRecetaActiva = obtenerOriginal;', app.contexto);
    app.contexto.inicializarRecetasCalculadora();
    const datos = app.datos();
    assert.equal(datos.recetasMasa['receta-default-verano'].nombre, 'Conservada');
    assert.equal(datos.recetaActivaMasa, 'receta-default-verano-2');
    assert.ok(datos.recetasMasa['receta-default-invierno']);
    assert.match(app.container.innerHTML, /Receta Estándar Verano/);
});
