function mostrarPantallaLogin(mensaje = '') {
    document.getElementById('app').style.display = 'none';
    let overlay = document.getElementById('login-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'login-overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:var(--bg-light);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box';
        overlay.innerHTML = `
            <form id="login-form" style="background:white;padding:40px;border-radius:12px;max-width:400px;width:100%;text-align:center">
                <h2>🍕 Quality Pizzafresh</h2>
                <p>Acceso restringido al personal autorizado</p>
                <div class="form-group"><label for="login-email">Correo electrónico</label>
                    <input type="email" id="login-email" autocomplete="username" required></div>
                <div class="form-group"><label for="login-pass">Contraseña</label>
                    <input type="password" id="login-pass" autocomplete="current-password" required></div>
                <button class="btn btn-primary" type="submit">Iniciar sesión</button>
                <p id="login-error" role="alert" style="color:var(--error)"></p>
            </form>`;
        document.body.appendChild(overlay);
        document.getElementById('login-form').addEventListener('submit', intentarLogin);
    }
    overlay.style.display = 'flex';
    document.getElementById('login-error').textContent = mensaje;
}

async function intentarLogin(evento) {
    evento.preventDefault();
    const boton = document.querySelector('#login-form button');
    const errorDiv = document.getElementById('login-error');
    boton.disabled = true;
    errorDiv.textContent = '';
    try {
        const client = inicializarSupabase();
        if (!client) throw new Error('No se pudo inicializar Supabase.');
        const { error } = await client.auth.signInWithPassword({
            email: document.getElementById('login-email').value.trim(),
            password: document.getElementById('login-pass').value
        });
        if (error) throw error;
        document.getElementById('login-pass').value = '';
        await inicializarApp();
    } catch (error) {
        console.error('Error al iniciar sesión:', error);
        errorDiv.textContent = 'No se pudo iniciar sesión. Comprueba tus credenciales y la conexión.';
    } finally {
        boton.disabled = false;
    }
}

async function cerrarSesion() {
    if (!confirm('⚠️ ¿Seguro que quieres cerrar sesión?')) return;
    if (!await colaGuardados) {
        mostrarNotificacion('❌ Hay cambios que no se han guardado. Reintenta antes de salir.', 'error');
        return;
    }
    const { error } = await inicializarSupabase().auth.signOut();
    if (error) {
        console.error('Error al cerrar sesión:', error);
        mostrarNotificacion('❌ No se pudo cerrar sesión', 'error');
        return;
    }
    limpiarDatosSesion();
    location.reload();
}
