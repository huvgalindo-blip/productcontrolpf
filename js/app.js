/**
 * ============================================================
 * MÓDULO: APP (PUNTO DE ENTRADA) - v1.3 (Cloud Sync + Realtime)
 * ============================================================
 */

const APP_VERSION = '1.3.0';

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
        datos = await cargarDatosIniciales();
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

    // --- 5. SINCRONIZACIÓN EN TIEMPO REAL (DESACTIVADA TEMPORALMENTE) ---
    // if (typeof suscribirseCambios === 'function') {
    //     suscribirseCambios();
    // }

    console.log('');
    console.log('✅ Aplicación inicializada correctamente');
}

document.addEventListener('DOMContentLoaded', inicializarApp);
