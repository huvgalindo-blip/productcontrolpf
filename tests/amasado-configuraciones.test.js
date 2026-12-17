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
    const lista = {
        querySelectorAll: () => filas,
        insertAdjacentHTML: (_posicion, html) => { lista.htmlAgregado = html; }
    };
    elementos['tb-configuraciones'] = lista;
    const contexto = vm.createContext({
        document: {
            getElementById: id => elementos[id] || null,
            querySelectorAll: () => filas,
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
        contexto, elementos, avisos, preguntas, respuestas, lista,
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

test('la línea elegida conserva su configuración, incluso con tipos de caja repetidos, y se agrupa por bola', () => {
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
    assert.match(html, />240<\/td><td>25<\/td><td>2<\/td>/);
    app.contexto.actualizarLineaAmasado(1, 'bolasPorCaja', '9');
    assert.equal(app.datos().ordenesAmasado['2026-12-17'].lineas[1].total, 90);
    app.contexto.actualizarLineaAmasado(1, 'cajas', '11');
    assert.equal(app.datos().ordenesAmasado['2026-12-17'].lineas[1].cajas, 10);
    assert.equal(app.contexto.obtenerConfiguracionCajaLinea({ tipoBola: 'Masa', tipoCaja: 'Mediana' }).maxCajas, 15);
});
