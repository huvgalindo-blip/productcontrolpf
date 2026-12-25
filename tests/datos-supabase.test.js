const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function crearApp({ filas = [], appData = { clientes: [], productos: [] }, sesion = true, errorClientes = null } = {}) {
    const escrituras = [];
    const paginas = [];
    let falloGuardado = false;
    let cache = null;
    const client = {
        auth: { getSession: async () => ({ data: { session: sesion ? {} : null }, error: null }) },
        from(tabla) {
            if (tabla === 'app_data') return {
                select: () => ({ eq: () => ({ single: async () => ({ data: { data: appData }, error: null }) }) }),
                upsert: async fila => {
                    escrituras.push({ tabla, fila });
                    return { error: falloGuardado ? new Error('fallo') : null };
                }
            };
            return {
                select: () => ({ order: () => ({ range: async (inicio, fin) => {
                    paginas.push([inicio, fin]);
                    return { data: filas.slice(inicio, fin + 1), error: errorClientes };
                } }) }),
                update: fila => {
                    const filtros = [];
                    const consulta = {
                        eq(campo, valor) { filtros.push([campo, valor]); return consulta; },
                        async select() {
                            escrituras.push({ tabla, fila, filtros });
                            return { data: [{ ...fila, nombre_ps: 'PS', email_ps: 'ps@example.test' }], error: null };
                        }
                    };
                    return consulta;
                },
                insert: fila => ({ select: async () => {
                    escrituras.push({ tabla, fila });
                    return { data: [fila], error: null };
                } })
            };
        }
    };
    const avisos = [];
    const contexto = vm.createContext({
        supabase: { createClient: () => client },
        localStorage: { getItem: () => cache, setItem: (_, valor) => { cache = valor; }, removeItem: () => { cache = null; } },
        mostrarNotificacion: mensaje => avisos.push(mensaje),
        console: { error() {} }
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'datos.js'), 'utf8'), contexto);
    return { contexto, escrituras, paginas, avisos, fallarGuardado: () => { falloGuardado = true; } };
}

test('requiere sesión y no usa una copia local si falla la lectura', async () => {
    const sinSesion = crearApp({ sesion: false });
    await assert.rejects(sinSesion.contexto.cargarDatosIniciales(), /iniciar sesión/);
    assert.equal(sinSesion.escrituras.length, 0);
    const fallo = crearApp({ errorClientes: new Error('RLS') });
    await assert.rejects(fallo.contexto.cargarDatosIniciales(), /RLS/);
    assert.equal(fallo.escrituras.length, 0);
});

test('pagina todos los clientes, conserva id_app y no sustituye los clientes históricos en app_data', async () => {
    const filas = Array.from({ length: 1645 }, (_, i) => ({
        codigo_listado: String(i).padStart(4, '0'), descripcion_listado: `Cliente ${i}`,
        id_app: i + 1, categoria: 'Distribución propia', activo: true, pais: 'Portugal'
    }));
    const app = crearApp({ filas, appData: { clientes: [{ id: 12, nombre: 'Histórico' }], productos: [{ id: 4 }] } });
    const datos = await app.contexto.cargarDatosIniciales();
    assert.deepEqual(app.paginas, [[0, 999], [1000, 1999], [1645, 2644]]);
    assert.equal(datos.clientes.length, 1645);
    assert.equal(datos.clientes[1644].id, 1645);
    assert.equal(datos.clientes[1644].categoria, 'Distribución propia');
    datos.productos.push({ id: 5 });
    assert.equal(await app.contexto.guardarDatos(datos), true);
    assert.deepEqual(JSON.parse(JSON.stringify(app.escrituras[0].fila.data.clientes)), [{ id: 12, nombre: 'Histórico' }]);
    assert.equal(app.escrituras[0].fila.data.productos.length, 2);
});

test('recupera campos históricos solo cuando la tabla tiene valores nulos', async () => {
    const app = crearApp({
        filas: [{ codigo_listado: 'A', id_app: 42, descripcion_listado: 'Actual', categoria: null, activo: false, email: '' }],
        appData: { clientes: [{ id: 42, nombre: 'Anterior', categoria: 'Distribución propia', activo: true, email: 'antiguo@example.test' }], productos: [] }
    });
    const { clientes } = await app.contexto.cargarDatosIniciales();
    assert.equal(clientes[0].nombre, 'Actual');
    assert.equal(clientes[0].categoria, 'Distribución propia');
    assert.equal(clientes[0].activo, false);
    assert.equal(clientes[0].email, '');
});

test('rechaza identificadores ausentes o duplicados antes de permitir escrituras', async () => {
    for (const filas of [
        [{ codigo_listado: 'A', id_app: null }],
        [{ codigo_listado: 'A', id_app: 1 }, { codigo_listado: 'B', id_app: 1 }]
    ]) {
        const app = crearApp({ filas });
        await assert.rejects(app.contexto.cargarDatosIniciales(), /id_app/);
        assert.equal(await app.contexto.guardarDatos({}), false);
        assert.equal(app.escrituras.length, 0);
    }
});

test('no inicia con clientes vacíos si existen clientes históricos', async () => {
    const app = crearApp({ appData: { clientes: [{ id: 1 }], productos: [] } });
    await assert.rejects(app.contexto.cargarDatosIniciales(), /permisos/);
    assert.equal(app.escrituras.length, 0);
});

test('lee y guarda el ID de PrestaShop sin sobrescribir los demás campos PS', async () => {
    const app = crearApp({
        filas: [{ codigo_listado: 'A', descripcion_listado: 'Antes', id_app: 42, id_cliente_ps: 12, activo: true }],
        appData: { clientes: [{ id: 42, idClientePS: 99 }], productos: [] }
    });
    const datos = await app.contexto.cargarDatosIniciales();
    assert.equal(datos.clientes[0].idClientePS, 12);
    const cliente = { ...datos.clientes[0], codigo: 'B', nombre: 'Después', categoria: 'Distribución propia', idClientePS: null };
    await app.contexto.guardarClienteSupabase(cliente, 'A');
    const escritura = app.escrituras[0];
    assert.deepEqual(escritura.filtros, [['codigo_listado', 'A'], ['id_app', 42]]);
    assert.equal(escritura.fila.codigo_listado, 'B');
    assert.equal(escritura.fila.descripcion_listado, 'Después');
    assert.equal(escritura.fila.id_cliente_ps, null);
    assert.equal('nombre_ps' in escritura.fila, false);
    assert.equal(app.contexto.cargarDatos().clientes[0].idClientePS, null);
    assert.equal(app.contexto.cargarDatos().clientes[0].nombre, 'Después');
    await app.contexto.guardarClienteSupabase({ id: 43, codigo: 'C', nombre: 'Nuevo', idClientePS: 77 });
    assert.equal(app.escrituras[1].fila.id_cliente_ps, 77);
    assert.equal(app.contexto.cargarDatos().clientes[1].idClientePS, 77);
});

test('avisa cuando falla el guardado de app_data', async () => {
    const app = crearApp();
    const datos = await app.contexto.cargarDatosIniciales();
    app.fallarGuardado();
    assert.equal(await app.contexto.guardarDatos(datos), false);
    assert.match(app.avisos[0], /No se guardaron/);
});

test('no ejecuta escrituras pendientes después de cerrar la sesión', async () => {
    const app = crearApp();
    const datos = await app.contexto.cargarDatosIniciales();
    const guardado = app.contexto.guardarDatos(datos);
    app.contexto.limpiarDatosSesion();
    assert.equal(await guardado, false);
    assert.equal(app.escrituras.length, 0);
    assert.equal(app.contexto.cargarDatos().productos.length, 0);
});
