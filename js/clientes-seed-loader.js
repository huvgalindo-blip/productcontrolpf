/* ============================================================
   Quality Pizzafresh — Loader del seed de clientes
   - Se ejecuta UNA sola vez (flag clientesSeedAplicado_v1).
   - Espera a que cargarDatosIniciales() (Supabase/local) termine,
     para no sobrescribir datos de la nube.
   - Añade los clientes de window.CLIENTES_SEED cuyo `codigo` no exista.
   ============================================================ */
(function () {
  'use strict';

  const CLAVE_FLAG = 'clientesSeedAplicado_v1';
  const ESPERA_MS = 100;
  const MAX_ESPERA_MS = 30000;

  function appLista() {
    return typeof datosInicialesCargados !== 'undefined' && datosInicialesCargados === true;
  }

  function aplicarSeed() {
    if (localStorage.getItem(CLAVE_FLAG)) return;

    if (typeof cargarDatos !== 'function' || typeof guardarDatos !== 'function') {
      console.warn('[clientes-seed] cargarDatos/guardarDatos no disponibles.');
      return;
    }
    if (!Array.isArray(window.CLIENTES_SEED)) {
      console.warn('[clientes-seed] window.CLIENTES_SEED no encontrado.');
      return;
    }

    const datos = cargarDatos();
    if (!Array.isArray(datos.clientes)) datos.clientes = [];

    const existentes = new Set(datos.clientes.map(c => String(c.codigo).trim()));
    const baseId = Date.now();
    let añadidos = 0;
    let omitidos = 0;

    window.CLIENTES_SEED.forEach((c, i) => {
      const codigo = String(c.codigo || '').trim();
      if (!codigo) return;
      if (existentes.has(codigo)) { omitidos++; return; }

      datos.clientes.push({
        id: baseId + i,
        codigo,
        nombre: (c.nombre || '').trim(),
        poblacion: c.poblacion || '',
        dni: c.dni || '',
        nombreCompleto: c.nombreCompleto || '',
        email: c.email || '',
        codigoPostal: c.codigoPostal || '',
        activo: c.activo !== false,
        categoria: c.categoria || 'Envío 24 horas'
      });
      existentes.add(codigo);
      añadidos++;
    });

    guardarDatos(datos);
    localStorage.setItem(CLAVE_FLAG, JSON.stringify({
      aplicadoEn: new Date().toISOString(),
      añadidos,
      omitidos,
      totalSeed: window.CLIENTES_SEED.length
    }));
    console.log(`[clientes-seed] Añadidos ${añadidos}, omitidos ${omitidos}.`);

    if (añadidos > 0 && typeof renderizarClientes === 'function' && document.querySelector('.nav-btn.active[data-vista="clientes"]')) {
      try { renderizarClientes(); } catch (e) { console.warn('[clientes-seed] No se pudo refrescar la vista', e); }
    }
  }

  function esperarApp() {
    const inicio = Date.now();
    const timer = setInterval(() => {
      if (appLista() || Date.now() - inicio > MAX_ESPERA_MS) {
        clearInterval(timer);
        if (appLista()) aplicarSeed();
        else console.warn('[clientes-seed] La app no terminó de inicializar; seed no aplicado.');
      }
    }, ESPERA_MS);
  }

  window.resetearSeedClientes = function () {
    localStorage.removeItem(CLAVE_FLAG);
    console.log('[clientes-seed] Flag borrado. Recarga para re-aplicar.');
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', esperarApp);
  else esperarApp();
})();
