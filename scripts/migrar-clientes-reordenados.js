#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://lrwrspbfjxjnokjbylic.supabase.co';
const SUPABASE_KEY =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    'sb_publishable_sFdv8MtxMnlrOZcYLiOHVg_13U81n_O';
const CSV_FILE = process.env.CLIENTES_REORDENADOS_FILE ||
    path.join(process.cwd(), 'data', 'clientes-reordenados.csv');
const DRY_RUN = process.argv.includes('--dry-run');

function leerCsv(texto) {
    const filas = [];
    let fila = [];
    let campo = '';
    let entreComillas = false;

    for (let i = 0; i < texto.length; i++) {
        const caracter = texto[i];
        if (caracter === '"') {
            if (entreComillas && texto[i + 1] === '"') {
                campo += '"';
                i++;
            } else {
                entreComillas = !entreComillas;
            }
        } else if (caracter === ',' && !entreComillas) {
            fila.push(campo);
            campo = '';
        } else if ((caracter === '\n' || caracter === '\r') && !entreComillas) {
            if (caracter === '\r' && texto[i + 1] === '\n') i++;
            fila.push(campo);
            if (fila.some(valor => valor.trim() !== '')) filas.push(fila);
            fila = [];
            campo = '';
        } else {
            campo += caracter;
        }
    }

    if (campo !== '' || fila.length > 0) {
        fila.push(campo);
        if (fila.some(valor => valor.trim() !== '')) filas.push(fila);
    }

    if (filas.length < 2) return [];
    const encabezados = filas.shift().map(valor => valor.trim());
    return filas.map(valores => Object.fromEntries(
        encabezados.map((encabezado, indice) => [encabezado, (valores[indice] || '').trim()])
    ));
}

function normalizarFilaCsv(fila) {
    const codigo = fila['Código Listado'] || fila.codigo_listado;
    if (!codigo) return null;
    const id = fila['ID Cliente PS'] || fila.id_cliente_ps;
    return {
        codigo_listado: String(codigo).trim(),
        descripcion_listado: String(fila['Descripción Listado'] || fila.descripcion_listado || '').trim() || null,
        id_cliente_ps: id && /^\d+$/.test(String(id).trim()) ? Number(String(id).trim()) : null,
        nombre_ps: String(fila['Nombre PS'] || fila.nombre_ps || '').trim() || null,
        email_ps: String(fila['Email PS'] || fila.email_ps || '').trim() || null,
        localidad_ps: String(fila['Localidad PS'] || fila.localidad_ps || '').trim() || null,
        pais: String(fila.País || fila.pais || 'España').trim() || 'España'
    };
}

async function consultarSupabase(ruta, opciones = {}) {
    const respuesta = await fetch(`${SUPABASE_URL}/rest/v1/${ruta}`, {
        ...opciones,
        headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
            ...(opciones.headers || {})
        }
    });

    if (!respuesta.ok) {
        throw new Error(`Supabase ${respuesta.status}: ${await respuesta.text()}`);
    }
    const texto = await respuesta.text();
    return texto ? JSON.parse(texto) : null;
}

async function main() {
    if (!fs.existsSync(CSV_FILE)) {
        throw new Error(`No existe el CSV reordenado: ${CSV_FILE}`);
    }

    const filasCsv = leerCsv(fs.readFileSync(CSV_FILE, 'utf8'))
        .map(normalizarFilaCsv)
        .filter(Boolean);
    if (filasCsv.length === 0) throw new Error('El CSV reordenado no contiene filas.');

    const filasPorCodigo = new Map();
    for (const fila of filasCsv) {
        if (filasPorCodigo.has(fila.codigo_listado)) {
            throw new Error(`Código Listado duplicado en el CSV: ${fila.codigo_listado}`);
        }
        filasPorCodigo.set(fila.codigo_listado, fila);
    }

    const appData = await consultarSupabase('app_data?id=eq.1&select=data');
    const clientes = Array.isArray(appData?.[0]?.data?.clientes)
        ? appData[0].data.clientes
        : [];

    const clientesPorCodigo = new Map();
    for (const cliente of clientes) {
        const codigo = String(cliente?.codigo ?? '').trim();
        if (!codigo) continue;
        if (!clientesPorCodigo.has(codigo)) {
            clientesPorCodigo.set(codigo, cliente);
        }
    }

    const registros = [];
    const codigos = new Set([
        ...clientesPorCodigo.keys(),
        ...filasPorCodigo.keys()
    ]);

    for (const codigo of codigos) {
        const antiguo = clientesPorCodigo.get(codigo);
        const reordenado = filasPorCodigo.get(codigo);
        registros.push({
            codigo_listado: codigo,
            descripcion_listado: reordenado?.descripcion_listado ||
                String(antiguo?.nombre ?? antiguo?.descripcion ?? '').trim() || null,
            id_cliente_ps: reordenado?.id_cliente_ps ?? null,
            nombre_ps: reordenado?.nombre_ps ?? null,
            email_ps: reordenado?.email_ps ?? null,
            localidad_ps: reordenado?.localidad_ps ?? null,
            pais: reordenado?.pais || String(antiguo?.pais ?? '').trim() || 'España'
        });
    }

    console.log(`Clientes actuales app_data: ${clientesPorCodigo.size}`);
    console.log(`Clientes del CSV reordenado: ${filasPorCodigo.size}`);
    console.log(`Registros finales a sincronizar: ${registros.length}`);
    console.log(`Sin coincidencia en CSV: ${registros.filter(r => !filasPorCodigo.has(r.codigo_listado)).length}`);

    if (DRY_RUN) {
        console.log(JSON.stringify(registros.slice(0, 5), null, 2));
        return;
    }

    await consultarSupabase('clientes_reordenados?on_conflict=codigo_listado', {
        method: 'POST',
        headers: {
            Prefer: 'resolution=merge-duplicates',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(registros)
    });

    console.log(`Sincronización completada: ${registros.length} clientes.`);
}

main().catch(error => {
    console.error(error);
    process.exit(1);
});
