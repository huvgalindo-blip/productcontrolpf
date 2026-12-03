/**
 * ============================================================
 * MÓDULO: DATOS (v11 - Sincronización con Supabase y Fallback Local)
 * ============================================================
 */

// --- CONFIGURACIÓN DE SUPABASE ---
const SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co';

// 🔴 IMPORTANTE: PEGA AQUÍ TU CLAVE COMPLETA (empieza por sb_publishable_)
// Asegúrate de que NO tenga espacios al principio ni al final y que esté COMPLETA.
const SUPABASE_ANON_KEY = 'sb_publishable_sFdv8MtxMnlrOZcYLiOHVg_13U81n_O'; 

const TABLA_DATOS = 'app_data';
const ID_FIJO = 1;

let supabaseClient = null;

// Estructura de datos por defecto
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
        configuracion: {
            costeManoObraHora: 15,
            diasCaducidad: 5
        }
    };
}

// Asegura que los datos tengan todas las propiedades necesarias
function asegurarEstructuraCompleta(datos) {
    const estructura = obtenerEstructuraVacia();
    if (!datos) return estructura;
    
    const datosFinales = { ...estructura, ...datos };
    
    // Asegurar arrays
    if (!Array.isArray(datosFinales.clientes)) datosFinales.clientes = [];
    if (!Array.isArray(datosFinales.productos)) datosFinales.productos = [];
    
    // Asegurar objetos
    if (typeof datosFinales.produccion !== 'object' || datosFinales.produccion === null) datosFinales.produccion = {};
    if (typeof datosFinales.ordenesAmasado !== 'object' || datosFinales.ordenesAmasado === null) datosFinales.ordenesAmasado = {};
    if (typeof datosFinales.tiposBola !== 'object' || datosFinales.tiposBola === null) datosFinales.tiposBola = {};
    if (typeof datosFinales.recetasMasa !== 'object' || datosFinales.recetasMasa === null) datosFinales.recetasMasa = {};
    if (typeof datosFinales.configuracion !== 'object' || datosFinales.configuracion === null) datosFinales.configuracion = { costeManoObraHora: 15, diasCaducidad: 5 };
    
    return datosFinales;
}

// Inicializar el cliente de Supabase
function inicializarSupabase() {
    if (supabaseClient) return supabaseClient;
    try {
        if (typeof supabase === 'undefined') {
            console.warn('⚠️ La librería de Supabase no está cargada. La app funcionará solo en local.');
            return null;
        }
        
        // Validación básica de la clave (para evitar errores de copia/pegado)
        if (!SUPABASE_ANON_KEY || SUPABASE_ANON_KEY === 'TU_CLAVE_PUBLISHABLE_AQUI' || SUPABASE_ANON_KEY.length < 30) {
            console.error('❌ ERROR: La clave de Supabase no está configurada o está incompleta. Revisa la línea 9 de datos.js.');
            return null;
        }

        // 🔥 CONFIGURACIÓN CLAVE PARA CLAVES 'publishable'
        supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            global: {
                headers: {
                    // Forzamos que la clave vaya SOLO en 'apikey' y no en 'Authorization'
                    'apikey': SUPABASE_ANON_KEY
                }
            },
            auth: {
                // Evitamos que el SDK intente usar la clave como un token de sesión JWT
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false
            }
        });
        
        return supabaseClient;
    } catch (error) {
        console.error('❌ Error al inicializar Supabase:', error);
        return null;
    }
}

// --- CARGA DE DATOS ---
async function cargarDatos() {
    // 1. Cargar desde localStorage (para arranque rápido y offline)
    let datosLocales = cargarDatosLocales();
    datosLocales = asegurarEstructuraCompleta(datosLocales);

    // 2. Intentar cargar desde Supabase (prioridad)
    const client = inicializarSupabase();
    if (client) {
        try {
            console.log('☁️ Intentando cargar desde Supabase...');
            const { data, error } = await client
                .from(TABLA_DATOS)
                .select('data')
                .eq('id', ID_FIJO)
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    console.warn('⚠️ La tabla app_data está vacía. Se usará local.');
                    return datosLocales;
                }
                throw error;
            }

            if (data && data.data) {
                console.log('✅ Datos cargados desde Supabase.');
                const datosNube = asegurarEstructuraCompleta(data.data);
                guardarDatosLocales(datosNube);
                return datosNube;
            } else {
                console.warn('⚠️ No se encontraron datos en Supabase. Usando locales.');
                return datosLocales;
            }
        } catch (error) {
            console.error('❌ Error cargando de Supabase. Usando caché local.', error);
            // Aquí imprimimos el detalle del error para que puedas verlo en consola
            if (error.message) console.error('   -> Mensaje:', error.message);
            if (error.details) console.error('   -> Detalles:', error.details);
            if (error.hint) console.error('   -> Pista:', error.hint);
            return datosLocales;
        }
    }
    return datosLocales;
}

// --- GUARDADO DE DATOS ---
async function guardarDatos(datos) {
    // 1. Guardar siempre en local primero
    guardarDatosLocales(datos);

    // 2. Intentar guardar en Supabase
    const client = inicializarSupabase();
    if (!client) return true;

    try {
        const datosSeguros = asegurarEstructuraCompleta(datos);
        
        const payload = {
            data: datosSeguros,
            updated_at: new Date().toISOString()
        };

        const { error } = await client
            .from(TABLA_DATOS)
            .upsert({
                id: ID_FIJO,
                ...payload
            }, { onConflict: 'id' });

        if (error) {
            console.error('❌ Error guardando en Supabase:', error);
            throw error;
        } else {
            console.log('✅ Datos guardados en Supabase correctamente.');
        }
        return true;

    } catch (error) {
        console.error('❌ Error crítico guardando en Supabase:', error);
        return false;
    }
}

// --- FUNCIONES AUXILIARES PARA LOCALSTORAGE ---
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
    try {
        localStorage.setItem('qualityPizzafresh_datos', JSON.stringify(datos));
    } catch (e) {
        console.error('Error guardando en localStorage:', e);
    }
}
