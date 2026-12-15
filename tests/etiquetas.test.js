const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const contexto = vm.createContext({});
for (const archivo of ['utilidades.js', 'etiquetas.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', archivo), 'utf8'), contexto);
}

test('genera etiquetas apaisadas con contenido en dos columnas', () => {
    const estilos = contexto.estilosEtiqueta();
    assert.match(estilos, /@page\s*\{\s*size:\s*80mm 68mm/);
    assert.match(estilos, /\.etiqueta\s*\{\s*width:\s*80mm;\s*height:\s*68mm/);
    const producto = contexto.asegurarFichaTecnicaProducto({ nombre: 'Pizza' });
    const html = contexto.renderizarEtiquetaParaImpresion({
        idioma: 'es', lote: 'L-1', fechaProduccion: '2026-12-15', fechaCaducidad: '2026-12-20'
    }, producto);
    assert.match(html, /<div class="columnas">/);
    assert.match(html, /INGREDIENTES/);
    assert.match(html, /ALÉRGENOS/);
    assert.match(html, /INFO\. NUTRICIONAL/);
    assert.match(html, /CONSERVACIÓN/);
    assert.match(html, /ELABORACIÓN/);
    assert.match(html, /15-12-2026/);
});

test('rechaza el desbordamiento en cualquier copia o columna', () => {
    const elemento = (desborda = false) => ({
        clientWidth: 100, scrollWidth: desborda ? 101 : 100,
        clientHeight: 100, scrollHeight: 100, querySelectorAll: () => []
    });
    const primera = elemento();
    const segunda = elemento();
    const documento = { querySelectorAll: () => [primera, segunda] };
    assert.equal(contexto.etiquetaCabe(documento), true);
    segunda.querySelectorAll = () => [elemento(true)];
    assert.equal(contexto.etiquetaCabe(documento), false);
    assert.equal(contexto.etiquetaCabe({ querySelectorAll: () => [] }), false);
});
