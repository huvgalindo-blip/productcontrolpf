/**
 * ============================================================
 * MÓDULO: DATOS (v2 - Conectado a Supabase)
 * ============================================================
 */

// ============================================================
// 1. CONSTANTES Y CONEXIÓN A SUPABASE
// ============================================================

const CONSTANTES = {
    DIAS_SEMANA: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
    MESES: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    TIEMPO_NOTIFICACION: 3500,
    DEBOUNCE_DELAY: 300,
    MAX_REINTENTOS_GUARDADO: 3,
    CLAVE_LOCALSTORAGE: 'qualityPizzaData',
    CLAVE_BACKUP: 'qualityPizzaData_backup'
};

// TUS CLAVES DE SUPABASE (CORREGIDAS)
const SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co';
const SUPABASE_KEY = 'sb_publishable_sFdv8MtxMnlrOZcYLiOHVg_13U81n_O';

// Inicializar el cliente de Supabase
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Variable en memoria para que la app funcione rápido
let datosEnMemoria = null;

// ============================================================
// 2. DATOS POR DEFECTO (SEED DATA)
// ============================================================

const DATOS_POR_DEFECTO = {
    productos: [
        { id: 1, nombre: "Pequeña", precioCosto: 0.09, precioVenta: 0.75, activo: true },
        { id: 2, nombre: "Peq 190", precioCosto: 0.09, precioVenta: 0.75, activo: true },
        { id: 3, nombre: "Mediana", precioCosto: 0.14, precioVenta: 1.10, activo: true },
        { id: 4, nombre: "Grande", precioCosto: 0.24, precioVenta: 1.80, activo: true },
        { id: 5, nombre: "Plancha", precioCosto: 0.30, precioVenta: 2.30, activo: true },
        { id: 6, nombre: "Piadina", precioCosto: 0.30, precioVenta: 2.30, activo: true },
        { id: 7, nombre: "Espelta", precioCosto: 0.45, precioVenta: 1.45, activo: true },
        { id: 8, nombre: "Single", precioCosto: 0.07, precioVenta: 0.65, activo: true },
        { id: 9, nombre: "P.Americana", precioCosto: 0.14, precioVenta: 0.95, activo: true },
        { id: 10, nombre: "Med. America", precioCosto: 0.24, precioVenta: 1.70, activo: true },
        { id: 11, nombre: "G.Americana", precioCosto: 0.30, precioVenta: 2.20, activo: true },
        { id: 12, nombre: "M.Refinata", precioCosto: 0.09, precioVenta: 1.35, activo: true },
        { id: 13, nombre: "G.Refinata", precioCosto: 0.14, precioVenta: 1.00, activo: true },
        { id: 14, nombre: "Med. 32", precioCosto: 0.14, precioVenta: 1.35, activo: true },
        { id: 15, nombre: "Med.35", precioCosto: 0.20, precioVenta: 1.42, activo: true },
        { id: 16, nombre: "Pequeña 25", precioCosto: 0.09, precioVenta: 0.75, activo: true },
        { id: 17, nombre: "Allar 24x15", precioCosto: 0.14, precioVenta: 1.10, activo: true },
        { id: 18, nombre: "Allar 30x18", precioCosto: 0.14, precioVenta: 1.10, activo: true },
        { id: 19, nombre: "cuad. 28x28", precioCosto: 0.14, precioVenta: 1.10, activo: true },
        { id: 20, nombre: "Grand 50", precioCosto: 0.30, precioVenta: 2.20, activo: true }
    ],
    clientes: [
        { id: 1, codigo: "5.0", nombre: "LA HOYA ROSARIO MONTERO BOIX", categoria: "Envío 24 horas", activo: true },
        { id: 2, codigo: "6.0", nombre: "GOYOS CIUDAD QUESADA (COMARCA)", categoria: "Envío 24 horas", activo: true },
        { id: 3, codigo: "8.0", nombre: "LITTOS ALTET", categoria: "Envío 24 horas", activo: true },
        { id: 4, codigo: "10.0", nombre: "SERVIPIZZA GUARDAMAR", categoria: "Envío 24 horas", activo: true },
        { id: 5, codigo: "11.0", nombre: "SERVIPIZZA ROJALES", categoria: "Envío 24 horas", activo: true },
        { id: 6, codigo: "12.0", nombre: "SERVIPIZZA ALMORADÍ", categoria: "Envío 24 horas", activo: true },
        { id: 7, codigo: "13.0", nombre: "SERVIPIZZA SANTOMERA", categoria: "Envío 24 horas", activo: true },
        { id: 8, codigo: "14.0", nombre: "SERVIPIZZA TORRE PACHECO", categoria: "Envío 24 horas", activo: true },
        { id: 9, codigo: "15.0", nombre: "SERVIPIZZA SAN JUAN", categoria: "Envío 24 horas", activo: true },
        { id: 10, codigo: "16.0", nombre: "SERVIPIZZA CREVILLENTE", categoria: "Envío 24 horas", activo: true }
    ],
    configuracion: {
        costeManoObraHora: 7.24,
        diasCaducidad: 19
    },
    produccion: {},
    ordenesAmasado: {},
    tiposBola: {
        "Pequeña": { peso: 160, configuraciones: [{ tipoCaja: "Pequeña", maxCajas: 25, opcionesBolas: [8, 10, 11] }, { tipoCaja: "Mediana", maxCajas: 15, opcionesBolas: [8, 10, 11] }], productosDestino: ["Pequeña", "M.Refinata", "Pequeña 25", "Allar 24x15"] },
        "Peq 190": { peso: 190, configuraciones: [{ tipoCaja: "Pequeña", maxCajas: 25, opcionesBolas: [8, 10, 11] }, { tipoCaja: "Mediana", maxCajas: 15, opcionesBolas: [8, 10, 11] }], productosDestino: ["Peq 190", "cuad. 28x28"] },
        "Mediana": { peso: 260, configuraciones: [{ tipoCaja: "Mediana", maxCajas: 15, opcionesBolas: [8, 10] }, { tipoCaja: "Pequeña", maxCajas: 25, opcionesBolas: [8] }], productosDestino: ["Mediana", "Med.28", "P.Americana", "G.Refinata", "Med.32", "Allar 30x18"] },
        "Grande": { peso: 460, configuraciones: [{ tipoCaja: "Mediana", maxCajas: 15, opcionesBolas: [6] }], productosDestino: ["Grande", "Med. America"] },
        "Plancha": { peso: 600, configuraciones: [{ tipoCaja: "Mediana", maxCajas: 15, opcionesBolas: [3] }], productosDestino: ["Plancha", "G.America", "Grand 50"] },
        "Single": { peso: 110, configuraciones: [{ tipoCaja: "Pequeña", maxCajas: 25, opcionesBolas: [15] }], productosDestino: ["Single", "Piadina"] },
        "Grande 360": { peso: 360, configuraciones: [{ tipoCaja: "Mediana", maxCajas: 15, opcionesBolas: [6] }], productosDestino: ["Med.35"] },
        "Pinsa Pequeña": { peso: 160, configuraciones: [{ tipoCaja: "Pequeña", maxCajas: 25, opcionesBolas: [8] }, { tipoCaja: "Mediana", maxCajas: 15, opcionesBolas: [8] }], productosDestino: ["Pinsa Pequeña"] },
        "Pinsa Mediana": { peso: 260, configuraciones: [{ tipoCaja: "Mediana", maxCajas: 15, opcionesBolas: [8] }, { tipoCaja: "Pequeña", maxCajas: 25, opcionesBolas: [8] }], productosDestino: ["Pinsa Mediana"] }
    }
};

// ============================================================
// 3. PERSISTENCIA (SUPABASE + FALLBACK LOCAL)
// ============================================================

async function cargarDatos() {
    try {
        if (datosEnMemoria) return datosEnMemoria;

        const { data, error } = await supabase
            .from('app_data')
            .select('data')
            .eq('id', 1)
            .single();

        if (error) {
            console.error('Error al leer de Supabase:', error);
            throw error;
        }

        // Si la nube está vacía (primera vez), subimos los datos por defecto
        if (!data || !data.data || Object.keys(data.data).length === 0) {
            console.log('☁️ Nube vacía. Subiendo datos por defecto...');
            datosEnMemoria = JSON.parse(JSON.stringify(DATOS_POR_DEFECTO));
            await guardarDatos(datosEnMemoria);
            return datosEnMemoria;
        }

        datosEnMemoria = asegurarEstructuraDatos(data.data);
        
        try { localStorage.setItem(CONSTANTES.CLAVE_LOCALSTORAGE, JSON.stringify(datosEnMemoria)); } catch(e) {}
        
        return datosEnMemoria;
    } catch (error) {
        console.error('❌ Error crítico cargando de Supabase. Usando caché local.', error);
        
        const local = localStorage.getItem(CONSTANTES.CLAVE_LOCALSTORAGE);
        if (local) {
            datosEnMemoria = asegurarEstructuraDatos(JSON.parse(local));
            return datosEnMemoria;
        }
        
        return JSON.parse(JSON.stringify(DATOS_POR_DEFECTO));
    }
}

async function guardarDatos(datos, reintentos = 0) {
    try {
        datosEnMemoria = datos;

        const { error } = await supabase
            .from('app_data')
            .update({ data: datos, updated_at: new Date() })
            .eq('id', 1);

        if (error) throw error;

        try {
            localStorage.setItem(CONSTANTES.CLAVE_LOCALSTORAGE, JSON.stringify(datos));
            localStorage.setItem(CONSTANTES.CLAVE_BACKUP, JSON.stringify(datos));
        } catch (e) {}
        
        return true;
    } catch (error) {
        console.error('❌ Error al guardar en Supabase:', error);
        
        try {
            localStorage.setItem(CONSTANTES.CLAVE_LOCALSTORAGE, JSON.stringify(datos));
        } catch (e) {}
        
        if (reintentos < CONSTANTES.MAX_REINTENTOS_GUARDADO) {
            return guardarDatos(datos, reintentos + 1);
        }
        return false;
    }
}

function restaurarBackup() {
    try {
        const backup = localStorage.getItem(CONSTANTES.CLAVE_BACKUP);
        if (backup) {
            localStorage.setItem(CONSTANTES.CLAVE_LOCALSTORAGE, backup);
            return true;
        }
        return false;
    } catch (error) {
        return false;
    }
}

function asegurarEstructuraDatos(datos) {
    const d = datos || {};
    if (!Array.isArray(d.productos)) d.productos = DATOS_POR_DEFECTO.productos;
    if (!Array.isArray(d.clientes)) d.clientes = DATOS_POR_DEFECTO.clientes;
    if (!d.configuracion || typeof d.configuracion !== 'object') {
        d.configuracion = DATOS_POR_DEFECTO.configuracion;
    }
    if (!d.produccion || typeof d.produccion !== 'object') d.produccion = {};
    if (!d.ordenesAmasado || typeof d.ordenesAmasado !== 'object') d.ordenesAmasado = {};
    if (!d.tiposBola || typeof d.tiposBola !== 'object') d.tiposBola = {};
    return d;
}

// ============================================================
// 4. GENERADOR DE IDs
// ============================================================

function generarId(coleccion) {
    if (!Array.isArray(coleccion) || coleccion.length === 0) return 1;
    return Math.max(...coleccion.map(i => i.id || 0)) + 1;
}

// ============================================================
// 5. HELPERS DE FECHA
// ============================================================

function obtenerFechaActual() {
    return new Date().toISOString().split('T')[0];
}

function formatearFecha(fecha) {
    if (!fecha) return '';
    const p = fecha.split('-');
    return `${p[2]}/${p[1]}/${p[0]}`;
}

function formatearFechaLarga(fecha) {
    if (!fecha) return '';
    return new Date(fecha).toLocaleDateString('es-ES', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

function obtenerFechaSiguiente(fecha) {
    const d = new Date(fecha);
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
}
