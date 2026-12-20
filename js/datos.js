/**
 * ============================================================
 * MÓDULO: DATOS (v17 - Independencia Total de la Nube)
 * ============================================================
 * Estrategia:
 * - Al cargar la app, se pide a Supabase UNA VEZ y se guarda en memoria.
 * - A partir de ahí, la app trabaja con la memoria (localStorage).
 * - Al guardar, se guarda en memoria Y en Supabase (en segundo plano).
 * - La app NUNCA vuelve a pedir datos a Supabase hasta que se recarga.
 * ============================================================
 */

const SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_sFdv8MtxMnlrOZcYLiOHVg_13U81n_O'; 
const TABLA_DATOS = 'app_data';
const ID_FIJO = 1;

let supabaseClient = null;
// Bandera para saber si ya hemos cargado los datos iniciales
let datosInicialesCargados = false;
// Copia de respaldo por si localStorage no está disponible
let datosEnMemoria = null;

function obtenerEstructuraVacia() {
    return {
        clientes: [],
        productos: [],
        produccion: {},
        ordenesAmasado: {},
        tiposBola: {},
        recetasMasa: {},
        recetaActivaMasa: null,
        pestanasMasa: [],
        configuracion: { costeManoObraHora: 15, diasCaducidad: 5 }
    };
}

function asegurarEstructuraCompleta(datos) {
    const estructura = obtenerEstructuraVacia();
    if (!datos) return estructura;
    const datosFinales = { ...estructura, ...datos };
    if (!Array.isArray(datosFinales.clientes)) datosFinales.clientes = [];
    if (!Array.isArray(datosFinales.productos)) datosFinales.productos = [];
    if (typeof datosFinales.produccion !== 'object' || datosFinales.produccion === null) datosFinales.produccion = {};
    if (typeof datosFinales.ordenesAmasado !== 'object' || datosFinales.ordenesAmasado === null) datosFinales.ordenesAmasado = {};
    if (typeof datosFinales.tiposBola !== 'object' || datosFinales.tiposBola === null) datosFinales.tiposBola = {};
    if (typeof datosFinales.recetasMasa !== 'object' || datosFinales.recetasMasa === null) datosFinales.recetasMasa = {};
    if (typeof datosFinales.configuracion !== 'object' || datosFinales.configuracion === null) datosFinales.configuracion = { costeManoObraHora: 15, diasCaducidad: 5 };
    return datosFinales;
}

function migrarConfiguracionBolaPequena190(datos) {
    const tipo = datos?.tiposBola?.['Bola Pequeña 190'];
    const configuraciones = tipo?.configuraciones;
    if (!Array.isArray(configuraciones) || configuraciones.some(config => config?.tipoCaja === 'Mediana')) return false;
    if (configuraciones.length !== 1) return false;

    const pequena = configuraciones[0];
    if (pequena?.tipoCaja !== 'Pequeña' || pequena.maxCajas !== 25 ||
        !Array.isArray(pequena.opcionesBolas) ||
        JSON.stringify(pequena.opcionesBolas) !== JSON.stringify([8, 10, 11])) return false;

    configuraciones.push({
        tipoCaja: 'Mediana',
        maxCajas: 15,
        opcionesBolas: [...pequena.opcionesBolas]
    });
    return true;
}

function inicializarSupabase() {
    if (supabaseClient) return supabaseClient;
    try {
        if (typeof supabase === 'undefined') return null;
        supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        return supabaseClient;
    } catch (error) {
        console.error('❌ Error al inicializar Supabase:', error);
        return null;
    }
}

// --- LECTURA SÍNCRONA (FUENTE DE VERDAD EN EJECUCIÓN: MEMORIA LOCAL) ---
// Nunca consulta Supabase. Devuelve un objeto, no una Promesa.
function cargarDatos() {
    return asegurarEstructuraCompleta(cargarDatosLocales() || datosEnMemoria);
}

// --- CARGA INICIAL DESDE SUPABASE (SOLO UNA VEZ, AL ARRANCAR) ---
async function cargarDatosIniciales() {
    if (datosInicialesCargados) return cargarDatos();

    // Si es la primera vez, intentamos cargar de Supabase
    const client = inicializarSupabase();
    if (client) {
        try {
            console.log('☁️ Cargando datos iniciales desde Supabase...');
            const { data, error } = await client
                .from(TABLA_DATOS)
                .select('data')
                .eq('id', ID_FIJO)
                .single();

            if (error && error.code !== 'PGRST116') throw error;

            if (data && data.data) {
                console.log('✅ Datos cargados desde Supabase. Guardando en memoria local.');
                const datosNube = asegurarEstructuraCompleta(data.data);
                if (migrarConfiguracionBolaPequena190(datosNube)) {
                    await guardarDatos(datosNube);
                } else {
                    guardarDatosLocales(datosNube);
                }
                datosInicialesCargados = true;
                return datosNube;
            } else {
                console.warn('⚠️ No hay datos en Supabase. Creando estructura inicial...');
                const datosVacios = obtenerEstructuraVacia();
                await guardarDatos(datosVacios);
                datosInicialesCargados = true;
                return datosVacios;
            }
        } catch (error) {
            console.error('❌ Error cargando de Supabase. Usando caché local:', error);
            let datosLocales = asegurarEstructuraCompleta(cargarDatosLocales());
            if (migrarConfiguracionBolaPequena190(datosLocales)) await guardarDatos(datosLocales);
            datosInicialesCargados = true;
            return datosLocales;
        }
    }
    
    // Si no hay cliente, usar local
    let datosLocales = asegurarEstructuraCompleta(cargarDatosLocales());
    if (migrarConfiguracionBolaPequena190(datosLocales)) await guardarDatos(datosLocales);
    datosInicialesCargados = true;
    return datosLocales;
}

// --- GUARDADO DE DATOS (MEMORIA + NUBE EN SEGUNDO PLANO) ---
async function guardarDatos(datos) {
    const datosSeguros = asegurarEstructuraCompleta(datos);
    
    // 1. Guardar SIEMPRE en memoria local primero (instantáneo)
    guardarDatosLocales(datosSeguros);
    
    // 2. Enviar a Supabase en segundo plano (sin esperar)
    const client = inicializarSupabase();
    if (client) {
        console.log('☁️ Guardando en Supabase (segundo plano)...');
        client
            .from(TABLA_DATOS)
            .upsert({
                id: ID_FIJO,
                data: datosSeguros,
                updated_at: new Date().toISOString()
            }, { onConflict: 'id' })
            .then(({ error }) => {
                if (error) {
                    console.error('❌ Error guardando en Supabase (segundo plano):', error);
                } else {
                    console.log('✅ Datos guardados en Supabase correctamente.');
                }
            })
            .catch(error => {
                console.error('❌ Error crítico guardando en Supabase (segundo plano):', error);
            });
    }
    
    return true;
}

// --- FUNCIONES AUXILIARES ---
function cargarDatosLocales() {
    try {
        const datosStr = localStorage.getItem('qualityPizzafresh_datos');
        return datosStr ? JSON.parse(datosStr) : null;
    } catch (e) {
        console.error('Error leyendo localStorage:', e);
        return null;
    }
}

function guardarDatosLocales(datos) {
    datosEnMemoria = datos;
    try {
        localStorage.setItem('qualityPizzafresh_datos', JSON.stringify(datos));
    } catch (e) {
        console.error('Error guardando en localStorage:', e);
    }
}
