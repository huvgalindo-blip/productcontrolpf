#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..');
const COLUMNAS = [
    'Código Listado', 'Descripción Listado', 'ID Cliente PS',
    'Nombre PS', 'Email PS', 'Localidad PS', 'País'
];

function cargarEntorno(archivo, entorno) {
    if (!fs.existsSync(archivo)) return;
    const lineas = fs.readFileSync(archivo, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
    for (const [indice, linea] of lineas.entries()) {
        const contenido = linea.trim();
        if (!contenido || contenido.startsWith('#')) continue;
        const coincidencia = contenido.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!coincidencia) throw new Error(`Línea ${indice + 1} inválida en .env.`);
        const [, nombre, valorOriginal] = coincidencia;
        let valor = valorOriginal.trim();
        if (valor.startsWith('"') || valor.startsWith("'")) {
            const cierre = valor.indexOf(valor[0], 1);
            if (cierre === -1 || !/^\s*(?:#.*)?$/.test(valor.slice(cierre + 1))) {
                throw new Error(`Comillas inválidas en la línea ${indice + 1} de .env.`);
            }
            valor = valor.slice(1, cierre);
        } else {
            valor = valor.split('#', 1)[0].trim();
        }
        if (entorno[nombre] === undefined) entorno[nombre] = valor;
    }
}

function decodificarCp850(bytes) {
    const caracteres =
        '\u00c7\u00fc\u00e9\u00e2\u00e4\u00e0\u00e5\u00e7\u00ea\u00eb\u00e8\u00ef\u00ee\u00ec\u00c4\u00c5' +
        '\u00c9\u00e6\u00c6\u00f4\u00f6\u00f2\u00fb\u00f9\u00ff\u00d6\u00dc\u00f8\u00a3\u00d8\u00d7\u0192' +
        '\u00e1\u00ed\u00f3\u00fa\u00f1\u00d1\u00aa\u00ba\u00bf\u00ae\u00ac\u00bd\u00bc\u00a1\u00ab\u00bb' +
        '\u2591\u2592\u2593\u2502\u2524\u00c1\u00c2\u00c0\u00a9\u2563\u2551\u2557\u255d\u00a2\u00a5\u2510' +
        '\u2514\u2534\u252c\u251c\u2500\u253c\u00e3\u00c3\u255a\u2554\u2569\u2566\u2560\u2550\u256c\u00a4' +
        '\u00f0\u00d0\u00ca\u00cb\u00c8\u0131\u00cd\u00ce\u00cf\u2518\u250c\u2588\u2584\u00a6\u00cc\u2580' +
        '\u00d3\u00df\u00d4\u00d2\u00f5\u00d5\u00b5\u00fe\u00de\u00da\u00db\u00d9\u00fd\u00dd\u00af\u00b4' +
        '\u00ad\u00b1\u2017\u00be\u00b6\u00a7\u00f7\u00b8\u00b0\u00a8\u00b7\u00b9\u00b3\u00b2\u25a0\u00a0';
    return Array.from(bytes, byte => byte < 128 ? String.fromCharCode(byte) : caracteres[byte - 128]).join('');
}

function leerCsv(texto, separador) {
    const filas = [];
    let fila = [];
    let campo = '';
    let entreComillas = false;
    let comillaCerrada = false;

    function terminarFila() {
        fila.push(campo);
        if (fila.some(valor => valor.trim() !== '')) filas.push(fila);
        fila = [];
        campo = '';
        comillaCerrada = false;
    }

    for (let i = 0; i < texto.length; i++) {
        const c = texto[i];
        if (entreComillas) {
            if (c === '"' && texto[i + 1] === '"') {
                campo += '"';
                i++;
            } else if (c === '"') {
                entreComillas = false;
                comillaCerrada = true;
            } else {
                campo += c;
            }
        } else if (c === '"') {
            if (campo !== '' || comillaCerrada) throw new Error('CSV inválido: comilla inesperada.');
            entreComillas = true;
        } else if (c === separador) {
            fila.push(campo);
            campo = '';
            comillaCerrada = false;
        } else if (c === '\r' || c === '\n') {
            if (c === '\r' && texto[i + 1] === '\n') i++;
            terminarFila();
        } else if (comillaCerrada) {
            throw new Error('CSV inválido: caracteres después de una comilla de cierre.');
        } else {
            campo += c;
        }
    }
    if (entreComillas) throw new Error('CSV inválido: falta una comilla de cierre.');
    if (campo !== '' || fila.length || comillaCerrada) terminarFila();
    if (!filas.length) throw new Error('El CSV está vacío.');

    const encabezados = filas.shift().map(valor => valor.trim());
    if (new Set(encabezados).size !== encabezados.length ||
        COLUMNAS.some(nombre => !encabezados.includes(nombre))) {
        throw new Error('El CSV no contiene los encabezados requeridos o contiene duplicados.');
    }
    return filas.map((valores, indice) => {
        if (valores.length !== encabezados.length) {
            throw new Error(`Número incorrecto de columnas en el registro CSV ${indice + 1}.`);
        }
        return Object.fromEntries(encabezados.map((nombre, i) => [nombre, valores[i].trim()]));
    });
}

function textoOpcional(valor) {
    if (valor == null) return null;
    if (typeof valor !== 'string' && typeof valor !== 'number') {
        throw new Error('Se encontró un valor de cliente que no es texto ni número.');
    }
    return String(valor).trim() || null;
}

function idPrestaShop(valor, codigo) {
    if (!valor) return null;
    const numero = Number(valor);
    if (!/^\d+$/.test(valor) || !Number.isInteger(numero) || numero > 2147483647) {
        throw new Error(`ID Cliente PS inválido para el código ${codigo}.`);
    }
    return numero;
}

async function main() {
    cargarEntorno(path.join(RAIZ, '.env'), process.env);
    const argumentos = process.argv.slice(2);
    const dryRun = argumentos.includes('--dry-run');
    const cp850 = argumentos.includes('--cp850');
    const confirmaciones = argumentos.filter(arg => arg.startsWith('--confirmar='));
    if (confirmaciones.length > 1 || (confirmaciones.length === 1 && confirmaciones[0] !== '--confirmar=CONFIRMAR')) {
        throw new Error('Migración cancelada; no se ha escrito ningún dato.');
    }
    const archivos = argumentos.filter(arg => arg !== '--dry-run' && arg !== '--cp850' && !arg.startsWith('--confirmar='));
    if (archivos.length > 1 || archivos.some(arg => arg.startsWith('--'))) {
        throw new Error('Uso: node scripts/migrar-clientes-reordenados.js [archivo.csv] [--dry-run] [--cp850]');
    }
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    const tabla = process.env.CLIENTES_TABLA || 'clientes_reordenados';
    if (!url || !key) throw new Error('Faltan SUPABASE_URL y una clave de Supabase.');
    if (tabla !== 'clientes_reordenados') throw new Error('CLIENTES_TABLA debe ser clientes_reordenados.');

    const archivo = path.resolve(RAIZ, archivos[0] || process.env.CLIENTES_REORDENADOS_FILE || 'NuevaBBDD.csv');
    const bytes = fs.readFileSync(archivo);
    const texto = (cp850 ? decodificarCp850(bytes) : new TextDecoder('utf-8', { fatal: true }).decode(bytes))
        .replace(/^\uFEFF/, '');
    const cabecera = texto.split(/\r?\n/, 1)[0];
    const separador = cabecera.includes(';') ? ';' : ',';
    const filasCsv = leerCsv(texto, separador);
    const csvPorCodigo = new Map();
    let omitidos = 0;
    for (const fila of filasCsv) {
        const codigo = fila['Código Listado'];
        if (!codigo) {
            omitidos++;
            continue;
        }
        if (csvPorCodigo.has(codigo)) throw new Error(`Código duplicado en el CSV: ${codigo}`);
        csvPorCodigo.set(codigo, fila);
    }

    async function consultar(recurso, parametros = {}, opciones = {}) {
        const destino = new URL(recurso, url.replace(/\/+$/, '') + '/rest/v1/');
        for (const [nombre, valor] of Object.entries(parametros)) destino.searchParams.set(nombre, String(valor));
        const respuesta = await fetch(destino, {
            ...opciones,
            headers: {
                apikey: key,
                Authorization: `Bearer ${key}`,
                'Content-Type': 'application/json',
                ...opciones.headers
            }
        });
        const cuerpo = await respuesta.text();
        if (!respuesta.ok) throw new Error(`Supabase respondió ${respuesta.status}: ${cuerpo}`);
        return cuerpo ? JSON.parse(cuerpo) : null;
    }

    const appData = await consultar('app_data', { id: 'eq.1', select: 'data' });
    if (!Array.isArray(appData) || appData.length !== 1 || !Array.isArray(appData[0]?.data?.clientes)) {
        throw new Error('No se encontró app_data.id=1 con data.clientes como lista.');
    }
    const registros = [];
    const codigosJson = new Set();
    let sinCsv = 0;
    for (const cliente of appData[0].data.clientes) {
        if (!cliente || typeof cliente !== 'object' || Array.isArray(cliente)) {
            throw new Error('Se encontró un cliente JSON inválido.');
        }
        const codigo = textoOpcional(cliente.codigo);
        if (!codigo) {
            omitidos++;
            continue;
        }
        if (codigosJson.has(codigo)) throw new Error(`Código duplicado en app_data: ${codigo}`);
        codigosJson.add(codigo);
        const csv = csvPorCodigo.get(codigo);
        if (!csv) sinCsv++;
        registros.push({
            codigo_listado: codigo,
            descripcion_listado: csv ? textoOpcional(csv['Descripción Listado']) : textoOpcional(cliente.nombre),
            id_cliente_ps: csv ? idPrestaShop(csv['ID Cliente PS'], codigo) : null,
            nombre_ps: textoOpcional(csv?.['Nombre PS']),
            email_ps: textoOpcional(csv?.['Email PS']),
            localidad_ps: textoOpcional(csv?.['Localidad PS']),
            pais: csv ? textoOpcional(csv['País']) : textoOpcional(cliente.pais)
        });
    }

    const existentes = new Set();
    let offset = 0;
    while (true) {
        const pagina = await consultar(tabla, {
            select: 'codigo_listado', order: 'codigo_listado.asc', limit: 500, offset
        });
        if (!Array.isArray(pagina)) throw new Error('La respuesta de la tabla de clientes no es una lista.');
        if (!pagina.length) break;
        for (const fila of pagina) existentes.add(fila.codigo_listado);
        offset += pagina.length;
    }

    let insertados = 0;
    let actualizados = 0;
    for (let i = 0; i < registros.length; i += 500) {
        const lote = registros.slice(i, i + 500);
        if (!dryRun) {
            await consultar(tabla, { on_conflict: 'codigo_listado' }, {
                method: 'POST',
                headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
                body: JSON.stringify(lote)
            });
        }
        for (const registro of lote) {
            if (existentes.has(registro.codigo_listado)) actualizados++;
            else insertados++;
        }
    }
    const soloCsv = [...csvPorCodigo.keys()].filter(codigo => !codigosJson.has(codigo)).length;
    console.log(dryRun ? 'Simulación terminada; no se escribió ningún dato.' : 'Migración terminada.');
    console.log(`Insertados${dryRun ? ' previstos' : ''}: ${insertados}`);
    console.log(`Actualizados${dryRun ? ' previstos' : ''}: ${actualizados}`);
    console.log(`Omitidos por falta de código: ${omitidos}`);
    console.log(`Clientes JSON sin coincidencia en CSV: ${sinCsv}`);
    console.log(`Códigos solo en CSV, no migrados: ${soloCsv}`);
}

if (require.main === module) {
    main().catch(error => {
        console.error(`Error: ${error.message}`);
        console.error('Si hubo escrituras, pueden haberse aplicado lotes anteriores.');
        process.exitCode = 1;
    });
}

module.exports = { cargarEntorno, decodificarCp850, leerCsv };
