const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const test = require('node:test');

const script = path.join(__dirname, '..', 'scripts', 'migrar-clientes-reordenados.js');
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

    function ejecutar(...opciones) {
        return new Promise((resolve, reject) => {
            const proceso = spawn(process.execPath, [script, archivo, ...opciones], {
                env: {
                    ...process.env,
                    SUPABASE_URL: `http://127.0.0.1:${servidor.address().port}`,
                    SUPABASE_SERVICE_ROLE_KEY: 'test',
                    CLIENTES_TABLA: 'clientes_reordenados'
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
    return { ejecutar, escrituras };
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
            codigo_listado: 'A', descripcion_listado: 'Nombre JSON', id_cliente_ps: 42,
            nombre_ps: 'Nombre; PS', email_ps: 'a@example.test', localidad_ps: 'Madrid', pais: 'Portugal'
        },
        {
            codigo_listado: 'B', descripcion_listado: 'Sin CSV', id_cliente_ps: null,
            nombre_ps: null, email_ps: null, localidad_ps: null, pais: 'Italia'
        }
    ]);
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
    const csv = execFileSync('iconv', ['-f', 'UTF-8', '-t', 'CP850'], { input: texto });
    const { ejecutar, escrituras } = await preparar(t, csv, [{ codigo: 'A', nombre: 'José' }]);
    const resultado = await ejecutar('--cp850');
    assert.equal(resultado.codigo, 0, resultado.stderr);
    assert.equal(escrituras[0].cuerpo[0].nombre_ps, 'José');
    assert.equal(escrituras[0].cuerpo[0].pais, 'España');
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
