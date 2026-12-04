/**
 * ============================================================
 * MÓDULO: DATOS (v12 - Sincronización en Segundo Plano)
 * ============================================================
 * Estrategia:
 * 1. Al cargar, se lee de Supabase y se guarda en localStorage.
 * 2. Al guardar, se actualiza localStorage primero (instantáneo) y luego
 *    se envía a Supabase en segundo plano (sin bloquear la app).
 * 3. La app siempre lee de localStorage (que es rápido y fiable).
 * ============================================================
 */

// --- CONFIGURACIÓN DE SUPABASE ---
const SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co';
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
    
    if (!Array.isArray(datosFinales.clientes)) datosFinales.clientes = [];
    if (!Array.isArray(datosFinales.productos)) datosFinales.productos = [];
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
        supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        return supabaseClient;
    } catch (error) {
        console.error('❌ Error al inicializar Supabase:', error);
        return null;
    }
}

// --- CARGA DE DATOS ---
async function cargarDatos() {
    // 1. Cargar desde localStorage (rápido y fiable)
    let datosLocales = cargarDatosLocales();
    datosLocales = asegurarEstructuraCompleta(datosLocales);

    // 2. Intentar cargar desde Supabase y actualizar local (en segundo plano si es posible)
    const client = inicializarSupabase();
    if (client) {
        try {
            console.log('☁️ Sincronizando con Supabase al cargar...');
            const { data, error } = await client
                .from(TABLA_DATOS)
                .select('data')
                .eq('id', ID_FIJO)
                .single();

            if (!error && data && data.data) {
                console.log('✅ Datos cargados desde Supabase. Actualizando local...');
                const datosNube = asegurarEstructuraCompleta(data.data);
                // Guardamos en local para futuras lecturas
                guardarDatosLocales(datosNube);
                return datosNube;
            } else if (error && error.code === 'PGRST116') {
                console.warn('⚠️ La tabla app_data está vacía. Se usará local.');
            } else if (error) {
                console.warn('⚠️ Error cargando de Supabase. Se usará local.', error);
            }
        } catch (error) {
            console.error('❌ Error crítico cargando de Supabase. Usando caché local.', error);
        }
    }
    return datosLocales;
}

// --- GUARDADO DE DATOS ---
async function guardarDatos(datos) {
    // 1. Guardar SIEMPRE en local primero (instantáneo)
    const datosSeguros = asegurarEstructuraCompleta(datos);
    guardarDatosLocales(datosSeguros);

    // 2. Intentar guardar en Supabase en segundo plano (sin bloquear la app)
    const client = inicializarSupabase();
    if (client) {
        // No usamos await aquí para que la app no se bloquee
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
                    console.log('✅ Datos guardados en Supabase (segundo plano).');
                }
            })
            .catch(error => {
                console.error('❌ Error crítico guardando en Supabase (segundo plano):', error);
            });
    }
    return true;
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
