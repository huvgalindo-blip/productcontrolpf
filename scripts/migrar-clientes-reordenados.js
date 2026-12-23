#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const COLUMNAS = [
    'Código Listado', 'Descripción Listado', 'ID Cliente PS',
    'Nombre PS', 'Email PS', 'Localidad PS', 'País'
];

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
    const argumentos = process.argv.slice(2);
    const dryRun = argumentos.includes('--dry-run');
    const cp850 = argumentos.includes('--cp850');
    const archivos = argumentos.filter(arg => arg !== '--dry-run' && arg !== '--cp850');
    if (archivos.length > 1 || archivos.some(arg => arg.startsWith('--'))) {
        throw new Error('Uso: node scripts/migrar-clientes-reordenados.js [archivo.csv] [--dry-run] [--cp850]');
    }
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    const tabla = process.env.CLIENTES_TABLA || 'clientes';
    if (!url || !key) throw new Error('Faltan SUPABASE_URL y una clave de Supabase.');
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tabla)) throw new Error('CLIENTES_TABLA no es válida.');

    const archivo = path.resolve(archivos[0] || 'NuevaBBDD.csv');
    const bytes = cp850
        ? execFileSync('iconv', ['-f', 'CP850', '-t', 'UTF-8', archivo], { maxBuffer: 50 * 1024 * 1024 })
        : fs.readFileSync(archivo);
    const texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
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
            descripcion_listado: textoOpcional(cliente.nombre) || textoOpcional(csv?.['Descripción Listado']),
            id_cliente_ps: csv ? idPrestaShop(csv['ID Cliente PS'], codigo) : null,
            nombre_ps: textoOpcional(csv?.['Nombre PS']),
            email_ps: textoOpcional(csv?.['Email PS']),
            localidad_ps: textoOpcional(csv?.['Localidad PS']),
            pais: textoOpcional(cliente.pais) || textoOpcional(csv?.['País'])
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

main().catch(error => {
    console.error(`Error: ${error.message}`);
    console.error('Si hubo escrituras, pueden haberse aplicado lotes anteriores.');
    process.exitCode = 1;
});
