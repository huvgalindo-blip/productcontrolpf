/**
 * ============================================================
 * MÓDULO: UTILIDADES (v3 - Centralización de funciones)
 * ============================================================
 */

// 1. Constantes (necesarias para Dashboard y otras vistas)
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

// 13. Sumar valores de un array u objeto (necesaria para Producción)
function sumaValores(objeto) {
    if (!objeto) return 0;
    if (Array.isArray(objeto)) {
        return objeto.reduce((sum, val) => sum + (parseFloat(val) || 0), 0);
    }
    if (typeof objeto === 'object') {
        return Object.values(objeto).reduce((sum, val) => sum + (parseFloat(val) || 0), 0);
    }
    return 0;
}
