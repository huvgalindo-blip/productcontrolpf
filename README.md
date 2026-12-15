# productcontrolpf
App de control de producción de Quality Pizzafresh

## Stock de productos terminados

En Producción, indica las unidades producidas y el stock real de cada producto. Los pedidos se consideran unidades vendidas y el restante teórico es stock inicial + producidas − vendidas. Un campo vacío significa que no se ha introducido el dato; introduce 0 cuando corresponda. Si no se conoce el stock inicial o las unidades producidas, no se calcula la merma. Su porcentaje tampoco se calcula cuando la producción es cero.

El stock inicial procede del último día con un recuento de productos en los 60 días anteriores. Los productos no contados ese día tienen stock inicial desconocido; si no existe ningún recuento anterior, se supone cero. El arrastre no incluye movimientos de días posteriores al recuento sin un nuevo stock real. El consumo de bolas utiliza la producción introducida por producto y, mientras falte, las unidades de los pedidos.

El resumen semanal marca con * los productos con datos incompletos. La merma media es el promedio de los porcentajes diarios disponibles.

## Etiquetas por país

Configura en cada producto las unidades por paquete para calcular las etiquetas. En Producción se suman primero las unidades pedidas por país y producto y se redondean los paquetes hacia arriba. Los productos antiguos o sin tamaño de paquete válido usan una unidad por etiqueta.
