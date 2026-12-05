/**
 * ============================================================
 * MÓDULO: DATOS (v16 - Blindado contra sobreescritura de caché)
 * ============================================================
 */

const SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_sFdv8MtxMnlrOZcYLiOHVg_13U81n_O'; 
const TABLA_DATOS = 'app_data';
const ID_FIJO = 1;

let supabaseClient = null;
// Variable para evitar que una lectura sobrescriba un guardado reciente
let ignorarSiguienteCarga = false; 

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

// --- CARGA DE DATOS ---
async function cargarDatos() {
    // Si acabamos de guardar, ignoramos la siguiente carga de la nube para evitar sobreescribir
    if (ignorarSiguienteCarga) {
        console.log('⏸️ Carga desde Supabase omitida (protegiendo guardado reciente).');
        ignorarSiguienteCarga = false;
        let datosLocales = cargarDatosLocales();
        return asegurarEstructuraCompleta(datosLocales);
    }

    const client = inicializarSupabase();
    if (client) {
        try {
            const { data, error } = await client
                .from(TABLA_DATOS)
                .select('data')
                .eq('id', ID_FIJO)
                .single();

            if (error && error.code !== 'PGRST116') throw error;

            if (data && data.data) {
                console.log('✅ Datos cargados desde Supabase.');
                const datosNube = asegurarEstructuraCompleta(data.data);
                guardarDatosLocales(datosNube);
                return datosNube;
            } else {
                console.warn('⚠️ No hay datos en Supabase. Creando estructura inicial...');
                const datosVacios = obtenerEstructuraVacia();
                await guardarDatos(datosVacios);
                return datosVacios;
            }
        } catch (error) {
            console.error('❌ Error cargando de Supabase:', error);
            let datosLocales = cargarDatosLocales();
            return asegurarEstructuraCompleta(datosLocales);
        }
    }
    let datosLocales = cargarDatosLocales();
    return asegurarEstructuraCompleta(datosLocales);
}

// --- GUARDADO DE DATOS ---
async function guardarDatos(datos) {
    const datosSeguros = asegurarEstructuraCompleta(datos);
    guardarDatosLocales(datosSeguros);
    
    const client = inicializarSupabase();
    if (!client) return true;

    try {
        console.log('☁️ Guardando en Supabase...');
        const { error } = await client
            .from(TABLA_DATOS)
            .upsert({
                id: ID_FIJO,
                data: datosSeguros,
                updated_at: new Date().toISOString()
            }, { onConflict: 'id' });

        if (error) {
            console.error('❌ Error guardando en Supabase:', error);
            return false;
        }
        
        console.log('✅ Datos guardados en Supabase correctamente.');
        
        // ACTIVAMOS EL BLOQUEO: La próxima vez que se intente cargar, se ignorará
        // para que no sobreescriba lo que acabamos de guardar con datos viejos.
        ignorarSiguienteCarga = true;
        
        return true;
    } catch (error) {
        console.error('❌ Error crítico guardando en Supabase:', error);
        return false;
    }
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
    try {
        localStorage.setItem('qualityPizzafresh_datos', JSON.stringify(datos));
    } catch (e) {
        console.error('Error guardando en localStorage:', e);
    }
}
