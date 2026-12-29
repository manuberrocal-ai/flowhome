# FLOWHOME V9 · Operación local

El sitio está en inglés y muestra importes en USD para el mercado de Estados Unidos. V9 vive en una copia de trabajo separada. La versión anterior y la publicación actual se conservan. Esta entrega no autoriza despliegues, campañas ni cambios de cuentas.

## Inicio y recuperación

Desde la carpeta de V9, con las dependencias del proyecto ya instaladas, usar `npm run build` al cambiar las fuentes. Para abrir la compilación en esta PC, ejecutar `node scripts/commerce-preview.mjs 4358 --switchbot-preview` y visitar [la portada](http://127.0.0.1:4358/). Usar ese comando solo si el puerto está libre. El servidor queda limitado a 127.0.0.1. El catálogo de prueba lee la copia local ignorada por Git. No incorporar esos informes a un paquete público.

La variante sin datos comerciales puede reproducirse con `npm run preview -- --host 127.0.0.1 --port 4360` en un puerto libre. La información editorial y los enlaces válidos de Amazon siguen disponibles sin un precio verificable. La existencia de un enlace no acredita atribución.

## Qué comprobar

1. Elegir cada objeto del living, el dormitorio y la entrada. El botón principal debe seguir a ese objeto. La foto y los controles funcionan por separado. Un arrastre horizontal ajusta la luz y un movimiento vertical deja desplazarse por la página. Tras cancelar el gesto, el siguiente toque debe seleccionar el producto.
2. En la [guía de persianas](http://127.0.0.1:4358/plans/automate-blinds/) distinguir varilla, enrollable y riel U. Confirmar medidas antes de que aparezca la lista. Para Apple Home se pide un puente compatible. El importe del plan suma equipos y cantidades con precios comprobados. Una tienda confirma el stock y el importe final.
3. Guardar dos motores y un hub. Cambiar el presupuesto y guardar inmediatamente. Deshacer y volver a abrir el plan en la misma PC. El enlace compartible omite el presupuesto y la confirmación de medidas. Los enlaces de prueba con 127.0.0.1 solo sirven en esta PC. El QR del pie abre el cuestionario público.
4. En el catálogo, cruzar cada sistema con cada precio y verificar las opciones pendientes. Cada atajo de recuperación debe cambiar solo el filtro anunciado. Las fichas preseleccionan el modelo en el comparador mediante un fragmento. Las guías y los requisitos de instalación quedan accesibles sin depender de un precio.
5. Probar el cuestionario con cuatro respuestas. Al abrir un enlace antiguo, los datos de prioridad siguen siendo legibles. Una situación incompatible se descarta de forma explícita. Comparar valor exige al menos dos modelos con precio y valoraciones vigentes.

## Configurador por ambiente

El living agrupa limpieza, voz e iluminación. El dormitorio agrupa persianas, luz de mesa, aire y cine. La entrada agrupa cerradura, timbre y cámara. Oficina sigue disponible como destino de guardado. Al cambiar de tarea durante la visita, se conserva su borrador en memoria. El navegador conserva el último borrador activo y un plan guardado por ambiente. Al reemplazar un plan, comprobar la opción de deshacer.

El acceso desde una ficha abre el modelo indicado. En una tarea nueva dentro del simulador, sin preferencias, puede aparecer primero una alternativa con comisión vigente. Las fotos mantienen el modelo de referencia al empezar. Una actualización de precios no sustituye una elección. Los complementos requieren aceptación individual y explican si funcionan por separado. Un presupuesto explícito bloquea un agregado que supere el límite o cuyo total no pueda verificarse. En Curtain 3 se cuentan los motores y paneles solares por hoja móvil y el control físico una vez.

La vista previa calcula la prioridad al servir el catálogo local. Ejecutar `node scripts/lib/room-sale.mjs --report` para revisar el corte privado en `reports/commerce/room-sale-report.local.json`. El diagnóstico usa los datos locales existentes y no los renueva. Comprueba relación, condiciones, variante, precio, stock y destino. Las comisiones brutas estimadas se convierten en posiciones relativas. Los valores y las condiciones privadas quedan fuera del paquete web. Al vencer los datos, comprobar que desaparezcan los importes afectados y que siga disponible la orientación editorial.

## Medición

El [control local de CJ](medicion-cj.md) genera un informe de comisiones por cada 100 usuarios medidos en 28 días completos. Separa la atribución de ventas, las estimaciones por variante y el estado del cobro. La tarea independiente se llama `FlowHome - V9 CJ reporting`.

Con consentimiento y una configuración habilitada, el contrato distingue `device_select`, `setup_start`, `setup_fit_confirmed`, `setup_no_fit`, `setup_models_saved`, `setup_complete`, `retailer_click` y `affiliate_click`. Cada clic comercial identifica su ubicación. `setup_complete` indica que el navegador confirmó el guardado del plan. La compilación local mantiene desactivados los proveedores de analítica. El generador de GTM prepara un borrador que requiere revisión antes de publicarlo.

Para comparar entradas a la guía y al simulador, usar la misma fuente, mercado, ventana y criterios de atribución. Contar sesiones distintas con confirmación y salida posterior entre sesiones de entrada. Registrar por separado compras atribuidas, reversiones y comisiones firmes según la red. Calcular el resultado por mil sesiones únicas del período descontando costos compartidos una sola vez. Mantener las comisiones pendientes fuera de la ganancia.

## Reversión

Detener únicamente el proceso de esta vista previa. Para volver a V8, iniciar su vista desde su propia carpeta. Evitar restauraciones masivas y no copiar datos de comercios entre versiones sin comprobar fecha, procedencia y permisos.
