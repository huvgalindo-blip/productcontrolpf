const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function crearApp(datos) {
    let guardados = structuredClone(datos);
    const elementos = {
        'tb-nombre': { value: '' },
        'tb-peso': { value: '200' },
        'fecha-amasado': { value: '2026-12-17' },
        'vista-container': { innerHTML: '' }
    };
    const avisos = [];
    const preguntas = [];
    const respuestas = [];
    let filas = [];
    const observaciones = [];
    const lista = {
        querySelectorAll: () => filas,
        insertAdjacentHTML: (_posicion, html) => { lista.htmlAgregado = html; }
    };
    elementos['tb-configuraciones'] = lista;
    const contexto = vm.createContext({
        document: {
            getElementById: id => elementos[id] || null,
            querySelectorAll: selector => selector === '.observacion-tipo-bola' ? observaciones : filas,
            createElement: () => ({
                set innerHTML(html) {
                    const id = html.match(/id="([^"]+)"/)[1];
                    this.firstElementChild = { html, remove: () => { delete elementos[id]; } };
                    elementos[id] = this.firstElementChild;
                }
            }),
            body: { appendChild: () => {} }
        },
        cargarDatos: () => structuredClone(guardados),
        guardarDatos: async nuevos => { guardados = structuredClone(nuevos); },
        mostrarNotificacion: (mensaje, tipo) => avisos.push({ mensaje, tipo }),
        escaparHTML: valor => String(valor).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
        prompt: mensaje => { preguntas.push(mensaje); return respuestas.shift(); },
        debounce: fn => fn,
        setTimeout: fn => fn(),
        obtenerFechaActual: () => '2026-12-17',
        obtenerFechaSiguiente: () => '2026-12-18',
        formatearFechaLarga: fecha => fecha,
        redondear2: n => Math.round(n * 100) / 100,
        console
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'amasado.js'), 'utf8'), contexto);
    return {
        contexto, elementos, avisos, preguntas, respuestas, lista, observaciones,
        datos: () => guardados,
        filas: nuevas => {
            filas = nuevas.map(({ tipoCaja, maxCajas, opcionesBolas }) => ({
                querySelector: selector => ({ value: {
                    '.tb-tipo-caja': tipoCaja,
                    '.tb-max-cajas': maxCajas,
                    '.tb-opciones-bolas': opcionesBolas
                }[selector] }),
                remove() { filas = filas.filter(fila => fila !== this); }
            }));
        },
        contarFilas: () => filas.length
    };
}

const pequena = { tipoCaja: 'Pequeña', maxCajas: 25, opcionesBolas: [15] };
const mediana = { tipoCaja: 'Mediana', maxCajas: 15, opcionesBolas: [6, 8] };

test('el formulario inicializa una configuración, carga todas las existentes y permite añadir y eliminar', () => {
    const app = crearApp({ tiposBola: { Masa: { peso: 300, configuraciones: [pequena, mediana] } } });
    app.contexto.abrirFormularioTipoBola(null);
    let html = app.elementos['modal-form-tipo-bola'].html;
    assert.match(html, /value="25"/);
    assert.match(html, /value="15"/);
    assert.equal((html.match(/class="tb-configuracion"/g) || []).length, 1);
    app.contexto.abrirFormularioTipoBola('Masa');
    html = app.elementos['modal-form-tipo-bola'].html;
    assert.equal((html.match(/class="tb-configuracion"/g) || []).length, 2);
    assert.match(html, /value="6, 8"/);
    app.contexto.agregarConfiguracionTipoBola();
    assert.match(app.lista.htmlAgregado, /value="25"/);
    app.filas([{ tipoCaja: 'Pequeña', maxCajas: '25', opcionesBolas: '15' }, { tipoCaja: 'Mediana', maxCajas: '15', opcionesBolas: '6, 8' }]);
    app.contexto.eliminarConfiguracionTipoBola({ closest: () => app.lista.querySelectorAll()[0] });
    assert.equal(app.contarFilas(), 1);
    app.contexto.eliminarConfiguracionTipoBola({ closest: () => app.lista.querySelectorAll()[0] });
    assert.equal(app.contarFilas(), 1);
    assert.equal(app.avisos.at(-1).tipo, 'error');
});

test('guarda todas las configuraciones y conserva datos y referencias al editar un tipo antiguo', async () => {
    const app = crearApp({ tiposBola: { Antiguo: { peso: 200, configuraciones: [pequena], productosDestino: ['Pizza'], otro: true } }, productos: [{ tipoBola: 'Antiguo' }] });
    app.contexto.abrirFormularioTipoBola('Antiguo');
    assert.equal((app.elementos['modal-form-tipo-bola'].html.match(/class="tb-configuracion"/g) || []).length, 1);
    app.elementos['tb-nombre'].value = 'Nuevo';
    app.filas([{ tipoCaja: 'Pequeña', maxCajas: '25', opcionesBolas: '15' }, { tipoCaja: 'Mediana', maxCajas: '15', opcionesBolas: '6, 8' }]);
    await app.contexto.guardarTipoBola('Antiguo');
    assert.deepEqual(app.datos().tiposBola.Nuevo, { peso: 200, configuraciones: [pequena, mediana], productosDestino: ['Pizza'], otro: true });
    assert.equal(app.datos().tiposBola.Antiguo, undefined);
    assert.equal(app.datos().productos[0].tipoBola, 'Nuevo');
});

test('rechaza configuraciones vacías o con valores parcialmente inválidos sin guardar', async () => {
    for (const filas of [[], [{ tipoCaja: 'Mediana', maxCajas: '1.5', opcionesBolas: '6' }], [{ tipoCaja: 'Mediana', maxCajas: '15', opcionesBolas: '6, basura' }], [{ tipoCaja: 'Mediana', maxCajas: '15', opcionesBolas: '6,' }]]) {
        const app = crearApp({ tiposBola: {} });
        app.elementos['tb-nombre'].value = 'Masa';
        app.filas(filas);
        await app.contexto.guardarTipoBola(null);
        assert.deepEqual(app.datos().tiposBola, {});
        assert.equal(app.avisos.at(-1).tipo, 'error');
    }
});

test('normaliza configuraciones antiguas sin ocultar filas inválidas', () => {
    const app = crearApp({
        tiposBola: {
            Masa: { peso: 200, configuraciones: [
                { tipoCaja: ' Pequeña ', maxCajas: '25', opcionesBolas: '15, 20' },
                { tipoCaja: 'Mediana', maxCajas: '15', opcionesBolas: ['6', '8'] },
                { tipoCaja: 'Desconocida', maxCajas: null, opcionesBolas: null },
                null
            ] }
        },
        productos: []
    });
    app.contexto.abrirGestorTiposBola();
    app.contexto.abrirFormularioTipoBola('Masa');
    const html = app.elementos['modal-form-tipo-bola'].html;
    assert.equal((html.match(/class="tb-configuracion"/g) || []).length, 4);
    assert.match(html, /value="15, 20"/);
    assert.match(html, /value="6, 8"/);
    assert.match(html, /valor anterior: Desconocida/);
    app.respuestas.push('1', '2', '15', '8', '1', '3');
    app.contexto.mostrarModalLineaAmasado();
    assert.match(app.preguntas[1], /1\. Pequeña \(max 25\) — bolas: 15, 20/);
    assert.match(app.preguntas[1], /2\. Mediana \(max 15\) — bolas: 6, 8/);
    assert.match(app.preguntas[1], /3\. Desconocida .*configuración inválida/);
    assert.deepEqual(app.datos().ordenesAmasado['2026-12-17'].lineas[0].configuracionCaja, mediana);
    app.contexto.mostrarModalLineaAmasado();
    assert.match(app.avisos.at(-1).mensaje, /Configuración de caja inválida/);
    assert.equal(app.datos().ordenesAmasado['2026-12-17'].lineas.length, 1);
});

test('acepta una configuración antigua guardada como objeto', () => {
    const app = crearApp({ tiposBola: { Masa: { peso: 200, configuraciones: { tipoCaja: 'Mediana', maxCajas: '15', opcionesBolas: '6, 8' } } }, productos: [] });
    app.contexto.abrirFormularioTipoBola('Masa');
    assert.equal((app.elementos['modal-form-tipo-bola'].html.match(/class="tb-configuracion"/g) || []).length, 1);
    app.respuestas.push('1', '1', '15', '8');
    app.contexto.mostrarModalLineaAmasado();
    assert.deepEqual(app.datos().ordenesAmasado['2026-12-17'].lineas[0].configuracionCaja, mediana);
});

test('muestra y permite seleccionar ambas configuraciones de Bola Pequeña 190', () => {
    const configuraciones = [
        { tipoCaja: 'Pequeña', maxCajas: 25, opcionesBolas: [8, 10, 11] },
        { tipoCaja: 'Mediana', maxCajas: 15, opcionesBolas: [8, 10, 11] }
    ];
    const app = crearApp({ tiposBola: { 'Bola Pequeña 190': { peso: 190, configuraciones, productosDestino: [] } }, productos: [] });
    app.respuestas.push('1', '1', '25', '10', '1', '2', '15', '11');
    app.contexto.mostrarModalLineaAmasado();
    app.contexto.mostrarModalLineaAmasado();
    for (const pregunta of [app.preguntas[1], app.preguntas[5]]) {
        assert.match(pregunta, /1\. Pequeña \(max 25\) — bolas: 8, 10, 11/);
        assert.match(pregunta, /2\. Mediana \(max 15\) — bolas: 8, 10, 11/);
        assert.doesNotMatch(pregunta, /configuración inválida/);
    }
    const lineas = app.datos().ordenesAmasado['2026-12-17'].lineas;
    assert.deepEqual(lineas, [
        { tipoBola: 'Bola Pequeña 190', peso: 190, tipoCaja: 'Pequeña', configuracionCaja: configuraciones[0], cajas: 25, bolasPorCaja: 10, total: 250 },
        { tipoBola: 'Bola Pequeña 190', peso: 190, tipoCaja: 'Mediana', configuracionCaja: configuraciones[1], cajas: 15, bolasPorCaja: 11, total: 165 }
    ]);
});

test('la línea elegida conserva su configuración, incluso con tipos de caja repetidos', () => {
    const otraPequena = { tipoCaja: 'Pequeña', maxCajas: 10, opcionesBolas: [9, 12] };
    const app = crearApp({ tiposBola: { Masa: { peso: 200, configuraciones: [pequena, mediana, otraPequena] } }, productos: [] });
    app.respuestas.push('1', '2', '15', '8', '1', '3', '10', '12');
    app.contexto.mostrarModalLineaAmasado();
    app.contexto.mostrarModalLineaAmasado();
    assert.match(app.preguntas[1], /1\. Pequeña \(max 25\) — bolas: 15/);
    assert.match(app.preguntas[1], /2\. Mediana \(max 15\) — bolas: 6, 8/);
    const orden = app.datos().ordenesAmasado['2026-12-17'];
    assert.deepEqual(orden.lineas.map(l => [l.tipoCaja, l.cajas, l.bolasPorCaja, l.total]), [['Mediana', 15, 8, 120], ['Pequeña', 10, 12, 120]]);
    assert.deepEqual(orden.lineas[1].configuracionCaja, otraPequena);
    const html = app.elementos['vista-container'].innerHTML;
    assert.match(html, /max="10"/);
    assert.match(html, /value="12" selected/);
    assert.match(html, /<strong>Masa<\/strong><\/td><td>Mediana<\/td><td[^>]*>120<\/td><td>15<\/td><td>1<\/td><td>24 kg/);
    assert.match(html, /<strong>Masa<\/strong><\/td><td>Pequeña<\/td><td[^>]*>120<\/td><td>10<\/td><td>1<\/td><td>24 kg/);
    app.contexto.actualizarLineaAmasado(1, 'bolasPorCaja', '9');
    assert.equal(app.datos().ordenesAmasado['2026-12-17'].lineas[1].total, 90);
    app.contexto.actualizarLineaAmasado(1, 'cajas', '11');
    assert.equal(app.datos().ordenesAmasado['2026-12-17'].lineas[1].cajas, 10);
    assert.equal(app.contexto.obtenerConfiguracionCajaLinea({ tipoBola: 'Masa', tipoCaja: 'Mediana' }).maxCajas, 15);
});

test('el resumen agrupa por bola y caja, incluye líneas antiguas y comparte observaciones por tipo', () => {
    const lineas = [
        { tipoBola: 'Masa', tipoCaja: 'Pequeña', peso: 200, cajas: 2, bolasPorCaja: 15, total: 30 },
        { tipoBola: 'Masa', tipoCaja: 'Pequeña', peso: 250, cajas: 3, bolasPorCaja: 10, total: 30 },
        { tipoBola: 'Masa', tipoCaja: 'Mediana', peso: 200, cajas: 4, bolasPorCaja: 8, total: 32 },
        { tipoBola: 'Masa', peso: 200, cajas: 1, bolasPorCaja: 10, total: 10 },
        { tipoBola: 'Masa', tipoCaja: null, peso: 200, cajas: 2, bolasPorCaja: 10, total: 20 },
        { tipoBola: 'Otra', tipoCaja: 'Pequeña', peso: 300, cajas: 1, bolasPorCaja: 10, total: 10 }
    ];
    const app = crearApp({
        tiposBola: { Masa: { peso: 200, configuraciones: [pequena, mediana] }, Otra: { peso: 300, configuraciones: [pequena] } },
        productos: [],
        ordenesAmasado: { '2026-12-17': { fechaUso: '2026-12-18', modelo: 'v2', lineas, observacionesTiposBola: { Masa: 'Nota compartida' } } }
    });
    app.contexto.renderizarOrdenAmasado();
    const html = app.elementos['vista-container'].innerHTML;
    assert.match(html, /<th>Tipo de Bola<\/th><th>Caja<\/th><th>Total Bolas<\/th>/);
    assert.match(html, /<strong>Masa<\/strong><\/td><td>Pequeña<\/td><td[^>]*>60<\/td><td>5<\/td><td>2<\/td><td>13.5 kg/);
    assert.match(html, /<strong>Masa<\/strong><\/td><td>Mediana<\/td><td[^>]*>32<\/td><td>4<\/td><td>1<\/td><td>6.4 kg/);
    assert.match(html, /<strong>Masa<\/strong><\/td><td>—<\/td><td[^>]*>30<\/td><td>3<\/td><td>2<\/td><td>6 kg/);
    assert.match(html, /<strong>Otra<\/strong><\/td><td>Pequeña<\/td><td[^>]*>10<\/td><td>1<\/td><td>1<\/td><td>3 kg/);
    assert.equal((html.match(/value="Nota compartida"/g) || []).length, 3);
    assert.match(html, /<td>200g<\/td>\s*<td><select onchange="cambiarTipoCajaLineaAmasado\(3, this.value\)"><option value="" selected disabled>—<\/option>/);
    app.observaciones.push({ dataset: { tipo: 'Masa' }, value: 'anterior' }, { dataset: { tipo: 'Masa' }, value: 'anterior' }, { dataset: { tipo: 'Otra' }, value: 'otra' });
    app.contexto.actualizarObservacionTipoBola('Masa', 'Nueva nota');
    assert.equal(app.datos().ordenesAmasado['2026-12-17'].observacionesTiposBola.Masa, 'Nueva nota');
    assert.deepEqual(app.observaciones.map(input => input.value), ['Nueva nota', 'Nueva nota', 'otra']);
});

test('el resumen vacío conserva el número de columnas', () => {
    const app = crearApp({ tiposBola: {}, productos: [] });
    app.contexto.renderizarOrdenAmasado();
    assert.match(app.elementos['vista-container'].innerHTML, /colspan="7"[^>]*>No hay datos de amasado/);
});

test('permite cambiar la caja de una línea antigua y ajusta sus valores', () => {
    const app = crearApp({
        tiposBola: { Masa: { peso: 200, configuraciones: [pequena, mediana] } },
        productos: [],
        ordenesAmasado: { '2026-12-17': { fechaUso: '2026-12-18', modelo: 'v2', lineas: [
            { tipoBola: 'Masa', tipoCaja: 'Pequeña', peso: 200, cajas: 25, bolasPorCaja: 15, total: 375 }
        ] } }
    });
    app.contexto.renderizarOrdenAmasado();
    let html = app.elementos['vista-container'].innerHTML;
    assert.match(html, /<option value="Pequeña" selected>Pequeña \(máx 25\)<\/option>/);
    assert.match(html, /<option value="Mediana" >Mediana \(máx 15\)<\/option>/);
    app.contexto.cambiarTipoCajaLineaAmasado(0, 'Mediana');
    let linea = app.datos().ordenesAmasado['2026-12-17'].lineas[0];
    assert.deepEqual(linea, { tipoBola: 'Masa', tipoCaja: 'Mediana', peso: 200, cajas: 15, bolasPorCaja: 6, total: 90, configuracionCaja: mediana });
    html = app.elementos['vista-container'].innerHTML;
    assert.match(html, /<option value="Mediana" selected>Mediana \(máx 15\)<\/option>/);
    assert.match(html, /max="15"/);
    assert.match(html, /value="6" selected/);
    app.contexto.cambiarTipoCajaLineaAmasado(0, 'Pequeña');
    linea = app.datos().ordenesAmasado['2026-12-17'].lineas[0];
    assert.equal(linea.cajas, 15);
    assert.equal(linea.bolasPorCaja, 15);
    assert.equal(linea.total, 225);
});

test('rechaza configuraciones inexistentes o inválidas y protege órdenes aplicadas', () => {
    const linea = { tipoBola: 'Masa', tipoCaja: 'Pequeña', configuracionCaja: pequena, peso: 200, cajas: 2, bolasPorCaja: 15, total: 30 };
    const datos = {
        tiposBola: { Masa: { peso: 200, configuraciones: [pequena, { tipoCaja: 'Mediana', maxCajas: 15, opcionesBolas: [] }] } },
        productos: [],
        ordenesAmasado: { '2026-12-17': { fechaUso: '2026-12-18', modelo: 'v2', lineas: [linea] } }
    };
    const app = crearApp(datos);
    for (const tipo of ['Inexistente', 'Mediana']) {
        app.contexto.cambiarTipoCajaLineaAmasado(0, tipo);
        assert.deepEqual(app.datos().ordenesAmasado['2026-12-17'].lineas[0], linea);
        assert.equal(app.avisos.at(-1).tipo, 'error');
    }
    datos.ordenesAmasado['2026-12-17'].aplicadoAProduccion = true;
    const aplicada = crearApp(datos);
    aplicada.contexto.renderizarOrdenAmasado();
    assert.doesNotMatch(aplicada.elementos['vista-container'].innerHTML, /onchange="cambiarTipoCajaLineaAmasado/);
    assert.match(aplicada.elementos['vista-container'].innerHTML, /<td>200g<\/td>\s*<td>Pequeña<\/td>/);
    aplicada.contexto.cambiarTipoCajaLineaAmasado(0, 'Mediana');
    assert.deepEqual(aplicada.datos().ordenesAmasado['2026-12-17'].lineas[0], linea);
});
