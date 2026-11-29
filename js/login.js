/**
 * ============================================================
 * MÓDULO: LOGIN (Seguridad Básica)
 * ============================================================
 */

const CLAVE_SESION = 'qualityPizza_sesionActiva';
const ADMIN_USER = 'admin';
const ADMIN_PASS = 'admin123'; 

// Esta función se ejecuta sola en cuanto la app carga
(function() {
    // Si no está logueado, ocultamos la app principal inmediatamente
    if (localStorage.getItem(CLAVE_SESION) !== 'true') {
        // Esperamos a que el DOM esté listo para inyectar el HTML
        document.addEventListener('DOMContentLoaded', () => {
            const appDiv = document.getElementById('app');
            if (appDiv) appDiv.style.display = 'none';
            mostrarPantallaLogin();
        });
    }
})();

function mostrarPantallaLogin() {
    if (document.getElementById('login-overlay')) return;

    const loginHTML = `
        <div id="login-overlay" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: var(--bg-light); z-index: 99999; display: flex; align-items: center; justify-content: center; padding: 20px; box-sizing: border-box;">
            <div style="background: white; padding: 40px; border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.1); max-width: 400px; width: 100%; text-align: center;">
                <div style="font-size: 3rem; margin-bottom: 10px;">🍕</div>
                <h2 style="color: var(--secondary); margin-bottom: 5px;">Quality Pizzafresh</h2>
                <p style="color: var(--text-light); margin-bottom: 30px; font-size: 0.9rem;">Acceso restringido al personal autorizado</p>
                
                <div class="form-group" style="text-align: left;">
                    <label for="login-user">Usuario</label>
                    <input type="text" id="login-user" placeholder="Ej: admin" style="width: 100%; padding: 10px; border: 1px solid var(--border-color); border-radius: 6px;">
                </div>
                <div class="form-group" style="text-align: left; margin-bottom: 25px;">
                    <label for="login-pass">Contraseña</label>
                    <input type="password" id="login-pass" placeholder="••••••••" style="width: 100%; padding: 10px; border: 1px solid var(--border-color); border-radius: 6px;">
                </div>
                
                <button class="btn btn-primary" onclick="intentarLogin()" style="width: 100%; justify-content: center; padding: 12px;">Iniciar Sesión</button>
                <div id="login-error" style="color: var(--error); font-size: 0.85rem; margin-top: 15px; display: none;">❌ Usuario o contraseña incorrectos</div>
            </div>
        </div>
    `;

    const div = document.createElement('div');
    div.innerHTML = loginHTML;
    document.body.appendChild(div.firstElementChild);

    document.getElementById('login-pass').addEventListener('keypress', function (e) {
        if (e.key === 'Enter') intentarLogin();
    });
}

function intentarLogin() {
    const user = document.getElementById('login-user').value.trim();
    const pass = document.getElementById('login-pass').value;
    const errorDiv = document.getElementById('login-error');

    if (user === ADMIN_USER && pass === ADMIN_PASS) {
        localStorage.setItem(CLAVE_SESION, 'true');
        document.getElementById('login-overlay').style.display = 'none';
        document.getElementById('app').style.display = 'block';
        
        // Refrescamos la vista actual para que la app arranque bien
        if (typeof cambiarVista === 'function') {
            cambiarVista('produccion');
        }
    } else {
        errorDiv.style.display = 'block';
        document.getElementById('login-pass').value = '';
        document.getElementById('login-pass').focus();
    }
}

function cerrarSesion() {
    if (!confirm('⚠️ ¿Seguro que quieres cerrar sesión?')) return;
    localStorage.removeItem(CLAVE_SESION);
    location.reload();
}
