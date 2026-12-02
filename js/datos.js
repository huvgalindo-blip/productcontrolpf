/**
 * ============================================================
 * MÓDULO: DATOS (v9 - Estructura Blindada)
 * ============================================================
 */

// --- CONFIGURACIÓN DE SUPABASE ---
const SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co';
// ⚠️ PEGA AQUÍ TU CLAVE COMPLETA (empieza por sb_publishable_)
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
        pestanasMasa: []
    };
}

// Asegura que los datos tengan todas las propiedades necesarias
function asegurarEstructuraCompleta(datos) {
    const estructura = obtenerEstructuraVacia();
    if (!datos) return estructura;
    
    // Fusionar los datos existentes con la estructura por defecto
    // (los datos existentes sobreescriben la estructura vacía)
    const datosFinales = { ...estructura, ...datos };
    
    // Asegurar que los arrays sean arrays
    if (!Array.isArray(datosFinales.clientes)) datosFinales.clientes = [];
    if (!Array.isArray(datosFinales.productos)) datosFinales.productos = [];
    
    // Asegurar que los objetos sean objetos
    if (typeof datosFinales.produccion !== 'object' || datosFinales.produccion === null) datosFinales.produccion = {};
    if (typeof datosFinales.ordenesAmasado !== 'object' || datosFinales.ordenesAmasado === null) datosFinales.ordenesAmasado = {};
    if (typeof datosFinales.tiposBola !== 'object' || datosFinales.tiposBola === null) datosFinales.tiposBola = {};
    if (typeof datosFinales.recetasMasa !== 'object' || datosFinales.recetasMasa === null) datosFinales.recetasMasa = {};
    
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
    let datosLocales = cargarDatosLocales();
    datosLocales = asegurarEstructuraCompleta(datosLocales);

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
                // Asegurar que los datos de la nube tienen la estructura completa
                const datosNube = asegurarEstructuraCompleta(data.data);
                guardarDatosLocales(datosNube);
                return datosNube;
            } else {
                console.warn('⚠️ No se encontraron datos en Supabase. Usando locales.');
                return datosLocales;
            }
        } catch (error) {
            console.error('❌ Error cargando de Supabase. Usando caché local.', error);
            return datosLocales;
        }
    }
    return datosLocales;
}

// --- GUARDADO DE DATOS ---
async function guardarDatos(datos) {
    // Guardar siempre en local primero
    guardarDatosLocales(datos);

    const client = inicializarSupabase();
    if (!client) return true;

    try {
        // Asegurar que los datos tienen la estructura completa antes de guardar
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
