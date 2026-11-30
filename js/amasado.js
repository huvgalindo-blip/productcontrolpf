/**
 * ============================================================
 * MÓDULO: AMASADO (v6.1 - A prueba de errores)
 * ============================================================
 */

function migrarProductosConTipoBola(datos) {
    if (!datos || !Array.isArray(datos.productos)) return { migrados: 0, sinMapeo: [] };
    const mapa = construirMapaProductoATipoBola();
    const sinMapeo = [];
    let migrados = 0;
    let cambios = false;

    datos.productos.forEach(p => {
        if (p.tipoBola) return;
        const tipo = mapa[p.nombre];
        if (tipo) {
            p.tipoBola = tipo;
            migrados++;
            cambios = true;
        } else {
            p.tipoBola = null;
            sinMapeo.push(p.nombre);
            cambios = true;
        }
    });

    if (cambios) guardarDatos(datos);
    return { migrados, sinMapeo };
}

// ... (El resto de funciones de amasado.js se mantienen igual) ...
