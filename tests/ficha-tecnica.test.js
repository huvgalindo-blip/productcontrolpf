const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function crearApp(datosIniciales) {
    let datos = structuredClone(datosIniciales);
    const elementos = new Map([['vista-container', { innerHTML: '' }]]);
    const avisos = [];
    const boton = { disabled: false };
    const document = {
        getElementById: id => elementos.get(id) || null,
        querySelector: () => boton,
        createElement: () => ({
            set innerHTML(html) {
                this.firstElementChild = {
                    html,
                    remove() { elementos.delete('modal-ficha-tecnica'); }
                };
                for (const match of html.matchAll(/<input id="([^"]+)"[^>]*value="([^"]*)"/g)) {
                    elementos.set(match[1], { value: match[2], focus() {} });
                }
                for (const match of html.matchAll(/<textarea id="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g)) {
                    elementos.set(match[1], { value: match[2], focus() {} });
                }
                elementos.set('form-ficha-tecnica', { addEventListener(_evento, fn) { this.submit = fn; } });
            }
        }),
        body: { appendChild(elemento) { elementos.set('modal-ficha-tecnica', elemento); } }
    };
    const contexto = vm.createContext({
        document,
        cargarDatos: () => structuredClone(datos),
        guardarDatos: async nuevos => { datos = structuredClone(nuevos); },
        mostrarNotificacion: (mensaje, tipo) => avisos.push({ mensaje, tipo }),
        escaparHTML: valor => String(valor ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
        console
    });
    for (const archivo of ['productos', 'etiquetas']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', `${archivo}.js`), 'utf8'), contexto);
    }
    return { contexto, document, avisos, datos: () => datos, campo: nombre => elementos.get(`ficha-${nombre}`) };
}

const nutricional = { energiaKJ: 1000, energiaKcal: 240, grasas: 2, grasasSaturadas: 0, hidratos: 42, azucares: 1, proteinas: 9, sal: 1 };

test('carga valores individuales, conserva campos vacíos y cancela sin guardar', () => {
    const app = crearApp({ productos: [
        { id: 1, nombre: 'Pinsa', ingredientesES: 'Harina de espelta y arroz', ingredientesPT: '', alergenosES: 'GLUTEN', nutricional },
        { id: 2, nombre: 'Otra', ingredientesES: 'Harina de trigo', nutricional }
    ] });
    app.contexto.renderizarProductos();
    assert.match(app.document.getElementById('vista-container').innerHTML, /editarFichaTecnicaProducto\(1\)/);
    app.contexto.editarFichaTecnicaProducto(1);
    assert.equal(app.campo('ingredientesES').value, 'Harina de espelta y arroz');
    assert.equal(app.campo('ingredientesPT').value, '');
    assert.equal(app.campo('energiaKJ').value, '1000');
    assert.equal(app.campo('grasasSaturadas').value, '0');
    app.campo('ingredientesES').value = 'Sin guardar';
    app.contexto.cerrarModalFichaTecnica();
    assert.equal(app.datos().productos[0].ingredientesES, 'Harina de espelta y arroz');
    assert.equal(app.document.getElementById('modal-ficha-tecnica'), null);
});

test('usa la ficha predeterminada en productos nuevos sin sobrescribir datos ya introducidos', () => {
    const app = crearApp({ productos: [{ id: 1, nombre: 'Nueva', ingredientesES: 'Harina de arroz', nutricional: null }] });
    app.contexto.editarFichaTecnicaProducto(1);
    const defecto = app.contexto.fichaTecnicaPorDefecto();
    assert.equal(app.campo('ingredientesES').value, 'Harina de arroz');
    assert.equal(app.campo('ingredientesPT').value, defecto.ingredientesPT);
    assert.equal(app.campo('energiaKJ').value, String(defecto.nutricional.energiaKJ));
    assert.match(app.document.getElementById('modal-ficha-tecnica').html, /Revísalos y adáptalos/);
});

test('guarda todos los idiomas y números decimales solo en el producto editado', async () => {
    const app = crearApp({ productos: [
        { id: 1, nombre: 'Pinsa', ingredientesES: 'Anterior', nutricional: { ...nutricional, extra: 7 } },
        { id: 2, nombre: 'Otra', ingredientesES: 'Intacta', nutricional }
    ] });
    app.contexto.editarFichaTecnicaProducto(1);
    app.campo('pesoNeto').value = ' 200 g ';
    app.campo('formato').value = ' Individual ';
    for (const idioma of ['ES', 'PT', 'FR', 'EN']) {
        app.campo(`ingredientes${idioma}`).value = ` Ingredientes ${idioma} `;
        app.campo(`alergenos${idioma}`).value = ` Alérgenos ${idioma} `;
    }
    app.campo('grasas').value = '2,5';
    const form = app.document.getElementById('form-ficha-tecnica');
    form.submit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
    const [primero, segundo] = app.datos().productos;
    assert.equal(primero.pesoNeto, '200 g');
    assert.equal(primero.formato, 'Individual');
    for (const idioma of ['ES', 'PT', 'FR', 'EN']) {
        assert.equal(primero[`ingredientes${idioma}`], `Ingredientes ${idioma}`);
        assert.equal(primero[`alergenos${idioma}`], `Alérgenos ${idioma}`);
    }
    assert.equal(primero.nutricional.grasas, 2.5);
    assert.equal(primero.nutricional.grasasSaturadas, 0);
    assert.equal(primero.nutricional.extra, 7);
    assert.equal(segundo.ingredientesES, 'Intacta');
    assert.deepEqual(segundo.nutricional, nutricional);
    assert.equal(app.document.getElementById('modal-ficha-tecnica'), null);
    assert.match(app.document.getElementById('vista-container').innerHTML, /Pinsa/);
});

test('rechaza valores nutricionales vacíos, negativos, incompletos o no numéricos', async () => {
    for (const valor of ['', '-1', '3abc', '1,2,3', 'Infinity']) {
        const app = crearApp({ productos: [{ id: 1, nombre: 'Pinsa', nutricional }] });
        app.contexto.editarFichaTecnicaProducto(1);
        app.campo('grasas').value = valor;
        app.document.getElementById('form-ficha-tecnica').submit({ preventDefault() {} });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(app.avisos.at(-1).tipo, 'error');
        assert.equal(app.datos().productos[0].nutricional.grasas, 2);
        assert.ok(app.document.getElementById('modal-ficha-tecnica'));
    }
});

test('mantiene el modal abierto si falla el guardado', async () => {
    const app = crearApp({ productos: [{ id: 1, nombre: 'Pinsa', nutricional }] });
    app.contexto.console = { error() {} };
    app.contexto.guardarDatos = async () => { throw new Error('fallo'); };
    app.contexto.editarFichaTecnicaProducto(1);
    app.document.getElementById('form-ficha-tecnica').submit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(app.document.getElementById('modal-ficha-tecnica'));
    assert.equal(app.avisos.at(-1).tipo, 'error');
    assert.equal(app.document.querySelector().disabled, false);
});

test('las etiquetas respetan los textos vacíos guardados en lugar de sustituirlos', () => {
    const app = crearApp({ productos: [] });
    const producto = app.contexto.asegurarFichaTecnicaProducto({
        nombre: 'Pinsa', ingredientesES: 'Espelta y arroz', ingredientesPT: '', alergenosES: 'GLUTEN', alergenosPT: '', nutricional
    });
    assert.equal(producto.ingredientesPT, '');
    assert.equal(producto.alergenosPT, '');
    const html = app.contexto.renderizarEtiquetaParaImpresion({ idioma: 'pt', lote: 'L1', fechaProduccion: '2026-01-01', fechaCaducidad: '2026-01-02' }, producto);
    assert.doesNotMatch(html, /Espelta y arroz|GLUTEN|Farinha de trigo/);
});
