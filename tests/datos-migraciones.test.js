const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function crearAlmacen(datos) {
    let valor = JSON.stringify(datos);
    const contexto = vm.createContext({
        localStorage: {
            getItem: () => valor,
            setItem: (_clave, nuevoValor) => { valor = nuevoValor; }
        },
        console,
        supabase: { createClient: () => ({
            auth: { getSession: async () => ({ data: { session: {} }, error: null }) },
            from: tabla => tabla === 'app_data' ? {
                select: () => ({ eq: () => ({ single: async () => ({ data: { data: datos }, error: null }) }) }),
                upsert: async () => ({ error: null })
            } : {
                select: () => ({ order: () => ({ range: async () => ({ data: [], error: null }) }) })
            }
        }) }
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'datos.js'), 'utf8'), contexto);
    return {
        cargar: () => contexto.cargarDatosIniciales(),
        leer: () => JSON.parse(valor)
    };
}

test('migra Bola Pequeña 190 con caja pequeña a pequeña y mediana', async () => {
    const app = crearAlmacen({
        tiposBola: {
            'Bola Pequeña 190': {
                peso: 190,
                configuraciones: [{ tipoCaja: 'Pequeña', maxCajas: 25, opcionesBolas: [8, 10, 11] }]
            }
        }
    });

    const datos = JSON.parse(JSON.stringify(await app.cargar()));
    assert.deepEqual(datos.tiposBola['Bola Pequeña 190'].configuraciones, [
        { tipoCaja: 'Pequeña', maxCajas: 25, opcionesBolas: [8, 10, 11] },
        { tipoCaja: 'Mediana', maxCajas: 15, opcionesBolas: [8, 10, 11] }
    ]);
    assert.deepEqual(app.leer().tiposBola['Bola Pequeña 190'].configuraciones, datos.tiposBola['Bola Pequeña 190'].configuraciones);
});

test('no duplica cajas medianas ni altera configuraciones personalizadas', async () => {
    const configuraciones = [
        { tipoCaja: 'Pequeña', maxCajas: 25, opcionesBolas: [8, 10, 11] },
        { tipoCaja: 'Mediana', maxCajas: 12, opcionesBolas: [8, 10] }
    ];
    const app = crearAlmacen({ tiposBola: { 'Bola Pequeña 190': { configuraciones } } });

    const datos = JSON.parse(JSON.stringify(await app.cargar()));
    assert.deepEqual(datos.tiposBola['Bola Pequeña 190'].configuraciones, configuraciones);
});
