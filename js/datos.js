/**
 * ============================================================
 * MÓDULO: DATOS (v13 - Completo, con Candado y Guardado)
 * ============================================================
 */

// --- CONFIGURACIÓN DE SUPABASE ---
const SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co';

// 🔴 IMPORTANTE: PEGA AQUÍ TU CLAVE COMPLETA (empieza por sb_publishable_)
const SUPABASE_ANON_KEY = 'sb_publishable_sFdv8MtxMnlrOZcYLiOHVg_13U81n_O'; 

const TABLA_DATOS = 'app_data';
const ID_FIJO = 1;

let supabaseClient = null;
let guardandoEnProgreso = false;
let timeoutGuardado = null;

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

        // Configuración forzada para claves 'publishable'
        supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            global: {
                headers: {
                    'apikey': SUPABASE_ANON_KEY // Forzar que vaya SOLO en 'apikey'
                }
            },
            auth: {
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

// --- CARGA DE DATOS (Con Candado Anti-Bucles) ---
let ultimaCarga = 0;
let cargandoActualmente = false;

async function cargarDatos() {
    // CANDADO: Si ya se cargó hace menos de 2 segundos, no volver a cargar
    const ahora = Date.now();
    if (cargandoActualmente || (ahora - ultimaCarga < 2000)) {
        console.warn('⏳ Carga omitida (anti-bucle). Usando datos en memoria.');
        return asegurarEstructuraCompleta(cargarDatosLocales());
    }

    cargandoActualmente = true;
    console.log('☁️ Intentando cargar desde Supabase (prioridad)...');
    
    const client = inicializarSupabase();
    
    if (client) {
        try {
            const { data, error } = await client
                .from(TABLA_DATOS)
                .select('data')
                .eq('id', ID_FIJO)
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    console.warn('⚠️ Tabla vacía. Usando local.');
                    return asegurarEstructuraCompleta(cargarDatosLocales());
                }
                throw error;
            }

            if (data && data.data) {
                console.log('✅ Datos cargados desde Supabase (con prioridad).');
                const datosNube = asegurarEstructuraCompleta(data.data);
                guardarDatosLocales(datosNube);
                ultimaCarga = Date.now(); // Actualizar el candado
                cargandoActualmente = false;
                return datosNube;
            }
        } catch (error) {
            console.error('❌ Error cargando de Supabase. Usando local.', error);
        } finally {
            cargandoActualmente = false;
        }
    }
    
    console.warn('⚠️ Usando caché local (Supabase no disponible o vacío).');
    ultimaCarga = Date.now(); // Actualizar el candado
    return asegurarEstructuraCompleta(cargarDatosLocales());
}

// --- GUARDADO DE DATOS (Con Debounce y Bloqueo Anti-Bucles) ---
async function guardarDatos(datos) {
    // 1. Guardar siempre en local primero (instantáneo)
    guardarDatosLocales(datos);

    // 2. Si ya hay un guardado en curso, evitamos la colisión
    if (guardandoEnProgreso) {
        console.warn('⚠️ Guardado en progreso. Omitiendo guardado duplicado.');
        return false;
    }

    // 3. Cancelar cualquier guardado pendiente anterior para evitar bucles
    if (timeoutGuardado) {
        clearTimeout(timeoutGuardado);
    }

    // 4. Programar el guardado en Supabase con un retraso (debounce)
    return new Promise((resolve) => {
        timeoutGuardado = setTimeout(async () => {
            const client = inicializarSupabase();
            if (!client) {
                resolve(true);
                return;
            }

            guardandoEnProgreso = true;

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
                resolve(true);

            } catch (error) {
                console.error('❌ Error crítico guardando en Supabase:', error);
                resolve(false);
            } finally {
                guardandoEnProgreso = false; // Liberamos el bloqueo
            }
        }, 1000); // 1 segundo de espera para agrupar cambios
    });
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
