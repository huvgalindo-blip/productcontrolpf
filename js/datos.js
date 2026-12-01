/**
 * ============================================================
 * MÓDULO: DATOS (v8 - Supabase con Publishable Key)
 * ============================================================
 * Este módulo gestiona la carga y guardado de datos.
 * - Usa localStorage como caché local para funcionar offline.
 * - Sincroniza con Supabase (tabla 'app_data', fila id=1).
 * - Utiliza el método UPSERT para evitar errores de duplicado.
 * ============================================================
 */

// --- CONFIGURACIÓN DE SUPABASE ---
const SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co';
// ⚠️ Asegúrate de que esta clave está completa. Empieza por 'sb_publishable_...'
const SUPABASE_ANON_KEY = 'sb_publishable_sFdv8MtxMnlrOZcYLiOHVg_13U81n_O'; 
const TABLA_DATOS = 'app_data';
const ID_FIJO = 1;

let supabaseClient = null;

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
    // 1. Intentar cargar desde localStorage primero (arranque rápido)
    let datosLocales = cargarDatosLocales();

    // 2. Intentar cargar desde Supabase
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
                // Si el error es porque no hay filas (PGRST116), no es un error crítico, solo significa que la tabla está vacía
                if (error.code === 'PGRST116') {
                    console.warn('⚠️ La tabla app_data está vacía. Se usará local.');
                    return datosLocales || {};
                }
                throw error;
            }

            if (data && data.data) {
                console.log('✅ Datos cargados desde Supabase.');
                guardarDatosLocales(data.data);
                return data.data;
            } else {
                console.warn('⚠️ No se encontraron datos en Supabase. Usando locales.');
                return datosLocales || {};
            }
        } catch (error) {
            console.error('❌ Error cargando de Supabase. Usando caché local.', error);
            return datosLocales || {};
        }
    }
    return datosLocales || {};
}

// --- GUARDADO DE DATOS ---
async function guardarDatos(datos) {
    // 1. Guardar SIEMPRE en local primero (para no perder datos si falla la red)
    guardarDatosLocales(datos);

    // 2. Intentar guardar en Supabase
    const client = inicializarSupabase();
    if (!client) return true;

    try {
        // Preparamos el objeto a guardar.
        const payload = {
            data: datos,
            updated_at: new Date().toISOString()
        };

        // Usamos UPSERT (Insertar o Actualizar).
        // Si la fila id=1 existe, la actualiza. Si no, la crea.
        // Esto soluciona el problema de que la app intentaba hacer INSERT en lugar de UPDATE.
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
