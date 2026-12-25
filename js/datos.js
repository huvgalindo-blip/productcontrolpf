const SUPABASE_URL = 'https://lrwrspbfjxjnokjbylic.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_sFdv8MtxMnlrOZcYLiOHVg_13U81n_O'; 
const TABLA_DATOS = 'app_data';
const ID_FIJO = 1;

let supabaseClient = null;
// Bandera para saber si ya hemos cargado los datos iniciales
let datosInicialesCargados = false;
// Copia de respaldo por si localStorage no está disponible
let datosEnMemoria = null;
let clientesHistoricosAppData = [];
let colaGuardados = Promise.resolve();
let versionSesionDatos = 0;
let usuarioSesionDatos = null;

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
    return asegurarEstructuraCompleta(datosEnMemoria);
}

const CAMPOS_CLIENTE = {
    id: 'id_app', codigo: 'codigo_listado', nombre: 'descripcion_listado',
    idClientePS: 'id_cliente_ps',
    categoria: 'categoria', razonSocial: 'razon_social', cif: 'cif',
    direccion: 'direccion', poblacion: 'poblacion', pais: 'pais',
    codigoPostal: 'codigo_postal', provincia: 'provincia', telefono: 'telefono',
    movil: 'movil', email: 'email', personaContacto: 'persona_contacto',
    diasPago: 'dias_pago', formaPago: 'forma_pago', descuento: 'descuento',
    observaciones: 'observaciones', activo: 'activo', fechaAlta: 'fecha_alta',
    ultimaModificacion: 'ultima_modificacion'
};

function clienteDesdeSupabase(fila) {
    const id = Number(fila.id_app);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new Error('Hay clientes sin un id_app numérico válido.');
    }
    const anterior = clientesHistoricosAppData.find(c => c.id === id) || {};
    const cliente = { ...anterior };
    for (const [campo, columna] of Object.entries(CAMPOS_CLIENTE)) {
        cliente[campo] = fila[columna] ?? anterior[campo] ?? null;
    }
    cliente.idClientePS = fila.id_cliente_ps ?? null;
    cliente.id = id;
    cliente.nombre = cliente.nombre ?? fila.nombre_ps ?? '';
    cliente.poblacion = cliente.poblacion ?? fila.localidad_ps ?? '';
    cliente.email = cliente.email ?? fila.email_ps ?? '';
    cliente.categoria = cliente.categoria || 'Envío 24 horas';
    cliente.pais = cliente.pais || 'España';
    cliente.activo = cliente.activo !== false;
    return cliente;
}

function clienteParaSupabase(cliente) {
    return Object.fromEntries(Object.entries(CAMPOS_CLIENTE).map(
        ([campo, columna]) => [columna, cliente[campo] ?? null]
    ));
}

async function cargarClientesSupabase(client) {
    const filas = [];
    const tamanoPagina = 1000;
    for (let inicio = 0; ;) {
        const { data, error } = await client.from('clientes_reordenados')
            .select('*').order('codigo_listado').range(inicio, inicio + tamanoPagina - 1);
        if (error) throw error;
        if (!Array.isArray(data)) throw new Error('La respuesta de clientes no es válida.');
        filas.push(...data);
        if (data.length === 0) break;
        inicio += data.length;
    }
    return filas;
}

async function cargarDatosIniciales() {
    if (datosInicialesCargados) return cargarDatos();
    const client = inicializarSupabase();
    if (!client) throw new Error('No se pudo inicializar Supabase.');
    const { data: sesion, error: errorSesion } = await client.auth.getSession();
    if (errorSesion) throw errorSesion;
    if (!sesion.session) throw new Error('Es necesario iniciar sesión.');
    usuarioSesionDatos = sesion.session.user?.id || null;
    const versionSesion = versionSesionDatos;
    const [{ data, error }, filasClientes] = await Promise.all([
        client.from(TABLA_DATOS).select('data').eq('id', ID_FIJO).single(),
        cargarClientesSupabase(client)
    ]);
    if (error) throw error;
    if (versionSesion !== versionSesionDatos) throw new Error('La sesión se cerró durante la carga.');
    if (!data || !data.data || typeof data.data !== 'object') {
        throw new Error('No se encontró la fila de datos de la aplicación.');
    }
    const datos = asegurarEstructuraCompleta(data.data);
    clientesHistoricosAppData = datos.clientes;
    if (filasClientes.length === 0 && clientesHistoricosAppData.length > 0) {
        throw new Error('No se han podido leer los clientes reordenados; comprueba los permisos.');
    }
    const clientes = filasClientes.map(clienteDesdeSupabase);
    if (new Set(clientes.map(c => c.id)).size !== clientes.length) {
        throw new Error('Hay clientes con id_app duplicado.');
    }
    datos.clientes = clientes;
    const migrado = migrarConfiguracionBolaPequena190(datos);
    datosInicialesCargados = true;
    guardarDatosLocales(datos);
    if (migrado) await guardarDatos(datos);
    return datos;
}

function guardarDatos(datos) {
    if (!datosInicialesCargados) {
        console.error('No se pueden guardar datos antes de cargar la sesión.');
        if (typeof mostrarNotificacion === 'function') mostrarNotificacion('❌ Datos no cargados; no se ha guardado', 'error');
        return Promise.resolve(false);
    }
    const datosSeguros = asegurarEstructuraCompleta(datos);
    guardarDatosLocales(datosSeguros);
    const copia = JSON.parse(JSON.stringify({ ...datosSeguros, clientes: clientesHistoricosAppData }));
    const versionSesion = versionSesionDatos;
    colaGuardados = colaGuardados.then(async () => {
        if (versionSesion !== versionSesionDatos) throw new Error('La sesión cambió antes del guardado.');
        const { error } = await inicializarSupabase()
            .from(TABLA_DATOS)
            .upsert({ id: ID_FIJO, data: copia, updated_at: new Date().toISOString() }, { onConflict: 'id' });
        if (error) throw error;
        return true;
    }).catch(error => {
        console.error('Error guardando en Supabase:', error);
        if (typeof mostrarNotificacion === 'function') mostrarNotificacion('❌ No se guardaron los datos en Supabase. Conserva esta pestaña y reintenta.', 'error');
        return false;
    });
    return colaGuardados;
}

async function guardarClienteSupabase(cliente, codigoAnterior) {
    if (!datosInicialesCargados) throw new Error('Los datos todavía no se han cargado.');
    const versionSesion = versionSesionDatos;
    const tabla = inicializarSupabase().from('clientes_reordenados');
    const fila = clienteParaSupabase(cliente);
    const consulta = codigoAnterior
        ? tabla.update(fila).eq('codigo_listado', codigoAnterior).eq('id_app', cliente.id)
        : tabla.insert(fila);
    const { data, error } = await consulta.select();
    if (error) throw error;
    if (versionSesion !== versionSesionDatos) throw new Error('La sesión se cerró durante el guardado.');
    if (!data || data.length !== 1) throw new Error('No se ha podido confirmar el guardado del cliente.');
    const datos = cargarDatos();
    const indice = datos.clientes.findIndex(c => c.id === cliente.id);
    if (indice < 0) datos.clientes.push(clienteDesdeSupabase(data[0]));
    else datos.clientes[indice] = clienteDesdeSupabase(data[0]);
    guardarDatosLocales(datos);
}

function limpiarDatosSesion() {
    versionSesionDatos++;
    datosInicialesCargados = false;
    datosEnMemoria = null;
    clientesHistoricosAppData = [];
    usuarioSesionDatos = null;
    try { localStorage.removeItem('qualityPizzafresh_datos'); } catch (error) { console.error(error); }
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
