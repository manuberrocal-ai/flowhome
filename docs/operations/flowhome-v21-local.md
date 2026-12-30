# FLOWHOME V21 local

En la carpeta de entrega, Abrir-V21.ps1 inicia la vista previa de web/dist en http://127.0.0.1:4391/ y comprueba que el entorno sea local, sin Analytics ni autenticación. El servidor se limita a la interfaz local. La V20 se conserva en http://127.0.0.1:4390/. Son orígenes distintos. La V21 no importa las preferencias ni los dispositivos de la V20. El código comparte la instalación de dependencias existente de la V20.

## Comprobación rápida

1. En portada elegí “Watch the porch”, seleccioná batería y filtrá por Alexa. Volvé a la portada con el logo. El panel muestra el contexto y permite seguir con Blink Outdoor 4 o revisar todos los resultados. Las coincidencias sin verificar se presentan por separado.
2. Las búsquedas y selecciones recientes se recuperan en la misma pestaña durante una hora desde su último guardado. “Clear recent activity” quita el acceso a esa actividad y conserva los planes guardados. El sitio sigue funcionando si el navegador bloquea el almacenamiento. Los vínculos de retorno usan un identificador temporal para el texto libre. No sirven para compartir la consulta entre navegadores.
3. Buscá “camera with no battery” y “Alexa camera”. La búsqueda y el catálogo usan el mismo criterio. “Wireless” puede referirse a la red o a la fuente de energía. Si no hay un segundo producto comparable, se puede revisar la instalación del primero.
4. Desde el estudio de instalación, probá las vistas interior y exterior de cerradura. Guardá un plan para la cámara y otro para la puerta. Editá los accesorios y las cantidades por separado. Cada tarea tiene su presupuesto, sin tope global de toda la casa. Para transferir cantidades hay que revisar la selección. No se completa ningún pedido.
5. En las guías con productos activos, “View models” abre accesos a las fichas en navegadores compatibles. Las fichas siguen disponibles en la guía. Los equipos sin una oferta comprobada conservan información de instalación. Una ficha técnica no garantiza stock. Los enlaces comerciales disponibles se controlan por separado del permiso para mostrar precios.

## Verificación y recuperación

En web, ejecutar npm run build en entorno local. El posprocesamiento verifica el identificador de Amazon. El lanzador de vista previa lee el último informe comercial disponible. El control no inicia sesiones en tiendas ni crea pedidos. Los resultados de la entrega se conservan en qa, fuera de dist.

Los comandos del proyecto están en qa.ps1. Para los recorridos especiales, ejecutar node v21-qa.mjs desde la carpeta de entrega, node planes.mjs desde qa/planes y node journey.mjs desde qa/eleccion. Desde web, node ../comercio-qa.mjs comprueba estados comerciales con respuestas simuladas y node ../enlaces-qa.mjs revisa los destinos. Los anchos de celular son emulados en Chrome.

Para volver a comparar, abrí la V20 en su puerto. No hace falta sobrescribir archivos ni publicar ninguna de las dos versiones.
