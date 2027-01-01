# productcontrolpf
App de control de producción de Quality Pizzafresh

## Acceso y datos

Accede con el correo y la contraseña de un usuario existente de Supabase Auth. Las políticas de `app_data` y `clientes_reordenados` deben permitir las operaciones necesarias al rol `authenticated`. La aplicación necesita conexión para iniciar; no sustituye los datos de la nube por una copia local si falla la carga.

Los clientes se leen y editan en `clientes_reordenados`; `id_app` conserva la relación con los pedidos existentes. Cuando un campo de la tabla es nulo, se recupera del cliente histórico correspondiente, si existe. Productos, producción y configuración permanecen en la fila 1 de `app_data`. La antigua lista de clientes de esa fila se conserva sin actualizar como histórico. No se aplica el seed de clientes.

El ID de PrestaShop es opcional: admite enteros entre 1 y 2147483647; al dejarlo vacío se guarda como NULL, sin recuperar un valor histórico. Para ordenar los resultados filtrados antes de paginarlos, pulsa las cabeceras Código, Nombre, Población o País; vuelve a pulsar para invertir el orden.

El backup exportado incluye ambas fuentes, pero al importarlo solo se restauran los datos de `app_data`, no los clientes de la tabla. El reseteo tampoco modifica esos clientes. Para restaurarlos, utiliza un procedimiento de copia de seguridad de Supabase. Los avisos de error de sincronización indican que los cambios no se han confirmado en la nube.

## Campos PrestaShop en productos

Cada producto admite ID, referencia y precio sin impuestos de PrestaShop (informativo, no interviene en cálculos). No se permiten ID repetidos; las referencias duplicadas generan un aviso.

En Productos, «Importar PrestaShop (CSV)» lee el CSV de productos exportado de PrestaShop y propone las coincidencias. Revísalas, marca las dudosas si son correctas y pulsa «Aplicar»; hasta entonces no se guarda nada. Solo cambia esos tres campos. Exporta antes un backup desde Config.

## Stock de productos terminados

En Producción, indica las unidades producidas y el stock real de cada producto. Los pedidos se consideran unidades vendidas y el restante teórico es stock inicial + producidas − vendidas. Un campo vacío significa que no se ha introducido el dato; introduce 0 cuando corresponda. Si no se conoce el stock inicial o las unidades producidas, no se calcula la merma. Su porcentaje tampoco se calcula cuando la producción es cero.

El stock inicial procede del último día con un recuento de productos en los 60 días anteriores. Los productos no contados ese día tienen stock inicial desconocido; si no existe ningún recuento anterior, se supone cero. El arrastre no incluye movimientos de días posteriores al recuento sin un nuevo stock real. El consumo de bolas utiliza la producción introducida por producto y, mientras falte, las unidades de los pedidos.

El resumen semanal marca con * los productos con datos incompletos. La merma media es el promedio de los porcentajes diarios disponibles.

En Stock de Bolas, «Recalcular stocks» reconstruye el stock inicial de la fecha seleccionada con la orden de amasado aplicada y el último recuento real de los 60 días anteriores. Si no existen, el stock inicial queda vacío. El consumo y el restante se calculan de nuevo en pantalla; los recuentos reales y las demás fechas no se modifican. El recálculo sustituye el inventario inicial de bolas previamente guardado para esa fecha.

## Etiquetas por país

Configura en cada producto las unidades por paquete para calcular las etiquetas. En Producción se suman primero las unidades pedidas por país y producto y se redondean los paquetes hacia arriba. Los productos antiguos o sin tamaño de paquete válido usan una unidad por etiqueta.

## Migración de clientes

Necesitas Node.js 18 o posterior y un CSV corregido sin códigos duplicados. La tabla `clientes_reordenados` debe existir y tener una clave única en `codigo_listado`. El archivo SQL en `migrations/20261223_create_clientes_reordenados.sql` define la tabla, pero también modifica datos; el script no lo ejecuta ni crea la tabla.

### Windows: doble clic

Descarga el CSV corregido UTF-8 en tu equipo. Con Node.js 18 o posterior instalado, abre la carpeta completa del proyecto y haz doble clic en `Migrar-clientes-Windows.bat`, situado en su raíz. Selecciona el CSV y escribe la clave de servicio cuando se solicite; no se muestra en pantalla ni se guarda en un archivo. Revisa el resumen de la simulación y escribe `SI` para ejecutar la migración real. Cualquier otra respuesta cancela la operación. La clave permanece temporalmente en la memoria del proceso y en el entorno del proceso de Node.

### VS Code

Para estas tareas necesitas VS Code.

1. Abre la carpeta del proyecto en VS Code. Duplica `.env.example` en la raíz y llama `.env` a la copia. Si no ves archivos que empiezan por punto, activa su visualización en el explorador.
2. Edita `.env`: escribe la URL en `SUPABASE_URL`, la clave de servicio en `SUPABASE_SERVICE_ROLE_KEY`, `clientes_reordenados` en `CLIENTES_TABLA` y la ruta completa del CSV corregido en `CLIENTES_REORDENADOS_FILE`. Puedes poner valores entre comillas dobles; por ejemplo, `CLIENTES_REORDENADOS_FILE="C:\datos\clientes corregidos.csv"`. Guarda el archivo y no compartas ni subas la clave. `.env` está excluido de Git; esto no cifra el archivo.
3. En VS Code abre la paleta con **Ctrl+Mayús+P** (macOS: **Cmd+Mayús+P**), elige **Tareas: Ejecutar tarea** y después **Clientes: simulación (CSV CP850)**. Revisa el resumen y los posibles errores en el panel de terminal. Esta tarea no escribe datos.
4. Cuando estés conforme, ejecuta desde la misma opción la tarea **Clientes: migración real (CSV CP850)** y selecciona **CONFIRMAR**. Espera al resumen final; elegir **CANCELAR** no escribe datos.

Selecciona las tareas UTF-8 para el CSV exportado desde Google Sheets, o las tareas CP850 para el archivo anterior. El script admite separadores de comas o punto y coma y campos entrecomillados. Las variables de entorno ya definidas tienen prioridad sobre `.env`. Los códigos duplicados detienen la operación para evitar asignaciones ambiguas.

Se migran los clientes de `app_data.data.clientes` y se buscan sus datos por código en el CSV; si hay coincidencia, la descripción, el país y los campos PS proceden del CSV. Las filas que solo aparecen en el CSV no se insertan. Si no hay coincidencia, se usan el nombre y el país de `app_data` y se escriben valores PS nulos, incluso si ya existían valores en la tabla. El resumen de inserciones y actualizaciones se calcula antes de escribir y puede variar si hay cambios concurrentes. Los lotes no son transaccionales: un error puede dejar lotes anteriores aplicados.
