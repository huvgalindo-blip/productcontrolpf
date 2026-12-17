const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function cargarEtiquetas() {
    const avisos = [];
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
        console
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'etiquetas.js'), 'utf8'), contexto);
    vm.runInContext(`estadoFormularioEtiqueta = { productoId: 1, formato: 'vertical', idioma: 'es', lote: 'L1', fechaProduccion: '2026-12-17', fechaCaducidad: '2027-01-05', copias: 2 };`, contexto);
    return { contexto, datos, ventana, avisos };
}

test('la vista previa y la impresión usan la misma etiqueta horizontal de dos columnas', () => {
    const { contexto, datos, ventana } = cargarEtiquetas();
    const vista = contexto.renderizarVistaPreviaEtiqueta(datos);
    assert.match(vista, /width:80mm; height:68mm/);
    assert.match(vista, /overflow-x:auto/);
    assert.match(vista, /columnas-etiqueta/);
    contexto.imprimirEtiquetaDirecto();
    assert.match(ventana.document.html, /@page \{ size: 80mm 68mm; margin: 0; \}/);
    assert.equal((ventana.document.html.match(/class="columnas-etiqueta"/g) || []).length, 2);
    ventana.document.contenido = { scrollHeight: 200, clientHeight: 200, scrollWidth: 250, clientWidth: 250 };
    ventana.onload();
    assert.equal(ventana.impresa, true);
    assert.equal(datos.historialEtiquetas.length, 1);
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
});
