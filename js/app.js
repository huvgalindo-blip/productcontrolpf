/**
 * ============================================================
 * MÓDULO: APP (PUNTO DE ENTRADA) - v1.2 (Cloud Sync)
 * ============================================================
 */

const APP_VERSION = '1.2.0';

// ============================================================
// FUNCIONES AUXILIARES GLOBALES (PARA EVITAR ERRORES)
// ============================================================

// 1. Constantes (necesarias para Dashboard)
const CONSTANTES = {
    DIAS_SEMANA: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
    MESES: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
};

// 2. Fecha de hoy en formato YYYY-MM-DD
function obtenerFechaActual() {
    const hoy = new Date();
    const year = hoy.getFullYear();
    const month = String(hoy.getMonth() + 1).padStart(2, '0');
    const day = String(hoy.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// 3. Fecha del día siguiente (necesaria para Amasado)
function obtenerFechaSiguiente(fechaStr) {
    if (!fechaStr) return obtenerFechaActual();
    const fecha = new Date(fechaStr + 'T00:00:00');
    fecha.setDate(fecha.getDate() + 1);
    const year = fecha.getFullYear();
    const month = String(fecha.getMonth() + 1).padStart(2, '0');
    const day = String(fecha.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// 4. Formatear fecha larga (ej: "Lunes, 1 de Diciembre de 2026")
function formatearFechaLarga(fechaStr) {
    if (!fechaStr) return '—';
    try {
        const fecha = new Date(fechaStr + 'T00:00:00');
        return fecha.toLocaleDateString('es-ES', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    } catch (e) {
        return fechaStr;
    }
}

// 5. Formatear fecha corta (ej: "01/12/2026")
function formatearFecha(fechaStr) {
    if (!fechaStr) return '—';
    try {
        const fecha = new Date(fechaStr + 'T00:00:00');
        return fecha.toLocaleDateString('es-ES');
    } catch (e) {
        return fechaStr;
    }
}

// 6. Redondear a 2 decimales
function redondear2(num) {
    return Math.round(num * 100) / 100;
}

// 7. Escapar HTML (para evitar problemas con caracteres especiales)
function escaparHTML(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// 8. Convertir a entero (con valor por defecto 0)
function aEntero(valor) {
    const num = parseInt(valor);
    return isNaN(num) ? 0 : num;
}

// 9. Convertir a decimal (con valor por defecto 0)
function aDecimal(valor) {
    const num = parseFloat(valor);
    return isNaN(num) ? 0 : num;
}

// 10. Generar ID único para arrays (clientes, productos, etc.)
function generarId(array) {
    if (!Array.isArray(array) || array.length === 0) return 1;
    const maxId = Math.max(...array.map(item => item.id || 0));
    return maxId + 1;
}

// 11. Clonar objeto profundo (necesario para duplicar líneas de amasado)
function clonarProfundo(obj) {
    return JSON.parse(JSON.stringify(obj));
}

// 12. Debounce (para evitar múltiples llamadas seguidas)
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

async function inicializarApp() {
    console.log('');
    console.log('🍕 ============================================');
    console.log(`🍕  Quality Pizzafresh — Control de Producción`);
    console.log(`🍕  v${APP_VERSION}`);
    console.log(`🍕  ${new Date().toLocaleString('es-ES')}`);
    console.log('🍕 ============================================');

    // --- 1. ESPERAR A LOS DATOS DE SUPABASE ---
    let datos = null;
    try {
        datos = await cargarDatos();
        console.log('☁️ Datos sincronizados con Supabase (o caché local)');
    } catch (error) {
        console.error('❌ Error crítico cargando datos iniciales:', error);
    }

    // --- 2. Verificar módulos críticos ---
    const modulosRequeridos = [
        'cargarDatos', 'guardarDatos', 'cambiarVista', 'configurarEventos',
        'renderizarProduccion', 'renderizarOrdenAmasado', 'renderizarCalculadoraMasa',
        'renderizarEtiquetas', 'renderizarClientes', 'renderizarProductos',
        'renderizarDashboard', 'renderizarConfiguracion'
    ];

    const modulosFaltantes = modulosRequeridos.filter(
        fn => typeof window[fn] !== 'function'
    );

    if (modulosFaltantes.length > 0) {
        console.error('❌ Faltan módulos:', modulosFaltantes);
        const container = document.getElementById('vista-container');
        if (container) {
            container.innerHTML = `
                <div class="vista active">
                    <div class="vista-error">
                        <h3>❌ Error al inicializar</h3>
                        <p>Faltan módulos: <strong>${modulosFaltantes.join(', ')}</strong></p>
                        <p style="font-size: 0.85rem; margin-top: 10px;">Revisa la consola para más detalles.</p>
                    </div>
                </div>
            `;
        }
        return;
    }

    // --- 3. Mostrar resumen en consola ---
    if (datos) {
        try {
            console.log('📊 Datos cargados:');
            console.log(`   • Clientes: ${datos.clientes?.length || 0}`);
            console.log(`   • Productos: ${datos.productos?.length || 0}`);
            console.log(`   • Días de producción: ${Object.keys(datos.produccion || {}).length}`);
            console.log(`   • Órdenes de amasado: ${Object.keys(datos.ordenesAmasado || {}).length}`);
        } catch (e) {
            console.warn('⚠️ Error mostrando resumen de datos', e);
        }
    }

    // --- 4. Configurar eventos y arrancar ---
    configurarEventos();
    cambiarVista('produccion');

    console.log('');
    console.log('✅ Aplicación inicializada correctamente');
}

document.addEventListener('DOMContentLoaded', inicializarApp);

// --- FUNCIÓN AUXILIAR PARA FECHAS ---
// (Añadida para solucionar el error "obtenerFechaActual is not defined")
function obtenerFechaActual() {
    const hoy = new Date();
    const year = hoy.getFullYear();
    const month = String(hoy.getMonth() + 1).padStart(2, '0');
    const day = String(hoy.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// --- FUNCIÓN AUXILIAR PARA FORMATEAR FECHAS LARGAS ---
// (Añadida para solucionar el error "formatearFechaLarga is not defined")
function formatearFechaLarga(fechaStr) {
    if (!fechaStr) return '—';
    try {
        // Aseguramos que la fecha se interprete correctamente (evitando problemas de zona horaria)
        const fecha = new Date(fechaStr + 'T00:00:00');
        return fecha.toLocaleDateString('es-ES', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    } catch (e) {
        return fechaStr;
    }
}
