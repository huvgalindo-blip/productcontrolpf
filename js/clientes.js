/**
 * ============================================================
 * MÓDULO: CLIENTES (v6 - A prueba de errores)
 * ============================================================
 */

function crearClienteVacio() {
    return {
        id: 0,
        codigo: "",
        idClientePS: null,
        nombre: "",
        categoria: "Envío 24 horas",
        activo: true,
        razonSocial: "",
        cif: "",
        direccion: "",
        poblacion: "",
        pais: "España",
        codigoPostal: "",
        provincia: "",
        telefono: "",
        movil: "",
        email: "",
        personaContacto: "",
        diasPago: 0,
        formaPago: "",
        descuento: 0,
        observaciones: "",
        fechaAlta: "",
        ultimaModificacion: ""
    };
}

function asegurarEstructuraCliente(cliente) {
    const plantilla = crearClienteVacio();
    return Object.assign({}, plantilla, cliente);
}

// COMPROBACIÓN A PRUEBA DE BALAS
function obtenerClientesActivos(datos) {
    if (!datos || !Array.isArray(datos.clientes)) return [];
    return datos.clientes.filter(c => c.activo === true);
}

function obtenerClientePorId(datos, id) {
    if (!datos || !Array.isArray(datos.clientes)) return null;
    return datos.clientes.find(c => c.id === id) || null;
}

function obtenerClientePorCodigo(datos, codigo) {
    if (!datos || !Array.isArray(datos.clientes)) return null;
    return datos.clientes.find(c => c.codigo === codigo) || null;
}

function buscarClientes(datos, texto) {
    if (!datos || !Array.isArray(datos.clientes)) return [];
    if (!texto || texto.trim() === '') return datos.clientes;
    
    const busqueda = texto.toLowerCase().trim();
    return datos.clientes.filter(c => {
        const campos = [c.codigo, c.nombre, c.categoria, c.razonSocial, c.cif, c.poblacion, c.email];
        return campos.some(campo => campo && String(campo).toLowerCase().includes(busqueda));
    });
}

// --- Variables de Estado para Filtros y Paginación ---
let filtroBusquedaClientes = '';
let filtroCategoriaClientes = '';
let paginaActualClientes = 1;
let clientesPorPagina = 200;
let ordenClientes = { campo: '', ascendente: true };
const comparadorClientes = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

function cambiarOrdenClientes(campo) {
    if (!['codigo', 'nombre', 'poblacion', 'pais'].includes(campo)) return;
    ordenClientes = {
        campo,
        ascendente: ordenClientes.campo === campo ? !ordenClientes.ascendente : true
    };
    paginaActualClientes = 1;
    renderizarClientes();
}

function cabeceraOrdenClientes(campo, etiqueta) {
    const activo = ordenClientes.campo === campo;
    const direccion = activo ? (ordenClientes.ascendente ? 'ascending' : 'descending') : 'none';
    const indicador = activo ? (ordenClientes.ascendente ? ' ▲' : ' ▼') : '';
    return `<th aria-sort="${direccion}"><button type="button" onclick="cambiarOrdenClientes('${campo}')" style="background: none; border: 0; color: inherit; font: inherit; cursor: pointer;">${etiqueta}${indicador}</button></th>`;
}

const banderasPaisesClientes = new Map([
    ['España', '🇪🇸'], ['Portugal', '🇵🇹'], ['Francia', '🇫🇷'],
    ['Reino Unido', '🇬🇧'], ['Alemania', '🇩🇪'], ['Italia', '🇮🇹'],
    ['Países Bajos', '🇳🇱'], ['Bélgica', '🇧🇪'], ['Irlanda', '🇮🇪'],
    ['Suiza', '🇨🇭'], ['Andorra', '🇦🇩'], ['Otros', '🌍']
]);

function renderizarClientes() {
    const container = document.getElementById('vista-container');
    const datos = cargarDatos();
    
    if (!Array.isArray(datos.clientes)) datos.clientes = [];
    datos.clientes = datos.clientes.map(asegurarEstructuraCliente);
    
    let clientesFiltrados = filtroBusquedaClientes
        ? buscarClientes(datos, filtroBusquedaClientes)
        : datos.clientes;

    if (filtroCategoriaClientes) {
        clientesFiltrados = clientesFiltrados.filter(c => c.categoria === filtroCategoriaClientes);
    }

    if (ordenClientes.campo) {
        const { campo, ascendente } = ordenClientes;
        clientesFiltrados = [...clientesFiltrados].sort((a, b) => {
            const valor = cliente => String(cliente[campo] || (campo === 'pais' ? 'España' : ''));
            return comparadorClientes.compare(valor(a), valor(b)) * (ascendente ? 1 : -1);
        });
    }
    
    const totalFiltrados = clientesFiltrados.length;
    const activos = datos.clientes.filter(c => c.activo).length;

    let totalPaginas = 1;
    let clientesEnPagina = clientesFiltrados;

    if (clientesPorPagina !== 'todos') {
        totalPaginas = Math.ceil(totalFiltrados / clientesPorPagina);
        if (paginaActualClientes > totalPaginas) paginaActualClientes = totalPaginas || 1;
        if (paginaActualClientes < 1) paginaActualClientes = 1;
        
        const inicio = (paginaActualClientes - 1) * clientesPorPagina;
        const fin = inicio + clientesPorPagina;
        clientesEnPagina = clientesFiltrados.slice(inicio, fin);
    }

    let html = `
        <div class="vista active">
            <div class="vista-header">
                <div>
                    <h2>👥 Clientes</h2>
                    <span class="subtitle">
                        ${activos} activos de ${datos.clientes.length} totales
                        ${(filtroBusquedaClientes || filtroCategoriaClientes) ? ` — Mostrando ${totalFiltrados} resultados` : ''}
                    </span>
                </div>
                <div class="flex gap-10">
                    <button class="btn btn-secondary" onclick="prepararImportacionCSV()">📥 Importar CSV</button>
                    <button class="btn btn-primary" onclick="mostrarFormularioCliente()">➕ Añadir Cliente</button>
                </div>
            </div>
            
            <!-- BARRA DE FILTROS -->
            <div style="background: white; padding: 15px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 15px; display: flex; gap: 10px; flex-wrap: wrap; align-items: center;">
                <input 
                    type="text" 
                    id="buscador-clientes" 
                    placeholder="🔍 Buscar por nombre, código, CIF..." 
                    value="${escaparHTML(filtroBusquedaClientes)}"
                    oninput="filtrarClientes(this.value)"
                    style="flex: 1; min-width: 250px; padding: 10px 15px; border: 1px solid var(--border-color); border-radius: 8px; font-size: 0.95rem;"
                >
                <select onchange="filtrarCategoriaClientes(this.value)" style="padding: 10px 15px; border: 1px solid var(--border-color); border-radius: 8px; font-size: 0.95rem; background: white; min-width: 200px;">
                    <option value="">Todas las categorías</option>
                    <option value="Envío 24 horas" ${filtroCategoriaClientes === 'Envío 24 horas' ? 'selected' : ''}>Envío 24 horas</option>
                    <option value="Envío refrigerado - congelado" ${filtroCategoriaClientes === 'Envío refrigerado - congelado' ? 'selected' : ''}>Envío refrigerado - congelado</option>
                    <option value="Distribución propia" ${filtroCategoriaClientes === 'Distribución propia' ? 'selected' : ''}>Distribución propia</option>
                </select>
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span style="font-size: 0.9rem; color: #666;">Ver:</span>
                    <select onchange="cambiarClientesPorPagina(this.value)" style="padding: 10px; border: 1px solid var(--border-color); border-radius: 8px; font-size: 0.95rem; background: white;">
                        <option value="50" ${clientesPorPagina == 50 ? 'selected' : ''}>50</option>
                        <option value="100" ${clientesPorPagina == 100 ? 'selected' : ''}>100</option>
                        <option value="200" ${clientesPorPagina == 200 ? 'selected' : ''}>200</option>
                        <option value="500" ${clientesPorPagina == 500 ? 'selected' : ''}>500</option>
                        <option value="todos" ${clientesPorPagina === 'todos' ? 'selected' : ''}>Todos</option>
                    </select>
                </div>
            </div>
            
            <!-- FORMULARIO -->
            <div id="form-cliente-container" style="display: none; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 20px;">
                <h3 id="form-cliente-titulo">Añadir Cliente</h3>
                <div class="form-row">
                    <div class="form-group">
                        <label for="cliente-codigo">Código *</label>
                        <input type="text" id="cliente-codigo" required>
                    </div>
                    <div class="form-group">
                        <label for="cliente-idClientePS">ID PrestaShop</label>
                        <input type="text" inputmode="numeric" id="cliente-idClientePS" placeholder="Opcional">
                    </div>
                    <div class="form-group">
                        <label for="cliente-nombre">Nombre *</label>
                        <input type="text" id="cliente-nombre" required>
                    </div>
                    <div class="form-group">
                        <label for="cliente-categoria">Categoría de Envío *</label>
                        <select id="cliente-categoria">
                            <option value="Envío 24 horas">Envío 24 horas</option>
                            <option value="Envío refrigerado - congelado">Envío refrigerado - congelado</option>
                            <option value="Distribución propia">Distribución propia</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="cliente-pais">País</label>
                        <select id="cliente-pais">
                            ${Array.from(banderasPaisesClientes.keys(), pais => `<option value="${pais}">${pais}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <details style="margin: 15px 0; border: 1px solid var(--border-color); border-radius: 8px; padding: 10px 15px;">
                    <summary style="cursor: pointer; font-weight: 600; color: var(--secondary);">📋 Datos adicionales (opcional)</summary>
                    <div style="margin-top: 15px;">
                        <div class="form-row">
                            <div class="form-group"><label for="cliente-razonSocial">Razón Social</label><input type="text" id="cliente-razonSocial"></div>
                            <div class="form-group"><label for="cliente-cif">CIF / NIF</label><input type="text" id="cliente-cif"></div>
                        </div>
                        <div class="form-row">
                            <div class="form-group" style="grid-column: span 2;"><label for="cliente-direccion">Dirección</label><input type="text" id="cliente-direccion"></div>
                        </div>
                        <div class="form-row">
                            <div class="form-group"><label for="cliente-poblacion">Población</label><input type="text" id="cliente-poblacion"></div>
                            <div class="form-group"><label for="cliente-codigoPostal">C.P.</label><input type="text" id="cliente-codigoPostal"></div>
                            <div class="form-group"><label for="cliente-provincia">Provincia</label><input type="text" id="cliente-provincia"></div>
                        </div>
                        <div class="form-row">
                            <div class="form-group"><label for="cliente-telefono">Teléfono</label><input type="text" id="cliente-telefono"></div>
                            <div class="form-group"><label for="cliente-movil">Móvil</label><input type="text" id="cliente-movil"></div>
                            <div class="form-group"><label for="cliente-email">Email</label><input type="email" id="cliente-email"></div>
                        </div>
                        <div class="form-row">
                            <div class="form-group"><label for="cliente-personaContacto">Persona Contacto</label><input type="text" id="cliente-personaContacto"></div>
                            <div class="form-group"><label for="cliente-diasPago">Días Pago</label><input type="number" min="0" id="cliente-diasPago"></div>
                            <div class="form-group">
                                <label for="cliente-formaPago">Forma Pago</label>
                                <select id="cliente-formaPago">
                                    <option value="">— Sin definir —</option>
                                    <option value="efectivo">Efectivo</option>
                                    <option value="transferencia">Transferencia</option>
                                    <option value="domiciliado">Domiciliado</option>
                                    <option value="tarjeta">Tarjeta</option>
                                </select>
                            </div>
                            <div class="form-group"><label for="cliente-descuento">Descuento (%)</label><input type="number" min="0" max="100" step="0.5" id="cliente-descuento"></div>
                        </div>
                        <div class="form-group">
                            <label for="cliente-observaciones">Observaciones</label>
                            <textarea id="cliente-observaciones" rows="2" style="width:100%; padding: 8px 12px; border: 1px solid var(--border-color); border-radius: 8px; font-family: inherit; resize: vertical;"></textarea>
                        </div>
                    </div>
                </details>
                <input type="hidden" id="cliente-editando-id">
                <div class="flex gap-10">
                    <button class="btn btn-primary" onclick="guardarCliente()">💾 Guardar</button>
                    <button class="btn btn-secondary" onclick="cerrarFormularioCliente()">❌ Cancelar</button>
                </div>
            </div>
            
            <!-- TABLA -->
            <div class="tabla-container">
                <table>
                    <thead>
                        <tr>
                            ${cabeceraOrdenClientes('codigo', 'Código')}
                            <th>ID PrestaShop</th>
                            ${cabeceraOrdenClientes('nombre', 'Nombre')}
                            <th>Categoría (Editable)</th>
                            ${cabeceraOrdenClientes('poblacion', 'Población')}
                            ${cabeceraOrdenClientes('pais', 'País')}
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
    `;

    if (clientesEnPagina.length === 0) {
        html += `<tr><td colspan="8" class="text-center" style="padding: 30px; color: #999;">No se encontraron clientes con ese criterio</td></tr>`;
    } else {
        clientesEnPagina.forEach(cliente => {
            html += `
                <tr>
                    <td><strong>${escaparHTML(cliente.codigo)}</strong></td>
                    <td>${cliente.idClientePS == null ? '—' : escaparHTML(String(cliente.idClientePS))}</td>
                    <td>${escaparHTML(cliente.nombre)}</td>
                    <td>
                        <select onchange="cambiarCategoriaRapida(${cliente.id}, this.value)" style="padding: 4px 8px; border-radius: 6px; border: 1px solid var(--border-color); font-size: 0.8rem; background: ${getBgColorCat(cliente.categoria)}; color: ${getTextColorCat(cliente.categoria)}; font-weight: 600; max-width: 180px; cursor: pointer;">
                            <option value="Envío 24 horas" ${cliente.categoria === 'Envío 24 horas' ? 'selected' : ''}>Envío 24h</option>
                            <option value="Envío refrigerado - congelado" ${cliente.categoria === 'Envío refrigerado - congelado' ? 'selected' : ''}>Refrig/Congelado</option>
                            <option value="Distribución propia" ${cliente.categoria === 'Distribución propia' ? 'selected' : ''}>Distribución propia</option>
                        </select>
                    </td>
                    <td>${escaparHTML(cliente.poblacion) || '<span style="color:#ccc;">—</span>'}</td>
                    <td>${banderasPaisesClientes.get(cliente.pais || 'España') || ''} ${escaparHTML(cliente.pais || 'España')}</td>
                    <td><span style="color: ${cliente.activo ? 'var(--success)' : 'var(--error)'}">${cliente.activo ? '✅ Activo' : '❌ Inactivo'}</span></td>
                    <td>
                        <button class="btn btn-secondary btn-sm" onclick="editarCliente(${cliente.id})" title="Editar">✏️</button>
                        ${cliente.activo
                            ? `<button class="btn btn-danger btn-sm" onclick="eliminarCliente(${cliente.id})" title="Desactivar">🗑️</button>`
                            : `<button class="btn btn-success btn-sm" onclick="reactivarCliente(${cliente.id})" title="Reactivar">↩️</button>`
                        }
                    </td>
                </tr>
            `;
        });
    }

    html += `
                    </tbody>
                </table>
            </div>
            
            ${clientesPorPagina !== 'todos' && totalPaginas > 1 ? `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 15px; background: white; padding: 10px 15px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                    <span style="font-size: 0.9rem; color: #666;">
                        Mostrando ${(paginaActualClientes - 1) * clientesPorPagina + 1} - ${Math.min(paginaActualClientes * clientesPorPagina, totalFiltrados)} de ${totalFiltrados} clientes
                    </span>
                    <div class="flex gap-10">
                        <button class="btn btn-secondary btn-sm" onclick="cambiarPaginaClientes(${paginaActualClientes - 1})" ${paginaActualClientes === 1 ? 'disabled' : ''}>◀ Anterior</button>
                        <span style="display: flex; align-items: center; font-weight: bold;">Pág. ${paginaActualClientes} / ${totalPaginas}</span>
                        <button class="btn btn-secondary btn-sm" onclick="cambiarPaginaClientes(${paginaActualClientes + 1})" ${paginaActualClientes === totalPaginas ? 'disabled' : ''}>Siguiente ▶</button>
                    </div>
                </div>
            ` : ''}
        </div>
    `;

    container.innerHTML = html;
}

function getBgColorCat(cat) {
    if (cat === 'Envío 24 horas') return '#E3F2FD';
    if (cat === 'Envío refrigerado - congelado') return '#E0F7FA';
    if (cat === 'Distribución propia') return '#FFF3E0';
    return '#f5f5f5';
}
function getTextColorCat(cat) {
    if (cat === 'Envío 24 horas') return '#1565C0';
    if (cat === 'Envío refrigerado - congelado') return '#00695C';
    if (cat === 'Distribución propia') return '#E65100';
    return '#333';
}

async function cambiarCategoriaRapida(id, nuevaCategoria) {
    const datos = cargarDatos();
    if (!datos || !Array.isArray(datos.clientes)) return;
    const cliente = datos.clientes.find(c => c.id === id);
    if (cliente) {
        try {
            await guardarClienteSupabase({ ...cliente, categoria: nuevaCategoria, ultimaModificacion: new Date().toISOString() }, cliente.codigo);
            mostrarNotificacion(`✅ Asignado a "${nuevaCategoria}"`, 'success');
        } catch (error) {
            console.error('Error guardando cliente:', error);
            mostrarNotificacion('❌ No se pudo guardar el cliente', 'error');
        }
        renderizarClientes();
    }
}

function filtrarClientes(texto) {
    filtroBusquedaClientes = texto;
    paginaActualClientes = 1;
    renderizarClientes();
    const input = document.getElementById('buscador-clientes');
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
}

function filtrarCategoriaClientes(categoria) {
    filtroCategoriaClientes = categoria;
    paginaActualClientes = 1;
    renderizarClientes();
}

function cambiarClientesPorPagina(valor) {
    clientesPorPagina = valor === 'todos' ? 'todos' : parseInt(valor);
    paginaActualClientes = 1;
    renderizarClientes();
}

function cambiarPaginaClientes(nuevaPagina) {
    paginaActualClientes = nuevaPagina;
    renderizarClientes();
}

function mostrarFormularioCliente() {
    const container = document.getElementById('form-cliente-container');
    if (!container) return;
    container.style.display = 'block';
    document.getElementById('form-cliente-titulo').textContent = 'Añadir Cliente';
    
    const campos = ['codigo', 'idClientePS', 'nombre', 'razonSocial', 'cif', 'direccion', 'poblacion', 'codigoPostal', 'provincia', 'telefono', 'movil', 'email', 'personaContacto', 'diasPago', 'formaPago', 'descuento', 'observaciones'];
    campos.forEach(campo => {
        const el = document.getElementById(`cliente-${campo}`);
        if (el) el.value = '';
    });
    document.getElementById('cliente-categoria').value = 'Envío 24 horas';
    seleccionarPaisCliente('España');
    document.getElementById('cliente-editando-id').value = '';
    container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    document.getElementById('cliente-codigo').focus();
}

function cerrarFormularioCliente() {
    const container = document.getElementById('form-cliente-container');
    if (container) container.style.display = 'none';
}

function seleccionarPaisCliente(pais) {
    const select = document.getElementById('cliente-pais');
    const opcionAnterior = select.querySelector('option[data-pais-anterior]');
    if (opcionAnterior) opcionAnterior.remove();
    if (!banderasPaisesClientes.has(pais)) {
        const opcion = document.createElement('option');
        opcion.value = pais;
        opcion.textContent = pais;
        opcion.dataset.paisAnterior = '';
        select.appendChild(opcion);
    }
    select.value = pais;
}

function editarCliente(id) {
    const datos = cargarDatos();
    const cliente = asegurarEstructuraCliente((datos.clientes || []).find(c => c.id === id) || {});
    if (!cliente.id) return;

    document.getElementById('form-cliente-container').style.display = 'block';
    document.getElementById('form-cliente-titulo').textContent = 'Editar Cliente';
    
    const campos = ['codigo', 'idClientePS', 'nombre', 'razonSocial', 'cif', 'direccion', 'poblacion', 'codigoPostal', 'provincia', 'telefono', 'movil', 'email', 'personaContacto', 'diasPago', 'formaPago', 'descuento', 'observaciones'];
    campos.forEach(campo => {
        const el = document.getElementById(`cliente-${campo}`);
        if (el) el.value = cliente[campo] ?? '';
    });
    document.getElementById('cliente-categoria').value = cliente.categoria || 'Envío 24 horas';
    seleccionarPaisCliente(cliente.pais || 'España');
    document.getElementById('cliente-editando-id').value = cliente.id;
    
    const tieneDatosExtra = cliente.razonSocial || cliente.cif || cliente.direccion || cliente.poblacion || cliente.telefono || cliente.email;
    if (tieneDatosExtra) {
        const details = document.querySelector('#form-cliente-container details');
        if (details) details.open = true;
    }
    document.getElementById('form-cliente-container').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    document.getElementById('cliente-codigo').focus();
}

async function guardarCliente() {
    const codigo = document.getElementById('cliente-codigo').value.trim();
    const nombre = document.getElementById('cliente-nombre').value.trim();
    const categoria = document.getElementById('cliente-categoria').value;
    const editandoId = document.getElementById('cliente-editando-id').value;
    const idClientePSTexto = document.getElementById('cliente-idClientePS').value.trim();

    if (!codigo || !nombre) {
        mostrarNotificacion('❌ Código y nombre son obligatorios', 'error');
        return;
    }
    const idClientePS = idClientePSTexto === '' ? null : Number(idClientePSTexto);
    if (idClientePS !== null && (!/^\d+$/.test(idClientePSTexto) || !Number.isInteger(idClientePS) || idClientePS < 1 || idClientePS > 2147483647)) {
        mostrarNotificacion('❌ El ID de PrestaShop debe ser un entero positivo entre 1 y 2147483647, o estar vacío', 'error');
        return;
    }

    const datos = cargarDatos();
    if (!Array.isArray(datos.clientes)) datos.clientes = [];

    const camposExtra = {
        idClientePS,
        pais: document.getElementById('cliente-pais').value,
        razonSocial: document.getElementById('cliente-razonSocial')?.value.trim() || '',
        cif: document.getElementById('cliente-cif')?.value.trim() || '',
        direccion: document.getElementById('cliente-direccion')?.value.trim() || '',
        poblacion: document.getElementById('cliente-poblacion')?.value.trim() || '',
        codigoPostal: document.getElementById('cliente-codigoPostal')?.value.trim() || '',
        provincia: document.getElementById('cliente-provincia')?.value.trim() || '',
        telefono: document.getElementById('cliente-telefono')?.value.trim() || '',
        movil: document.getElementById('cliente-movil')?.value.trim() || '',
        email: document.getElementById('cliente-email')?.value.trim() || '',
        personaContacto: document.getElementById('cliente-personaContacto')?.value.trim() || '',
        diasPago: aEntero(document.getElementById('cliente-diasPago')?.value),
        formaPago: document.getElementById('cliente-formaPago')?.value || '',
        descuento: aDecimal(document.getElementById('cliente-descuento')?.value),
        observaciones: document.getElementById('cliente-observaciones')?.value.trim() || ''
    };

    const id = editandoId ? Number(editandoId) : null;
    const anterior = id === null ? null : datos.clientes.find(c => c.id === id);
    if (id !== null && !anterior) {
        mostrarNotificacion('❌ No se encontró el cliente', 'error');
        return;
    }
    if (datos.clientes.some(c => c.codigo === codigo && c.id !== id)) {
        mostrarNotificacion('❌ El código ya está en uso', 'error');
        return;
    }
    const cliente = Object.assign(crearClienteVacio(), anterior || {
        id: Date.now() * 1000 + Math.floor(Math.random() * 1000),
        activo: true, fechaAlta: new Date().toISOString()
    }, { codigo, nombre, categoria, ultimaModificacion: new Date().toISOString() }, camposExtra);
    try {
        await guardarClienteSupabase(cliente, anterior?.codigo);
        mostrarNotificacion(anterior ? '✅ Cliente actualizado' : '✅ Cliente añadido', 'success');
        cerrarFormularioCliente();
        renderizarClientes();
    } catch (error) {
        console.error('Error guardando cliente:', error);
        mostrarNotificacion('❌ No se pudo guardar el cliente', 'error');
    }
}

async function eliminarCliente(id) {
    const datos = cargarDatos();
    const cliente = (datos.clientes || []).find(c => c.id === id);
    if (!cliente || !confirm(`⚠️ ¿Desactivar a "${cliente.nombre}"?`)) return;
    try {
        await guardarClienteSupabase({ ...cliente, activo: false, ultimaModificacion: new Date().toISOString() }, cliente.codigo);
        renderizarClientes();
        mostrarNotificacion('✅ Desactivado', 'success');
    } catch (error) {
        console.error('Error desactivando cliente:', error);
        mostrarNotificacion('❌ No se pudo desactivar el cliente', 'error');
    }
}

async function reactivarCliente(id) {
    const datos = cargarDatos();
    const cliente = (datos.clientes || []).find(c => c.id === id);
    if (!cliente) return;
    try {
        await guardarClienteSupabase({ ...cliente, activo: true, ultimaModificacion: new Date().toISOString() }, cliente.codigo);
        renderizarClientes();
        mostrarNotificacion('✅ Reactivado', 'success');
    } catch (error) {
        console.error('Error reactivando cliente:', error);
        mostrarNotificacion('❌ No se pudo reactivar el cliente', 'error');
    }
}

function prepararImportacionCSV() {
    mostrarNotificacion('ℹ️ La importación CSV estará disponible próximamente', 'info');
}
