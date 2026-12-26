const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function cargarEtiquetas() {
    const avisos = [];
    const advertencias = [];
    const datos = {
        productos: [{ id: 1, nombre: 'Pinsa', activo: true }],
        historialEtiquetas: []
    };
    const ventana = {
        document: {
            html: '',
            write(html) { this.html = html; },
            close() {},
            querySelector() { return this.contenido; }
        },
        close() { this.cerrada = true; },
        focus() {},
        print() { this.impresa = true; }
    };
    const contexto = vm.createContext({
        cargarDatos: () => datos,
        guardarDatos: () => {},
        obtenerProductosActivos: d => d.productos,
        mostrarNotificacion: (mensaje, tipo) => avisos.push({ mensaje, tipo }),
        escaparHTML: valor => String(valor ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
        window: { open: () => ventana },
        console: { ...console, warn: mensaje => advertencias.push(mensaje) }
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'etiquetas.js'), 'utf8'), contexto);
    vm.runInContext(`estadoFormularioEtiqueta = { productoId: 1, formato: 'vertical', idioma: 'es', lote: 'L1', fechaProduccion: '2026-12-17', fechaCaducidad: '2027-01-05', copias: 2 };`, contexto);
    return { contexto, datos, ventana, avisos, advertencias };
}

test('la vista previa y la impresión usan la misma etiqueta horizontal de dos columnas', () => {
    const { contexto, datos, ventana, advertencias } = cargarEtiquetas();
    const vista = contexto.renderizarVistaPreviaEtiqueta(datos);
    const estilos = contexto.estilosEtiqueta();
    assert.match(vista, /width:80mm; height:68mm/);
    assert.match(vista, /overflow-x:auto/);
    assert.match(vista, /columnas-etiqueta/);
    assert.ok(vista.includes(contexto.escaparHTML(estilos)));
    assert.match(estilos, /html, body \{ width: 80mm; height: 68mm; box-sizing: border-box; overflow: hidden; margin: 0; padding: 0;/);
    assert.match(estilos, /@media print \{ html, body \{ height: auto; overflow: visible; \} \}/);
    assert.doesNotMatch(estilos, /transform\s*:\s*rotate|writing-mode\s*:/i);
    assert.match(estilos, /\.etiqueta \{ width: 80mm; height: 68mm; box-sizing: border-box; padding: 1\.5mm; overflow: hidden;/);
    assert.match(estilos, /grid-template-columns: minmax\(0, 55fr\) minmax\(0, 45fr\); gap: 1mm/);
    assert.match(estilos, /\.logo \{ width: 18mm; max-width: 40%; height: 4mm; max-height: 4mm; flex: 0 1 18mm;/);
    assert.match(estilos, /\.tabla-nut \{ width: 100%; max-width: 100%; table-layout: fixed;/);
    assert.match(estilos, /padding: 0\.1mm 0\.3mm; overflow-wrap: anywhere;/);
    contexto.imprimirEtiquetaDirecto();
    assert.match(ventana.document.html, /@page \{ margin: 0; \}/);
    assert.doesNotMatch(ventana.document.html, /@page\s*\{[^}]*\bsize\s*:/);
    assert.ok(ventana.document.html.includes(estilos));
    assert.equal((ventana.document.html.match(/class="columnas-etiqueta"/g) || []).length, 2);
    ventana.document.contenido = { scrollHeight: 200, clientHeight: 200, scrollWidth: 250, clientWidth: 250 };
    ventana.onload();
    assert.equal(ventana.impresa, true);
    assert.match(advertencias[0], /Chrome no permite comprobar.*80 × 68 mm/);
    assert.equal(datos.historialEtiquetas.length, 1);
});

test('la vista previa vacía conserva las dimensiones horizontales', () => {
    const { contexto, datos } = cargarEtiquetas();
    datos.productos = [];
    assert.match(contexto.renderizarVistaPreviaEtiqueta(datos), /width: 80mm; height: 68mm; box-sizing: border-box;/);
});

test('bloquea la impresión y avisa en la vista previa si el contenido se desborda', () => {
    const { contexto, datos, ventana, avisos } = cargarEtiquetas();
    const aviso = { style: {} };
    const contenido = { scrollHeight: 201, clientHeight: 200, scrollWidth: 250, clientWidth: 250 };
    contexto.comprobarVistaPreviaEtiqueta({
        parentElement: { nextElementSibling: aviso },
        contentDocument: { querySelector: () => contenido }
    });
    assert.equal(aviso.style.display, 'block');
    contexto.imprimirEtiquetaDirecto();
    ventana.document.contenido = contenido;
    ventana.onload();
    assert.equal(ventana.cerrada, true);
    assert.equal(ventana.impresa, undefined);
    assert.equal(datos.historialEtiquetas.length, 0);
    assert.match(avisos.at(-1).mensaje, /80 × 68 mm/);
    contenido.scrollHeight = 200;
    contexto.comprobarVistaPreviaEtiqueta({
        parentElement: { nextElementSibling: aviso },
        contentDocument: { querySelector: () => contenido }
    });
    assert.equal(aviso.style.display, 'none');
    contenido.scrollWidth = 251;
    contexto.comprobarVistaPreviaEtiqueta({
        parentElement: { nextElementSibling: aviso },
        contentDocument: { querySelector: () => contenido }
    });
    assert.equal(aviso.style.display, 'block');
});
