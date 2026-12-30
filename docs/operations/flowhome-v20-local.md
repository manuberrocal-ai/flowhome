# FLOWHOME V20 local

La V20 se abre con el lanzador Abrir-V20.ps1 desde la carpeta de entrega. El proyecto está en web y el servidor local lee web/dist en el puerto 4390. La V19 permanece en 4389. Las dos versiones usan orígenes distintos, por lo que las listas del navegador de la V19 no se copian automáticamente.

## Recorridos de compra

- El visitante elige sistema, presupuesto por artículo e instalación en el cuestionario. Puede editar cada opción en la barra «Your preferences». Se conservan durante una hora en la pestaña actual. Los límites de cada habitación y las cantidades del plan se gestionan aparte. Un producto que requiere más montaje o carece de compatibilidad comprobada sigue disponible para investigar. Antes de presentar el enlace comercial se comprueban los requisitos y se explica cualquier conflicto. Un precio desconocido no acredita que alcance el presupuesto.
- Al tocar la foto de porche aparece la elección de alimentación. Con batería se comparan Blink y Arlo. Con enchufe se muestra Tapo y el comprador puede ampliar los requisitos. El enlace a una comparación contiene identificadores de modelos, sin la consulta en texto libre. La portada permite retomar la tarea en la misma pestaña. Los atajos de teclado y los controles de carrusel conservan las alternativas con movimiento reducido.
- En una habitación guardada, «Use plan quantities» reemplaza la selección separada si los modelos completos están guardados, tienen una identidad válida de Amazon y superan los controles. Una línea incompleta impide la copia entera. Se puede excluir lo que el cliente ya tiene. El borrador de cantidades pertenece a la pestaña y al espacio de guardados actual. Al recargar se exige confirmación. El destino se vuelve a calcular a partir del catálogo. La lista admite hasta nueve unidades por modelo.
- La validación de enlaces y precios sigue la política local de catálogo. El lanzador lee el último monitor revisado, sin contactar tiendas. Un enlace de SwitchBot vigente no concede permiso para mostrar importes o disponibilidad. No se presupone que la comisión de una salida sea una venta. El informe comercial privado queda en qa, fuera de la raíz servida.
- La medición respeta el consentimiento. Las acciones bloqueadas, canceladas o sin destino no se cuentan como visitas comerciales. Los eventos de clic de afiliación, CJ y vendedor son señales de salida. La confirmación depende de informes de cada programa. En el entorno local están desactivados el envío de Analytics y la autenticación.

## Verificación y recuperación

Desde web se ejecutan npm run build y los controles de AGENTS.md. Los recorridos de la entrega usan Chrome instalado con el entorno local. En la carpeta de la versión, visual.mjs y cantidades.mjs recorren los anchos y comprueban la transferencia sin seguir los enlaces externos. Desde web se ejecuta node ../comercio-qa.mjs para las simulaciones de importe autorizado, caducidad y retirada. Las cifras de esas pruebas no se incorporan a la interfaz.

La carpeta de salida debe conservar release-environment.json con environment igual a local y analyticsEnabled y authEnabled en falso. No servir el directorio padre, qa ni los fuentes. Para volver a V19, usar su puerto 4389. Si se desea detener el servidor nuevo, verificar primero la ruta, el puerto y el proceso de preview.pid. No hay cambios en producción.
