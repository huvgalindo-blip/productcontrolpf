# productcontrolpf
App de control de producción de Quality Pizzafresh

## Stock de productos terminados

En Producción, indica las unidades producidas y el stock real de cada producto. Los pedidos se consideran unidades vendidas y el restante teórico es stock inicial + producidas − vendidas. Un campo vacío significa que no se ha introducido el dato; introduce 0 cuando corresponda. Si no se conoce el stock inicial o las unidades producidas, no se calcula la merma. Su porcentaje tampoco se calcula cuando la producción es cero.

El stock inicial procede del último día con un recuento de productos en los 60 días anteriores. Los productos no contados ese día tienen stock inicial desconocido; si no existe ningún recuento anterior, se supone cero. El arrastre no incluye movimientos de días posteriores al recuento sin un nuevo stock real. El consumo de bolas utiliza la producción introducida por producto y, mientras falte, las unidades de los pedidos.

El resumen semanal marca con * los productos con datos incompletos. La merma media es el promedio de los porcentajes diarios disponibles.

En Stock de Bolas, «Recalcular stocks» reconstruye el stock inicial de la fecha seleccionada con la orden de amasado aplicada y el último recuento real de los 60 días anteriores. Si no existen, el stock inicial queda vacío. El consumo y el restante se calculan de nuevo en pantalla; los recuentos reales y las demás fechas no se modifican. El recálculo sustituye el inventario inicial de bolas previamente guardado para esa fecha.

## Etiquetas por país

Configura en cada producto las unidades por paquete para calcular las etiquetas. En Producción se suman primero las unidades pedidas por país y producto y se redondean los paquetes hacia arriba. Los productos antiguos o sin tamaño de paquete válido usan una unidad por etiqueta.

## Migración de clientes

Con Node.js 18 o posterior, configura `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (o `SUPABASE_ANON_KEY` con permisos suficientes). La tabla de destino debe existir y tener una clave única en `codigo_listado`. Por defecto se usa `clientes`; para usar la tabla de `migrations/20261223_create_clientes_reordenados.sql`, configura `CLIENTES_TABLA=clientes_reordenados`.

```sh
node scripts/migrar-clientes-reordenados.js NuevaBBDD.csv --dry-run
node scripts/migrar-clientes-reordenados.js NuevaBBDD.csv
```

El CSV debe estar en UTF-8 y separado por comas o punto y coma. Para archivos CP850, añade `--cp850` y asegúrate de tener instalado `iconv`. Los códigos duplicados detienen la operación para evitar asignaciones ambiguas.

Se migran los clientes de `app_data.data.clientes` y se buscan sus datos PS por código en el CSV; las filas que solo aparecen en el CSV no se insertan. Si no hay coincidencia, se escriben valores PS nulos, incluso si ya existían valores en la tabla. El resumen de inserciones y actualizaciones se calcula antes de escribir y puede variar si hay cambios concurrentes. Los lotes no son transaccionales: un error puede dejar lotes anteriores aplicados.
