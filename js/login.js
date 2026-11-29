<!-- ... resto del index.html ... -->

            <div class="nav-links">
                <button class="nav-btn active" data-vista="produccion">📋 Producción</button>
                <button class="nav-btn" data-vista="dashboard">📊 Dashboard</button>
                <button class="nav-btn" data-vista="amasado">🔄 Amasado</button>
                <button class="nav-btn" data-vista="etiquetas">🏷️ Etiquetas</button>
                <button class="nav-btn" data-vista="clientes">👥 Clientes</button>
                <button class="nav-btn" data-vista="productos">📦 Productos</button>
                <button class="nav-btn" data-vista="configuracion">⚙️ Config</button>
                <!-- NUEVO BOTÓN DE CERRAR SESIÓN -->
                <button class="nav-btn" onclick="cerrarSesion()" style="color: #ff6b6b; border-left: 1px solid rgba(255,255,255,0.2); margin-left: 10px;">🚪 Salir</button>
            </div>

<!-- ... más abajo, en la zona de scripts ... -->

    <script src="js/ui.js"></script>
    <script src="js/app.js"></script>
    <!-- NUEVO SCRIPT DE LOGIN -->
    <script src="js/login.js"></script>
</body>
</html>
