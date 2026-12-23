const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const test = require('node:test');

const script = path.join(__dirname, '..', 'scripts', 'migrar-clientes-reordenados.js');
const { cargarEntorno, decodificarCp850 } = require(script);
const cabecera = 'Código Listado;Descripción Listado;ID Cliente PS;Nombre PS;Email PS;Localidad PS;País\n';

async function preparar(t, csv, clientes, existentes = []) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clientes-test-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const archivo = path.join(dir, 'datos.csv');
    fs.writeFileSync(archivo, csv);
    const escrituras = [];
    const servidor = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://localhost');
        if (req.method === 'POST') {
            let cuerpo = '';
            req.on('data', parte => { cuerpo += parte; });
            req.on('end', () => {
                escrituras.push({ url, cuerpo: JSON.parse(cuerpo) });
                res.writeHead(204).end();
            });
        } else if (url.pathname === '/rest/v1/app_data') {
            res.end(JSON.stringify([{ data: { clientes } }]));
        } else {
            const offset = Number(url.searchParams.get('offset'));
            res.end(JSON.stringify(existentes.slice(offset, offset + 1).map(codigo_listado => ({ codigo_listado }))));
        }
    });
    await new Promise(resolve => servidor.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => servidor.close(resolve)));

    function ejecutarConEntorno(variables, pasarArchivo, ...opciones) {
        return new Promise((resolve, reject) => {
            const proceso = spawn(process.execPath, [script, ...(pasarArchivo ? [archivo] : []), ...opciones], {
                env: {
                    ...process.env,
                    SUPABASE_URL: `http://127.0.0.1:${servidor.address().port}`,
                    SUPABASE_SERVICE_ROLE_KEY: 'test',
                    CLIENTES_TABLA: 'clientes_reordenados',
                    ...variables
                }
            });
            let stdout = '';
            let stderr = '';
            proceso.stdout.on('data', parte => { stdout += parte; });
            proceso.stderr.on('data', parte => { stderr += parte; });
            proceso.on('error', reject);
            proceso.on('close', codigo => resolve({ codigo, stdout, stderr }));
        });
    }
    return {
        ejecutar: (...opciones) => ejecutarConEntorno({}, true, ...opciones),
        ejecutarConEntorno,
        archivo,
        escrituras
    };
}

test('simula y luego migra por código, sin insertar filas exclusivas del CSV', async t => {
    const csv = cabecera +
        'A;CSV;42;"Nombre; PS";a@example.test;Madrid;España\n' +
        'C;Solo CSV;8;Otro;c@example.test;Lyon;Francia\n' +
        ';Sin código;;;;;\n';
    const clientes = [
        { codigo: 'A', nombre: 'Nombre JSON', pais: 'Portugal' },
        { codigo: 'B', nombre: 'Sin CSV', pais: 'Italia' },
        { nombre: 'Sin código' }
    ];
    const { ejecutar, escrituras } = await preparar(t, csv, clientes, ['A', 'Z']);
    const simulacion = await ejecutar('--dry-run');
    assert.equal(simulacion.codigo, 0, simulacion.stderr);
    assert.match(simulacion.stdout, /Insertados previstos: 1/);
    assert.match(simulacion.stdout, /Actualizados previstos: 1/);
    assert.match(simulacion.stdout, /Omitidos por falta de código: 2/);
    assert.equal(escrituras.length, 0);

    const resultado = await ejecutar();
    assert.equal(resultado.codigo, 0, resultado.stderr);
    assert.match(resultado.stdout, /Insertados: 1/);
    assert.match(resultado.stdout, /Actualizados: 1/);
    assert.equal(escrituras.length, 1);
    assert.equal(escrituras[0].url.searchParams.get('on_conflict'), 'codigo_listado');
    assert.deepEqual(escrituras[0].cuerpo, [
        {
            codigo_listado: 'A', descripcion_listado: 'CSV', id_cliente_ps: 42,
            nombre_ps: 'Nombre; PS', email_ps: 'a@example.test', localidad_ps: 'Madrid', pais: 'España'
        },
        {
            codigo_listado: 'B', descripcion_listado: 'Sin CSV', id_cliente_ps: null,
            nombre_ps: null, email_ps: null, localidad_ps: null, pais: 'Italia'
        }
    ]);
});

test('importa CSV UTF-8 con comas, comillas escapadas y saltos de línea en campos', async t => {
    const csv = '\uFEFFCódigo Listado,Descripción Listado,ID Cliente PS,Nombre PS,Email PS,Localidad PS,País\r\n' +
        'A,"Descripción, ""especial""",42,"Nombre, PS",a@example.test,"BARQUEIRA, A\n(SANTO ANTONIO)",España\r\n';
    const { ejecutar, escrituras } = await preparar(t, csv, [{ codigo: 'A', nombre: 'Otro', pais: 'Otro' }]);
    const simulacion = await ejecutar('--dry-run');
    assert.equal(simulacion.codigo, 0, simulacion.stderr);
    assert.equal(escrituras.length, 0);
    const resultado = await ejecutar();
    assert.equal(resultado.codigo, 0, resultado.stderr);
    assert.equal(escrituras[0].url.pathname, '/rest/v1/clientes_reordenados');
    assert.equal(escrituras[0].url.searchParams.get('on_conflict'), 'codigo_listado');
    assert.deepEqual(escrituras[0].cuerpo[0], {
        codigo_listado: 'A', descripcion_listado: 'Descripción, "especial"', id_cliente_ps: 42,
        nombre_ps: 'Nombre, PS', email_ps: 'a@example.test',
        localidad_ps: 'BARQUEIRA, A\n(SANTO ANTONIO)', pais: 'España'
    });
});

test('rechaza códigos CSV duplicados antes de escribir', async t => {
    const csv = cabecera + 'A;Uno;1;Uno;;;España\nA;Dos;2;Dos;;;Francia\n';
    const { ejecutar, escrituras } = await preparar(t, csv, []);
    const resultado = await ejecutar();
    assert.notEqual(resultado.codigo, 0);
    assert.match(resultado.stderr, /Código duplicado en el CSV/);
    assert.equal(escrituras.length, 0);
});

test('lee CSV CP850 separado por punto y coma', async t => {
    const texto = cabecera + 'A;Descripción;1;José;;;España\n';
    const caracteres = { 'ó': 0xa2, 'í': 0xa1, 'ñ': 0xa4, 'é': 0x82 };
    const csv = Buffer.from(Array.from(texto, c => caracteres[c] ?? c.charCodeAt(0)));
    const { ejecutar, escrituras } = await preparar(t, csv, [{ codigo: 'A', nombre: 'José' }]);
    const resultado = await ejecutar('--cp850');
    assert.equal(resultado.codigo, 0, resultado.stderr);
    assert.equal(escrituras[0].cuerpo[0].nombre_ps, 'José');
    assert.equal(escrituras[0].cuerpo[0].pais, 'España');
});

test('carga .env sin sobrescribir variables y conserva rutas y caracteres entrecomillados', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clientes-env-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const archivo = path.join(dir, '.env');
    fs.writeFileSync(archivo,
        '# comentario\nSUPABASE_URL=https://ejemplo.test\n' +
        'SUPABASE_SERVICE_ROLE_KEY="clave#prueba"\n' +
        'CLIENTES_REORDENADOS_FILE="C:\\datos\\clientes corregidos.csv"\n');
    const entorno = { SUPABASE_URL: 'https://existente.test' };
    cargarEntorno(archivo, entorno);
    assert.deepEqual(entorno, {
        SUPABASE_URL: 'https://existente.test',
        SUPABASE_SERVICE_ROLE_KEY: 'clave#prueba',
        CLIENTES_REORDENADOS_FILE: 'C:\\datos\\clientes corregidos.csv'
    });
    fs.writeFileSync(archivo, 'SUPABASE_URL="sin cerrar\n');
    assert.throws(() => cargarEntorno(archivo, {}), /Comillas inválidas/);
});

test('el mapa CP850 decodifica también caracteres no presentes en los encabezados', () => {
    assert.equal(decodificarCp850(Buffer.from([0xb5, 0xc6, 0xd6, 0xe0, 0xe9])), 'ÁãÍÓÚ');
});

test('usa archivo por entorno y tabla predeterminada, y rechaza otro destino', async t => {
    const csv = cabecera + 'A;Uno;1;Uno;;;España\n';
    const { ejecutarConEntorno, archivo, escrituras } = await preparar(t, csv, [{ codigo: 'A' }]);
    const opciones = { CLIENTES_TABLA: '', CLIENTES_REORDENADOS_FILE: archivo };
    const resultado = await ejecutarConEntorno(opciones, false);
    assert.equal(resultado.codigo, 0, resultado.stderr);
    assert.equal(escrituras[0].url.pathname, '/rest/v1/clientes_reordenados');

    const rechazado = await ejecutarConEntorno({ CLIENTES_TABLA: 'clientes' }, true);
    assert.notEqual(rechazado.codigo, 0);
    assert.match(rechazado.stderr, /debe ser clientes_reordenados/);
    assert.equal(escrituras.length, 1);
});

test('cancelar la tarea no escribe datos', async t => {
    const { ejecutar, escrituras } = await preparar(t, cabecera, []);
    const resultado = await ejecutar('--confirmar=CANCELAR');
    assert.notEqual(resultado.codigo, 0);
    assert.match(resultado.stderr, /Migración cancelada/);
    assert.equal(escrituras.length, 0);
});

test('rechaza encabezados y clientes JSON inválidos sin escribir', async t => {
    const invalido = await preparar(t, 'codigo;nombre\nA;Uno\n', []);
    const resultadoCsv = await invalido.ejecutar();
    assert.notEqual(resultadoCsv.codigo, 0);
    assert.match(resultadoCsv.stderr, /encabezados requeridos/);
    const jsonInvalido = await preparar(t, cabecera + 'A;Uno;1;Uno;;;España\n', null);
    const resultadoJson = await jsonInvalido.ejecutar();
    assert.notEqual(resultadoJson.codigo, 0);
    assert.match(resultadoJson.stderr, /data.clientes como lista/);
    assert.equal(jsonInvalido.escrituras.length, 0);
});
