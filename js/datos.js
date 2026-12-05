/**
 * ============================================================
 * MÓDULO: DATOS (v14 - Sincronización Total en la Nube)
 * ============================================================
 * Estrategia:
 * - Supabase es la fuente de verdad.
 * - localStorage es solo una caché para arranque rápido.
 * - Guardado: Espera confirmación de Supabase antes de dar éxito.
 * - Carga: Pide a Supabase, si falla usa caché.
 * - Realtime: Escucha cambios de otros dispositivos.
 * ============================================================
 */

const SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_sFdv8MtxMnlrOZcYLiOHVg_13U81n_O'; 
const TABLA_DATOS = 'app_data';
const ID_FIJO = 1;

let supabaseClient = null;
let realtimeSubscription = null;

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
        configuracion: { costeManoObraHora: 15, diasCaducidad: 5 }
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
    // 1. Intentar cargar de Supabase (fuente de verdad)
    const client = inicializarSupabase();
    if (client) {
        try {
            console.log('☁️ Cargando datos desde Supabase...');
            const { data, error } = await client
                .from(TABLA_DATOS)
                .select('data')
                .eq('id', ID_FIJO)
                .single();

            if (error && error.code !== 'PGRST116') {
                // PGRST116 = no rows found. Si no hay fila, no es error grave.
                throw error;
            }

            if (data && data.data) {
                console.log('✅ Datos cargados desde Supabase. Actualizando caché local...');
                const datosNube = asegurarEstructuraCompleta(data.data);
                guardarDatosLocales(datosNube);
                return datosNube;
            } else {
                // Si no hay datos en la nube, usar la estructura vacía y guardarla
                console.warn('⚠️ No hay datos en Supabase. Creando estructura vacía...');
                const datosVacios = obtenerEstructuraVacia();
                await guardarDatos(datosVacios); // Forzamos que se cree la fila
                return datosVacios;
            }
        } catch (error) {
            console.error('❌ Error cargando de Supabase. Usando caché local.', error);
            let datosLocales = cargarDatosLocales();
            return asegurarEstructuraCompleta(datosLocales);
        }
    }
    // Si no hay cliente, cargar solo de local
    let datosLocales = cargarDatosLocales();
    return asegurarEstructuraCompleta(datosLocales);
}

// --- GUARDADO DE DATOS ---
async function guardarDatos(datos) {
    // 1. Asegurar estructura
    const datosSeguros = asegurarEstructuraCompleta(datos);

    // 2. Guardar en local primero (para que la app sea rápida)
    guardarDatosLocales(datosSeguros);

    // 3. Guardar en Supabase y ESPERAR confirmación
    const client = inicializarSupabase();
    if (!client) return true; // Si no hay nube, ya se guardó en local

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
            return false; // Indicar que falló el guardado en la nube
        } else {
            console.log('✅ Datos guardados en Supabase correctamente.');
            return true;
        }
    } catch (error) {
        console.error('❌ Error crítico guardando en Supabase:', error);
        return false;
    }
}

// --- SUSCRIPCIÓN EN TIEMPO REAL ---
function suscribirseCambios() {
    const client = inicializarSupabase();
    if (!client) return;

    // Si ya hay una suscripción, nos desuscribimos primero
    if (realtimeSubscription) {
        client.removeSubscription(realtimeSubscription);
    }

    console.log('🔄 Suscribiéndose a cambios en tiempo real...');
    
    realtimeSubscription = client
        .channel('public:app_data')
        .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'app_data', filter: `id=eq.${ID_FIJO}` },
            (payload) => {
                console.log('📡 ¡Cambio detectado en Supabase! Recargando datos...', payload);
                // Actualizamos la caché local con los nuevos datos
                const datosNube = asegurarEstructuraCompleta(payload.new.data);
                guardarDatosLocales(datosNube);
                
                // Refrescamos la vista actual
                if (typeof cambiarVista === 'function') {
                    // Obtenemos la vista activa actual
                    const vistaActiva = document.querySelector('.nav-btn.active')?.dataset.vista;
                    if (vistaActiva) {
                        cambiarVista(vistaActiva);
                    }
                }
                mostrarNotificacion('🔄 Datos actualizados desde otro dispositivo.', 'info');
            }
        )
        .subscribe();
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
